import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { TelegramGatewayError } from './tdlib';
import type { TdValue } from './web-text';

/**
 * La familia de bots propios del puente web: el registro cifrado de `BotAccounts.java` y las nueve
 * funciones estáticas que `NativeBridge.java` usa para juzgarlo —`botRecordDto` (`:2437`), `sameBot`
 * (`:2582-2584`), `botUsername` (`:2610-2616`), `botPublishProblem` (`:2600-2608`), `botEntityType`
 * (`:2638`), `botEntities` (`:2639-2657`), `botTextPayload` (`:2659-2669`) y las filas de `botPosts`
 * (`:2774-2778`)—. Las órdenes salen de `NativeBridge.java:812-813` y `:820-828`.
 */

/** `BotAccounts.java:35`: por debajo de 28 bytes no hay IV + etiqueta; por encima de 8 KiB el archivo no es un registro. */
export const RECORD_MIN_BYTES = 28;
export const RECORD_MAX_BYTES = 8_192;
/** `:38` y `:49`: el IV de GCM y su separación en el blob. */
const IV_BYTES = 12;
/** `NativeBridge.java:2564`: `BridgePolicy.text(params,"token",128)` antes de mirar la forma. */
export const BOT_TOKEN_LIMIT = 128;
/** `:2570` y `:2692`: el nombre que se guarda y se pinta, medido en `NativeSnapshot.limit(…,90)`. */
export const BOT_NAME_LIMIT = 90;
/** `:2588`: `BridgePolicy.text(params,"text",4096)` de publicar y de editar. */
export const BOT_TEXT_LIMIT = 4096;
/** `:2642` y `:2652`: los tramos de formato y la longitud del enlace que la Bot API admite. */
export const BOT_ENTITY_LIMIT = 100;
export const BOT_LINK_LIMIT = 256;
/** `:2774`: la página de `searchChatMessages` que el puente pide, y `:2777` el recorte del texto de cada fila. */
export const BOT_POSTS_PAGE = 20;

