import { TelegramGatewayError } from './tdlib';
import type { TdlibSession } from './tdlib';
import { normalizeEmail, normalizePhone, requireCode, requireEmailCode, requirePassword } from './login-credentials'; import { AGE_ALLOWED_METHODS, AGE_LINKS, AGE_REFUSALS, accessCountries, ageGranted } from './web-access';

export type RpcErrorName = 'metodo_no_implementado' | 'sin_sesion' | 'parametro_invalido';

export class RpcError extends Error {
  constructor(readonly name: RpcErrorName, message: string, readonly statusCode = 400) { super(message); }
}

export const WEB_METHODS = [
  'call.capabilities','call.accept','call.state','call.signal','call.end','call.ping',
  'state', 'chats.list', 'chats.more', 'chats.search', 'chat.open',
  'history.older', 'history.refresh', 'chat.read', 'send.text', 'typing', 'authenticate', 'chat.close', 'chat.saved', 'chat.find', 'chat.secret', 'chat.pin', 'chat.mute', 'chat.archive', 'chat.unread', 'chat.defaultSilent', 'chat.translatable', 'chat.autotranslate', 'chat.username', 'chat.username.set', 'chat.info', 'chat.info.set', 'chat.autoDelete', 'chat.autoDelete.set', 'chat.profile', 'contacts.list', 'contacts.search', 'contacts.open', 'contacts.remove', 'profile.peer', 'profile.contact', 'profile.sender', 'profile.block', 'account.profile', 'account.name', 'account.bio', 'account.username', 'account.sessions', 'account.session.revoke', 'message.properties', 'message.edit', 'message.edit.caption', 'message.delete', 'messages.delete', 'message.pin', 'message.forward', 'messages.forward', 'message.react', 'message.react.custom', 'message.link', 'message.location.open', 'location.live.stop', 'location.live.start', 'message.story.open', 'message.translate', 'message.transcribe', 'message.transcribe.rate', 'calls.list', 'call.open', 'chat.pinned', 'pinned.list', 'messages.search', 'messages.search.more', 'draft.set', 'history.byDate', 'privacy.autoDelete', 'privacy.autoDelete.set', 'media.load', 'message.copy', 'password.state', 'password.set', 'scheduled.list', 'scheduled.delete', 'scheduled.reschedule', 'scheduled.sendNow', 'notes.read', 'notes.write', 'notes.clear', 'privacy.get', 'privacy.set', 'privacy.blocked', 'privacy.unblock', 'storage.status', 'storage.optimize', 'storage.details', 'customEmoji.get', 'customEmoji.search', 'emojiStatus.options', 'emojiStatus.set', 'emojiPacks.list', 'emojiPacks.get', 'stickers.installed', 'stickers.get', 'stickers.search', 'stickers.install', 'chat.safety', 'chat.safety.dismiss', 'profile.related', 'message.react.paid', 'checklist.send', 'checklist.add', 'checklist.edit', 'checklist.toggle', 'search.filters.list', 'search.filters.save', 'search.filters.delete', 'proxy.list', 'proxy.add', 'proxy.ping', 'proxy.enable', 'proxy.disable', 'proxy.remove', 'backgrounds.list', 'background.set', 'message.readDate', 'message.viewers', 'thread.load', 'chat.invite', 'chat.invitelinks', 'chat.requests', 'chat.request.answer', 'chat.folderCount', 'chat.senders.get', 'chat.senders.set', 'chat.transfer.check', 'chat.transfer', 'chat.subscription.create', 'chat.paidMessages.get', 'chat.paidMessages.set', 'chat.stories', 'chat.boost.status', 'chat.boost.apply', 'chat.boost.features', 'chat.boost.link', 'chat.boost.slots', 'chat.boost.level', 'chat.folderTags', 'contacts.import', 'notify.scopes', 'notify.scope.save', 'message.album', 'history.newer', 'forum.topics', 'forum.create', 'forum.rename', 'forum.closed', 'forum.delete', 'forum.pin', 'forum.order', 'forum.open', 'forum.close', 'poll.voters', 'poll.answer', 'poll.stop', 'premium.features', 'premium.limit', 'premium.state', 'premium.gift.check', 'premium.gift.apply', 'premium.gift.options', 'premium.stickers', 'gifts.canSend', 'gifts.catalog', 'gifts.options', 'gifts.received', 'gifts.pin', 'gifts.save', 'gifts.sell', 'gifts.delete', 'gifts.upgrade', 'gifts.transfer', 'gifts.send', 'gifts.upgrade.preview', 'stars.options', 'stars.revenue', 'stars.subscriptions', 'stars.transactions', 'stars.withdraw', 'stars.paidMessageRevenue', 'story.interactions', 'story.open', 'story.delete', 'story.create.photo', 'story.create.video', 'story.close', 'story.react', 'story.reactions', 'business.location', 'business.quick.list', 'business.quick.messages', 'business.quick.add', 'business.quick.edit', 'business.quick.name', 'business.quick.delete', 'business.quick.send', 'groups.create', 'groups.createSuper', 'groups.members', 'groups.members.page', 'groups.members.basic', 'groups.member.add', 'groups.member.ban', 'groups.member.restrict', 'groups.member.promote', 'groups.member.demote', 'groups.member.unban', 'groups.permissions.get', 'groups.permissions.set', 'groups.events', 'groups.add.info', 'groups.stats', 'chat.bot.owned', 'chat.bot.defaults', 'chat.bot.add', 'chat.bot.remove', 'business.links.list', 'business.links.save', 'business.links.delete', 'business.bot.get', 'business.bot.set', 'business.bot.delete', 'business.bot.pause', 'business.bot.remove', 'business.greeting', 'business.away', 'business.hours', 'business.start', 'story.edit.caption', 'story.profile.toggle', 'story.albums.create', 'story.albums.delete', 'story.albums.list', 'story.albums.stories', 'story.albums.add', 'story.albums.remove', 'story.albums.order', 'story.albums.story.order', 'story.albums.rename', 'message.edit.media', 'folders.list', 'folders.get', 'folders.save', 'folders.delete', 'folders.link', 'folders.join', 'folders.links.list', 'folders.links.edit', 'folders.links.delete', 'attachment.discard', 'send.attachment', 'send.album', 'poll.send', 'share.contact', 'share.location', 'send.paidMedia', 'account.photo.pick', 'account.photo.delete', 'chat.photo.pick', 'chat.photo.delete', 'saved.sources', 'saved.history', 'saved.search', 'saved.tags', 'saved.tag.label', 'saved.topics.pin', 'gallery.list', 'bot.commands', 'bot.button', 'bot.inline.query', 'bot.inline.more', 'bot.inline.choose', 'bot.inline.cancel', 'bot.inline.send', 'bot.status', 'bot.forget', 'bot.father', 'bot.save', 'bot.publish.available', 'bot.posts', 'bot.publish', 'bot.edit', 'bot.delete', 'bot.pin', 'bot.unpin', 'sponsored.view', 'sponsored.open', 'sponsored.retry', 'sponsored.report', 'sponsored.settings', 'sponsored.settings.set', 'chat.report', 'message.report', 'telegram.link', 'auth.register', 'auth.recover.request', 'auth.recover.reset', 'auth.resend', 'authenticate.qr',
  'chat.invitelink.create', 'chat.invitelink.edit', 'chat.invitelink.revoke', 'chat.join', 'chat.leave', 'message.retry', 'message.unsent.delete', 'feed.channels',
  'contacts.add', 'password.email.set', 'password.email.check', 'password.email.resend', 'password.email.cancel', 'media.text', 'media.archive', 'media.retry', 'downloads.status', 'downloads.pause', 'downloads.queue', 'downloads.item.pause', 'downloads.item.cancel', 'downloads.item.remove', 'downloads.item.add', 'downloads.presets', 'downloads.rules', 'downloads.rules.set', 'error.clear', 'retry', 'catalog', 'send.catalog', 'apps.list', 'apps.profile', 'apps.chat', 'apps.open', 'bot.menu.open', 'access.countries', 'access.declare', 'access.terms', 'access.privacy', 'account.phone.change', 'account.phone.check', 'account.phone.resend', 'message.emoji.play', 'storage.settings', 'stars.subscription.cancel', 'stars.subscription.resume', 'stars.subscription.reuse', 'stars.ads.url', 'payments.stars.prepare', 'payments.stars.confirm', 'payments.stars.cancel', 'notifications.status', 'notifications.enable', 'notifications.disable', 'share.import', ] as const;

