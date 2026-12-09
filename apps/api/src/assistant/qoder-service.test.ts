import { describe, expect, it, vi } from 'vitest';
import type { AssistantProvider } from '@wrgram/assistant';
import { buildQoderService } from './qoder-service';

const provider = (model: string): AssistantProvider => ({
  id: 'qoder',
  status: vi.fn().mockResolvedValue({ state: 'ready', provider: 'qoder', model, pricing: 'account-quota' }),
  chat: vi.fn().mockResolvedValue({ provider: 'qoder', model, message: 'OK', proposals: [] }),
});
describe('servicio Qoder privado aislado', () => {
  it('separa los modelos sin montar Telegram ni el motor principal', async () => {
    const m4 = provider('mmodel_latest'), efficient = provider('efficient');
    const app = buildQoderService({ m4, efficient });
    try {
      expect((await app.inject('/health')).json()).toEqual({ status: 'ok', service: 'wria-qoder-private' });
      expect((await app.inject('/v1/assistant/qoder/status')).json().model).toBe('mmodel_latest');
      expect((await app.inject('/v1/assistant/qoder/efficient/status')).json().model).toBe('efficient');
      for (const path of ['/v1/telegram/session', '/v1/assistant/status', '/v1/assistant/transcribe'])
        expect((await app.inject(path)).statusCode).toBe(404);
      expect(m4.chat).not.toHaveBeenCalled();
      expect(efficient.chat).not.toHaveBeenCalled();
    } finally { await app.close(); }
  });
  it('rehúsa acceso remoto y proxies antes de usar el SDK', async () => {
    const m4 = provider('mmodel_latest'), efficient = provider('efficient');
    const app = buildQoderService({ m4, efficient });
    try {
      for (const path of ['/v1/assistant/qoder/status', '/v1/assistant/qoder/efficient/status']) {
        expect((await app.inject({ url: path, remoteAddress: '192.0.2.10', headers: { host: 'localhost' } })).statusCode).toBe(403);
        expect((await app.inject({ url: path, headers: { 'x-forwarded-for': '127.0.0.1' } })).statusCode).toBe(403);
      }
      expect(m4.status).not.toHaveBeenCalled();
      expect(efficient.status).not.toHaveBeenCalled();
    } finally { await app.close(); }
  });
});
