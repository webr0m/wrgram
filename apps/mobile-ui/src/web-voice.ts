/**
 * La nota de voz la graba el navegador, nunca el miniPC: `getUserMedia` abre el micrófono, `MediaRecorder`
 * escribe el archivo y un `AnalyserNode` da la muestra de amplitud con la que Android rellena `voiceLevels`
 * desde `MediaRecorder.getMaxAmplitude` (`NativeBridge.java:104`). Lo que sube son las bytes ya grabadas por la
 * ruta de adjuntos —`x-wrgram-voice` es lo que las vuelve nota— y lo que se devuelve es el triple
 * `token`/`duration`/`size` del `object(...)` de `:4951`, que es lo que la tarjeta manda a `send.attachment`. La
 * ruta del archivo no existe de este lado: vive en el disco del gateway y se borra con la sesión.
 */

const UPLOAD_URL = '/api/v1/telegram/upload';
/** Los sesenta segundos que cortan el muestreador de Android (`:104`) y el KiB por debajo del cual no hay grabación (`:4948`). */
const VOICE_MAX_SECONDS = 60;
const VOICE_MIN_BYTES = 1_024;
/** Cien barras de cinco bits salen del recorte de `voiceWaveform` (`:4943`) y sesenta muestras por segundo. */
const VOICE_BARS = 100;
const VOICE_LEVELS = 600;
const SAMPLE_MS = 100;
/**
 * `MediaRecorder` no escribe OGG: de un navegador sale WebM/Opus, MP3 o MP4/AAC. Telegram admite MP3 y M4A en su
 * `inputVoiceNote`, así que se prefiere el contenedor que el api acepta y se deja el webm fuera, porque subir
 * bytes que el servidor va a rechazar sería cobrarles el viaje.
 */
const VOICE_MIMES = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/mpeg'];
const NAME_FOR: Record<string, string> = { 'audio/mp4': 'Nota de voz.m4a', 'audio/mpeg': 'Nota de voz.mp3' };
const UPLOAD_TIMEOUT_MS = 300_000;

export const NO_BROWSER_MIC = 'Este navegador no puede grabar audio. Usa Chrome, Edge, Safari o Firefox.';
export const NO_VOICE_FORMAT = 'Este navegador no graba el micrófono en un formato que Telegram admita como nota de voz. Prueba con Chrome o Edge.';
/** Las cuatro frases con las que Android despacha estos cuatro estados (`:4926`, `:4932`, `:4940`, `:4945`, `:4948`). */
export const VOICE_BUSY = 'Ya hay una nota de voz en preparación.';
export const VOICE_DENIED_MIC = 'No se concedió permiso al micrófono. No se grabó ninguna nota.';
export const VOICE_NO_START = 'No se pudo iniciar la grabación de voz.';
export const VOICE_NONE = 'No hay una nota de voz en curso.';
export const VOICE_EMPTY = 'La grabación quedó vacía. Inténtalo de nuevo.';

interface Take {
  mime: string;
  started: number;
  levels: number[];
  timer: ReturnType<typeof setInterval> | 0;
  blob: Promise<Blob | null>;
  settle: (value: Blob | null) => void;
  recorder: MediaRecorder | null;
  stream: MediaStream | null;
  audio: { close(): Promise<void> } | null;
  /** Cuándo se cerró la toma: cero mientras el micrófono sigue abierto, y la duración se mide hasta ahí (`:4947`). */
  endedAt: number;
  /** La toma ya está escrita: el micrófono se cerró, pero las bytes siguen esperando a quien las envía (`:104`). */
  done: boolean;
}

let take: Take | null = null;

/** Lo que `getMaxAmplitude` da en Android: pico de la onda llevado a la escala de un `short` con signo. */
function sample(analyser: AnalyserNode, buffer: Uint8Array): number {
  analyser.getByteTimeDomainData(buffer as Uint8Array<ArrayBuffer>);
  let peak = 0;
  for (const value of buffer) peak = Math.max(peak, Math.abs(value - 128) * 256);
  return Math.min(32767, peak);
}

/** El mismo cálculo de `:4943`: cien barras como mucho, pico por tramo y raíz cuadrada sobre 31 niveles. */
export function voiceWaveform(levels: number[]): Uint8Array {
  if (!levels.length) return new Uint8Array();
  const size = Math.min(VOICE_BARS, levels.length);
  const bars = new Uint8Array(size);
  for (let index = 0; index < size; index += 1) {
    const from = Math.floor(index * levels.length / size);
    const to = Math.max(from + 1, Math.floor((index + 1) * levels.length / size));
    let peak = 0;
    for (let cursor = from; cursor < to && cursor < levels.length; cursor += 1) peak = Math.max(peak, levels[cursor]);
    bars[index] = Math.max(0, Math.min(31, Math.round(Math.sqrt(peak / 32767) * 31)));
  }
  return bars;
}

/** Base64 canónico: el binding de TDLib pide `bytes` en ese formato y `btoa` no sabe de typed arrays. */
function base64(bytes: Uint8Array): string {
  let binary = '';
  for (const value of bytes) binary += String.fromCharCode(value);
  return btoa(binary);
}

/** `:4949` redondea los milisegundos, no deja una nota de cero segundos y la corta en sesenta. */
const seconds = (elapsed: number) => Math.max(1, Math.min(VOICE_MAX_SECONDS, Math.round(Math.min(VOICE_MAX_SECONDS * 1000, elapsed) / 1000)));

const pickMime = () => (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported
  ? '' : VOICE_MIMES.find(mime => MediaRecorder.isTypeSupported(mime)) ?? '');

