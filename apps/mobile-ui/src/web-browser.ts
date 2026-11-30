import { APPEARANCE_METHODS, appearanceOperation } from './web-appearance';
import { ASSISTANT_METHODS, assistantOperation } from './web-assistant'; import { PLUGIN_METHODS, pluginOperation } from './web-plugins'; import { SECURITY_METHODS, securityOperation } from './web-security'; import { mediaHrefWithTag } from './web-build';

/** Funciones del navegador: no se envían al miniPC ni se confunden con métodos TDLib. */
export const BROWSER_METHODS = new Set([
  'link.open', 'clipboard.copy', 'media.export', 'media.open',
  // `NativeBridge.java:525` oculta la app con `moveTaskToBack`; la pestaña no puede minimizarse a sí misma, así
  // que la web hace lo único que la persona pidió al pulsar «Salir» (`AgeGate.tsx:37`): irse de la app.
  'app.background',
  // Elegir y medir el archivo es del navegador; lo que se envía después es un vale que resuelve el api.
  'attachment.pick', 'attachment.camera', 'attachment.album', 'attachment.videoNote', 'attachment.videoNote.record',
  'attachment.recents', 'attachment.recents.close', 'attachment.photos.permission', 'attachment.photo',
  // Grabar es del navegador: el micrófono, la forma de la onda y el archivo antes de subirlo (`NativeBridge.java:4924-4954`).
  'voice.start', 'voice.finish', 'voice.cancel',
  // El aspecto se guarda en el propio aparato (`NativeBridge.java:3137`) y la paleta del sistema solo la conoce
  // el navegador: ninguna de las dos tiene nada que hacer en el miniPC (`web-appearance.ts`).
  'appearance', 'appearance.systemPalette',
  // WR IA habla con su servicio propio desde la `BASE` de `AssistantController.java:19`: dos viajes HTTPS que no
  // llevan la sesión de Telegram, así que no pasan por el rpc del miniPC. El dictado duplex tampoco: la pantalla lo llama.
  'assistant.status', 'assistant.consent', 'assistant.send', 'plugin.permission', 'security.lock', 'security.timeout', 'security.lockNow',
]);

/** La grabadora va en su propio trozo: quien no grabe voz no paga el `AudioContext`. */
async function voice(method: string, notify?: (state: Record<string, unknown>) => void): Promise<unknown> {
  const { voiceOperation } = await import('./web-voice');
  return await voiceOperation(method, notify);
}

/** Adjuntos: el selector, las medidas y la subida viven en `web-attachments`, no en este archivo. */
async function attachment(method: string, params: Record<string, unknown>): Promise<unknown> {
  const { attachmentOperation } = await import('./web-attachments');
  return await attachmentOperation(method, params);
}

