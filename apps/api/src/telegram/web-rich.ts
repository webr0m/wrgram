import { messageMedia, photoMedia, type WebRichArticle, type WebRichBlock, type WebRichCell, type WebRichEntity, type WebRichListItem, type WebRichMessage } from '@wrgram/telegram';
import { recorta, type TdValue } from './web-text';

/**
 * El mensaje con formato de Telegram (`messageRichMessage`) proyectado para la web. Android lo reparte en dos
 * sitios: `NativeSnapshot.java:256-374` convierte el árbol `PageBlock`/`RichText` en la ficha que pinta
 * `RichMessage.tsx`, y `RichMessages.java:10-41` saca de él la línea que se lee en la lista de chats. Aquí vive
 * lo mismo: sin este módulo el renderer de la pantalla no tenía quien lo alimentara y la burbuja salía vacía.
 */

const str = (value: unknown): string => (typeof value === 'string' ? value : value == null ? '' : String(value));
const list = (value: unknown): TdValue[] => (Array.isArray(value) ? value.filter(item => item && typeof item === 'object') : []);
/** `RichMessages.java:96`: `value(text)` del puente —nada nulo, nada `undefined` escrito en la cadena. */
const value = (text: unknown): string => str(text);

/**
 * `NativeSnapshot.richChild` (`NativeSnapshot.java:350-374`): los veintitrés envoltorios del puente, que en el
 * esquema de TDLib llevan todos el hijo bajo la misma clave `text`. Lo que no está aquí no tiene hijo que aplanar.
 */
const ENVOLTORIOS = new Set(['richTextBold', 'richTextItalic', 'richTextUnderline', 'richTextStrikethrough', 'richTextSpoiler',
  'richTextSubscript', 'richTextSuperscript', 'richTextMarked', 'richTextFixed', 'richTextDateTime', 'richTextMention',
  'richTextHashtag', 'richTextCashtag', 'richTextBankCardNumber', 'richTextTonAddress', 'richTextBotCommand',
  'richTextMentionName', 'richTextUrl', 'richTextEmailAddress', 'richTextPhoneNumber', 'richTextReference',
  'richTextReferenceLink', 'richTextAnchorLink',
]);

/** `NativeSnapshot.richType` (`NativeSnapshot.java:329-349`): la marca que la pantalla sabe envolver; lo demás se tira. */
const MARCA: Record<string, string> = {
  richTextBold: 'bold', richTextItalic: 'italic', richTextUnderline: 'underline', richTextStrikethrough: 'strikethrough',
  richTextSpoiler: 'spoiler', richTextFixed: 'code', richTextDateTime: 'dateTime', richTextMention: 'mention',
  richTextHashtag: 'hashtag', richTextCashtag: 'cashtag', richTextBankCardNumber: 'bankCard', richTextTonAddress: 'tonAddress',
  richTextBotCommand: 'botCommand', richTextMentionName: 'mentionName', richTextUrl: 'link', richTextEmailAddress: 'email',
  richTextPhoneNumber: 'phone', richTextReferenceLink: 'link', richTextAnchorLink: 'link',
};

/** `RichMessages.plain` (`RichMessages.java:17-28`): solo la cadena, sin marcas ni ids. */
export function richPlain(node: TdValue | undefined): string {
  if (!node || typeof node._ !== 'string') return '';
  if (node._ === 'richTextText') return value(node.text);
  if (node._ === 'richTexts') return list(node.texts).map(richPlain).join('');
  if (node._ === 'richTextCustomEmoji') { const alt = value(node.alternative_text); return alt || '✨'; }
  if (node._ === 'richTextMathematicalExpression') return `$${value(node.expression)}$`;
  if (node._ === 'richTextIcon' || node._ === 'richTextAnchor') return '';
  if (node._ === 'richTextDiff') return richPlain(node.text);
  if (node._ === 'richTextButton') return richPlain(node.button?.text);
  return ENVOLTORIOS.has(node._) ? richPlain(node.text) : '';
}

/**
 * `NativeSnapshot.flattenRich` (`NativeSnapshot.java:306-328`): el árbol escrito sobre el acumulador. La longitud
 * de la marca se mide después de aplanar al hijo, así que un envoltorio anidado queda dentro del suyo, que es lo
 * que hace que `**_negrita en cursiva_**` se pinte con las dos.
 */
