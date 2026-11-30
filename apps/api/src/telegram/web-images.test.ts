import { mkdtemp, mkdir, writeFile, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TGS_MIME, WEB_DOC_LIMIT, WEB_STICKER_LIMIT, chatPhotoMedia, documentMedia, messagePhotoMedia, messageStickerMedia, messageVideoMedia, messageVoiceNoteMedia, type WebMedia } from '@wrgram/telegram';
import { WebImageStore } from './web-images';

const directories: string[] = [];
afterEach(async () => { for (const directory of directories.splice(0)) await rm(directory, { recursive: true, force: true }); });
const photo = {
  content: { _: 'messagePhoto', caption: { text: 'Un pie de foto' }, photo: {
    minithumbnail: { data: '/9j/AA==' },
    sizes: [
      { width: 90, height: 60, photo: { id: 10, size: 100, local: { is_downloading_completed: false } } },
      { width: 1280, height: 853, photo: { id: 20, size: 2000, local: { is_downloading_completed: false } } },
    ],
  } },
};
describe('miniaturas y fotos: contrato web', () => {
  it('incluye la miniatura inmediata y las variantes de Telegram sin rutas de disco', () => {
    expect(messagePhotoMedia(photo)).toMatchObject({
      id: 20, mime: 'image/jpeg', kind: 'image', ready: false,
      minithumbnail: 'data:image/jpeg;base64,/9j/AA==', thumbnail: { id: 10 },
      variants: [{ id: 10, width: 90, height: 60, size: 100 }, { id: 20, width: 1280, height: 853, size: 2000 }],
    });
    expect(JSON.stringify(messagePhotoMedia(photo))).not.toContain('path');
  });
  it('no publica ni miniaturas ni archivos de contenido autodestructible', () => {
    expect(messagePhotoMedia({ ...photo, self_destruct_in: 10 })).toBeUndefined();
    expect(messagePhotoMedia({ ...photo, self_destruct_type: { _: 'messageSelfDestructTypeImmediately' } })).toBeUndefined();
    expect(messagePhotoMedia({ ...photo, ephemeral_content: { _: 'ephemeralMessage' } })).toBeUndefined();
  });
  it('no acepta data URLs ni un base64 arbitrariamente grande como miniatura', () => {
    expect(chatPhotoMedia({ photo: { minithumbnail: { data: 'data:text/html,<script>' } } })).toBeUndefined();
    expect(chatPhotoMedia({ photo: { minithumbnail: { data: 'A'.repeat(22004) } } })).toBeUndefined();
  });
  it('expone las dos tallas del avatar para que la interfaz no dependa del minithumbnail borroso', () => {
    expect(chatPhotoMedia({ photo: { small: { id: 77 }, big: { id: 78 }, minithumbnail: { data: '/9j/AA==' } } })).toMatchObject({
      id: 78, thumbnail: { id: 77, width: 100, height: 100 },
      variants: [{ id: 77, width: 100, height: 100 }, { id: 78, width: 600, height: 600 }],
    });
  });
  it('usa las dimensiones reales cuando el esquema de chatPhoto ya las trae', () => {
    const photo = { sizes: [
      { type: 'M', width: 320, height: 320, photo: { id: 6 } },
      { type: 'S', width: 100, height: 100, photo: { id: 5 } },
    ] };
    expect(chatPhotoMedia({ photo })).toMatchObject({
      id: 6, thumbnail: { id: 5 },
      variants: [{ id: 5, width: 100 }, { id: 6, width: 320 }],
    });
  });
  it('sin ninguna talla útil el avatar sigue siendo solo la miniatura embebida', () => {
    const media = chatPhotoMedia({ photo: { minithumbnail: { data: '/9j/AA==' } } });
    expect(media).toMatchObject({ id: 0, minithumbnail: 'data:image/jpeg;base64,/9j/AA==' });
    expect(media && 'variants' in media).toBe(false);
  });
});

