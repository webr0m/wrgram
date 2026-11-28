import { TelegramGatewayError } from './tdlib'; import { recorta } from './web-text';

/**
 * Las dos vistas de archivo del puente web: el principio de un documento de texto (`NativeBridge.java:5214-5235`)
 * y el índice de un ZIP (`:5237-5257`). Todo lo que deciden sale de `FileViewers.java` y del archivo que la sesión
 * ya tiene en su disco; el visitante manda un id y nada más.
 */

/** Los 256 KB que Android lee y la marca de «hay más detrás» (`NativeBridge.java:5224-5227`). */
export const DOC_TEXT_BYTES = 256 * 1024;
/** El techo a partir del cual Android no enseña el índice (`NativeBridge.java:5241`). */
export const DOC_ARCHIVE_LIMIT = 64 * 1024 * 1024;
/** Entradas del índice antes de cortar (`NativeBridge.java:5249`) y caracteres de su nombre (`:5251`). */
export const DOC_ARCHIVE_ENTRIES = 200;
export const DOC_NAME_LIMIT = 512;
/**
 * Ventana final leída para encontrar el registro de cierre: 22 bytes suyos más los 65535 máximos de su
 * comentario. Nadie se baja el archivo entero para saber cuántas entradas tiene.
 */
export const DOC_EOCD_WINDOW = 22 + 65535;
/** Cuánto directorio central se lee de golpe: con 200 entradas sobra, y es lo único que se bufferiza. */
export const DOC_CENTRAL_WINDOW = 2 * 1024 * 1024;

export const DOC_NOT_TEXT = 'Este archivo no es un documento de texto.';
export const DOC_NOT_DOWNLOADED = 'Descarga primero el archivo.';
export const DOC_TEXT_FAILED = 'No se pudo leer el archivo.';
export const DOC_ARCHIVE_BIG = 'El archivo es demasiado grande para mostrar su índice.';
export const DOC_NOT_ZIP = 'Este archivo no usa el formato ZIP.';
export const DOC_INDEX_FAILED = 'No se pudo leer el índice del archivo.';

/** Lo que la sesión publicó del archivo: mime y nombre, ambos escritos por Telegram. */
export interface WebDocumentReader {
  docInfo(id: number): { mime: string; name: string } | undefined;
  localSize(id: number): Promise<number>;
  localBytes(id: number, offset: number, want: number): Promise<Buffer>;
}

/** `FileViewers.extension` (`FileViewers.java:15-19`): lo que hay después del último punto, en minúsculas. */
export function extension(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot < 0 ? '' : name.slice(dot + 1).toLowerCase();
}
const TEXT_SUFFIX = /^(?:txt|log|md|markdown|csv|tsv|json|xml|html?|yaml|yml|ini|conf|toml|sql|srt|vtt|nfo|rst|properties)$/;
/** `FileViewers.readableText` (`FileViewers.java:49-52`), con la misma tabla de extensiones. */
export function readableText(mime: string, name: string): boolean {
  return mime.startsWith('text/') || mime === 'application/json' || mime === 'application/xml' || TEXT_SUFFIX.test(extension(name));
}
/** `FileViewers.extension(file).matches("zip|epub|cbz|jar")` o el mime ZIP de `NativeBridge.java:5242-5243`. */
export function isArchive(mime: string, name: string, size: number): boolean {
  if (mime === 'application/zip') return true;
  const ext = extension(name);
  return size > 0 && (ext === 'zip' || ext === 'epub' || ext === 'cbz' || ext === 'jar');
}

/**
 * Lo que hace `previewDownloadedText` con los bytes (`NativeBridge.java:5227-5231`): UTF-16 si abre con
 * `FF FE` o `FE FF` y UTF-8 en cualquier otro caso, y fuera el marcador de orden que quede delante.
 */
