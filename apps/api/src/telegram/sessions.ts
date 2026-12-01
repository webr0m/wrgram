import { createHash, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { TELEGRAM_SESSION_COOKIE, type TelegramWebConfig } from './config';
import { TelegramGatewayError, TdlibSession } from './tdlib';

export interface ManagedTelegramSession {
  session: TdlibSession;
  ip: string;
}

function requirePendingLogin(session: TdlibSession): void {
  if (!['phone', 'qr', 'code', 'email', 'emailCode', 'password', 'registration'].includes(session.authSnapshot().step)) {
    throw new TelegramGatewayError(409, 'La sesión ya no es un acceso pendiente. Recarga para recuperar tu cuenta.');
  }
}

export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('base64url');
}

export function readCookie(header: string | undefined, name = TELEGRAM_SESSION_COOKIE): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    const key = part.slice(0, index).trim();
    if (key !== name) continue;
    const value = part.slice(index + 1).trim();
    if (/^[A-Za-z0-9_-]{20,200}$/.test(value)) return value;
  }
  return null;
}

export function sessionCookie(token: string, config: TelegramWebConfig, maxAgeSeconds: number): string {
  return [
    `${TELEGRAM_SESSION_COOKIE}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`,
    ...(config.secureCookies ? ['Secure'] : []),
  ].join('; ');
}

export function clearSessionCookie(config: TelegramWebConfig): string {
  return sessionCookie('', config, 0);
}

interface SessionFactory {
  (tokenHash: string): TdlibSession;
}

const realFactory = (config: TelegramWebConfig): SessionFactory => (tokenHash) => new TdlibSession(config, tokenHash);

export class TelegramSessionManager {
  private readonly sessions = new Map<string, ManagedTelegramSession>();
  private readonly factory: SessionFactory;
  private timer: NodeJS.Timeout | null = null;
  private closed = false;
  private createLock: Promise<void> = Promise.resolve();

  constructor(
    private readonly config: TelegramWebConfig,
    options: { factory?: SessionFactory; cleanupOrphans?: boolean } = {},
  ) {
    this.factory = options.factory ?? realFactory(config);
    this.cleanupOrphans = options.cleanupOrphans ?? true;
  }

  private readonly cleanupOrphans: boolean;

  async init(): Promise<void> {
    if (this.timer || this.closed) return;
    if (this.cleanupOrphans && !this.config.persist) {
      // Sin persistencia las claves de cifrado viven solo en memoria: una base de un proceso
      // anterior no se puede abrir y debe eliminarse. La autorización remota se revoca en Telegram.
      await rm(join(this.config.dataDir, 'sessions'), { recursive: true, force: true }).catch(() => undefined);
    }
    await mkdir(join(this.config.dataDir, 'sessions'), { recursive: true, mode: 0o700 });
    this.timer = setInterval(() => { void this.withCreateLock(() => this.sweep()); }, 60_000);
    this.timer.unref();
  }

  private total(): number {
    return this.sessions.size;
  }

  private countIp(ip: string): number {
    let count = 0;
    for (const entry of this.sessions.values()) if (entry.ip === ip) count++;
    return count;
  }

  private capacityFree(ip: string): boolean {
    return this.total() < this.config.maxSessions && this.countIp(ip) < this.config.maxSessionsPerIp;
  }

  /** Las altas se serializan: dos peticiones simultáneas no pueden pasarse del tope global. */
  private async withCreateLock<T>(run: () => Promise<T>): Promise<T> {
    const previous = this.createLock;
    let release!: () => void;
    this.createLock = new Promise<void>((resolve) => { release = resolve; });
    await previous;
    try {
      return await run();
    } finally {
      release();
    }
  }

  async create(ip: string): Promise<{ token: string; session: TdlibSession }> {
    return this.withCreateLock(async () => {
      if (this.closed) throw new TelegramGatewayError(503, 'El servicio TDLib se está cerrando.');
      await this.sweep();
      if (this.total() >= this.config.maxSessions) {
        throw new TelegramGatewayError(429, 'Hay demasiadas sesiones web activas en este servidor. Espera a que caduquen o cierra sesión en otro dispositivo.');
      }
      if (this.countIp(ip) >= this.config.maxSessionsPerIp) {
        throw new TelegramGatewayError(429, 'Hay demasiadas sesiones web activas desde esta conexión. Cierra una antes de crear otra.');
      }
      const token = randomBytes(32).toString('base64url');
      const tokenHash = hashSessionToken(token);
      const session = this.factory(tokenHash);
      try {
        await session.open();
      } catch (error) {
        await session.dispose({ purge: true }).catch(() => undefined);
        throw error;
      }
      this.sessions.set(tokenHash, { session, ip });
      return { token, session };
    });
  }

