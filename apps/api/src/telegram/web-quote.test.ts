import { describe, expect, it, vi } from 'vitest';
import { executeWebOperation, type WebOperationContext } from './web-operations';
import { mapTdMessage } from './tdlib';
import { messageRow } from '@wrgram/telegram';
import { QUOTE_EMPTY, QUOTE_MISMATCH, QUOTE_NOT_TEXT, REPLY_TEMPORAL, REPLY_UNLOADED, citation, citedSource, toTdQuote } from './web-quote';

/**
 * Ronda EM: la cita al responder. Android la tiene en `ReplyQuote.java` (valida y recorta la selección), en
 * `NativeBridge.java:751` (la comprueba contra el original de su caché) y en `NativeSnapshot.java:229` (proyecta
 * la chapa). La web tenía las dos primeras mitades ausentes: el brazo `send.text` rechazaba el parámetro `quote`
 * con una frase suya y la chapa salía con el id del mensaje citado escrito en texto. Aquí se criban las tres.
 */

const texto = (value: string, entities: Record<string, any>[] = []) => ({ text: value, entities });
const ent = (tipo: string, offset: number, length: number) => ({ offset, length, type: { _: `textEntityType${tipo}` } });
const mensaje = (id: number, over: Record<string, any> = {}): Record<string, any> => ({
  _: 'message', id, chat_id: '100', date: 1700000000, sender_id: { _: 'messageSenderUser', user_id: '42' },
  content: { _: 'messageText', text: texto('la barra nueva') }, ...over,
});
const cita = (over: Record<string, any> = {}) => ({ _: 'messageReplyToMessage', chat_id: 0, message_id: 5, ...over });

/** El contexto mínimo que `send.text` necesita: leer, escribir y decir qué chat es. */
function bridge(over: Partial<WebOperationContext> = {}) {
  const invoke = vi.fn(async (query: Record<string, any>): Promise<Record<string, any>> => {
    if (query._ === 'getMessage') return query.message_id === 5 ? ORIGINAL : { _: 'messageEmpty', id: 0 };
    if (query._ === 'sendMessage') return { _: 'message', id: 8, chat_id: '100' };
    return { _: 'ok' };
  });
  const context: WebOperationContext = {
    invoke, activeId: () => '100', selfId: () => '9',
    openChat: async () => undefined, closeChat: async () => undefined,
    refreshChat: vi.fn(async () => undefined), refreshHistory: vi.fn(async () => undefined),
    projectMessages: async (items: Record<string, any>[]) => items,
    chatOf: async () => ({ _: 'chat', id: '100', title: 'Ana', type: { _: 'chatTypePrivate', user_id: '9' } }),
    ...over,
  };
  return { context, invoke };
}

const ORIGINAL = mensaje(5, { content: { _: 'messageText', text: texto('la barra nueva', [ent('Bold', 3, 5), ent('Code', 0, 6)]) } });