// La interfaz dispara estos cinco en cuanto `native` es verdadero, sin preguntar la plataforma: son el
// almacenamiento de preferencias del sistema Android y en la web no hay nada que leer. Rechazarlos sí
// llegaría al usuario: `run` captura y llama a `report` (App.tsx:230 → :175), que pinta un toast con el
// texto del error, y Ajustes los lanza cuatro del tirón al abrir (SettingsPage.tsx:169). Con `null` los
// tragan las guardas que la propia interfaz ya tiene —`value&&setAccounts(value)` (App.tsx:1597,
// SettingsPage.tsx:168, ShareInboxPanel.tsx:27), `tabs??[]` (App.tsx:204), `if(!saved) return false`
// (App.tsx:815)— y `composer.focus` ni se comprueba (RichComposer.tsx:228). `downloads.status` ya no está aquí: sus cuatro cifras las da Telegram con `UpdateFileDownloads` (`TdSession.java:313`), así que la web las lee. `notifications.status` tampoco, desde la ronda EH: su retrato lo guarda el gateway (`web-push.ts`) y el navegador le añade lo suyo. `ads.banner`, `ads.privacy`, `ads.rewarded` y `ads.status` llegan con la superficie de AdMob: en la web no hay SDK que consultar, así que el `null` deja la sección de Ajustes sin interruptor, sin vínculo de revocación y con la llamada recompensada caída por su guarda (`native` es falso antes de preguntar).
export const HOST_ONLY_METHODS = ['accounts.list', 'ads.banner', 'ads.privacy', 'ads.rewarded', 'ads.status', 'composer.focus', 'contacts.sync.status', 'inbox.tabs', 'inbox.tabs.set'] as const;

const IMPLEMENTED = new Set<string>(WEB_METHODS);
const HOST_ONLY = new Set<string>(HOST_ONLY_METHODS);

function text(params: Record<string, unknown>, key: string, max: number): string {
  const value = typeof params[key] === 'string' ? params[key] as string : '';
  if (!value.trim()) throw new RpcError('parametro_invalido', `Falta «${key}».`, 400);
  if (value.length > max) throw new RpcError('parametro_invalido', `«${key}» supera los ${max} caracteres.`, 400);
  return value;
}

function rawChatId(params: Record<string, unknown>): string {
  return typeof params.chatId === 'string' ? params.chatId : typeof params.id === 'string' ? params.id : '';
}