function flatten(node: TdValue | undefined, out: { s: string; entities: WebRichEntity[] }): void {
  if (!node || typeof node._ !== 'string') return;
  if (node._ === 'richTextText') { out.s += value(node.text); return; }
  if (node._ === 'richTexts') { for (const part of list(node.texts)) flatten(part, out); return; }
  if (node._ === 'richTextCustomEmoji') {
    const alt = value(node.alternative_text) || '✨';
    const start = out.s.length;
    out.s += alt;
    out.entities.push({ type: 'customEmoji', offset: start, length: out.s.length - start, customEmojiId: String(node.custom_emoji_id ?? 0) });
    return;
  }
  if (node._ === 'richTextIcon' || node._ === 'richTextAnchor') return;
  if (node._ === 'richTextMathematicalExpression') { out.s += `$${recorta(value(node.expression), 2000)}$`; return; }
  if (node._ === 'richTextButton') { flatten(node.button?.text, out); return; }
  if (node._ === 'richTextDiff') { flatten(node.text, out); return; }
  const kind = MARCA[node._];
  if (!ENVOLTORIOS.has(node._)) return;
  const start = out.s.length;
  flatten(node.text, out);
  const length = out.s.length - start;
  if (length <= 0 || !kind) return;
  const entity: WebRichEntity = { type: kind, offset: start, length };
  if (node._ === 'richTextUrl') entity.url = recorta(str(node.url), 2048);
  else if (node._ === 'richTextMention') entity.url = `https://t.me/${str(node.username)}`;
  else if (node._ === 'richTextMentionName') entity.userId = String(node.user_id ?? 0);
  else if (node._ === 'richTextDateTime') {
    entity.unixTime = Number(node.unix_time) || 0;
    if (node.formatting_type?._ === 'dateTimeFormattingTypeRelative') entity.dateTimeType = 'relative';
    else if (node.formatting_type?._ === 'dateTimeFormattingTypeAbsolute') entity.dateTimeType = 'absolute';
  } else if (node._ === 'richTextReferenceLink' || node._ === 'richTextAnchorLink') entity.url = recorta(str(node.url), 2048);
  out.entities.push(entity);
}

/** `NativeSnapshot.richText` (`NativeSnapshot.java:305`): la cadena y sus entidades, siempre las dos claves. */
export function richText(node: TdValue | undefined): { text: string; entities: WebRichEntity[] } {
  const out = { s: '', entities: [] as WebRichEntity[] };
  flatten(node, out);
  return { text: out.s, entities: out.entities };
}

/** `NativeSnapshot.java:303`: el pie del bloque, que lleva su crédito aparte y solo cuando dice algo. */
function richCaption(item: WebRichBlock, caption: TdValue | undefined): void {
  if (!caption || typeof caption !== 'object') return;
  const text = richText(caption.text);
  if (text.text) { item.caption = text.text; item.captionEntities = text.entities; }
  const credit = richPlain(caption.credit);
  if (credit.trim()) item.credit = recorta(credit, 200);
}

/**
 * `NativeSnapshot.richMedia` (`NativeSnapshot.java:304`): un bloque de página se proyecta con el mismo medio que
 * una fila normal, y por eso Android se inventa un `MessagePhoto`/`MessageVideo` con el pie vacío. Aquí la
 * invención es idéntica: si se pasara el bloque suelto, `messageMedia` no reconocería ningún `messageContent`.
 */
function richMedia(type: string, content: TdValue, caption: TdValue | undefined, spoiler?: boolean, autoplay?: boolean, looped?: boolean): WebRichBlock {
  const item: WebRichBlock = { type };
  const media = messageMedia(content);
  if (media) item.media = media;
  richCaption(item, caption);
  if (spoiler) item.spoiler = true;
  if (autoplay) item.autoplay = true;
  if (looped) item.looped = true;
  return item;
}
const pieza = (kind: string, field: string, media: TdValue | undefined): TdValue => ({ content: { _: kind, [field]: media, caption: { text: '', entities: [] } } });

/** `NativeSnapshot.richTextBlock` (`NativeSnapshot.java:302`): el bloque de texto suelto, tipo incluido. */
function richTextBlock(type: string, node: TdValue | undefined): WebRichBlock {
  const { text, entities } = richText(node);
  return { type, text, entities };
}

