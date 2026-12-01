import { afterEach, describe, expect, it, vi } from 'vitest';
import { browserOperation } from './web-browser';
import { createHttpPort } from './httpPort';
import { releaseAttachment } from './web-attachments';

type Fake = { listeners: Record<string, ((...args: unknown[]) => void)[]>; files: unknown[]; addEventListener(name: string, fn: (...args: unknown[]) => void): void; click(): void; remove(): void; setAttribute(): void; style: Record<string, string>; accept: string; multiple: boolean; capture: string; type: string };

/** `click()` es lo que abre el selector real: aquí dispara el plan elegido (archivo, cancelación, lote). */
function stubDom(plan: (input: Fake) => void) {
  const created: Fake[] = [];
  const doc = {
    createElement: () => {
      const input: Fake = {
        type: '', accept: '', multiple: false, capture: '', style: {}, files: [], listeners: {},
        addEventListener(name, fn) { (input.listeners[name] ??= []).push(fn); },
        click() { plan(input); },
        remove() { /* el alta del input no le sirve a nadie: sólo importa que se llame */ },
        setAttribute() { /* el aria-hidden no se comprueba aquí */ },
      } as Fake & { removed?: boolean };
      created.push(input);
      return input;
    },
    body: { append: vi.fn() },
  };
  vi.stubGlobal('document', doc);
  vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 1600, height: 900, close: vi.fn() })));
  return created;
}
const dispatch = (input: Fake, event: string) => { input.listeners[event]?.forEach(fn => fn()); };
function photo(name = 'playa.jpg', size = 20_000) {
  const type = name.endsWith('.gif') ? 'image/gif' : name.endsWith('.mp4') ? 'video/mp4' : 'image/jpeg';
  return new File([new Uint8Array(size)], name, { type });
}

