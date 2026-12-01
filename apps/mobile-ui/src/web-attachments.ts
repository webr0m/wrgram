/**
 * Adjuntos de la web. El navegador elige el archivo, lo mide y lo sube; lo que se guarda del resultado es
 * un vale opaco. Ni el nombre ni la ruta del visitante llegan a TDLib: la ruta la escribe el servidor.
 */

import { TELEGRAM_PREMIUM_UPLOAD_LIMIT } from '../../../packages/telegram/src/file-limits';
import { uploadInParts } from './web-upload-client';
const UPLOAD_URL = '/api/v1/telegram/upload';
/** Small-file transport threshold; larger files use bounded chunks. */
export const WEB_UPLOAD_LIMIT = 64 * 1024 * 1024;
const ALBUM_MAX = 10;
const UPLOAD_TIMEOUT_MS = 600_000;

export interface WebAttachment {
  token: string;
  name: string;
  size: number;
  mime: string;
  kind: string;
  thumbnail?: string;
  duration?: number;
  length?: number;
}

export interface Measure { width: number; height: number; duration: number; exact?: number; thumbnail?: string }

const objectUrls = new Map<string, string>();

const acceptFor = (kind: unknown): string => kind === 'photo' ? 'image/*'
  : kind === 'gif' ? 'image/gif'
  : kind === 'video' ? 'video/*'
  : kind === 'audio' ? 'audio/*'
  : '';

const tooBig = () => new Error('Telegram admite archivos de hasta 4 GB; las cuentas normales pueden subir hasta 2 GB.');

/**
 * `cancel` lo soportan los navegadores actuales y es lo que distingue «cerré el selector» de «todavía
 * estoy eligiendo». Sin él, la promesa quedaría abierta hasta el plazo del puente y el panel bloqueado.
 */
export function choose(multiple: boolean, kind: unknown, capture: boolean): Promise<File[]> {
  return new Promise((resolve, reject) => {
    if (typeof document === 'undefined' || !document.body) { reject(new Error('Este navegador no puede abrir un selector de archivos.')); return; }
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = multiple;
    input.accept = acceptFor(kind);
    if (capture) input.capture = 'environment';
    input.setAttribute('aria-hidden', 'true');
    input.style.display = 'none';
    const finish = (files: File[]) => { input.remove(); resolve(files); };
    input.addEventListener('change', () => finish(Array.from(input.files ?? [])));
    input.addEventListener('cancel', () => finish([]));
    document.body.append(input);
    input.click();
  });
}

/** Tamaño de una imagen sin decodificarla entera: `createImageBitmap` deja de leer en cuanto tiene cabecera. */
async function imageSize(file: File): Promise<Measure> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file).catch(() => null);
    if (bitmap) {
      const size = { width: bitmap.width, height: bitmap.height, duration: 0 };
      bitmap.close?.();
      return size;
    }
  }
  return await new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { resolve({ width: img.naturalWidth, height: img.naturalHeight, duration: 0 }); URL.revokeObjectURL(url); };
    img.onerror = () => { reject(new Error('El navegador no leyó la imagen.')); URL.revokeObjectURL(url); };
    img.src = url;
  });
}

function waitEvent(target: EventTarget, event: string, error: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const onDone = () => { cleanup(); resolve(); };
    const onFail = () => { cleanup(); reject(new Error(error)); };
    const cleanup = () => {
      target.removeEventListener(event, onDone);
      target.removeEventListener('error', onFail);
    };
    target.addEventListener(event, onDone, { once: true });
    target.addEventListener('error', onFail, { once: true });
  });
}

/**
 * Fotograma para la pantalla de confirmación. Un códec que el navegador no trae deja la búsqueda sin
 * resolver: la miniatura es un adorno y su ausencia no puede frustrar la subida.
 */
async function frame(video: HTMLVideoElement, width: number, height: number): Promise<string | undefined> {
  try {
    video.currentTime = Math.min(0.1, (video.duration || 1) / 2);
    await waitEvent(video, 'seeked', 'El navegador no pudo leer un fotograma del vídeo.');
    const canvas = document.createElement('canvas');
    canvas.width = Math.min(320, width);
    canvas.height = Math.max(1, Math.round(canvas.width * height / width));
    canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL('image/jpeg', 0.62);
    return data.length > 220_000 ? undefined : data;
  } catch {
    return undefined;
  }
}

/**
 * Metadatos del vídeo y, si se puede, un fotograma para la confirmación. Un códec que el navegador no
 * trae (HEVC en Chrome) deja medidas a cero y Telegram las saca del archivo al subirlo.
 */