export function decodeText(chunk: Buffer): { text: string; truncated: boolean } {
  const truncated = chunk.length > DOC_TEXT_BYTES;
  const body = truncated ? chunk.subarray(0, DOC_TEXT_BYTES) : chunk;
  const big = body.length >= 2 && body[0] === 0xfe && body[1] === 0xff;
  const little = body.length >= 2 && body[0] === 0xff && body[1] === 0xfe;
  const text = big || little
    ? new TextDecoder(big ? 'utf-16be' : 'utf-16le').decode(body)
    : body.toString('utf8');
  return { text: text.replace(/^﻿/, ''), truncated };
}

const ZIP64_LOCATOR = 0x07064b50;
const ZIP64_EOCD = 0x06064b50;
const CENTRAL = 0x02014b50;

/**
 * Dónde está el directorio central. `tail` es la ventana final del archivo. Un ZIP con más de 65535 entradas,
 * con el directorio pasado de 4 GB o con el principio más allá de esa raya guarda las cifras reales en un
 * registro ZIP64 justo delante del de cierre, y es lo que `ZipFile` de Java lee antes de enumerar nada
 * (`NativeBridge.java:5246`): aquí se sigue el mismo camino en vez de rendirse en el primer campo lleno.
 */
export function endOfCentral(tail: Buffer): { total: number; offset: number; size: number; zip64: number } | undefined {
  const at = indexOf(tail, [0x50, 0x4b, 0x05, 0x06]);
  if (at < 0 || at + 22 > tail.length) return undefined;
  const total = tail.readUInt16LE(at + 10);
  const size = tail.readUInt32LE(at + 12);
  const offset = tail.readUInt32LE(at + 16);
  const saturated = total === 0xffff || size === 0xffffffff || offset === 0xffffffff;
  if (!saturated) return { total, size, offset, zip64: NaN };
  if (at < 20 || tail.readUInt32LE(at - 20) !== ZIP64_LOCATOR) return undefined;
  return { total, size, offset, zip64: Number(tail.readBigUInt64LE(at - 12)) };
}
/** El registro ZIP64 de cierre: 56 bytes con el total, el tamaño y la posición del directorio en 64 bits. */
export function zip64End(record: Buffer): { total: number; offset: number; size: number } | undefined {
  if (record.length < 56 || record.readUInt32LE(0) !== ZIP64_EOCD) return undefined;
  return { total: Number(record.readBigUInt64LE(32)), size: Number(record.readBigUInt64LE(40)), offset: Number(record.readBigUInt64LE(48)) };
}

/**
 * `NativeMediaStore.parseRange` (`NativeMediaStore.java:174-177`), la raya a raya: un solo rango, prefijo
 * `bytes=`, y el extremo que falte es el del archivo. Lo que no encaja se devuelve vacío y la ruta responde 416
 * con el tamaño total, igual que el WebView de Android, porque un visor de PDF que recibe el archivo entero
 * empieza a leer por el principio cuando lo que quería eran los últimos veinte kilobytes.
 */
export function byteRange(header: string | undefined, total: number): { start: number; end: number } | undefined {
  if (total <= 0 || !header) return undefined;
  const value = header.trim();
  if (!/^bytes=/i.test(value) || value.includes(',')) return undefined;
  const spec = value.slice(6).trim();
  const dash = spec.indexOf('-');
  if (dash < 0 || dash !== spec.lastIndexOf('-')) return undefined;
  const left = spec.slice(0, dash).trim(), right = spec.slice(dash + 1).trim();
  const digits = (value: string): number => (/^\d+$/.test(value) ? Number(value) : NaN);
  let start: number, end: number;
  if (!left) {
    const suffix = digits(right);
    if (!Number.isSafeInteger(suffix) || suffix <= 0) return undefined;
    start = Math.max(0, total - suffix); end = total - 1;
  } else {
    start = digits(left);
    end = right ? digits(right) : total - 1;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start >= total || end < start) return undefined;
    end = Math.min(end, total - 1);
  }
  return { start, end };
}
/** Última aparición de la firma dentro de la ventana: el comentario puede llevar bytes sueltos con las mismas cuatro letras. */
function indexOf(buffer: Buffer, signature: number[]): number {
  for (let at = buffer.length - signature.length; at >= 0; at -= 1) {
    if (signature.every((byte, index) => buffer[at + index] === byte)) return at;
  }
  return -1;
}