describe('la chapa de la respuesta (NativeSnapshot.java:229)', () => {
  it('no mete la clave reply donde no hay respuesta', () => {
    expect(citation(mensaje(7))).toEqual({});
    expect(Object.keys(messageRow(mapTdMessage(mensaje(7), '9', 'Ana')))).not.toContain('reply');
  });

  it('cita el texto del original cuando está en el lote', () => {
    const bag = citation(mensaje(7, { reply_to: cita() }), citedSource([ORIGINAL], [], () => 'Luis'));
    expect(bag).toEqual({ reply: 'la barra nueva', replyAuthor: 'Luis', replyTo: { chatId: '100', messageId: '5' } });
  });

  it('dice lo que sabe cuando el original no está cargado', () => {
    expect(citation(mensaje(7, { reply_to: cita() }), citedSource([], [], () => 'Luis')))
      .toEqual({ reply: REPLY_UNLOADED, replyTo: { chatId: '100', messageId: '5' } });
  });

  it('resuelve el chat de la respuesta cuando TDLib lo manda a cero', () => {
    // `NativeSnapshot.java:229`: `target = reply.chatId==0 ? message.chatId : reply.chatId`. Con el cero servido
    // tal cual, el salto de `ReplyQuote.tsx` caía en el chat 0 y la chapa dejaba de ser clicable.
    const bag = citation(mensaje(7, { reply_to: cita({ chat_id: '300' }) }), citedSource([ORIGINAL], [], () => 'Luis'));
    expect(bag.replyTo).toEqual({ chatId: '300', messageId: '5' });
    expect(bag.reply).toBe(REPLY_UNLOADED);
    expect(bag.replyAuthor).toBeUndefined();
  });

  it('no se inventa el autor de una respuesta entre chats', () => {
    const fuera = citedSource([ORIGINAL], [], () => 'Luis');
    expect(fuera('100', '5')).toEqual({ text: 'la barra nueva', author: 'Luis' });
    expect(citation(mensaje(7, { chat_id: '200', reply_to: cita() }), fuera).reply).toBe(REPLY_UNLOADED);
  });

  it('usa la fila ya proyectada cuando el lote no trae el original', () => {
    const fila = { chatId: '100', messageId: 5, text: 'Encuesta', sender: 'Luis', web: { text: 'la barra nueva' } };
    expect(citation(mensaje(7, { reply_to: cita() }), citedSource([], [fila], () => 'Ignorado')))
      .toEqual({ reply: 'la barra nueva', replyAuthor: 'Luis', replyTo: { chatId: '100', messageId: '5' } });
    expect(citation(mensaje(7, { reply_to: cita({ message_id: 6 }) }), citedSource([], [fila], () => 'Ignorado')).reply)
      .toBe(REPLY_UNLOADED);
  });

  it('no descubre el contenido de un original que se autodestruye', () => {
    // `NativeSnapshot.caption` (`:482`) responde con su aviso antes de mirar el contenido.
    const temporal = mensaje(5, { self_destruct_type: { _: 'selfDestructTypeJustDownload' } });
    expect(citation(mensaje(7, { reply_to: cita() }), citedSource([temporal], [], () => 'Luis')).reply).toBe(REPLY_TEMPORAL);
  });

  it('cita el pie de la multimedia y el texto del juego, como los nueve brazos de formatted (:503-513)', () => {
    const caption = (content: Record<string, any>) => citation(mensaje(7, { reply_to: cita() }), citedSource([mensaje(5, { content })], [], () => 'Luis')).reply;
    expect(caption({ _: 'messagePhoto', caption: texto('el pie') })).toBe('el pie');
    expect(caption({ _: 'messageGame', game: { text: texto('el juego') } })).toBe('el juego');
    expect(caption({ _: 'messageSticker' })).not.toBe('el pie');
  });

  it('corta a 120 con el punto suspensivo de limit (:552)', () => {
    const largo = mensaje(5, { content: { _: 'messageText', text: texto('x'.repeat(130)) } });
    expect(citation(mensaje(7, { reply_to: cita() }), citedSource([largo], [], () => 'Luis')).reply).toBe(`${'x'.repeat(120)}…`);
    expect(citation(mensaje(7, { reply_to: cita() }), citedSource([ORIGINAL], [], () => 'y'.repeat(90))).replyAuthor).toBe(`${'y'.repeat(80)}…`);
  });

  it('proyecta la cita textual que Telegram ya trae en el mensaje', () => {
    const quote = { text: texto('barra', [ent('Bold', 0, 5)]), rich_texts: [], position: 3 };
    const bag = citation(mensaje(7, { reply_to: cita({ quote }) }), citedSource([], [], () => 'Luis'));
    expect(bag.replyQuote).toEqual({ text: 'barra', position: 3, entities: [{ type: 'bold', offset: 0, length: 5 }] });
  });

  it('deja fuera replyQuote cuando Telegram no trae cita', () => {
    expect(citation(mensaje(7, { reply_to: cita() }), citedSource([], [], () => 'Luis')).replyQuote).toBeUndefined();
  });
});

describe('el autor de la fila (NativeSnapshot.java:154-155)', () => {
  const bag = (sender_id: Record<string, any> | undefined) => messageRow(mapTdMessage(mensaje(7, { sender_id }), '9', 'Ana'));
  it('declara usuario y canal con su id, que es lo que el filtro de autores pide', () => {
    expect(bag({ _: 'messageSenderUser', user_id: '42' })).toMatchObject({ authorKind: 'user', authorId: '42' });
    expect(bag({ _: 'messageSenderChat', chat_id: '777' })).toMatchObject({ authorKind: 'chat', authorId: '777' });
  });
  it('no declara autor cuando Telegram no lo dice', () => {
    expect(Object.keys(bag(undefined))).not.toContain('authorKind');
    expect(Object.keys(bag({ _: 'messageSenderHidden' }))).not.toContain('authorId');
  });
});