function chatId(params: Record<string, unknown>): string {
  const value = rawChatId(params);
  if (!/^-?\d{1,20}$/.test(value)) throw new RpcError('parametro_invalido', 'Conversación no válida.', 400);
  return value;
}

/**
 * Las llamadas que salen de la interfaz sin chat explícito (el botón de bajar llama `chat.read` vacío,
 * App.tsx:503) no son un error de parámetros: la sesión usa su propia ventana activa. Rechazarlas por
 * nombre sería un toast.
 */
function optionalChatId(params: Record<string, unknown>): string {
  const value = rawChatId(params);
  return /^-?\d{1,20}$/.test(value) ? value : '';
}

function messageId(params: Record<string, unknown>): number {
  const value = Number(params.messageId ?? params.maxId ?? 0);
  return Number.isSafeInteger(value) && value > 0 ? value : 0;
}

/** `NativeBridge.java:3203` lee el tema con `optInt(...,0)`: sin número, o con uno que no cabe en un id de foro, la ventana es el foro entero. */
function topicId(params: Record<string, unknown>): number {
  const value = Number(params.topicId ?? 0);
  return Number.isSafeInteger(value) && value > 0 && value <= 2147483647 ? value : 0;
}

/**
 * Las credenciales del flujo de acceso llegan sueltas y vacías es su estado normal (el apellido, la pista).
 * Aquí sólo se pone el techo de caracteres, que es el `BridgePolicy.text(...,64/256)` del brazo nativo; si
 * falta lo obligatorio lo dice la sesión, con la frase con la que lo dice Android.
 */
function authText(params: Record<string, unknown>, key: string, max: number): string {
  const value = params[key];
  if (value !== undefined && typeof value !== 'string') throw new RpcError('parametro_invalido', `«${key}» no es un texto.`, 400);
  const raw = typeof value === 'string' ? value : '';
  if (raw.length > max) throw new RpcError('parametro_invalido', `«${key}» supera los ${max} caracteres.`, 400);
  return raw;
}

/**
 * `authenticate` es el único nombre que la interfaz lanza sin saber qué está pidiendo Telegram: el
 * formulario de acceso manda siempre `{value}` (App.tsx:1606). El paso autoritativo lo tiene la sesión,
 * así que aquí se elige el brazo y aquí se exige la misma forma que `/v1/telegram/login/*`.
 */
async function authenticate(session: TdlibSession, value: unknown): Promise<unknown> {
  const step = session.authSnapshot().step;
  let credential: string;
  try {
    credential = step === 'phone' ? normalizePhone(value) : step === 'code' ? requireCode(value)
      : step === 'email' ? normalizeEmail(value) : step === 'emailCode' ? requireEmailCode(value)
      : step === 'password' ? requirePassword(value) : '';
  } catch (error) {
    throw new RpcError('parametro_invalido', error instanceof TelegramGatewayError ? error.message : 'La credencial no tiene un formato válido.', 400);
  }
  if (!credential) throw new RpcError('parametro_invalido', 'Telegram no está pidiendo ninguna credencial en este momento.', 400);
  if (step === 'phone') await session.loginPhone(credential);
  else if (step === 'code') await session.loginCode(credential);
  else if (step === 'email') await session.loginEmail(credential);
  else if (step === 'emailCode') await session.loginEmailCode(credential);
  else await session.loginPassword(credential);
  return session.stateSnapshot();
}

