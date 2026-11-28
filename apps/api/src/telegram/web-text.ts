import { TelegramGatewayError } from './tdlib';

export type TdValue = Record<string, any>;
const fail = () => new TelegramGatewayError(400, 'El texto o sus entidades de formato no son válidos.');
const TYPES: Record<string, string> = {
  bold: 'Bold', italic: 'Italic', underline: 'Underline', strikethrough: 'Strikethrough',
  spoiler: 'Spoiler', code: 'Code', pre: 'Pre', preCode: 'PreCode',
  blockquote: 'BlockQuote', expandableBlockquote: 'ExpandableBlockQuote',
  link: 'TextUrl', mentionName: 'MentionName', customEmoji: 'CustomEmoji',
};

/** Solo entidades conocidas, offsets UTF-16 y campos explícitos: nunca objetos TDLib del visitante. */
export function toTdText(text: unknown, entities: unknown = [], maximum = 4096): TdValue {
  if (typeof text !== 'string' || text.length > maximum || !Array.isArray(entities) || entities.length > 100) throw fail();
  const mapped = entities.map((entity): TdValue => {
    if (!entity || typeof entity !== 'object' || typeof entity.type !== 'string' || !Object.hasOwn(TYPES, entity.type)) throw fail();
    const { offset, length } = entity;
    if (!Number.isInteger(offset) || !Number.isInteger(length) || offset < 0 || length <= 0 || offset + length > text.length) throw fail();
    // No partir un par sustituto: Telegram mide offsets UTF-16, no puntos de código.
    const splitsPair = (index: number) => index > 0 && index < text.length && /[\uD800-\uDBFF]/.test(text[index - 1]) && /[\uDC00-\uDFFF]/.test(text[index]);
    if (splitsPair(offset) || splitsPair(offset + length)) throw fail();
    const type: TdValue = { _: `textEntityType${TYPES[entity.type]}` };
    if (entity.type === 'link') {
      if (typeof entity.url !== 'string' || entity.url.length > 2048 || !/^(?:https?:\/\/|tg:\/\/|mailto:)/i.test(entity.url)) throw fail();
      type.url = entity.url;
    }
    if (entity.type === 'preCode') {
      if (typeof entity.language !== 'string' || entity.language.length > 64) throw fail();
      type.language = entity.language;
    }
    if (entity.type === 'mentionName' || entity.type === 'customEmoji') {
      const value = entity.type === 'mentionName' ? entity.userId : entity.customEmojiId;
      if (typeof value !== 'string' || !/^[1-9]\d{0,19}$/.test(value)) throw fail();
      type[entity.type === 'mentionName' ? 'user_id' : 'custom_emoji_id'] = value;
    }
    return { _: 'textEntity', offset, length, type };
  });
  return { _: 'formattedText', text, entities: mapped };
}

/**
 * Las veinticuatro entidades del esquema de TDLib, con los mismos nombres que salen del puente:
 * `NativeSnapshot.entities` (`:519`). No es el mapa de escritura —la pantalla no compone marcas de
 * tiempo ni fechas—, así que las cinco que allí faltan (`cashtag`, `bankCard`, `tonAddress`,
 * `mediaTimestamp`, `dateTime`) están todas aquí.
 */
const LECTURA: Record<string, string> = {
  textEntityTypeBold: 'bold', textEntityTypeItalic: 'italic', textEntityTypeUnderline: 'underline',
  textEntityTypeStrikethrough: 'strikethrough', textEntityTypeSpoiler: 'spoiler', textEntityTypeCode: 'code',
  textEntityTypePre: 'pre', textEntityTypePreCode: 'preCode', textEntityTypeBlockQuote: 'blockquote',
  textEntityTypeExpandableBlockQuote: 'expandableBlockquote', textEntityTypeTextUrl: 'link', textEntityTypeUrl: 'link',
  textEntityTypeMention: 'mention', textEntityTypeMentionName: 'mentionName', textEntityTypeHashtag: 'hashtag',
  textEntityTypeCashtag: 'cashtag', textEntityTypeBotCommand: 'botCommand', textEntityTypeEmailAddress: 'email',
  textEntityTypePhoneNumber: 'phone', textEntityTypeBankCardNumber: 'bankCard', textEntityTypeTonAddress: 'tonAddress',
  textEntityTypeCustomEmoji: 'customEmoji', textEntityTypeMediaTimestamp: 'mediaTimestamp', textEntityTypeDateTime: 'dateTime',
};

/** `NativeSnapshot.limit` (`:552`): el mismo corte con el punto suspensivo, para que lo servido cuadre con lo pintado. */
export const recorta = (valor: string, max: number) => (valor.length > max ? `${valor.slice(0, max)}…` : valor);

/**
 * `NativeSnapshot.entities(FormattedText)` (`:515-533`): entra el `formattedText` entero, no solo sus
 * entidades, porque la `textEntityTypeUrl` pelada no lleva dirección —Android la recorta del texto (`:523`)
 * y la pantalla necesita el `href` para volver a hacer clicnable el enlace.
 */
export function fromTdEntities(formatted: unknown): TdValue[] {
  const source = (formatted && typeof formatted === 'object' ? formatted : {}) as TdValue;
  if (!Array.isArray(source.entities)) return [];
  const texto = typeof source.text === 'string' ? source.text : '';
  return source.entities.flatMap((entity: TdValue) => {
    const kind = LECTURA[entity?.type?._];
    // `:517`: sin offsets enteros y dentro del texto no hay envoltorio que pintar.
    if (!kind || !Number.isInteger(entity.offset) || entity.offset < 0 || !Number.isInteger(entity.length) || entity.length <= 0) return [];
    const type = entity.type;
    const pelada = kind === 'link' && typeof type.url !== 'string' && entity.offset + entity.length <= texto.length;
    return [{
      type: kind, offset: entity.offset, length: entity.length,
      ...(typeof type.url === 'string' && type.url ? { url: recorta(type.url, 2048) } : {}),
      ...(pelada ? { url: recorta(texto.slice(entity.offset, entity.offset + entity.length), 2048) } : {}),
      ...(type.user_id != null ? { userId: String(type.user_id) } : {}),
      ...(type.custom_emoji_id != null ? { customEmojiId: String(type.custom_emoji_id) } : {}),
      ...(Number.isInteger(type.media_timestamp) ? { mediaTimestamp: type.media_timestamp } : {}),
      ...(Number.isInteger(type.unix_time) ? { unixTime: type.unix_time } : {}),
      ...(type.formatting_type?._ === 'dateTimeFormattingTypeRelative' ? { dateTimeType: 'relative' } : {}),
      ...(type.formatting_type?._ === 'dateTimeFormattingTypeAbsolute' ? { dateTimeType: 'absolute' } : {}),
      ...(typeof type.language === 'string' && type.language.trim() ? { language: recorta(type.language, 32) } : {}),
    }];
  });
}

/**
 * Las clases que un borrador puede volver a casa. Android no tiene este problema porque su `draftEmojis`
 * (`NativeSnapshot.java:66-75`) recorta la proyección a los emojis personalizados y nada más; aquí el
 * compositor conserva las marcas al recargar, así que se guarda lo que `toTdText` sabe escribir y se tira
 * lo demás. Sin el recorte, un borrador con una almohadilla —que Telegram detecta y guarda— se reenviaría
 * entero y `send.text` contestaría «El texto o sus entidades de formato no son válidos».
 */
export function fromTdDraft(formatted: unknown): TdValue[] {
  return fromTdEntities(formatted).filter(entity => Object.hasOwn(TYPES, entity.type));
}