/** `NativeBridge.java:2565`, `:2567`, `:2569`: las tres negativas antes de escribir nada. */
export const BOT_BAD_FORMAT = 'El token no tiene el formato que entrega @BotFather.';
export const BOT_NOT_A_BOT = 'Ese usuario no es un bot de Telegram.';
export const BOT_NO_USERNAME = 'Telegram no publicó el nombre de usuario de este bot.';
/** `:2576`, `:2577`, `:2574` y `:2578`: el token es de otro bot, el teléfono no lo cifra o la cuenta cambió antes y después de escribir. */
export const BOT_OTHER_TOKEN = 'Ese token pertenece a otro bot. No se guardó nada.';
export const BOT_CIPHER_FAILED = 'No se pudo cifrar el token en este teléfono.';
export const BOT_ACCOUNT_SAVED = 'La cuenta cambió. No se guardó ningún token.';
export const BOT_ACCOUNT_STORED = 'La cuenta cambió. Comprueba en @BotFather que el token siga activo antes de repetirlo.';
/** `:2434` y `:2623`: las dos lecturas fallidas, la del panel y la del flujo de publicación. */
export const BOT_READ_FAILED = 'No se pudo leer el bot guardado en esta cuenta.';
export const BOT_UNREADABLE = 'No se pudo descifrar el bot de esta cuenta.';
/** `:2434`: la cuenta cambió mientras se leía el registro. */
export const BOT_MOVED = 'La cuenta cambió.';
/** `:2626` y `:2627`: aún no hay bot y el guardado dejó de servir. */
export const BOT_NO_CONFIG = 'Configura primero un bot propio para este chat.';
export const BOT_STALE = 'El bot guardado en este teléfono ya no es válido. Vuelve a configurarlo.';
/** `:2625`, `:2628` y `:2633`: los tres cambios comprobados después del viaje de red. */
export const BOT_ACCOUNT_CALL = 'La cuenta cambió. No se envió nada a la Bot API.';
export const BOT_CHAT_MOVED = 'La conversación cambió. No se envió nada a la Bot API.';
export const BOT_ACCOUNT_RETRY = 'La cuenta cambió. Revisa el chat antes de repetir la operación.';
/** `:2594` y `:2587`: la conversación cambió entre leer el registro y escribir, y el tema de foro que la Bot API no sabe pedir. */
export const BOT_PUBLISH_MOVED = 'La conversación cambió. No se envió la publicación.';
export const BOT_TOPIC = 'WRGram no publica dentro de un tema del foro con un bot: la Bot API pide un identificador de hilo que este binding de TDLib no expone.';
/** `:2586`, `:2772`, `:2782`: los tres chats que no son grupo ni canal. */
export const BOT_NOT_SUPER = 'Un bot publica en grupos y canales, no en chats privados.';
export const BOT_POSTS_SUPER = 'Las publicaciones de un bot solo se listan en grupos y canales.';
export const BOT_ACTION_SUPER = 'Estas acciones solo existen en grupos y canales.';
/** `:2589`, `:2588` y `:2787`: publicar vacío, pasarse de largo y editar sin texto nuevo. */
export const BOT_EMPTY = 'Escribe algo antes de publicar.';
export const BOT_TOO_LONG = 'El texto admite hasta 4096 caracteres.';
export const BOT_EDIT_EMPTY = 'Escribe el texto nuevo antes de editar.';
/** `:2783-2784`: el id que no llegó, y `:2800-2802` las tres comprobaciones sobre el mensaje. */
export const BOT_PICK = 'Elige una publicación del bot.';
export const BOT_AUTHOR = 'Ese mensaje no lo publicó el bot guardado en este teléfono. WRGram solo actúa sobre sus propias publicaciones.';
export const BOT_SELF_DESTRUCT = 'Telegram no permite modificar mensajes con autodestrucción.';
export const BOT_TEXT_ONLY = 'El bot solo puede editar mensajes de texto; los pies de foto se editan desde el chat.';
/** `:2592`, `:2797`, `:2635`: los tres rechazos al armar, con la frase del puente cuando la causa no es un formato. */
export const BOT_PUBLISH_PREP = 'No se pudo preparar la publicación con el bot.';
export const BOT_ACTION_PREP = 'No se pudo preparar la acción sobre la publicación del bot.';
export const BOT_RESULT_PREP = 'No se pudo preparar el resultado de la Bot API.';
/** `:1064` y `:1067-1068`: las dos negativas de abrir @BotFather. */
export const BOT_FATHER_NOT = 'Telegram no devolvió el bot oficial.';
export const BOT_FATHER_VERIFY = 'No se pudo verificar a @BotFather.';
/** `:2805`: la conversación cambió entre el `Dialogs` de Android y el borrado. */
export const BOT_DELETE_MOVED = 'La conversación cambió. No se borró nada.';
/** Capacidad del puente, no frase de Android: sin almacén ni red no hay brazos de bot que atender. */
export const BOT_NO_STORE = 'Este cliente no guarda tokens de bots.';
export const BOT_NO_NETWORK = 'Este cliente no puede alcanzar la Bot API de Telegram.';

function invalid(message: string): never { throw new TelegramGatewayError(400, message); }
const whole = (value: unknown): number => Number(value) || 0;
const limit = (value: string, maximum: number): string => (value.length > maximum ? value.slice(0, maximum) : value);
const blank = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/**
 * `BotAccounts.botRecordDto` (`NativeBridge.java:2436-2437`): la única forma en que un registro del bot puede
 * salir por el puente —nunca incluye el token—, y sin id útil el registro cuenta como no configurado.
 */
export function botRecordDto(record: TdValue): TdValue {
  if (whole(record.botUserId) <= 0) return { configured: false };
  return {
    configured: true,
    botUserId: String(record.botUserId),
    username: record.username ?? '',
    name: record.name ?? '',
  };
}

/** `:2582-2584`: el token solo vale si @BotFather lo emitió para exactamente el bot elegido en la interfaz. */
export function sameBot(identity: TdValue | undefined, botUserId: string, username: string): boolean {
  return !!identity && whole(identity.id) === whole(botUserId)
    && !!username && String(identity.username ?? '').toLowerCase() === username.toLowerCase();
}

