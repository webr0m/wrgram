import type { TdValue } from './web-text';

/**
 * El router de enlaces de Telegram del puente web. En Android esa ruta vive en `NativeBridge.java:891-908`:
 * `BridgePolicy.text(params,"url",2048)` acota el largo, `TelegramLinks.normalize` decide si la dirección es de
 * Telegram, `GetInternalLinkType` dice qué forma tiene y cada brazo abre o escribe lo suyo. Aquí están las mismas
 * decisiones, que son las que la pantalla no puede tomar sola: la interfaz ya habla el contrato
 * `TelegramLinkResult` (`apps/mobile-ui/src/contract.ts:5`) y lo único que le faltaba era alguien que lo produjera.
 *
 * Lo que no se copia son los cuadros de diálogo nativos: la invitación y el arranque de un bot se confirman en la
 * pantalla (`invite_preview` / `bot_preview`) y el puente vuelve a recibir la orden con `confirmed`, el camino que
 * ya tomó Windows en `DesktopInviteLinks.cs` cuando no había ventana nativa.
 */

/** `BridgePolicy.text(params,"url",2048)` de `NativeBridge.java:891` y el `maximum` del campo de la pantalla. */
export const LINK_URL = 2048;
/** `TelegramLinks.java:22`: la ruta y la consulta se miden por separado y ninguna pasa de 1024. */
export const LINK_PATH = 1024;
/** `NativeSnapshot.limit(info.title,120)` del cuadro de invitación (`NativeBridge.java:951`). */
export const LINK_TITLE = 120;
/** `NativeSnapshot.limit(chat.title,180)` del chat de impulsos (`NativeBridge.java:992`). */
export const LINK_BOOST_TITLE = 180;
/** `BoostsPolicy.boostUrl:135`: por encima de 512 el enlace ya no es un enlace de impulso. */
export const LINK_BOOST_URL = 512;
/** `TelegramLinks.java:24`: fuera de estos tres hosts solo `tg://` llega al router. */
export const LINK_HOSTS = ['t.me', 'telegram.me', 'telegram.dog'];
/** El nombre de un pack de stickers: letras, dígitos y guion bajo. `SearchStickerSet` no admite otra cosa. */
export const LINK_STICKER = /^[a-z0-9_]{1,64}$/i;

export const LINK_NOT_TELEGRAM = 'Solo se admiten enlaces de Telegram (t.me, telegram.me, telegram.dog o tg://).';
export const LINK_STALE = 'La cuenta cambió. Vuelve a intentarlo.';
/** Con esta frase Android cierra todo brazo que no tiene: no escribe y no se lava las manos hacia el sistema. */
export const LINK_UNSUPPORTED = 'Este enlace de Telegram no se puede abrir dentro de WRGram en esta versión. No se abrirá Telegram oficial.';
export const LINK_UNPAID = 'Este enlace requiere un token de pago y no se abrirá desde aquí.';
export const LINK_DRAFT = 'Este enlace incluye un borrador. Ábrelo desde el selector de chats para revisarlo antes de enviarlo.';
export const LINK_BAD_USER = 'El enlace no contiene un usuario válido.';
export const LINK_BAD_BOT = 'El enlace no contiene un bot válido.';
export const LINK_NOT_BOT = 'El enlace no apunta a un bot.';
export const LINK_BAD_MESSAGE = 'El enlace de mensaje no es válido.';
export const LINK_NO_MESSAGE = 'No se encontró el mensaje o no tienes acceso a esa conversación.';
export const LINK_BAD_STORY = 'El enlace no contiene una historia válida.';
export const LINK_BAD_STICKER = 'El enlace no contiene un pack de stickers válido.';
export const LINK_BAD_BOOST = 'El enlace de impulso no es válido.';
export const LINK_NO_BOOST = 'Ese enlace de impulso no apunta a un chat accesible desde tu cuenta.';
export const LINK_NOT_SUPER = 'Los impulsos solo existen en supergrupos y canales.';
/** `DesktopInviteLinks.Paid`, dicho en primera persona de la web: aquí tampoco hay formulario de Stars. */
export const LINK_PAID = 'Esta invitación cobra una suscripción con Telegram Stars y WRGram en la web no pasa por ese cobro. Ábrela desde la app de Android para suscribirte.';
export const LINK_UNKNOWN = 'Telegram devolvió un resultado que WRGram no sabe interpretar. No se dio por hecho que entraste.';