/** `NativeSnapshot.richBlock` (`NativeSnapshot.java:262-299`): la tabla de casos del puente, bloque por bloque. */
function richBlock(block: TdValue | undefined, depth = 0): WebRichBlock | undefined {
  if (!block || typeof block._ !== 'string') return undefined;
  const tipo = block._; if (depth > 8) return { type: 'unsupported' };
  if (tipo === 'pageBlockTitle') return richTextBlock('title', block.title);
  if (tipo === 'pageBlockSubtitle') return richTextBlock('subtitle', block.subtitle);
  if (tipo === 'pageBlockHeader') return richTextBlock('header', block.header);
  if (tipo === 'pageBlockSubheader') return richTextBlock('subheader', block.subheader);
  if (tipo === 'pageBlockSectionHeading') return { ...richTextBlock('sectionHeading', block.text), size: Number(block.size) || 0 };
  if (tipo === 'pageBlockKicker') return richTextBlock('kicker', block.kicker);
  if (tipo === 'pageBlockParagraph') return richTextBlock('paragraph', block.text);
  if (tipo === 'pageBlockPreformatted') {
    const item = richTextBlock('pre', block.text);
    const language = str(block.language);
    if (language.trim()) item.language = recorta(language, 32);
    return item;
  }
  if (tipo === 'pageBlockFooter') return richTextBlock('footer', block.footer);
  if (tipo === 'pageBlockThinking') return richTextBlock('thinking', block.text);
  if (tipo === 'pageBlockPullQuote') return richTextBlock('pullQuote', block.text);
  if (tipo === 'pageBlockExpandableBlockQuote') {
    const item: WebRichBlock = Array.isArray(block.blocks) ? { type: 'expandableBlockquote', blocks: richBlocks(block.blocks, depth + 1) } : richTextBlock('expandableBlockquote', block.text);
    const credit = richPlain(block.credit);
    if (credit.trim()) item.credit = recorta(credit, 200);
    return item;
  }
  if (tipo === 'pageBlockAuthorDate') return { ...richTextBlock('authorDate', block.author), date: Number(block.publish_date) || 0 };
  if (tipo === 'pageBlockDivider') return { type: 'divider' };
  if (tipo === 'pageBlockMathematicalExpression') return { type: 'math', text: recorta(str(block.expression), 2000) };
  if (tipo === 'pageBlockAnchor') return undefined;
  if (tipo === 'pageBlockList') {
    const items: WebRichListItem[] = list(block.items).map(item => ({
      label: recorta(str(item.label), 80), checkbox: item.has_checkbox === true, checked: item.is_checked === true, blocks: richBlocks(item.blocks, depth + 1),
    }));
    return { type: 'list', items };
  }
  if (tipo === 'pageBlockBlockQuote') {
    const item: WebRichBlock = { type: 'blockquote', blocks: richBlocks(block.blocks, depth + 1) };
    const credit = richPlain(block.credit);
    if (credit.trim()) item.credit = recorta(credit, 200);
    return item;
  }
  if (tipo === 'pageBlockPhoto') return richMedia('photo', pieza('messagePhoto', 'photo', block.photo), block.caption, block.has_spoiler === true);
  if (tipo === 'pageBlockVideo') return richMedia('video', pieza('messageVideo', 'video', block.video), block.caption, block.has_spoiler === true, block.need_autoplay === true, block.is_looped === true);
  if (tipo === 'pageBlockAnimation') return richMedia('animation', pieza('messageAnimation', 'animation', block.animation), block.caption, block.has_spoiler === true, block.need_autoplay === true);
  if (tipo === 'pageBlockAudio') return richMedia('audio', pieza('messageAudio', 'audio', block.audio), block.caption);
  if (tipo === 'pageBlockDocument') return richMedia('document', pieza('messageDocument', 'document', block.document), block.caption);
  if (tipo === 'pageBlockVoiceNote') return richMedia('voiceNote', pieza('messageVoiceNote', 'voice_note', block.voice_note), block.caption);
  if (tipo === 'pageBlockCover') {
    const inner = richBlock(block.cover, depth + 1);
    return inner ? { type: 'cover', block: inner } : undefined;
  }
  if (tipo === 'pageBlockEmbedded') {
    const item: WebRichBlock = { type: 'embedded', url: recorta(str(block.url), 2048) };
    const poster = messageMedia(pieza('messagePhoto', 'photo', block.poster_photo));
    if (poster) item.media = poster;
    richCaption(item, block.caption);
    return item;
  }
  if (tipo === 'pageBlockEmbeddedPost') {
    const item: WebRichBlock = { type: 'embeddedPost', url: recorta(str(block.url), 2048), author: recorta(str(block.author), 200), date: Number(block.date) || 0, blocks: richBlocks(block.blocks, depth + 1) };
    richCaption(item, block.caption);
    return item;
  }
  if (tipo === 'pageBlockCollage') { const item: WebRichBlock = { type: 'collage', blocks: richBlocks(block.blocks, depth + 1) }; richCaption(item, block.caption); return item; }
  if (tipo === 'pageBlockSlideshow') { const item: WebRichBlock = { type: 'slideshow', blocks: richBlocks(block.blocks, depth + 1) }; richCaption(item, block.caption); return item; }
  if (tipo === 'pageBlockChatLink') {
    const item: WebRichBlock = { type: 'chatLink', title: recorta(str(block.title), 128) };
    const username = str(block.username);
    if (username.trim()) item.username = recorta(username, 64);
    const photo = photoMedia(block.photo, str(block.title));
    if (photo) item.media = photo;
    return item;
  }
  if (tipo === 'pageBlockTable') {
    // `:294`: una celda ausente es `JSONObject.NULL`, no un salto de fila —la retícula del `colspan` se descuadra si se tira.
    const cells: (WebRichCell | null)[][] = (Array.isArray(block.cells) ? block.cells : []).map((row: unknown) =>
      (Array.isArray(row) ? row : []).map((cell: TdValue) => (cell && typeof cell === 'object'
        ? { ...richText(cell.text), header: cell.is_header === true, colspan: Number(cell.colspan) || 0, rowspan: Number(cell.rowspan) || 0 }
        : null)));
    const item: WebRichBlock = { type: 'table', cells, bordered: block.is_bordered === true, striped: block.is_striped === true, compact: block.is_compact === true };
    if (block.caption && typeof block.caption === 'object') item.caption = richText(block.caption.text).text;
    return item;
  }
  if (tipo === 'pageBlockDetails') return { ...richTextBlock('details', block.header), blocks: richBlocks(block.blocks, depth + 1), open: block.is_open === true };
  if (tipo === 'pageBlockRelatedArticles') {
    const articles: WebRichArticle[] = list(block.articles).map(article => {
      const media = article.photo ? messageMedia(pieza('messagePhoto', 'photo', article.photo)) : undefined;
      return { url: recorta(str(article.url), 2048), title: recorta(str(article.title), 240), description: recorta(str(article.description), 600), author: recorta(str(article.author), 200), date: Number(article.publish_date) || 0, ...(media ? { media } : {}) };
    });
    const item: WebRichBlock = { type: 'relatedArticles', articles };
    if (block.header && typeof block.header === 'object') item.header = richText(block.header).text;
    return item;
  }
  if (tipo === 'pageBlockMap') {
    const item: WebRichBlock = { type: 'map' };
    if (block.location && typeof block.location === 'object') { item.latitude = Number(block.location.latitude); item.longitude = Number(block.location.longitude); }
    richCaption(item, block.caption);
    return item;
  }
  if (tipo === 'pageBlockButtonRow') {
    const buttons = list(block.buttons).map(button => ({
      text: recorta(richPlain(button.text), 128),
      ...(button.type?._ === 'inlineKeyboardButtonTypeUrl' ? { url: recorta(str(button.type.url), 2048) } : {}),
    }));
    return { type: 'buttons', buttons };
  }
  return { type: 'unsupported' };
}

