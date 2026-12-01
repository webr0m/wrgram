import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TELEGRAM_DOWNLOAD_LIMIT, TELEGRAM_PREMIUM_UPLOAD_LIMIT, TELEGRAM_STANDARD_UPLOAD_LIMIT, WEB_UPLOAD_CHUNK_SIZE, telegramUploadLimit } from '@wrgram/telegram';
import { WebUploadStore } from './web-uploads';
import { WebTransferGate } from './web-transfer-gate';
import { WebImageStore } from './web-images';
import { TdlibSession } from './tdlib';
import type { TelegramWebConfig } from './config';

const dirs: string[] = [];
afterEach(async () => { vi.useRealTimers(); for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true }); });
async function fixture(premium = false) {
  const dir = await mkdtemp(join(tmpdir(), 'wrgram-large-transfer-')); dirs.push(dir);
  const account = { premium }; const store = new WebUploadStore(dir, () => telegramUploadLimit(account.premium));
  return { store, dir, account };
}
describe('límites reales y subidas por bloques', () => {
  it('usa los límites exactos del cliente oficial, no un entero de 32 bits ni el techo de una previsualización', () => {
    expect(TELEGRAM_STANDARD_UPLOAD_LIMIT).toBe(2000 * 1024 ** 2 - 1);
    expect(TELEGRAM_PREMIUM_UPLOAD_LIMIT).toBe(4000 * 1024 ** 2 - 1);
    expect(TELEGRAM_DOWNLOAD_LIMIT).toBe(4000 * 1024 ** 2);
    expect(WEB_UPLOAD_CHUNK_SIZE).toBe(16 * 1024 ** 2);
  });
  it('autoriza según la cuenta del servidor, incluso si cambia Premium durante una subida', async () => {
    const { store, account } = await fixture();
    await expect(store.chunks().begin({ name: 'normal.bin', mime: '' }, TELEGRAM_STANDARD_UPLOAD_LIMIT + 1)).rejects.toMatchObject({ statusCode: 413 });
    account.premium = true;
    const part = await store.chunks().begin({ name: 'premium.bin', mime: '' }, TELEGRAM_PREMIUM_UPLOAD_LIMIT);
    expect(part.size).toBeGreaterThan(2 ** 31);
    await expect(store.chunks().begin({ name: 'exceso.bin', mime: '' }, TELEGRAM_PREMIUM_UPLOAD_LIMIT + 1)).rejects.toMatchObject({ statusCode: 413 });
    account.premium = false;
    await expect(store.chunks().append(part.token, 0, Buffer.from('a'))).rejects.toMatchObject({ statusCode: 413 });
    await store.drop(part.token);
  });
  it('ensambla en disco, controla posiciones y finaliza de forma idempotente sin exponer rutas', async () => {
    const { store, dir } = await fixture();
    const first = Buffer.from('%PDF-1.4\n'), second = Buffer.from('cuerpo');
    const part = await store.chunks().begin({ name: '../informe.pdf', mime: 'application/pdf' }, first.length + second.length);
    expect(store.get(part.token)).toBeUndefined();
    await store.chunks().append(part.token, 0, first);
    await expect(store.chunks().append(part.token, 0, first)).rejects.toMatchObject({ statusCode: 409 });
    await expect(store.chunks().finish(part.token)).rejects.toMatchObject({ statusCode: 409 });
    await expect(store.chunks().append(part.token, first.length, Buffer.concat([second, Buffer.from('x')]))).rejects.toMatchObject({ statusCode: 400 });
    await store.chunks().append(part.token, first.length, second);
    const done = await store.chunks().finish(part.token);
    expect(await readFile(done.path)).toEqual(Buffer.concat([first, second]));
    expect(done.path.startsWith(join(dir, 'uploads'))).toBe(true);
    expect(await store.chunks().finish(part.token)).toEqual(done);
    await store.clear();
  });
  it('no permite bloques sobredimensionados ni identificadores de otra sesión y limpia cancelaciones', async () => {
    const { store, dir } = await fixture();
    const part = await store.chunks().begin({ name: 'archivo', mime: '' }, WEB_UPLOAD_CHUNK_SIZE + 1);
    await expect(store.chunks().append(part.token, 0, Buffer.alloc(WEB_UPLOAD_CHUNK_SIZE + 1))).rejects.toMatchObject({ statusCode: 400 });
    const other = (await fixture()).store;
    await expect(other.chunks().status(part.token)).rejects.toMatchObject({ statusCode: 404 });
    await store.drop(part.token);
    expect(await readdir(join(dir, 'uploads'))).toEqual([]);
  });
  it('caduca los bloques abandonados sin necesitar consultas del navegador', async () => {
    const { store, dir } = await fixture();
    vi.useFakeTimers();
    await store.chunks().begin({ name: 'archivo', mime: '' }, 3);
    await vi.advanceTimersByTimeAsync(30 * 60_000 + 1);
    await vi.waitFor(async () => expect(await readdir(join(dir, 'uploads'))).toEqual([]));
  });
  it('conserva el archivo pendiente para TDLib y lo recupera tras reiniciar', async () => {
    const { store, dir } = await fixture();
    const upload = await store.put({ name: 'archivo', mime: '', bytes: Buffer.from('archivo') });
    await store.sent(upload.token, { chat_id: '-100', id: '99', sending_state: { _: 'messageSendingStatePending' } });
    expect(store.get(upload.token)).toBeUndefined(); expect(await readFile(upload.path, 'utf8')).toBe('archivo');
    await store.clear({ preserveInFlight: true });
    const restored = new WebUploadStore(dir); await restored.restore(); await restored.restore();
    await restored.messageFailed('-100', '99', '100');
    await restored.messageFinished('-100', '100');
    expect(await readdir(join(dir, 'uploads'))).toEqual([]);
  });
  it('resuelve la carrera de confirmación anterior a la devolución de sendMessage', async () => {
    const { store, dir } = await fixture();
    const upload = await store.put({ name: 'archivo', mime: '', bytes: Buffer.from('archivo') });
    await store.messageFinished('1', '8');
    await store.sent(upload.token, { chat_id: '1', id: '8', sending_state: {} });
    expect(await readdir(join(dir, 'uploads'))).toEqual([]);
  });
  it('conserva todos los archivos cuando un mensaje contiene varios medios', async () => {
    const { store, dir } = await fixture();
    for (let index = 0; index < 2; index++) {
      const upload = await store.put({ name: `archivo${index}`, mime: '', bytes: Buffer.from('archivo') });
      await store.sent(upload.token, { chat_id: '1', id: '8', sending_state: {} });
    }
    expect(await readdir(join(dir, 'uploads'))).toHaveLength(4);
    await store.messageFinished('1', '8');
    expect(await readdir(join(dir, 'uploads'))).toEqual([]);
  });
});