async function fixture() {
  const dir = await mkdtemp(join(tmpdir(), 'wrgram-web-images-')); directories.push(dir);
  await mkdir(join(dir, 'files'));
  const path = join(dir, 'files', 'photo.jpg');
  const bytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
  await writeFile(path, bytes);
  const invoke = vi.fn(async (_query: Record<string, any>) => ({ _: 'file', id: 20, size: bytes.length, local: { path, is_downloading_completed: true } }));
  const store = new WebImageStore(dir, invoke);
  return { store, invoke, dir, path, bytes };
}
describe('archivos de imagen privados por sesión', () => {
  it('sirve bytes de una imagen que esta sesión publicó', async () => {
    const { store, bytes } = await fixture();
    store.remember(messagePhotoMedia(photo));
    expect(await store.read(20)).toEqual({ bytes, mime: 'image/jpeg' });
    expect(store.readyIds()).toContain(20);
  });
  it.each(['profile_photos', 'thumbnails', 'stickers', 'stories'])('sirve la caché de TDLib en database/%s', async cache => {
    const { store, invoke, dir, bytes } = await fixture();
    const destination = join(dir, 'database', cache);
    await mkdir(destination, { recursive: true });
    const path = join(destination, 'thumbnail.jpg');
    await writeFile(path, bytes);
    invoke.mockResolvedValue({ _: 'file', id: 20, size: bytes.length, local: { path, is_downloading_completed: true } });
    store.remember(messagePhotoMedia(photo));
    await expect(store.read(20)).resolves.toEqual({ bytes, mime: 'image/jpeg' });
  });
  it('mantiene la base TDLib y los archivos de otra sesión fuera del acceso a miniaturas', async () => {
    const { store, invoke, dir, bytes } = await fixture();
    const other = await fixture();
    const database = join(dir, 'database');
    await mkdir(database);
    const internal = join(database, 'db.sqlite');
    await writeFile(internal, bytes);
    const linkedCache = join(database, 'thumbnails');
    await symlink(join(other.dir, 'files'), linkedCache, 'junction');
    store.remember(messagePhotoMedia(photo));
    for (const path of [internal, join(linkedCache, 'photo.jpg')]) {
      invoke.mockResolvedValue({ _: 'file', id: 20, size: bytes.length, local: { path, is_downloading_completed: true } });
      await expect(store.read(20)).rejects.toMatchObject({ statusCode: 404 });
    }
  });
  it('no permite adivinar un id ni reutilizar el de otra sesión', async () => {
    const { store, invoke } = await fixture();
    await expect(store.read(20)).rejects.toMatchObject({ statusCode: 404 });
    expect(invoke).not.toHaveBeenCalled();
  });
  it('descarga solo después de comprobar el tamaño y una sola vez para peticiones concurrentes', async () => {
    const { store, invoke, path, bytes } = await fixture();
    store.remember(messagePhotoMedia(photo));
    invoke.mockImplementation(async (query: Record<string, any>) => query._ === 'getFile'
      ? { _: 'file', id: 20, size: bytes.length, local: { path: '', is_downloading_completed: false } }
      : { _: 'file', id: 20, size: bytes.length, local: { path, is_downloading_completed: true } });
    await Promise.all([store.read(20), store.read(20)]);
    expect(invoke.mock.calls.filter(([query]) => query._ === 'downloadFile')).toHaveLength(1);
  });
  it('no devuelve una ruta local ni lee fuera del directorio de archivos de la sesión', async () => {
    const { store, invoke, dir } = await fixture();
    const outside = join(dir, 'database-secret.jpg'); await writeFile(outside, Buffer.from([255, 216, 255]));
    store.remember(messagePhotoMedia(photo));
    invoke.mockResolvedValue({ _: 'file', id: 20, size: 3, local: { path: outside, is_downloading_completed: true } });
    await expect(store.read(20)).rejects.toMatchObject({ statusCode: 404 });
  });
  it('bloquea archivos grandes antes de pedir su descarga', async () => {
    const { store, invoke } = await fixture();
    store.remember(messagePhotoMedia(photo));
    invoke.mockResolvedValue({ _: 'file', id: 20, size: 9 * 1024 * 1024, local: { path: '', is_downloading_completed: false } });
    await expect(store.read(20)).rejects.toMatchObject({ statusCode: 413 });
    expect(invoke).toHaveBeenCalledTimes(1);
  });
  it('no confunde HTML o SVG con una foto aunque su extensión sea jpg', async () => {
    const { store, path } = await fixture();
    store.remember(messagePhotoMedia(photo));
    await writeFile(path, '<svg onload="alert(1)"/>');
    await expect(store.read(20)).rejects.toMatchObject({ statusCode: 415 });
  });
});

