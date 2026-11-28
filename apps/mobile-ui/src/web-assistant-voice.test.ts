import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * Ronda EE: el modo duplex de WR IA en el navegador.
 *
 * Se prueba por el cauce de verdad: el micrófono del navegador, la subida cruda a
 * `/api/v1/assistant/transcribe` y la contestación, que vuelve por el puente con el nombre que sí declara
 * Android (`assistant.send`, `BridgePolicy.java:12`). La ventana se destubla antes de importar el módulo porque
 * `bridge.ts:112` instala su puerto al evaluarse.
 */

type Cuadro = { live: boolean; duplex: boolean; phase: string; level: number; heard: string; voice: boolean };
type Pedido = { id: string; method: string; params: Record<string, unknown> };
type Grabador = {
  started: boolean; init: Record<string, unknown>;
  ondataavailable?: (event: { data: Blob }) => void; onstop?: () => void; onerror?: () => void;
  start(): void; stop(): void;
};

const SIN_NAVEGADOR = 'Este navegador no puede abrir el micrófono. Usa Chrome, Edge, Safari o Firefox.';
const SIN_FORMATO = 'Este navegador no graba el micrófono en un formato que el servidor sepa oír.';
const SIN_PERMISO = 'No se concedió permiso al micrófono. No se escuchó nada.';
const SIN_ASISTENTE = 'Activa WR IA y acepta su aviso antes de hablar: el dictado se envía al mismo proveedor que el texto.';
const SIN_MODE = 'Levanta el micrófono antes de elegir el modo.';
const TURNO = [{ role: 'user', content: 'apaga la luz' }, { role: 'assistant', content: 'la apago' }];

/** El mundo del navegador: micrófono, analizador con volumen cambiante y grabador que entrega sus bytes. */
function stubNavegador(op: { mime?: string; grant?: boolean; bytes?: number; sinMime?: boolean } = {}) {
  const mime = op.mime ?? 'audio/webm;codecs=opus';
  const tracks = [{ stopped: false, stop() { this.stopped = true; } }];
  const recorders: Grabador[] = [];
  const audio = { closed: 0 };
  const sensor = { loud: false };
  class FakeRecorder {
    static isTypeSupported = (candidate: string) => op.sinMime ? false : candidate === mime;
    started = false;
    ondataavailable?: (event: { data: Blob }) => void;
    onstop?: () => void;
    onerror?: () => void;
    init: Record<string, unknown>;
    constructor(_stream: unknown, init: Record<string, unknown>) { this.init = init; recorders.push(this); }
    start() { this.started = true; }
    stop() {
      if (!this.started) return;
      this.started = false;
      this.ondataavailable?.({ data: new Blob([new Uint8Array(op.bytes ?? 4096)], { type: 'audio/webm' }) });
      this.onstop?.();
    }
  }
  vi.stubGlobal('MediaRecorder', FakeRecorder);
  vi.stubGlobal('AudioContext', class {
    createAnalyser() {
      return {
        fftSize: 512,
        getByteTimeDomainData(buffer: Uint8Array) { buffer.fill(sensor.loud ? 192 : 128); },
      };
    }
    createMediaStreamSource() { return { connect: () => undefined }; }
    close() { audio.closed += 1; return Promise.resolve(); }
  });
  const getUserMedia = op.grant === false
    ? vi.fn(async () => { throw new Error('NotAllowedError'); })
    : vi.fn(async () => ({ getTracks: () => tracks }));
  vi.stubGlobal('navigator', { language: 'es-ES', mediaDevices: { getUserMedia } });
  return { tracks, recorders, audio, sensor, getUserMedia };
}

/** El sintetizador del equipo: habla cuando la pantalla lo pide y se calla si alguien interrumpe. */
function stubVoz() {
  const boca: { spoken: string[]; cancelled: number; viva: null | { onend?: () => void }; terminar(): void } = {
    spoken: [], cancelled: 0, viva: null,
    terminar() { const viva = boca.viva; boca.viva = null; viva?.onend?.(); },
  };
  class FakeUtterance { text: string; lang = 'es'; onend?: () => void; onerror?: () => void; constructor(texto: string) { this.text = texto; } }
  vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
  vi.stubGlobal('speechSynthesis', {
    speak(utterance: { text: string; onend?: () => void }) { boca.spoken.push(utterance.text); boca.viva = utterance; },
    cancel() { boca.cancelled += 1; boca.viva = null; },
  });
  return boca;
}