describe('cola global antes de leer el cuerpo', () => {
  it('limita a dos bloques y reutiliza las plazas una sola vez', async () => {
    const gate = new WebTransferGate(2, 1), signal = new AbortController().signal;
    const one = await gate.take(signal), two = await gate.take(signal), ready = vi.fn();
    const three = gate.take(signal).then(release => { ready(); return release; });
    await expect(gate.take(signal)).rejects.toMatchObject({ statusCode: 429 });
    expect(ready).not.toHaveBeenCalled(); one(); one(); const releaseThree = await three;
    expect(ready).toHaveBeenCalledOnce(); two(); releaseThree();
    (await gate.take(signal))();
  });
  it('retira una espera si el navegador se desconecta', async () => {
    const gate = new WebTransferGate(1, 1), controller = new AbortController();
    const release = await gate.take(new AbortController().signal);
    const pending = gate.take(controller.signal); controller.abort();
    await expect(pending).rejects.toMatchObject({ statusCode: 499 }); release();
    (await gate.take(new AbortController().signal))();
  });
});

describe('recepción de archivos Premium por cualquier cuenta', () => {
  it('admite un archivo anunciado por encima de 2 GB y rechaza el byte que excede Telegram', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'wrgram-download-ceiling-')); dirs.push(dir);
    const invoke = vi.fn(async (q: Record<string, unknown>) => ({ id: q.file_id, size: q.file_id === 1 ? TELEGRAM_DOWNLOAD_LIMIT : TELEGRAM_DOWNLOAD_LIMIT + 1, local: {} }));
    const store = new WebImageStore(dir, invoke);
    store.remember({ id: 1, kind: 'file', mime: 'application/octet-stream', name: 'grande.bin', ready: false, size: TELEGRAM_DOWNLOAD_LIMIT });
    store.remember({ id: 2, kind: 'file', mime: 'application/octet-stream', name: 'exceso.bin', ready: false, size: TELEGRAM_DOWNLOAD_LIMIT + 1, downloadLimit: Infinity });
    expect(await store.prepare(1)).toBe(false);
    await expect(store.prepare(2)).rejects.toMatchObject({ statusCode: 413 });
    expect(invoke.mock.calls.find(([q]) => q._ === 'downloadFile')?.[0]).toMatchObject({ file_id: 1, limit: 0, synchronous: false });
    store.dispose();
  });
  it('sirve el documento por ruta y no lee todo el archivo en un Buffer', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'wrgram-download-stream-')); dirs.push(dir);
    await mkdir(join(dir, 'files')); const path = join(dir, 'files', 'documento.bin'); await writeFile(path, 'bytes');
    const store = new WebImageStore(dir, async () => ({ size: 5, local: { path, is_downloading_completed: true } }));
    store.remember({ id: 1, kind: 'file', mime: 'application/octet-stream', name: 'documento.bin', ready: true, size: 5 });
    expect(await store.stream(1)).toMatchObject({ size: 5, mime: 'application/octet-stream' });
    store.dispose();
  });
});

describe('Premium autoritativo de TDLib', () => {
  it('aplica altas y bajas notificadas por Telegram a los límites de subida', () => {
    const session = new TdlibSession({ dataDir: tmpdir(), persist: false } as TelegramWebConfig, 'premium-unit');
    const shadow = session as unknown as { onUpdate(update: Record<string, unknown>): void };
    expect(session.uploads().maximumSize()).toBe(TELEGRAM_STANDARD_UPLOAD_LIMIT);
    shadow.onUpdate({ _: 'updateOption', name: 'is_premium', value: { _: 'optionValueBoolean', value: true } });
    expect(session.wallet().premium).toBe(true); expect(session.uploads().maximumSize()).toBe(TELEGRAM_PREMIUM_UPLOAD_LIMIT);
    shadow.onUpdate({ _: 'updateOption', name: 'is_premium', value: { _: 'optionValueBoolean', value: false } });
    expect(session.wallet().premium).toBe(false); expect(session.uploads().maximumSize()).toBe(TELEGRAM_STANDARD_UPLOAD_LIMIT);
  });
});