describe('ronda DF · los documentos que la sesión publicó', () => {
  const doc = (id = 30, size = 4096) => ({ file_name: 'informe.pdf', mime_type: 'application/pdf', document: { id, size, local: { is_downloading_completed: false } } });

  /** Sesión con un archivo de verdad en su disco; `onDisk:false` simula el que Telegram todavía no bajó. */
  async function docsFixture(options: { onDisk?: boolean; outside?: boolean; size?: number } = {}) {
    const dir = await mkdtemp(join(tmpdir(), 'wrgram-web-docs-')); directories.push(dir);
    await mkdir(join(dir, 'files'));
    const path = join(dir, 'files', 'informe.pdf');
    const bytes = Buffer.from('%PDF-1.4 · ' + 'cuerpo del archivo. '.repeat(40));
    await writeFile(path, bytes);
    const size = options.size ?? bytes.length;
    const local = { path: options.outside ? join(dir, 'fuera-de-la-sesion.pdf') : path, is_downloading_completed: options.onDisk !== false };
    const invoke = vi.fn(async (query: Record<string, any>) => ({ _: 'file', id: query.file_id, size, local }));
    const store = new WebImageStore(dir, invoke);
    store.remember(documentMedia(doc(30, size)));
    return { store, invoke, dir, path, bytes };
  }

  it('anuncia el mime y el nombre que dijo Telegram, no los que escribe el visitante', async () => {
    const { store } = await docsFixture();
    expect(store.docInfo(30)).toEqual({ mime: 'application/pdf', name: 'informe.pdf', limit: WEB_DOC_LIMIT });
    expect(store.docInfo(31)).toBeUndefined();
    expect(store.docInfo(0)).toBeUndefined();
  });
  it('una foto no entra en la lista de documentos', async () => {
    const { store } = await docsFixture();
    store.remember(messagePhotoMedia(photo));
    expect(store.docInfo(20)).toBeUndefined();
    expect(store.docInfo(10)).toBeUndefined();
  });
  it('ordena la descarga y no espera los bytes dentro de la respuesta', async () => {
    const { store, invoke } = await docsFixture({ onDisk: false });
    expect(await store.prepare(30)).toBe(false);
    const orden = invoke.mock.calls.find(([query]) => query._ === 'downloadFile')?.[0];
    expect(orden).toMatchObject({ file_id: 30, priority: 32, offset: 0, limit: 0, synchronous: false });
    expect(store.readyIds()).not.toContain(30);
  });
  it('dice que ya está en disco sin volver a bajarlo', async () => {
    const { store, invoke } = await docsFixture();
    expect(await store.prepare(30)).toBe(true);
    expect(invoke.mock.calls.some(([query]) => query._ === 'downloadFile')).toBe(false);
    expect(store.readyIds()).toContain(30);
  });
  it('rechaza el id que la vista no publicó y el archivo pasado de su techo', async () => {
    const { store } = await docsFixture();
    await expect(store.prepare(999)).rejects.toMatchObject({ statusCode: 404 });
    expect(await store.prepare(30)).toBe(true);
    const { store: enorme, invoke: invoca } = await docsFixture({ onDisk: false, size: WEB_DOC_LIMIT + 1 });
    await expect(enorme.prepare(30)).rejects.toMatchObject({ statusCode: 413 });
    expect(invoca).toHaveBeenCalledTimes(1);
  });
  it('sirve el flujo solo si el archivo ya está en el disco de la sesión', async () => {
    const { store, bytes } = await docsFixture();
    const flujo = await store.stream(30);
    expect(flujo.mime).toBe('application/pdf');
    expect(flujo.size).toBe(bytes.length);
    // La ruta que devuelve `located` es la real de TDLib, que en Windows no coincide con la letra corta del temporal.
    expect(flujo.path.replace(/\\/g, '/')).toMatch(/\/files\/informe\.pdf$/);
  });
  it('no baja un documento dentro de la respuesta HTTP', async () => {
    const { store, invoke } = await docsFixture({ onDisk: false });
    await expect(store.stream(30)).rejects.toMatchObject({ statusCode: 503 });
    expect(invoke.mock.calls.some(([query]) => query._ === 'downloadFile')).toBe(false);
  });
  it('no enseña una ruta fuera del directorio de la sesión ni un id que no es documento', async () => {
    const { store } = await docsFixture({ outside: true });
    await expect(store.stream(30)).rejects.toMatchObject({ statusCode: 503 });
    const dentro = await docsFixture();
    dentro.store.remember(messagePhotoMedia(photo));
    await expect(dentro.store.stream(20)).rejects.toMatchObject({ statusCode: 404 });
  });
  it('recorta la ventana de bytes que le piden, igual que el `LimitedInputStream` del WebView', async () => {
    const { store, bytes } = await docsFixture();
    expect(await store.localBytes(30, 5, 10)).toEqual(bytes.subarray(5, 15));
    expect(await store.localBytes(30, -4, 8)).toEqual(bytes.subarray(0, 8));
    expect(await store.localBytes(30, 9, bytes.length)).toEqual(bytes.subarray(9));
    expect(await store.localBytes(30, bytes.length + 40, 8)).toEqual(Buffer.alloc(0));
    expect(await store.localSize(30)).toBe(bytes.length);
  });

  it('un documento anunciado sigue sirviendo después de salir de allowed', async () => {
    const { store } = await docsFixture();
    expect(await store.prepare(30)).toBe(true);
    expect(store.advertiseReadyIds(store.readyIds())).toEqual([30]);
    for (let id = 1000; id < 5000; id += 1) store.remember({ id, ready: false, mime: 'image/jpeg', kind: 'image', name: 'Foto', size: 8 });
    expect(store.docInfo(30)).toEqual({ mime: 'application/pdf', name: 'informe.pdf', limit: WEB_DOC_LIMIT });
    expect((await store.stream(30)).mime).toBe('application/pdf');
  });

  it('un documento no listo anunciado en el estado conserva su metadata tras el corte', async () => {
    const { store, invoke } = await docsFixture({ onDisk: false });
    store.beginStatePublication();
    store.rememberTree({ lote: [...Array.from({ length: 4000 }, (_, index) => ({ media: { id: 1000 + index, ready: false, mime: 'image/jpeg', kind: 'image', name: 'Foto', size: 8 } })), { media: { id: 30, ready: false, mime: 'application/pdf', kind: 'file', name: 'informe.pdf', size: 4096, downloadLimit: WEB_DOC_LIMIT } }] });
    expect(store.docInfo(30)).toEqual({ mime: 'application/pdf', name: 'informe.pdf', limit: WEB_DOC_LIMIT });
    expect(await store.prepare(30)).toBe(false);
    expect(invoke.mock.calls.some(([query]) => query._ === 'downloadFile' && query.file_id === 30)).toBe(true);
  });
});

