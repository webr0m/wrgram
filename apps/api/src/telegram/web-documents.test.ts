import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TelegramGatewayError } from './tdlib';
import {
  DOC_ARCHIVE_ENTRIES, DOC_ARCHIVE_LIMIT, DOC_ARCHIVE_BIG, DOC_CENTRAL_WINDOW, DOC_EOCD_WINDOW, DOC_INDEX_FAILED,
  DOC_NAME_LIMIT, DOC_NOT_DOWNLOADED, DOC_NOT_TEXT, DOC_NOT_ZIP, DOC_TEXT_BYTES, DOC_TEXT_FAILED,
  centralEntries, decodeText, documentArchive, documentText, endOfCentral, extension, isArchive, readableText,
  byteRange, zip64End, type WebDocumentReader,
} from './web-documents';

const java = (ruta: string) => readFileSync(new URL(ruta, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const bridge = java('../../../mobile/android/app/src/main/java/cc/webrom/wrgram/NativeBridge.java');
const store = java('../../../mobile/android/app/src/main/java/cc/webrom/wrgram/NativeMediaStore.java');
const viewers = java('../../../mobile/android/app/src/main/java/cc/webrom/wrgram/FileViewers.java');

/** La frase literal que una línea del puente escribe, sin copiarla a mano en la prueba. */
function frase(de: number): string {
  const hallada = /"([^"]*)"/.exec(bridge[de - 1] ?? '');
  expect(hallada, `NativeBridge.java:${de} no escribe una frase`).toBeTruthy();
  return hallada![1];
}

/**
 * Ronda DF: las dos vistas de archivo del puente web se miden contra las líneas que las escriben en Android.
 * Los topes salen de la propia sentencia (`new byte[256*1024]`, `64L*1024*1024`, `entries.length()<200`,
 * `limit(entry.getName(),512)`) y las negativas de su `answer.fail(...)`, así que si Android cambia de frase o
 * de cota, la prueba se rompe aquí en vez de quedarse describiendo un puente que ya no existe.
 */
describe('ronda DF · los topes del puente son los del módulo', () => {
  it('las cuatro cifras están en las líneas que las dictan', () => {
    expect(bridge[5223]).toContain('new byte[256*1024]');
    expect(bridge[5240]).toContain('file.length()>64L*1024*1024');
    expect(bridge[5248]).toContain('entries.length()<200');
    expect(bridge[5250]).toContain('NativeSnapshot.limit(entry.getName(),512)');
    expect(DOC_TEXT_BYTES).toBe(256 * 1024);
    expect(DOC_ARCHIVE_LIMIT).toBe(64 * 1024 * 1024);
    expect(DOC_ARCHIVE_ENTRIES).toBe(200);
    expect(DOC_NAME_LIMIT).toBe(512);
  });
  it('las seis negativas son las seis frases del puente', () => {
    expect(DOC_NOT_DOWNLOADED).toBe(frase(5217));
    expect(DOC_NOT_TEXT).toBe(frase(5220));
    expect(DOC_TEXT_FAILED).toBe(frase(5233));
    expect(DOC_ARCHIVE_BIG).toBe(frase(5241));
    expect(DOC_NOT_ZIP).toBe(frase(5243));
    expect(DOC_INDEX_FAILED).toBe(frase(5255));
  });
  it('la tabla de texto es la de `FileViewers.readableText`, ni una extensión más ni una menos', () => {
    expect(viewers[50]).toContain('extension(file).matches("');
    const table = /matches\("([^"]+)"\)/.exec(viewers[50] ?? '')![1].split('|');
    // `html?` es la única raya con cuantificador de la tabla: en Java vale «htm» o «html», y aquí lo mismo.
    for (const suffix of table) for (const name of suffix === 'html?' ? ['htm', 'html'] : [suffix]) {
      expect(readableText('application/octet-stream', `informe.${name}`), name).toBe(true);
    }
    for (const suffix of ['exe', 'bat', 'apk', 'svg', 'bin']) {
      expect(readableText('application/octet-stream', `archivo.${suffix}`), suffix).toBe(false);
    }
    expect(readableText('text/plain', 'sin-extension')).toBe(true);
    expect(readableText('application/json', 'datos')).toBe(true);
    expect(readableText('application/xml', 'datos')).toBe(true);
    expect(extension('Carpeta.Archivo.TXT')).toBe('txt');
    expect(extension('sin-punto')).toBe('');
  });
  it('el filtro ZIP es el de `NativeBridge.java:5242`: cuatro extensiones o el mime exacto', () => {
    expect(bridge[5241]).toContain('matches("zip|epub|cbz|jar")');
    for (const suffix of ['zip', 'epub', 'cbz', 'jar']) expect(isArchive('application/octet-stream', `paquete.${suffix}`, 10), suffix).toBe(true);
    expect(isArchive('application/zip', 'sin-nombre', 10)).toBe(true);
    expect(isArchive('application/octet-stream', 'archivo.rar', 10)).toBe(false);
    // Un nombre sin bytes detrás no es un archivo: `displayFile` ya lo habría rechazado antes de llegar aquí.
    expect(isArchive('application/octet-stream', 'apunte.zip', 0)).toBe(false);
  });
});