export async function videoSize(file: File): Promise<Measure> {
  const url = URL.createObjectURL(file);
  try {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    video.src = url;
    await waitEvent(video, 'loadedmetadata', 'El navegador no leyó el vídeo.');
    const size: Measure = { width: video.videoWidth, height: video.videoHeight, duration: Math.round(Number(video.duration) || 0), exact: Number(video.duration) || 0 }; // `duration` es la medida que se anuncia al gateway; `exact` guarda el realce sin redondear para quien tenga que comparar (la historia de vídeo corta en 60 s como `VideoStoryProcessor.java:62`).
    if (size.width && size.height) size.thumbnail = await frame(video, size.width, size.height);
    return size;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function audioSize(file: File): Promise<Measure> {
  const url = URL.createObjectURL(file);
  try {
    const audio = document.createElement('audio');
    audio.preload = 'metadata';
    audio.src = url;
    await waitEvent(audio, 'loadedmetadata', 'El navegador no leyó el audio.');
    return { width: 0, height: 0, duration: Math.round(audio.duration || 0) };
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function measure(file: File): Promise<Measure> {
  const empty = { width: 0, height: 0, duration: 0 };
  try {
    if (file.type.startsWith('image/')) return await imageSize(file);
    if (file.type.startsWith('video/')) return await videoSize(file);
    if (file.type.startsWith('audio/')) return await audioSize(file);
  } catch { /* Sin medidas el archivo se envía igual: Telegram las calcula. */ }
  return empty;
}

export async function upload(file: File, note: boolean): Promise<WebAttachment> {
  if (!file.size) throw new Error('El archivo está vacío.');
  if (file.size > TELEGRAM_PREMIUM_UPLOAD_LIMIT) throw tooBig();
  const originalImage = file.type.startsWith('image/') && file.size > 10 * 1024 * 1024;
  const data = originalImage ? { width: 0, height: 0, duration: 0 } : await measure(file);
  // TDLib rechaza el videomensaje de más de 60 s y el error de Telegram llega en inglés: se corta antes.
  if (note && data.duration > 60) throw new Error('Un videomensaje de Telegram dura como máximo 60 segundos. Recorta el vídeo y vuelve a elegirlo.');
  const headers: Record<string, string> = {
    'content-type': 'application/octet-stream',
    'x-wrgram-client': 'web',
    'x-wrgram-name': encodeURIComponent(file.name).slice(0, 400),
    'x-wrgram-mime': file.type.slice(0, 120),
  };
  if (data.width) headers['x-wrgram-width'] = String(data.width);
  if (data.height) headers['x-wrgram-height'] = String(data.height);
  if (data.duration) headers['x-wrgram-duration'] = String(data.duration);
  if (note) headers['x-wrgram-note'] = '1';
  let answer: { token?: string; name?: string; size?: number; mime?: string; kind?: string; message?: string } | null;
  if (file.size > WEB_UPLOAD_LIMIT || originalImage) {
    answer = await uploadInParts(file, { name: file.name, mime: file.type, width: String(data.width), height: String(data.height), duration: String(data.duration), note, document: originalImage });
  } else {
  const response = await fetch(UPLOAD_URL, {
    method: 'POST', credentials: 'same-origin', headers, body: file, signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
  });
  answer = await response.json().catch(() => null);
  if (!response.ok || typeof answer?.token !== 'string') {
    throw new Error(answer?.message ?? 'No se pudo subir el archivo. Comprueba tu conexión.');
  }
  }
  if (typeof answer?.token !== 'string') throw new Error('El servidor no confirmó el archivo completo.');
  if (data.thumbnail) objectUrls.set(answer.token, data.thumbnail);
  const length = Math.min(data.width, data.height);
  return {
    token: answer.token, name: answer.name ?? file.name, size: answer.size ?? file.size,
    mime: answer.mime ?? file.type, kind: answer.kind ?? 'document',
    ...(data.thumbnail ? { thumbnail: data.thumbnail } : {}),
    ...(data.duration ? { duration: data.duration } : {}),
    ...(note && length ? { length } : {}),
  };
}

/** El vale se descarta en el servidor por rpc; aquí sólo se suelta el fotograma que quedó en memoria. */
export function releaseAttachment(token: unknown): void {
  if (typeof token !== 'string') return;
  objectUrls.delete(token);
}

export async function attachmentOperation(method: string, params: Record<string, unknown>): Promise<unknown> {
  if (method === 'attachment.pick' || method === 'attachment.camera') {
    const files = await choose(false, params.kind, method === 'attachment.camera');
    if (!files.length) return null;
    return await upload(files[0], false);
  }
  if (method === 'attachment.videoNote') {
    const files = await choose(false, 'video', false);
    if (!files.length) return null;
    return await upload(files[0], true);
  }
  if (method === 'attachment.album') {
    const files = await choose(true, 'photo', false);
    if (!files.length) return null;
    if (files.length > ALBUM_MAX) throw new Error(`Un álbum admite hasta ${ALBUM_MAX} fotos. Has elegido ${files.length}.`);
    const picked: WebAttachment[] = [];
    try {
      for (const file of files) picked.push(await upload(file, false));
    } catch (error) {
      picked.forEach(item => releaseAttachment(item.token));
      throw error;
    }
    return picked;
  }
  // La web no tiene galería del dispositivo: se devuelve null y el panel ofrece el selector del sistema,
  // que es lo que hace Android cuando el permiso de fotos está denegado.
  if (method === 'attachment.recents' || method === 'attachment.photos.permission') return null;
  if (method === 'attachment.recents.close') return true;
  if (method === 'attachment.photo') throw new Error('El navegador no tiene acceso a la galería del teléfono. Elige la foto con el selector del sistema.');
  if (method === 'attachment.videoNote.record') throw new Error('Grabar un videomensaje con la cámara no está disponible en la web. Elige un vídeo desde archivo.');
  throw new Error('Adjunto no disponible en la web.');
}
