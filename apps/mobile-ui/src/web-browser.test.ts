import { afterEach, describe, expect, it, vi } from 'vitest';
import { browserOperation } from './web-browser';
import { createHttpPort } from './httpPort'; import { buildTag } from './web-build';
// La marca se pide aquí, a nivel de módulo y antes de cualquier `vi.stubGlobal('document', …)`: `buildTag`
// recuerda su primer valor, así que las URLs de estas pruebas llevan la misma marca que leerá el `mediaHref`
// del producto. Llamándola por primera vez dentro de una prueba con el documento falseado se caería.
const MARCA = buildTag();

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers(); });
describe('integraciones propias del navegador', () => {
  it('guarda un documento con MIME de imagen y tamaño de varios GB por flujo, sin crear un Blob completo', async () => {
    const createObjectURL = vi.spyOn(URL, 'createObjectURL');
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 206, headers: { 'content-type': 'image/jpeg', 'content-range': `bytes 0-0/${3 * 1024 ** 3}` } })));
    const anchor = { click: vi.fn(), remove: vi.fn(), href: '', download: '' };
    vi.stubGlobal('document', { createElement: () => anchor, body: { append: vi.fn() } });
    await browserOperation('media.export', { id: 41, title: 'original.jpg' });
    expect(anchor.href).toBe(`/api/v1/telegram/media/41?b=${MARCA}`); expect(anchor.download).toBe('original.jpg');
    expect(createObjectURL).not.toHaveBeenCalled();
  });
  it('prepara un enlace explícito, sin abrir ventanas a escondidas', async () => {
    expect(await browserOperation('link.open', { url: 'https://example.com/foto' })).toEqual({ action: 'link', url: 'https://example.com/foto' });
  });
  it.each(['javascript:alert(1)', 'data:text/html,a', 'file:///C:/secret', 'https://user:password@example.com'])('no abre un enlace peligroso: %s', async url => {
    await expect(browserOperation('link.open', { url })).rejects.toThrow();
  });
  it('copia solo cuando el navegador confirma el acceso al portapapeles', async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    expect(await browserOperation('clipboard.copy', { text: 'Copiar' })).toBe(true);
    expect(writeText).toHaveBeenCalledWith('Copiar');
  });
  it('una denegación del portapapeles es un error, no éxito ficticio', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn(async () => { throw new Error('denegado'); }) } });
    await expect(browserOperation('clipboard.copy', { text: 'Copiar' })).rejects.toThrow('No se pudo copiar');
  });
  it('el puerto resuelve estas operaciones sin llamar a la API de Telegram', async () => {
    const fetchImpl = vi.fn();
    const port = createHttpPort({ fetchImpl });
    const heard: string[] = [];
    port.onmessage = event => heard.push(event.data);
    await port.postMessage(JSON.stringify({ id: '9', method: 'link.open', params: { url: 'https://example.com/' } }));
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(JSON.parse(heard[0])).toEqual({ id: '9', result: { action: 'link', url: 'https://example.com/' } });
  });
  it('Guardar descarga la imagen autenticada, no una URL del miniPC', async () => {
    vi.useFakeTimers();
    const fetch = vi.fn(async () => new Response(new Uint8Array([255, 216, 255]), { headers: { 'content-type': 'image/jpeg' } }));
    vi.stubGlobal('fetch', fetch);
    const anchor = { click: vi.fn(), remove: vi.fn(), href: '', download: '' };
    vi.stubGlobal('document', { createElement: vi.fn(() => anchor), body: { append: vi.fn() } });
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:fixture-imagen');
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    expect(await browserOperation('media.export', { id: 20, title: '../imagen' })).toBe(true);
    expect(fetch).toHaveBeenCalledWith(`/api/v1/telegram/media/20?b=${MARCA}`, expect.objectContaining({ credentials: 'same-origin' }));
    expect(anchor.click).toHaveBeenCalledOnce();
    expect(anchor.download).toBe('.._imagen.jpg');
    expect(anchor.href).toBe('blob:fixture-imagen');
    expect(revoke).not.toHaveBeenCalled();
    vi.advanceTimersByTime(30000);
    expect(revoke).toHaveBeenCalledWith('blob:fixture-imagen');
  });
  it('no exporta HTML recibido en vez de la imagen', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>', { headers: { 'content-type': 'text/html' } })));
    await expect(browserOperation('media.export', { id: 20 })).rejects.toThrow('No se pudo descargar');
  });
  it('un documento se guarda por su URL autenticada, sin pasar por la memoria de la pestaña', async () => {
    const createObjectURL = vi.spyOn(URL, 'createObjectURL');
    const fetch = vi.fn(async (_url: string, init: Record<string, any>) => {
      expect(init.headers.Range).toBe('bytes=0-0');
      return new Response('', { status: 206, headers: { 'content-type': 'application/pdf', 'content-range': 'bytes 0-0/123456' } });
    });
    vi.stubGlobal('fetch', fetch);
    const anchor = { click: vi.fn(), remove: vi.fn(), href: '', download: '' };
    vi.stubGlobal('document', { createElement: vi.fn(() => anchor), body: { append: vi.fn() } });
    expect(await browserOperation('media.export', { id: 41, title: 'informe.pdf' })).toBe(true);
    expect(anchor.download).toBe('informe.pdf');
    expect(anchor.href).toBe(`/api/v1/telegram/media/41?b=${MARCA}`);
    expect(createObjectURL).not.toHaveBeenCalled();
  });
  it('la sonda que rebate el gateway no se guarda como archivo', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"message":"Descarga primero el archivo."}', {
      status: 503, headers: { 'content-type': 'application/json' },
    })));
    const anchor = { click: vi.fn(), remove: vi.fn(), href: '', download: '' };
    vi.stubGlobal('document', { createElement: vi.fn(() => anchor), body: { append: vi.fn() } });
    await expect(browserOperation('media.export', { id: 41, title: 'informe.pdf' })).rejects.toThrow('No se pudo descargar el archivo de esta sesión.');
    expect(anchor.click).not.toHaveBeenCalled();
  });
  it('un ZIP sin nombre anunciado no se guarda con un nombre inventado', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 206, headers: { 'content-type': 'application/zip', 'content-range': 'bytes 0-0/900' } })));
    const anchor = { click: vi.fn(), remove: vi.fn(), href: '', download: '' };
    vi.stubGlobal('document', { createElement: vi.fn(() => anchor), body: { append: vi.fn() } });
    await expect(browserOperation('media.export', { id: 44 })).rejects.toThrow('Telegram no anunció el nombre del archivo.');
    expect(anchor.click).not.toHaveBeenCalled();
  });
  it('abre el archivo en una pestaña por la URL autenticada de la sesión', async () => {
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: Record<string, any>) => {
      expect(init.headers.Range).toBe('bytes=0-0');
      return new Response('', { status: 206, headers: { 'content-type': 'application/pdf', 'content-range': 'bytes 0-0/123456' } });
    }));
    const tab = { location: { href: '' }, close: vi.fn(), opener: {} };
    const open = vi.fn(() => tab);
    vi.stubGlobal('window', { open });
    expect(await browserOperation('media.open', { id: 41, title: 'informe.pdf' })).toBe(true);
    expect(open).toHaveBeenCalledWith('about:blank', '_blank');
    expect(tab.location.href).toBe(`/api/v1/telegram/media/41?b=${MARCA}`);
    expect(tab.opener).toBeNull();
    expect(tab.close).not.toHaveBeenCalled();
  });
  it('la negativa del gateway llega a la tarjeta y la pestaña se cierra', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"message":"Descarga primero el archivo."}', {
      status: 503, headers: { 'content-type': 'application/json' },
    })));
    const tab = { location: { href: '' }, close: vi.fn(), opener: {} };
    vi.stubGlobal('window', { open: vi.fn(() => tab) });
    await expect(browserOperation('media.open', { id: 41 })).rejects.toThrow('Descarga primero el archivo.');
    expect(tab.location.href).toBe('');
    expect(tab.close).toHaveBeenCalledOnce();
  });
  it('un APK no se abre en la pestaña: se guarda desde el menú', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 206, headers: { 'content-type': 'application/vnd.android.package-archive', 'content-range': 'bytes 0-0/900' } })));
    const tab = { location: { href: '' }, close: vi.fn(), opener: {} };
    vi.stubGlobal('window', { open: vi.fn(() => tab) });
    await expect(browserOperation('media.open', { id: 43 })).rejects.toThrow('Puedes guardar este APK desde el menú del archivo.');
    expect(tab.location.href).toBe('');
  });
  it('si el navegador bloquea la pestaña se dice, no se finge que se abrió', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    vi.stubGlobal('window', { open: vi.fn(() => null) });
    await expect(browserOperation('media.open', { id: 41 })).rejects.toThrow('El navegador bloqueó la pestaña nueva.');
    expect(fetch).not.toHaveBeenCalled();
  });
  it('ningún id que no sea de la sesión abre una pestaña', async () => {
    const open = vi.fn();
    vi.stubGlobal('window', { open });
    for (const id of ['../../etc/passwd', 0, -7, 1.5, 2147483648, undefined]) {
      await expect(browserOperation('media.open', { id })).rejects.toThrow('Archivo no válido.');
    }
    expect(open).not.toHaveBeenCalled();
  });
  it('copiar un mensaje pide el texto autorizado al servidor y después usa el portapapeles local', async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const fetchImpl = vi.fn(async () => ({ json: async () => ({ id: '1', result: { copyText: 'Mensaje autorizado' } }) }));
    const port = createHttpPort({ fetchImpl });
    const heard: string[] = [];
    port.onmessage = event => heard.push(event.data);
    await port.postMessage(JSON.stringify({ id: '1', method: 'message.copy', params: { id: '7' } }));
    expect(writeText).toHaveBeenCalledWith('Mensaje autorizado');
    expect(JSON.parse(heard[0])).toEqual({ id: '1', result: true });
  });
});
