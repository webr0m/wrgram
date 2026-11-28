import { TelegramGatewayError } from './tdlib';
import { photoMedia, stickerMedia, thumbnailMedia, type WebBotButton, type WebBotKeyboard, type WebMedia } from '@wrgram/telegram';
import { recorta, type TdValue } from './web-text'; // `recorta` es `NativeSnapshot.limit`; `clip`, lo que nunca se pinta

/**
 * Android reduce los botones del bot a lo que sabe hacer con ellos (`NativeSnapshot.keyboard`), y la web tiene
 * que hacer la misma reducción antes de pintarlos: un botón que se ve vivo y falla al pulsarse engaña más que
 * uno apagado. Viven aquí los tipos que el navegador resuelve solo —escribir un texto, avisar a Telegram,
 * abrir un enlace, copiar, cambiar de chat, consultar inline y abrir en el navegador la Mini App del botón —
 * y quedan apagados los que en el teléfono abren un selector nativo de contactos, ubicación o encuesta.
 */
const fail: (message: string) => never = (message) => { throw new TelegramGatewayError(400, message); };
const clip = (value: unknown, maximum: number): string => String(value ?? '').slice(0, maximum);

/** `NativeSnapshot.keyboard`: ocho filas de ocho botones son los máximos que Telegram publica. */
export const KEYBOARD_SIDE = 8;
export const BUTTON_TEXT = 128;
export const COMMAND_TEXT = 64;
export const KEYBOARD_BAD_PLACE = 'Ese botón del bot ya no está en el mensaje.';
export const KEYBOARD_CHANGED = 'El teclado del bot cambió. Vuelve a abrir el chat.';
export const BUTTON_GONE = 'El botón del bot ya no está disponible.';
export const INLINE_MISSING = 'El mensaje ya no tiene botones inline.';
export const NEEDS_NATIVE_PICKER = 'Este botón del bot pide un selector que solo está en la app de WRGram.';

const STYLES: Record<string, WebBotButton['style']> = {
  buttonStylePrimary: 'primary', buttonStyleSuccess: 'success', buttonStyleDanger: 'danger', buttonStyleLink: 'link',
};
/** Los tipos inline que el navegador resuelve sin ayuda: cada nombre es el que la interfaz sabe traducir. */
const INLINE_KINDS: Record<string, string> = {
  inlineKeyboardButtonTypeUrl: 'url', inlineKeyboardButtonTypeLoginUrl: 'login',
  inlineKeyboardButtonTypeCallback: 'callback', inlineKeyboardButtonTypeCallbackWithPassword: 'callbackPassword',
  inlineKeyboardButtonTypeCallbackGame: 'game', inlineKeyboardButtonTypeCopyText: 'copy',
  inlineKeyboardButtonTypeUser: 'user', inlineKeyboardButtonTypeWebApp: 'webapp',
};
/** Ronda EN: ningún botón inline queda apagado. La Mini App la resuelve el navegador, no un hospedador del aparato. */
const INLINE_DARK: Record<string, string> = {};
const REPLY_KINDS: Record<string, string> = { keyboardButtonTypeText: 'text', keyboardButtonTypeWebApp: 'webapp' };
const REPLY_DARK: Record<string, string> = {
  keyboardButtonTypeRequestPhoneNumber: 'sharePhone',
  keyboardButtonTypeRequestLocation: 'location', keyboardButtonTypeRequestPoll: 'poll',
  keyboardButtonTypeRequestUsers: 'users', keyboardButtonTypeRequestChat: 'requestChat',
  keyboardButtonTypeRequestManagedBot: 'managedBot',
};

export function buttonDto(text: unknown, kind: string, enabled: boolean, style: TdValue | undefined): WebBotButton {
  const button: WebBotButton = { text: recorta(String(text ?? ''), BUTTON_TEXT), kind, enabled };
  const tone = STYLES[String(style?._ ?? '')];
  if (tone) button.style = tone;
  return button;
}

/** `NativeSnapshot.inlineKeyboard`: sólo los destinos que la web puede abrir dejan que el botón siga vivo. */
export function switchEnabled(target: TdValue | undefined): boolean {
  if (!target || target._ === 'targetChatCurrent' || target._ === 'targetChatChosen') return true;
  return target._ === 'targetChatInternalLink' && target.link?._ === 'internalLinkTypePublicChat';
}

