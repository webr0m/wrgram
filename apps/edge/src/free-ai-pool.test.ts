import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AssistantProvider } from '@wrgram/assistant';
import worker, { type Env } from './index';

const root = 'https://wrgram.webrom.cc/api/v1/assistant/free-pool/';
const payload = { provider: 'wria-free-pool', consent: true, messages: [{ role: 'user', content: 'Idea propia' }] };
const configured = (options: { enabled?: string; cloudflareConfirmed?: string; groqConfirmed?: string } = {}) => {
  const run = vi.fn(async () => ({ response: 'Respuesta Workers AI' }));
  const limit = vi.fn(async () => ({ success: true }));
  const env = {
    WRGRAM_FREE_AI_POOL_ENABLED: options.enabled ?? 'true',
    WRGRAM_GROQ_FREE_PLAN_CONFIRMED: options.groqConfirmed ?? 'true',
    WRGRAM_AI_ENABLED: 'true', WRGRAM_GROQ_MODEL: 'openai/gpt-oss-20b', GROQ_API_KEY: 'test-groq-free-key',
    WRGRAM_CLOUDFLARE_AI_ENABLED: 'true', WRGRAM_CF_AI_FREE_PLAN_CONFIRMED: options.cloudflareConfirmed ?? 'true',
    AI: { run }, WRGRAM_AI_LIMITER: { limit }, ASSETS: { fetch: vi.fn() },
  } as unknown as Env;
  const groq = {
    id: 'groq',
    status: vi.fn().mockResolvedValue({ state: 'ready', provider: 'groq', model: 'openai/gpt-oss-20b', pricing: 'free-tier' }),
    chat: vi.fn().mockResolvedValue({ provider: 'groq', model: 'openai/gpt-oss-20b', message: 'Respuesta Groq', proposals: [] }),
  } as unknown as AssistantProvider;
  const groqFactory = vi.fn(() => groq);
  return { env, run, limit, groq, groqFactory };
};
const request = (body: unknown = payload, headers: Record<string, string> = {}) => new Request(`${root}chat`, {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body),
});
afterEach(() => vi.restoreAllMocks());

describe('alternancia explícita entre dos cuotas gratuitas', () => {
  it('no activa ni invoca inferencia si falta cualquiera de las confirmaciones de plan Free', async () => {
    for (const env of [
      configured({ enabled: 'false' }),
      configured({ groqConfirmed: 'false' }),
      configured({ cloudflareConfirmed: 'false' }),
    ]) {
      expect((await worker.fetch(new Request(`${root}status`), env.env)).status).toBe(200);
      expect((await worker.fetch(request(), env.env)).status).toBe(503);
      expect(env.run).not.toHaveBeenCalled();
      expect(env.groq.chat).not.toHaveBeenCalled();
    }
  });
  it('status verifica Groq sin inferencia y describe la selección gratuita explícita', async () => {
    const setup = configured();
    const { freeAiPool } = await import('./free-ai-pool');
    const response = await freeAiPool(new Request(`${root}status`), new URL(`${root}status`), setup.env, async r => await r.json(), () => 'groq', setup.groqFactory);
    expect(await response.json()).toMatchObject({ provider: 'wria-free-pool', state: 'ready', pricing: 'free-tier' });
    expect(setup.groq.status).toHaveBeenCalledOnce();
    expect(setup.run).not.toHaveBeenCalled();
    expect(setup.groq.chat).not.toHaveBeenCalled();
  });
  it('elige exactamente un proveedor por petición y conserva el proveedor real como model', async () => {
    const cf = configured();
    // Use the Worker entry point with the deterministic picker supplied directly
    // to the exported router so tests never call real remote inference.
    const { freeAiPool } = await import('./free-ai-pool');
    const cfResult = await freeAiPool(request(), new URL(`${root}chat`), cf.env, async r => await r.json(), () => 'cloudflare-ai', cf.groqFactory);
    expect(cfResult.status).toBe(200);
    expect(await cfResult.json()).toMatchObject({ provider: 'wria-free-pool', model: '@cf/zai-org/glm-4.7-flash', message: 'Respuesta Workers AI' });
    expect(cf.run).toHaveBeenCalledOnce();
    expect(cf.groq.chat).not.toHaveBeenCalled();
    const groq = configured();
    const groqResult = await freeAiPool(request(), new URL(`${root}chat`), groq.env, async r => await r.json(), () => 'groq', groq.groqFactory);
    expect(groqResult.status).toBe(200);
    expect(await groqResult.json()).toMatchObject({ provider: 'wria-free-pool', model: 'openai/gpt-oss-20b', message: 'Respuesta Groq' });
    expect(groq.groq.chat).toHaveBeenCalledOnce();
    expect(groq.run).not.toHaveBeenCalled();
  });
  it('una cuota agotada falla sin reintentar en el otro proveedor', async () => {
    const setup = configured();
    setup.run.mockRejectedValue(new Error('Cloudflare daily free quota exhausted'));
    const { freeAiPool } = await import('./free-ai-pool');
    const response = await freeAiPool(request(), new URL(`${root}chat`), setup.env, async r => await r.json(), () => 'cloudflare-ai', setup.groqFactory);
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ message: expect.stringContaining('No se reintentó con otro') });
    expect(setup.run).toHaveBeenCalledOnce();
    expect(setup.groq.chat).not.toHaveBeenCalled();
  });
  it('limita por IP y no acepta proveedor, consentimiento, método u origen ajenos', async () => {
    const setup = configured();
    const { freeAiPool } = await import('./free-ai-pool');
    expect((await freeAiPool(request({ ...payload, provider: 'groq' }), new URL(`${root}chat`), setup.env, async r => await r.json(), () => 'groq', setup.groqFactory)).status).toBe(409);
    expect((await freeAiPool(request({ ...payload, consent: false }), new URL(`${root}chat`), setup.env, async r => await r.json(), () => 'groq', setup.groqFactory)).status).toBe(400);
    expect((await worker.fetch(request(payload, { Origin: 'https://elsewhere.test' }), setup.env)).status).toBe(403);
    const limited = configured();
    limited.limit.mockResolvedValue({ success: false });
    const limitedResponse = await freeAiPool(request(), new URL(`${root}chat`), limited.env, async r => await r.json(), () => 'groq', limited.groqFactory);
    expect(limitedResponse.status).toBe(429);
    expect(limited.groq.chat).not.toHaveBeenCalled();
    expect(limited.run).not.toHaveBeenCalled();
  });
});
