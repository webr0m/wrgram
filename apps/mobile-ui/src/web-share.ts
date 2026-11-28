import { releaseAttachment, upload } from './web-attachments'; import { pushScope } from './web-push';

/**
 * La bandeja del compartir, hecha con las dos APIs del navegador que corresponden a las dos mitades de Android.
 *
 * En Android el sistema entrega el `ACTION_SEND` a `ShellActivity.java:204-219`, que copia lo compartido a
 * `ShellActivity.java:226-249` y lo deja pendiente hasta que la interfaz está lista (`ShellActivity.java:260-264`);
 * el panel elige conversación y `shareImport` (`NativeBridge.java:4774`, brazo declarado en `NativeBridge.java:887`)
 * mueve la copia al outbox del chat. En la web el equivalente exacto es el `share_target` de la manifest
 * (`public/manifest.webmanifest`) entregado por `public/sw.js` a una bandeja IndexedDB, y el equivalente de
 * `share-inbox` es el caché de subidas del gateway (`web-uploads.ts`), que tampoco escribe el visitante.
 *
 * Aquí se cosen las dos mitades: `watchShareInbox()` recibe la campana del servicio y convierte la bandeja en el
 * mismo evento de ventana que Android dispara (`wrgram:share-in`, `ShellActivity.java:263`), y `shareParams()` es el
 * paso intermedio que el puente necesita: los archivos del navegador se suben al gateway y el asa local se cambia por
 * el vale con el que habla `share.import`.
 */

/** `ShareInbox.java:16` y `:17`: diez piezas y 4096 de texto, ni una más. */
export const SHARE_MAX_ITEMS = 10;
export const SHARE_MAX_TEXT = 4096;
/** `ShellActivity.java:229-231`: la bandeja caduca a la hora; el asa local muere con ella. */
export const SHARE_TTL_MS = 3600000;
/** El asa que `public/sw.js` escribe (`bandeja/<id>/<nombre>`) y que `share.import` convierte en vale del gateway. */
export const SHARE_METHODS = new Set(['share.import']);
export const SHARE_IN_EVENT = 'wrgram:share-in';
const TAKE = 'wrgram:share-take';
const BELL = 'wrgram:share-in';
/** `ShareInbox.java:32-37`, medido en la consola de JavaScript: los mismos caracteres y el mismo recorte. */
export function shareName(raw: unknown): string {
  let name = typeof raw === 'string' && raw ? raw : 'archivo';
  name = name.replace(/[^\p{L}\p{N}._ -]/gu, '_');
  if (name.length > 90) name = name.slice(-90);
  if (!name.trim() || name.startsWith('.')) name = 'archivo';
  return name;
}

/** `ShareInbox.java:21-22`: el texto se recorta al tope del mensaje y el título del intent no se usa. */
export function shareText(value: unknown): string {
  const body = typeof value === 'string' ? value.trim() : '';
  return body.slice(0, SHARE_MAX_TEXT);
}

interface Staged { file: File; at: number }
const bandeja = new Map<string, Staged>();

/** `ShareInbox.java:24`: una bandeja que se llena y no se consume no puede crecer sin techo. */
function podar(): void {
  const now = Date.now();
  for (const [handle, entry] of bandeja) if (now - entry.at > SHARE_TTL_MS) bandeja.delete(handle);
}

export interface ShareItem { token: string; name: string; size: number; mime: string }

/**
 * Lo que se le enseña a la interfaz: las cuatro columnas del `staged` de `ShellActivity.java:249` —nombre, tamaño,
 * mime y el asa—, con las normas del `payload` de `ShareInbox.java:19-31`: huecos fuera, tope de diez y nillo si no
 * queda ni texto ni archivo.
 */
