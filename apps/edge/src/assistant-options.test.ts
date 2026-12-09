import { afterEach, describe, expect, it, vi } from 'vitest';
import worker, { type Env } from './index';
import { WRIA_FREE_OPTION } from '@wrgram/assistant';

const root = 'https://wrgram.webrom.cc/api/v1/assistant/opencode-free/';
afterEach(() => vi.restoreAllMocks());
describe('conjunto gratuito separado del motor principal', () => {
  it('anuncia la restricción y rechaza generación sin red ni respaldo aunque Groq esté configurado', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('No debe haber inferencia'));
    const env = { WRGRAM_AI_ENABLED: 'true', GROQ_API_KEY: 'test', ASSETS: { fetch: vi.fn() } } as unknown as Env;
    const status = await worker.fetch(new Request(`${root}status`), env);
    expect(status.status).toBe(200);
    expect(await status.json()).toEqual(WRIA_FREE_OPTION);
    const chat = await worker.fetch(new Request(`${root}chat`, { method: 'POST', body: JSON.stringify({ provider: 'groq', consent: true, messages: [{ role: 'user', content: 'Privado' }] }) }), env);
    expect(chat.status).toBe(503);
    expect(chat.headers.get('cache-control')).toBe('no-store');
    expect(await chat.json()).toEqual(WRIA_FREE_OPTION);
    expect(fetch).not.toHaveBeenCalled();
  });
  it('rechaza orígenes externos, métodos y rutas inesperadas', async () => {
    const env = {} as Env;
    expect((await worker.fetch(new Request(`${root}chat`, { method: 'POST', headers: { Origin: 'https://otro.test' } }), env)).status).toBe(403);
    expect((await worker.fetch(new Request(`${root}chat`), env)).status).toBe(405);
    expect((await worker.fetch(new Request(`${root}catalog`), env)).status).toBe(404);
  });
});
