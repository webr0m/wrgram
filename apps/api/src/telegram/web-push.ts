import {
  createCipheriv, createHmac, createPrivateKey, createPublicKey, diffieHellman, generateKeyPairSync,
  randomBytes, sign, verify, type KeyObject,
} from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { isIP } from 'node:net';
import { dirname, join } from 'node:path';
import { TelegramGatewayError } from './tdlib';

/**
 * Ronda EH: el push del cliente web.
 *
 * **Qué es Android aquí.** `NativeBridge.java:521-522` enchufa `notifications.enable` y `notifications.disable`
 * con dos líneas: la primera llama a `ShellActivity.java:72` (diálogo si la compilación no trae Firebase, permiso
 * de `POST_NOTIFICATIONS` desde API 33, y `PushNotifications.enable` con lo que ya pueda) y la segunda a
 * `PushNotifications.disable`, que quita la marca, manda a Telegram un `RegisterDevice` con token vacío por cada
 * cuenta y borra el token de Firebase. El retrato que ve la pantalla es `PushNotifications.status` (`PushNotifications.java:23`), siete
 * campos que `NativeSnapshot.java:44` mete en el fotograma y que `TdSession.java:118` avisa cuando cambian. Quien
 * enseña la notificación es `PushNotifications.update` (`PushNotifications.java:39-52`): título `WRGram`, cuerpo «Tienes mensajes nuevos
 * en Telegram», número `group.totalCount`, canal mudo según `notificationSoundId`, `VISIBILITY_SECRET`, `tag` por
 * chat y dos acciones (`PushNotifications.java:48-49`).
 *
 * **Qué es la web.** El navegador no le da su token a Telegram: se lo da a su propio servicio de push. Así que el
 * registro vive en este proceso (`push.json`, en el directorio privado de la sesión, modo `0600`, como
 * `search-filters.json`) y el viaje lo hace el gateway cuando TDLib anuncia `updateNotificationGroup` —el mismo
 * aviso que en Android atiende `TdSession.java:311`— con Web Push corriente: `aes128gcm` de RFC 8291 e identidad
 * VAPID de RFC 8292, firma ES256, sin dependencias nuevas y sin que baje al navegador nada que no sea la clave
 * pública. Lo que viaja es lo que enseña Android: cantidad y chat, nunca el texto del mensaje.
 *
 * **Qué no se finge.** Android registra el aparato en Telegram (`TdApi.RegisterDevice`); la web no tiene token de
 * Telegram que registrar y no lo simula: la orden escribe en su propio almacén y `status` lo dice con su frase. El
 * `a.ok(true)` de `NativeBridge.java:521` sí se copia: la orden contesta `true` aunque sea el navegador quien se
 * niegue, porque en Android tampoco es el puente quien decide, y la realidad la cuenta el retrato.
 */

/** `PushNotifications.java:45`: el título y el cuerpo fijos, sin texto del mensaje. */
export const PUSH_TITLE = 'WRGram';
export const PUSH_BODY = 'Tienes mensajes nuevos en Telegram';
/** `PushNotifications.java:44`, el `tag` de una fila por chat. */
export const PUSH_TAG_PREFIX = 'wrgram-chat-';
/** RFC 8292: la identidad caduca; doce horas es lo que admiten los servicios. */
export const PUSH_JWT_TTL_SECONDS = 12 * 3600;
/** Un aviso de hace una hora ya no es un aviso: mejor nada que un bloqueo mintiendo. */
export const PUSH_TTL_SECONDS = 3600;
export const PUSH_MAX_SUBSCRIPTIONS = 8;
/** El techo de una sola pieza de RFC 8188 con `rs` de 4096: por encima, el sobre se partiría. */
export const PUSH_MAX_BYTES = 3072;
/** `manager.notify(tag,1,…)` (`PushNotifications.java:51`) reemplaza la fila; el reenvío web no puede ser una lluvia. */
export const PUSH_MIN_INTERVAL_MS = 5_000;