/** `TelegramLinks.normalize`: la forma canónica del enlace, o cadena vacía cuando no es de Telegram. */
export function normalizeTelegramLink(raw: unknown): string {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value || value.length > LINK_URL) return '';
  // `new URI(value)` de Java rechaza los espacios, los caracteres de control y los acentos sueltos, y perdona solo
  // los `%` que abren un escape de dos dígitos hexadecimales. Con un hueco o un escape roto en medio, TDLib leería
  // otra dirección que la que la persona escribió.
  if (/[^\x21-\x7e]|%/.test(value.replace(/%[0-9A-Fa-f]{2}/g, '..'))) return '';
  const shape = /^([A-Za-z][A-Za-z0-9+\-.]*):\/\/([^/?#]*)([^?#]*)(?:\?([^#]*))?(?:#.*)?$/.exec(value);
  if (!shape) return '';
  const scheme = shape[1].toLowerCase(), host = shape[2].toLowerCase(), path = shape[3], query = shape[4] ?? '';
  // `uri.getRawUserInfo()!=null || uri.getPort()!=-1` (`TelegramLinks.java:19`): un `usuario@` o un `:8443`
  // escritos a mano dejan de ser un enlace de Telegram. Un `tg://[::1]/…` cae con él; ningún host de Telegram es
  // una dirección literal, así que no hay IPv6 que rescatar.
  if (!host || host.includes('@') || host.includes(':')) return '';
  if (path.length > LINK_PATH || query.length > LINK_PATH) return '';
  const tail = `${path}${query ? `?${query}` : ''}`;
  if (scheme === 'tg') return `tg://${host}${tail}`;
  if (scheme !== 'https' || !LINK_HOSTS.includes(host)) return '';
  return `https://${host}${tail}`;
}

/** `[A-Za-z0-9_]{3,32}` de `openPublicChat`, `openBotLink` y `openStoryLink` (`NativeBridge.java:897/959/986`). */
export function linkUsername(value: unknown): string {
  const name = typeof value === 'string' ? value : '';
  return /^[A-Za-z0-9_]{3,32}$/.test(name) ? name : '';
}

/** `NativeSnapshot.limit` (`NativeSnapshot.java:552`): corta y deja los puntos suspensivos. */
export function linkLimit(value: unknown, maximum: number): string {
  const text = typeof value === 'string' ? value : '';
  return text.length > maximum ? `${text.slice(0, maximum)}…` : text;
}

/** Android no confirma una invitación sin nombre: el diálogo diría «¿Unirte a ?». `NativeBridge.java:951`. */
export function linkTitle(value: unknown, maximum = LINK_TITLE): string {
  const title = String(value ?? '').trim();
  return linkLimit(title || 'este chat', maximum);
}

/** `internalLinkTypeChatInvite.invite_link`: TDLib ya normalizó la dirección; sigue siendo una cadena opaca. */
export function linkInvite(value: unknown): string {
  const invite = typeof value === 'string' ? value.trim() : '';
  return invite && invite.length <= LINK_PATH ? invite : '';
}

/** `BoostsPolicy.boostUrl:132-138` resumido en una negativa, como hace `openBoostLink` al catching. */
export function linkBoostUrl(value: unknown): string {
  const url = typeof value === 'string' ? value.trim() : '';
  if (!url || url.length > LINK_BOOST_URL) return '';
  return url.startsWith('https://') || url.startsWith('http://') ? url : '';
}

/** El nombre que se le pide a `searchStickerSet`, no la dirección que escribió alguien. */
export function linkStickerName(value: unknown): string {
  const name = typeof value === 'string' ? value.trim() : '';
  return LINK_STICKER.test(name) ? name : '';
}

/** `DesktopInviteLinks.Preview`: mismas claves para que un enlace y un botón no puedan decir cosas distintas. */
export function linkInvitePreview(info: TdValue): { action: string; title: string; members: number; approval: boolean } {
  const members = Number.isSafeInteger(info.member_count) && Number(info.member_count) > 0 ? Number(info.member_count) : 0;
  return { action: 'invite_preview', title: linkTitle(info.title), members, approval: info.creates_join_request === true };
}

/** Un enlace de pago se niega antes de prometer el ingreso: la web no tiene `SendPaymentForm` de Stars. */
export function linkPaid(info: TdValue): boolean {
  const subscription = info.subscription_info;
  return !!subscription && subscription.can_reuse !== true;
}

export type WebJoinOutcome =
  | { kind: 'joined'; chat: string }
  | { kind: 'request' }
  | { kind: 'declined' }
  | { kind: 'guard'; bot: string }
  | { kind: 'unknown' };

/** `ChatMembership.state` y `ChatMembership.guardBot` (`ChatMembership.java:37-50`) sobre el resultado de escribir. */
export function linkJoinOutcome(result: TdValue | undefined): WebJoinOutcome {
  switch (String(result?._ ?? '')) {
    case 'chatJoinResultSuccess': return { kind: 'joined', chat: String(result?.chat_id ?? '0') };
    case 'chatJoinResultRequestSent': return { kind: 'request' };
    case 'chatJoinResultDeclined': return { kind: 'declined' };
    case 'chatJoinResultGuardBotApprovalRequired': return { kind: 'guard', bot: String(result?.bot_user_id ?? '0') };
    default: return { kind: 'unknown' };
  }
}

/**
 * Qué brazo sabe resolver cada `internalLinkType*` que Android despacha (`handleTelegramLink`, `:895-907`). Todo
 * lo demás —regalo, fondo, tema, proxy, videollamada, mini app, OAuth— cae en la negativa de la versión.
 */
export const LINK_ARMS: Record<string, string> = {
  internalLinkTypePublicChat: 'chat',
  internalLinkTypeBotStart: 'bot',
  internalLinkTypeRequestManagedBot: 'managed',
  internalLinkTypeChatInvite: 'invite',
  internalLinkTypeMessage: 'message',
  internalLinkTypeStory: 'story',
  internalLinkTypeStickerSet: 'sticker',
  internalLinkTypeSettings: 'settings',
  internalLinkTypeSavedMessages: 'saved',
  internalLinkTypeSearch: 'search',
  internalLinkTypeChatBoost: 'boost',
};

export function linkArm(type: TdValue | undefined): string {
  return LINK_ARMS[String(type?._ ?? '')] ?? '';
}
