import { describe, expect, it } from 'vitest';
import { messageRow } from '@wrgram/telegram';
import { mapTdMessage } from './tdlib';
import { richMessage, richPlain, richSummary, richText } from './web-rich';

/**
 * La ronda EW sube el mensaje con formato de Telegram a la web. Las aserciones van contra el árbol JSON que
 * TDLib devuelve (`richTextBold`, `pageBlockPhoto`, `alternative_text`), porque lo que se compara con Android es
 * la proyección: `NativeSnapshot.java:256-374` para la ficha y `RichMessages.java:10-104` para la línea de la lista.
 */

const texto = (text: unknown) => ({ _: 'richTextText', text });
const envoltorio = (tipo: string, text: unknown, extras: Record<string, unknown> = {}) => ({ _: tipo, text, ...extras });
const foto = { sizes: [{ type: 'x', width: 800, height: 600, photo: { id: 71, local: { is_downloading_completed: true } } }] };
const mensaje = (content: unknown) => ({ _: 'message', id: '9', chat_id: '100', date: 1_700_000_000, is_outgoing: false, sender_id: { _: 'messageSenderUser', user_id: '5' }, content });
const rico = (...blocks: unknown[]) => ({ _: 'messageRichMessage', message: { blocks, is_rtl: false, is_full: true } });