describe('ronda DG · vídeo, audio y sticker animado salen por la tubería de archivos', () => {
  /**
   * Sesión con un archivo de verdad en su disco y la proyección que la vista publicó para él. La ronda DG abrió
   * `WebImageStore.remember` a las cuatro clases que no son foto (`NativeSnapshot.contentMedia`,
   * `NativeSnapshot.java:396-405`), así que lo que se comprueba aquí es el techo que viaja con cada una.
   */
  async function multimedia(media: WebMedia | undefined, bytes: Buffer, size = bytes.length) {
    const dir = await mkdtemp(join(tmpdir(), 'wrgram-web-multimedia-')); directories.push(dir);
    await mkdir(join(dir, 'files'));
    const path = join(dir, 'files', 'archivo');
    await writeFile(path, bytes);
    const invoke = vi.fn(async (query: Record<string, any>) => ({
      _: 'file', id: query.file_id, size,
      local: { path: query._ === 'getFile' ? path : '', is_downloading_completed: query._ === 'getFile' },
    }));
    const store = new WebImageStore(dir, invoke);
    store.remember(media);
    return { store, invoke };
  }
  const video = { content: { _: 'messageVideo', video: { video: { id: 300, size: 1200 }, mime_type: 'video/mp4', file_name: 'clip.mp4' } } };
  const voz = { content: { _: 'messageVoiceNote', voice_note: { voice: { id: 301, size: 90_000 }, mime_type: '' } } };
  const tgs = { content: { _: 'messageSticker', sticker: { sticker: { id: 302, size: 3 * 1024 * 1024 }, format: { _: 'stickerFormatTgs' }, emoji: '🥳' } } };

  it('el vídeo se anuncia con el mime de Telegram y su techo de documento', async () => {
    const { store } = await multimedia(messageVideoMedia(video), Buffer.from([0, 0, 0, 24, 102, 116, 121, 112]));
    expect(store.docInfo(300)).toEqual({ mime: 'video/mp4', name: 'clip.mp4', limit: WEB_DOC_LIMIT });
  });
  it('la nota de voz entra en la lista con el nombre fijo de Android', async () => {
    const { store } = await multimedia(messageVoiceNoteMedia(voz), Buffer.from('OggS'));
    expect(store.docInfo(301)).toEqual({ mime: 'audio/ogg', name: 'Nota de voz', limit: WEB_DOC_LIMIT });
  });
  it('un sticker del techo de Android: dos megabytes, y se rechaza antes de pedir la descarga', async () => {
    const { store, invoke } = await multimedia(messageStickerMedia(tgs), Buffer.alloc(0), 3 * 1024 * 1024);
    expect(store.docInfo(302)).toEqual({ mime: TGS_MIME, name: '🥳', limit: WEB_STICKER_LIMIT });
    await expect(store.prepare(302)).rejects.toMatchObject({ statusCode: 413 });
    expect(invoke).toHaveBeenCalledTimes(1);
  });
  it('el sticker que cabe se sirve como flujo, no como imagen sniffada', async () => {
    const zip = Buffer.from([0x50, 0x4b, 0x03, 0x04, 1, 2, 3, 4]);
    const { store } = await multimedia(messageStickerMedia({ content: { _: 'messageSticker', sticker: { sticker: { id: 303, size: zip.length }, format: { _: 'stickerFormatTgs' }, emoji: '🎉' } } }), zip);
    expect(await store.stream(303)).toMatchObject({ mime: TGS_MIME, size: zip.length });
    // `read()` es la ruta de las fotos: sniffa la cabecera y un ZIP no pasa, así que el sticker no puede ir por ahí.
    await expect(store.read(303)).rejects.toMatchObject({ statusCode: 415 });
  });
  it('lo que la vista no proyectó no se puede colar por id', async () => {
    const { store } = await multimedia(messageVideoMedia(video), Buffer.from([1, 2, 3, 4]));
    expect(store.docInfo(399)).toBeUndefined();
    await expect(store.prepare(399)).rejects.toMatchObject({ statusCode: 404 });
    await expect(store.stream(399)).rejects.toMatchObject({ statusCode: 404 });
  });
});

function deferred() {
  let release!: () => void;
  const promise = new Promise<void>(resolve => { release = resolve; });
  return { promise, release };
}
const avatarMedia = (id: number) => ({ id, ready: false, mime: 'image/jpeg', kind: 'image' as const, name: 'Foto del chat', size: 8, variants: [{ id, width: 100, height: 100, size: 8 }] });