export async function browserOperation(method: string, params: Record<string, unknown>, notify?: (state: Record<string, unknown>) => void): Promise<unknown> {
  if (method.startsWith('attachment.')) return await attachment(method, params);
  if (method.startsWith('voice.')) return await voice(method, notify);
  if (APPEARANCE_METHODS.has(method)) return await appearanceOperation(method, params, notify);
  if (ASSISTANT_METHODS.has(method)) return await assistantOperation(method, params, notify); if (PLUGIN_METHODS.has(method)) return await pluginOperation(method, params, notify); if (SECURITY_METHODS.has(method)) return await securityOperation(method, params, notify);
  if (method === 'link.open') {
    if (typeof params.url !== 'string' || params.url.length > 2048) throw new Error('Enlace web no válido.');
    let url: URL;
    try { url = new URL(params.url); } catch { throw new Error('Enlace web no válido.'); }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error('Solo se pueden abrir enlaces web http o https sin credenciales.');
    // La interfaz muestra un enlace explícito: no fingir que window.open funcionó tras un fetch.
    return { action: 'link', url: url.href };
  }
  if (method === 'app.background') {
    // El teléfono tiene una ventana que mandar a segundo plano (`NativeBridge.java:525`); la pestaña no puede
    // minimizarse a sí misma ni cerrarse por su cuenta —`window.close` solo funciona en las que abrió el script—.
    // Lo que sí puede es salir de la app: hacia atrás si la persona llegó desde otra página, y al sitio público
    // si `/app` fue lo primero que cargó. Los dos caminos mueven algo de verdad; ninguno finge el segundo plano.
    if (history.length > 1) history.back(); else location.assign('/');
    return true;
  }
  if (method === 'clipboard.copy') {
    if (typeof params.text !== 'string' || params.text.length > 100000) throw new Error('Texto no válido para copiar.');
    if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) throw new Error('Este navegador no permite copiar al portapapeles.');
    try { await navigator.clipboard.writeText(params.text); } catch { throw new Error('No se pudo copiar. Permite el acceso al portapapeles y vuelve a intentarlo.'); }
    return true;
  }
  if (method === 'media.export') {
    const url = mediaHref(params.id);
    // `bytes=0-0` es una sonda: el gateway comprueba que el archivo es de esta sesión y solo contesta 206 cuando lo
    // tiene en disco. Sin comprobarlo antes, el `<a download>` se guardaría como «informe.pdf» el JSON de un 413.
    const response = await fetch(url, { credentials: 'same-origin', signal: AbortSignal.timeout(45000), headers: { Range: 'bytes=0-0' } });
    if (!response.ok) throw new Error('No se pudo descargar el archivo de esta sesión.');
    const type = response.headers.get('content-type')?.split(';')[0] ?? '';
    const announced = (typeof params.title === 'string' ? params.title : '').replace(/[<>:"/\\|?*\u0000-\u001F]/g, '_').slice(0, 120);
    const total = servedTotal(response);
    // Un documento no pasa por la memoria de la pestaña: la misma URL autenticada se le entrega al navegador para
    // que baje él lo que la sonda ya confirmó. Android hace lo propio con `exportFile.getName()` (`NativeBridge.java:847`).
    if (response.status === 206 && total !== undefined && !Object.hasOwn(IMAGE_EXT, type)) {
      await response.body?.cancel();
      if (!announced) throw new Error('Telegram no anunció el nombre del archivo.');
      saveTo(announced, url);
      return true;
    }
    if (!Object.hasOwn(IMAGE_EXT, type)) throw new Error('No se pudo descargar una imagen compatible de esta sesión.');
    const reader = response.body?.getReader();
    if (!reader) throw new Error('No llegó el archivo de imagen.');
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 8 * 1024 * 1024) { await reader.cancel(); throw new Error('La imagen supera el límite web de 8 MB.'); }
      chunks.push(new Uint8Array(value));
    }
    saveTo(`${announced || 'imagen'}.${IMAGE_EXT[type]}`, URL.createObjectURL(new Blob(chunks, { type })), true);
    return true;
  }
  if (method === 'media.open') {
    const url = mediaHref(params.id);
    // Android resuelve `media.open` (`NativeBridge.java:842`) con `openDownloadedMedia:5203-5212`: mira que el
    // archivo esté en disco, rechaza el APK y lanza un `Intent` para que el sistema elija la app. Un navegador no
    // puede lanzar apps del sistema; lo que sí puede es llevar la misma URL autenticada a una pestaña, donde el
    // visor que la persona tenga puesto lee el archivo. La pestaña se abre ANTES de la sonda: después de un `fetch`
    // el navegador ya no la considera nacida de un gesto y la bloquea, y un `window.open` que devuelve `null` es la
    // única forma de enterarse del bloqueo para decirlo en vez de fingir que se abrió.
    const tab = typeof window === 'undefined' ? null : window.open('about:blank', '_blank');
    if (!tab) throw new Error('El navegador bloqueó la pestaña nueva. Permítela para abrir el archivo.');
    try {
      const response = await fetch(url, { credentials: 'same-origin', signal: AbortSignal.timeout(45000), headers: { Range: 'bytes=0-0' } });
      const type = response.headers.get('content-type')?.split(';')[0] ?? '';
      // La negativa del gateway ya está escrita en español y es de este origen: `/media/:id` dice «Descarga primero
      // el archivo.» cuando el documento sigue sin bytes (`web-images.ts:251`), igual que `NativeBridge.java:5207`.
      if (!response.ok) throw new Error(await refused(response));
      await response.body?.cancel();
      if (type === 'application/vnd.android.package-archive') throw new Error('Puedes guardar este APK desde el menú del archivo.');
      tab.location.href = url;
      tab.opener = null;
    } catch (error) { tab.close(); throw error; }
    return true;
  }
  throw new Error('Función del navegador no disponible.');
}
/** El asa del archivo dentro de esta sesión: la ruta autenticada, nunca una dirección que escriba el visitante. */
function mediaHref(raw: unknown): string {
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw <= 0 || raw > 2147483647) throw new Error('Archivo no válido.');
  return mediaHrefWithTag('/api/v1/telegram', raw);
}
/** Lo que el gateway respondió en el cuerpo, cortado a lo que cabe en una línea de la tarjeta. */
async function refused(response: Response): Promise<string> {
  const body = await response.json().catch(() => undefined) as { message?: unknown } | undefined;
  const message = typeof body?.message === 'string' ? body.message.slice(0, 200) : '';
  return message || 'No se pudo abrir el archivo de esta sesión.';
}
const IMAGE_EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };
/** Cuánto pesa lo que la ruta está sirviendo: el total del rango o, si no hubo rango, la longitud anunciada. */
function servedTotal(response: Response): number | undefined {
  const range = /\/(\d+)$/.exec(response.headers.get('content-range') ?? '');
  const value = Number(range?.[1] ?? response.headers.get('content-length') ?? '');
  return Number.isSafeInteger(value) && value > 0 ? value : undefined;
}
/** El gesto de guardar es del navegador: un enlace oculto con `download`, nunca una ruta del miniPC. */
function saveTo(name: string, href: string, revoke = false): void {
  const anchor = document.createElement('a');
  anchor.download = name;
  anchor.href = href;
  try { document.body.append(anchor); anchor.click(); } finally { anchor.remove(); if (revoke) setTimeout(() => URL.revokeObjectURL(href), 30000); }
}