function kindOf(name: string, known: Record<string, string>, dark: Record<string, string>): { kind: string; enabled: boolean } {
  const live = known[name];
  if (live) return { kind: live, enabled: true };
  const dim = dark[name];
  return dim ? { kind: dim, enabled: false } : { kind: 'unsupported', enabled: false };
}

export function inlineKind(type: TdValue | undefined): { kind: string; enabled: boolean } {
  const name = String(type?._ ?? '');
  if (name === 'inlineKeyboardButtonTypeSwitchInline') return { kind: 'switch', enabled: switchEnabled(type?.target_chat) };
  return kindOf(name, INLINE_KINDS, INLINE_DARK);
}

export function replyKind(type: TdValue | undefined): { kind: string; enabled: boolean } {
  return kindOf(String(type?._ ?? ''), REPLY_KINDS, REPLY_DARK);
}

export function inlineKeyboard(rows: TdValue[] | undefined): WebBotButton[][] {
  return (Array.isArray(rows) ? rows : []).slice(0, KEYBOARD_SIDE).map(row =>
    (Array.isArray(row) ? row : []).slice(0, KEYBOARD_SIDE).map(button => {
      const { kind, enabled } = inlineKind(button?.type);
      return buttonDto(button?.text, kind, enabled, button?.style);
    }));
}

export function replyKeyboard(rows: TdValue[] | undefined): WebBotButton[][] {
  return (Array.isArray(rows) ? rows : []).slice(0, KEYBOARD_SIDE).map(row =>
    (Array.isArray(row) ? row : []).slice(0, KEYBOARD_SIDE).map(button => {
      const { kind, enabled } = replyKind(button?.type);
      return buttonDto(button?.text, kind, enabled, button?.style);
    }));
}

/** `NativeSnapshot.botKeyboard()`: el mensaje que Telegram nombró, si sigue siendo el teclado vigente. */
export function chatKeyboard(chat: TdValue, source: TdValue | undefined): WebBotKeyboard | undefined {
  const named = String(chat.reply_markup_message_id ?? '0');
  if (named === '0' || !source || String(source.id ?? '') !== named) return undefined;
  if (chat.type?._ === 'chatTypeSecret' || source.self_destruct_type || source.ephemeral_content) return undefined;
  if (source.reply_markup?._ !== 'replyMarkupShowKeyboard') return undefined;
  return { messageId: named, rows: replyKeyboard(source.reply_markup.rows) };
}

/**
 * El botón que la persona pulsó, leído del mensaje recién traído de Telegram. La proyección puede ir detrás de
 * un teclado editado, y responder a un botón distinto del que se miraba sería peor que negarse.
 */
export function markupButton(message: TdValue, keyboard: boolean, row: number, column: number): TdValue {
  const markup = message.reply_markup;
  if (keyboard) {
    if (markup?._ !== 'replyMarkupShowKeyboard') fail(KEYBOARD_CHANGED);
  } else if (markup?._ !== 'replyMarkupInlineKeyboard') fail(INLINE_MISSING);
  const rows = markup.rows;
  const button = Array.isArray(rows) && Array.isArray(rows[row]) ? rows[row][column] : undefined;
  if (!button) fail(KEYBOARD_BAD_PLACE);
  return button;
}

/** `NativeBotCommands`: Telegram publica el comando con su ámbito, y un nombre raro no se ofrece. */
export const COMMAND_NAME = /^[A-Za-z0-9_]{1,32}$/;

export function commandRows(bot: TdValue, name: string, commands: TdValue[] | undefined): TdValue[] {
  const username = String(bot.usernames?.active_usernames?.[0] ?? '');
  return (Array.isArray(commands) ? commands : [])
    .filter(command => command && COMMAND_NAME.test(String(command.command ?? '')))
    .map(command => ({
      name: String(command.command).slice(0, 32), description: clip(command.description, COMMAND_TEXT),
      botId: String(bot.id ?? ''), botName: name, username,
    }));
}

/** `NativeBotCommands.load`: el botón del menú sólo existe si Telegram dio una dirección que abrir. */
export function menuButton(user: TdValue, info: TdValue | undefined): TdValue | null {
  const button = info?.menu_button;
  if (String(button?.url ?? '').trim()) return { text: clip(button?.text, 64), kind: 'webapp' };
  if (user.type?._ === 'userTypeBot' && user.type.has_main_web_app === true) return { text: 'Abrir Mini App', kind: 'main' };
  return null;
}