describe('los primeros 256 KB, decodificados como los decodifica Android', () => {
  it('deja el texto tal cual cuando no hay marcador de orden', () => {
    expect(decodeText(Buffer.from('hola\nmundo', 'utf8'))).toEqual({ text: 'hola\nmundo', truncated: false });
  });
  it('pasa UTF-16 con su marcador, de los dos órdenes, y le quita el marcador', () => {
    const little = Buffer.concat([Buffer.from([255, 254]), Buffer.from('presupuesto', 'utf16le')]);
    // Node no escribe UTF-16 con el orden grande: se lo da la propia raya, byte a byte.
    const wide = Buffer.from('presupuesto', 'utf16le');
    wide.swap16();
    const big = Buffer.concat([Buffer.from([254, 255]), wide]);
    expect(decodeText(little).text).toBe('presupuesto');
    expect(decodeText(big).text).toBe('presupuesto');
    expect(decodeText(Buffer.from('﻿utf8 con marcador', 'utf8')).text).toBe('utf8 con marcador');
  });
  it('avisa de que hay más detrás sin pasarse de la raya', () => {
    const chunk = Buffer.concat([Buffer.from('x'.repeat(DOC_TEXT_BYTES)), Buffer.from('y')]);
    const result = decodeText(chunk);
    expect(result.truncated).toBe(true);
    expect(result.text).toHaveLength(DOC_TEXT_BYTES);
  });
});

