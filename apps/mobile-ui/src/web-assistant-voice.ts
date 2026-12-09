import { request, subscribe, snapshot } from './bridge';
import { assistantFrame } from './web-assistant';

/**
 * Ronda EE: el modo duplex de WR IA en el navegador.
 *
 * **Esto no es una paridad copiada.** Android no tiene voz en el asistente: buscado en
 * `apps/mobile/android/app/src/main/java/cc/webrom/wrgram`, ningún archivo usa `AudioRecord`, `SpeechRecognizer`
 * ni `TextToSpeech`, y `AssistantScreen.java` es texto contra un `EditText`. El micrófono y la lectura en voz alta
 * sí los trae el navegador, así que esta ronda añade un brazo propio de la web y lo dice como tal: no hay fila de
 * `citasNativas.test.ts` que la respalde. Tampoco es un nombre de puente: `BridgePolicy.java:12` no lo declara y
 * `architecture.test.ts:35` no deja pasar un `run()` que Android desconozca, así que la pantalla llama a este módulo
 * directamente y se suscribe a su cuadro, igual que hace `AppLockScreen.tsx:28` con `onSecurity`.
 *
 * **Cómo viaja el audio.** El dictado se graba en el navegador y se manda crudo al servicio propio de IA
 * (`/api/v1/assistant/transcribe`), con `credentials:'omit'` y `redirect:'error'` —las dos reglas de
 * `AssistantController.java:99-117` que `web-assistant.ts:126` ya copia—: la cookie de la sesión de Telegram no
 * sube con el audio y la subida no pasa por el miniPC ni busca una ruta de disco. Lo que el servidor devuelve es
 * texto, nunca audio: la voz que habla es `speechSynthesis` del equipo de quien escucha.
 *
 * **Qué es «duplex».** El micrófono sigue abierto mientras WR IA habla, y si alguien interrumpe se corta la
 * locución al instante y se escucha el turno nuevo. Con la opción apagada el grabador se detiene mientras suena el
 * sintetizador, que es el dictado a turnos de siempre. La puerta sigue siendo la misma del asistente: sin `ready`
 * y sin consentimiento no se abre el micrófono, porque escuchar para enviarlo a un proveedor que la persona no
 * aceptó sería lo contrario de lo que promete su pantalla.
 */

/** `AssistantController.java:19`: la raíz propia, sin sesión y sin miniPC de por medio. */
const RAIZ = '/api/v1/assistant';
const OIR_RUTA = '/transcribe';
/** El mismo techo del contrato (`ASSISTANT_LIMITS.audio`): cuatro megas de dictado por viaje. */
const CUERPO_MAX = 4 * 1024 * 1024;
// El pico normalizado que cuenta como voz, el silencio que cierra un turno, lo mínimo que tiene que durar un
// turno para merecer el viaje y el techo de uno solo. Todo medido sobre la onda del `AnalyserNode`.
const UMBRAL = 0.12;
const SILENCIO_MS = 900;
const HABLADO_MIN_MS = 400;
const TURNO_MAX_MS = 30_000;
const MUESTRA_MS = 100;
/** `web-assistant.ts:59` corta a los veinte segundos; aquí se da un poco más porque el viaje son dos. */
const RESPUESTA_MS = 25_000;
const DICTADOS = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
const PROMPT_MAX = 4000;

const SIN_NAVEGADOR = 'Este navegador no puede abrir el micrófono. Usa Chrome, Edge, Safari o Firefox.';
const SIN_FORMATO = 'Este navegador no graba el micrófono en un formato que el servidor sepa oír.';
const SIN_PERMISO = 'No se concedió permiso al micrófono. No se escuchó nada.';
const SIN_ASISTENTE = 'Activa WR IA y acepta su aviso antes de hablar: el dictado se envía al mismo proveedor que el texto.';
const SIN_MODE = 'Levanta el micrófono antes de elegir el modo.';
const NO_LEIDO = 'No se pudo transcribir el dictado. No se guardó ningún audio en el servidor.';

export type CuadroVoz = { live: boolean; duplex: boolean; phase: string; level: number; heard: string; voice: boolean };

