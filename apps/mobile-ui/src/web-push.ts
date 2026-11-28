/**
 * Ronda EH, el lado del navegador del push.
 *
 * **Qué es Android aquí.** `PushNotifications.java:22` pregunta al sistema si dejó avisar
 * (`POST_NOTIFICATIONS` desde API 33) y `:24` registra el aparato: si el proveedor no está compilado, si el recibo de
 * edad no pasó o si el permiso falta, la función `return` a secas —no marca nada y no dice nada— y quien cuenta lo que
 * pasó es el retrato de `:23`. El puente, mientras, contesta `a.ok(true)` (`NativeBridge.java:521`) y `:25` desanda el
 * camino con un token vacío por cuenta más un `deleteToken`.
 *
 * **Qué es la web.** El único que sabe si el visitante dio permiso y si su navegador tiene servicio de avisos es el
 * navegador, así que esas dos verdades se leen aquí (`Notification.permission` y la pareja `serviceWorker`/
 * `PushManager`) y se pegan sobre el retrato que devuelve el gateway, que es el dueño de la marca y de las ventanas
 * registradas (`apps/api/src/telegram/web-push.ts`). La clave que se pone en la suscripción es la pública que devuelve
 * ese retrato: en Android la clave del proveedor está compilada en `BuildConfig` y por eso `status` no la traía.
 *
 * **Qué no se finge.** Si el navegador se niega, `notifications.enable` devuelve `true` igualmente, que es lo que
 * devuelve `NativeBridge.java:521` cuando `PushNotifications.enable` (`:24`) no llegó a marcar nada: lo que se muestra
 * es el retrato, y el retrato dice `configured:false` con su frase. Y no hay respuesta desde la notificación: Web
 * Notifications no tiene el `RemoteInput` de `:56`, así que la acción que se ofrece es marcar leído, que sí cabe
 * (`NotificationActions.markReadAllowed`).
 */

/** Los tres nombres que el puerto resuelve en el equipo antes de bajar al gateway. */
export const PUSH_METHODS = new Set(['notifications.status', 'notifications.enable', 'notifications.disable']);
/** `PushNotifications.java:23`: la frase con la que Android describe un aparato que aún no se registró. */
export const PUSH_PENDING = 'Pendiente de registro en el navegador';
/** Las tres verdades que sólo conoce el equipo, en el mismo orden de guardas de `PushNotifications.java:24`. */
export const PUSH_NO_BROWSER = 'Este navegador no tiene servicio de avisos: prueba con Chrome, Edge o Safari.';
export const PUSH_NO_PERMISSION = 'Da permiso de notificaciones en el navegador para poder avisarte.';
export const PUSH_DENIED = 'El navegador negó el permiso de notificaciones; puedes cambiarlo en los ajustes del sitio.';
export const PUSH_NO_SERVER = 'El servidor aún no puede firmar avisos: vuelve a intentarlo dentro de un momento.';
export const PUSH_NOT_SUBSCRIBED = 'El navegador no llegó a dar una suscripción para registrar.';
/** `PushNotifications.java:23`, el proveedor que se nombra en el retrato. */
export const PUSH_PROVIDER = 'Web Push';
/** El `type` que `public/sw.js` pone en el sobre dirigido a la ventana, y el evento que la interfaz ya sabe oír. */
export const PUSH_SW_MESSAGE = 'wrgram:chat';
export const PUSH_OPEN_EVENT = 'wrgram:chat-open';

export interface WindowSubscription { endpoint: string; p256dh: string; auth: string }
export interface PushPortrait {
  configured: boolean; missing: string; enabled: boolean; permission: boolean; provider: string;
  registered: boolean; status: string; publicKey: string;
}
/** Lo que el puerto puede preguntar al gateway: devuelve el sobre entero, con `result` o con `error`. */
export type PushRpc = (method: string, params: Record<string, unknown>) => Promise<Record<string, unknown>>;

/**
 * La superficie del navegador, metida en un argumento para que la criba la pueda fingir: en node no hay
 * `Notification` ni `serviceWorker`, y una prueba que dependa de un servicio de push real no sería una prueba.
 */
export interface PushBrowser {
  /** `default`, `granted`, `denied` o `unsupported`. */
  permission(): string;
  /** Si este navegador puede registrarse en un servicio de avisos. */
  supported(): boolean;
  /** Pide el permiso, que es el gesto de `ShellActivity.java:72` en Android. */
  request(): Promise<string>;
  /** Se suscribe con la clave del gateway; `null` es «el navegador dijo que no». */
  subscribe(publicKey: string): Promise<WindowSubscription | null>;
  /** Desuscribe esta ventana y devuelve el endpoint que quitó. */
  unsubscribe(): Promise<string | null>;
}

/** Lo que recuerda el puerto cuando el gateway no pudo responder: la frase del equipo, no un silencio. */
let nota = '';