/** `PushNotifications.java:24`, las tres razones de Android para no registrar nada, cada una con su frase. */
export const PUSH_NO_SERVER = 'Este servidor todavía no tiene identidad de push, así que el navegador no puede registrarse.';
export const PUSH_NO_BROWSER = 'Este navegador no admite notificaciones push.';
export const PUSH_DENIED = 'Sin permiso del navegador no se registra ninguna suscripción.';
export const PUSH_BAD_SUB = 'La suscripción del navegador no tiene un formato válido.';
/** `PushNotifications.java:23`: el valor con el que Android contesta un `status` que nunca se escribió. */
export const PUSH_PENDING = 'Pendiente de registro en el navegador';
export const PUSH_CONFIRMED = 'Registro del navegador confirmado; falta validar entrega con la pestaña cerrada.';

export interface WebPushSubscription { endpoint: string; p256dh: string; auth: string }
export interface WebPushStatus {
  configured: boolean; missing: string; enabled: boolean; permission: boolean; provider: string;
  registered: boolean; status: string; publicKey: string;
}
/** Lo que lee el servicio de push al entregar: nunca texto, solo el contador y a qué chat hay que ir. */
export interface WebPushPayload {
  action: 'message' | 'clear';
  chatId: string;
  count?: number;
  message?: string;
  silent?: boolean;
  tag: string;
  title: string;
  body?: string;
}

/** Lo que la criba necesita ver de cada viaje: el sobre tal como salió por la red. */
export interface WebPushDelivery {
  endpoint: string; method: string; ttl: string; auth: string; encoding: string; body: Buffer; payload: WebPushPayload;
}

export interface WebPushDeps {
  fetchImpl?: (url: string, init: Record<string, unknown>) => Promise<{ status: number }>;
  now?: () => number;
  env?: NodeJS.ProcessEnv;
}

const b64url = (value: Uint8Array | string): string =>
  Buffer.from(value as never).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** HMAC-SHA-256: la única primitiva que el pseudocódigo del RFC 8291 §3.4 usa para derivar las cuatro claves. */
const hmac = (key: Uint8Array, data: Uint8Array): Buffer => createHmac('sha256', key).update(data).digest();