/** Apaga el micrófono y el grafo de audio; la toma escrita sigue esperando, que es lo que hace Android (`:4947`). */
function closeMic(current: Take): void {
  if (current.timer) clearInterval(current.timer);
  current.timer = 0;
  for (const track of current.stream?.getTracks() ?? []) track.stop();
  current.stream = null;
  void current.audio?.close().catch(() => undefined);
  current.audio = null;
}

async function start(notify?: (state: Record<string, unknown>) => void): Promise<boolean> {
  if (take) throw new Error(VOICE_BUSY);
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') throw new Error(NO_BROWSER_MIC);
  const mime = pickMime();
  // Android lo mira dos veces —`canSendVoiceNotes` antes de abrir el micrófono (`:4928`) y otra vez al enviar
  // (`:5069`)— y la web una: el permiso es del chat, y el chat solo lo conoce el gateway al escribir.
  if (!mime) throw new Error(NO_VOICE_FORMAT);
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
  } catch {
    // Decir «no» al micrófono es lo que Android contesta cuando se deniega `RECORD_AUDIO` (`:4932`).
    throw new Error(VOICE_DENIED_MIC);
  }
  const chunks: Blob[] = [];
  const current: Take = {
    mime, started: Date.now(), levels: [], timer: 0, endedAt: 0,
    blob: Promise.resolve(null), settle: () => undefined, recorder: null, stream, audio: null, done: false,
  };
  take = current;
  try {
    // El `AudioContext` es lo que Android no necesita: su grabador responde solo a `getMaxAmplitude` (`:104`);
    // aquí la onda se mira por separado y el grafo se desmonta al terminar la toma.
    const audio = new AudioContext();
    current.audio = audio;
    const analyser = audio.createAnalyser();
    analyser.fftSize = 512;
    audio.createMediaStreamSource(stream).connect(analyser);
    const buffer = new Uint8Array(analyser.fftSize);
    current.blob = new Promise<Blob | null>(resolve => { current.settle = resolve; });
    const recorder = new MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: 64000 });
    recorder.ondataavailable = event => { if (event.data?.size) chunks.push(event.data); };
    recorder.onstop = () => {
      current.done = true;
      current.endedAt = Date.now();
      current.settle(new Blob(chunks, { type: current.mime.split(';')[0] }));
      closeMic(current);
    };
    recorder.onerror = () => { current.done = true; current.endedAt = Date.now(); current.settle(null); closeMic(current); };
    current.recorder = recorder;
    current.timer = setInterval(() => {
      // `:104` apaga el sensor al llegar a los sesenta segundos pero no tira lo grabado: la toma sigue en pie.
      if (Date.now() - current.started >= VOICE_MAX_SECONDS * 1000) {
        // El corte viaja con el campo del estado que Android publica en `:104`, así que la tarjeta pasa a
        // «Detenida · 1:00» sin que la interfaz compartida necesite una vía distinta para la web.
        notify?.({ voiceAutoStopped: true });
        try { recorder.stop(); } catch { /* ya estaba detenido */ }
        return;
      }
      if (current.levels.length < VOICE_LEVELS) current.levels.push(sample(analyser, buffer));
    }, SAMPLE_MS);
    recorder.start();
    return true;
  } catch {
    current.done = true;
    current.settle(null);
    closeMic(current);
    take = null;
    throw new Error(VOICE_NO_START);
  }
}

async function finish(): Promise<{ token: string; duration: number; size: number }> {
  // Android la ata a la cuenta y a la conversación abiertas cuando escribió la toma (`:4946`); la web no tiene
  // conversación del servidor que comprobar, así que la suelta `App.tsx` al cambiar de chat y el vale queda
  // limitado a la sesión que lo subió.
  const current = take;
  if (!current) throw new Error(VOICE_NONE);
  take = null;
  const elapsed = (current.endedAt || Date.now()) - current.started;
  if (!current.done) {
    try { current.recorder?.stop(); } catch { closeMic(current); throw new Error(VOICE_NO_START); }
  }
  const blob = await current.blob;
  closeMic(current);
  if (!blob || blob.size < VOICE_MIN_BYTES) throw new Error(VOICE_EMPTY);
  const duration = seconds(elapsed);
  const bars = voiceWaveform(current.levels);
  const headers: Record<string, string> = {
    'content-type': 'application/octet-stream',
    'x-wrgram-client': 'web',
    'x-wrgram-name': encodeURIComponent(NAME_FOR[blob.type] ?? 'Nota de voz.m4a'),
    'x-wrgram-mime': blob.type,
    'x-wrgram-voice': '1',
    'x-wrgram-duration': String(duration),
  };
  // Sin muestras no hay forma que mandar: la barra en cero la pone el contenido al enviar (`:4949`).
  if (bars.length) headers['x-wrgram-waveform'] = base64(bars);
  const response = await fetch(UPLOAD_URL, { method: 'POST', credentials: 'same-origin', headers, body: blob, signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS) });
  const answer = await response.json().catch(() => null) as { token?: string; size?: number; message?: string } | null;
  if (!response.ok || typeof answer?.token !== 'string') {
    throw new Error(answer?.message ?? 'No se pudo subir la nota de voz. Comprueba tu conexión.');
  }
  return { token: answer.token, duration, size: answer.size ?? blob.size };
}

function cancel(): boolean {
  const current = take;
  if (!current) return false;
  take = null;
  try { current.recorder?.stop(); } catch { /* si el grabador ya murió, no queda nada que detener */ }
  current.done = true;
  current.settle(null);
  closeMic(current);
  return true;
}

export async function voiceOperation(method: string, notify?: (state: Record<string, unknown>) => void): Promise<unknown> {
  if (method === 'voice.start') return await start(notify);
  if (method === 'voice.finish') return await finish();
  if (method === 'voice.cancel') return cancel();
  throw new Error('Función del navegador no disponible.');
}
