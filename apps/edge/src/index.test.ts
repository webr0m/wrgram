import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import worker, { type Env } from './index';

const origin = 'https://wrgram.webrom.cc';
const payload = { messages: [{ role: 'user', content: 'Una idea propia.' }], consent: true, provider: 'groq' };

function environment(overrides: Partial<Env> = {}): Env {
  return {
    ASSETS: { fetch: vi.fn().mockResolvedValue(new Response('WRGram web')) },
    WRGRAM_AI_LIMITER: { limit: vi.fn().mockResolvedValue({ success: true }) },
    WRGRAM_GIF_LIMITER: { limit: vi.fn().mockResolvedValue({ success: true }) },
    WRGRAM_AI_ENABLED: 'false',
    ...overrides,
  };
}

function post(body: unknown = payload, headers: Record<string, string> = {}) {
  return new Request(`${origin}/api/v1/assistant/chat`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body),
  });
}

afterEach(() => { vi.restoreAllMocks(); });

describe('alpha pública en Cloudflare', () => {
  it('sirve los archivos web y la salud por separado', async () => {
    const env = environment();
    expect(await (await worker.fetch(new Request(origin), env)).text()).toBe('WRGram web');
    const response = await worker.fetch(new Request(`${origin}/api/health`), env);
    expect(await response.json()).toMatchObject({ service: 'wrgram-edge', telegram: 'demo' });
    expect(response.headers.get('cache-control')).toBe('no-store');
  });
  it('deshabilita IA de forma segura sin llamar a Groq ni exponer secretos', async () => {
    const transport = vi.spyOn(globalThis, 'fetch');
    const env = environment({ GROQ_API_KEY: 'test-not-a-real-secret' });
    const status = await worker.fetch(new Request(`${origin}/api/v1/assistant/status`), env);
    expect(await status.json()).toMatchObject({ state: 'not-configured', deployment: 'public-alpha' });
    const response = await worker.fetch(post(), env);
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain('test-not-a-real-secret');
    expect(transport).not.toHaveBeenCalled();
  });
  it('no habilita generación aunque se active la bandera sin clave', async () => {
    expect((await worker.fetch(post(), environment({ WRGRAM_AI_ENABLED: 'true' }))).status).toBe(503);
  });
  it('valida cuota, origen, proveedor y consentimiento antes de contactar la IA', async () => {
    const transport = vi.spyOn(globalThis, 'fetch');
    const env = environment({ WRGRAM_AI_ENABLED: 'true', GROQ_API_KEY: 'test' });
    expect((await worker.fetch(post(payload, { origin: 'https://other.example' }), env)).status).toBe(403);
    expect((await worker.fetch(post({ ...payload, consent: false }), env)).status).toBe(400);
    expect((await worker.fetch(post({ ...payload, provider: 'ollama' }), env)).status).toBe(409);
    expect((await worker.fetch(post(), { ...env, WRGRAM_AI_LIMITER: { limit: async () => ({ success: false }) } })).status).toBe(429);
    expect(transport).not.toHaveBeenCalled();
  });
  it('rechaza rutas, métodos y cuerpos no admitidos', async () => {
    const env = environment({ WRGRAM_AI_ENABLED: 'true', GROQ_API_KEY: 'test' });
    expect((await worker.fetch(new Request(`${origin}/api/not-found`), env)).status).toBe(404);
    expect((await worker.fetch(new Request(`${origin}/api/v1/assistant/chat`), env)).status).toBe(405);
    expect((await worker.fetch(new Request(`${origin}/api/v1/assistant/chat`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: 'hello' }), env)).status).toBe(415);
    expect((await worker.fetch(new Request(`${origin}/api/v1/assistant/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: 'invalid' }), env)).status).toBe(400);
    expect((await worker.fetch(post({ messages: 'x'.repeat(200_000) }), env)).status).toBe(413);
  });
  it('devuelve texto y propuestas, sin ejecutar las herramientas de Groq', async () => {
    const transport = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content: 'Una respuesta real del proveedor simulado en esta prueba.' } }] })));
    const response = await worker.fetch(post(), environment({ WRGRAM_AI_ENABLED: 'true', GROQ_API_KEY: 'test' }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ provider: 'groq', proposals: [] });
    expect(transport).toHaveBeenCalledTimes(1);
  });
});

const giphyAnswer = JSON.stringify({
  data: [
    { id: 'Saludo3x', title: 'Saludo', images: {
      fixed_width: { url: 'https://media0.giphy.com/media/Saludo3x/giphy.gif?cid=api', width: '200', height: '120', frames: '50' },
      fixed_width_small_still: { url: 'https://media1.giphy.com/media/Saludo3x/giphy_s.gif?cid=api', width: '100', height: '60' },
    } },
    { id: 'Fuga9x', title: 'Fuga', images: {
      fixed_width: { url: 'https://suplantacion.example.net/x.gif', width: '200', height: '120', frames: '50' },
      fixed_width_small_still: { url: 'https://media1.giphy.com/media/Fuga9x/giphy_s.gif', width: '100', height: '60' },
    } },
  ],
});

function tokenOf(url: string): string {
  return btoa(encodeURIComponent(url)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

describe('búsqueda de GIF por Giphy a través del edge', () => {
  it('no consulta Giphy ni filtra la clave cuando falta', async () => {
    const transport = vi.spyOn(globalThis, 'fetch');
    const response = await worker.fetch(new Request(`${origin}/api/v1/gifs/search?q=hola`), environment());
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain('giphy.com');
    expect(transport).not.toHaveBeenCalled();
  });
  it('traduce los resultados a rutas propias y descarta archivos de otro host', async () => {
    const transport = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(giphyAnswer));
    const env = environment({ GIPHY_API_KEY: 'clave-de-prueba' });
    const body = await (await worker.fetch(new Request(`${origin}/api/v1/gifs/search?q=saludo`), env)).json() as { items: Record<string, unknown>[] };
    expect(transport).toHaveBeenCalledTimes(1);
    expect(transport.mock.calls[0][0]).toBeInstanceOf(URL);
    expect(String(transport.mock.calls[0][0])).toContain('api_key=clave-de-prueba');
    expect(String(transport.mock.calls[0][0])).toContain('q=saludo');
    expect(body.items).toHaveLength(1);
    expect(Object.keys(body.items[0]).join()).toBe('id,preview,animation,width,height,duration');
    expect(body.items[0]).toMatchObject({ id: 'Saludo3x', width: 200, height: 120, duration: 2 });
    expect(JSON.stringify(body)).not.toContain('giphy.com');
    expect(JSON.stringify(body)).not.toContain('clave-de-prueba');
    expect(String(body.items[0].preview)).toMatch(new RegExp(`^${origin}/api/v1/gifs/media/[A-Za-z0-9_-]+$`));
  });
  it('usa la lista en tendencia sin término y corta al exceder la cuota', async () => {
    const transport = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(giphyAnswer));
    expect((await worker.fetch(new Request(`${origin}/api/v1/gifs/search`), environment({ GIPHY_API_KEY: 'clave' }))).status).toBe(200);
    expect(String(transport.mock.calls[0][0])).toContain('/gifs/trending');
    expect(String(transport.mock.calls[0][0])).not.toContain('q=');
    const limited = environment({ GIPHY_API_KEY: 'clave', WRGRAM_GIF_LIMITER: { limit: async () => ({ success: false }) } });
    expect((await worker.fetch(new Request(`${origin}/api/v1/gifs/search?q=saludo`), limited)).status).toBe(429);
    expect((await worker.fetch(new Request(`${origin}/api/v1/gifs/search`), environment({ GIPHY_API_KEY: 'clave' }))).status).toBe(200);
  });
  it('sirve el archivo proxy solo para hosts de Giphy y como imagen inmutable', async () => {
    const env = environment({ GIPHY_API_KEY: 'clave' });
    const gif = 'https://media0.giphy.com/media/Saludo3x/giphy.gif?cid=api';
    const transport = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(Uint8Array.from([71, 73, 70]), { headers: { 'content-type': 'image/gif' } }));
    const served = await worker.fetch(new Request(`${origin}/api/v1/gifs/media/${tokenOf(gif)}`), env);
    expect(served.status).toBe(200);
    expect(served.headers.get('content-type')).toBe('image/gif');
    expect(served.headers.get('cache-control')).toContain('immutable');
    expect(String(transport.mock.calls[0][0])).toBe(gif);
    expect((await worker.fetch(new Request(`${origin}/api/v1/gifs/media/${tokenOf('https://suplantacion.example.net/x.gif')}`), env)).status).toBe(404);
    expect((await worker.fetch(new Request(`${origin}/api/v1/gifs/media/no-es-un-token`), env)).status).toBe(404);
    expect(transport).toHaveBeenCalledTimes(1);
  });
  it('rechaza el proxy cuando el origen no responde o no es una imagen', async () => {
    const env = environment({ GIPHY_API_KEY: 'clave' });
    const target = tokenOf('https://media0.giphy.com/media/Saludo3x/giphy.gif');
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('hola', { status: 500 }));
    expect((await worker.fetch(new Request(`${origin}/api/v1/gifs/media/${target}`), env)).status).toBe(404);
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('<html/>', { headers: { 'content-type': 'text/html' } }));
    expect((await worker.fetch(new Request(`${origin}/api/v1/gifs/media/${target}`), env)).status).toBe(404);
  });
});

const tunel = { TG_TUNNEL_URL: 'https://tg.example', CF_ACCESS_CLIENT_ID: 'id-de-access', CF_ACCESS_CLIENT_SECRET: 'secreto-de-access' };

describe('proxy de cuentas hacia el túnel', () => {
  it('reenvía el rpc al túnel con el token de Access y sin búfer', async () => {
    const transport = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('{"id":"1","result":true}', { headers: { 'content-type': 'application/json' } }),
    );
    const response = await worker.fetch(new Request(`${origin}/api/v1/telegram/rpc`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'cf-access-client-id': 'el-del-navegador' },
      body: '{"id":"1","method":"chats.list","params":{}}',
    }), environment(tunel));
    expect(String(transport.mock.calls[0][0])).toBe('https://tg.example/v1/telegram/rpc');
    const init = transport.mock.calls[0][1] as { method: string; headers: Headers; body: ReadableStream };
    expect(init.method).toBe('POST');
    expect(init.headers.get('cf-access-client-id')).toBe('id-de-access');
    expect(init.headers.get('cf-access-client-secret')).toBe('secreto-de-access');
    expect(await new Response(init.body).text()).toBe('{"id":"1","method":"chats.list","params":{}}');
    expect(await response.json()).toEqual({ id: '1', result: true });
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('x-accel-buffering')).toBe('no');
  });
  it('conserva la cookie de sesión y la consulta del transporte', async () => {
    const transport = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('event: ok\n\n', {
      headers: { 'content-type': 'text/event-stream', 'set-cookie': 'wrgram_tg=abcd; HttpOnly; SameSite=Strict; Path=/' },
    }));
    const response = await worker.fetch(new Request(`${origin}/api/v1/telegram/updates?chat=7`, {
      headers: { cookie: 'wrgram_tg=abcd' },
    }), environment(tunel));
    const [direcion, init] = transport.mock.calls[0] as [URL, { method: string; headers: Headers }];
    expect(String(direcion)).toBe('https://tg.example/v1/telegram/updates?chat=7');
    expect(init.method).toBe('GET');
    expect(init.headers.get('cookie')).toBe('wrgram_tg=abcd');
    expect(response.headers.get('content-type')).toBe('text/event-stream');
    expect(response.headers.get('set-cookie')).toContain('wrgram_tg=abcd');
  });
  it('no inventa un túnel ni reenvía métodos que el api no admite', async () => {
    const transport = vi.spyOn(globalThis, 'fetch');
    const sinTunel = await worker.fetch(new Request(`${origin}/api/v1/telegram/rpc`, { method: 'POST', body: '{}' }), environment());
    expect(sinTunel.status).toBe(503);
    expect(await sinTunel.text()).toContain('El servidor de cuentas no está accesible ahora.');
    expect((await worker.fetch(new Request(`${origin}/api/v1/telegram/rpc`, { method: 'DELETE' }), environment(tunel))).status).toBe(405);
    expect(transport).not.toHaveBeenCalled();
  });
  it('no entrega al navegador la cookie de máquina de Access, pero conserva las cookies de sesión', async () => {
    const headers = new Headers({ 'content-type': 'application/json' });
    const session = 'wrgram_tg=sesion-web; HttpOnly; Secure; SameSite=Strict; Path=/';
    headers.append('set-cookie', 'CF_Authorization=jwt-de-maquina; HttpOnly; Secure; Path=/');
    headers.append('set-cookie', session);
    headers.append('set-cookie', 'cf_authorization=otro-jwt; Expires=Wed, 25 Nov 2026 12:00:00 GMT; Path=/');
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { headers }));
    const response = await worker.fetch(new Request(`${origin}/api/v1/telegram/session`), environment(tunel));
    expect(response.headers.getSetCookie()).toEqual([session]);
    expect(response.headers.get('set-cookie')).not.toContain('jwt');
  });
  it('la salud solo promete rpc cuando el túnel está configurado', async () => {
    expect(await (await worker.fetch(new Request(`${origin}/api/health`), environment())).json())
      .toMatchObject({ telegram: 'demo' });
    const body = await (await worker.fetch(new Request(`${origin}/api/health`), environment(tunel))).json() as Record<string, unknown>;
    // La cifra la lee `scripts/check-web-parity.mjs` de la lista real; aquí se pide al mismo sitio en lugar de
    // anclar un número que caduca cada ronda. Se cuenta el nombre completo, no solo el formado por dos tramos:
    // `state`, `typing` y `authenticate` no llevan punto y una RegExp que lo exija devolvería tres menos.
    const rpc = readFileSync(new URL('../../api/src/telegram/rpc.ts', import.meta.url), 'utf8');
    const lista = /export const WEB_METHODS = \[([\s\S]*?)\] as const/.exec(rpc)?.[1] ?? '';
    const nombres = [...lista.matchAll(/'([a-zA-Z.]+)'/g)].map(match => match[1]);
    expect(nombres).toEqual(expect.arrayContaining(['state', 'typing', 'authenticate']));
    expect(body).toMatchObject({ telegram: 'rpc', methods: nombres.length });
    expect(JSON.stringify(await (await worker.fetch(new Request(`${origin}/api/health`), environment())).json())).not.toContain('methods');
  });
  it('transporta la miniatura binaria sin almacenarla ni enviar la cookie de Access', async () => {
    const bytes = new Uint8Array([255, 216, 255, 224, 1, 2, 3]);
    const headers = new Headers({ 'content-type': 'image/jpeg', vary: 'Cookie' });
    headers.append('set-cookie', 'CF_Authorization=token-de-maquina; Secure; HttpOnly; Path=/');
    const transport = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(bytes, { headers }));
    const response = await worker.fetch(new Request(`${origin}/api/v1/telegram/media/20`, { headers: { cookie: 'wrgram_tg=fixture' } }), environment(tunel));
    expect(String(transport.mock.calls[0][0])).toBe('https://tg.example/v1/telegram/media/20');
    expect((transport.mock.calls[0][1] as { headers: Headers }).headers.get('cookie')).toBe('wrgram_tg=fixture');
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes);
    expect(response.headers.get('content-type')).toBe('image/jpeg');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('vary')).toBe('Cookie');
    expect(response.headers.getSetCookie()).toEqual([]);
  });
  it('traduce un fallo del túnel o un redirect de Access a un error JSON de WRGram', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(Response.redirect('https://access.example/login', 302));
    for (const attempt of [1, 2]) {
      const response = await worker.fetch(new Request(`${origin}/api/v1/telegram/session?attempt=${attempt}`), environment(tunel));
      expect(response.status).toBe(503);
      expect(response.headers.has('location')).toBe(false);
      expect(await response.json()).toMatchObject({ message: 'El servidor de cuentas no está accesible ahora.' });
    }
  });
});

/** Ronda EE: el dictado del modo duplex, servido por el borde con el audio crudo del navegador. */
function dictado(mime = 'audio/webm', bytes = 4096, headers: Record<string, string> = {}) {
  return new Request(`${origin}/api/v1/assistant/transcribe`, {
    method: 'POST',
    headers: { 'Content-Type': mime, ...headers },
    body: new Uint8Array(bytes),
  });
}

describe('el dictado del modo duplex en el borde', () => {
  it('no oye nada mientras la generación esté apagada', async () => {
    const transport = vi.spyOn(globalThis, 'fetch');
    const response = await worker.fetch(dictado(), environment({ GROQ_API_KEY: 'test-not-a-real-secret' }));
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain('test-not-a-real-secret');
    expect(transport).not.toHaveBeenCalled();
  });
  it('rechaza el viaje que no trae audio y el método que no sube nada', async () => {
    const env = environment({ WRGRAM_AI_ENABLED: 'true', GROQ_API_KEY: 'test' });
    expect((await worker.fetch(dictado('application/json'), env)).status).toBe(415);
    expect((await worker.fetch(new Request(`${origin}/api/v1/assistant/transcribe`), env)).status).toBe(405);
    expect((await worker.fetch(dictado('audio/webm', 4096, { origin: 'https://other.example' }), env)).status).toBe(403);
    expect((await worker.fetch(dictado(), { ...env, WRGRAM_AI_LIMITER: { limit: async () => ({ success: false }) } })).status).toBe(429);
  });
  it('corta la subida pasada los cuatro megas del contrato sin leerla entera', async () => {
    const transport = vi.spyOn(globalThis, 'fetch');
    const env = environment({ WRGRAM_AI_ENABLED: 'true', GROQ_API_KEY: 'test' });
    const respuesta = await worker.fetch(dictado('audio/webm', 8, { 'content-length': '5242880' }), env);
    expect(respuesta.status).toBe(413);
    expect(await respuesta.json()).toMatchObject({ message: 'El dictado supera los cuatro megabytes del viaje web.' });
    expect(transport).not.toHaveBeenCalled();
  });
  it('envía el audio al modelo de dictado y devuelve solo texto', async () => {
    const transport = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ text: '  apaga la luz  ' })));
    const response = await worker.fetch(dictado(), environment({ WRGRAM_AI_ENABLED: 'true', GROQ_API_KEY: 'test' }));
    expect(await response.json()).toEqual({ text: 'apaga la luz', provider: 'groq' });
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(String(transport.mock.calls[0][0])).toBe('https://api.groq.com/openai/v1/audio/transcriptions');
    const init = transport.mock.calls[0][1] as { body: FormData; headers: Record<string, string> };
    expect(init.headers.Authorization).toBe('Bearer test');
    expect((init.body.get('file') as File).type).toBe('audio/webm');
    expect((init.body.get('model') as string)).toBe('openai/whisper-large-v3-turbo');
  });
  it('usa el modelo que configure el miniPC y no deja la clave en la respuesta', async () => {
    const transport = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ text: 'hola' })));
    const env = environment({ WRGRAM_AI_ENABLED: 'true', GROQ_API_KEY: 'test', WRGRAM_GROQ_STT_MODEL: 'whisper-large-v3' });
    const response = await worker.fetch(dictado('audio/mp4'), env);
    expect(await response.text()).not.toContain('test');
    const init = transport.mock.calls[0][1] as { body: FormData };
    expect(init.body.get('model')).toBe('whisper-large-v3');
    expect((init.body.get('file') as File).name).toBe('dictado.m4a');
  });
  it('cuenta el cuerpo real cuando el navegador no avisa el tamaño', async () => {
    const transport = vi.spyOn(globalThis, 'fetch');
    const env = environment({ WRGRAM_AI_ENABLED: 'true', GROQ_API_KEY: 'test' });
    const grande = new Request(`${origin}/api/v1/assistant/transcribe`, { method: 'POST', headers: { 'Content-Type': 'audio/webm' }, body: new Uint8Array(4 * 1024 * 1024 + 1) });
    expect((await worker.fetch(grande, env)).status).toBe(413);
    expect(transport).not.toHaveBeenCalled();
    const vacio = new Request(`${origin}/api/v1/assistant/transcribe`, { method: 'POST', headers: { 'Content-Type': 'audio/webm' }, body: new Uint8Array(0) });
    expect((await worker.fetch(vacio, env)).status).toBe(400);
  });
});