/** Abre `n` descargas y las deja colgadas hasta que `hold.release()`; mide cuántas entran a la vez. */
async function heldFixture(localId = 0) {
  const dir = await mkdtemp(join(tmpdir(), 'wrgram-web-queue-')); directories.push(dir);
  await mkdir(join(dir, 'files'));
  const path = join(dir, 'files', 'photo.jpg');
  await writeFile(path, Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]));
  const hold = deferred();
  let inflight = 0, peak = 0;
  const invoke = vi.fn(async (query: Record<string, any>) => {
    if (query._ === 'getFile') {
      if (query.file_id === localId) return { _: 'file', id: query.file_id, size: 8, local: { path, is_downloading_completed: true } };
      return { _: 'file', id: query.file_id, size: 8, local: { path: '', is_downloading_completed: false } };
    }
    inflight += 1; peak = Math.max(peak, inflight);
    await hold.promise;
    inflight -= 1;
    return { _: 'file', id: query.file_id, size: 8, local: { path, is_downloading_completed: true } };
  });
  const store = new WebImageStore(dir, invoke);
  return { store, hold, peak: () => peak };
}

describe('la cola de miniaturas de una lista entera', () => {
  it('espera su turno en vez de rebotar los avatares que llegan juntos', async () => {
    const ids = Array.from({ length: 12 }, (_, index) => 100 + index);
    const { store, hold, peak } = await heldFixture();
    for (const id of ids) store.remember(avatarMedia(id));
    const reads = ids.map(id => store.read(id));
    hold.release();
    const answers = await Promise.all(reads);
    expect(answers.every(answer => answer.mime === 'image/jpeg')).toBe(true);
    expect(peak()).toBeLessThanOrEqual(8);
    expect(peak()).toBeGreaterThan(1);
  });
  it('sirve un archivo ya descargado aunque las ocho plazas estén ocupadas', async () => {
    const ids = Array.from({ length: 8 }, (_, index) => 200 + index);
    const { store, hold } = await heldFixture(300);
    for (const id of [...ids, 300]) store.remember(avatarMedia(id));
    const stuck = ids.map(id => store.read(id));
    const fast = await store.read(300);
    expect(fast.mime).toBe('image/jpeg');
    hold.release();
    await Promise.all(stuck);
  });
  it('muchas peticiones del mismo archivo comparten una sola descarga', async () => {
    const { store, hold } = await heldFixture();
    store.remember(avatarMedia(400));
    const flood = Array.from({ length: 70 }, () => store.read(400));
    hold.release();
    expect(await Promise.all(flood)).toHaveLength(70);
  });
  it('anuncia como lista una imagen que TDLib terminó por su cuenta', async () => {
    const { store } = await heldFixture();
    store.remember(avatarMedia(500));
    expect(store.observe({ _: 'file', id: 500, local: { is_downloading_completed: true } })).toBe(true);
    expect(store.readyIds()).toContain(500);
    expect(store.observe({ _: 'file', id: 500, local: { is_downloading_completed: true } })).toBe(false);
    expect(store.observe({ _: 'file', id: 501, local: { is_downloading_completed: true } })).toBe(false);
    expect(store.observe({ _: 'file', id: 502, local: { is_downloading_completed: false } })).toBe(false);
  });
});