describe('el árbol RichText aplanado', () => {
  it('escribe el texto plano y las cadena de partes en orden', () => {
    expect(richText(texto('Hola')).text).toBe('Hola');
    expect(richText({ _: 'richTexts', texts: [texto('Uno'), texto(' dos')] })).toEqual({ text: 'Uno dos', entities: [] });
  });

  it('anida las marcas y mide cada una desde donde empieza', () => {
    const { text, entities } = richText(envoltorio('richTextBold', { _: 'richTexts', texts: [texto('A'), envoltorio('richTextItalic', texto('B')), texto('C')] }));
    expect(text).toBe('ABC');
    // `NativeSnapshot.java:318-327`: la marca de dentro se escribe antes que la de fuera, porque el puente mide al hijo y luego se mide a sí mismo.
    expect(entities).toEqual([{ type: 'italic', offset: 1, length: 1 }, { type: 'bold', offset: 0, length: 3 }]);
  });

  it('saca la dirección del enlace y la del nombre mencionado', () => {
    expect(richText(envoltorio('richTextUrl', texto('webrom'), { url: 'https://webrom.cc' })).entities).toEqual([{ type: 'link', offset: 0, length: 6, url: 'https://webrom.cc' }]);
    expect(richText(envoltorio('richTextMention', texto('@ana'), { username: 'ana' })).entities).toEqual([{ type: 'mention', offset: 0, length: 4, url: 'https://t.me/ana' }]);
    expect(richText(envoltorio('richTextMentionName', texto('Ana'), { user_id: '77' })).entities).toEqual([{ type: 'mentionName', offset: 0, length: 3, userId: '77' }]);
    expect(richText(envoltorio('richTextAnchorLink', texto('salto'), { anchor_name: 'a', url: 'https://x.cc' })).entities).toEqual([{ type: 'link', offset: 0, length: 5, url: 'https://x.cc' }]);
    expect(richText(envoltorio('richTextReferenceLink', texto('ver'), { reference_name: 'r', url: 'https://y.cc' })).entities).toEqual([{ type: 'link', offset: 0, length: 3, url: 'https://y.cc' }]);
  });

  it('pisa el emoji personalizado con su texto alternativo, o con el destello', () => {
    const conTexto = richText({ _: 'richTexts', texts: [texto('x'), { _: 'richTextCustomEmoji', custom_emoji_id: '5', alternative_text: '🎉' }] });
    expect(conTexto.text).toBe('x🎉');
    expect(conTexto.entities).toEqual([{ type: 'customEmoji', offset: 1, length: 2, customEmojiId: '5' }]);
    const sinTexto = richText({ _: 'richTextCustomEmoji', custom_emoji_id: '5' });
    expect(sinTexto.text).toBe('✨');
  });

  it('encierra la fórmula entre dólares y calla el icono, el ancla y la referencia', () => {
    expect(richText({ _: 'richTextMathematicalExpression', expression: 'a^2' }).text).toBe('$a^2$');
    expect(richText({ _: 'richTextIcon', icon: {} })).toEqual({ text: '', entities: [] });
    expect(richText({ _: 'richTextAnchor', name: 'x' })).toEqual({ text: '', entities: [] });
    expect(richText(envoltorio('richTextReference', texto('uno')))).toEqual({ text: 'uno', entities: [] });
  });

  it('lee la hora con su marca absoluta o relativa', () => {
    const { entities } = richText(envoltorio('richTextDateTime', texto('mañana'), { unix_time: 1_700_000_000, formatting_type: { _: 'dateTimeFormattingTypeRelative' } }));
    expect(entities).toEqual([{ type: 'dateTime', offset: 0, length: 6, unixTime: 1_700_000_000, dateTimeType: 'relative' }]);
    expect(richText(envoltorio('richTextDateTime', texto('ayer'), { unix_time: 5, formatting_type: { _: 'dateTimeFormattingTypeAbsolute' } })).entities[0].dateTimeType).toBe('absolute');
  });

  it('aplasta el botón y la mitad nueva del diff, como el puente', () => {
    expect(richText({ _: 'richTextButton', button: { _: 'inlineButton', text: texto('Abrir') } }).text).toBe('Abrir');
    expect(richText({ _: 'richTextDiff', text: texto('nuevo'), old_text: texto('viejo') }).text).toBe('nuevo');
  });

  it('recorta la dirección larga y la fórmula larga', () => {
    expect(richText(envoltorio('richTextUrl', texto('l'), { url: `https://x/${'y'.repeat(3000)}` })).entities[0].url).toHaveLength(2049);
    expect(richText({ _: 'richTextMathematicalExpression', expression: 'e'.repeat(3000) }).text).toHaveLength(2003);
  });

  it('la cadena suelta del puente deja las mismas marcas que la ficha', () => {
    expect(richPlain(envoltorio('richTextBold', { _: 'richTexts', texts: [texto('Hola '), { _: 'richTextCustomEmoji', custom_emoji_id: '1', alternative_text: '' }] }))).toBe('Hola ✨');
    expect(richPlain({ _: 'richTextButton', button: { _: 'inlineButton', text: texto('Ir') } })).toBe('Ir');
    expect(richPlain(undefined)).toBe('');
  });
});

