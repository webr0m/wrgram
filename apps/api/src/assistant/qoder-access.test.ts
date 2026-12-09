import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AssistantProvider } from '@wrgram/assistant';
import { buildApp } from '../app';
import { QoderProvider } from './qoder';

afterEach(() => vi.unstubAllEnvs());
const payload = { provider: 'qoder', consent: true, messages: [{ role: 'user', content: 'Solo personal' }] };
function setup() {
  vi.stubEnv('WRGRAM_TRUST_PROXY', '1');
  const qoder = new QoderProvider({ authMode: 'pat', enabled: false, pat: '' });
  const status = vi.spyOn(qoder, 'status').mockResolvedValue({ state: 'ready', provider: 'qoder', model: 'specific-model', pricing: 'account-quota' });
  const chat = vi.spyOn(qoder, 'chat').mockResolvedValue({ provider: 'qoder', model: 'specific-model', message: 'Respuesta personal', proposals: [] });
  const efficient = new QoderProvider({ authMode: 'pat', enabled: false, pat: '', model: 'efficient' });
  const efficientStatus = vi.spyOn(efficient, 'status').mockResolvedValue({ state: 'ready', provider: 'qoder', model: 'efficient', pricing: 'account-quota' });
  const efficientChat = vi.spyOn(efficient, 'chat').mockResolvedValue({ provider: 'qoder', model: 'efficient', message: 'Respuesta eficiente', proposals: [] });
  const primary: AssistantProvider = { id: 'groq', status: vi.fn(), chat: vi.fn() };
  const app = buildApp({ assistant: primary, qoder, qoderEfficient: efficient, logger: false, telegram: false });
  return { app, status, chat, primary, efficientStatus, efficientChat };
}

describe('PAT: solo acceso personal local, nunca público', () => {
  it.each([
    ['127.0.0.1', 'localhost:3001'],
    ['127.0.0.2', '127.0.0.1:3001'],
    ['::1', '[::1]:3001'],
    ['::ffff:127.0.0.1', 'localhost:5173'],
  ])('permite pruebas directas locales desde %s, host %s', async (remoteAddress, host) => {
    const test = setup();
    try {
      expect((await test.app.inject({ url: '/v1/assistant/qoder/status', remoteAddress, headers: { host, origin: `http://${host}` } })).statusCode).toBe(200);
      expect((await test.app.inject({ method: 'POST', url: '/v1/assistant/qoder/chat', remoteAddress, headers: { host }, payload })).statusCode).toBe(200);
      expect((await test.app.inject({ url: '/v1/assistant/qoder/efficient/status', remoteAddress, headers: { host } })).json()).toMatchObject({ model: 'efficient' });
      expect((await test.app.inject({ method: 'POST', url: '/v1/assistant/qoder/efficient/chat', remoteAddress, headers: { host }, payload })).json()).toMatchObject({ model: 'efficient' });
      expect(test.status).toHaveBeenCalledOnce();
      expect(test.chat).toHaveBeenCalledOnce();
      expect(test.efficientStatus).toHaveBeenCalledOnce();
      expect(test.efficientChat).toHaveBeenCalledOnce();
      expect(test.primary.chat).not.toHaveBeenCalled();
    } finally { await test.app.close(); }
  });
  it.each([
    { remoteAddress: '192.0.2.1', headers: { host: 'localhost:3001' } },
    { remoteAddress: '192.0.2.1', headers: { host: 'localhost:3001', 'x-forwarded-for': '127.0.0.1' } },
    { remoteAddress: '127.0.0.1', headers: { host: 'wrgram.webrom.cc' } },
    { remoteAddress: '127.0.0.1', headers: { host: 'localhost:3001', origin: 'https://attacker.example' } },
    { remoteAddress: '127.0.0.1', headers: { host: 'localhost:3001', origin: 'null' } },
    { remoteAddress: '127.0.0.1', headers: { host: 'localhost:3001', 'x-forwarded-for': '127.0.0.1' } },
    { remoteAddress: '127.0.0.1', headers: { host: 'localhost:3001', forwarded: 'for=127.0.0.1' } },
    { remoteAddress: '127.0.0.1', headers: { host: 'localhost:3001', 'cf-access-client-id': 'machine-id' } },
  ])('bloquea conexiones remotas, túneles y orígenes ajenos antes del SDK: %j', async input => {
    const test = setup();
    try {
      for (const [method, path] of [['GET', 'status'], ['POST', 'chat'], ['GET', 'efficient/status'], ['POST', 'efficient/chat']] as const) {
        const response = await test.app.inject({ ...input, method, url: `/v1/assistant/qoder/${path}`, ...(method === 'POST' ? { payload } : {}) });
        expect(response.statusCode).toBe(403);
        expect(response.headers['cache-control']).toBe('no-store');
      }
      expect(test.status).not.toHaveBeenCalled();
      expect(test.chat).not.toHaveBeenCalled();
      expect(test.efficientStatus).not.toHaveBeenCalled();
      expect(test.efficientChat).not.toHaveBeenCalled();
      expect(test.primary.chat).not.toHaveBeenCalled();
    } finally { await test.app.close(); }
  });
});
