import { afterEach, describe, expect, it, vi } from 'vitest';
import worker, { type Env } from './index';
import { CLOUDFLARE_FREE_MODEL } from './cloudflare-assistant';

const root = 'https://wrgram.webrom.cc/api/v1/assistant/cloudflare-ai/';
const payload = { provider: 'cloudflare-ai', consent: true, messages: [{ role: 'user', content: 'Una idea propia' }] };
const environment = (options: { enabled?: string; freePlan?: string; answer?: unknown } = {}) => {
  const run = vi.fn<NonNullable<Env['AI']>['run']>(async () => options.answer ?? { response: 'Respuesta del modelo gratuito.' });
  const limiter = vi.fn(async () => ({ success: true }));
  const env = {
    WRGRAM_CLOUDFLARE_AI_ENABLED: options.enabled ?? 'true',
    WRGRAM_CLOUDFLARE_AI_DIRECT_ENABLED: options.enabled ?? 'true',
    WRGRAM_CF_AI_FREE_PLAN_CONFIRMED: options.freePlan ?? 'true',
    AI: { run }, WRGRAM_AI_LIMITER: { limit: limiter },
    ASSETS: { fetch: vi.fn() },
  } as unknown as Env;
  return { env, run, limiter };
};
afterEach(() => vi.restoreAllMocks());

describe('conjunto gratuito Workers AI', () => {
  it('no llama a la IA mientras esté apagada o no se confirme el plan Free', async () => {
    const disabled = environment({ enabled: 'false' });
    expect(await (await worker.fetch(new Request(`${root}status`), disabled.env)).json()).toMatchObject({ provider: 'cloudflare-ai', state: 'not-configured' });
    expect((await worker.fetch(new Request(`${root}chat`, { method: 'POST', body: JSON.stringify(payload) }), disabled.env)).status).toBe(503);
    const unconfirmed = environment({ freePlan: 'false' });
    expect((await worker.fetch(new Request(`${root}chat`, { method: 'POST', body: JSON.stringify(payload) }), unconfirmed.env)).status).toBe(503);
    expect(disabled.run).not.toHaveBeenCalled();
    expect(unconfirmed.run).not.toHaveBeenCalled();
  });
  it('fija el ID oficial del modelo sin dejar elegir un tier o fallback en el cuerpo', async () => {
    const { env, run } = environment();
    const response = await worker.fetch(new Request(`${root}chat`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }), env);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ provider: 'cloudflare-ai', model: CLOUDFLARE_FREE_MODEL, message: 'Respuesta del modelo gratuito.', proposals: [] });
    expect(run).toHaveBeenCalledOnce();
    expect(run.mock.calls[0][0]).toBe(CLOUDFLARE_FREE_MODEL);
    expect(run.mock.calls[0][1]).toMatchObject({ max_tokens: 800, stream: false });
    expect(JSON.stringify(run.mock.calls[0][1])).not.toContain('paid');
  });
  it('acepta la salida compatible con choices y no ejecuta herramientas', async () => {
    const { env, run } = environment({ answer: { choices: [{ message: { content: 'Hola.' } }] } });
    const response = await worker.fetch(new Request(`${root}chat`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    }), env);
    expect(await response.json()).toMatchObject({ message: 'Hola.', provider: 'cloudflare-ai' });
    expect(run.mock.calls[0][1]).not.toHaveProperty('tools');
  });
  it('exige origen local al dominio, JSON y consentimiento, y limita la carga antes de inferir', async () => {
    const { env, run } = environment();
    const request = (body: unknown, headers: Record<string, string> = {}) => new Request(`${root}chat`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body),
    });
    expect((await worker.fetch(request(payload, { Origin: 'https://other.example' }), env)).status).toBe(403);
    expect((await worker.fetch(request({ ...payload, consent: false }), env)).status).toBe(400);
    expect((await worker.fetch(request({ ...payload, provider: 'groq' }), env)).status).toBe(409);
    expect((await worker.fetch(request({ ...payload, telegramContext: 'chat' }), env)).status).toBe(400);
    expect((await worker.fetch(request(payload, { 'Content-Type': 'text/plain' }), env)).status).toBe(415);
    expect((await worker.fetch(new Request(`${root}status`, { method: 'POST' }), env)).status).toBe(405);
    expect((await worker.fetch(new Request(`${root}transcribe`), env)).status).toBe(404);
    expect(run).not.toHaveBeenCalled();
  });
  it('no reintenta ni deriva a Groq al agotar cuota o recibir un error', async () => {
    const { env, run } = environment();
    const fetch = vi.spyOn(globalThis, 'fetch');
    run.mockRejectedValue(new Error('free quota exhausted'));
    const response = await worker.fetch(new Request(`${root}chat`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    }), env);
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ message: expect.stringContaining('agotó la cuota diaria') });
    expect(run).toHaveBeenCalledOnce();
    expect(fetch).not.toHaveBeenCalled();
  });
  it('usa la misma puerta de límite antes de llamar a Workers AI', async () => {
    const { env, run, limiter } = environment();
    limiter.mockResolvedValue({ success: false });
    const response = await worker.fetch(new Request(`${root}chat`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'cf-connecting-ip': '192.0.2.1' }, body: JSON.stringify(payload),
    }), env);
    expect(response.status).toBe(429);
    expect(run).not.toHaveBeenCalled();
    expect(limiter).toHaveBeenCalledWith({ key: 'wrgram-cloudflare-ai:192.0.2.1' });
  });
});