describe('la ficha de bloques de página', () => {
  it('sale con las tres claves del puente y nada sin bloques', () => {
    expect(richMessage({ _: 'messageText', text: { text: 'no' } })).toBeUndefined();
    expect(richMessage(rico())).toBeUndefined();
    expect(richMessage({ _: 'messageRichMessage', message: { blocks: [{ _: 'pageBlockAnchor', name: 'x' }] } })).toBeUndefined();
    expect(richMessage({ _: 'messageRichMessage', message: { blocks: [{ _: 'pageBlockDivider' }], is_rtl: true, is_full: false } })).toEqual({ rtl: true, full: false, blocks: [{ type: 'divider' }] });
  });

  it('proyecta los once bloques de texto con su tipo', () => {
    const ficha = richMessage(rico(
      { _: 'pageBlockTitle', title: texto('T') }, { _: 'pageBlockSubtitle', subtitle: texto('S') },
      { _: 'pageBlockHeader', header: texto('H') }, { _: 'pageBlockSubheader', subheader: texto('h') },
      { _: 'pageBlockSectionHeading', text: texto('Se'), size: 2 }, { _: 'pageBlockKicker', kicker: texto('K') },
      { _: 'pageBlockParagraph', text: texto('P') }, { _: 'pageBlockFooter', footer: texto('F') },
      { _: 'pageBlockThinking', text: texto('R') }, { _: 'pageBlockPullQuote', text: texto('C') },
      { _: 'pageBlockAuthorDate', author: texto('Ana'), publish_date: 1_700_000_000 },
    ))!;
    expect(ficha.blocks.map(block => block.type)).toEqual(['title', 'subtitle', 'header', 'subheader', 'sectionHeading', 'kicker', 'paragraph', 'footer', 'thinking', 'pullQuote', 'authorDate']);
    expect(ficha.blocks[4]).toMatchObject({ size: 2 });
    expect(ficha.blocks[10]).toMatchObject({ text: 'Ana', date: 1_700_000_000 });
  });

  it('pone el idioma del bloque de código solo cuando lo hay', () => {
    const ficha = richMessage(rico({ _: 'pageBlockPreformatted', text: texto('let a = 1'), language: 'javascript' }, { _: 'pageBlockPreformatted', text: texto('x'), language: '  ' }))!;
    expect(ficha.blocks[0]).toMatchObject({ type: 'pre', language: 'javascript' });
    expect(ficha.blocks[1].language).toBeUndefined();
  });

  it('lleva el crédito de la cita y de la cita desplegable, y nada si está vacío', () => {
    const ficha = richMessage(rico(
      { _: 'pageBlockBlockQuote', blocks: [{ _: 'pageBlockParagraph', text: { _: 'richTexts', texts: [texto('Cita')] } }], credit: texto('  ') },
      { _: 'pageBlockExpandableBlockQuote', text: texto('Otra'), credit: texto('Fuente') },
    ))!;
    expect(ficha.blocks[0]).toEqual({ type: 'blockquote', blocks: [{ type: 'paragraph', text: 'Cita', entities: [] }] });
    expect(ficha.blocks[1]).toMatchObject({ type: 'expandableBlockquote', text: 'Otra', credit: 'Fuente' });
  });

  it('anida la lista con su etiqueta, su casilla y su contenido', () => {
    const ficha = richMessage(rico({ _: 'pageBlockList', items: [{ label: 'uno', has_checkbox: true, is_checked: true, blocks: [{ _: 'pageBlockParagraph', text: texto('dentro') }] }, null] }))!;
    expect(ficha.blocks[0]).toEqual({ type: 'list', items: [{ label: 'uno', checkbox: true, checked: true, blocks: [{ type: 'paragraph', text: 'dentro', entities: [] }] }] });
  });

  it('proyecta el medio del bloque con el mismo reproductor que la fila', () => {
    const ficha = richMessage(rico(
      { _: 'pageBlockPhoto', photo: foto, caption: { text: texto('Foto'), credit: texto('Autoría') }, has_spoiler: true },
      { _: 'pageBlockVideo', video: { video: { id: 72, original_size: 100 }, thumbnail: undefined }, caption: { text: texto('Vídeo') }, need_autoplay: true, is_looped: true },
      { _: 'pageBlockVoiceNote', voice_note: { voice: { id: 73 }, mime_type: 'audio/ogg' } },
    ))!;
    expect(ficha.blocks[0]).toMatchObject({ type: 'photo', spoiler: true, caption: 'Foto', captionEntities: [], credit: 'Autoría', media: { kind: 'image', id: 71 } });
    expect(ficha.blocks[1]).toMatchObject({ type: 'video', autoplay: true, looped: true, caption: 'Vídeo' });
    expect(ficha.blocks[2]).toMatchObject({ type: 'voiceNote', media: { kind: 'audio', id: 73 } });
  });

  it('envuelve la portada y tira del ancla', () => {
    const ficha = richMessage(rico({ _: 'pageBlockCover', cover: { _: 'pageBlockTitle', title: texto('Portada') } }, { _: 'pageBlockAnchor', name: 'salto' }, { _: 'pageBlockDivider' }))!;
    expect(ficha.blocks).toEqual([{ type: 'cover', block: { type: 'title', text: 'Portada', entities: [] } }, { type: 'divider' }]);
  });

  it('sirve el incrustado con su dirección y su póster, y la publicación con sus bloques', () => {
    const ficha = richMessage(rico(
      { _: 'pageBlockEmbedded', url: 'https://x.cc', poster_photo: foto, caption: { text: texto('Pie') } },
      { _: 'pageBlockEmbeddedPost', url: 'https://x.cc', author: 'Ana', date: 1_700_000_000, blocks: [{ _: 'pageBlockParagraph', text: texto('Cuerpo') }], caption: { text: texto('Pie 2') } },
    ))!;
    expect(ficha.blocks[0]).toMatchObject({ type: 'embedded', url: 'https://x.cc', caption: 'Pie', media: { kind: 'image' } });
    expect(ficha.blocks[1]).toMatchObject({ type: 'embeddedPost', author: 'Ana', date: 1_700_000_000, blocks: [{ type: 'paragraph', text: 'Cuerpo' }] });
  });

  it('pone el enlace de chat con su usuario y su foto, y el mapa con su coordenada', () => {
    const ficha = richMessage(rico(
      { _: 'pageBlockChatLink', title: 'Noticias', username: 'noticias', photo: { small: { id: 81 }, big: { id: 82 } } },
      { _: 'pageBlockMap', location: { latitude: 40.4, longitude: -3.7 }, caption: { text: texto('Aquí') } },
      { _: 'pageBlockMap' },
    ))!;
    expect(ficha.blocks[0]).toMatchObject({ type: 'chatLink', title: 'Noticias', username: 'noticias', media: { kind: 'image', name: 'Noticias' } });
    expect(ficha.blocks[1]).toMatchObject({ latitude: 40.4, longitude: -3.7, caption: 'Aquí' });
    expect(ficha.blocks[2].latitude).toBeUndefined();
  });

  it('mantiene el hueco de una celda ausente y las tres marcas de la tabla', () => {
    const ficha = richMessage(rico({ _: 'pageBlockTable', cells: [[{ text: texto('Cab'), is_header: true, colspan: 2, rowspan: 1 }, null], null], is_bordered: true, caption: { text: texto('Tabla') } }))!;
    expect(ficha.blocks[0]).toMatchObject({
      type: 'table', bordered: true, striped: false, compact: false, caption: 'Tabla',
      cells: [[{ text: 'Cab', entities: [], header: true, colspan: 2, rowspan: 1 }, null], []],
    });
  });

  it('despliega el detalle y los relacionados, con sus recortes', () => {
    const ficha = richMessage(rico(
      { _: 'pageBlockDetails', header: texto('Más'), blocks: [{ _: 'pageBlockDivider' }], is_open: true },
      { _: 'pageBlockRelatedArticles', header: texto('Relacionados'), articles: [{ url: `https://x/${'y'.repeat(3000)}`, title: 't'.repeat(300), description: 'd'.repeat(700), author: 'a'.repeat(300), publish_date: 1_700_000_000, photo: foto }, null] },
    ))!;
    expect(ficha.blocks[0]).toMatchObject({ type: 'details', text: 'Más', open: true, blocks: [{ type: 'divider' }] });
    expect(ficha.blocks[1]).toMatchObject({ type: 'relatedArticles', header: 'Relacionados' });
    expect(ficha.blocks[1].articles).toHaveLength(1);
    expect(ficha.blocks[1].articles![0]).toMatchObject({ title: `${'t'.repeat(240)}…`, description: `${'d'.repeat(600)}…`, author: `${'a'.repeat(200)}…`, date: 1_700_000_000, media: { kind: 'image' } });
    expect(ficha.blocks[1].articles![0].url).toHaveLength(2049);
  });

  it('lista los botones y solo los vivos tienen dirección', () => {
    const ficha = richMessage(rico({ _: 'pageBlockButtonRow', buttons: [{ _: 'inlineButton', text: texto('Abrir'), type: { _: 'inlineKeyboardButtonTypeUrl', url: 'https://x.cc' } }, { _: 'inlineButton', text: texto('Muerto'), type: { _: 'inlineButtonTypeText' } }, null] }))!;
    expect(ficha.blocks[0]).toEqual({ type: 'buttons', buttons: [{ text: 'Abrir', url: 'https://x.cc' }, { text: 'Muerto' }] });
  });

  it('anuncia como no compatible el bloque que el puente no conoce', () => {
    expect(richMessage(rico({ _: 'pageBlockPoll', poll: {} }))!.blocks).toEqual([{ type: 'unsupported' }]);
  });
});

