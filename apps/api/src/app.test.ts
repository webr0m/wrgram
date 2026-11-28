import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { ProviderError } from '@wrgram/ai-providers';
import { buildApp } from './app';

describe('API propia de WRGram', () => {
  const app = buildApp({ logger: false, telegram: false });
  afterEach(async () => { await app.close(); });
  it('expone salud y catálogo, sin recibir sesiones de Telegram', async () => {
    const health = await app.inject({ method: 'GET', url: '/health' });
    expect(health.statusCode).toBe(200);
    expect(health.json().service).toBe('wrgram-api');
    const catalog = await app.inject({ method: 'GET', url: '/v1/plugins' });
    expect(catalog.json().plugins).toHaveLength(3);
    expect((await app.inject({ method: 'POST', url: '/sessions', payload: {} })).statusCode).toBe(404);
    const telegram = await app.inject({ method: 'GET', url: '/v1/telegram/status' });
    expect(telegram.json()).toMatchObject({ enabled: false });
  });
});

/** Ronda EE: la ruta del dictado, cruda por contrato y con el techo de cuatro megas propio. */
describe('el dictado del modo duplex en la API', () => {
  const oye: { bytes?: Uint8Array; mime?: string; signal?: AbortSignal }[] = [];
  const app = buildApp({
    logger: false,
    telegram: false,
    assistant: {
      id: 'groq',
      status: async () => ({ state: 'ready', provider: 'groq', model: 'gpt-oss', pricing: 'free-tier' }),
      chat: async () => ({ message: '', proposals: [], model: 'gpt-oss', provider: 'groq' }),
      transcribe: async (bytes: Uint8Array, mime: string, signal?: AbortSignal) => { oye.push({ bytes, mime, signal }); return 'apaga la luz'; },
    },
  } as never);
  afterAll(async () => { await app.close(); });
  const viaja = (payload: Buffer | string, headers: Record<string, string> = {}) =>
    app.inject({ method: 'POST', url: '/v1/assistant/transcribe', headers: { 'content-type': 'audio/webm', ...headers }, payload: payload as never });
  it('oye el audio crudo y devuelve solo texto', async () => {
    const response = await viaja(Buffer.from('audio-falso'), { 'content-type': 'audio/webm;codecs=opus' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ text: 'apaga la luz', provider: 'groq' });
    expect(response.headers['cache-control']).toBe('no-store');
    expect(oye).toHaveLength(1);
    expect(oye[0].mime).toBe('audio/webm');
    expect(oye[0].bytes?.byteLength).toBe(11);
    expect(oye[0].signal).toBeInstanceOf(AbortSignal);
  });
  it('no lee el cuerpo de quien no manda audio ni el de un proveedor sin oído', async () => {
    expect((await viaja(JSON.stringify({ hola: 'mundo' }), { 'content-type': 'application/json' })).statusCode).toBe(415);
    const mudo = buildApp({ logger: false, telegram: false, assistant: {
      id: 'groq',
      status: async () => ({ state: 'ready', provider: 'groq', model: 'gpt-oss', pricing: 'free-tier' }),
      chat: async () => ({ message: '', proposals: [], model: 'gpt-oss', provider: 'groq' }),
    } } as never);
    const callada = await mudo.inject({ method: 'POST', url: '/v1/assistant/transcribe', headers: { 'content-type': 'audio/webm' }, payload: Buffer.from('x') });
    expect(callada.statusCode).toBe(503);
    expect(callada.json().message).toContain('no transcribe audio');
    await mudo.close();
  });
  it('cuenta las bytes del viaje y pide al menos una', async () => {
    expect((await viaja(Buffer.alloc(0))).statusCode).toBe(400);
    expect((await viaja(Buffer.alloc(4 * 1024 * 1024 + 1))).statusCode).toBe(413);
    expect(oye).toHaveLength(1); // Las dos subidas malas nunca llegaron al modelo.
  });
  it('devuelve la negativa del proveedor con su propio código', async () => {
    const enfermo = buildApp({ logger: false, telegram: false, assistant: {
      id: 'groq',
      status: async () => ({ state: 'ready', provider: 'groq', model: 'gpt-oss', pricing: 'free-tier' }),
      chat: async () => ({ message: '', proposals: [], model: 'gpt-oss', provider: 'groq' }),
      transcribe: async () => { throw new ProviderError('Groq no pudo oír el dictado. Comprueba el modelo, las cuotas y el estado del servicio.', 502); },
    } } as never);
    const respuesta = await enfermo.inject({ method: 'POST', url: '/v1/assistant/transcribe', headers: { 'content-type': 'audio/webm' }, payload: Buffer.from('x') });
    expect(respuesta.statusCode).toBe(502);
    expect(respuesta.json().message).toContain('Groq no pudo oír');
    await enfermo.close();
    const roto = buildApp({ logger: false, telegram: false, assistant: {
      id: 'groq',
      status: async () => ({ state: 'ready', provider: 'groq', model: 'gpt-oss', pricing: 'free-tier' }),
      chat: async () => ({ message: '', proposals: [], model: 'gpt-oss', provider: 'groq' }),
      transcribe: async () => { throw new TypeError('socket closed'); },
    } } as never);
    expect((await roto.inject({ method: 'POST', url: '/v1/assistant/transcribe', headers: { 'content-type': 'audio/webm' }, payload: Buffer.from('x') })).json().message)
      .toBe('El servicio de IA no está disponible. Revisa el proveedor configurado.');
    await roto.close();
  });
});