/** Para la criba: deja el memo limpio entre viajes. */
export function clearPushNote(): void { nota = ''; }

/** `:24` corta por el proveedor, por la edad y por el permiso; el orden de las frases es ese mismo. */
function localPermission(browser: PushBrowser): string {
  if (!browser.supported()) return 'unsupported';
  const value = browser.permission();
  return ['default', 'granted', 'denied', 'unsupported'].includes(value) ? value : 'default';
}

/**
 * El retrato que ve la pantalla: lo que dice el gateway (`configured`, `registered`, `status`, `publicKey`) con las dos
 * verdades del equipo pegadas encima. `enabled` se deja tal cual lo marca el servidor —Android también los separa:
 * `enabled` es la preferencia y `permission` el sistema, y `:39` exige las dos—; lo que se recalcula aquí es `missing`.
 */
export function mergePortrait(server: Record<string, unknown> | null, browser: PushBrowser): PushPortrait {
  const permission = localPermission(browser);
  const granted = permission === 'granted';
  const fromServer = (key: string, fallback = ''): string => typeof server?.[key] === 'string' ? server[key] as string : fallback;
  const missing = !browser.supported() ? PUSH_NO_BROWSER
    : !server ? PUSH_NO_SERVER
      : server.configured !== true ? (fromServer('missing') || PUSH_NO_SERVER)
        : !granted ? (permission === 'denied' ? PUSH_DENIED : PUSH_NO_PERMISSION)
          : nota || fromServer('missing');
  return {
    configured: server?.configured === true && browser.supported(),
    missing,
    enabled: server?.enabled === true && browser.supported(),
    permission: granted,
    provider: PUSH_PROVIDER,
    registered: server?.registered === true,
    status: server ? fromServer('status', PUSH_PENDING) : nota || PUSH_PENDING,
    publicKey: fromServer('publicKey'),
  };
}

/** El sobre del rpc puede venir con `result` o con `error`; de error no se saca retrato, pero sí la frase. */
function retratoDe(answer: Record<string, unknown> | undefined): Record<string, unknown> | null {
  if (typeof answer?.error === 'string' && answer.error) nota = answer.error.slice(0, 200);
  const result = answer?.result;
  return result && typeof result === 'object' ? result as Record<string, unknown> : null;
}

/**
 * Las tres órdenes de `NativeBridge.java:520-522`, resueltas a medias entre el equipo y el gateway. Devuelve el
 * `result` que el puerto entrega: el retrato para `status`, `true` para las dos órdenes, igual que Android.
 */
export async function pushOperation(method: string, params: Record<string, unknown>, rpc: PushRpc, browser: PushBrowser): Promise<unknown> {
  const view = { permission: localPermission(browser), supported: browser.supported() };
  if (method === 'notifications.status') {
    return mergePortrait(retratoDe(await rpc('notifications.status', { ...params, ...view }).catch(() => undefined)), browser);
  }
  if (method === 'notifications.enable') {
    // `:24`, en orden: sin servicio no hay nada que pedir; sin permiso tampoco; y sin clave del gateway no hay
    // suscripción que firmar. Las tres vueltas son silenciosas en Android, así que aquí tampoco son un error.
    if (!browser.supported()) { nota = PUSH_NO_BROWSER; return true; }
    let permission = view.permission;
    if (permission === 'default') permission = await browser.request().catch(() => 'denied');
    if (permission !== 'granted') { nota = permission === 'denied' ? PUSH_DENIED : PUSH_NO_PERMISSION; return true; }
    const server = retratoDe(await rpc('notifications.status', { permission, supported: true }).catch(() => undefined));
    const publicKey = typeof server?.publicKey === 'string' ? server.publicKey : '';
    if (server?.configured !== true || !publicKey) { nota = server ? (typeof server.missing === 'string' && server.missing ? server.missing : PUSH_NO_SERVER) : PUSH_NO_SERVER; return true; }
    const subscription = await browser.subscribe(publicKey).catch(() => null);
    if (!subscription) { nota = PUSH_NOT_SUBSCRIBED; return true; }
    retratoDe(await rpc('notifications.enable', { ...params, subscription, permission: 'granted', supported: true }).catch(() => undefined));
    return true;
  }
  if (method === 'notifications.disable') {
    // `:25` quita la marca, avisa a Telegram con el token vacío y borra el del proveedor. Aquí el aviso al servicio es
    // el `DELETE` del gateway y el borrar es del navegador, en ese orden: sin endpoint no se puede avisar a ninguno.
    const endpoint = await browser.unsubscribe().catch(() => null);
    retratoDe(await rpc('notifications.disable', { ...params, ...(endpoint ? { endpoint } : {}) }).catch(() => undefined));
    return true;
  }
  throw new Error('Función del navegador no disponible.');
}