/** WR IA comprobada, consentida y con puerto de puente que responde a `state` y a `assistant.send`. */
async function abrirMundo(op: { consent?: boolean; listo?: boolean; oido?: string | null; bytes?: number; sinMime?: boolean } = {}) {
  vi.resetModules();
  const navegador = stubNavegador({ bytes: op.bytes, sinMime: op.sinMime });
  const boca = stubVoz();
  const port = {
    sent: [] as Pedido[],
    onmessage: null as null | ((event: { data: string }) => void),
    postMessage(raw: string) {
      const pedido = JSON.parse(raw) as Pedido;
      port.sent.push(pedido);
      if (pedido.method === 'state') {
        port.answer({ id: pedido.id, result: { access: { checked: true, allowed: true, blocked: false, expiresAt: 0 }, selfId: '42', ready: true } });
      }
      if (pedido.method === 'assistant.send') port.answer({ id: pedido.id, result: true });
    },
    answer(value: Record<string, unknown>) { port.onmessage?.({ data: JSON.stringify(value) }); },
  };
  vi.stubGlobal('window', { WRGramNative: port });
  const viajes: { url: string; init: Record<string, unknown> }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: unknown, init?: Record<string, unknown>) => {
    const target = String(url);
    viajes.push({ url: target, init: init ?? {} });
    if (target === '/api/v1/assistant/status') {
      return new Response(JSON.stringify({ state: op.listo === false ? 'not-configured' : 'ready', provider: 'groq', model: 'openai/gpt-oss-20b' }), { status: 200 });
    }
    if (target === '/api/v1/assistant/transcribe') {
      return op.oido === null
        ? new Response(JSON.stringify({ message: 'Groq está caído.' }), { status: 503 })
        : new Response(JSON.stringify({ text: op.oido ?? 'apaga la luz' }), { status: 200 });
    }
    return new Response('{}', { status: 200 });
  }));
  const bridge = await import('./bridge');
  const asistente = await import('./web-assistant');
  const duplex = await import('./web-assistant-voice');
  asistente.assistantOperation('assistant.status', {}, () => undefined);
  await vi.waitFor(() => expect(asistente.assistantFrame().ready).toBe(true));
  if (op.consent !== false) asistente.assistantOperation('assistant.consent', { value: true }, () => undefined);
  return { bridge, asistente, duplex, port, viajes, boca, ...navegador };
}

/** Levanta el micro y cierra el primer turno: devuelve los cuadros que vio la pantalla. */
async function dictado(mundo: Awaited<ReturnType<typeof abrirMundo>>, pide: { enabled?: boolean; duplex?: boolean } = {}) {
  const cuadros: Cuadro[] = [];
  mundo.duplex.onAssistantVoice(cuadro => cuadros.push({ ...cuadro }));
  await mundo.duplex.assistantVoice({ enabled: true, duplex: false, ...pide });
  mundo.sensor.loud = true;
  await vi.advanceTimersByTimeAsync(200);
  mundo.sensor.loud = false;
  await vi.advanceTimersByTimeAsync(1_100);
  await vi.advanceTimersByTimeAsync(10);
  return cuadros;
}