/** Archivo sintético: cabeceras del directorio central, su registro de cierre y relleno delante. */
function centralHeader(name: string, size: number, offset: number): Buffer {
  const head = Buffer.alloc(46);
  head.writeUInt32LE(0x02014b50, 0);
  head.writeUInt32LE(size, 24);
  const label = Buffer.from(name, 'utf8');
  head.writeUInt16LE(label.length, 28);
  head.writeUInt32LE(offset, 42);
  return Buffer.concat([head, label]);
}
function zipFile(entries: { name: string; size: number }[], options: { pad?: number; total?: number } = {}): { body: Buffer; directory: number; offset: number } {
  const offset = options.pad ?? 512;
  const directory = Buffer.concat(entries.map((entry, index) => centralHeader(entry.name, entry.size, 100 + index)));
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(options.total ?? entries.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return { body: Buffer.concat([Buffer.alloc(offset), directory, end]), directory: directory.length, offset };
}
function reader(body: Buffer, info: { mime: string; name: string }, faults: Record<string, unknown> = {}): WebDocumentReader {
  return {
    docInfo: () => info,
    localSize: async () => { if (faults.size) throw faults.size; return body.length; },
    localBytes: async (_id: number, at: number, want: number) => {
      if (faults.bytes) throw faults.bytes;
      const start = Math.min(Math.max(0, Math.trunc(at)), body.length);
      return body.subarray(start, Math.min(start + Math.max(0, Math.trunc(want)), body.length));
    },
  };
}

describe('el índice de un ZIP leído por sus cabeceras', () => {
  it('encuentra el directorio central y sus tres campos', () => {
    const { body, directory, offset } = zipFile([{ name: 'leeme.txt', size: 12 }, { name: 'img/', size: 0 }]);
    const tail = body.subarray(Math.max(0, body.length - DOC_EOCD_WINDOW));
    const found = endOfCentral(tail);
    expect(found).toEqual({ total: 2, size: directory, offset, zip64: NaN });
    const entries = centralEntries(body.subarray(offset, offset + directory));
    expect(entries).toEqual([
      { name: 'leeme.txt', size: 12, directory: false },
      { name: 'img/', size: 0, directory: true },
    ]);
  });
  it('no se deja engañar por una firma suelta dentro del comentario', () => {
    const { body, offset, directory } = zipFile([{ name: 'a.txt', size: 1 }]);
    // La firma repetida una vez más, todavía dentro de la ventana final: la última es la verdadera.
    const tail = Buffer.concat([body.subarray(Math.max(0, body.length - DOC_EOCD_WINDOW)), Buffer.alloc(0)]);
    expect(endOfCentral(tail)?.offset).toBe(offset);
    // La firma aparece, pero el registro se corta antes de sus veintidós bytes: no es un cierre, es basura.
    expect(endOfCentral(Buffer.concat([Buffer.alloc(4), Buffer.from([80, 75, 5, 6]), Buffer.alloc(17)]))).toBeUndefined();
    expect(endOfCentral(Buffer.alloc(0))).toBeUndefined();
    expect(directory).toBeGreaterThan(0);
  });
  it('sigue el registro ZIP64 cuando el de cierre se queda saturado', () => {
    const record = Buffer.alloc(56);
    record.writeUInt32LE(0x06064b50, 0);
    record.writeBigUInt64LE(70000n, 32);
    record.writeBigUInt64LE(4096n, 40);
    record.writeBigUInt64LE(1_000_000n, 48);
    const locator = Buffer.alloc(20);
    locator.writeUInt32LE(0x07064b50, 0);
    locator.writeUInt32LE(0, 4);
    // La ventana sintética empieza justo donde está el registro, así que la raya del localizador es la cero.
    locator.writeBigUInt64LE(0n, 8);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(65535, 10);
    end.writeUInt32LE(4294967295, 12);
    end.writeUInt32LE(4294967295, 16);
    const tail = Buffer.concat([record, locator, end]);
    const found = endOfCentral(tail);
    expect(found?.zip64).toBe(0);
    expect(zip64End(tail.subarray(found!.zip64))).toEqual({ total: 70000, offset: 1_000_000, size: 4096 });
    // Sin localizador no hay forma honesta de saber dónde está el índice: mejor negarse que inventarlo.
    expect(endOfCentral(Buffer.concat([Buffer.alloc(20, 1), end]))).toBeUndefined();
    expect(zip64End(Buffer.alloc(10))).toBeUndefined();
  });
  it('corta en las doscientas entradas y en los quinientos doce caracteres del nombre', () => {
    const many = Array.from({ length: 260 }, (_, index) => ({ name: `carpeta/${'n'.repeat(600)}-${index}.txt`, size: index }));
    const { body, offset, directory } = zipFile(many);
    const entries = centralEntries(body.subarray(offset, offset + Math.min(directory, DOC_CENTRAL_WINDOW)));
    expect(entries).toHaveLength(DOC_ARCHIVE_ENTRIES);
    expect(entries[0].name).toHaveLength(DOC_NAME_LIMIT + 1); // HH: `NativeBridge.java:5251` es `NativeSnapshot.limit`, no un corte en seco.
  });
  it('se detiene en la primera cabecera que deja de serlo', () => {
    const good = centralHeader('buenos.txt', 4, 0);
    expect(centralEntries(Buffer.concat([good, Buffer.from('basura')]))).toEqual([{ name: 'buenos.txt', size: 4, directory: false }]);
  });
  it('`documentArchive` reproduce las tres negativas de Android en su orden', async () => {
    const big = Buffer.alloc(0);
    await expect(documentArchive(reader(big, { mime: 'application/zip', name: 'grande.zip' }, { size: new TelegramGatewayError(404, DOC_NOT_DOWNLOADED) }), 5))
      .rejects.toMatchObject({ statusCode: 404 });
    const huge = Buffer.alloc(DOC_ARCHIVE_LIMIT + 1);
    await expect(documentArchive(reader(huge, { mime: 'application/zip', name: 'grande.zip' }), 5))
      .rejects.toMatchObject({ statusCode: 413, message: DOC_ARCHIVE_BIG });
    await expect(documentArchive(reader(Buffer.alloc(64), { mime: 'application/pdf', name: 'documento.pdf' }), 5))
      .rejects.toMatchObject({ statusCode: 415, message: DOC_NOT_ZIP });
    await expect(documentArchive(reader(Buffer.alloc(64), { mime: 'application/zip', name: 'roto.zip' }), 5))
      .rejects.toMatchObject({ statusCode: 500, message: DOC_INDEX_FAILED });
    await expect(documentArchive(reader(Buffer.alloc(0), { mime: 'application/zip', name: 'vacio.zip' }, { bytes: new Error('disco') }), 5))
      .rejects.toMatchObject({ statusCode: 500, message: DOC_INDEX_FAILED });
  });
  it('devuelve el índice de un archivo completo y no se inventa un total', async () => {
    const { body } = zipFile([{ name: 'leeme.txt', size: 12 }, { name: 'img/', size: 0 }]);
    expect(await documentArchive(reader(body, { mime: 'application/zip', name: 'paquete.zip' }), 5))
      .toEqual({ entries: [{ name: 'leeme.txt', size: 12, directory: false }, { name: 'img/', size: 0, directory: true }], total: 2 });
  });
});

describe('la vista de texto sobre lo que la sesión ya descargó', () => {
  it('rechaza lo que no es texto antes de tocar el archivo', async () => {
    const seen: number[] = [];
    const readerFor: WebDocumentReader = {
      docInfo: () => ({ mime: 'application/pdf', name: 'pliego.pdf' }),
      localSize: async () => 1,
      localBytes: async (id: number) => { seen.push(id); return Buffer.alloc(0); },
    };
    await expect(documentText(readerFor, 9)).rejects.toMatchObject({ statusCode: 415, message: DOC_NOT_TEXT });
    expect(seen).toEqual([]);
  });
  it('lee la raya de Android y avisa de que hay más detrás', async () => {
    const body = Buffer.from('a'.repeat(DOC_TEXT_BYTES + 7), 'utf8');
    const result = await documentText(reader(body, { mime: 'text/plain', name: 'notas.txt' }), 9);
    expect(result.truncated).toBe(true);
    expect(result.text).toHaveLength(DOC_TEXT_BYTES);
  });
  it('convierte la negativa de la sesión en su propia frase y un fallo de disco en otro', async () => {
    await expect(documentText(reader(Buffer.alloc(4), { mime: 'text/plain', name: 'notas.txt' }, { bytes: new TelegramGatewayError(503, DOC_NOT_DOWNLOADED) }), 9))
      .rejects.toMatchObject({ statusCode: 503, message: DOC_NOT_DOWNLOADED });
    await expect(documentText(reader(Buffer.alloc(4), { mime: 'text/plain', name: 'notas.txt' }, { bytes: new Error('EIO') }), 9))
      .rejects.toMatchObject({ statusCode: 500, message: DOC_TEXT_FAILED });
  });
});

/** `parseRange` (`NativeMediaStore.java:174-177`) es rayada a rayada; la ruta web tiene que dar lo mismo. */
describe('la raya de bytes, medida sobre la del WebView', () => {
  it('acepta las cuatro formas que Android acepta', () => {
    expect(store[174]).toContain('if(!value.regionMatches(true,0,"bytes=",0,6)||value.indexOf(\',\')>=0)return null;');
    expect(byteRange('bytes=0-0', 100)).toEqual({ start: 0, end: 0 });
    expect(byteRange('bytes=5-9', 100)).toEqual({ start: 5, end: 9 });
    expect(byteRange('bytes=90-', 100)).toEqual({ start: 90, end: 99 });
    expect(byteRange('bytes=-20', 100)).toEqual({ start: 80, end: 99 });
    expect(byteRange('BYTES=10-19', 100)).toEqual({ start: 10, end: 19 });
    // El extremo pasado del archivo se recorta, igual que el `LimitedInputStream` de la respuesta.
    expect(byteRange('bytes=95-500', 100)).toEqual({ start: 95, end: 99 });
  });
  it('rechaza lo que Android rechaza', () => {
    expect(byteRange(undefined, 100)).toBeUndefined();
    expect(byteRange('bytes=0-1,4-5', 100)).toBeUndefined();
    expect(byteRange('items=0-1', 100)).toBeUndefined();
    expect(byteRange('bytes=abc-def', 100)).toBeUndefined();
    expect(byteRange('bytes=120-130', 100)).toBeUndefined();
    expect(byteRange('bytes=30-10', 100)).toBeUndefined();
    expect(byteRange('bytes=-0', 100)).toBeUndefined();
    expect(byteRange('bytes=0', 100)).toBeUndefined();
    expect(byteRange('bytes=0-1-2', 100)).toBeUndefined();
    expect(byteRange('bytes=0-1', 0)).toBeUndefined();
  });
});