export async function handleRpc(session: TdlibSession | null, method: string, params: Record<string, unknown>): Promise<unknown> {
  if (HOST_ONLY.has(method)) return null;
  if (!IMPLEMENTED.has(method)) {
    throw new RpcError('metodo_no_implementado', `«${method}» no está disponible en el cliente web.`, 400);
  }
  if (!session) throw new RpcError('sin_sesion', 'No hay una sesión web activa.', 401); if (!AGE_ALLOWED_METHODS.has(method) && !ageGranted(session)) throw new TelegramGatewayError(403, AGE_REFUSALS.gate); if (params.accountId !== undefined && (typeof params.accountId !== 'string' || session.accountId && params.accountId !== session.accountId)) throw new RpcError('sin_sesion', 'La cuenta cambió. Vuelve a abrir la conversación.', 409); // El muro de `NativeBridge.java:166`, justo después de exigir la sesión como hace `:162`.
  // Los siete brazos que saben en qué hilo se está una: `chat.open` cambia la ventana (`openChatDestination`,
  // `NativeBridge.java:3212-3220`), `draft.set` guarda el borrador del tema y los cinco de `forum` lo abren,
  // lo renombran, lo cierran, lo fijan o lo borran. Los envíos no traen número: lo pone la sesión con su tema
  // abierto (`activeTopic`, `TdSession.java:1123`), así que un `topicId` en cualquier otro método sería un
  // destino que la pantalla no está mirando y sigue sin cablearse a propósito.
  const topicAware = method === 'chat.open' || method === 'draft.set' || method === 'forum.open' || method === 'forum.rename' || method === 'forum.closed' || method === 'forum.pin' || method === 'forum.delete';
  if (params.topicId !== undefined && params.topicId !== 0 && !topicAware) throw new RpcError('metodo_no_implementado', 'El cliente web no admite temas de foro en ese método.', 400); switch (method) {
    case 'state': return session.stateSnapshot();
    // `NativeBridge.java:690-691`, los dos botones del aviso y del menú: Android los atiende sin esperar a
    // Telegram (`session.retry();a.ok(true)`), así que el reintento web releé bandeja y conversación por detrás.
    case 'retry': session.retry(); return true;
    case 'error.clear': session.clearError(); return true;
    case 'chats.list': await session.selectChatList(typeof params.list === 'string' ? params.list : 'main'); return true;
    case 'chats.more': await session.moreChats(); return true;
    case 'chats.search': {
      // Los dos parámetros son los del puente: `BridgePolicy.text(params,"query",80)` y
      // `text(params,"scope",8)` (`NativeBridge.java:3234-3235`). A diferencia de `text` de esta hoja,
      // aquí el vacío pasa: la longitud mínima —3 y 2— la decide la sesión, que es donde se elige a qué
      // TDLib se pregunta, igual que `:3238`.
      const sized = (key: string, max: number) => {
        const value = params[key];
        if (typeof value !== 'string') throw new RpcError('parametro_invalido', `Falta «${key}».`, 400);
        if (value.length > max) throw new RpcError('parametro_invalido', `«${key}» supera los ${max} caracteres.`, 400);
        return value;
      };
      return session.searchChats(sized('query', 80), sized('scope', 8));
    }
    case 'chat.open': await session.openChat(chatId(params), messageId(params) || undefined, topicId(params) || undefined); return true;
    case 'history.older': return session.loadOlder();
    case 'history.refresh': await session.refreshHistory(); return true;
    case 'chat.read': await session.readActive(optionalChatId(params), messageId(params)); return true;
    case 'send.text': await session.sendText(text(params, 'text', 4096), optionalChatId(params), params); return true;
    case 'typing': await session.setActiveTyping(params.active !== false); return true;
    case 'authenticate': return authenticate(session, params.value);
    // Los cuatro pasos que la pantalla de acceso dispara y TDLib resuelve con la sesión a medias
    // (`NativeBridge.java:529-532`): no pasan por `webOperation` porque no hablan de un chat, hablan del login.
    case 'auth.register': await session.loginRegister(authText(params, 'firstName', 64), authText(params, 'lastName', 64)); return session.stateSnapshot();
    case 'auth.recover.request': await session.loginRecoveryRequest(); return session.stateSnapshot();
    case 'auth.recover.reset': await session.loginRecoveryReset(authText(params, 'code', 64), authText(params, 'password', 256), authText(params, 'hint', 64)); return session.stateSnapshot();
    case 'auth.resend': await session.loginResend(); return session.stateSnapshot();
    // `NativeBridge.java:528` pide el QR y `TdSession.java:584-590` lo manda; el paso `qr` con su imagen llega
    // después, por el stream, cuando TDLib anuncia `authorizationStateWaitOtherDeviceConfirmation`. Se devuelve el
    // fotograma de una vez para que la pantalla que pulsó el botón pinte el código aunque el SSE vaya tarde.
    case 'authenticate.qr': await session.loginQr(); return session.stateSnapshot();
    case 'chat.close': return session.webOperation(method, params);
    case 'chat.saved': return session.webOperation(method, params);
    case 'chat.find': return session.webOperation(method, params);
    case 'chat.pin': return session.webOperation(method, params);
    case 'chat.mute': return session.webOperation(method, params);
    case 'chat.archive': return session.webOperation(method, params);
    case 'chat.unread': return session.webOperation(method, params);
    case 'chat.defaultSilent': return session.webOperation(method, params);
    case 'chat.translatable': return session.webOperation(method, params);
    case 'chat.autotranslate': return session.webOperation(method, params);
    case 'chat.username': return session.webOperation(method, params);
    case 'chat.username.set': return session.webOperation(method, params);
    case 'chat.info': return session.webOperation(method, params);
    case 'chat.info.set': return session.webOperation(method, params);
    case 'chat.autoDelete': return session.webOperation(method, params);
    case 'chat.autoDelete.set': return session.webOperation(method, params);
    case 'chat.profile': return session.webOperation(method, params);
    case 'contacts.list': return session.webOperation(method, params);
    case 'contacts.search': return session.webOperation(method, params);
    case 'contacts.open': return session.webOperation(method, params);
    case 'contacts.add': return session.webOperation(method, params);
    case 'contacts.remove': return session.webOperation(method, params);
    case 'profile.peer': return session.webOperation(method, params);
    case 'profile.contact': return session.webOperation(method, params);
    case 'profile.sender': return session.webOperation(method, params);
    case 'profile.block': return session.webOperation(method, params);
    case 'account.profile': return session.webOperation(method, params);
    case 'account.name': return session.webOperation(method, params);
    case 'account.bio': return session.webOperation(method, params);
    case 'account.username': return session.webOperation(method, params);
    case 'account.sessions': return session.webOperation(method, params);
    case 'account.session.revoke': return session.webOperation(method, params);
    case 'message.properties': return session.webOperation(method, params);
    case 'message.edit': return session.webOperation(method, params);
    case 'message.edit.caption': return session.webOperation(method, params);
    case 'message.delete': return session.webOperation(method, params);
    case 'messages.delete': return session.webOperation(method, params);
    case 'message.retry': return session.webOperation(method, params);
    case 'message.unsent.delete': return session.webOperation(method, params);
    case 'feed.channels': return session.webOperation(method, params);
    case 'message.pin': return session.webOperation(method, params);
    case 'message.forward': return session.webOperation(method, params);
    case 'messages.forward': return session.webOperation(method, params);
    case 'message.react': return session.webOperation(method, params);
    case 'message.react.custom': return session.webOperation(method, params);
    case 'message.link': return session.webOperation(method, params);
    case 'message.location.open': return session.webOperation(method, params);
    case 'location.live.stop': return session.webOperation(method, params);
    case 'location.live.start': return session.webOperation(method, params);
    case 'message.translate': return session.webOperation(method, params);
    case 'message.transcribe': return session.webOperation(method, params);
    case 'message.transcribe.rate': return session.webOperation(method, params);
    case 'calls.list': return session.webOperation(method, params);
    case 'call.capabilities': case 'call.accept': case 'call.state': case 'call.signal': case 'call.end': case 'call.ping':
    case 'call.open': return session.webOperation(method, params);
    case 'chat.pinned': return session.webOperation(method, params);
    case 'pinned.list': return session.webOperation(method, params);
    case 'messages.search': return session.webOperation(method, params);
    case 'messages.search.more': return session.webOperation(method, params);
    case 'draft.set': return session.webOperation(method, params);
    case 'history.byDate': return session.webOperation(method, params);
    case 'privacy.autoDelete': return session.webOperation(method, params);
    case 'privacy.autoDelete.set': return session.webOperation(method, params);
    case 'media.load': return session.webOperation(method, params);
    case 'media.text': return session.webOperation(method, params);
    case 'media.archive': return session.webOperation(method, params);
    case 'media.retry': return session.webOperation(method, params);
    case 'message.copy': return session.webOperation(method, params);
    case 'password.state': return session.webOperation(method, params);
    case 'password.set': return session.webOperation(method, params);
    case 'password.email.set': return session.webOperation(method, params);
    case 'password.email.check': return session.webOperation(method, params);
    case 'password.email.resend': return session.webOperation(method, params);
    case 'password.email.cancel': return session.webOperation(method, params);
    case 'scheduled.list': return session.webOperation(method, params);
    case 'scheduled.delete': return session.webOperation(method, params);
    case 'scheduled.reschedule': return session.webOperation(method, params);
    case 'scheduled.sendNow': return session.webOperation(method, params);
    case 'notes.read': return session.webOperation(method, params);
    case 'notes.write': return session.webOperation(method, params);
    case 'notes.clear': return session.webOperation(method, params);
    case 'privacy.get': return session.webOperation(method, params);
    case 'privacy.set': return session.webOperation(method, params);
    case 'privacy.blocked': return session.webOperation(method, params);
    case 'privacy.unblock': return session.webOperation(method, params);
    case 'storage.status': return session.webOperation(method, params);
    case 'storage.optimize': return session.webOperation(method, params);
    case 'customEmoji.get': return session.webOperation(method, params);
    case 'emojiStatus.options': return session.webOperation(method, params);
    case 'emojiStatus.set': return session.webOperation(method, params);
    case 'emojiPacks.list': return session.webOperation(method, params);
    case 'emojiPacks.get': return session.webOperation(method, params);
    case 'stickers.installed': return session.webOperation(method, params);
    case 'stickers.get': return session.webOperation(method, params);
    case 'stickers.search': return session.webOperation(method, params);
    case 'proxy.list': return session.webOperation(method, params);
    case 'proxy.add': return session.webOperation(method, params);
    case 'proxy.ping': return session.webOperation(method, params);
    case 'proxy.enable': return session.webOperation(method, params);
    case 'proxy.disable': return session.webOperation(method, params);
    case 'proxy.remove': return session.webOperation(method, params);
    case 'backgrounds.list': return session.webOperation(method, params);
    case 'background.set': return session.webOperation(method, params);
    case 'message.readDate': return session.webOperation(method, params);
    case 'message.viewers': return session.webOperation(method, params);
    case 'thread.load': return session.webOperation(method, params);
    case 'chat.invite': return session.webOperation(method, params);
    case 'chat.invitelinks': return session.webOperation(method, params);
    case 'chat.invitelink.create': return session.webOperation(method, params);
    case 'chat.invitelink.edit': return session.webOperation(method, params);
    case 'chat.invitelink.revoke': return session.webOperation(method, params);
    case 'chat.requests': return session.webOperation(method, params);
    case 'chat.request.answer': return session.webOperation(method, params);
    case 'chat.folderCount': return session.webOperation(method, params);
    case 'chat.senders.get': return session.webOperation(method, params);
    case 'chat.senders.set': return session.webOperation(method, params);
    case 'chat.join': return session.webOperation(method, params);
    case 'chat.leave': return session.webOperation(method, params);
    case 'chat.transfer.check': return session.webOperation(method, params);
    case 'chat.transfer': return session.webOperation(method, params);
    case 'chat.subscription.create': return session.webOperation(method, params);
    case 'chat.paidMessages.get': return session.webOperation(method, params);
    case 'chat.paidMessages.set': return session.webOperation(method, params);
    case 'chat.stories': return session.webOperation(method, params);
    case 'chat.boost.status': return session.webOperation(method, params);
    case 'chat.boost.apply': return session.webOperation(method, params);
    case 'chat.boost.features': return session.webOperation(method, params);
    case 'chat.boost.link': return session.webOperation(method, params);
    case 'chat.boost.slots': return session.webOperation(method, params);
    case 'notify.scopes': return session.webOperation(method, params);
    case 'notify.scope.save': return session.webOperation(method, params);
    // Los tres de `NativeBridge.java:520-522` (ronda EH). No hablan con Telegram: `PushNotifications` trata con el
    // proveedor de avisos del aparato (`:21-25`) y aquí ese proveedor es el servicio de push del navegador, así que
    // el brazo lee y escribe el almacén de la sesión (`web-push.ts`). `notifications.status` salió de la lista del
    // host porque su retrato ya no es el almacén de preferencias de Android: son las ventanas registradas y la
    // identidad VAPID, dos cosas que el gateway sí sabe. Lo que sólo sabe el navegador —el permiso y si su servicio
    // existe— lo sobrepone el puerto antes de subir la respuesta.
    case 'notifications.status': return session.webOperation(method, params);
    case 'notifications.enable': return session.webOperation(method, params);
    case 'notifications.disable': return session.webOperation(method, params);
    case 'customEmoji.search': return session.webOperation(method, params);
    case 'message.album': return session.webOperation(method, params);
    case 'chat.folderTags': return session.webOperation(method, params);
    case 'chat.boost.level': return session.webOperation(method, params);
    case 'contacts.import': return session.webOperation(method, params);
    // `NativeBridge.java:748`: `session.loadNewer();a.ok(true)` — la orden no lleva ni chat ni cursor porque el
    // hueco lo sabe la ventana abierta, y la respuesta es el fotograma nuevo por el SSE, no una lista de filas.
    case 'history.newer': await session.loadNewer(); return true;
    case 'forum.topics': return session.webOperation(method, params);
    case 'forum.create': return session.webOperation(method, params);
    case 'forum.rename': return session.webOperation(method, params);
    case 'forum.closed': return session.webOperation(method, params);
    case 'forum.delete': return session.webOperation(method, params);
    case 'forum.pin': return session.webOperation(method, params);
    case 'forum.order': return session.webOperation(method, params);
    case 'forum.open': return session.webOperation(method, params);
    // `NativeBridge.java:622`: `requireAccount();session.closeTopic();a.ok(true)`. Android contesta antes de que
    // el foro se recargue; la web espera la ventana del foro porque no hay una cola de actualizaciones detrás.
    case 'forum.close': await session.closeTopic(); return true;
    case 'poll.voters': return session.webOperation(method, params);
    case 'poll.answer': return session.webOperation(method, params);
    case 'poll.stop': return session.webOperation(method, params);
    case 'premium.features': return session.webOperation(method, params);
    case 'premium.limit': return session.webOperation(method, params);
    case 'premium.state': return session.webOperation(method, params);
    case 'story.interactions': return session.webOperation(method, params);
    case 'story.open': return session.webOperation(method, params);
    case 'story.delete': case 'story.create.photo': case 'story.create.video': return session.webOperation(method, params);
    case 'story.close': return session.webOperation(method, params);
    case 'story.react': return session.webOperation(method, params);
    case 'story.reactions': return session.webOperation(method, params);
    case 'message.story.open': return session.webOperation(method, params);
    case 'business.location': return session.webOperation(method, params);
    case 'business.quick.list': return session.webOperation(method, params);
    case 'business.quick.messages': return session.webOperation(method, params);
    case 'business.quick.add': return session.webOperation(method, params);
    case 'business.quick.edit': return session.webOperation(method, params);
    case 'business.quick.name': return session.webOperation(method, params);
    case 'business.quick.delete': return session.webOperation(method, params);
    case 'business.quick.send': return session.webOperation(method, params);
    case 'groups.create': return session.webOperation(method, params);
    case 'groups.createSuper': return session.webOperation(method, params);
    case 'groups.members': return session.webOperation(method, params);
    case 'groups.members.page': return session.webOperation(method, params);
    case 'groups.members.basic': return session.webOperation(method, params);
    case 'groups.member.add': return session.webOperation(method, params);
    case 'groups.member.ban': return session.webOperation(method, params);
    case 'groups.member.restrict': return session.webOperation(method, params);
    case 'groups.member.promote': return session.webOperation(method, params);
    case 'groups.member.demote': return session.webOperation(method, params);
    case 'groups.member.unban': return session.webOperation(method, params);
    case 'groups.permissions.get': return session.webOperation(method, params);
    case 'groups.permissions.set': return session.webOperation(method, params);
    case 'groups.events': return session.webOperation(method, params);
    case 'groups.add.info': return session.webOperation(method, params);
    case 'groups.stats': return session.webOperation(method, params);
    case 'chat.bot.owned': return session.webOperation(method, params);
    case 'chat.bot.defaults': return session.webOperation(method, params);
    case 'chat.bot.add': return session.webOperation(method, params);
    case 'chat.bot.remove': return session.webOperation(method, params);
    case 'business.links.list': return session.webOperation(method, params);
    case 'business.links.save': return session.webOperation(method, params);
    case 'business.links.delete': return session.webOperation(method, params);
    case 'business.bot.get': return session.webOperation(method, params);
    case 'business.bot.set': return session.webOperation(method, params);
    case 'business.bot.delete': return session.webOperation(method, params);
    case 'business.bot.pause': return session.webOperation(method, params);
    case 'business.bot.remove': return session.webOperation(method, params);
    case 'business.greeting': return session.webOperation(method, params);
    case 'business.away': return session.webOperation(method, params);
    case 'business.hours': return session.webOperation(method, params);
    case 'business.start': return session.webOperation(method, params);
    case 'story.edit.caption': return session.webOperation(method, params);
    case 'story.profile.toggle': return session.webOperation(method, params);
    case 'story.albums.create': return session.webOperation(method, params);
    case 'story.albums.delete': return session.webOperation(method, params);
    case 'story.albums.list': return session.webOperation(method, params);
    case 'story.albums.stories': return session.webOperation(method, params);
    case 'story.albums.add': return session.webOperation(method, params);
    case 'story.albums.remove': return session.webOperation(method, params);
    case 'story.albums.order': return session.webOperation(method, params);
    case 'story.albums.story.order': return session.webOperation(method, params);
    case 'story.albums.rename': return session.webOperation(method, params);
    case 'message.edit.media': return session.webOperation(method, params);
    case 'attachment.discard': return session.webOperation(method, params);
    // `NativeBridge.java:887` (ronda EI): los vales ya subidos se pegan al chat elegido y el panel los envía uno a
    // uno con `send.attachment`, que es el orden exacto de `ShareInboxPanel.tsx:59-64`.
    case 'share.import': return session.webOperation(method, params);
    case 'send.attachment': return session.webOperation(method, params);
    case 'send.album': return session.webOperation(method, params);
    case 'poll.send': return session.webOperation(method, params);
    case 'share.contact': return session.webOperation(method, params);
    case 'share.location': return session.webOperation(method, params);
    case 'send.paidMedia': return session.webOperation(method, params);
    case 'account.photo.pick': return session.webOperation(method, params);
    case 'account.photo.delete': return session.webOperation(method, params);
    case 'chat.photo.pick': return session.webOperation(method, params);
    case 'chat.photo.delete': return session.webOperation(method, params);
    case 'premium.gift.check': return session.webOperation(method, params);
    case 'premium.gift.apply': return session.webOperation(method, params);
    case 'premium.gift.options': return session.webOperation(method, params);
    case 'premium.stickers': return session.webOperation(method, params);
    case 'gifts.canSend': return session.webOperation(method, params);
    case 'gifts.catalog': return session.webOperation(method, params);
    case 'gifts.options': return session.webOperation(method, params);
    case 'gifts.received': return session.webOperation(method, params);
    case 'gifts.send': return session.webOperation(method, params);
    case 'gifts.upgrade.preview': return session.webOperation(method, params);
    case 'stars.options': return session.webOperation(method, params);
    case 'stars.revenue': return session.webOperation(method, params);
    case 'stars.subscriptions': return session.webOperation(method, params);
    case 'stars.transactions': return session.webOperation(method, params);
    case 'stars.withdraw': return session.webOperation(method, params);
    case 'stars.subscription.cancel': return session.webOperation(method, params);
    case 'stars.subscription.resume': return session.webOperation(method, params);
    case 'stars.subscription.reuse': return session.webOperation(method, params);
    case 'stars.ads.url': return session.webOperation(method, params);
    case 'stars.paidMessageRevenue': return session.webOperation(method, params);
    case 'storage.details': return session.webOperation(method, params);
    case 'folders.list': return session.webOperation(method, params);
    case 'folders.get': return session.webOperation(method, params);
    case 'folders.save': return session.webOperation(method, params);
    case 'folders.delete': return session.webOperation(method, params);
    case 'folders.link': return session.webOperation(method, params);
    case 'folders.join': return session.webOperation(method, params);
    case 'folders.links.list': return session.webOperation(method, params);
    case 'folders.links.edit': return session.webOperation(method, params);
    case 'folders.links.delete': return session.webOperation(method, params);
    case 'saved.sources': return session.webOperation(method, params);
    case 'saved.history': return session.webOperation(method, params);
    case 'saved.search': return session.webOperation(method, params);
    case 'saved.tags': return session.webOperation(method, params);
    case 'saved.tag.label': return session.webOperation(method, params);
    case 'saved.topics.pin': return session.webOperation(method, params);
    case 'gallery.list': return session.webOperation(method, params);
    case 'bot.commands': return session.webOperation(method, params);
    case 'bot.button': return session.webOperation(method, params);
    case 'bot.inline.query': return session.webOperation(method, params);
    case 'bot.inline.more': return session.webOperation(method, params);
    case 'bot.inline.choose': return session.webOperation(method, params);
    case 'bot.inline.cancel': return session.webOperation(method, params);
    case 'bot.inline.send': return session.webOperation(method, params);
    // La familia de bots administrados (`NativeBridge.java:812-813` y `:820-828`): el registro cifrado, la
    // redacción desde el canal y las cuatro acciones sobre la publicación. El token no viaja de vuelta.
    case 'bot.status': return session.webOperation(method, params);
    case 'bot.forget': return session.webOperation(method, params);
    case 'bot.father': return session.webOperation(method, params);
    case 'bot.save': return session.webOperation(method, params);
    case 'bot.publish.available': return session.webOperation(method, params);
    case 'bot.posts': return session.webOperation(method, params);
    case 'bot.publish': return session.webOperation(method, params);
    case 'bot.edit': return session.webOperation(method, params);
    case 'bot.delete': return session.webOperation(method, params);
    case 'bot.pin': return session.webOperation(method, params);
    case 'bot.unpin': return session.webOperation(method, params);
    case 'stickers.install': return session.webOperation(method, params);
    case 'chat.safety': return session.webOperation(method, params);
    case 'chat.safety.dismiss': return session.webOperation(method, params);
    case 'profile.related': return session.webOperation(method, params);
    case 'message.react.paid': return session.webOperation(method, params);
    case 'checklist.send': return session.webOperation(method, params);
    case 'checklist.add': return session.webOperation(method, params);
    case 'checklist.edit': return session.webOperation(method, params);
    case 'checklist.toggle': return session.webOperation(method, params);
    case 'search.filters.list': return session.webOperation(method, params);
    case 'search.filters.save': return session.webOperation(method, params);
    case 'search.filters.delete': return session.webOperation(method, params);
    case 'gifts.pin': return session.webOperation(method, params);
    case 'gifts.save': return session.webOperation(method, params);
    case 'gifts.sell': return session.webOperation(method, params);
    case 'gifts.delete': return session.webOperation(method, params);
    case 'gifts.upgrade': return session.webOperation(method, params);
    case 'gifts.transfer': return session.webOperation(method, params);
    case 'sponsored.view': return session.webOperation(method, params);
    case 'sponsored.open': return session.webOperation(method, params);
    case 'sponsored.retry': return session.webOperation(method, params);
    case 'sponsored.report': return session.webOperation(method, params);
    case 'sponsored.settings': return session.webOperation(method, params);
    case 'sponsored.settings.set': return session.webOperation(method, params);
    case 'chat.report': return session.webOperation(method, params);
    case 'message.report': return session.webOperation(method, params);
    case 'telegram.link': return session.webOperation(method, params);
    // Las diez de la cola de descargas (`NativeBridge.java:629-638`): `web-downloads.ts` porta la política y
    // `web-operations.ts` tiene los brazos, que son los únicos que hablan con TDLib.
    case 'downloads.status': return session.webOperation(method, params);
    case 'downloads.pause': return session.webOperation(method, params);
    case 'downloads.queue': return session.webOperation(method, params);
    case 'downloads.item.pause': return session.webOperation(method, params);
    case 'downloads.item.cancel': return session.webOperation(method, params);
    case 'downloads.item.remove': return session.webOperation(method, params);
    case 'downloads.item.add': return session.webOperation(method, params);
    case 'downloads.presets': return session.webOperation(method, params);
    case 'downloads.rules': return session.webOperation(method, params);
    case 'downloads.rules.set': return session.webOperation(method, params);
    // Las dos del selector de expresiones (`NativeBridge.java:839-840`): `catalog` lista y `send.catalog`
    // envía lo que la sesión mintó (`NativeCatalog.java:111`), que es lo único que puede convertirse en escritura.
    case 'catalog': return session.webOperation(method, params);
    case 'send.catalog': return session.webOperation(method, params);
    // La familia de Mini Apps (`NativeBridge.java:512-515`, `:5587`): la lista propia, la foto del bot y los dos
    // lanzamientos. Ninguna abre un chat salvo `apps.chat`, que es justamente el botón de «Abrir chat del bot».
    case 'apps.list': return session.webOperation(method, params);
    case 'apps.profile': return session.webOperation(method, params);
    case 'apps.chat': return session.webOperation(method, params);
    case 'apps.open': return session.webOperation(method, params);
    case 'bot.menu.open': return session.webOperation(method, params);
    // Los cuatro de la puerta de edad (`NativeBridge.java:499-506`). Viven en el puente y no en `webOperation`
    // por lo mismo que los cuatro verbos del login: la sesión aún puede no estar preparada, y `requireReady`
    // cerraría la puerta antes de poder abrirla. `access.terms` y `access.privacy` devuelven el enlace para
    // que lo abra el navegador (`AgeGate.tsx:35`), que es lo que `ExternalLinks.open` hace en Android.
    case 'access.countries': return accessCountries();
    case 'access.declare': return session.declareAccess(params);
    case 'access.terms': return { action: 'link', url: AGE_LINKS.terms };
    case 'access.privacy': return { action: 'link', url: AGE_LINKS.privacy };
    // Las tres del cambio de número (`NativeBridge.java:1361-1377`, ronda DT): hablan de la cuenta ya abierta, no del
    // paso de acceso, así que pasan por `webOperation` como las cuatro del correo de recuperación y no por la máquina
    // de estados de `loginPhone`. El `accountId` lo exige el brazo, no este puente.
    case 'account.phone.change': return session.webOperation(method, params);
    case 'account.phone.check': return session.webOperation(method, params);
    case 'account.phone.resend': return session.webOperation(method, params);
    // El emoji animado (`NativeBridge.java:701`, ronda DU): la carta ya se pinta con la proyección de
    // `MessageExtras.card:58-62`, y este nombre es el clic que Android hace sobre la fila que se está mirando.
    case 'message.emoji.play': return session.webOperation(method, params);
    // La política de caché (`NativeBridge.java:878`, ronda DV): se guarda en el directorio de la sesión y
    // responde la forma normalizada, igual que el puente con su `getSharedPreferences` de `TelegramCache.java:64`.
    case 'storage.settings': return session.webOperation(method, params);
    // La compra con Stars (`NativeBridge.java:659-661`, ronda DY): `prepare` lee la factura y emite el vale,
    // `confirm` es el clic del botón positivo del diálogo que ya pinta `App.tsx:413` y `cancel` retira el vale.
    case 'payments.stars.prepare': return session.webOperation(method, params);
    case 'payments.stars.confirm': return session.webOperation(method, params);
    case 'payments.stars.cancel': return session.webOperation(method, params);
    // La puerta del chat secreto (`NativeBridge.java:511`, ronda DZ): el brazo está en `web-operations.ts` y el
    // `SecretChat` que proyecta la fila lo cachea la sesión por su aviso, como cachea el saldo de la cartera.
    case 'chat.secret': return session.webOperation(method, params);
  }
}

export function rpcBody(id: string, result: unknown): string { return JSON.stringify({ id, result }); }

export function rpcErrorBody(id: string, error: unknown): string {
  if (error instanceof RpcError) return JSON.stringify({ id, error: error.message, name: error.name });
  const message = error instanceof TelegramGatewayError ? error.message : 'No se pudo completar la operación.';
  return JSON.stringify({ id, error: message });
}