const contesta = (mundo: Awaited<ReturnType<typeof abrirMundo>>) => mundo.port.answer({
  event: 'state', state: { assistant: { state: 'Proveedor Groq disponible', ready: true, busy: false, consent: true, error: '', turns: TURNO } },
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('el duplex de WR IA en el navegador', () => {
  it('sin proveedor comprobado no se abre el micrófono', async () => {
    vi.resetModules();
    const navegador = stubNavegador();
    vi.stubGlobal('window', { WRGramNative: { postMessage: () => undefined, onmessage: null } });
    const duplex = await import('./web-assistant-voice');
    await expect(duplex.assistantVoice({ enabled: true })).rejects.toThrow(SIN_ASISTENTE);
    expect(navegador.getUserMedia).not.toHaveBeenCalled();
  });

  it('un navegador sin micrófono no finge la escucha', async () => {
    const mundo = await abrirMundo();
    vi.stubGlobal('navigator', {});
    await expect(mundo.duplex.assistantVoice({ enabled: true })).rejects.toThrow(SIN_NAVEGADOR);
  });

  it('el contenedor que el navegador no sabe escribir se rechaza antes del permiso', async () => {
    const mundo = await abrirMundo({ sinMime: true });
    const antes = mundo.getUserMedia.mock.calls.length;
    await expect(mundo.duplex.assistantVoice({ enabled: true })).rejects.toThrow(SIN_FORMATO);
    expect(mundo.getUserMedia).toHaveBeenCalledTimes(antes);
  });

  it('decirle no al micrófono deja el cuadro apagado', async () => {
    const mundo = await abrirMundo();
    const callado = mundo.duplex.assistantVoiceFrame();
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: vi.fn(async () => { throw new Error('NotAllowedError'); }) } });
    await expect(mundo.duplex.assistantVoice({ enabled: true })).rejects.toThrow(SIN_PERMISO);
    expect(callado).toMatchObject({ live: false, phase: 'Micrófono apagado', level: 0, heard: '' });
  });

  it('levanta el micrófono, pinta el medidor y transcribe lo que oyó', async () => {
    const mundo = await abrirMundo();
    vi.useFakeTimers();
    const cuadros = await dictado(mundo);
    expect(mundo.getUserMedia).toHaveBeenCalledWith({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
    expect(mundo.recorders[0].init).toMatchObject({ mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 48000 });
    expect(cuadros[1]).toMatchObject({ live: true, duplex: false, phase: 'Escuchando', voice: true });
    expect(cuadros.some(cuadro => cuadro.level > 0)).toBe(true);
    expect(cuadros.map(cuadro => cuadro.phase)).toContain('Transcribiendo');
    const viaje = mundo.viajes.find(entry => entry.url === '/api/v1/assistant/transcribe');
    expect(viaje?.init.method).toBe('POST');
    expect(viaje?.init.credentials).toBe('omit');
    expect(viaje?.init.redirect).toBe('error');
    expect(viaje?.init.headers).toMatchObject({ 'content-type': 'audio/webm', 'cache-control': 'no-store' });
    expect(viaje?.init.body).toBeInstanceOf(Blob);
    expect(cuadros.at(-1)).toMatchObject({ heard: 'apaga la luz', phase: 'Pensando' });
    // Lo dictado entra por el puente con el nombre que Android sí declara; por el rpc del miniPC no pasa.
    expect(mundo.port.sent.filter(pedido => pedido.method === 'assistant.send').map(pedido => pedido.params.text)).toEqual(['apaga la luz']);
    expect(mundo.port.sent.some(pedido => pedido.method === 'assistant.voice')).toBe(false);
    contesta(mundo);
    await vi.advanceTimersByTimeAsync(10);
    expect(mundo.boca.spoken).toEqual(['la apago']);
    expect(cuadros.at(-1)).toMatchObject({ phase: 'Hablando' });
    await mundo.duplex.assistantVoice({ enabled: false });
  });

  it('a duplex apagado el grabador se detiene mientras habla y se reabre después', async () => {
    const mundo = await abrirMundo();
    vi.useFakeTimers();
    const cuadros = await dictado(mundo);
    contesta(mundo);
    await vi.advanceTimersByTimeAsync(10);
    expect(mundo.recorders).toHaveLength(1); // Cerrado el turno: no hay segunda toma mientras suena el sintetizador.
    expect(cuadros.at(-1)).toMatchObject({ phase: 'Hablando' });
    mundo.boca.terminar();
    await vi.advanceTimersByTimeAsync(10);
    expect(mundo.recorders).toHaveLength(2);
    expect(cuadros.at(-1)).toMatchObject({ live: true, phase: 'Escuchando' });
    await mundo.duplex.assistantVoice({ enabled: false });
  });

  it('a duplex abierto el micrófono sigue escuchando y interrumpir calla la locución', async () => {
    const mundo = await abrirMundo();
    vi.useFakeTimers();
    const cuadros = await dictado(mundo, { duplex: true });
    expect(cuadros[1]).toMatchObject({ duplex: true, phase: 'Escuchando · duplex' });
    contesta(mundo);
    await vi.advanceTimersByTimeAsync(10);
    expect(mundo.boca.spoken).toEqual(['la apago']);
    expect(cuadros.at(-1)).toMatchObject({ phase: 'Hablando · interrumpible' });
    expect(mundo.recorders).toHaveLength(1); // Con el micro levantado la misma toma sigue grabando.
    mundo.sensor.loud = true;
    await vi.advanceTimersByTimeAsync(300);
    expect(mundo.boca.cancelled).toBe(1);
    expect(cuadros.at(-1)).toMatchObject({ phase: 'Escuchando' });
    await mundo.duplex.assistantVoice({ enabled: false });
  });

  it('el modo se puede cambiar con el micrófono ya levantado', async () => {
    const mundo = await abrirMundo();
    vi.useFakeTimers();
    const cuadros: Cuadro[] = [];
    mundo.duplex.onAssistantVoice(cuadro => cuadros.push({ ...cuadro }));
    await mundo.duplex.assistantVoice({ enabled: true });
    expect(await mundo.duplex.assistantVoice({ duplex: true })).toBe(true);
    expect(cuadros.at(-1)).toMatchObject({ live: true, duplex: true, phase: 'Escuchando · duplex' });
    await mundo.duplex.assistantVoice({ enabled: false });
  });

  it('el modo no se puede cambiar con el micrófono bajado', async () => {
    const mundo = await abrirMundo();
    await expect(mundo.duplex.assistantVoice({ duplex: true })).rejects.toThrow(SIN_MODE);
  });

  it('el servidor que no oye se cuenta con su frase y el turno sigue abierto', async () => {
    const mundo = await abrirMundo({ oido: null });
    vi.useFakeTimers();
    const cuadros = await dictado(mundo);
    expect(cuadros.at(-1)!.phase).toBe('Groq está caído.');
    expect(cuadros.at(-1)!.heard).toBe('');
    expect(mundo.recorders).toHaveLength(2);
    expect(mundo.port.sent.some(pedido => pedido.method === 'assistant.send')).toBe(false);
    await mundo.duplex.assistantVoice({ enabled: false });
  });

  it('lo que no llega al primer byte no viaja a ningún servidor', async () => {
    const mundo = await abrirMundo({ bytes: 0 });
    vi.useFakeTimers();
    const cuadros = await dictado(mundo);
    expect(mundo.viajes.some(viaje => viaje.url === '/api/v1/assistant/transcribe')).toBe(false);
    expect(mundo.recorders).toHaveLength(2);
    expect(cuadros.at(-1)).toMatchObject({ live: true, heard: '' });
    await mundo.duplex.assistantVoice({ enabled: false });
  });

  it('callar suelta las pistas, cierra el grafo y apaga el cuadro', async () => {
    const mundo = await abrirMundo();
    vi.useFakeTimers();
    const cuadros: Cuadro[] = [];
    mundo.duplex.onAssistantVoice(cuadro => cuadros.push({ ...cuadro }));
    await mundo.duplex.assistantVoice({ enabled: true, duplex: true });
    await mundo.duplex.assistantVoice({ enabled: false });
    expect(mundo.tracks.every(pista => pista.stopped)).toBe(true);
    expect(mundo.audio.closed).toBe(1);
    expect(cuadros.at(-1)).toMatchObject({ live: false, duplex: false, level: 0, heard: '', phase: 'Micrófono apagado' });
  });

  it('cerrar sesión calla el micrófono, como hace con la conversación escrita', async () => {
    const mundo = await abrirMundo();
    vi.useFakeTimers();
    await mundo.duplex.assistantVoice({ enabled: true, duplex: true });
    mundo.duplex.callaAssistantVoice();
    expect(mundo.tracks.every(pista => pista.stopped)).toBe(true);
    expect(mundo.duplex.assistantVoiceFrame()).toMatchObject({ live: false, duplex: false, heard: '' });
    // Y el cuadro vuelve a su rótulo de siempre: la pantalla no se queda a media frase.
    const otra = await abrirMundo();
    expect(otra.duplex.assistantVoiceFrame().phase).toBe('Micrófono apagado');
  });

  it('el cuadro que se entrega es siempre una copia', async () => {
    const mundo = await abrirMundo();
    const primero = mundo.duplex.assistantVoiceFrame();
    primero.live = true;
    primero.phase = 'inventado';
    expect(mundo.duplex.assistantVoiceFrame()).toMatchObject({ live: false, phase: 'Micrófono apagado' });
  });
});
