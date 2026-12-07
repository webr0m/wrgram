import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ReplyQuote } from './ReplyQuote';
import { QUOTE_MISMATCH, QUOTE_NOT_TEXT, QUOTE_EMPTY, clipEntities, quoteProblem, selectionQuote } from './quoteRules';

/**
 * Ronda EM · la cita al responder llega a Telegram.
 *
 * **Qué faltaba.** El puente de Android valida la selección contra el mensaje original y la manda como
 * `InputTextQuote` (`NativeBridge.java:751`, `ReplyQuote.java:23-49`, `TdSession.java:1104` y `:1130`); la web la
 * rechazaba en el brazo `send.text` con una frase suya, así que el `quote` que `App.tsx:842` ya enviaba se perdía
 * antes de llegar a TDLib. Y en la otra dirección, la proyección de la chapa (`NativeSnapshot.java:229`) no estaba:
 * `reply` llevaba escrito el id del mensaje citado, sin `replyAuthor` ni `replyQuote`, de modo que el
 * `ReplyQuote.tsx:10` que sabía pintar la cita nunca la recibía.
 *
 * **Qué se prueba aquí.** Primero Android, que es el que fija las reglas: las tres frases, los siete tipos
 * admitidos dentro de la cita, el corte a 120 y a 80, los nueve contenidos citables y la guarda del chat secreto.
 * Después el espejo del gateway (`apps/api/src/telegram/web-quote.ts`), comparado contra el texto de Java y no
 * contra una lista copiada. Al final la pantalla: que el contrato nombra las cuatro claves, que el marcado las
 * viste y que las reglas del cliente siguen diciendo lo mismo que el puente.
 */

const filas = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const texto = (path: string) => filas(path).join('\n');
const java = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const cita = filas(`${java}ReplyQuote.java`);
const nativo = filas(`${java}NativeSnapshot.java`);
const puente = filas(`${java}NativeBridge.java`);
const sesion = filas(`${java}TdSession.java`);
const espejo = texto('../../api/src/telegram/web-quote.ts');
const brazo = texto('../../api/src/telegram/web-operations.ts');
const mapa = texto('../../api/src/telegram/tdlib.ts');
const acuerdo = texto('./contract.ts');
const burbuja = texto('./ReplyQuote.tsx');
const buscador = texto('./messageSearch.ts');

describe('Android fija la regla de la cita', () => {
  it('niega con tres frases', () => {
    expect(cita[16]).toContain('NOT_TEXT = "Solo se puede citar el texto de un mensaje."');
    expect(cita[17]).toContain('EMPTY = "La cita no puede estar vacía."');
    expect(cita[18]).toContain('MISMATCH = "La cita no coincide con el texto del mensaje."');
  });

  it('corta las entidades al trozo y no deja fuera el origen', () => {
    expect(cita[22]).toContain('static TdApi.InputTextQuote of(TdApi.Message original, JSONObject quote)');
    expect(cita[32]).toContain('static String problem(String original, String quote, int position)');
    expect(cita[38]).toContain('static TdApi.TextEntity[] clip(TdApi.TextEntity[] entities, int position, int length)');
    expect(cita[43]).toContain('int from = Math.max(entity.offset, position), to = Math.min(entity.offset + entity.length, position + length)');
    expect(cita[45]).toContain('kept.add(new TdApi.TextEntity(from - position, to - from, entity.type))');
  });

  it('admite los siete tipos y nada más', () => {
    const permitidos = cita.slice(50, 55).join(' ');
    for (const tipo of ['Bold', 'Italic', 'Underline', 'Strikethrough', 'Spoiler', 'CustomEmoji', 'DateTime']) expect(permitidos).toContain(`TextEntityType${tipo}`);
    expect(permitidos).not.toContain('TextEntityTypeCode');
  });

  it('no cita un mensaje que se autodestruye', () => {
    expect(cita[58]).toContain('if (message == null || message.selfDestructType != null) return null;');
  });

  it('el puente lee el original de su caché y falla con la frase del espejo', () => {
    expect(puente[750]).toContain('case "send.text":');
    expect(puente[750]).toContain('sendQuote=ReplyQuote.of(session.message(BridgePolicy.id(p,"reply")),p.getJSONObject("quote"))');
    expect(puente[750]).toContain('a.fail(invalid.getMessage())');
  });

  it('la sesión acepta la cita en la firma y la tira en el secreto', () => {
    expect(sesion[1103]).toContain('void sendText(String text, TdApi.TextEntity[] entities, long replyTo, TdApi.InputTextQuote quote');
    expect(sesion[1129]).toContain('reply.quote = current != null && current.type instanceof TdApi.ChatTypeSecret ? null : quote');
  });

  it('la chapa sale del original, con sus dos cortes', () => {
    expect(nativo[228]).toContain('long target=reply.chatId==0?message.chatId:reply.chatId');
    expect(nativo[228]).toContain('data.put("reply",original==null?"Respuesta a otro mensaje":limit(caption(original),120))');
    expect(nativo[228]).toContain('data.put("replyAuthor",limit(session.senderName(original.senderId),80))');
    expect(nativo[228]).toContain('data.put("replyTo",new JSONObject().put("chatId",String.valueOf(target)).put("messageId",String.valueOf(reply.messageId)))');
    expect(nativo[228]).toContain('data.put("replyQuote",new JSONObject().put("text",reply.quote.text.text).put("position",reply.quote.position).put("entities",entities(reply.quote.text)))');
    expect(nativo[551]).toContain('static String limit(String text,int size){return text.length()>size?text.substring(0,size)+"…":text;}');
  });

  it('el autor de la fila se declara solo cuando Telegram lo dice', () => {
    expect(nativo[153]).toContain('String authorKind=TdSession.senderKind(message.senderId);');
    expect(nativo[154]).toContain('if(!"other".equals(authorKind))data.put("authorKind",authorKind).put("authorId",String.valueOf(TdSession.senderId(message.senderId)))');
    expect(sesion[1300]).toContain('if (sender instanceof TdApi.MessageSenderUser) return "user";');
    expect(sesion[1302]).toContain('return "other";');
  });

  it('los nueve contenidos citables son los de formatted', () => {
    expect(nativo[502]).toContain('static TdApi.FormattedText formatted(TdApi.MessageContent content)');
    const cuerpo = nativo.slice(502, 513).join(' ');
    for (const tipo of ['MessageText', 'MessagePhoto', 'MessageVideo', 'MessageAnimation', 'MessageDocument', 'MessageAudio', 'MessagePaidMedia', 'MessageGame']) expect(cuerpo).toContain(`TdApi.${tipo}`);
    expect(cuerpo).not.toContain('MessageSticker');
  });
});