/**
 * El directorio central entrada a entrada (`NativeBridge.java:5249-5251`): nombre, tamaño sin comprimir nunca
 * negativo y la marca de carpeta, que en ZIP es el nombre terminado en barra. Se corta en 200 como Android y se
 * detiene si una cabecera deja de serlo, porque una ventana leída a medias no es un archivo corrupto.
 */
export function centralEntries(directory: Buffer, cap = DOC_ARCHIVE_ENTRIES): { name: string; size: number; directory: boolean }[] {
  const entries: { name: string; size: number; directory: boolean }[] = [];
  let at = 0;
  while (at + 46 <= directory.length && entries.length < cap) {
    if (directory.readUInt32LE(at) !== CENTRAL) break;
    const named = directory.readUInt16LE(at + 28), extra = directory.readUInt16LE(at + 30), comment = directory.readUInt16LE(at + 32);
    const end = at + 46 + named;
    if (end > directory.length) break;
    const name = directory.subarray(at + 46, end).toString('utf8');
    entries.push({
      name: recorta(name, DOC_NAME_LIMIT), // `NativeBridge.java:5251` recorta el nombre del archivo dentro del zip con punto
      size: Math.max(0, directory.readUInt32LE(at + 24)),
      directory: name.endsWith('/'),
    });
    at = end + extra + comment;
  }
  return entries;
}

/**
 * `previewDownloadedText` (`NativeBridge.java:5214-5235`). El orden de Android es archivo primero y formato
 * después; aquí se comprueba el formato antes de nada por un motivo práctico: exigir la descarga de un archivo
 * que se va a rechazar por no ser texto sería gastar el ancho de banda de la persona para darle la misma
 * negativa dos veces. Para cualquier archivo ya bajado las dos decisiones coinciden.
 */
export async function documentText(reader: WebDocumentReader, id: number): Promise<{ text: string; truncated: boolean }> {
  const info = reader.docInfo(id);
  if (!readableText(info?.mime ?? '', info?.name ?? '')) throw new TelegramGatewayError(415, DOC_NOT_TEXT);
  try {
    const head = await reader.localBytes(id, 0, DOC_TEXT_BYTES + 1);
    return decodeText(head);
  } catch (error) {
    if (error instanceof TelegramGatewayError) throw error;
    throw new TelegramGatewayError(500, DOC_TEXT_FAILED);
  }
}

/** `previewDownloadedArchive` (`NativeBridge.java:5237-5257`), con las tres negativas de Android en su orden. */
export async function documentArchive(reader: WebDocumentReader, id: number): Promise<{ entries: { name: string; size: number; directory: boolean }[]; total: number }> {
  const info = reader.docInfo(id);
  let size = 0;
  try {
    size = await reader.localSize(id);
  } catch (error) {
    if (error instanceof TelegramGatewayError) throw error;
    throw new TelegramGatewayError(500, DOC_INDEX_FAILED);
  }
  if (size > DOC_ARCHIVE_LIMIT) throw new TelegramGatewayError(413, DOC_ARCHIVE_BIG);
  if (!isArchive(info?.mime ?? '', info?.name ?? '', size)) throw new TelegramGatewayError(415, DOC_NOT_ZIP);
  try {
    const from = Math.max(0, size - DOC_EOCD_WINDOW);
    const tail = await reader.localBytes(id, from, size - from);
    const found = endOfCentral(tail);
    if (!found) throw new TelegramGatewayError(500, DOC_INDEX_FAILED);
    let head = found;
    if (Number.isFinite(found.zip64)) {
      const record = await reader.localBytes(id, found.zip64, 56);
      const wide = zip64End(record);
      if (!wide) throw new TelegramGatewayError(500, DOC_INDEX_FAILED);
      head = { ...wide, zip64: NaN };
    }
    const directory = await reader.localBytes(id, head.offset, Math.min(head.size, DOC_CENTRAL_WINDOW));
    return { entries: centralEntries(directory), total: head.total };
  } catch (error) {
    if (error instanceof TelegramGatewayError) throw error;
    throw new TelegramGatewayError(500, DOC_INDEX_FAILED);
  }
}
