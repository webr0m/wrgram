import { afterEach, describe, expect, it, vi } from 'vitest';
import worker, { type Env } from './index';

const root = 'https://wrgram.webrom.cc/api/v1/assistant/qoder/';
const payload = { provider: 'qoder', consent: true, messages: [{ role: 'user', content: 'Texto propio' }] };
const env = (): Env => ({
  WRGRAM_QODER_ENABLED: 'true', TG_TUNNEL_URL: 'https://backend.example', CF_ACCESS_CLIENT_ID: 'machine-id', CF_ACCESS_CLIENT_SECRET: 'machine-secret',
  WRGRAM_AI_ENABLED: 'true', GROQ_API_KEY: 'groq-must-not-be-used',
  WRGRAM_AI_LIMITER: { limit: vi.fn(async () => ({ success: true })) },
} as unknown as Env);
const chat = (value: unknown = payload, headers = {}) => new Request(`${root}chat`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(value) });
afterEach(() => vi.restoreAllMocks());

describe('Qoder en el Worker: solo proxy dedicado', () => {
  it('permanece inactivo sin configuración completa, aunque Groq esté habilitado', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch');
    const disabled = { ...env(), WRGRAM_QODER_ENABLED: 'false' };
    expect(await (await worker.fetch(new Request(`${root}status`), disabled)).json()).toMatchObject({ provider: 'qoder', state: 'not-configured' });
    expect((await worker.fetch(chat(), disabled)).status).toBe(503);
    expect(fetch).not.toHaveBeenCalled();
  });
  it('reenvía solo el cuerpo validado y credenciales de máquina; nunca cookies, sesión o Groq', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({ provider: 'qoder', message: 'Respuesta', proposals: [] }, { headers: { 'Set-Cookie': 'private' } }));
    const response = await worker.fetch(chat(payload, { Cookie: 'private-session', Authorization: 'Bearer private', 'cf-connecting-ip': '192.0.2.1' }), env());
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.has('set-cookie')).toBe(false);
    const [url, init] = fetch.mock.calls[0];
    expect(String(url)).toBe('https://backend.example/v1/assistant/qoder/chat');
    expect(JSON.parse(String(init?.body))).toEqual(payload);
    expect(init).toMatchObject({ redirect: 'error' });
    expect(JSON.stringify(init?.headers)).not.toMatch(/private-session|Bearer private|groq-must-not/);
  });
  it('rechaza otro proveedor, falta de consentimiento, extras, origen, método y rutas sin red', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch');
    expect((await worker.fetch(chat({ ...payload, provider: 'groq' }), env())).status).toBe(409);
    expect((await worker.fetch(chat({ ...payload, consent: false }), env())).status).toBe(400);
    expect((await worker.fetch(chat({ ...payload, telegram: 'private' }), env())).status).toBe(400);
    expect((await worker.fetch(chat(payload, { Origin: 'https://other.example' }), env())).status).toBe(403);
    expect((await worker.fetch(new Request(`${root}transcribe`), env())).status).toBe(404);
    expect((await worker.fetch(new Request(`${root}chat`), env())).status).toBe(405);
    expect(fetch).not.toHaveBeenCalled();
  });
  it('no cambia a Groq ante error, redirección o límite', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('upstream-private-details'));
    const response = await worker.fetch(chat(), env());
    expect(response.status).toBe(503);
    expect(JSON.stringify(await response.json())).not.toContain('upstream-private-details');
    expect(fetch).toHaveBeenCalledOnce();
    expect(String(fetch.mock.calls[0][0])).not.toContain('groq');
  });
  it('conserva la selección Efficient sin enviarla a M4 ni al motor principal', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({ provider: 'qoder', model: 'efficient', message: 'Respuesta', proposals: [] }));
    const request = new Request(`${root}efficient/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const disabledRequest = request.clone();
    expect((await worker.fetch(request, env())).status).toBe(200);
    expect(String(fetch.mock.calls[0][0])).toBe('https://backend.example/v1/assistant/qoder/efficient/chat');
    expect(fetch).toHaveBeenCalledOnce();
    fetch.mockClear();
    expect((await worker.fetch(disabledRequest, { ...env(), WRGRAM_QODER_ENABLED: 'false' })).status).toBe(503);
    expect(fetch).not.toHaveBeenCalled();
  });
});