/** La ventana del servicio que atiende los avisos: misma carpeta que el bundle, para que su alcance sea el de `/app/`. */
export function pushScope(): { script: string; scope: string } {
  const base = typeof document !== 'undefined' && document.baseURI ? new URL('./', document.baseURI).href : 'https://wrgram.webrom.cc/app/';
  return { script: new URL('sw.js', base).href, scope: new URL('./', base).href };
}

/**
 * El toque de un aviso: `public/sw.js` manda el destino a la ventana ya abierta y este oyente lo convierte en el
 * evento que la interfaz sabe oír (`App.tsx:229` engancha `wrgram:share-in` de la misma manera). El servicio no puede
 * navegar React —no tiene el árbol montado—, y la página no oye al servicio sin este puente.
 */
export function watchChatOpen(): () => void {
  if (typeof navigator === 'undefined' || !navigator.serviceWorker?.addEventListener) return () => {};
  const onMessage = (event: MessageEvent) => {
    const data = event.data as { type?: unknown; chatId?: unknown; message?: unknown } | null;
    if (data?.type !== PUSH_SW_MESSAGE) return;
    const chatId = String(data.chatId ?? '');
    if (!/^-?\d{1,20}$/.test(chatId)) return;
    const message = /^\d{1,20}$/.test(String(data.message ?? '')) ? String(data.message) : '';
    window.dispatchEvent(new CustomEvent(PUSH_OPEN_EVENT, { detail: { chatId, message } }));
  };
  navigator.serviceWorker.addEventListener('message', onMessage);
  return () => { navigator.serviceWorker?.removeEventListener?.('message', onMessage); };
}

/**
 * El navegador de verdad. `userVisibleOnly` es obligatorio en Chrome: una suscripción que pudiera entregar avisos sin
 * enseñarlos no se admite, y aquí todos se enseñan.
 */
export function realBrowser(): PushBrowser {
  return {
    permission() {
      if (typeof Notification === 'undefined') return 'unsupported';
      return Notification.permission;
    },
    supported() {
      if (typeof navigator === 'undefined' || typeof window === 'undefined') return false;
      return !!navigator.serviceWorker && 'PushManager' in window;
    },
    async request() {
      if (typeof Notification === 'undefined') return 'unsupported';
      // El `options` de `requestPermission({focusNotificationSetting:true})` solo lo entiende Chrome; sin él, el resto.
      const granted = await (Notification.requestPermission as (options?: unknown) => Promise<string>)({ focusNotificationSetting: true }).catch(() => 'denied');
      return typeof granted === 'string' ? granted : 'denied';
    },
    async subscribe(publicKey: string) {
      const registration = await registro();
      if (!registration?.pushManager) return null;
      const existing = await registration.pushManager.getSubscription();
      if (existing) {
        const viejo = leido(existing);
        // Una ventana ya suscrita no se vuelve a suscribir: el servicio le da el mismo endpoint y el registro no cambia.
        if (viejo.endpoint && viejo.p256dh && viejo.auth) return viejo;
      }
      const created = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(publicKey) });
      return leido(created);
    },
    async unsubscribe() {
      const registration = await registro();
      const current = await registration?.pushManager?.getSubscription?.() ?? null;
      if (!current) return null;
      const endpoint = typeof current.endpoint === 'string' ? current.endpoint : '';
      await current.unsubscribe().catch(() => undefined);
      return endpoint || null;
    },
  };
}

/**
 * La ventana del servicio: `register` es idempotente, así que se pide en cada orden en vez de guardar la registration
 * en memoria —con la pestaña cerrada no hay memoria que guardar, y el aviso lo atiende el servicio, no esta página—.
 */
async function registro(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !navigator.serviceWorker?.register) return null;
  const { script, scope } = pushScope();
  try { return await navigator.serviceWorker.register(script, { scope }); } catch { return null; }
}

/** `PushSubscription.toJSON()` del navegador: las tres piezas en el formato base64url que espera el gateway. */
function leido(subscription: globalThis.PushSubscription | null): WindowSubscription {
  const json = typeof subscription?.toJSON === 'function' ? subscription.toJSON() : {} as Record<string, unknown>;
  const keys = ((json as Record<string, unknown>).keys ?? {}) as { p256dh?: string; auth?: string };
  return { endpoint: String((json as Record<string, unknown>).endpoint ?? ''), p256dh: String(keys.p256dh ?? ''), auth: String(keys.auth ?? '') };
}

/** La clave pública del gateway llega en base64url de 65 bytes; `applicationServerKey` quiere los bytes. */
function bytes(publicKey: string): Uint8Array<ArrayBuffer> {
  const raw = atob(publicKey.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(raw.length);
  for (let index = 0; index < raw.length; index += 1) out[index] = raw.charCodeAt(index);
  return out;
}