/** `:2610-2616`: el nombre publicado de un bot es el editable y, si Telegram no lo trae, el primer nombre activo. */
export function botUsername(user: TdValue | null | undefined): string {
  const names = user?.usernames;
  const primary = blank(names?.editable_username);
  if (primary) return primary;
  for (const value of names?.active_usernames ?? []) if (blank(value)) return blank(value);
  return '';
}

/**
 * `:2600-2608`: Telegram solo deja publicar al bot que es administrador; en un canal necesita además el
 * derecho de publicar. El orden de las cuatro comprobaciones es el del puente.
 */
export function botPublishProblem(status: TdValue | undefined, channel: boolean): string | null {
  if (status?._ === 'chatMemberStatusAdministrator') {
    if (channel && status.rights?.can_post_messages !== true) return 'El bot es administrador del canal pero sin permiso para publicar. Cambia sus permisos desde Miembros.';
    return null;
  }
  if (status?._ === 'chatMemberStatusCreator') return null;
  if (status?._ === 'chatMemberStatusLeft') return 'El bot ya no es miembro de este chat. Vuelve a añadirlo y promuévelo a administrador.';
  if (status?._ === 'chatMemberStatusBanned') return 'El bot está baneado en este chat. Quítale el baneo antes de publicar.';
  return 'El bot todavía no es administrador de este chat. Promuévelo desde Miembros para poder publicar con él.';
}

/** `:2638`: solo los nombres de entidad que la Bot API conoce; los desplazamientos ya vienen en unidades UTF-16. */
const ENTITY_TYPES: Record<string, string> = {
  bold: 'bold', italic: 'italic', underline: 'underline', strikethrough: 'strikethrough', spoiler: 'spoiler',
  blockquote: 'blockquote', code: 'code', pre: 'pre', mention: 'mention', link: 'text_link', url: 'url',
  email: 'email', phone: 'phone_number', hashtag: 'hashtag', cashtag: 'cashtag', botCommand: 'bot_command',
};
/** `:2652`: https o http, sin espacios y hasta 256 caracteres contando el esquema. */
const BOT_LINK = /^https?:\/\/[^\s]{1,248}$/i;

export function botEntityType(type: unknown): string {
  return typeof type === 'string' && Object.hasOwn(ENTITY_TYPES, type) ? ENTITY_TYPES[type] : '';
}

/** `:2639-2657`: los tramos se validan contra el texto que se va a publicar, no contra lo que la pantalla muestra, y lo que falta vale por el `-1` de `optInt` (`:2648`). */
export function botEntities(raw: unknown, text: string): TdValue[] {
  if (!Array.isArray(raw)) return [];
  if (raw.length > BOT_ENTITY_LIMIT) invalid('La publicación admite como máximo 100 tramos con formato.');
  return raw.map(item => {
    if (!item || typeof item !== 'object') invalid('Uno de los tramos con formato no es válido.');
    const entity = item as TdValue;
    const type = botEntityType(entity.type);
    if (!type) invalid('Ese formato no está disponible al publicar con un bot.');
    const offset = entity.offset === undefined ? -1 : whole(entity.offset), length = entity.length === undefined ? -1 : whole(entity.length);
    if (offset < 0 || length < 1 || offset + length > text.length) invalid('Un tramo con formato no coincide con el texto publicado.');
    const value: TdValue = { offset, length, type };
    if (type === 'text_link') {
      const url = entity.url ?? '';
      if (typeof url !== 'string' || !BOT_LINK.test(url)) invalid('Un enlace de la publicación no cumple lo que admite la Bot API: https o http y hasta 256 caracteres.');
      value.url = url;
    }
    return value;
  });
}

/** `:2658-2669`: `disable_notification` solo existe al enviar; al editar, la Bot API lo rechazaría. */
export function botTextPayload(
  chatId: string, messageId: number, text: string, rawEntities: unknown,
  silent: boolean, preview: boolean, editing: boolean,
): TdValue {
  const payload: TdValue = { chat_id: String(chatId) };
  if (messageId > 0) payload.message_id = messageId;
  payload.text = text;
  const entities = botEntities(rawEntities, text);
  if (entities.length) payload.entities = entities;
  if (!editing && silent) payload.disable_notification = true;
  if (!preview) payload.link_preview_options = { is_disabled: true };
  return payload;
}