describe('ronda DH · las tres listas del almacén y el reintento del puente', () => {
  /**
   * Sesión con los dos caminos que tiene el almacén: una foto, que se lee aquí mismo (`read`), y un documento, que se
   * ordena a TDLib y se espera (`prepare`). `roto` deja la foto fuera del directorio de la sesión —la salida mala de
   * `NativeMediaStore.java:72` y `:80`—, `techo` la pone por encima de su techo (`:97`) y `enVuelo` finge la
   * transferencia que TDLib aún no terminó (`:70`).
   */
  async function par(opciones: { roto?: boolean; techo?: number; tamano?: number; enVuelo?: boolean; falla?: boolean } = {}) {
    const dir = await mkdtemp(join(tmpdir(), 'wrgram-web-retry-')); directories.push(dir);
    await mkdir(join(dir, 'files'));
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
    const foto = join(dir, 'files', 'foto.jpg'), ajena = join(dir, 'ajeno.jpg'), doc = join(dir, 'files', 'clip.mp4');
    await writeFile(foto, jpeg); await writeFile(ajena, jpeg); await writeFile(doc, jpeg);
    const tamano = opciones.tamano ?? jpeg.length;
    const invoke = vi.fn(async (query: Record<string, any>) => {
      if (query._ === 'downloadFile' && opciones.falla) throw new Error('el transporte se cayó');
      if (Number(query.file_id) === 300) {
        return { _: 'file', id: 300, size: tamano, local: opciones.enVuelo
          ? { path: '', is_downloading_completed: false, is_downloading_active: true }
          : { path: doc, is_downloading_completed: true } };
      }
      return { _: 'file', id: query.file_id, size: jpeg.length, local: { path: opciones.roto ? ajena : foto, is_downloading_completed: true } };
    });
    const store = new WebImageStore(dir, invoke);
    const fotoMedia: WebMedia = { id: 20, ready: false, mime: 'image/jpeg', kind: 'image', name: 'Foto', size: jpeg.length };
    const docMedia: WebMedia = { id: 300, ready: false, mime: 'video/mp4', kind: 'video', name: 'clip.mp4', size: tamano, downloadLimit: opciones.techo ?? WEB_DOC_LIMIT };
    store.remember(fotoMedia); store.remember(docMedia);
    return { store, invoke, foto, jpeg, dir };
  }
  /** Deja correr las promesas que `retry` lanza sin esperar, hasta que el almacén cambia de lista. */
  async function hasta(condicion: () => boolean): Promise<void> {
    for (let intento = 0; intento < 400 && !condicion(); intento += 1) await new Promise<void>(resolve => { setTimeout(resolve, 1); });
    expect(condicion()).toBe(true);
  }
  const pedidoA = (invoke: ReturnType<typeof vi.fn>, tipo: string) => invoke.mock.calls.filter(([query]) => query._ === tipo).length;

  it('el techo roto y la ruta ajena dejan el archivo en la lista de fallos', async () => {
    const { store } = await par({ roto: true, techo: WEB_STICKER_LIMIT, tamano: 3 * 1024 * 1024 });
    await expect(store.read(20)).rejects.toMatchObject({ statusCode: 404 });
    await expect(store.prepare(300)).rejects.toMatchObject({ statusCode: 413 });
    expect(store.failedIds()).toEqual([20, 300]);
    expect(store.readyIds()).toEqual([]);
  });

  it('retry reanuda cada caído, contesta con cuántos y no espera un solo byte', async () => {
    const { store, invoke } = await par({ roto: true, techo: WEB_STICKER_LIMIT, tamano: 3 * 1024 * 1024 });
    await expect(store.read(20)).rejects.toMatchObject({ statusCode: 404 });
    await expect(store.prepare(300)).rejects.toMatchObject({ statusCode: 413 });
    const antes = invoke.mock.calls.length;
    expect(store.retry()).toBe(2);
    // `NativeBridge.java:846`: la respuesta sale con el recuento; el aviso de TDLib llega después.
    expect(store.failedIds()).toEqual([]);
    expect(store.loadingIds()).toEqual([20]);
    await hasta(() => store.failedIds().length === 2);
    expect(pedidoA(invoke, 'getFile')).toBeGreaterThan(antes);
  });

  it('lo que al segundo intento ya está en disco sale del fallo y entra en la lista de listos', async () => {
    const { store, invoke, foto, jpeg } = await par({ roto: true });
    await expect(store.read(20)).rejects.toMatchObject({ statusCode: 404 });
    expect(store.failedIds()).toEqual([20]);
    invoke.mockImplementation(async (query: Record<string, any>) => ({ _: 'file', id: query.file_id, size: jpeg.length, local: { path: foto, is_downloading_completed: true } }));
    expect(store.retry()).toBe(1);
    await hasta(() => store.readyIds().includes(20));
    expect(store.failedIds()).toEqual([]);
    expect(store.loadingIds()).toEqual([]);
  });

  it('un documento ordenado cuenta como «descargando» hasta que TDLib lo anuncia', async () => {
    const { store, invoke } = await par({ enVuelo: true });
    expect(await store.prepare(300)).toBe(false);
    expect(store.loadingIds()).toContain(300);
    expect(store.readyIds()).toEqual([]);
    expect(store.failedIds()).toEqual([]);
    // `NativeMediaStore.java:100`: la segunda orden no vuelve a pedir la descarga; `retry` lo agradece.
    expect(await store.prepare(300)).toBe(false);
    expect(pedidoA(invoke, 'downloadFile')).toBe(1);
    expect(store.observe({ _: 'file', id: 300, local: { is_downloading_completed: true } })).toBe(true);
    expect(store.loadingIds()).toEqual([]);
    expect(store.readyIds()).toEqual([300]);
  });

  it('TDLib rebota la orden: el documento pasa de «descargando» a fallido', async () => {
    const { store } = await par({ enVuelo: true, falla: true });
    await expect(store.prepare(300)).rejects.toThrow();
    expect(store.loadingIds()).toEqual([]);
    expect(store.failedIds()).toEqual([300]);
  });

  it('una transferencia activa no es un fallo', async () => {
    const { store } = await par({ roto: true });
    await expect(store.read(20)).rejects.toMatchObject({ statusCode: 404 });
    expect(store.failedIds()).toEqual([20]);
    // `NativeMediaStore.java:70`: se quita el aviso y se espera al siguiente aviso, no al reintento.
    expect(store.observe({ _: 'file', id: 20, size: 8, local: { is_downloading_active: true } })).toBe(false);
    expect(store.failedIds()).toEqual([]);
  });

  it('la marca de terminado puede ir una actualización por detrás de los bytes', async () => {
    const { store } = await par();
    // `NativeMediaStore.java:67`: `downloadedSize == size` con ruta no vacía vale tanto como la marca.
    expect(store.observe({ _: 'file', id: 20, size: 8, local: { is_downloading_completed: false, downloaded_size: 8, path: 'foto.jpg' } })).toBe(true);
    expect(store.readyIds()).toEqual([20]);
    expect(store.observe({ _: 'file', id: 300, size: 8, local: { is_downloading_completed: false, downloaded_size: 3, path: 'clip.mp4' } })).toBe(false);
    expect(store.observe({ _: 'file', id: 999, size: 8, local: { is_downloading_completed: true } })).toBe(false);
    expect(store.readyIds()).toEqual([20]);
  });

  it('el reintento sobre la lista vacía no despierta a TDLib', async () => {
    const { store, invoke } = await par();
    expect(store.retry()).toBe(0);
    expect(invoke).not.toHaveBeenCalled();
  });

  it('el registro caducado se lleva sus tres listas', async () => {
    const { store } = await par({ roto: true });
    await expect(store.read(20)).rejects.toMatchObject({ statusCode: 404 });
    expect(store.failedIds()).toEqual([20]);
    for (let id = 1000; id < 5000; id += 1) store.remember({ id, ready: false, mime: 'image/jpeg', kind: 'image', name: 'Foto', size: 8 });
    // `NativeMediaStore.java:58`: al salir el id del registro salen también sus contadores, y un reintento ya no lo
    // reanima: la vista dejó de publicar ese archivo.
    expect(store.retry()).toBe(0);
    expect(store.failedIds()).toEqual([]);
    expect(store.loadingIds()).toEqual([]);
  });

  it('un documento estancado sale de «descargando» y entra en la lista de fallos', async () => {
    const { store } = await par({ enVuelo: true });
    vi.useFakeTimers();
    try {
      await store.prepare(300);
      expect(store.loadingIds()).toEqual([300]);
      // `NativeMediaStore.java:126` y `:121`: hacen falta tres ventanas de ocho segundos sin mover un byte.
      await vi.advanceTimersByTimeAsync(8_000);
      await vi.advanceTimersByTimeAsync(8_000);
      expect(store.failedIds()).toEqual([]);
      await vi.advanceTimersByTimeAsync(8_000);
      expect(store.failedIds()).toEqual([300]);
      expect(store.loadingIds()).toEqual([]);
    } finally { vi.useRealTimers(); }
  });

  it('los bytes que avanzan vuelven a cero las ventanas de la vigilancia', async () => {
    const { store, invoke, jpeg } = await par({ enVuelo: true });
    let bajado = 0;
    invoke.mockImplementation(async (query: Record<string, any>) => Number(query.file_id) === 300 && query._ === 'getFile'
      ? { _: 'file', id: 300, size: jpeg.length, local: { path: '', is_downloading_completed: false, is_downloading_active: true, downloaded_size: bajado += 4 } }
      : { _: 'file', id: query.file_id, size: jpeg.length, local: { path: '', is_downloading_completed: false, is_downloading_active: true } });
    vi.useFakeTimers();
    try {
      await store.prepare(300);
      // `NativeMediaStore.java:119`: cada ventana con avance real resetea la cuenta, así que la descarga larga no se
      // castiga como estancada. Se cortan los cinco primeros ciclos y el archivo sigue en vuelo.
      for (let ciclo = 0; ciclo < 5; ciclo += 1) await vi.advanceTimersByTimeAsync(8_000);
      expect(store.failedIds()).toEqual([]);
      expect(store.loadingIds()).toEqual([300]);
      invoke.mockImplementation(async (query: Record<string, any>) => ({ _: 'file', id: query.file_id, size: jpeg.length, local: { path: '', is_downloading_completed: false, is_downloading_active: true } }));
      for (let ciclo = 0; ciclo < 3; ciclo += 1) await vi.advanceTimersByTimeAsync(8_000);
      expect(store.failedIds()).toEqual([300]);
    } finally { vi.useRealTimers(); }
  });
});

