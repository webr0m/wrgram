import { afterEach, describe, expect, it, vi } from 'vitest';
import { browserOperation } from './web-browser';
import { NO_BROWSER_MIC, NO_VOICE_FORMAT, VOICE_BUSY, VOICE_DENIED_MIC, VOICE_EMPTY, VOICE_NONE, voiceWaveform } from './web-voice';
import { createHttpPort } from './httpPort';

type Track = { stopped: boolean; stop(): void };
type Fake = { started: boolean; init: Record<string, unknown>; ondataavailable?: (event: { data: Blob }) => void; onstop?: () => void; onerror?: () => void; start(): void; stop(): void };

/** La amplitud con la que se llena la onda: `getMaxAmplitude` de Android llega a 32767 y el byte solo da 128 pasos. */
const AMPLITUDE = 12_032;
const BYTES = 40_000;

/**
 * El mundo del navegador: un micrófono con pistas detenibles, un analizador que devuelve una onda plana con la
 * amplitud pedida y un grabador que al detenerse entrega las bytes que el puente sube. Lo mismo que hace
 * `NativeBridge.java:104` con `MediaRecorder.getMaxAmplitude` y `:4937-4938` con el m4a.
 */
function stubBrowser(options: { mime?: string; grant?: boolean; bytes?: number; amplitude?: number } = {}) {
  const mime = options.mime ?? 'audio/mp4';
  const tracks: Track[] = [{ stopped: false, stop() { this.stopped = true; } }];
  const stream = { getTracks: () => tracks };
  const recorders: Fake[] = [];
  const audio = { closed: 0 };
  class FakeRecorder {
    static isTypeSupported = (candidate: string) => candidate === mime;
    started = false;
    ondataavailable?: (event: { data: Blob }) => void;
    onstop?: () => void;
    onerror?: () => void;
    init: Record<string, unknown>;
    constructor(_stream: unknown, init: Record<string, unknown>) {
      this.init = init;
      recorders.push(this);
    }
    start() { this.started = true; }
    stop() {
      if (!this.started) return;
      this.started = false;
      this.ondataavailable?.({ data: new Blob([new Uint8Array(options.bytes ?? BYTES)], { type: mime }) });
      this.onstop?.();
    }
  }
  vi.stubGlobal('MediaRecorder', FakeRecorder);
  vi.stubGlobal('AudioContext', class {
    createAnalyser() {
      return {
        fftSize: 512,
        getByteTimeDomainData(buffer: Uint8Array) { buffer.fill(128 + Math.round((options.amplitude ?? AMPLITUDE) / 256)); },
      };
    }
    createMediaStreamSource() { return { connect: () => undefined }; }
    close() { audio.closed += 1; return Promise.resolve(); }
  });
  const getUserMedia = options.grant === false
    ? vi.fn(async () => { throw new Error('PermissionDeniedError'); })
    : vi.fn(async () => stream);
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
  const calls: { url: string; init: Record<string, any> }[] = [];
  vi.stubGlobal('fetch', async (url: string, init: Record<string, any>) => {
    calls.push({ url, init });
    return new Response(JSON.stringify({ token: 'nota-voz-token-1', name: 'Nota de voz.m4a', mime, size: options.bytes ?? BYTES, kind: 'voiceNote' }), { status: 200, headers: { 'content-type': 'application/json' } });
  });
  return { tracks, recorders, audio, getUserMedia, calls };
}