/** `NativeSnapshot.richBlocks` (`NativeSnapshot.java:301`): el bloque que el puente no conoce se queda sin ficha. */
function richBlocks(blocks: unknown, depth = 0): WebRichBlock[] {
  return list(blocks).flatMap(block => {
    const item = richBlock(block, depth);
    return item ? [item] : [];
  });
}

/**
 * `NativeSnapshot.rich` (`NativeSnapshot.java:256-261`): la ficha entera, o nada. Un mensaje sin bloques, o cuyos
 * bloques no se proyectan, no tiene tarjeta que pintar, y `MessageContent.tsx:152` vuelve entonces al texto de la fila.
 */
export function richMessage(content: TdValue | undefined): WebRichMessage | undefined {
  const message = content?._ === 'messageRichMessage' ? content.message : undefined;
  if (!message || !Array.isArray(message.blocks)) return undefined;
  const blocks = richBlocks(message.blocks);
  if (!blocks.length) return undefined;
  return { rtl: message.is_rtl === true, full: message.is_full === true && richComplete(blocks), blocks };
}

/**
 * `RichMessages.collect` (`RichMessages.java:60-91`) con su tope de anidamiento (`:57`): la lista de chats se
 * alimenta de este texto, que es lo único legible de un mensaje enriquecido sin abrirlo.
 */
