import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WebMedia } from '@wrgram/telegram';
import { WebImageStore } from './web-images';
import { accessRejection, clientBuild, mediaRejection, requestBuild, rpcRejection, safeMethod, UNKNOWN_BUILD } from './web-diagnostics';

/**
 * El lote de diagnóstico del 404 de archivos. Nada contra una cuenta real: el almacén se llena con multimedia
 * sintética y el viaje del `getFile` se sustituye por un chivo. Lo que se prueba son las dos cosas nuevas —la
 * marca de compilación que llega del cliente y la pertenencia que el almacén ya sabía pero no contaba—.
 */

const directories: string[] = [];
afterEach(async () => { for (const directory of directories.splice(0)) await rm(directory, { recursive: true, force: true }); });

async function almacén() {
  const dir = await mkdtemp(join(tmpdir(), 'wrgram-diagnostico-'));
  directories.push(dir);
  return new WebImageStore(dir, vi.fn(async () => ({ _: 'file', id: 10 })));
}
const foto = (id: number, ready = false): WebMedia => ({ id, mime: 'image/jpeg', kind: 'image', name: `foto-${id}.jpg`, ready } as WebMedia);
const archivo = (id: number, ready = false): WebMedia => ({ id, mime: 'application/pdf', kind: 'file', name: `informe-${id}.pdf`, ready, downloadLimit: 1024 } as WebMedia);

describe('lote de diagnóstico · la marca del cliente', () => {
  it('acepta el nombre que produce Vite y nada que pueda falsear un renglón del log', () => {
    expect(clientBuild('index-BXX7IZ2i.js')).toBe('index-BXX7IZ2i.js');
    expect(clientBuild('main')).toBe('main');
    expect(clientBuild(undefined)).toBe(UNKNOWN_BUILD);
    expect(clientBuild('')).toBe(UNKNOWN_BUILD);
    expect(clientBuild(['index-A.js', 'index-B.js'])).toBe('index-A.js');
    expect(clientBuild('..\n\retc/pasado'), 'el viaje y los saltos no viajan; la marca queda acotada').toBe('..etcpasado');
    expect(clientBuild('<b>etiqueta</b>'), 'la marca nunca sale del alfabeto de un nombre de archivo').toMatch(/^[A-Za-z0-9._-]+$/);
    expect(clientBuild('x'.repeat(200))).toHaveLength(64);
  });

  it('la cabecera manda sobre el `?b=`, y sin ninguna de las dos la marca es desconocida', () => {
    expect(requestBuild({ headers: { 'x-wrgram-build': 'index-1.js' }, query: { b: 'viejo' } })).toBe('index-1.js');
    expect(requestBuild({ headers: {}, query: { b: 'index-2.js' } }), 'un `<img>` no puede poner cabeceras').toBe('index-2.js');
    expect(requestBuild({ headers: {}, query: {} })).toBe(UNKNOWN_BUILD);
    expect(requestBuild({ headers: { 'x-wrgram-build': '?token=secreto' }, query: {} }), 'lo que no es nombre de archivo se cae').toBe('tokensecreto');
  });

  it('el verbo del rpc entra recortado y sin caracteres sueltos', () => {
    expect(safeMethod('media.load')).toBe('media.load');
    expect(safeMethod('media.load\nGET /admin')).toBe('media.loadGETadmin');
    expect(safeMethod('a'.repeat(80))).toHaveLength(48);
    expect(safeMethod('   ')).toBe(UNKNOWN_BUILD);
  });
});

describe('lote de diagnóstico · las listas del almacén', () => {
  it('un id que nunca se proyectó sale vacío por los seis lados', async () => {
    const store = await almacén();
    expect(store.diagnose(999)).toEqual({ allowed: false, ready: false, lease: 'none', doc: false, failed: false, ordered: false });
    expect(store.diagnose(Number.NaN), 'un id que no es entero no está en ninguna parte').toEqual(store.diagnose(999));
  });

  it('la foto proyectada está autorizada, y el documento lleva además su alta', async () => {
    const store = await almacén();
    store.remember(foto(10, true));
    store.remember(archivo(20, true));
    expect(store.diagnose(10)).toMatchObject({ allowed: true, ready: true, lease: 'none', doc: false });
    expect(store.diagnose(20), 'un `file` se anuncia con mime y nombre').toMatchObject({ allowed: true, ready: true, doc: true });
  });

  it('el anuncio deja la lease infinita y el desalojo del `allowed` se ve separado', async () => {
    const store = await almacén();
    store.remember(foto(10, true));
    expect(store.advertiseReadyIds([10])).toEqual([10]);
    expect(store.diagnose(10)).toMatchObject({ allowed: true, lease: 'infinite', ready: true });
    // La ventana de los 4.000: el id sale de `allowed` y sigue siendo servible por la lease del anuncio.
    store.rememberTree(Array.from({ length: 4_001 }, (_, index) => foto(1_000 + index, true)));
    expect(store.diagnose(10), 'el desalojo no borra la lease').toMatchObject({ allowed: false, lease: 'infinite' });
  });

  it('el arranque de un fotograma completo degrada las leases y el vencido vuelve a la nada', async () => {
    vi.useFakeTimers();
    try {
      const store = await almacén();
      store.remember(foto(10, true));
      store.advertiseReadyIds([10]);
      store.beginStatePublication();
      expect(store.diagnose(10), 'la lease del anuncio pasa a los cinco minutos').toMatchObject({ lease: 'grace' });
      vi.setSystemTime(Date.now() + 6 * 60_000);
      expect(store.diagnose(10), 'vencida la lease, el anuncio ya no autoriza').toMatchObject({ lease: 'none' });
    } finally {
      vi.useRealTimers();
    }
  });

  it('el 404 lleva la pertenencia pegada, y el aviso del borde la escribe', async () => {
    const store = await almacén();
    const error = await store.read(777).then(() => null, (reason: unknown) => reason as { statusCode: number; mediaDiagnosis?: Record<string, unknown> });
    expect(error?.statusCode).toBe(404);
    expect(error?.mediaDiagnosis).toEqual({ allowed: false, ready: false, lease: 'none', doc: false, failed: false, ordered: false });
    expect(mediaRejection('index-BXX7IZ2i.js', 777, error?.mediaDiagnosis as never)).toEqual({
      build: 'index-BXX7IZ2i.js', mediaId: 777, allowed: false, ready: false, lease: 'none', doc: false, failed: false, ordered: false,
    });
    expect(mediaRejection(UNKNOWN_BUILD, 888, undefined), 'un 404 de otra procedencia no inventa pertenencia').toMatchObject({ mediaId: 888, lease: 'none' });
  });

  it('el aviso del rpc y el del muro de edad no arrastran mensajes de Telegram', () => {
    expect(rpcRejection('index-1.js', 'media.load', 404, 'gateway')).toEqual({ build: 'index-1.js', method: 'media.load', status: 404, kind: 'gateway' });
    expect(accessRejection('index-1.js', '/v1/telegram/updates?b=index-1.js', 'edad')).toEqual({
      build: 'index-1.js', path: '/v1/telegram/updates?b=index-1.js', reason: 'edad',
    });
  });
});