/**
 * `:2776-2777`: la fila de una publicación, solo si la escribió el bot guardado y sigue siendo texto sin
 * autodestrucción. Las entidades las proyecta el brazo con `fromTdEntities`, que es lo que la pantalla
 * devuelve cuando edita la fila.
 */
export function botPostRow(message: TdValue, bot: string, entities: TdValue[]): TdValue | null {
  const sender = message.sender_id;
  if (sender?._ !== 'messageSenderUser' || String(sender.user_id) !== String(bot)) return null;
  if (message.is_outgoing || message.self_destruct_type || message.content?._ !== 'messageText') return null;
  const text = message.content.text ?? {};
  return {
    id: String(message.id), text: limit(String(text.text ?? ''), BOT_TEXT_LIMIT), entities,
    pinned: message.is_pinned === true, date: whole(message.date),
  };
}

/**
 * El registro cifrado del bot propio (`BotAccounts.java`): un solo blob por cuenta, sellado además contra la
 * cuenta que lo escribió, de modo que otra sesión no pueda leerlo. La ranura de Android es el archivo
 * `bot-«slot».v1` del directorio `noBackup` (`:21-23`); aquí la ranura ya es el directorio privado de la
 * sesión (`tdlib.ts:540`) y la clave es la misma que cifra su base de TDLib, así que el archivo se llama
 * `bot.v1` a secas. El `aad` de `:25-28` sigue pidiendo un id de cuenta positivo: sin él no se descifra,
 * aunque el blob y la clave sean los correctos.
 */
export class WebBotStore {
  private readonly file: string;

  constructor(dir: string, private readonly key: string) {
    this.file = join(dir, 'bot.v1');
  }

  /** `:25-28`: `AccountSlot.validate` queda cubierto porque el directorio ya es de una sola sesión. */
  private aad(owner: string): Buffer {
    if (!/^[1-9]\d{0,19}$/.test(owner)) throw new Error('Account required');
    return Buffer.from(`bot:${owner}`, 'utf8');
  }

  private secret(): Buffer {
    const key = Buffer.from(this.key, 'base64');
    if (key.length !== 32) throw new Error('Invalid bot key');
    return key;
  }

  /** `:31-41`: `null` cuando la cuenta aún no ha configurado ningún bot; cualquier otra lectura mala lanza. */
  async read(owner: string): Promise<TdValue | null> {
    let data: Buffer;
    try {
      data = await readFile(this.file);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
    if (data.length < RECORD_MIN_BYTES || data.length > RECORD_MAX_BYTES) throw new Error('Invalid bot record');
    const cipher = createDecipheriv('aes-256-gcm', this.secret(), data.subarray(0, IV_BYTES));
    cipher.setAAD(this.aad(owner));
    cipher.setAuthTag(data.subarray(data.length - 16));
    const plain = Buffer.concat([cipher.update(data.subarray(IV_BYTES, data.length - 16)), cipher.final()]);
    return JSON.parse(plain.toString('utf8')) as TdValue;
  }

  /** `:43-55`: se escribe el temporal y se mueve encima del registro, para que un corte no deje medio blob. */
  async write(owner: string, record: TdValue): Promise<void> {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv('aes-256-gcm', this.secret(), iv);
    cipher.setAAD(this.aad(owner));
    const encrypted = Buffer.concat([cipher.update(Buffer.from(JSON.stringify(record), 'utf8')), cipher.final()]);
    const data = Buffer.concat([iv, encrypted, cipher.getAuthTag()]);
    await mkdir(dirname(this.file), { recursive: true, mode: 0o700 });
    const temporary = `${this.file}.tmp`;
    await writeFile(temporary, data, { mode: 0o600 });
    await rename(temporary, this.file);
  }

  /** `:57-63`: borrar es borrar también el temporal que un corte pudo dejar. */
  async clear(): Promise<void> {
    for (const path of [this.file, `${this.file}.tmp`]) {
      try {
        await unlink(path);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      }
    }
  }
}