  /**
   * La cookie manda: si el proceso la conoce se usa, y si no, con la persistencia activada
   * se reabre su base. Así un reinicio del gateway no devuelve al navegador al teléfono.
   */
  async resolve(token: string | null, ip: string): Promise<TdlibSession | null> {
    const known = this.get(token);
    if (known) return known;
    if (this.closed || !this.config.persist || !token) return null;
    const tokenHash = hashSessionToken(token);
    const database = join(this.config.dataDir, 'sessions', tokenHash, 'database');
    if (!existsSync(database)) return null;
    return this.withCreateLock(async () => {
      await this.sweep();
      const hit = this.sessions.get(tokenHash);
      if (hit) { hit.session.lastSeen = Date.now(); return hit.session; }
      if (this.closed || !this.capacityFree(ip) || !existsSync(database)) return null;
      const session = this.factory(tokenHash);
      try {
        await session.open();
      } catch {
        await session.dispose({ purge: true }).catch(() => undefined);
        return null;
      }
      if ((await session.resume()).step === 'unsupported') {
        // La base ya no corresponde a esta clave: se tira y el navegador vuelve a pedir el teléfono.
        await session.dispose({ purge: true }).catch(() => undefined);
        return null;
      }
      session.lastSeen = Date.now();
      this.sessions.set(tokenHash, { session, ip });
      return session;
    });
  }

  get(token: string | null | undefined): TdlibSession | null {
    if (!token) return null;
    const entry = this.sessions.get(hashSessionToken(token));
    if (!entry) return null;
    entry.session.lastSeen = Date.now();
    return entry.session;
  }

  async destroy(token: string | null | undefined, onlyPending = false): Promise<boolean> {
    if (!token) return false;
    const hash = hashSessionToken(token);
    return this.withCreateLock(async () => {
      const entry = this.sessions.get(hash);
      if (entry) {
        if (onlyPending) requirePendingLogin(entry.session);
        this.sessions.delete(hash);
        await entry.session.dispose({ purge: true });
        return true;
      }
      // Tras reiniciar, una sesión persistida solo vive en disco hasta que llega su cookie.
      if (!this.config.persist || !existsSync(join(this.config.dataDir, 'sessions', hash, 'database'))) return false;
      const session = this.factory(hash);
      try {
        await session.open();
        if ((await session.resume()).step === 'starting') {
          throw new TelegramGatewayError(503, 'Telegram todavía está recuperando la sesión. Vuelve a intentar cerrarla.');
        }
      } catch (error) {
        await session.dispose({ purge: false }).catch(() => undefined);
        throw error;
      }
      if (onlyPending) {
        try { requirePendingLogin(session); }
        catch (error) { await session.dispose({ purge: false }).catch(() => undefined); throw error; }
      }
      await session.dispose({ purge: true });
      return true;
    });
  }

  /**
   * Caducar una sesión ya autorizada con la persistencia activada es solo soltarla:
   * la base queda en disco para que la misma cookie la reabra. Todo lo demás se tira.
   */
  private purgeOnClose(authenticated: boolean): boolean {
    return !this.config.persist || !authenticated;
  }

  async sweep(): Promise<void> {
    const now = Date.now();
    for (const [hash, entry] of [...this.sessions]) {
      const authenticated = entry.session.authSnapshot().step === 'ready';
      const ttl = authenticated ? this.config.sessionTtlMs : this.config.authTtlMs;
      if (now - entry.session.lastSeen <= ttl) continue;
      this.sessions.delete(hash);
      await entry.session.dispose({ purge: this.purgeOnClose(authenticated) }).catch(() => undefined);
    }
  }

  async close(): Promise<void> {
    this.closed = true;
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    const entries = [...this.sessions.values()];
    this.sessions.clear();
    await Promise.allSettled(entries.map((entry) => {
      const lista = entry.session.authSnapshot().step === 'ready';
      return entry.session.dispose({ purge: this.purgeOnClose(lista) });
    }));
  }

  snapshot(): { sessions: number; ips: number } {
    return { sessions: this.sessions.size, ips: new Set([...this.sessions.values()].map((entry) => entry.ip)).size };
  }
}