describe('la cita que se envía (ReplyQuote.java:23-49)', () => {
  it('devuelve el inputTextQuote con las entidades admitidas recortadas al trozo', () => {
    expect(toTdQuote(ORIGINAL, { text: 'barra', position: 3 })).toEqual({
      _: 'inputTextQuote', position: 3, rich_texts: [],
      text: { text: 'barra', entities: [ent('Bold', 0, 5)] },
    });
  });

  it('niega un original que no tiene texto citable', () => {
    expect(() => toTdQuote(mensaje(5, { content: { _: 'messagePhoto' } }), { text: 'nada', position: 0 })).toThrow(QUOTE_NOT_TEXT);
    expect(() => toTdQuote(mensaje(5, { self_destruct_type: { _: 'selfDestructTypeJustDownload' } }), { text: 'nada', position: 0 })).toThrow(QUOTE_NOT_TEXT);
    expect(() => toTdQuote({ _: 'messageEmpty', id: 0 }, { text: 'nada', position: 0 })).toThrow(QUOTE_NOT_TEXT);
    expect(() => toTdQuote(undefined, { text: 'nada', position: 0 })).toThrow(QUOTE_NOT_TEXT);
  });

  it('niega la cita vacía y la que no vive dentro del original', () => {
    expect(() => toTdQuote(ORIGINAL, { text: '', position: 0 })).toThrow(QUOTE_EMPTY);
    expect(() => toTdQuote(ORIGINAL, { position: 0 })).toThrow(QUOTE_EMPTY);
    expect(() => toTdQuote(ORIGINAL, { text: 'barra', position: 5 })).toThrow(QUOTE_MISMATCH);
    expect(() => toTdQuote(ORIGINAL, { text: 'barra', position: -1 })).toThrow(QUOTE_MISMATCH);
    expect(() => toTdQuote(ORIGINAL, { text: 'otro asunto', position: 0 })).toThrow(QUOTE_MISMATCH);
  });

  it('no deja pasar el position que no es un entero UTF-16', () => {
    expect(() => toTdQuote(ORIGINAL, { text: 'barra', position: '4' })).toThrow(QUOTE_MISMATCH);
    expect(() => toTdQuote(ORIGINAL, 'barra')).toThrow(QUOTE_EMPTY);
  });

  it('envía la cita junto a la respuesta', async () => {
    const { context, invoke } = bridge();
    await executeWebOperation(context, 'send.text', { text: 'vale', reply: '5', quote: { text: 'barra', position: 3 } });
    const sent = invoke.mock.calls.find(call => call[0]._ === 'sendMessage')![0];
    expect(sent.reply_to).toEqual({ _: 'inputMessageReplyToMessage', message_id: 5, quote: { _: 'inputTextQuote', position: 3, rich_texts: [], text: { text: 'barra', entities: [ent('Bold', 0, 5)] } } });
  });

  it('tira la cita de un chat secreto pero mantiene la respuesta (TdSession.java:1130)', async () => {
    const { context, invoke } = bridge({ chatOf: async () => ({ _: 'chat', id: '100', type: { _: 'chatTypeSecret', secret_chat_id: '3' } }) });
    await executeWebOperation(context, 'send.text', { text: 'vale', reply: '5', quote: { text: 'barra', position: 3 } });
    const sent = invoke.mock.calls.find(call => call[0]._ === 'sendMessage')![0];
    expect(sent.reply_to).toEqual({ _: 'inputMessageReplyToMessage', message_id: 5 });
  });

  it('falla con la frase del puente y no escribe cuando la cita no cuadra', async () => {
    const { context, invoke } = bridge();
    await expect(executeWebOperation(context, 'send.text', { text: 'vale', reply: '5', quote: { text: 'barra', position: 9 } })).rejects.toThrow(QUOTE_MISMATCH);
    expect(invoke.mock.calls.some(call => call[0]._ === 'sendMessage')).toBe(false);
  });

  it('niega la cita sin respuesta, como session.message(0)', async () => {
    const { context, invoke } = bridge();
    await expect(executeWebOperation(context, 'send.text', { text: 'vale', quote: { text: 'barra', position: 3 } })).rejects.toThrow(QUOTE_NOT_TEXT);
    expect(invoke.mock.calls.some(call => call[0]._ === 'sendMessage')).toBe(false);
  });

  it('no pregunta a Telegram por un original cuando no hay selección', async () => {
    const { context, invoke } = bridge();
    await executeWebOperation(context, 'send.text', { text: 'vale', reply: '5' });
    expect(invoke.mock.calls.some(call => call[0]._ === 'getMessage')).toBe(false);
    expect(invoke.mock.calls.find(call => call[0]._ === 'sendMessage')?.[0].reply_to).toEqual({ _: 'inputMessageReplyToMessage', message_id: 5 });
  });
});