let vivo = false;
let duplex = false;
let fase = 'Micrófono apagado';
let nivel = 0;
let oido = '';
let voz = false;
const oyentes = new Set<(estado: CuadroVoz) => void>();

let medio: MediaStream | null = null;
let audio: { close(): Promise<void> } | null = null;
let analizador: AnalyserNode | null = null;
let buffer = new Uint8Array(512);
let grabador: MediaRecorder | null = null;
let reloj: ReturnType<typeof setInterval> | 0 = 0;
let cancelador: AbortController | null = null;
/** El turno abierto: cuándo empezó, cuándo habló por última vez y si lo que graba se tira al cerrar. */
let desde = 0;
let hablado = 0;
let interrupciones = 0;
let descartar = false;
let enLocucion = false;

const cuadro = (): CuadroVoz => ({ live: vivo, duplex, phase: fase, level: nivel, heard: oido, voice: voz });

/** Lo que la pantalla pinta: siempre una copia, nunca el estado vivo del módulo. */
export const assistantVoiceFrame = (): CuadroVoz => ({ ...cuadro() });

/** Como `onSecurity` (`web-security.ts:206`): el cuadro actual en el acto y cada cambio mientras la pantalla esté montada. */
export function onAssistantVoice(oyente: (estado: CuadroVoz) => void): () => void {
  oyentes.add(oyente);
  oyente(assistantVoiceFrame());
  return () => { oyentes.delete(oyente); };
}

function pinta(): void { const copia = assistantVoiceFrame(); for (const oyente of oyentes) oyente(copia); }

function di(texto: string): void { fase = texto; pinta(); }

/** El pico de la onda llevado a cero y uno; `web-voice.ts:55` hace el mismo cálculo para la barra de Telegram. */
function pico(analyser: AnalyserNode, muestra: Uint8Array): number {
  analyser.getByteTimeDomainData(muestra as Uint8Array<ArrayBuffer>);
  let mayor = 0;
  for (const valor of muestra) mayor = Math.max(mayor, Math.abs(valor - 128) / 128);
  return Math.min(1, mayor);
}

function eligeMime(): string {
  if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) return '';
  return DICTADOS.find(mime => MediaRecorder.isTypeSupported(mime)) ?? '';
}

function suelta(): void {
  if (reloj) clearInterval(reloj);
  reloj = 0;
  for (const pista of medio?.getTracks() ?? []) pista.stop();
  medio = null;
  analizador = null;
  void audio?.close().catch(() => undefined);
  audio = null;
  grabador = null;
}

function cancelaVoz(): void {
  try { if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel(); } catch { /* sin sintetizador no hay nada que callar */ }
  enLocucion = false;
}

/** Cierra micro y locución: lo que `clearAssistant()` hace con la conversación escrita (`web-assistant.ts:104`). */
export function callaAssistantVoice(): void {
  cancelador?.abort();
  cancelador = null;
  descartar = true;
  vivo = false; duplex = false; nivel = 0; oido = ''; fase = 'Micrófono apagado';
  try { grabador?.stop(); } catch { /* el grabador ya murió con el micrófono */ }
  suelta();
  cancelaVoz();
  pinta();
}

/** `speechSynthesis` del equipo de quien escucha: el servidor no devuelve audio, así que no hay archivo que reproducir. */
function sintetiza(texto: string): Promise<void> {
  return new Promise(resolve => {
    if (typeof speechSynthesis === 'undefined' || typeof SpeechSynthesisUtterance === 'undefined') { voz = false; resolve(); return; }
    const turno = new SpeechSynthesisUtterance(texto);
    turno.lang = typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'es';
    turno.onend = () => { enLocucion = false; resolve(); };
    turno.onerror = () => { enLocucion = false; resolve(); };
    enLocucion = true;
    try { speechSynthesis.speak(turno); } catch { enLocucion = false; resolve(); }
  });
}

