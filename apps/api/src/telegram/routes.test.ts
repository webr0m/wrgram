import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../app';
import type { TelegramWebConfig } from './config';
import { hashSessionToken, TelegramSessionManager } from './sessions';
import type { TdlibSession } from './tdlib';
import type { TelegramWebGateway } from './routes';

const config: TelegramWebConfig = {
  apiId: 1,
  apiHash: 'a'.repeat(32),
  dataDir: join(tmpdir(), 'wrgram-routes-test'),
  secureCookies: false,
  sessionTtlMs: 60_000,
  authTtlMs: 10_000,
  maxSessions: 4,
  maxSessionsPerIp: 4,
  persist: false,
  dbKey: null,
};

function fakeSession() {
  const auth = { enabled: true, active: true, step: 'phone' as const };
  const session = {
    lastSeen: Date.now(),
    authSnapshot: () => auth,
    open: vi.fn(async () => undefined),
    resume: vi.fn(async () => auth),
    dispose: vi.fn(async () => undefined),
    loginPhone: vi.fn(async () => ({ ...auth, step: 'code' as const, codeType: 'SMS', codeLength: 5 })),
    loginCode: vi.fn(async () => ({ ...auth, step: 'password' as const })),
    loginPassword: vi.fn(async () => ({ ...auth, step: 'ready' as const, accountId: '42', displayName: 'Ana' })),
    getChats: vi.fn(async () => ({ items: [], nextCursor: null })),
    getMessages: vi.fn(async () => ({ items: [], nextCursor: null })),
    sendMessage: vi.fn(async () => ({ id: '42/1/1' })),
    markRead: vi.fn(async () => undefined),
    setTyping: vi.fn(async () => undefined),
    stateSnapshot: vi.fn(() => ({ selfId: '42', chats: [], messages: [], access: { checked: true } })),
    selectChatList: vi.fn(async () => ({ chats: [] })),
    moreChats: vi.fn(async () => ({ chats: [] })),
    searchChats: vi.fn(() => []),
    openChat: vi.fn(async () => undefined),
    loadOlder: vi.fn(async () => true),
    refreshHistory: vi.fn(async () => ({ messages: [] })),
    readActive: vi.fn(async () => ({ chats: [] })),
    sendText: vi.fn(async () => ({ messages: [] })),
    setActiveTyping: vi.fn(async () => undefined),
    streamCount: 0,
  };
  return session as unknown as TdlibSession & typeof session;
}

const directories: string[] = [];
afterEach(async () => {
  for (const directory of directories.splice(0)) await rm(directory, { recursive: true, force: true });
});

async function enabledApp(opciones: { persist?: boolean; webOrigin?: string } = {}) {
  const persist = opciones.persist === true;
  const directory = await mkdtemp(join(tmpdir(), 'wrgram-routes-'));
  directories.push(directory);
  const session = fakeSession();
  const webConfig: TelegramWebConfig = persist
    ? { ...config, dataDir: directory, webOrigin: opciones.webOrigin, persist: true, dbKey: 's'.repeat(24) }
    : { ...config, dataDir: directory, webOrigin: opciones.webOrigin };
  const manager = new TelegramSessionManager(webConfig, {
    cleanupOrphans: true,
    factory: () => session,
  });
  const gateway: TelegramWebGateway = { enabled: true, config: webConfig, manager, close: () => manager.close() };
  const app = buildApp({ logger: false, telegram: gateway });
  return { app, session, directory };
}

async function createCookie(app: Awaited<ReturnType<typeof enabledApp>>['app']): Promise<string> {
  const response = await app.inject({
    method: 'POST',
    url: '/v1/telegram/session',
    headers: { 'x-wrgram-client': 'web' },
  });
  expect(response.statusCode).toBe(200);
  const setCookie = response.headers['set-cookie'];
  expect(setCookie).toBeDefined();
  return String(Array.isArray(setCookie) ? setCookie[0] : setCookie).split(';')[0];
}

