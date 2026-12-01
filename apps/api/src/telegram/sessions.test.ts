import { existsSync } from 'node:fs';
import { writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TelegramWebConfig } from './config';
import {
  clearSessionCookie,
  hashSessionToken,
  readCookie,
  sessionCookie,
  TelegramSessionManager,
} from './sessions';
import type { TdlibSession } from './tdlib';

const config: TelegramWebConfig = {
  apiId: 1,
  apiHash: 'a'.repeat(32),
  dataDir: join(tmpdir(), 'wrgram-tg-test'),
  secureCookies: true,
  sessionTtlMs: 60_000,
  authTtlMs: 10_000,
  maxSessions: 2,
  maxSessionsPerIp: 1,
  persist: false,
  dbKey: null,
};

function fakeSession(auth: Record<string, unknown> = { enabled: true, active: true, step: 'phone' }) {
  const session = {
    lastSeen: Date.now(),
    authSnapshot: () => auth,
    open: vi.fn(async () => undefined),
    resume: vi.fn(async () => auth),
    dispose: vi.fn(async () => undefined),
  };
  return session as unknown as TdlibSession & typeof session;
}

const directories: string[] = [];
afterEach(async () => {
  for (const directory of directories.splice(0)) await rm(directory, { recursive: true, force: true });
});

describe('sesiones web aisladas', () => {
  it('rechaza el reinicio de acceso si Telegram ya autenticó la sesión, incluso dentro del bloqueo de creación', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'wrgram-pending-login-')); directories.push(dir);
    const session = fakeSession({ step: 'qr' });
    const manager = new TelegramSessionManager({ ...config, dataDir: dir }, { factory: () => session, cleanupOrphans: true });
    await manager.init(); const { token } = await manager.create('127.0.0.1');
    vi.spyOn(session, 'authSnapshot').mockReturnValue({ step: 'ready' } as never);
    await expect(manager.destroy(token, true)).rejects.toMatchObject({ statusCode: 409 });
    expect(manager.get(token)).toBe(session); expect(session.dispose).not.toHaveBeenCalled();
    await manager.close();
  });
  it('permite descartar un QR pendiente para iniciar por teléfono', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'wrgram-pending-login-')); directories.push(dir);
    const session = fakeSession({ step: 'qr' });
    const manager = new TelegramSessionManager({ ...config, dataDir: dir }, { factory: () => session, cleanupOrphans: true });
    await manager.init(); const { token } = await manager.create('127.0.0.1');
    expect(await manager.destroy(token, true)).toBe(true);
    expect(session.dispose).toHaveBeenCalledWith({ purge: true }); expect(manager.get(token)).toBeNull();
    await manager.close();
  });
  it('hashea los tokens y no los guarda en la cookie como identificador de sesión', () => {
    const a = hashSessionToken('token-de-prueba');
    expect(a).toBe(hashSessionToken('token-de-prueba'));
    expect(a).not.toBe('token-de-prueba');
    expect(a).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it('lee solo la cookie esperada y con formato seguro', () => {
    expect(readCookie('otra=1; wrgram_tg=abcdefghijklmnopqrstuvwxyz012345; x=2')).toBe('abcdefghijklmnopqrstuvwxyz012345');
    expect(readCookie('wrgram_tg=corto')).toBeNull();
    expect(readCookie('otra=1')).toBeNull();
  });

  it('emite cookies HttpOnly, SameSite y Secure cuando corresponde', () => {
    const value = sessionCookie('token', config, 600);
    expect(value).toContain('HttpOnly');
    expect(value).toContain('SameSite=Strict');
    expect(value).toContain('Secure');
    expect(clearSessionCookie(config)).toContain('Max-Age=0');
  });

  it('limita sesiones por IP y globales', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'wrgram-sessions-'));
    directories.push(dir);
    const manager = new TelegramSessionManager({ ...config, dataDir: dir }, {
      cleanupOrphans: true,
      factory: () => fakeSession(),
    });
    await manager.init();
    const first = await manager.create('127.0.0.1');
    expect(manager.get(first.token)).not.toBeNull();
    await expect(manager.create('127.0.0.1')).rejects.toMatchObject({ statusCode: 429 });
    const second = await manager.create('127.0.0.2');
    expect(second.token).not.toBe(first.token);
    await expect(manager.create('127.0.0.3')).rejects.toMatchObject({ statusCode: 429 });
    await manager.close();
  });

  it('destruye y elimina la sesión al cerrar', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'wrgram-sessions-'));
    directories.push(dir);
    const session = fakeSession();
    const manager = new TelegramSessionManager({ ...config, dataDir: dir, maxSessionsPerIp: 3 }, {
      cleanupOrphans: true,
      factory: () => session,
    });
    await manager.init();
    const { token } = await manager.create('127.0.0.1');
    expect(manager.snapshot().sessions).toBe(1);
    await manager.destroy(token);
    expect(session.dispose).toHaveBeenCalledOnce();
    expect(manager.get(token)).toBeNull();
    await manager.close();
  });

  it('barre sesiones caducadas según su estado de autenticación', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'wrgram-sessions-'));
    directories.push(dir);
    const session = fakeSession();
    const manager = new TelegramSessionManager({ ...config, dataDir: dir, maxSessionsPerIp: 3 }, {
      cleanupOrphans: true,
      factory: () => session,
    });
    await manager.init();
    await manager.create('127.0.0.1');
    session.lastSeen = Date.now() - config.authTtlMs - 1;
    await manager.sweep();
    expect(session.dispose).toHaveBeenCalledOnce();
    await manager.close();
  });
});