describe('la línea de la lista de chats', () => {
  it('cabecea, junta los pies y baja al contenido anidado', () => {
    const content = rico(
      { _: 'pageBlockTitle', title: texto('Informe') },
      { _: 'pageBlockCollage', blocks: [{ _: 'pageBlockPhoto', photo: foto, caption: { text: texto('Una foto') } }] },
      { _: 'pageBlockList', items: [{ label: 'no sale', blocks: [{ _: 'pageBlockParagraph', text: texto('si sale') }] }] },
      { _: 'pageBlockChatLink', title: 'Canal' },
      { _: 'pageBlockMathematicalExpression', expression: 'x=y' },
      { _: 'pageBlockTable', cells: [[{ text: texto('celda') }]] },
    );
    expect(richSummary(content)).toBe('Informe Una foto si sale Canal x=y celda');
  });

  it('colapsa los saltos y corta en cuatrocientos', () => {
    const largo = 'a'.repeat(500);
    expect(richSummary(rico({ _: 'pageBlockParagraph', text: texto(`uno\n  dos   ${largo}`) }))).toBe(`uno dos ${'a'.repeat(392)}…`);
    expect(richSummary(rico())).toBe('');
  });

  it('no baja de ocho niveles de anidamiento', () => {
    let bloque: unknown = { _: 'pageBlockParagraph', text: texto('fondo') };
    for (let nivel = 0; nivel < 9; nivel += 1) bloque = { _: 'pageBlockDetails', header: texto(''), blocks: [bloque] };
    expect(richSummary(rico(bloque))).toBe('');
  });
});