describe('el gateway dice lo mismo', () => {
  it('las tres frases y los dos avisos de la chapa', () => {
    for (const frase of [QUOTE_NOT_TEXT, QUOTE_EMPTY, QUOTE_MISMATCH, 'Respuesta a otro mensaje', 'Contenido temporal · ábrelo en Telegram oficial']) expect(espejo).toContain(frase);
    for (const tipo of ['Bold', 'Italic', 'Underline', 'Strikethrough', 'Spoiler', 'CustomEmoji', 'DateTime']) expect(espejo).toContain(`'textEntityType${tipo}'`);
    expect(espejo).not.toContain('\'textEntityTypeCode\'');
  });

  it('recorta por el type de la entidad, como el TextEntity de TDLib', () => {
    expect(espejo).toContain('if (!PERMITIDAS.has(entity?.type?._)) continue;');
    expect(espejo).toContain('const from = Math.max(entity.offset ?? 0, position), to = Math.min((entity.offset ?? 0) + (entity.length ?? 0), position + length);');
  });

  it('escribe el inputTextQuote del esquema y no un invento propio', () => {
    expect(espejo).toContain("{ _: 'inputTextQuote', text: { text: piece, entities: clip(cited.entities, position, piece.length) }, rich_texts: [], position }");
  });

  it('las cuatro claves de la chapa salen por citation', () => {
    for (const clave of ['reply:', 'replyAuthor:', 'replyTo:', 'replyQuote:']) expect(espejo).toContain(clave);
    expect(espejo).toContain('const chatId = String(reply.chat_id ?? 0) !== \'0\' ? String(reply.chat_id) : String(message.chat_id ?? 0);');
    expect(espejo).toContain('const original = chatId === String(message.chat_id ?? 0) ? cited?.(chatId, messageId) : undefined;');
  });

  it('el brazo deja de rechazar la cita y la mete en la respuesta', () => {
    expect(brazo).not.toContain('La cita textual requiere verificar el original antes de enviar.');
    expect(brazo).toContain("const quote = params.quote === undefined ? null : toTdQuote(reply ? await invoke({ _: 'getMessage', chat_id: target, message_id: reply }) : undefined, params.quote);");
    expect(brazo).toContain("...(quote && (await context.chatOf?.(target))?.type?._ !== 'chatTypeSecret' ? { quote } : {})");
    expect(brazo).toContain('reply_to: replyBag,');
  });

  it('la fila proyectada lleva cita y autor, y el id ya no se pinta', () => {
    expect(mapa).toContain('...citation(message, cited)');
    expect(mapa).not.toContain("{ reply: String(message.reply_to.message_id)");
    expect(mapa).toContain("{ authorKind: 'user' as const, authorId: String(message.sender_id.user_id ?? 0) }");
    expect(mapa).toContain("{ authorKind: 'chat' as const, authorId: String(message.sender_id.chat_id ?? 0) }");
    expect(mapa.match(/citedSource\(/g) ?? []).toHaveLength(7);
  });
});

describe('la pantalla la pinta', () => {
  it('el contrato nombra las cuatro claves que llegan del gateway', () => {
    expect(acuerdo).toContain('replyQuote?:{text:string;position:number;entities?:TextEntity[]}');
    expect(acuerdo).toContain('replyAuthor?:string');
    expect(acuerdo).toContain('authorKind?:\'user\'|\'chat\'; authorId?:string');
    expect(acuerdo).toContain('replyTo?:{chatId:string;messageId:string}');
  });

  it('la cita manda sobre el texto y el autor solo sale en grupo', () => {
    expect(burbuja).toContain('{quote?<FormattedText text={quote.text} entities={quote.entities}/>:text}');
    expect(burbuja).toContain('{group&&author&&<strong className="reply-preview-author"');
  });

  it('el marcado de una cita con negrita es el que viste el CSS', () => {
    const html = renderToStaticMarkup(createElement(ReplyQuote, {
      author: 'Luis', text: 'la barra nueva', group: true, to: { chatId: '100', messageId: '5' },
      quote: { text: 'barra', position: 3, entities: [{ type: 'bold' as const, offset: 0, length: 5 }] }, jump: () => undefined,
    }));
    expect(html).toContain('reply-preview-author');
    expect(html).toContain('<strong');
    expect(html).toContain('is-navigable');
    expect(html).toContain('barra');
    expect(html).not.toContain('la barra nueva');
  });

  it('sin destino no hay botón: la chapa sigue siendo texto', () => {
    const html = renderToStaticMarkup(createElement(ReplyQuote, { text: 'algo citado', group: false, jump: () => undefined }));
    expect(html).not.toContain('<button');
    expect(html).toContain('algo citado');
  });

  it('el filtro de autores solo se pinta con ids del gateway', () => {
    expect(buscador).toContain('if (!message.authorId || message.authorKind === \'chat\') continue;');
    expect(buscador).toContain("kind: message.authorKind ?? 'user'");
  });

  it('las reglas del cliente siguen cortando igual que el puente', () => {
    expect(quoteProblem('la barra nueva', 'barra', 3)).toBeUndefined();
    expect(quoteProblem('la barra nueva', 'barra', 4)).toBe(QUOTE_MISMATCH);
    expect(quoteProblem('la barra nueva', '', 0)).toBe(QUOTE_EMPTY);
    expect(clipEntities([{ type: 'bold' as const, offset: 2, length: 6 }, { type: 'code' as const, offset: 0, length: 5 }], 3, 5).filter(entity => entity.type === 'code')).toHaveLength(0);
    expect(clipEntities([{ type: 'bold' as const, offset: 2, length: 6 }], 3, 5)).toEqual([{ type: 'bold', offset: 0, length: 5 }]);
    expect(selectionQuote('la barra nueva', null)).toBeUndefined();
  });
});
describe('ronda EM · las fichas', () => {
  const validacion = texto('../../../docs/validation.md');
  const ficha = texto('../../../docs/web-tdlib.md');
  const plan = texto('../../../docs/superpowers/plans/2026-11-25-web-parity.md');
  const auditoria = texto('../../../docs/telegram-flow-audit-2026-11-13.md');
  const cuenta = (fuente: string, aguja: string) => fuente.split(aguja).length - 1;

  it('la ronda está escrita donde se lee', () => {
    expect(cuenta(validacion, 'Ronda EM web ·'), 'el bloque de la ronda en validación').toBe(1);
    expect(validacion).toContain('Re-anclaje.');
    expect(validacion).toContain('Despliegue de la ronda EM ·');
    expect(ficha).toContain('La cita del mensaje respondido tiene su espejo');
    expect(plan).toContain('## Ampliación hasta la ronda VIII');
    expect(plan).toContain('EL, EM, EN, EO, EP, EQ, ER, ES, ET, EU, EV, EW, EX, EY, EZ, FA, FB, FC, FD, FE, FF, GG, HH, II, III, IV, V, VI) añadieron bloques enteros');
    expect(auditoria).toContain('Ronda EM: la web hace las dos mitades');
  });

  it('las dos cifras gordas de la ficha son las del árbol de hoy', () => {
    expect(validacion).toContain('**129** líneas');
    expect(validacion).toContain('**2215** líneas');
    expect(filas('../../api/src/telegram/web-quote.ts').length - 1).toBe(129);
    expect(filas('../../api/src/telegram/tdlib.ts').length - 1).toBe(2393);
  });

  it('la chapa web saca las cuatro claves que el puente pone', () => {
    expect(nativo[228]).toContain('data.put("reply"');
    for (const clave of ['reply', 'replyAuthor', 'replyTo', 'replyQuote']) {
      expect(nativo[228], `NativeSnapshot.java:229 pone ${clave}`).toContain(`data.put("${clave}"`);
      expect(espejo, `el espejo proyecta ${clave}`).toContain(clave === 'reply' ? 'reply: original ? original.text : REPLY_UNLOADED' : `${clave}:`);
    }
    expect(espejo).toContain("String(reply.chat_id ?? 0) !== '0' ? String(reply.chat_id) : String(message.chat_id ?? 0)");
    expect(espejo).toContain('recorta(name(message.sender_id), 80)');
    expect(espejo).toContain(', 120), author };');
    expect((espejo.match(/textEntityType[A-Z]\w+/g) ?? []).length).toBe(7);
  });
});