function stubUpload(answer: Record<string, unknown> = { token: 'archivosecreto1', name: 'playa.jpg', mime: 'image/jpeg', size: 20_000, kind: 'photo' }, status = 200) {
  const fetch = vi.fn(async (_url: string, _init: Record<string, any>) => new Response(JSON.stringify(answer), { status, headers: { 'content-type': 'application/json' } }));
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('adjuntos elegidos en el navegador', () => {
  it('sube el archivo elegido y devuelve el vale, no una ruta', async () => {
    const inputs = stubDom(input => { input.files = [photo()]; dispatch(input, 'change'); });
    const fetch = stubUpload();
    const item = await browserOperation('attachment.pick', {}) as Record<string, unknown>;
    expect(item).toMatchObject({ token: 'archivosecreto1', name: 'playa.jpg', size: 20_000, mime: 'image/jpeg', kind: 'photo' });
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0] as [string, Record<string, any>];
    expect(url).toBe('/api/v1/telegram/upload');
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('same-origin');
    expect(init.headers['x-wrgram-client']).toBe('web');
    expect(init.headers['content-type']).toBe('application/octet-stream');
    expect(init.headers['x-wrgram-name']).toBe(encodeURIComponent('playa.jpg'));
    // El navegador mide la imagen y el servidor anota las dimensiones para la burbuja.
    expect(init.headers['x-wrgram-width']).toBe('1600');
    expect(init.headers['x-wrgram-height']).toBe('900');
    expect(init.body).toBeInstanceOf(Blob);
    expect(inputs[0]!.accept).toBe('');
  });
  it('el filtro del selector sigue a lo que la pantalla pidió', async () => {
    const inputs = stubDom(input => { input.files = [photo('gato.gif', 4000)]; dispatch(input, 'change'); });
    stubUpload({ token: 'archivogif00001', name: 'gato.gif', mime: 'image/gif', size: 4000, kind: 'animation' });
    await browserOperation('attachment.pick', { kind: 'gif' });
    expect(inputs[0]!.accept).toBe('image/gif');
    const camara = stubDom(input => { input.files = [photo('cámara.jpg')]; dispatch(input, 'change'); });
    await browserOperation('attachment.camera', {});
    expect(camara[0]!.capture).toBe('environment');
  });
  it('cerrar el selector es null, no un envío inventado', async () => {
    stubDom(input => dispatch(input, 'cancel'));
    const fetch = stubUpload();
    expect(await browserOperation('attachment.pick', {})).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
  it('no sube lo que pasa del tope web', async () => {
    const huge = photo('pelicula.mp4', 1); Object.defineProperty(huge, 'size', { value: 4 * 1024 ** 3 + 1 });
    stubDom(input => { input.files = [huge]; dispatch(input, 'change'); });
    const fetch = stubUpload();
    await expect(browserOperation('attachment.pick', {})).rejects.toThrow(/4 GB/);
    expect(fetch).not.toHaveBeenCalled();
  });
  it('el error del servidor llega con su texto', async () => {
    stubDom(input => { input.files = [photo()]; dispatch(input, 'change'); });
    const fetch = vi.fn(async () => new Response(JSON.stringify({ message: 'La sesión caducó.' }), { status: 401, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetch);
    await expect(browserOperation('attachment.pick', {})).rejects.toThrow('La sesión caducó.');
  });
  it('el álbum sube uno por uno y corta el lote de once', async () => {
    stubDom(input => { input.files = [photo('a.jpg'), photo('b.jpg'), photo('c.jpg')]; dispatch(input, 'change'); });
    const fetch = stubUpload();
    const items = await browserOperation('attachment.album', {}) as Record<string, unknown>[];
    expect(items).toHaveLength(3);
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(items[2]).toMatchObject({ token: 'archivosecreto1' });
    stubDom(input => { input.files = Array.from({ length: 11 }, (_x, index) => photo(`${index}.jpg`)); dispatch(input, 'change'); });
    await expect(browserOperation('attachment.album', {})).rejects.toThrow(/hasta 10 fotos/);
  });
  it('un videomensaje de más de un minuto se corta antes de subirlo', async () => {
    stubDom(input => { input.files = [photo('nota.mp4')]; dispatch(input, 'change'); });
    const fetch = stubUpload();
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 480, height: 480, close: vi.fn() })));
    // `measure` manda un mp4 por la vía del vídeo: se simula el metadato con un elemento de vídeo falso.
    const doc = (globalThis as any).document;
    const realCreate = doc.createElement;
    doc.createElement = (tag: string) => {
      if (tag !== 'video') return realCreate(tag);
      const video: Record<string, any> = { listeners: {}, preload: '', muted: false, playsInline: false, videoWidth: 480, videoHeight: 480, duration: 95 };
      video.addEventListener = (name: string, fn: () => void) => { (video.listeners[name] ??= []).push(fn); };
      video.removeEventListener = () => undefined;
      // El navegador nunca dispara el metadato en el mismo tick en que se le asigna el `src`.
      Object.defineProperty(video, 'src', { set: () => queueMicrotask(() => video.listeners.loadedmetadata?.forEach((fn: () => void) => fn())) });
      Object.defineProperty(video, 'currentTime', { set: () => queueMicrotask(() => video.listeners.seeked?.forEach((fn: () => void) => fn())) });
      return video;
    };
    await expect(browserOperation('attachment.videoNote', {})).rejects.toThrow(/60 segundos/);
    expect(fetch).not.toHaveBeenCalled();
  });
  it('la galería del teléfono no existe en la web y se dice', async () => {
    stubDom(input => dispatch(input, 'cancel'));
    expect(await browserOperation('attachment.recents', { scope: 'x' })).toBeNull();
    expect(await browserOperation('attachment.photos.permission', {})).toBeNull();
    expect(await browserOperation('attachment.recents.close', { scope: 'x' })).toBe(true);
    await expect(browserOperation('attachment.photo', { scope: 'x', batch: 'b', id: '1' })).rejects.toThrow(/selector del sistema/);
    await expect(browserOperation('attachment.videoNote.record', {})).rejects.toThrow(/no está disponible en la web/);
  });
  it('soltar el fotograma no interrumpe el descarte del servidor', async () => {
    releaseAttachment('archivosecreto1');
    releaseAttachment(undefined);
    const fetchImpl = vi.fn(async () => ({ json: async () => ({ id: '3', result: true }) }));
    const port = createHttpPort({ fetchImpl });
    const heard: string[] = [];
    port.onmessage = event => heard.push(event.data);
    await port.postMessage(JSON.stringify({ id: '3', method: 'attachment.discard', params: { token: 'archivosecreto1' } }));
    expect(fetchImpl).toHaveBeenCalledWith('/api/v1/telegram/rpc', expect.objectContaining({ method: 'POST' }));
    expect(JSON.parse(heard[0])).toEqual({ id: '3', result: true });
  });
  it('el puerto resuelve el selector sin pasar por el rpc', async () => {
    stubDom(input => dispatch(input, 'cancel'));
    const rpc = vi.fn();
    const port = createHttpPort({ fetchImpl: rpc });
    const heard: string[] = [];
    port.onmessage = event => heard.push(event.data);
    await port.postMessage(JSON.stringify({ id: '4', method: 'attachment.pick', params: {} }));
    expect(rpc).not.toHaveBeenCalled();
    expect(JSON.parse(heard[0])).toEqual({ id: '4', result: null });
  });
});