describe('la fila del mensaje enriquecido', () => {
  it('lleva la ficha bajo `rich` y el resumen como texto', () => {
    const row = mapTdMessage(mensaje(rico({ _: 'pageBlockTitle', title: texto('Titular') }, { _: 'pageBlockParagraph', text: envoltorio('richTextBold', texto('cuerpo')) })), '42', 'Ana');
    expect(row.kind).toBe('text');
    expect(row.text).toBe('Titular cuerpo');
    expect(row.web?.rich).toEqual({ rtl: false, full: true, blocks: [{ type: 'title', text: 'Titular', entities: [] }, { type: 'paragraph', text: 'cuerpo', entities: [{ type: 'bold', offset: 0, length: 6 }] }] });
    expect(messageRow(row).rich?.blocks[1].entities).toEqual([{ type: 'bold', offset: 0, length: 6 }]);
  });

  it('no proyecta ficha si el mensaje es temporal, y nunca se queda sin texto', () => {
    const vacio = mapTdMessage(mensaje({ _: 'messageRichMessage', message: { blocks: [{ _: 'pageBlockAnchor', name: 'x' }] } }), '42', 'Ana');
    expect(vacio.text).toBe('Mensaje con formato de Telegram');
    expect(vacio.web?.rich).toBeUndefined();
    const temporal = mapTdMessage({ ...mensaje(rico({ _: 'pageBlockDivider' })), self_destruct_type: { _: 'selfDestructTypeJustDownload' } }, '42', 'Ana');
    expect(temporal.web?.rich).toBeUndefined();
  });
});
