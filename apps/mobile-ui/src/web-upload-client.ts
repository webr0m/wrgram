import { TELEGRAM_PREMIUM_UPLOAD_LIMIT, WEB_UPLOAD_CHUNK_SIZE } from '../../../packages/telegram/src/file-limits';
import type { WebAttachment } from './web-attachments';

export interface UploadProgress { name: string; loaded: number; total: number; phase: 'uploading' | 'finished' | 'cancelled'; cancel(): void }
let queue: Promise<unknown> = Promise.resolve();
const ROOT = '/api/v1/telegram/upload';
const headers = { 'content-type': 'application/json', 'x-wrgram-client': 'web' };
const progress = (detail: UploadProgress) => {
  if (typeof window !== 'undefined' && typeof CustomEvent === 'function') window.dispatchEvent(new CustomEvent('wrgram:upload-progress', { detail }));
};
function pause(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) { reject(new Error('Subida cancelada.')); return; }
    const stop = () => { clearTimeout(timer); reject(new Error('Subida cancelada.')); };
    const timer = setTimeout(() => { signal.removeEventListener('abort', stop); resolve(); }, ms);
    signal.addEventListener('abort', stop, { once: true });
  });
}
async function json(url: string, init: RequestInit, signal: AbortSignal): Promise<Record<string, unknown>> {
  const response = await fetch(url, { ...init, credentials: 'same-origin', signal: AbortSignal.any([signal, AbortSignal.timeout(600_000)]) });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body || typeof body !== 'object') throw Object.assign(new Error(typeof body?.message === 'string' ? body.message : 'No se pudo recibir el archivo. Comprueba tu conexión.'), { status: response.status });
  return body;
}

/** One file and one bounded Blob in flight per tab. Bytes stay in the browser's file-backed Blob. */
export function uploadInParts(file: File, metadata: Record<string, unknown>): Promise<WebAttachment> {
  const result = queue.catch(() => undefined).then(() => send(file, metadata));
  queue = result.catch(() => undefined); return result;
}
async function send(file: File, metadata: Record<string, unknown>): Promise<WebAttachment> {
  if (file.size > TELEGRAM_PREMIUM_UPLOAD_LIMIT) throw new Error('Telegram admite archivos de hasta 4 GB.');
  const abort = new AbortController(), cancel = () => abort.abort();
  let token = '', loaded = 0;
  const report = (phase: UploadProgress['phase']) => progress({ name: file.name, loaded, total: file.size, phase, cancel });
  report('uploading');
  try {
    const start = await json(`${ROOT}/start`, { method: 'POST', headers, body: JSON.stringify({ ...metadata, size: file.size }) }, abort.signal);
    if (typeof start.token !== 'string' || !/^[A-Za-z0-9_-]{24}$/.test(start.token)) throw new Error('El servidor no confirmó la subida.');
    token = start.token;
    const advertised = Number(start.chunkSize);
    const chunkSize = Number.isSafeInteger(advertised) && advertised > 0 ? Math.min(advertised, WEB_UPLOAD_CHUNK_SIZE) : WEB_UPLOAD_CHUNK_SIZE;
    while (loaded < file.size) {
      const offset = loaded, end = Math.min(file.size, offset + chunkSize);
      // slice does not read the whole file or allocate a multi-gigabyte ArrayBuffer.
      const block = file.slice(offset, end);
      let acknowledged = false;
      for (let attempt = 0; attempt < 4 && !acknowledged; attempt++) {
        try {
          const answer = await json(`${ROOT}/${token}/chunk?offset=${offset}`, { method: 'POST', headers: { 'content-type': 'application/octet-stream', 'x-wrgram-client': 'web' }, body: block }, abort.signal);
          if (answer.received !== end) throw Object.assign(new Error('El servidor no confirmó el bloque completo.'), { status: 400 });
          acknowledged = true;
        } catch (error) {
          const status = (error as { status?: number })?.status;
          if (abort.signal.aborted) throw new Error('Subida cancelada.');
          if (status && status < 500 && status !== 409 && status !== 429) throw error;
          if (attempt === 3) throw error;
          await pause(500 * 2 ** attempt, abort.signal);
          // Only an ambiguous/error response causes a status request. Normal transfers never poll.
          const actual = await json(`${ROOT}/${token}/status`, { method: 'GET' }, abort.signal);
          if (actual.received === end) acknowledged = true;
          else if (actual.received !== offset) throw new Error('La posición de la subida cambió. Vuelve a elegir el archivo.');
        }
      }
      loaded = end; report('uploading');
    }
    let result: Record<string, unknown> | undefined;
    for (let attempt = 0; attempt < 3; attempt++) {
      try { result = await json(`${ROOT}/${token}/finish`, { method: 'POST', headers, body: '{}' }, abort.signal); break; }
      catch (error) { if (abort.signal.aborted || attempt === 2 || ((error as { status?: number }).status ?? 500) < 500) throw error; await pause(500 * 2 ** attempt, abort.signal); }
    }
    if (typeof result?.token !== 'string' || result.size !== file.size) throw new Error('El servidor no confirmó el archivo completo.');
    report('finished');
    return result as unknown as WebAttachment;
  } catch (error) {
    report('cancelled');
    if (token) await fetch(`${ROOT}/${token}/cancel`, { method: 'POST', headers, credentials: 'same-origin', body: '{}', signal: AbortSignal.timeout(10_000) }).catch(() => undefined);
    throw error;
  }
}
