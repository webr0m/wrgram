import { randomBytes } from 'node:crypto';
import { mkdir, open, rm, stat, statfs } from 'node:fs/promises';
import { join } from 'node:path';
import { TELEGRAM_PREMIUM_UPLOAD_LIMIT, WEB_UPLOAD_CHUNK_SIZE } from '@wrgram/telegram';
import { TelegramGatewayError } from './tdlib';
import type { WebUpload, WebUploadMetadata } from './web-uploads';

const TTL_MS = 30 * 60_000;
const STAGING_BYTES = 16 * 1024 * 1024 * 1024;
const DISK_RESERVE = 64 * 1024 * 1024;
interface Pending {
  token: string; path: string; size: number; received: number; at: number; head: Buffer; input: WebUploadMetadata;
  timer?: ReturnType<typeof setTimeout>;
}

/** Bounded disk writes only: selection, measurements and file slicing are done by the browser. */
export class WebUploadParts {
  private readonly pending = new Map<string, Pending>();
  private readonly locks = new Map<string, Promise<unknown>>();
  constructor(
    private readonly dir: string,
    private readonly maximum: () => number,
    private readonly occupied: () => { count: number; bytes: number },
    private readonly accept: (part: Pending) => Promise<WebUpload>,
    private readonly completed: (token: string) => WebUpload | undefined,
  ) {}

  get reserved(): number { return [...this.pending.values()].reduce((total, part) => total + part.size, 0); }
  get count(): number { return this.pending.size; }
  private view(part: Pending) { return { token: part.token, size: part.size, received: part.received, chunkSize: WEB_UPLOAD_CHUNK_SIZE }; }
  private checkSize(size: unknown): number {
    if (typeof size !== 'number' || !Number.isSafeInteger(size) || size <= 0) throw new TelegramGatewayError(400, 'El tamaño del archivo no es válido.');
    const max = this.maximum();
    const premium = max >= TELEGRAM_PREMIUM_UPLOAD_LIMIT;
    if (size > max) throw new TelegramGatewayError(413, `Tu cuenta de Telegram admite archivos de hasta ${premium ? 4 : 2} GB por subida.${!premium ? ' Con Telegram Premium, el límite es de 4 GB.' : ''}`);
    return size;
  }
  async begin(input: WebUploadMetadata, expectedSize: unknown) {
    const size = this.checkSize(expectedSize);
    // Serialize reservations too: two simultaneous starts must not overbook disk or slots.
    return this.lock('', async () => {
      for (const part of this.pending.values()) if (Date.now() - part.at > TTL_MS) await this.cancel(part.token);
      const occupied = this.occupied();
      if (occupied.count + this.count >= 12) throw new TelegramGatewayError(429, 'Termina o descarta alguno de los archivos pendientes antes de añadir otro.');
      if (occupied.bytes + this.reserved + size > STAGING_BYTES) throw new TelegramGatewayError(507, 'No queda espacio temporal para esta subida. Termina o descarta archivos pendientes.');
      await mkdir(this.dir, { recursive: true, mode: 0o700 });
      const disk = await statfs(this.dir, { bigint: true }).catch(error => {
        if (['ENOSYS', 'ENOTSUP'].includes(error?.code)) return undefined;
        throw error;
      });
      const outstanding = [...this.pending.values()].reduce((total, part) => total + part.size - part.received, 0);
      if (disk && disk.bavail * disk.bsize < BigInt(size + outstanding + DISK_RESERVE)) throw new TelegramGatewayError(507, 'No queda espacio suficiente para recibir el archivo.');
      const token = randomBytes(18).toString('base64url'), path = join(this.dir, `${token}.part`);
      const handle = await open(path, 'wx', 0o600); await handle.close();
      const part: Pending = { token, path, size, received: 0, at: Date.now(), head: Buffer.alloc(0), input };
      this.pending.set(token, part);
      this.expire(part);
      return this.view(part);
    });
  }
  private part(token: string): Pending {
    const part = this.pending.get(token);
    if (!part) throw new TelegramGatewayError(404, 'Esta subida no pertenece a la sesión o ya no está disponible.');
    if (Date.now() - part.at > TTL_MS) throw new TelegramGatewayError(410, 'La subida ha caducado. Vuelve a elegir el archivo.');
    this.checkSize(part.size);
    part.at = Date.now(); this.expire(part); return part;
  }
  private expire(part: Pending): void {
    clearTimeout(part.timer);
    part.timer = setTimeout(() => {
      if (Date.now() - part.at >= TTL_MS) void this.cancel(part.token).catch(() => undefined);
      else this.expire(part);
    }, TTL_MS);
    part.timer.unref?.();
  }
  async status(token: string) { return this.lock(token, async () => this.view(this.part(token))); }
  async append(token: string, offset: unknown, bytes: Buffer) {
    return this.lock(token, async () => {
      const part = this.part(token);
      if (typeof offset !== 'number' || !Number.isSafeInteger(offset) || offset !== part.received) throw new TelegramGatewayError(409, 'El bloque no coincide con la posición de la subida.');
      if (!Buffer.isBuffer(bytes) || bytes.length === 0 || bytes.length > WEB_UPLOAD_CHUNK_SIZE || offset + bytes.length > part.size) throw new TelegramGatewayError(400, 'El bloque de archivo no tiene un tamaño válido.');
      const handle = await open(part.path, 'r+');
      try {
        let written = 0;
        while (written < bytes.length) {
          const result = await handle.write(bytes, written, bytes.length - written, offset + written);
          if (result.bytesWritten === 0) throw new Error('No se pudo escribir el bloque.');
          written += result.bytesWritten;
        }
      } catch (error) { await handle.truncate(offset).catch(() => undefined); throw error; }
      finally { await handle.close(); }
      if (offset === 0) part.head = Buffer.from(bytes.subarray(0, 32));
      part.received += bytes.length; part.at = Date.now();
      return this.view(part);
    });
  }
  async finish(token: string): Promise<WebUpload> {
    return this.lock(token, async () => {
      const done = this.completed(token); if (done) return done;
      const part = this.part(token);
      if (part.received !== part.size || (await stat(part.path)).size !== part.size) throw new TelegramGatewayError(409, 'El archivo todavía no se ha recibido completo.');
      const upload = await this.accept(part); clearTimeout(part.timer); this.pending.delete(token); return upload;
    });
  }
  async cancel(token: string): Promise<void> {
    return this.lock(token, async () => {
      const part = this.pending.get(token); if (!part) return;
      clearTimeout(part.timer); this.pending.delete(token); await rm(part.path, { force: true });
    });
  }
  async clear(): Promise<void> {
    await Promise.allSettled([...this.locks.values()]);
    await Promise.all([...this.pending.keys()].map(token => this.cancel(token)));
  }
  private lock<T>(token: string, action: () => Promise<T>): Promise<T> {
    const previous = this.locks.get(token) ?? Promise.resolve();
    const task = previous.catch(() => undefined).then(action); this.locks.set(token, task);
    const release = () => { if (this.locks.get(token) === task) this.locks.delete(token); };
    void task.then(release, release); return task;
  }
}