function collect(blocks: unknown, out: { s: string }, depth: number): void {
  if (!Array.isArray(blocks) || depth > 8) return;
  for (const block of blocks) {
    if (!block || typeof block._ !== 'string') continue;
    const tipo = block._;
    const append = (node: TdValue | undefined) => {
      const text = richPlain(node);
      if (!text.trim()) return;
      if (out.s) out.s += ' ';
      out.s += text;
    };
    if (tipo === 'pageBlockTitle') append(block.title);
    else if (tipo === 'pageBlockSubtitle') append(block.subtitle);
    else if (tipo === 'pageBlockHeader') append(block.header);
    else if (tipo === 'pageBlockSubheader') append(block.subheader);
    else if (tipo === 'pageBlockSectionHeading') append(block.text);
    else if (tipo === 'pageBlockKicker') append(block.kicker);
    else if (tipo === 'pageBlockParagraph') append(block.text);
    else if (tipo === 'pageBlockPreformatted') append(block.text);
    else if (tipo === 'pageBlockFooter') append(block.footer);
    else if (tipo === 'pageBlockThinking') append(block.text);
    else if (tipo === 'pageBlockPullQuote') append(block.text);
    else if (tipo === 'pageBlockExpandableBlockQuote') { if (Array.isArray(block.blocks)) collect(block.blocks, out, depth + 1); else append(block.text); }
    else if (tipo === 'pageBlockAuthorDate') append(block.author);
    else if (tipo === 'pageBlockBlockQuote') collect(block.blocks, out, depth + 1);
    else if (tipo === 'pageBlockList') for (const item of list(block.items)) collect(item.blocks, out, depth + 1);
    else if (tipo === 'pageBlockDetails') collect(block.blocks, out, depth + 1);
    else if (tipo === 'pageBlockCollage') collect(block.blocks, out, depth + 1);
    else if (tipo === 'pageBlockSlideshow') collect(block.blocks, out, depth + 1);
    else if (tipo === 'pageBlockEmbeddedPost') collect(block.blocks, out, depth + 1);
    else if (tipo === 'pageBlockCover') collect([block.cover], out, depth + 1);
    else if (tipo === 'pageBlockChatLink') { const title = str(block.title); if (title.trim()) { if (out.s) out.s += ' '; out.s += title; } }
    else if (['pageBlockPhoto', 'pageBlockVideo', 'pageBlockAnimation', 'pageBlockAudio', 'pageBlockVoiceNote', 'pageBlockDocument'].includes(tipo)) append(block.caption?.text);
    else if (tipo === 'pageBlockTable') for (const row of list(block.cells)) for (const cell of list(row)) append(cell?.text);
    else if (tipo === 'pageBlockMathematicalExpression') {
      const expression = value(block.expression);
      if (out.s) out.s += ' ';
      out.s += expression;
    }
  }
}

/** `RichMessages.summary` (`RichMessages.java:9-16`): colapsado, recortado a cuatrocientos y con el punto suspensivo. */
export function richSummary(content: TdValue | undefined): string {
  const blocks = content?._ === 'messageRichMessage' ? content.message?.blocks : undefined;
  const out = { s: '' };
  collect(blocks, out, 0);
  const text = out.s.replace(/\s+/g, ' ').trim();
  return text.length > 400 ? `${text.slice(0, 400)}…` : text;
}

function richComplete(blocks: WebRichBlock[]): boolean {
  return blocks.every(block => block.type !== 'unsupported' && richComplete(block.blocks ?? [])
    && (block.items ?? []).every(item => richComplete(item.blocks ?? []))
    && (!block.block || richComplete([block.block])));
}