const secreto = 's'.repeat(24);
const cookieViva = 'abcdefghijklmnopqrstuvwxyz012345';

async function baseEnDisco(dataDir: string, token = cookieViva) {
  await mkdir(join(dataDir, 'sessions', hashSessionToken(token), 'database'), { recursive: true, mode: 0o700 });
}

describe('persistencia y revivificación de sesiones', () => {
  it('conserva el árbol de sesiones entre reinicios cuando la persistencia está activada', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'wrgram-persist-'));
    directories.push(dir);
    await mkdir(join(dir, 'sessions'), { recursive: true });
    writeFileSync(join(dir, 'sessions', 'marca.txt'), 'x');
    const manager = new TelegramSessionManager({ ...config, dataDir: dir, persist: true, dbKey: secreto }, { factory: () => fakeSession() });
    await manager.init();
    expect(existsSync(join(dir, 'sessions', 'marca.txt'))).toBe(true);
    await manager.close();
    const segundo = new TelegramSessionManager({ ...config, dataDir: dir, persist: true, dbKey: secreto }, { factory: () => fakeSession() });
    await segundo.init();
    expect(existsSync(join(dir, 'sessions', 'marca.txt'))).toBe(true);
    await segundo.close();
  });

  it('elimina el árbol al iniciar cuando la persistencia está desactivada', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'wrgram-persist-'));
    directories.push(dir);
    await mkdir(join(dir, 'sessions'), { recursive: true });
    writeFileSync(join(dir, 'sessions', 'marca.txt'), 'x');
    const manager = new TelegramSessionManager({ ...config, dataDir: dir }, { factory: () => fakeSession() });
    await manager.init();
    expect(existsSync(join(dir, 'sessions', 'marca.txt'))).toBe(false);
    await manager.close();
  });

  it('revive la sesión desde la base guardada cuando la cookie sigue viva', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'wrgram-persist-'));
    directories.push(dir);
    const session = fakeSession({ enabled: true, active: true, step: 'ready' });
    const fabricados: string[] = [];
    const manager = new TelegramSessionManager({ ...config, dataDir: dir, persist: true, dbKey: secreto }, {
      factory: (tokenHash) => { fabricados.push(tokenHash); return session; },
    });
    await manager.init();
    await baseEnDisco(dir);
    expect(await manager.resolve(null, '127.0.0.1')).toBeNull();
    const revive = await manager.resolve(cookieViva, '127.0.0.1');
    expect(revive).toBe(session);
    expect(fabricados).toEqual([hashSessionToken(cookieViva)]);
    expect(session.open).toHaveBeenCalledOnce();
    expect(manager.get(cookieViva)).toBe(session);
    await manager.close();
  });

  it('no revive sin base en disco ni gasta un cliente de TDLib', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'wrgram-persist-'));
    directories.push(dir);
    const fabricados: string[] = [];
    const manager = new TelegramSessionManager({ ...config, dataDir: dir, persist: true, dbKey: secreto }, {
      factory: (tokenHash) => { fabricados.push(tokenHash); return fakeSession(); },
    });
    await manager.init();
    expect(await manager.resolve(cookieViva, '127.0.0.1')).toBeNull();
    expect(fabricados).toEqual([]);
    await manager.close();
  });

  it('tira la base que TDLib no pudo abrir y deja que el navegador vuelva a entrar', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'wrgram-persist-'));
    directories.push(dir);
    const session = fakeSession({ enabled: true, active: false, step: 'unsupported' });
    const manager = new TelegramSessionManager({ ...config, dataDir: dir, persist: true, dbKey: secreto }, { factory: () => session });
    await manager.init();
    await baseEnDisco(dir);
    expect(await manager.resolve(cookieViva, '127.0.0.1')).toBeNull();
    expect(session.dispose).toHaveBeenCalledWith({ purge: true });
    expect(manager.snapshot().sessions).toBe(0);
    await manager.close();
  });

  it('el revive respeta el tope global y el tope por conexión', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'wrgram-persist-'));
    directories.push(dir);
    const manager = new TelegramSessionManager({ ...config, dataDir: dir, persist: true, dbKey: secreto, maxSessions: 1, maxSessionsPerIp: 3 }, {
      factory: () => fakeSession({ enabled: true, active: true, step: 'ready' }),
    });
    await manager.init();
    await baseEnDisco(dir);
    await manager.create('127.0.0.9');
    expect(await manager.resolve(cookieViva, '127.0.0.8')).toBeNull();
    await manager.close();

    const otraIp = await mkdtemp(join(tmpdir(), 'wrgram-persist-'));
    directories.push(otraIp);
    const porIp = new TelegramSessionManager({ ...config, dataDir: otraIp, persist: true, dbKey: secreto, maxSessions: 4, maxSessionsPerIp: 1 }, {
      factory: () => fakeSession({ enabled: true, active: true, step: 'ready' }),
    });
    await porIp.init();
    await baseEnDisco(otraIp);
    await porIp.create('127.0.0.7');
    expect(await porIp.resolve(cookieViva, '127.0.0.7')).toBeNull();
    await porIp.close();
  });

  it('purga la base cuando se cierra sesión aunque la persistencia esté activada', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'wrgram-persist-'));
    directories.push(dir);
    const session = fakeSession({ enabled: true, active: true, step: 'ready' });
    const manager = new TelegramSessionManager({ ...config, dataDir: dir, persist: true, dbKey: secreto }, { factory: () => session });
    await manager.init();
    const { token } = await manager.create('127.0.0.1');
    await manager.destroy(token);
    expect(session.dispose).toHaveBeenCalledWith({ purge: true });
    await manager.close();
  });

  it('cierra una sesión persistida antes de que otro pedido pueda reabrirla', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'wrgram-persist-'));
    directories.push(dir);
    const session = fakeSession({ enabled: true, active: true, step: 'ready' });
    const sessionDir = join(dir, 'sessions', hashSessionToken(cookieViva));
    session.dispose.mockImplementation(async () => {
      await rm(sessionDir, { recursive: true, force: true });
      return undefined;
    });
    const factory = vi.fn(() => session);
    const manager = new TelegramSessionManager({ ...config, dataDir: dir, persist: true, dbKey: secreto }, { factory });
    await manager.init();
    await baseEnDisco(dir);
    try {
      await expect(Promise.all([manager.destroy(cookieViva), manager.resolve(cookieViva, '127.0.0.1')]))
        .resolves.toEqual([true, null]);
      expect(factory).toHaveBeenCalledOnce();
      expect(session.resume).toHaveBeenCalledOnce();
      expect(session.dispose).toHaveBeenCalledWith({ purge: true });
    } finally {
      await manager.close();
    }
  });

  it('al caducar deja la base autorizada y tira la que no llegó a autenticarse', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'wrgram-persist-'));
    directories.push(dir);
    const lista = [
      fakeSession({ enabled: true, active: true, step: 'ready' }),
      fakeSession({ enabled: true, active: true, step: 'phone' }),
    ];
    let siguiente = 0;
    const manager = new TelegramSessionManager({ ...config, dataDir: dir, persist: true, dbKey: secreto, maxSessions: 4, maxSessionsPerIp: 4 }, {
      factory: () => lista[siguiente++] ?? fakeSession(),
    });
    await manager.init();
    await manager.create('127.0.0.1');
    await manager.create('127.0.0.2');
    for (const session of lista) session.lastSeen = Date.now() - config.sessionTtlMs - 1;
    await manager.sweep();
    expect(lista[0].dispose).toHaveBeenCalledWith({ purge: false });
    expect(lista[1].dispose).toHaveBeenCalledWith({ purge: true });
    await manager.close();
  });
});