export const commandsPayload = (chatId: string, commands: TdValue[], menu: TdValue | null): TdValue =>
  ({ chatId, commands, menu });

/** `NativeBridge.hasInlineTarget`: un bot que no acepta ningún tipo de chat no tiene selector que abrir. */
export function inlineHasTarget(types: TdValue | undefined): boolean {
  if (!types) return false;
  return [types.allow_user_chats, types.allow_bot_chats, types.allow_group_chats, types.allow_channel_chats].some(Boolean);
}

/** `NativeBridge.inlineTargetTypeAllowed`: los chats secretos quedan fuera pase lo que pase. */
export function inlineTargetAllowed(type: TdValue | undefined, bot: boolean, types: TdValue | undefined): boolean {
  if (!type || !types || type._ === 'chatTypeSecret') return false;
  if (type._ === 'chatTypePrivate') return bot ? types.allow_bot_chats === true : types.allow_user_chats === true;
  if (type._ === 'chatTypeBasicGroup') return types.allow_group_chats === true;
  if (type._ === 'chatTypeSupergroup') return type.is_channel === true ? types.allow_channel_chats === true : types.allow_group_chats === true;
  return false;
}

/**
 * `NativeSnapshot.inlineResultDto`: el resultado como lo ve la pantalla, con la imagen que la ruta de medios
 * del gateway sabe servir. Un vídeo o un audio inline no se reproducen en la web, así que se presentan con su
 * miniatura, que sí es un archivo que el navegador puede pedir.
 */
export function inlineResultsDto(results: TdValue[] | undefined): { rows: TdValue[]; media: (WebMedia | undefined)[] } {
  const rows: TdValue[] = [], media: (WebMedia | undefined)[] = [];
  (Array.isArray(results) ? results : []).forEach((result, index) => {
    let title = 'Resultado inline', description = '', kind = 'message', preview: WebMedia | undefined;
    switch (result?._) {
      case 'inlineQueryResultArticle':
        title = result.title; description = result.description; preview = thumbnailMedia(result.thumbnail, title); kind = 'article'; break;
      case 'inlineQueryResultPhoto':
        title = result.title || 'Foto'; description = result.description; preview = photoMedia(result.photo, title); kind = 'photo'; break;
      case 'inlineQueryResultVideo':
        title = result.title; description = result.description; preview = thumbnailMedia(result.video?.thumbnail, title); kind = 'video'; break;
      case 'inlineQueryResultAnimation':
        title = result.title; preview = thumbnailMedia(result.animation?.thumbnail, title); kind = 'animation'; break;
      case 'inlineQueryResultDocument':
        title = result.title; description = result.description; preview = thumbnailMedia(result.document?.thumbnail, title); kind = 'document'; break;
      case 'inlineQueryResultAudio':
        title = result.audio?.title || result.audio?.file_name; description = result.audio?.performer;
        preview = thumbnailMedia(result.audio?.album_cover_thumbnail, title); kind = 'audio'; break;
      case 'inlineQueryResultVoiceNote': title = result.title; kind = 'voice'; break;
      case 'inlineQueryResultSticker':
        title = result.sticker?.emoji || 'Sticker'; preview = stickerMedia(result.sticker); kind = 'sticker'; break;
      case 'inlineQueryResultContact':
        title = [result.contact?.first_name, result.contact?.last_name].filter(Boolean).join(' ').trim();
        preview = thumbnailMedia(result.thumbnail, title); kind = 'contact'; break;
      case 'inlineQueryResultLocation':
        title = result.title; preview = thumbnailMedia(result.thumbnail, title); kind = 'location'; break;
      case 'inlineQueryResultVenue':
        title = result.venue?.title; description = result.venue?.address; preview = thumbnailMedia(result.thumbnail, title); kind = 'venue'; break;
      case 'inlineQueryResultGame': title = result.game?.title; kind = 'game'; break;
      default: break;
    }
    rows.push({
      index, title: recorta(String(title ?? ''), 160) || 'Resultado inline', description: recorta(String(description ?? ''), 320), kind,
      ...(preview ? { media: preview } : {}),
    });
    media.push(preview);
  });
  return { rows, media };
}

/** `InlineBatch` de Android: lo que hace falta para seguir una búsqueda inline aunque la pantalla cambie. */
export type WebInlineBatch = {
  owner: string; origin: string; target: string; bot: string; types?: TdValue;
  botName: string; targetTitle: string; query: string; queryId: string; next: string; expiresAt: number; results: TdValue[];
};