describe('rutas web de Telegram', () => {
  it('mantiene el modo desactivado sin abrir sesiones', async () => {
    const app = buildApp({ logger: false, telegram: false });
    const status = await app.inject({ method: 'GET', url: '/v1/telegram/status' });
    expect(status.statusCode).toBe(200);
    expect(status.json()).toMatchObject({ enabled: false });
    const session = await app.inject({ method: 'POST', url: '/v1/telegram/session', headers: { 'x-wrgram-client': 'web' } });
    expect(session.statusCode).toBe(503);
    await app.close();
  });

  it('exige el cliente web y crea una cookie HttpOnly', async () => {
    const { app } = await enabledApp();
    expect((await app.inject({ method: 'POST', url: '/v1/telegram/session' })).statusCode).toBe(403);
    expect((await app.inject({
      method: 'POST', url: '/v1/telegram/session',
      headers: { 'x-wrgram-client': 'web', origin: 'https://evil.example' },
    })).statusCode).toBe(403);
    const cookie = await createCookie(app);
    expect(cookie).toMatch(/^wrgram_tg=/);
    await app.close();
  });

  it('exige el origen público configurado en las escrituras detrás del túnel', async () => {
    const webOrigin = 'https://wrgram.webrom.cc';
    const { app } = await enabledApp({ webOrigin });
    const post = (origin?: string) => app.inject({
      method: 'POST',
      url: '/v1/telegram/session',
      headers: { host: 'tg.wrgram.webrom.cc', 'x-wrgram-client': 'web', ...(origin ? { origin } : {}) },
    });
    expect((await post()).statusCode).toBe(403);
    expect((await post('https://tg.wrgram.webrom.cc')).statusCode).toBe(403);
    expect((await post(webOrigin)).statusCode).toBe(200);
    await app.close();
  });

  it('mantiene la sesión, valida el teléfono y permite cerrar', async () => {
    const { app, session } = await enabledApp();
    const cookie = await createCookie(app);
    const active = await app.inject({ method: 'GET', url: '/v1/telegram/session', headers: { cookie } });
    expect(active.json()).toMatchObject({ active: true, auth: { step: 'phone' } });

    const invalid = await app.inject({
      method: 'POST', url: '/v1/telegram/login/phone',
      headers: { cookie, 'x-wrgram-client': 'web' },
      payload: { phone: '12345' },
    });
    expect(invalid.statusCode).toBe(400);

    const valid = await app.inject({
      method: 'POST', url: '/v1/telegram/login/phone',
      headers: { cookie, 'x-wrgram-client': 'web' },
      payload: { phone: '+34 600 111 222' },
    });
    expect(valid.statusCode).toBe(200);
    expect(valid.json().auth.step).toBe('code');
    expect(session.loginPhone).toHaveBeenCalledWith('+34600111222');

    const logout = await app.inject({
      method: 'POST', url: '/v1/telegram/session/logout',
      headers: { cookie, 'x-wrgram-client': 'web' },
    });
    expect(logout.json()).toEqual({ ok: true });
    expect(session.dispose).toHaveBeenCalledOnce();
    const closed = await app.inject({ method: 'GET', url: '/v1/telegram/session', headers: { cookie } });
    expect(closed.json().active).toBe(false);
    await app.close();
  });

  it('valida mensajes y no acepta chat IDs arbitrarios', async () => {
    const { app } = await enabledApp();
    const cookie = await createCookie(app);
    const empty = await app.inject({
      method: 'POST', url: '/v1/telegram/chats/123/messages',
      headers: { cookie, 'x-wrgram-client': 'web' },
      payload: { text: '   ' },
    });
    expect(empty.statusCode).toBe(400);
    const invalid = await app.inject({
      method: 'POST', url: '/v1/telegram/chats/abc/messages',
      headers: { cookie, 'x-wrgram-client': 'web' },
      payload: { text: 'Hola' },
    });
    expect(invalid.statusCode).toBe(400);
    await app.close();
  });

  it('niega por su nombre en la ruta rpc lo que el corte 1 no sirve', async () => {
    const { app } = await enabledApp();
    expect((await app.inject({
      method: 'POST', url: '/v1/telegram/rpc',
      payload: { id: '1', method: 'chats.list', params: {} },
    })).statusCode).toBe(403);
    const cookie = await createCookie(app);
    const negado = await app.inject({
      method: 'POST', url: '/v1/telegram/rpc',
      headers: { cookie, 'x-wrgram-client': 'web' },
      payload: { id: '7', method: 'gifts.catalog', params: {} },
    });
    expect(negado.statusCode).toBe(400);
    expect(negado.json()).toEqual({ id: '7', error: '«gifts.catalog» no está disponible en el cliente web.', name: 'metodo_no_implementado' });
    const servido = await app.inject({
      method: 'POST', url: '/v1/telegram/rpc',
      headers: { cookie, 'x-wrgram-client': 'web' },
      payload: { id: '8', method: 'chats.list', params: {} },
    });
    expect(servido.statusCode).toBe(200);
    expect(servido.json()).toEqual({ id: '8', result: true });
    const inicial = await app.inject({
      method: 'POST', url: '/v1/telegram/rpc',
      headers: { cookie, 'x-wrgram-client': 'web' },
      payload: { id: '9', method: 'state', params: {} },
    });
    expect(inicial.json()).toEqual({
      id: '9', result: { selfId: '42', chats: [], messages: [], access: { checked: true } },
    });
    await app.close();
  });

  it('revive la sesión desde la base guardada cuando el servidor reinició', async () => {
    const token = 'abcdefghijklmnopqrstuvwxyz012345';
    const cookie = `wrgram_tg=${token}`;
    const { app, session, directory } = await enabledApp({ persist: true });
    await mkdir(join(directory, 'sessions', hashSessionToken(token), 'database'), { recursive: true, mode: 0o700 });
    const rpc = await app.inject({
      method: 'POST', url: '/v1/telegram/rpc',
      headers: { cookie, 'x-wrgram-client': 'web' },
      payload: { id: '1', method: 'chats.list', params: {} },
    });
    expect(rpc.statusCode).toBe(200);
    const sondeo = await app.inject({ method: 'GET', url: '/v1/telegram/session', headers: { cookie } });
    expect(sondeo.json()).toMatchObject({ active: true, auth: { step: 'phone' } });
    expect(String(sondeo.headers['set-cookie'])).toContain(cookie);
    expect(session.resume).toHaveBeenCalledOnce();
    await app.close();

    const sinPersistir = await enabledApp();
    await mkdir(join(sinPersistir.directory, 'sessions', hashSessionToken(token), 'database'), { recursive: true, mode: 0o700 });
    const descartado = await sinPersistir.app.inject({ method: 'GET', url: '/v1/telegram/session', headers: { cookie } });
    expect(descartado.json()).toEqual({ enabled: true, active: false });
    expect(sinPersistir.session.resume).not.toHaveBeenCalled();
    await sinPersistir.app.close();
  });
});