/** Base64url estricto con su longitud exacta: un `p256dh` que no son 65 bytes no es un punto P-256. */
function decode64url(value: unknown, bytes: number): Buffer | null {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
  const raw = Buffer.from(value.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  return raw.length === bytes ? raw : null;
}

/**
 * `PushNotifications.java:35` mide el payload que llega de Firebase; aquí se mide el que se va a aceptar del
 * navegador, que es el mismo riesgo dado la vuelta: una dirección cualquiera sería un destino que nadie pidió.
 */
export function readSubscription(params: Record<string, unknown>): WebPushSubscription | null {
  const value = params.subscription as Record<string, unknown> | undefined;
  const keys = value?.keys as Record<string, unknown> | undefined;
  if (!value || typeof value.endpoint !== 'string' || value.endpoint.length > 2048) return null;
  let url: URL;
  try { url = new URL(value.endpoint); } catch { return null; }
  // El endpoint es el único destino al que este proceso escribe por iniciativa propia: https, sin credenciales y
  // sin dirección de máquina —un `http://127.0.0.1` sería un viaje a la red interna del miniPC con la sesión de otro.
  if (url.protocol !== 'https:' || url.username || url.password || !url.hostname) return null;
  const host = url.hostname.replace(/^\[|\]$/g, '');
  // Cualquier literal de IP está fuera: el endpoint es un servicio público de push, no una máquina de la red.
  if (isIP(host) || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.internal')) return null;
  const p256dh = decode64url(keys?.p256dh, 65);
  const auth = decode64url(keys?.auth, 16);
  if (!p256dh || !auth) return null;
  return { endpoint: url.href, p256dh: b64url(p256dh), auth: b64url(auth) };
}

export interface VapidIdentity { publicKey: string; sign(endpoint: string, now: number): string }

/** Las dos caras de VAPID sobre un par P-256: la pública viaja al navegador, la privada nunca sale de este disco. */
export function vapidIdentity(privatePem: string, publicPem: string): VapidIdentity {
  const privateKey = createPrivateKey(privatePem);
  const raw = rawPoint(createPublicKey(publicPem));
  const publicKey = b64url(raw);
  return {
    publicKey,
    sign(endpoint, now) {
      const head = b64url(JSON.stringify({ alg: 'ES256', typ: 'JWT' }));
      const claims = b64url(JSON.stringify({
        aud: new URL(endpoint).origin,
        exp: Math.floor(now / 1000) + PUSH_JWT_TTL_SECONDS,
        sub: process.env.WRGRAM_VAPID_CONTACT || 'https://wrgram.webrom.cc/',
      }));
      const signature = sign('sha256', Buffer.from(`${head}.${claims}`), { key: privateKey, dsaEncoding: 'ieee-p1363' });
      return `${head}.${claims}.${b64url(signature)}`;
    },
  };
}

/** Lo que comprobaría el servicio de push con la cabecera `Authorization: vapid`. */
export function verifyVapidJwt(token: string, publicPem: string, now = Date.now()): boolean {
  const [head, claims, signature] = token.split('.');
  if (!head || !claims || !signature) return false;
  let payload: { aud?: string; exp?: number };
  try { payload = JSON.parse(Buffer.from(claims.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')); } catch { return false; }
  if (typeof payload.exp !== 'number' || payload.exp * 1000 <= now) return false;
  const raw = Buffer.from(signature.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  if (raw.length !== 64) return false;
  return verify('sha256', Buffer.from(`${head}.${claims}`), { key: createPublicKey(publicPem), dsaEncoding: 'ieee-p1363' }, raw);
}

function rawPoint(key: KeyObject): Buffer {
  const jwk = (key.export({ format: 'jwk' }) ?? {}) as { x?: string; y?: string };
  return Buffer.concat([Buffer.from([0x04]), Buffer.from(jwk.x ?? '', 'base64'), Buffer.from(jwk.y ?? '', 'base64')]);
}

function publicKeyFromPoint(raw: Buffer) {
  const key = { kty: 'EC', crv: 'P-256', x: b64url(raw.subarray(1, 33)), y: b64url(raw.subarray(33, 65)), ext: true };
  return createPublicKey({ key: key as never, format: 'jwk' });
}

/**
 * RFC 8291 §3.4 con la codificación de RFC 8188: `salt(16) rs(4) idlen(1) clave-efímera(65)` delante y la pieza
 * cifrada con su etiqueta de 16 detrás. El `0x02` final es el separador de payload, no relleno.
 *
 * Las cuatro claves salen del pseudocódigo del RFC, no de un `hkdfSync` partido en dos: el primer HKDF mezcla el
 * secreto de autenticación del navegador con el ECDH y de ahí sale el material de claves; el segundo parte la sal
 * que viaja en la cabecera, y son los `info` del RFC —«WebPush: info», «Content-Encoding: aes128gcm»,
 * «Content-Encoding: nonce»— los que separan la clave de la de cifrado de la del vector. La prueba del vector del
 * §5 y el anexo A lo comprueba byte a byte contra los valores publicados por el propio documento.
 */
export function encryptPush(plainText: string, subscription: Pick<WebPushSubscription, 'p256dh' | 'auth'>, salt?: Uint8Array, serverPrivate?: KeyObject): { body: Buffer; serverPublic: string } {
  const clientRaw = Buffer.from(subscription.p256dh.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  const server = serverPrivate ? { privateKey: serverPrivate, publicKey: createPublicKey(serverPrivate) } : generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const shared = diffieHellman({ privateKey: server.privateKey, publicKey: publicKeyFromPoint(clientRaw) });
  const authSecret = Buffer.from(subscription.auth.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  const serverRaw = rawPoint(server.publicKey);
  const prkKey = hmac(authSecret, shared);
  const ikm = hmac(prkKey, Buffer.concat([Buffer.from('WebPush: info\0', 'latin1'), clientRaw, serverRaw, Buffer.from([1])])).subarray(0, 32);
  const headerSalt = Buffer.from(salt ?? randomBytes(16));
  const prk = hmac(headerSalt, ikm);
  const cek = hmac(prk, Buffer.concat([Buffer.from('Content-Encoding: aes128gcm\0', 'latin1'), Buffer.from([1])])).subarray(0, 16);
  const nonce = hmac(prk, Buffer.concat([Buffer.from('Content-Encoding: nonce\0', 'latin1'), Buffer.from([1])])).subarray(0, 12);
  const cipher = createCipheriv('aes-128-gcm', cek, nonce);
  // El `0x02` es el separador de payload de RFC 8188 y forma parte del texto cifrado, no del sobre: va dentro.
  const sealed = Buffer.concat([cipher.update(Buffer.concat([Buffer.from(plainText, 'utf8'), Buffer.from([0x02])])), cipher.final(), cipher.getAuthTag()]);
  const header = Buffer.alloc(21);
  headerSalt.copy(header, 0);
  header.writeUInt32BE(4096, 16);
  header[20] = serverRaw.length;
  return { body: Buffer.concat([header, serverRaw, sealed]), serverPublic: b64url(serverRaw) };
}

/** El par del servidor: `WRGRAM_VAPID_*` si alguien lo trajo, si no generado y guardado junto a la sesión. */
export async function loadVapid(dir: string, env: NodeJS.ProcessEnv = process.env): Promise<{ identity: VapidIdentity; publicPem: string } | null> {
  // Un par puesto por el operador vale para todo el despliegue: es la identidad de la aplicación ante el servicio de
  // push, no de una ventana, y así el navegador no ve tres claves distintas según en qué sesión se registre.
  const fixed = env.WRGRAM_VAPID_PRIVATE_PEM && env.WRGRAM_VAPID_PUBLIC_PEM
    ? { privatePem: String(env.WRGRAM_VAPID_PRIVATE_PEM).replace(/\\n/g, '\n'), publicPem: String(env.WRGRAM_VAPID_PUBLIC_PEM).replace(/\\n/g, '\n') }
    : null;
  if (fixed) { try { return { identity: vapidIdentity(fixed.privatePem, fixed.publicPem), publicPem: fixed.publicPem }; } catch { /* Un PEM que no parsea no es identidad: se cae al par de este disco. */ } }
  const file = join(dir, 'vapid.json');
  try {
    const stored = JSON.parse(await readFile(file, 'utf8')) as { privatePem?: unknown; publicPem?: unknown };
    if (typeof stored.privatePem === 'string' && typeof stored.publicPem === 'string') {
      return { identity: vapidIdentity(stored.privatePem, stored.publicPem), publicPem: stored.publicPem };
    }
  } catch { /* Sin archivo (o dañado) se genera uno, como `PushWork` cuando el aparato no tiene token guardado. */ }
  try {
    const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const pair = {
      privatePem: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
      publicPem: publicKey.export({ type: 'spki', format: 'pem' }).toString(),
    };
    await mkdir(dir, { recursive: true, mode: 0o700 });
    await writeFile(file, JSON.stringify(pair), { mode: 0o600 });
    return { identity: vapidIdentity(pair.privatePem, pair.publicPem), publicPem: pair.publicPem };
  } catch { return null; }
}

/**
 * El registro de suscripciones de esta sesión, con el viaje al servicio de push.
 *
 * Un archivo (`push.json`) dentro del directorio privado que ya abre `TdlibSession`: el equivalente de las
 * preferencias `notifications` de `PushNotifications.java:21`, que en Android tampoco son por cuenta sino por
 * aparato. Aquí el aparato es la ventana registrada, que es lo que el navegador sabe distinguir.
 */
export class WebPushManager {
  private subscriptions: WebPushSubscription[] = [];
  private enabled = false;
  private note = PUSH_PENDING;
  private permission = 'unknown';
  private supported = true;
  private identity: VapidIdentity | null = null;
  private pending = new Map<string, ReturnType<typeof setTimeout>>();
  private lastSent = new Map<string, number>();
  private queue = new Map<string, WebPushPayload>();
  private loaded: Promise<void> | null = null;
  /** Lo que salió por la red, guardado para la criba: la prueba abre el sobre y lee lo que vería el navegador. */
  readonly deliveries: WebPushDelivery[] = [];

  constructor(private readonly file: string, private readonly deps: WebPushDeps = {}, private readonly hooks: {
    ageAllowed?(): boolean;
    muted?(chatId: string): boolean;
    changed?(): void;
  } = {}) {}

  /** `PushNotifications.java:35` y `:39`: sin recibo de edad no hay aviso, ni siquiera con la suscripción en disco. */
  private allowed(): boolean { return this.hooks.ageAllowed?.() !== false; }
  private now(): number { return this.deps.now?.() ?? Date.now(); }

  async ready(): Promise<void> {
    this.loaded ??= (async () => {
      try {
        const raw = JSON.parse(await readFile(this.file, 'utf8')) as Record<string, unknown>;
        const list = Array.isArray(raw.subscriptions) ? raw.subscriptions : [];
        const clean = list.map(item => readSubscription({ subscription: item })).filter((item): item is WebPushSubscription => !!item);
        this.subscriptions = clean.slice(0, PUSH_MAX_SUBSCRIPTIONS);
        this.enabled = raw.enabled === true;
        this.note = typeof raw.note === 'string' && raw.note ? raw.note : PUSH_PENDING;
        this.permission = typeof raw.permission === 'string' ? raw.permission : 'unknown';
      } catch { /* Sin archivo no hay nada: `getBoolean("enabled",false)` de `PushNotifications.java:21`. */ }
      const keys = await loadVapid(dirname(this.file), this.deps.env);
      this.identity = keys?.identity ?? null;
    })();
    return this.loaded;
  }

  private async save(): Promise<void> {
    const body = JSON.stringify({
      enabled: this.enabled, note: this.note, permission: this.permission,
      subscriptions: this.subscriptions.map(item => ({ endpoint: item.endpoint, keys: { p256dh: item.p256dh, auth: item.auth } })),
      updatedAt: this.now(),
    });
    await mkdir(dirname(this.file), { recursive: true, mode: 0o700 });
    await writeFile(`${this.file}.tmp`, body, { mode: 0o600 });
    await writeFile(this.file, body, { mode: 0o600 });
  }

  /**
   * `PushNotifications.java:23`, los siete campos del retrato. La web añade `publicKey`: en Android la clave del
   * proveedor está compilada en `BuildConfig` y aquí el navegador tiene que pedirla antes de suscribirse.
   */
  status(params: Record<string, unknown> = {}): WebPushStatus {
    if (typeof params.permission === 'string' && ['default', 'granted', 'denied', 'unsupported'].includes(params.permission)) {
      this.permission = params.permission;
    }
    if (typeof params.supported === 'boolean') this.supported = params.supported;
    const granted = this.permission === 'granted';
    const missing = !this.identity ? PUSH_NO_SERVER : !this.supported ? PUSH_NO_BROWSER : !granted ? PUSH_DENIED : '';
    return {
      configured: !!this.identity && this.supported, missing,
      enabled: this.enabled, permission: granted, provider: 'Web Push',
      registered: this.subscriptions.length > 0, status: this.note,
      publicKey: this.identity?.publicKey ?? '',
    };
  }

  /**
   * `PushNotifications.java:24`: la marca entra antes del registro y un token vacío no registra nada. Aquí el
   * equivalente del token es la suscripción del navegador; sin ella la orden se niega en vez de fingir.
   */
  async enable(params: Record<string, unknown>): Promise<true> {
    await this.ready();
    this.status(params);
    const subscription = readSubscription(params);
    if (!subscription) throw new TelegramGatewayError(400, params.subscription === undefined ? PUSH_DENIED : PUSH_BAD_SUB);
    if (this.permission !== 'granted') throw new TelegramGatewayError(403, PUSH_DENIED);
    const rest = this.subscriptions.filter(item => item.endpoint !== subscription.endpoint);
    this.subscriptions = [subscription, ...rest].slice(0, PUSH_MAX_SUBSCRIPTIONS);
    this.enabled = true;
    this.note = PUSH_CONFIRMED;
    await this.save();
    this.hooks.changed?.();
    return true;
  }

  /**
   * `PushNotifications.java:25`: la marca se quita, se avisa al proveedor de que el token ya no sirve
   * (`RegisterDevice` con cadena vacía) y se borra el receptor (`clearReceiver`, `:34`). El `DELETE` al servicio de
   * push es exactamente ese aviso.
   */
  async disable(params: Record<string, unknown> = {}): Promise<true> {
    await this.ready();
    const endpoint = typeof params.endpoint === 'string' ? params.endpoint : '';
    const doomed = endpoint ? this.subscriptions.filter(item => item.endpoint === endpoint) : this.subscriptions;
    this.subscriptions = endpoint ? this.subscriptions.filter(item => item.endpoint !== endpoint) : [];
    this.enabled = endpoint ? this.subscriptions.length > 0 : false;
    if (!this.enabled) this.note = PUSH_PENDING;
    this.calla();
    for (const item of doomed) await this.deliver(item.endpoint, '', 'DELETE').catch(() => undefined);
    await this.save();
    this.hooks.changed?.();
    return true;
  }

  private calla(): void {
    for (const timer of this.pending.values()) clearTimeout(timer);
    this.pending.clear();
    this.queue.clear();
  }

  /** `TdSession.java:311` → `PushNotifications.update`: el aviso de TDLib es lo único que dispara el viaje. */
  onNotificationGroup(update: Record<string, unknown>): Promise<void> { return this.fanout(update).catch(() => undefined); }

  private async fanout(update: Record<string, unknown>): Promise<void> {
    await this.ready();
    if (!this.enabled || !this.allowed() || !this.subscriptions.length) return;
    const chatId = String(update.chat_id ?? '');
    if (!/^-?\d{1,20}$/.test(chatId)) return;
    const tag = `${PUSH_TAG_PREFIX}${chatId}`;
    const total = Number(update.total_count) || 0;
    // `PushNotifications.java:40`: el silencio se mira en el chat de los ajustes del lote, que no siempre es el del aviso.
    const settings = String(update.notification_settings_chat_id ?? '') || chatId;
    // `PushNotifications.java:39-40`: sin bulto que mostrar la fila se retira, y un chat silenciado a mano tampoco avisa.
    if (total <= 0 || this.hooks.muted?.(settings) === true) { await this.enqueue(chatId, this.build({ action: 'clear', chatId, tag })); return; }
    await this.enqueue(chatId, this.build({
      action: 'message', chatId, tag, count: total,
      // `:45` elige canal por `notificationSoundId==0`; `silent` de la notificación web es ese mismo canal.
      silent: String(update.notification_sound_id ?? '0') === '0',
      message: lastMessageOf(update),
    }));
  }

  /** `PushNotifications.java:45`: título y cuerpo fijos; el contador y el destino viajan con ellos. */
  private build(part: Omit<WebPushPayload, 'title'>): WebPushPayload {
    return { ...part, title: PUSH_TITLE, ...(part.action === 'message' ? { body: PUSH_BODY } : {}) };
  }

  /** Una fila por chat: lo que cae dentro de la ventana se aplaza y gana el último lote, como el reemplazo de `:51`. */
  private async enqueue(chatId: string, payload: WebPushPayload): Promise<void> {
    this.queue.set(chatId, payload);
    if (this.pending.has(chatId)) return;
    const since = this.lastSent.get(chatId) ?? 0;
    const wait = PUSH_MIN_INTERVAL_MS - (this.now() - since);
    if (wait <= 0) { await this.dispatch(chatId); return; }
    this.pending.set(chatId, setTimeout(() => { this.pending.delete(chatId); void this.dispatch(chatId); }, wait));
  }

  private dispatch(chatId: string): Promise<void> {
    const payload = this.queue.get(chatId);
    this.queue.delete(chatId);
    this.pending.delete(chatId);
    if (!payload) return Promise.resolve();
    this.lastSent.set(chatId, this.now());
    const plain = JSON.stringify(payload);
    if (Buffer.byteLength(plain) > PUSH_MAX_BYTES || !this.identity) return Promise.resolve();
    return this.send(plain, payload).catch(() => undefined);
  }

  private async send(plain: string, payload: WebPushPayload): Promise<void> {
    const gone = new Set<string>();
    for (const subscription of [...this.subscriptions]) {
      const sealed = encryptPush(plain, subscription);
      const auth = `vapid t=${this.identity?.sign(subscription.endpoint, this.now()) ?? ''},k=${this.identity?.publicKey ?? ''}`;
      this.deliveries.push({
        endpoint: subscription.endpoint, method: 'POST', ttl: String(PUSH_TTL_SECONDS), auth,
        encoding: 'aes128gcm', body: sealed.body, payload,
      });
      const answer = await this.deliver(subscription.endpoint, sealed.body, 'POST', {
        'content-type': 'application/octet-stream', 'content-encoding': 'aes128gcm',
        ttl: String(PUSH_TTL_SECONDS), authorization: auth,
      }).catch(() => ({ status: 0 }));
      // 404 y 410 son el servicio diciendo que el navegador ya no está: es el `clearReceiver` de `:34`.
      if (answer.status === 404 || answer.status === 410) gone.add(subscription.endpoint);
    }
    if (!gone.size) return;
    this.subscriptions = this.subscriptions.filter(item => !gone.has(item.endpoint));
    this.enabled = this.subscriptions.length > 0;
    if (!this.enabled) this.note = PUSH_PENDING;
    await this.save();
    this.hooks.changed?.();
  }

  private async deliver(url: string, body: Buffer | string, method: string, headers: Record<string, string> = {}): Promise<{ status: number }> {
    const send = this.deps.fetchImpl ?? (async (target, init) => ({ status: (await fetch(target, init as RequestInit)).status }));
    return send(url, { method, headers, body: body || undefined, 'duplex': 'half' });
  }

  /** Cerrar sesión (`NativeBridge.java:533`) deshace el aparato: se avisa al servicio y se suelta el archivo. */
  async unregister(): Promise<void> {
    this.calla();
    for (const item of [...this.subscriptions]) await this.deliver(item.endpoint, '', 'DELETE').catch(() => undefined);
    this.subscriptions = []; this.enabled = false; this.note = PUSH_PENDING;
    await this.save().catch(() => undefined);
  }

  /** Para la criba: vacía la ventana de reenvío sin dormir la prueba. */
  flush(): void {
    for (const chatId of [...this.queue.keys()]) {
      const timer = this.pending.get(chatId);
      if (timer) clearTimeout(timer);
      this.dispatch(chatId);
    }
  }

  get subscriptionCount(): number { return this.subscriptions.length; }
  get keysConfigured(): boolean { return !!this.identity; }
  get pushes(): number { return this.deliveries.length; }
}

/** `TdSession.java:664-673`: el id del mensaje más nuevo del lote, que es lo que `markReadAllowed` necesita. */
function lastMessageOf(update: Record<string, unknown>): string | undefined {
  const added = Array.isArray(update.added_notifications) ? update.added_notifications as Record<string, unknown>[] : [];
  let best = 0n;
  for (const item of added) {
    const message = (item.type as Record<string, unknown> | undefined)?.message as Record<string, unknown> | undefined;
    const id = BigInt(/^\d+$/.test(String(message?.id ?? '')) ? String(message?.id) : '0');
    if (id > best) best = id;
  }
  return best > 0n ? String(best) : undefined;
}