/**
 * `InlineSelection`: el botón que pidió elegir chat, congelado para validar la respuesta. El tema de foro se
 * quedó fuera a propósito: la web no escribe dentro de un tema, así que no hay destino que reproducir.
 */
export type WebInlineSelection = {
  owner: string; origin: string; message: string; row: number; column: number; bot: string;
  query: string; botName: string; types: TdValue; expiresAt: number;
};

/** `InlineBatch.append`: la página nueva se pega al final y treinta resultados cierran el cursor. */
export function appendResults(batch: WebInlineBatch, values: TdValue): void {
  batch.queryId = String(values.inline_query_id ?? batch.queryId);
  batch.next = String(values.next_offset ?? '');
  batch.expiresAt = Date.now() + INLINE_TTL;
  for (const item of Array.isArray(values.results) ? values.results : []) {
    if (batch.results.length < INLINE_RESULTS) batch.results.push(item);
  }
  if (batch.results.length >= INLINE_RESULTS) batch.next = '';
}

/** `inlineBatchDto`: el cuerpo que la pantalla convierte en lista de resultados. */
export function inlineBatchDto(token: string, batch: WebInlineBatch, rows: TdValue[]): TdValue {
  return {
    inline: true, token, bot: recorta(batch.botName, 80) || 'bot', query: batch.query,
    target: recorta(batch.targetTitle, 120) || 'chat actual', results: rows, hasMore: batch.next !== '',
  };
}

/** `inlineSelectionDto`: los cuatro tipos de chat que el bot acepta, dichos como los lee la interfaz. */
export function inlineSelectionDto(token: string, selection: WebInlineSelection): TdValue {
  return {
    selectChat: true, token, bot: recorta(selection.botName, 80) || 'bot',
    allowUserChats: selection.types?.allow_user_chats === true, allowBotChats: selection.types?.allow_bot_chats === true,
    allowGroupChats: selection.types?.allow_group_chats === true, allowChannelChats: selection.types?.allow_channel_chats === true,
  };
}

/** `sameInlineTypes`: el selector sólo vale para el botón que lo pidió, con sus mismos tipos. */
export function sameInlineTypes(left: TdValue | undefined, right: TdValue | undefined): boolean {
  if (!left || !right) return false;
  return ['allow_user_chats', 'allow_bot_chats', 'allow_group_chats', 'allow_channel_chats']
    .every(field => left[field] === right[field]);
}

/** `callbackAnswer`: lo que Telegram respondió al botón, recortado como lo recorta el puente nativo. */
export const callbackAnswer = (answer: TdValue): TdValue => ({ text: recorta(String(answer.text ?? ''), 512), showAlert: answer.show_alert === true });

/** `ClipboardManager`: el botón de copiar entrega el texto a la interfaz, que es la que tiene portapapeles. */
export const copyAnswer = (value: unknown): TdValue => ({ copy: clip(value, 4096) });

/** `NativeBridge.inlineBatches`: un lote vive un minuto, sirve treinta resultados y no pasan de dieciséis. */
export const INLINE_TTL = 60_000;
export const INLINE_RESULTS = 30;
export const INLINE_CACHE = 16;
export const INLINE_STALE = 'Los resultados inline caducaron. Vuelve a pulsar el botón del bot.';
export const INLINE_MOVED = 'La conversación o la cuenta cambió. Vuelve a pulsar el botón.';
export const SELECTION_STALE = 'La selección de chat caducó. Vuelve a pulsar el botón del bot.';
export const INLINE_BAD_TOKEN = 'El identificador de resultados inline no es válido.';
export const INLINE_BAD_INDEX = 'Elige un resultado de la lista que te mostró el bot.';

/** Un token opaco emitido por el puente: si cambió de formato, alguien lo fabricó. */
export function inlineToken(raw: unknown): string {
  const value = String(raw ?? '');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value)) fail(INLINE_BAD_TOKEN);
  return value;
}

/** Como en Android: la tabla no crece sola, el más viejo sale cuando pasan de dieciséis. */
export function rememberInline<T>(cache: Map<string, T>, token: string, value: T): void {
  cache.set(token, value);
  while (cache.size > INLINE_CACHE) {
    const oldest = cache.keys().next();
    if (oldest.done) break;
    cache.delete(oldest.value);
  }
}