/** El turno dictado viaja al servicio propio y vuelve como texto; el techo de bytes es el del contrato. */
async function oir(blob: Blob): Promise<string> {
  const selected = assistantFrame();
  if (!selected.ready || !selected.consent || (selected.option && selected.option !== 'primary')) throw new Error(SIN_ASISTENTE);
  const control = new AbortController();
  cancelador = control;
  const plazo = setTimeout(() => control.abort(), RESPUESTA_MS);
  try {
    const respuesta = await fetch(`${RAIZ}${OIR_RUTA}`, {
      method: 'POST',
      headers: { accept: 'application/json', 'cache-control': 'no-store', 'content-type': blob.type },
      body: blob, credentials: 'omit', redirect: 'error', signal: control.signal,
    });
    if (!respuesta.ok) {
      const detalle = await respuesta.json().catch(() => null) as { message?: unknown } | null;
      throw new Error(typeof detalle?.message === 'string' ? detalle.message.slice(0, 250) : NO_LEIDO);
    }
    const dato = await respuesta.json() as { text?: unknown };
    if (typeof dato.text !== 'string') throw new Error(NO_LEIDO);
    return dato.text.trim().slice(0, PROMPT_MAX);
  } finally { clearTimeout(plazo); if (cancelador === control) cancelador = null; }
}

/**
 * Manda el texto a la conversación y espera la respuesta mirando el estado que ya pinta la pantalla: el asistente no
 * devuelve promesa, así que lo que se oye es su fotograma (`web-assistant.ts:97`). Se viaja por `request`, que es el
 * cauce declarado del puente (`assistant.send` sí está en `BridgePolicy.java:12`), y se lee por `subscribe`, que es lo
 * que ya usa la interfaz: nada de sustituir el pintor del asistente, que dejaría la tarjeta escrita muda.
 */
function contesta(texto: string): Promise<string> {
  return new Promise(resolve => {
    const antes = snapshot().assistant;
    let cerrado = false;
    const termina = (value: string) => { if (cerrado) return; cerrado = true; dejar(); clearTimeout(plazo); resolve(value); };
    const mira = () => {
      const caja = snapshot().assistant;
      if (caja === antes || caja.busy) return; // La identidad cambia solo con un fotograma del asistente: los de chat se ignoran.
      const turno = caja.turns.at(-1), previo = caja.turns.at(-2);
      // La respuesta buena es el turno nuevo pegado a lo que acabamos de dictar; sin ese ancla, un fotograma
      // rechazado (`enviar` devuelve `false` y pinta el error) hablaría la contestación del turno anterior.
      if (turno?.role === 'assistant' && previo?.content === texto) termina(turno.content);
      else if (caja.error) termina('');
    };
    const dejar = subscribe(mira);
    const plazo = setTimeout(() => termina(''), RESPUESTA_MS);
    void request<boolean>('assistant.send', { text: texto }).then(aceptado => {
      if (aceptado !== true) termina('');
    }, () => termina(''));
  });
}

/** Uno de los cuatro del ciclo: grabar, cortar por silencio, transcribir, preguntar y leer. */
async function cierra(mime: string, trozos: Blob[]): Promise<void> {
  const blob = new Blob(trozos, { type: mime.split(';')[0] });
  if (blob.size < 1 || blob.size > CUERPO_MAX) { if (vivo) abreTurno(mime); return; }
  let texto = '';
  try { texto = await oir(blob); } catch (error) {
    if (!vivo) return;
    oido = '';
    di(error instanceof Error && error.message !== NO_LEIDO ? error.message : NO_LEIDO);
    abreTurno(mime);
    return;
  }
  if (!vivo) return;
  if (!texto) { abreTurno(mime); return; }
  oido = texto;
  di('Pensando');
  const respuesta = await contesta(texto);
  if (!vivo) return;
  if (respuesta) { await habla(respuesta, mime); return; }
  di('Escuchando');
  abreTurno(mime);
}

/** La locución. A media duplex el micrófono sigue abierto y quien interrumpa corta; a duplex apagado se detiene. */
async function habla(texto: string, mime: string): Promise<void> {
  if (!duplex) {
    descartar = true;
    try { grabador?.stop(); } catch { /* sin turno abierto que cerrar */ }
    grabador = null;
  }
  di(duplex ? 'Hablando · interrumpible' : 'Hablando');
  await sintetiza(texto);
  if (!vivo) return;
  di('Escuchando');
  if (!duplex) abreTurno(mime);
}

