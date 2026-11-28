import { createPrivateKey, generateKeyPairSync, randomBytes } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PUSH_BAD_SUB, PUSH_CONFIRMED, PUSH_DENIED, PUSH_NO_BROWSER, PUSH_NO_SERVER, PUSH_PENDING, PUSH_BODY, PUSH_TITLE,
  WebPushManager, encryptPush, loadVapid, readSubscription, verifyVapidJwt, vapidIdentity,
  type WebPushDeps,
} from './web-push';

/**
 * El viaje completo, cifrado por el lado del gateway y abierto por el lado del navegador.
 *
 * Dos cribas, y ninguna se lee a sí misma. La primera es el **vector publicado del RFC 8291** (§5 y anexo A): con
 * la clave del aparato, la sal y el secreto de autenticación que da el documento, el sobre que sale de aquí tiene
 * que ser exactamente los 144 bytes que el RFC imprime. La segunda abre el sobre con **WebCrypto** —`crypto.subtle`,
 * la misma API con la que el `PushManager` del navegador descifra—, sin tocar un solo helper de `web-push.ts`: si la
 * derivación, el orden de las dos HKDF, los `info` del RFC o el separador de payload se tuercen, la etiqueta de GCM
 * rechaza el texto y la prueba cae, que es lo que pasaría en el móvil de alguien.
 */

const fromUrl = (value: string): Buffer => Buffer.from(value.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
const toUrl = (value: Uint8Array): string => Buffer.from(value).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

interface FakeSubscription { endpoint: string; p256dh: string; auth: string; jwk: { x: string; y: string; d: string } }

function browserSubscription(host = 'push.example'): FakeSubscription {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const jwk = privateKey.export({ format: 'jwk' }) as { x: string; y: string; d: string };
  const raw = Buffer.concat([Buffer.from([0x04]), fromUrl(jwk.x), fromUrl(jwk.y)]);
  return {
    endpoint: `https://${host}/p/${randomBytes(6).toString('hex')}`,
    p256dh: toUrl(raw),
    auth: toUrl(randomBytes(16)),
    jwk,
  };
}

/**
 * El lado del navegador, escrito dos veces independiente: `deriveBits` de ECDH, dos `deriveBits` de HKDF y un
 * `decrypt` de AES-GCM, todo con `crypto.subtle` y nada importado del gateway. Comprueba además el separador de
 * payload, porque el §4 del RFC obliga: un `0x02` que no sea `0x02` descarta el mensaje.
 */
async function abreElNavegador(body: Uint8Array, ua: { x: string; y: string; d: string }, auth: string): Promise<string> {
  const buffer = Buffer.from(body);
  // WebCrypto pide `Uint8Array` con `ArrayBuffer` detrás: un `Buffer` delgado no le vale a `crypto.subtle`.
  const bytes = (value: Uint8Array | ArrayBuffer): Uint8Array<ArrayBuffer> =>
    Uint8Array.from(value instanceof ArrayBuffer ? new Uint8Array(value) : value);
  const salt = buffer.subarray(0, 16);
  const idlen = buffer[20];
  const asPublic = buffer.subarray(21, 21 + idlen);
  const sealed = buffer.subarray(21 + idlen);
  const subtle = globalThis.crypto.subtle;
  const curve = { name: 'ECDH', namedCurve: 'P-256' } as const;
  const uaPrivate = await subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: ua.x, y: ua.y, d: ua.d, ext: true }, curve, false, ['deriveBits']);
  const serverKey = await subtle.importKey('raw', bytes(asPublic), curve, false, []);
  const ecdh = await subtle.deriveBits({ name: 'ECDH', public: serverKey }, uaPrivate, 256);
  // RFC 8291 §3.4, en el orden del pseudocódigo: primero se mezcla el secreto de autenticación, luego la sal del sobre.
  const material = (bits: ArrayBuffer) => subtle.importKey('raw', new Uint8Array(bits), { name: 'HKDF', hash: 'SHA-256' }, false, ['deriveBits']);
  const uaRaw = Buffer.concat([Buffer.from([0x04]), fromUrl(ua.x), fromUrl(ua.y)]);
  const ikm = await subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt: bytes(fromUrl(auth)), info: bytes(Buffer.concat([Buffer.from('WebPush: info\0', 'latin1'), uaRaw, asPublic])) },
    await material(ecdh), 256,
  );
  const cek = await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: bytes(salt), info: bytes(Buffer.from('Content-Encoding: aes128gcm\0', 'latin1')) }, await material(ikm), 128);
  const nonce = await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: bytes(salt), info: bytes(Buffer.from('Content-Encoding: nonce\0', 'latin1')) }, await material(ikm), 96);
  const plain = new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: bytes(nonce) }, await subtle.importKey('raw', bytes(cek), 'AES-GCM', false, ['decrypt']), bytes(sealed)));
  if (plain[plain.length - 1] !== 0x02) throw new Error('el sobre no trae el separador de payload del RFC 8188');
  return new TextDecoder().decode(plain.subarray(0, plain.length - 1));
}

