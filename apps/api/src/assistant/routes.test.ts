import { describe, expect, it, vi } from 'vitest';
import type { AssistantProvider } from '@wrgram/assistant';
import { buildApp } from '../app';
import { ProviderError } from '@wrgram/ai-providers';

function provider(): AssistantProvider {
  return {
    id: 'groq',
    status: vi.fn().mockResolvedValue({ state: 'ready', provider: 'groq', model: 'test', pricing: 'free-tier' }),
    chat: vi.fn().mockResolvedValue({ message: 'Una idea original.', proposals: [], model: 'test', provider: 'groq' }),
  };
}

describe('API de WR IA', () => {
  it('mantiene Qoder en rutas propias y exige su consentimiento sin fallback', async () => {
    const assistant = provider();
    const qoder: AssistantProvider = { id: 'qoder', status: vi.fn().mockResolvedValue({ state: 'ready', provider: 'qoder', model: 'specific', pricing: 'account-quota' }), chat: vi.fn().mockRejectedValue(new ProviderError('Cuota no disponible', 429)) };
    const app = buildApp({ assistant, qoder, logger: false, telegram: false });
    try {
      const payload = { provider: 'qoder', consent: true, messages: [{ role: 'user', content: 'Solo alternativa' }] };
      expect((await app.inject({ url: '/v1/assistant/qoder/status' })).json()).toMatchObject({ provider: 'qoder' });
      expect((await app.inject({ method: 'POST', url: '/v1/assistant/qoder/chat', payload: { ...payload, consent: false } })).statusCode).toBe(400);
      expect((await app.inject({ method: 'POST', url: '/v1/assistant/qoder/chat', payload: { ...payload, provider: 'groq' } })).statusCode).toBe(409);
      expect((await app.inject({ method: 'POST', url: '/v1/assistant/chat', payload })).statusCode).toBe(409);
      expect((await app.inject({ method: 'POST', url: '/v1/assistant/qoder/chat', payload })).statusCode).toBe(429);
      expect(qoder.chat).toHaveBeenCalledOnce();
      expect(assistant.chat).not.toHaveBeenCalled();
      expect(assistant.status).not.toHaveBeenCalled();
    } finally { await app.close(); }
  });
  it('mantiene el conjunto gratuito restringido sin enviarlo al motor principal', async () => {
    const assistant = provider();
    const app = buildApp({ assistant, logger: false, telegram: false });
    try {
      const status = await app.inject({ method: 'GET', url: '/v1/assistant/opencode-free/status' });
      expect(status.statusCode).toBe(200);
      expect(status.json()).toMatchObject({ available: false, models: [], paidModelsAllowed: false, fallbackAllowed: false });
      const blocked = await app.inject({ method: 'POST', url: '/v1/assistant/opencode-free/chat', payload: { provider: 'groq', consent: true, messages: [{ role: 'user', content: 'Privado' }] } });
      expect(blocked.statusCode).toBe(503);
      expect(blocked.headers['cache-control']).toBe('no-store');
      expect(assistant.status).not.toHaveBeenCalled();
      expect(assistant.chat).not.toHaveBeenCalled();
    } finally { await app.close(); }
  });
  it('en desarrollo Node el conjunto Cloudflare está pendiente y nunca cae en Groq', async () => {
    const assistant = provider();
    const app = buildApp({ assistant, logger: false, telegram: false });
    try {
      expect((await app.inject('/v1/assistant/cloudflare-ai/status')).json()).toMatchObject({ state: 'not-configured', provider: 'cloudflare-ai', pricing: 'free-tier' });
      expect((await app.inject({ method: 'POST', url: '/v1/assistant/cloudflare-ai/chat', payload: { provider: 'cloudflare-ai', consent: true, messages: [{ role: 'user', content: 'Idea' }] } })).statusCode).toBe(503);
      expect(assistant.status).not.toHaveBeenCalled();
      expect(assistant.chat).not.toHaveBeenCalled();
    } finally { await app.close(); }
  });
  it('el pool gratuito local no elige ni reenvía consultas a Groq', async () => {
    const assistant = provider();
    const app = buildApp({ assistant, logger: false, telegram: false });
    try {
      expect((await app.inject('/v1/assistant/free-pool/status')).json()).toMatchObject({ provider: 'wria-free-pool', state: 'not-configured' });
      expect((await app.inject({ method: 'POST', url: '/v1/assistant/free-pool/chat', payload: { provider: 'wria-free-pool', consent: true, messages: [{ role: 'user', content: 'Idea' }] } })).statusCode).toBe(503);
      expect(assistant.status).not.toHaveBeenCalled();
      expect(assistant.chat).not.toHaveBeenCalled();
    } finally { await app.close(); }
  });
  it('comparte el contrato entre plataformas y exige consentimiento', async () => {
    const assistant = provider();
    const app = buildApp({ assistant, logger: false, telegram: false });
    try {
      expect((await app.inject({ method: 'GET', url: '/v1/assistant/status' })).json().state).toBe('ready');
      const request = { messages: [{ role: 'user', content: 'Ayúdame con una idea propia.' }], consent: true, provider: 'groq' };
      const valid = await app.inject({ method: 'POST', url: '/v1/assistant/chat', payload: request });
      expect(valid.statusCode).toBe(200);
      expect(valid.headers['cache-control']).toBe('no-store');
      expect((await app.inject({ method: 'POST', url: '/v1/assistant/chat', payload: { ...request, consent: false } })).statusCode).toBe(400);
      expect((await app.inject({ method: 'POST', url: '/v1/assistant/chat', payload: { ...request, telegramContext: 'No permitido' } })).statusCode).toBe(400);
      expect((await app.inject({ method: 'POST', url: '/v1/assistant/chat', payload: { ...request, provider: 'ollama' } })).statusCode).toBe(409);
      expect(assistant.chat).toHaveBeenCalledTimes(1);
    } finally { await app.close(); }
  });
  it('limita las solicitudes de generación', async () => {
    const app = buildApp({ assistant: provider(), logger: false, telegram: false });
    try {
      for (let index = 0; index < 10; index++) {
        await app.inject({ method: 'POST', url: '/v1/assistant/chat', payload: { messages: [{ role: 'user', content: 'Hola' }], consent: true, provider: 'groq' } });
      }
      expect((await app.inject({ method: 'POST', url: '/v1/assistant/chat', payload: { messages: [{ role: 'user', content: 'Hola' }], consent: true, provider: 'groq' } })).statusCode).toBe(429);
    } finally { await app.close(); }
  });
});