function abreTurno(mime: string): void {
  if (!vivo || !medio || typeof MediaRecorder === 'undefined') return;
  const trozos: Blob[] = [];
  let nuevo: MediaRecorder;
  try { nuevo = new MediaRecorder(medio, { mimeType: mime, audioBitsPerSecond: 48000 }); } catch { return; }
  nuevo.ondataavailable = event => { if (event.data?.size) trozos.push(event.data); };
  nuevo.onstop = () => {
    if (descartar) { descartar = false; return; }
    void cierra(mime, trozos);
  };
  nuevo.onerror = () => { trozos.length = 0; };
  grabador = nuevo;
  desde = Date.now(); hablado = 0; interrupciones = 0;
  try { nuevo.start(); } catch { grabador = null; }
}

/** La muestra de cada `MUESTRA_MS`: medidor, corte por silencio y `barge-in` sobre la locución. */
function mira(): void {
  if (!vivo || !analizador) return;
  const medida = pico(analizador, buffer);
  const ahora = Date.now();
  if (medida >= UMBRAL) {
    hablado = ahora;
    if (enLocucion) {
      interrupciones += 1;
      if (interrupciones >= 2) { cancelaVoz(); di('Escuchando'); }
    }
  } else {
    if (enLocucion) interrupciones = 0;
  }
  if (Math.abs(medida - nivel) >= 0.05) { nivel = medida; pinta(); }
  if (!grabador) return; // Sin turno abierto no hay nada que cortar: el ciclo está en el servidor y la frase no se repinta.
  if (enLocucion && !duplex) return;
  if (hablado === 0) return;
  const callado = ahora - hablado;
  const durado = ahora - desde;
  if (callado < SILENCIO_MS && durado < TURNO_MAX_MS) return;
  if (durado < HABLADO_MIN_MS && callado < SILENCIO_MS) return;
  descartar = false;
  try { grabador?.stop(); } catch { /* el grabador ya cerró con el micrófono */ }
  grabador = null;
  di('Transcribiendo');
}

async function abrir(pideDuplex: boolean): Promise<true> {
  if (vivo) { duplex = pideDuplex; di(duplex ? 'Escuchando · duplex' : 'Escuchando'); return true; }
  const marco = assistantFrame();
  if (!marco.ready || !marco.consent || (marco.option && marco.option !== 'primary')) throw new Error(SIN_ASISTENTE);
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') throw new Error(SIN_NAVEGADOR);
  const mime = eligeMime();
  if (!mime) throw new Error(SIN_FORMATO);
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
  } catch { throw new Error(SIN_PERMISO); }
  const current = assistantFrame();
  if (!current.ready || !current.consent || (current.option && current.option !== 'primary')) {
    stream.getTracks().forEach(track => track.stop());
    throw new Error(SIN_ASISTENTE);
  }
  medio = stream;
  duplex = pideDuplex;
  voz = typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined';
  vivo = true; nivel = 0; oido = '';
  try {
    const contexto = new AudioContext();
    audio = contexto;
    analizador = contexto.createAnalyser();
    analizador.fftSize = 512;
    buffer = new Uint8Array(analizador.fftSize);
    contexto.createMediaStreamSource(stream).connect(analizador);
  } catch { analizador = null; }
  di(duplex ? 'Escuchando · duplex' : 'Escuchando');
  abreTurno(mime);
  reloj = setInterval(mira, MUESTRA_MS);
  return true;
}

/**
 * Las dos formas del botón: `enabled` levanta y baja el micrófono; `duplex`, sin `enabled`, cambia el modo con él ya
 * abierto. Lo llama la pantalla directamente —`run()` no: `BridgePolicy.java:12` no conoce este nombre— y lo que
 * cambia lo cuenta `onAssistantVoice`.
 */
export async function assistantVoice(params: { enabled?: boolean; duplex?: boolean }): Promise<true> {
  if (typeof params.enabled === 'boolean') {
    if (params.enabled) return await abrir(params.duplex === true);
    callaAssistantVoice();
    return true;
  }
  if (!vivo) throw new Error(SIN_MODE);
  duplex = params.duplex === true;
  di(duplex ? 'Escuchando · duplex' : 'Escuchando');
  return true;
}