/** Los valores que el RFC 8291 imprime en su ejemplo: la única forma de saber que el sobre lo abre un navegador de verdad. */
const VECTOR = {
  texto: 'When I grow up, I want to be a watermelon',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  sal: 'DGv6ra1nlYgDCS1FRnbzlw',
  uaPublic: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  uaPrivate: 'q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94',
  asPublic: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
  asPrivate: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  sobre: 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27ml'
    + 'mlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPT'
    + 'pK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
};

let dir = '';
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), 'wrgram-push-')); });
afterEach(async () => { await rm(dir, { recursive: true, force: true }); vi.useRealTimers(); });

const newManager = (deps: WebPushDeps = {}, hooks: NonNullable<ConstructorParameters<typeof WebPushManager>[2]> = {}) => new WebPushManager(join(dir, 'push.json'), deps, hooks);

/** Suscripción y permiso como los entrega `web-push.ts` del navegador antes de subir el rpc. */
const lista = (sub: FakeSubscription) => ({
  subscription: { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
  permission: 'granted', supported: true,
});

describe('EH · la suscripción que trae el navegador', () => {
  it('acepta una suscripción real y le pone el endpoint canónico', () => {
    const sub = browserSubscription();
    expect(readSubscription({ subscription: { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } } }))
      .toEqual({ endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth });
  });
  it.each([
    ['http', { endpoint: 'http://push.example/p/1' }],
    ['con credenciales', { endpoint: 'https://user:pass@push.example/p/1' }],
    ['localhost', { endpoint: 'https://localhost/p/1' }],
    ['la red interna', { endpoint: 'https://169.254.169.254/p/1' }],
    ['el propio miniPC', { endpoint: 'https://127.0.0.1:3001/p/1' }],
    ['larga de más', { endpoint: `https://push.example/${'p'.repeat(2100)}` }],
  ])('rechaza el endpoint %s: no se escribe a un destino que nadie pidió', (_label, value) => {
    const sub = browserSubscription();
    expect(readSubscription({ subscription: { ...value, keys: { p256dh: sub.p256dh, auth: sub.auth } } })).toBeNull();
  });
  it('rechaza las dos claves con otra longitud o en otro alfabeto', () => {
    const sub = browserSubscription();
    const keys = { endpoint: sub.endpoint };
    expect(readSubscription({ subscription: { ...keys, keys: { p256dh: sub.p256dh.slice(0, 60), auth: sub.auth } } })).toBeNull();
    expect(readSubscription({ subscription: { ...keys, keys: { p256dh: sub.p256dh, auth: sub.auth.slice(0, 10) } } })).toBeNull();
    expect(readSubscription({ subscription: { ...keys, keys: { p256dh: 'no-es-base64url!!', auth: sub.auth } } })).toBeNull();
    expect(readSubscription({ subscription: keys })).toBeNull();
    expect(readSubscription({})).toBeNull();
  });
});

