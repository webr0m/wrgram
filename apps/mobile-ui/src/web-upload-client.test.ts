import { afterEach, describe, expect, it, vi } from 'vitest';
import { uploadInParts } from './web-upload-client';
import { WEB_UPLOAD_CHUNK_SIZE } from '../../../packages/telegram/src/file-limits';
import { requestTimeoutMs } from './bridge';
import { transferSize } from './transferSize';

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const token = 'a'.repeat(24);
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
describe('subidas grandes administradas por el navegador', () => {
  it('envía Blob.slice de hasta 16 MB, sin leer el archivo entero ni consultar progreso', async () => {
    const file = new File([new Uint8Array(WEB_UPLOAD_CHUNK_SIZE + 3)], 'grande.bin');
    const arrayBuffer = vi.spyOn(file, 'arrayBuffer'), slice = vi.spyOn(file, 'slice');
    let received = 0;
    const fetch = vi.fn(async (url: string, init: RequestInit) => {
      expect(init.credentials).toBe('same-origin');
      if (url.endsWith('/start')) return reply({ token, size: file.size, received: 0, chunkSize: WEB_UPLOAD_CHUNK_SIZE });
      if (url.endsWith('/finish')) return reply({ token, size: file.size, name: file.name, kind: 'document' });
      const offset = Number(new URL(url, 'https://example.test').searchParams.get('offset'));
      expect(offset).toBe(received); expect(init.body).toBeInstanceOf(Blob);
      const block = init.body as Blob; expect(block.size).toBeLessThanOrEqual(WEB_UPLOAD_CHUNK_SIZE);
      received += block.size; return reply({ received });
    });
    vi.stubGlobal('fetch', fetch);
    expect(await uploadInParts(file, { name: file.name, mime: '' })).toMatchObject({ token, size: file.size });
    expect(slice).toHaveBeenCalledTimes(2); expect(arrayBuffer).not.toHaveBeenCalled();
    expect(fetch.mock.calls.some(([url]) => url.endsWith('/status'))).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(4);
  });
  it('recupera una confirmación perdida consultando la posición, sin duplicar el bloque', async () => {
    const file = new File(['bytes'], 'pequeno.bin'); let chunks = 0;
    const fetch = vi.fn(async (url: string) => {
      if (url.endsWith('/start')) return reply({ token, chunkSize: WEB_UPLOAD_CHUNK_SIZE });
      if (url.includes('/chunk')) { chunks++; throw new TypeError('Conexión interrumpida tras recibir el bloque'); }
      if (url.endsWith('/status')) return reply({ received: file.size });
      return reply({ token, size: file.size, name: file.name, kind: 'document' });
    });
    vi.stubGlobal('fetch', fetch);
    await uploadInParts(file, { name: file.name, mime: '' });
    expect(chunks).toBe(1); expect(fetch.mock.calls.filter(([url]) => url.endsWith('/status'))).toHaveLength(1);
  });
  it('una denegación de Premium ocurre antes de enviar bytes y no se reintenta a ciegas', async () => {
    const file = new File(['bytes'], 'grande.bin'); const slice = vi.spyOn(file, 'slice');
    const fetch = vi.fn(async () => reply({ message: 'Tu cuenta admite hasta 2 GB.' }, 413)); vi.stubGlobal('fetch', fetch);
    await expect(uploadInParts(file, { name: file.name, premium: true })).rejects.toThrow('2 GB');
    expect(fetch).toHaveBeenCalledTimes(1); expect(slice).not.toHaveBeenCalled();
  });
  it('cancela y limpia el archivo incompleto si el servidor rechaza un bloque', async () => {
    const fetch = vi.fn(async (url: string) => url.endsWith('/start') ? reply({ token, chunkSize: WEB_UPLOAD_CHUNK_SIZE }) : url.includes('/chunk') ? reply({ message: 'Bloque rechazado' }, 400) : reply({ ok: true }));
    vi.stubGlobal('fetch', fetch);
    await expect(uploadInParts(new File(['bytes'], 'archivo'), {})).rejects.toThrow('Bloque rechazado');
    expect(fetch.mock.calls.some(([url]) => url.endsWith('/cancel'))).toBe(true);
  });
  it('serializa los archivos de una misma pestaña', async () => {
    const events: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
      if (url.endsWith('/start')) { events.push(JSON.parse(String(init.body)).name); return reply({ token, chunkSize: WEB_UPLOAD_CHUNK_SIZE }); }
      if (url.endsWith('/finish')) { events.push('finish'); return reply({ token, size: 1, kind: 'document' }); }
      return reply({ received: 1 });
    }));
    await Promise.all([uploadInParts(new File(['a'], 'uno'), { name: 'uno' }), uploadInParts(new File(['b'], 'dos'), { name: 'dos' })]);
    expect(events).toEqual(['uno', 'finish', 'dos', 'finish']);
  });
  it('no aplica el plazo corto del puente a una subida web grande y conserva los plazos nativos', () => {
    vi.stubGlobal('window', { WRGRAM_MEDIA_BASE: 'https://wrgram.webrom.cc/api/v1/telegram' });
    expect(requestTimeoutMs('attachment.pick')).toBe(24 * 60 * 60_000);
    expect(requestTimeoutMs('send.text')).toBe(35000);
    vi.stubGlobal('window', { WRGRAM_MEDIA_BASE: 'https://appassets.androidplatform.net' });
    expect(requestTimeoutMs('attachment.pick')).toBe(900000);
  });
  it('muestra cifras por encima de 2 GB sin desbordamientos ni miles de MB', () => {
    expect(transferSize(3 * 1024 ** 3)).toBe('3.0 GB'); expect(transferSize(NaN)).toBe('0 B');
  });
});