describe('mediaReady · leases de publicación', () => {
  const media = (id: number): WebMedia => ({ id, ready: true, mime: 'image/jpeg', kind: 'image', name: `Foto ${id}`, size: 8 });
  const internals = (store: WebImageStore) => store as unknown as {
    allowed: Set<number>;
    publishedReady: Map<number, { doc?: { mime: string; name: string; limit: number }; ready: boolean; expiresAt: number }>;
  };
  const llena = (store: WebImageStore, desde: number) => store.rememberTree({ chats: Array.from({ length: 4000 }, (_, i) => media(desde + i)) });

  it('un id anunciado sobrevive a su expulsión de allowed y se sirve', async () => {
    const { store, bytes } = await fixture();
    store.rememberTree({ chats: Array.from({ length: 4000 }, (_, i) => media(i + 1)) });
    const anunciados = store.advertiseReadyIds(store.readyIds());
    const objetivo = anunciados[0];
    llena(store, 4001);
    expect(internals(store).allowed.has(objetivo)).toBe(false);
    expect(await store.read(objetivo)).toEqual({ bytes, mime: 'image/jpeg' });
  });

  it('no convierte en lease un id arbitrario ni uno que no estaba listo', async () => {
    const { store, invoke } = await fixture();
    store.remember(media(20));
    store.remember({ ...media(30), ready: false });
    expect(store.advertiseReadyIds([20, 30, 999, '21', 0])).toEqual([20]);
    await expect(store.read(999)).rejects.toMatchObject({ statusCode: 404 });
    expect(invoke).not.toHaveBeenCalled();
  });

  it('una miniatura anunciada y repetida como variante conserva su lease', async () => {
    const { store, bytes } = await fixture();
    const miniatura = media(10);
    store.rememberTree({ media: { ...media(20), thumbnail: miniatura, variants: [{ id: 10, width: 90, height: 60, size: 8 }] } });
    expect(store.advertiseReadyIds(store.readyIds())).toEqual(expect.arrayContaining([10, 20]));
    llena(store, 1000);
    expect(internals(store).allowed.has(10)).toBe(false);
    expect(store.readyIds()).toContain(10);
    expect(await store.read(10)).toEqual({ bytes, mime: 'image/jpeg' });
  });

  it('un estado que desborda conserva la marca de ready antes del desalojo', async () => {
    const { store, bytes } = await fixture();
    store.beginStatePublication();
    store.rememberTree({ lote: [...Array.from({ length: 4000 }, (_, index) => ({ media: media(1000 + index) })), { media: media(10) }] });
    expect(internals(store).allowed.has(10)).toBe(false);
    expect(store.readyIds()).toContain(10);
    expect(await store.read(10)).toEqual({ bytes, mime: 'image/jpeg' });
  });

  it('una variante o miniatura no lista anunciada en el estado sobrevive al corte de 4.000', async () => {
    const { store, bytes } = await fixture();
    const miniatura = { ...media(10), ready: false };
    store.beginStatePublication();
    store.rememberTree({ media: { ...media(20), ready: false, thumbnail: miniatura, variants: [{ id: 10, width: 90, height: 60, size: 8 }] } });
    llena(store, 1000);
    expect(internals(store).allowed.has(10)).toBe(false);
    expect(store.readyIds()).not.toContain(10);
    expect(await store.read(10)).toEqual({ bytes, mime: 'image/jpeg' });
    expect(await store.read(20)).toEqual({ bytes, mime: 'image/jpeg' });
    await expect(store.read(999)).rejects.toMatchObject({ statusCode: 404 });
  });

  it('un estado nuevo caduca la miniatura no lista que ya no publica', async () => {
    const { store, bytes } = await fixture();
    vi.useFakeTimers();
    try {
      vi.setSystemTime(0);
      store.beginStatePublication();
      store.rememberTree({ media: { ...media(20), ready: false, thumbnail: { ...media(10), ready: false } } });
      llena(store, 1000);
      expect(await store.read(10)).toEqual({ bytes, mime: 'image/jpeg' });
      store.beginStatePublication();
      store.rememberTree({});
      await vi.advanceTimersByTimeAsync(5 * 60_000 + 1);
      await expect(store.read(10)).rejects.toMatchObject({ statusCode: 404 });
    } finally { vi.useRealTimers(); }
  });

  it('current no caduca y sigue autorizando aunque deje de estar en allowed', async () => {
    const { store, bytes } = await fixture();
    store.remember(media(20));
    store.advertiseReadyIds(store.readyIds());
    llena(store, 1000);
    vi.useFakeTimers();
    try {
      vi.setSystemTime(Date.now() + 60 * 60_000);
      expect(await store.read(20)).toEqual({ bytes, mime: 'image/jpeg' });
    } finally { vi.useRealTimers(); }
  });

  it('grace se refresca al leer y caduca cinco minutos después del último acceso', async () => {
    const { store, bytes } = await fixture();
    vi.useFakeTimers();
    try {
      vi.setSystemTime(0);
      store.remember(media(20));
      store.advertiseReadyIds(store.readyIds());
      store.beginStatePublication();
      llena(store, 1000);
      store.advertiseReadyIds(store.readyIds());
      expect(store.readyIds()).toContain(20);
      await vi.advanceTimersByTimeAsync(4 * 60_000);
      expect(await store.read(20)).toEqual({ bytes, mime: 'image/jpeg' });
      await vi.advanceTimersByTimeAsync(2 * 60_000);
      expect(await store.read(20)).toEqual({ bytes, mime: 'image/jpeg' });
      await vi.advanceTimersByTimeAsync(5 * 60_000 + 1);
      expect(store.readyIds()).not.toContain(20);
      await expect(store.read(20)).rejects.toMatchObject({ statusCode: 404 });
    } finally { vi.useRealTimers(); }
  });

  it('el cupo de 8.000 conserva current y descarta antes la grace más antigua', async () => {
    const { store } = await fixture();
    for (const desde of [1, 4001, 8001]) {
      store.beginStatePublication();
      llena(store, desde);
      store.advertiseReadyIds(store.readyIds());
    }
    const leases = internals(store).publishedReady;
    expect(leases.size).toBe(8000);
    expect(leases.has(1)).toBe(false);
    expect(leases.get(4001)?.expiresAt).not.toBe(Infinity);
    expect(leases.get(8001)?.expiresAt).toBe(Infinity);
    expect(leases.get(12000)?.expiresAt).toBe(Infinity);
  });

  it('dispose retira las leases y un id expulsado vuelve a ser 404', async () => {
    const { store } = await fixture();
    store.remember(media(20));
    store.advertiseReadyIds(store.readyIds());
    llena(store, 1000);
    store.dispose();
    await expect(store.read(20)).rejects.toMatchObject({ statusCode: 404 });
  });
});