export function sharePayload(raw: { text?: unknown; items?: unknown }): { text: string; items: ShareItem[] } | null {
  podar();
  const text = shareText(raw?.text);
  const items: ShareItem[] = [];
  for (const entry of Array.isArray(raw?.items) ? raw.items : []) {
    if (items.length >= SHARE_MAX_ITEMS) break;
    const item = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
    const file = item.file;
    if (!(file instanceof File) || typeof item.token !== 'string' || !item.token) continue;
    bandeja.set(item.token, { file, at: Date.now() });
    items.push({
      token: item.token, name: shareName(item.name), size: Number(item.size) || 0,
      mime: typeof item.mime === 'string' && item.mime ? item.mime : 'application/octet-stream',
    });
  }
  if (!text && !items.length) return null;
  return { text, items };
}

/**
 * El mismo servicio de la ronda EH y su mismo alcance (`pushScope`): en Android el filtro de intent del `ShellActivity`
 * está compilado y escucha desde que la app existe, y aquí eso es tener el servicio registrado. Registrar es
 * idempotente, así que se pide en cada recogida en vez de guardar la registration.
 */
async function servicio(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !navigator.serviceWorker?.register) return null;
  const { script, scope } = pushScope();
  try { return await navigator.serviceWorker.register(script, { scope }); } catch { return null; }
}

/**
 * `dispatchPendingShare` (`ShellActivity.java:260-264`) en el navegador: la campana del servicio abre el panel y el
 * arranque vacía lo que quedó pendiente mientras la página no estaba. El evento que sale es el mismo que Android
 * inyecta con `evaluateJavascript`, así que `App.tsx:229` no distingue de dónde vino.
 */
export function watchShareInbox(): () => void {
  if (typeof navigator === 'undefined' || !navigator.serviceWorker) return () => {};
  let port: MessagePort | null = null;
  const pedir = () => {
    void servicio().then(() => navigator.serviceWorker.ready).then(registration => {
      const active = registration.active;
      if (!active) return;
      const channel = new MessageChannel();
      port?.close();
      port = channel.port1;
      port.onmessage = event => {
        for (const share of Array.isArray(event.data?.shares) ? event.data.shares : []) {
          const payload = sharePayload(share);
          if (payload) window.dispatchEvent(new CustomEvent(SHARE_IN_EVENT, { detail: payload }));
        }
      };
      active.postMessage({ type: TAKE }, [channel.port2]);
    }).catch(() => undefined);
  };
  const onBell = (event: MessageEvent) => { if (event.data?.type === BELL) pedir(); };
  navigator.serviceWorker.addEventListener('message', onBell);
  pedir();
  return () => {
    navigator.serviceWorker.removeEventListener('message', onBell);
    port?.close();
    port = null;
  };
}

/**
 * El paso que `share.import` necesita antes de hablar con el gateway: las bytes que trajeron el `ACTION_SEND` se suben
 * por la misma ruta que un adjunto del panel (`/api/v1/telegram/upload`) y el asa local se cambia por el vale. Si una
 * pieza no sube se sueltan las ya subidas, que es el retroceso del brazo de `NativeBridge.java:4774` adaptado a que
 * aquí el almacén lo gestiona el servidor.
 */
export async function shareParams(params: Record<string, unknown>, rpc: (method: string, payload: Record<string, unknown>) => Promise<unknown>): Promise<Record<string, unknown>> {
  const values = Array.isArray(params.items) ? params.items : [];
  const chat = typeof params.chat === 'string' ? params.chat : '';
  const staged: { token: string; mime: string }[] = [];
  const subidos: string[] = [];
  try {
    for (const raw of values) {
      const entry = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
      const handle = typeof entry.token === 'string' ? entry.token : '';
      const held = handle ? bandeja.get(handle) : undefined;
      if (!held) throw new Error('El archivo compartido ya no está disponible.');
      const mime = typeof entry.mime === 'string' && entry.mime ? entry.mime : 'application/octet-stream';
      if (mime.length > 100) throw new Error('El tipo del archivo compartido no es válido.');
      const attached = await upload(held.file, false);
      subidos.push(attached.token);
      bandeja.delete(handle);
      staged.push({ token: attached.token, mime: attached.mime });
    }
    return { chat, items: staged };
  } catch (error) {
    for (const token of subidos) {
      releaseAttachment(token);
      try { await rpc('attachment.discard', { token }); } catch { /* El vale huérfano lo borra el almacén al caducar. */ }
    }
    throw error;
  }
}