const barsOf = (value: unknown) => Uint8Array.from(atob(String(value)), char => char.charCodeAt(0));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('la nota de voz grabada por el navegador', () => {
  it('abre el micrófono, responde true y no deja arrancar una segunda toma', async () => {
    const world = stubBrowser();
    expect(await browserOperation('voice.start', {})).toBe(true);
    expect(world.getUserMedia).toHaveBeenCalledWith({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
    expect(world.recorders[0].init).toMatchObject({ mimeType: 'audio/mp4', audioBitsPerSecond: 64000 });
    expect(world.recorders[0].started).toBe(true);
    await expect(browserOperation('voice.start', {})).rejects.toThrow(VOICE_BUSY);
    expect(await browserOperation('voice.cancel', {})).toBe(true);
  });
  it('el contenedor que el navegador no sabe escribir se niega antes de pedir el micrófono', async () => {
    const world = stubBrowser({ mime: 'audio/webm;codecs=opus' });
    await expect(browserOperation('voice.start', {})).rejects.toThrow(NO_VOICE_FORMAT);
    expect(world.getUserMedia).not.toHaveBeenCalled();
  });
  it('un navegador sin micrófono no finge la grabación', async () => {
    stubBrowser();
    vi.stubGlobal('navigator', {});
    await expect(browserOperation('voice.start', {})).rejects.toThrow(NO_BROWSER_MIC);
  });
  it('decirle no al micrófono es la frase de Android del permiso denegado', async () => {
    stubBrowser({ grant: false });
    await expect(browserOperation('voice.start', {})).rejects.toThrow(VOICE_DENIED_MIC);
  });
  it('sube la toma con sus cabeceras y devuelve el vale que la tarjeta envía', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-26T10:00:00Z'));
    const world = stubBrowser();
    expect(await browserOperation('voice.start', {})).toBe(true);
    await vi.advanceTimersByTimeAsync(9_000);
    // `:4950` devuelve justamente este triple: ni la ruta del miniPC ni las bytes pasan por aquí.
    expect(await browserOperation('voice.finish', {})).toEqual({ token: 'nota-voz-token-1', duration: 9, size: BYTES });
    const init = world.calls[0].init;
    expect(world.calls[0].url).toBe('/api/v1/telegram/upload');
    expect(init.credentials).toBe('same-origin');
    expect(init.body).toBeInstanceOf(Blob);
    expect(init.headers).toMatchObject({
      'content-type': 'application/octet-stream', 'x-wrgram-client': 'web', 'x-wrgram-voice': '1',
      'x-wrgram-mime': 'audio/mp4', 'x-wrgram-duration': '9',
    });
    expect(decodeURIComponent(init.headers['x-wrgram-name'])).toBe('Nota de voz.m4a');
    const bars = barsOf(init.headers['x-wrgram-waveform']);
    // Noventa muestras de 12 032 sobre 32 767: la raíz de `:4943` deja diecinueve barras de cinco bits.
    expect(bars.length).toBe(90);
    expect(bars.every(bar => bar === 19)).toBe(true);
    // Soltado el micrófono y cerrado el grafo: la nota ya no está en curso.
    expect(world.tracks[0].stopped).toBe(true);
    expect(world.audio.closed).toBe(1);
    await expect(browserOperation('voice.finish', {})).rejects.toThrow(VOICE_NONE);
  });
  it('lo que no llega al KiB de Android está vacío y no se sube', async () => {
    const world = stubBrowser({ bytes: 512 });
    await browserOperation('voice.start', {});
    await expect(browserOperation('voice.finish', {})).rejects.toThrow(VOICE_EMPTY);
    expect(world.calls).toEqual([]);
    expect(world.tracks[0].stopped).toBe(true);
  });
  it('los sesenta segundos apagan el sensor, avisan con el campo del estado y la toma sigue siendo enviable', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-26T10:00:00Z'));
    const world = stubBrowser();
    const noticed: Record<string, unknown>[] = [];
    expect(await browserOperation('voice.start', {}, state => noticed.push(state as Record<string, unknown>))).toBe(true);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(noticed).toEqual([{ voiceAutoStopped: true }]);
    expect(world.recorders[0].started).toBe(false);
    expect(world.tracks[0].stopped).toBe(true);
    // `:104` corta el muestreador pero la persona todavía puede enviar lo grabado.
    expect(await browserOperation('voice.finish', {})).toMatchObject({ token: 'nota-voz-token-1', duration: 60 });
    expect(world.calls).toHaveLength(1);
  });
  it('cancelar sin grabación responde false, como el `a.ok(false)` de `:4953`', async () => {
    const world = stubBrowser();
    expect(await browserOperation('voice.cancel', {})).toBe(false);
    await browserOperation('voice.start', {});
    expect(await browserOperation('voice.cancel', {})).toBe(true);
    expect(await browserOperation('voice.cancel', {})).toBe(false);
    expect(world.calls).toEqual([]);
    expect(world.tracks[0].stopped).toBe(true);
  });
  it('la forma se recorta a cien barras con la raíz de la amplitud', () => {
    expect(voiceWaveform([]).length).toBe(0);
    expect(voiceWaveform(new Array(600).fill(32767))).toEqual(new Uint8Array(100).fill(31));
    expect(voiceWaveform(new Array(600).fill(0))).toEqual(new Uint8Array(100));
    // Cincuenta muestras dan cincuenta barras: el recorte es el `min(100, size)` de `:4943`.
    expect(voiceWaveform(new Array(50).fill(16384))).toEqual(new Uint8Array(50).fill(22));
    expect(voiceWaveform(new Array(400).fill(32767)).length).toBe(100);
  });
  it('el puente http entrega el vale y publica el corte como frame de estado', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-26T10:00:00Z'));
    stubBrowser();
    const frames: Record<string, unknown>[] = [];
    const port = createHttpPort({
      fetchImpl: async () => ({ json: async () => ({ enabled: true, active: true, auth: { step: 'ready' } }) }),
      SourceImpl: class { addEventListener() {} close() {} },
    });
    port.onmessage = event => frames.push(JSON.parse(event.data) as Record<string, unknown>);
    await port.postMessage(JSON.stringify({ id: '1', method: 'voice.start', params: {} }));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(frames).toContainEqual({ event: 'state', state: { voiceAutoStopped: true } });
    await port.postMessage(JSON.stringify({ id: '2', method: 'voice.finish', params: {} }));
    expect(frames.at(-1)).toMatchObject({ id: '2', result: { token: 'nota-voz-token-1', duration: 60 } });
    port.close();
  });
});