describe('EH · el sobre de RFC 8291', () => {
  it('el navegador lo abre con su clave privada y lee lo mismo', async () => {
    const sub = browserSubscription();
    const plain = JSON.stringify({ title: PUSH_TITLE, body: PUSH_BODY, count: 3, chatId: '-1002' });
    const { body } = encryptPush(plain, sub);
    expect(await abreElNavegador(body, sub.jwk, sub.auth)).toBe(plain);
  });
  it('la cabecera es salt, rs, idlen y punto sin comprimir', () => {
    const sub = browserSubscription();
    const { body } = encryptPush('hola', sub);
    expect(body.length).toBeGreaterThan(21 + 65 + 16);
    expect(body.readUInt32BE(16)).toBe(4096);
    expect(body[20]).toBe(65);
    expect(body[21]).toBe(0x04);
  });
  it('el texto llano no asoma al cable', () => {
    const sub = browserSubscription();
    const { body } = encryptPush(JSON.stringify({ body: 'el contenido del mensaje' }), sub);
    expect(body.includes(Buffer.from('el contenido del mensaje'))).toBe(false);
  });
  it('una byte cambiada rompe la etiqueta y el navegador no abre nada', async () => {
    const sub = browserSubscription();
    const { body } = encryptPush('contenido', sub);
    body[body.length - 1] ^= 0xff;
    await expect(abreElNavegador(body, sub.jwk, sub.auth)).rejects.toThrow();
  });
  it('dos envíos del mismo texto no producen el mismo sobre', () => {
    const sub = browserSubscription();
    expect(encryptPush('igual', sub).body.equals(encryptPush('igual', sub).body)).toBe(false);
  });
});

describe('EH · el ejemplo del RFC 8291', () => {
  const jwk = (() => {
    const raw = fromUrl(VECTOR.uaPublic);
    return { x: toUrl(raw.subarray(1, 33)), y: toUrl(raw.subarray(33, 65)), d: VECTOR.uaPrivate };
  })();
  const llaveDelServidor = createPrivateKey({
    key: { kty: 'EC', crv: 'P-256', x: toUrl(fromUrl(VECTOR.asPublic).subarray(1, 33)), y: toUrl(fromUrl(VECTOR.asPublic).subarray(33, 65)), d: VECTOR.asPrivate } as never,
    format: 'jwk',
  });

  it('el vector del §5 y del anexo A sale byte a byte', () => {
    const { body } = encryptPush(VECTOR.texto, { p256dh: VECTOR.uaPublic, auth: VECTOR.auth }, fromUrl(VECTOR.sal), llaveDelServidor);
    expect(body.length).toBe(144);
    expect(toUrl(body), 'el sobre no es el que imprime el RFC').toBe(VECTOR.sobre);
  });
  it('la clave del servidor viaja en la cabecera tal como la publica el aparato', () => {
    const { body, serverPublic } = encryptPush(VECTOR.texto, { p256dh: VECTOR.uaPublic, auth: VECTOR.auth }, fromUrl(VECTOR.sal), llaveDelServidor);
    expect(serverPublic).toBe(VECTOR.asPublic);
    expect(toUrl(body.subarray(21, 21 + body[20]))).toBe(VECTOR.asPublic);
    expect(body.readUInt32BE(16)).toBe(4096);
  });
  it('el navegador del vector lo abre y saca la frase del RFC', async () => {
    const { body } = encryptPush(VECTOR.texto, { p256dh: VECTOR.uaPublic, auth: VECTOR.auth }, fromUrl(VECTOR.sal), llaveDelServidor);
    expect(await abreElNavegador(body, jwk, VECTOR.auth)).toBe(VECTOR.texto);
  });
  it('con otra sal el mismo texto sale otro sobre, y el navegador lo sigue abriendo', async () => {
    const sub = { p256dh: VECTOR.uaPublic, auth: VECTOR.auth };
    const primero = encryptPush(VECTOR.texto, sub, undefined, llaveDelServidor);
    expect(primero.body.equals(Buffer.from(encryptPush(VECTOR.texto, sub, undefined, llaveDelServidor).body))).toBe(false);
    expect(await abreElNavegador(primero.body, jwk, VECTOR.auth)).toBe(VECTOR.texto);
  });
});

describe('EH · la identidad VAPID', () => {
  it('la firma se verifica con la clave pública y caduca', async () => {
    const keys = await loadVapid(dir);
    expect(keys).not.toBeNull();
    const identity = vapidIdentity(
      (JSON.parse(await readFile(join(dir, 'vapid.json'), 'utf8')) as { privatePem: string }).privatePem,
      keys!.publicPem,
    );
    const token = identity.sign('https://push.example/p/abc', Date.now());
    expect(verifyVapidJwt(token, keys!.publicPem)).toBe(true);
    expect(verifyVapidJwt(`${token}x`, keys!.publicPem)).toBe(false);
    expect(verifyVapidJwt(identity.sign('https://push.example/p/abc', Date.now() - 2 * 24 * 3600 * 1000), keys!.publicPem)).toBe(false);
  });
  it('el `aud` es el origen del servicio, no cualquier cosa', async () => {
    const keys = await loadVapid(dir);
    const token = keys!.identity.sign('https://push.example/p/abc', Date.now());
    const claims = JSON.parse(Buffer.from(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
    expect(claims).toMatchObject({ aud: 'https://push.example' });
    expect(claims.sub).toBe('https://wrgram.webrom.cc/');
  });
  it('la clave pública son 65 bytes sin comprimir, en base64url', async () => {
    const keys = await loadVapid(dir);
    expect(keys!.identity.publicKey).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(Buffer.from(keys!.identity.publicKey.replace(/-/g, '+').replace(/_/g, '/'), 'base64').length).toBe(65);
    expect(keys!.identity.publicKey.length).toBe(87); // 65 bytes sin `padding`: lo que el navegador mete en `applicationServerKey`.
  });
  it('el par se guarda una vez y se relee: la suscripción del navegador no se queda ciega', async () => {
    const first = await loadVapid(dir);
    const second = await loadVapid(dir);
    expect(second!.identity.publicKey).toBe(first!.identity.publicKey);
    const stat = await readFile(join(dir, 'vapid.json'), 'utf8');
    expect(stat).toContain('privatePem');
  });
  it('un archivo de claves roto se vuelve a generar, no rompe el arranque', async () => {
    await writeFile(join(dir, 'vapid.json'), '{', { mode: 0o600 });
    const keys = await loadVapid(dir);
    expect(keys!.identity.publicKey.length).toBeGreaterThan(40);
  });
});

describe('EH · el retrato de `notifications.status`', () => {
  it('sin identidad de servidor lo dice con la frase del proveedor ausente', async () => {
    // `ShellActivity.java:72` con `BuildConfig.FCM_CONFIGURED` a falso: no hay registro que ofrecer. Aquí se
    // simula el disco que no deja escribir el par, que es la única forma de que `configured` sea `false`.
    await writeFile(join(dir, 'bloqueado'), '', { mode: 0o600 });
    const hueso = new WebPushManager(join(dir, 'bloqueado', 'push.json'));
    await hueso.ready();
    expect(hueso.keysConfigured).toBe(false);
    expect(hueso.status().configured).toBe(false);
    expect(hueso.status().missing).toBe(PUSH_NO_SERVER);
    expect(hueso.status().publicKey).toBe('');
  });
  it('los siete campos de `PushNotifications.java:23` están, con la clave pública que Android lleva compilada', async () => {
    const status = (await nuevo()).status();
    expect(Object.keys(status).sort()).toEqual(['configured', 'enabled', 'missing', 'permission', 'provider', 'publicKey', 'registered', 'status']);
  });
  it('el permiso del navegador manda en `permission` y en la frase que falta', async () => {
    const manager = await nuevo();
    expect(manager.status({ permission: 'denied' }).missing).toBe(PUSH_DENIED);
    expect(manager.status({ permission: 'denied' }).permission).toBe(false);
    expect(manager.status({ permission: 'granted', supported: false }).missing).toBe(PUSH_NO_BROWSER);
    expect(manager.status({ permission: 'unsupported', supported: false }).missing).toBe(PUSH_NO_BROWSER);
    expect(manager.status({ permission: 'granted', supported: true }).missing).toBe('');
  });
  it('una palabra del visitante no le cambia el retrato', async () => {
    const manager = await nuevo();
    manager.status({ permission: 'granted' });
    expect(manager.status({ permission: 42, supported: 'sí' } as Record<string, unknown>).permission).toBe(true);
  });
});

async function nuevo() {
  // El viaje real se corta aquí: la criba mira el sobre en `deliveries`, no la red del miniPC.
  const manager = newManager({ fetchImpl: async () => ({ status: 201 }) });
  await manager.ready();
  return manager;
}

describe('EH · activar y desactivar', () => {
  it('sin suscripción la orden se niega con la frase del permiso', async () => {
    const manager = await nuevo();
    await expect(manager.enable({ permission: 'granted' })).rejects.toThrow(PUSH_DENIED);
  });
  it('con una suscripción torcida se niega con la suya', async () => {
    const manager = await nuevo();
    await expect(manager.enable({ subscription: { endpoint: 'https://push.example/p/1', keys: {} }, permission: 'granted' })).rejects.toThrow(PUSH_BAD_SUB);
  });
  it('el permiso no concedido no escribe nada, aunque traiga suscripción', async () => {
    const manager = await nuevo();
    const sub = browserSubscription();
    await expect(manager.enable({ ...lista(sub), permission: 'default' })).rejects.toThrow(PUSH_DENIED);
    expect(manager.subscriptionCount).toBe(0);
  });
  it('activar guarda, persiste y confirma el registro', async () => {
    const manager = await nuevo();
    const sub = browserSubscription();
    expect(await manager.enable(lista(sub))).toBe(true);
    expect(manager.status().enabled).toBe(true);
    expect(manager.status().registered).toBe(true);
    expect(manager.status().status).toBe(PUSH_CONFIRMED);
    const otro = await nuevo();
    expect(otro.subscriptionCount).toBe(1);
    expect(otro.status().enabled).toBe(true);
  });
  it('la misma ventana registrada no duplica la suscripción', async () => {
    const manager = await nuevo();
    const sub = browserSubscription();
    await manager.enable(lista(sub));
    await manager.enable(lista(sub));
    expect(manager.subscriptionCount).toBe(1);
  });
  it('ocho ventanas es el techo, como el de las pilas de `TdSession.java:675`', async () => {
    const manager = await nuevo();
    for (let index = 0; index < 11; index += 1) await manager.enable(lista(browserSubscription(`push${index}.example`)));
    expect(manager.subscriptionCount).toBe(8);
  });
  it('desactivar avisa al servicio con DELETE, como el token vacío de `:25`', async () => {
    const viaja = vi.fn(async (_url: string, _init: Record<string, unknown>) => ({ status: 204 }));
    const manager = newManager({ fetchImpl: viaja });
    await manager.ready();
    const sub = browserSubscription();
    await manager.enable(lista(sub));
    await manager.disable({ endpoint: sub.endpoint });
    expect(manager.subscriptionCount).toBe(0);
    expect(manager.status().enabled).toBe(false);
    expect(manager.status().status).toBe(PUSH_PENDING);
    expect(viaja.mock.calls.some(([url, init]) => url === sub.endpoint && (init as { method: string }).method === 'DELETE')).toBe(true);
  });
  it('quitar una ventana deja las demás registradas', async () => {
    const manager = await nuevo();
    const a = browserSubscription('uno.example'), b = browserSubscription('dos.example');
    await manager.enable(lista(a));
    await manager.enable(lista(b));
    await manager.disable({ endpoint: a.endpoint });
    expect(manager.subscriptionCount).toBe(1);
    expect(manager.status().enabled).toBe(true);
  });
  it('cerrar sesión suelta todas las ventanas, como el muro de `NativeBridge.java:533`', async () => {
    const viaja = vi.fn(async () => ({ status: 204 }));
    const manager = newManager({ fetchImpl: viaja });
    await manager.ready();
    await manager.enable(lista(browserSubscription()));
    await manager.unregister();
    expect(manager.subscriptionCount).toBe(0);
    expect(viaja).toHaveBeenCalledTimes(1);
  });
});

describe('EH · el aviso de TDLib sale por la red', () => {
  const lote = (over: Record<string, unknown> = {}) => ({
    _: 'updateNotificationGroup', notification_group_id: 7, chat_id: -1002, total_count: 3,
    notification_sound_id: '12', notification_settings_chat_id: -1002,
    added_notifications: [{ id: 55, type: { _: 'notificationTypeNewMessage', message: { id: 991, chat_id: -1002 } } }],
    ...over,
  });

  it('un lote nuevo viaja cifrado y con lo que enseña Android', async () => {
    const manager = await nuevo();
    const sub = browserSubscription();
    await manager.enable(lista(sub));
    manager.onNotificationGroup(lote());
    await esperar();
    expect(manager.deliveries).toHaveLength(1);
    const envio = manager.deliveries[0];
    expect(envio.method).toBe('POST');
    expect(envio.ttl).toBe('3600');
    expect(envio.encoding).toBe('aes128gcm');
    expect(envio.endpoint).toBe(sub.endpoint);
    const abierto = JSON.parse(await abreElNavegador(envio.body, sub.jwk, sub.auth)) as Record<string, unknown>;
    expect(abierto).toEqual({
      action: 'message', chatId: '-1002', count: 3, message: '991', silent: false,
      tag: 'wrgram-chat--1002', title: PUSH_TITLE, body: PUSH_BODY,
    });
    expect(JSON.stringify(abierto)).not.toContain('el contenido');
  });
  it('el `authorization` es VAPID y su firma cuadra con la clave pública', async () => {
    const manager = await nuevo();
    await manager.enable(lista(browserSubscription()));
    const keys = await loadVapid(dir);
    manager.onNotificationGroup(lote());
    await esperar();
    const token = manager.deliveries[0].auth.replace('vapid t=', '').split(',k=')[0];
    expect(verifyVapidJwt(token, keys!.publicPem)).toBe(true);
    expect(manager.deliveries[0].auth).toContain(`k=${keys!.identity.publicKey}`);
  });
  it('el sonido cero baja al canal mudo', async () => {
    const manager = await nuevo();
    await manager.enable(lista(browserSubscription()));
    manager.onNotificationGroup(lote({ notification_sound_id: '0' }));
    await esperar();
    expect(manager.deliveries[0].payload.silent).toBe(true);
  });
  it('sin bulto que mostrar se retira la fila, como el `cancel(tag)` de `:39`', async () => {
    const manager = await nuevo();
    await manager.enable(lista(browserSubscription()));
    manager.onNotificationGroup(lote({ total_count: 0 }));
    await esperar();
    expect(manager.deliveries[0].payload.action).toBe('clear');
    expect(manager.deliveries[0].payload.body).toBeUndefined();
  });
  it('un chat silenciado a mano no avisa: `ChatNotificationPolicy.explicitlyMuted`', async () => {
    const manager = newManager({}, { muted: () => true });
    await manager.ready();
    await manager.enable(lista(browserSubscription()));
    manager.onNotificationGroup(lote());
    await esperar();
    expect(manager.deliveries[0].payload.action).toBe('clear');
  });
  it('con el push apagado no sale nada, ni con aviso nuevo', async () => {
    const manager = await nuevo();
    await manager.enable(lista(browserSubscription()));
    await manager.disable({});
    manager.onNotificationGroup(lote());
    await esperar();
    expect(manager.deliveries).toHaveLength(0);
  });
  it('sin suscripción tampoco: `PushNotifications.java:39` no tiene a quién escribirle', async () => {
    const manager = await nuevo();
    manager.onNotificationGroup(lote());
    await esperar();
    expect(manager.deliveries).toHaveLength(0);
  });
  it('el muro de edad corta el aviso, como `ageAccess().allowed()` de `:39`', async () => {
    const manager = newManager({}, { ageAllowed: () => false });
    await manager.ready();
    await manager.enable(lista(browserSubscription()));
    manager.onNotificationGroup(lote());
    await esperar();
    expect(manager.deliveries).toHaveLength(0);
  });
  it('un chat sin número no viaja', async () => {
    const manager = await nuevo();
    await manager.enable(lista(browserSubscription()));
    manager.onNotificationGroup(lote({ chat_id: '' }));
    manager.onNotificationGroup(lote({ chat_id: { fake: true } }));
    await esperar();
    expect(manager.deliveries).toHaveLength(0);
  });
  it('dos lotes seguidos del mismo chat salen como uno, con el número del último', async () => {
    const manager = await nuevo();
    await manager.enable(lista(browserSubscription()));
    manager.onNotificationGroup(lote({ total_count: 3 }));
    manager.onNotificationGroup(lote({ total_count: 9 }));
    await esperar();
    expect(manager.deliveries).toHaveLength(1);
    manager.flush();
    await esperar();
    expect(manager.deliveries).toHaveLength(2);
    expect(manager.deliveries[1].payload.count).toBe(9);
  });
  it('chats distintos no se pisan la ventana de reenvío', async () => {
    const manager = await nuevo();
    await manager.enable(lista(browserSubscription()));
    manager.onNotificationGroup(lote({ chat_id: -1002 }));
    manager.onNotificationGroup(lote({ chat_id: -1003 }));
    await esperar();
    expect(manager.deliveries).toHaveLength(2);
    expect(new Set(manager.deliveries.map(row => row.payload.chatId))).toEqual(new Set(['-1002', '-1003']));
  });
  it('viaja a todas las ventanas registradas', async () => {
    const manager = await nuevo();
    await manager.enable(lista(browserSubscription('uno.example')));
    await manager.enable(lista(browserSubscription('dos.example')));
    manager.onNotificationGroup(lote());
    await esperarSobres(manager, 2);
    expect(manager.deliveries).toHaveLength(2);
  });
  it('el servicio diciendo 410 quita la ventana y apaga el retrato', async () => {
    const manager = newManager({ fetchImpl: async () => ({ status: 410 }) });
    await manager.ready();
    await manager.enable(lista(browserSubscription()));
    await manager.onNotificationGroup(lote());
    expect(manager.subscriptionCount).toBe(0);
    expect(manager.status().enabled).toBe(false);
    expect(manager.status().registered).toBe(false);
    const recargado = await nuevo();
    expect(recargado.subscriptionCount).toBe(0);
  });
  it('un 500 no borra la ventana: mañana puede llegar', async () => {
    const manager = newManager({ fetchImpl: async () => ({ status: 500 }) });
    await manager.ready();
    const sub = browserSubscription();
    await manager.enable(lista(sub));
    await manager.onNotificationGroup(lote());
    expect(manager.pushes).toBe(1);
    expect(manager.subscriptionCount).toBe(1);
  });
  it('una red que revienta no tira el aviso ni el proceso', async () => {
    const manager = newManager({ fetchImpl: async () => { throw new Error('sin red'); } });
    await manager.ready();
    await manager.enable(lista(browserSubscription()));
    await expect(manager.onNotificationGroup(lote())).resolves.toBeUndefined();
    expect(manager.pushes).toBe(1);
    expect(manager.subscriptionCount).toBe(1);
  });
});

function esperar(): Promise<void> { return new Promise(resolve => setTimeout(resolve, 5)); }

/** El viaje es asíncrono por dentro: se espera a que salgan los `n` sobres, o se planta a los dos segundos. */
async function esperarSobres(manager: WebPushManager, n: number): Promise<void> {
  for (let intento = 0; intento < 400 && manager.deliveries.length < n; intento += 1) await esperar();
}
