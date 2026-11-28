import { describe, expect, it } from 'vitest';
import { messageRow } from '@wrgram/telegram';
import { TelegramGatewayError, mapTdMessage } from './tdlib';
import { executeWebOperation, type WebOperationContext } from './web-operations';
import { type TdValue } from './web-text';
import {
  THREAD_FAILED, THREAD_NO_HEAD, THREAD_NO_ROOT, THREAD_PAGE,
  threadBadge, threadCursor, threadLoad, threadSummary,
} from './web-thread';

/**
 * La ronda EZ sube al gateway el hilo de comentarios de un post de canal. Las tres piezas salen de
 * `MessageThread.java` (`badge:18-26`, `summary:30-38`, `cursor:45-51`) y el flujo de `thread.load`, de
 * `NativeBridge.threadLoad:3530-3538` y `threadHistory:3550-3556`. La forma de la respuesta es la que exige
 * `CommentThread.tsx:36` (`page.chatId`) y la que ya pinta el índice simulado de `preview.ts:1977-1983`.
 */

type Caja = { queries: TdValue[]; info?: TdValue; page?: TdValue; roto?: boolean };

const mensajes = (rows: TdValue[]) => rows.map((row, i) => ({ ...row, proyectado: i }));

const caja = (over: Partial<Caja> = {}): Caja => ({ queries: [], ...over });

const contexto = (store: Caja) => ({
  invoke: async (query: TdValue) => {
    store.queries.push(query);
    if (query._ === 'getMessageThread') {
      if (!store.info) throw new TelegramGatewayError(502, 'Telegram no devolvió la conversación de estos comentarios.');
      return store.info;
    }
    return store.page ?? { messages: [] };
  },
  projectMessages: async (items: TdValue[]) => {
    if (store.roto) throw new Error('cache roto');
    return mensajes(items);
  },
});

const mensaje = (over: Record<string, unknown> = {}): TdValue => ({
  _: 'message', id: '40', chat_id: '100', date: 1_700_000_000, is_outgoing: false,
  sender_id: { _: 'messageSenderUser', user_id: '7' }, content: { _: 'messageText', text: { _: 'formattedText', text: 'El post' } }, ...over,
});
const info = (over: Record<string, unknown> = {}): TdValue => ({
  _: 'messageThreadInfo', chat_id: '23', message_thread_id: '9001', reply_info: { reply_count: 3 }, unread_message_count: 1, ...over,
});

describe('el contador que baja a la fila', () => {
  it('nada sin replyInfo, y cero sin pastilla abierta', () => {
    expect(threadBadge(mensaje())).toBeUndefined();
    expect(threadBadge(mensaje({ interaction_info: { reactions: {} } }))).toBeUndefined();
    expect(threadBadge(mensaje({ interaction_info: { reply_info: {} } }))).toEqual({ comments: 0 });
  });

  it('los números largos viajan en texto igual que en el puente', () => {
    expect(threadBadge(mensaje({ interaction_info: { reply_info: { reply_count: '12' } } }))).toEqual({ comments: 12, canOpen: true });
  });

  it('un negativo se queda en cero, como Math.max del badge', () => {
    expect(threadBadge(mensaje({ interaction_info: { reply_info: { reply_count: -4 } } }))).toEqual({ comments: 0 });
  });

  it('la fila del historial lo lleva y la temporal no', () => {
    const marcado = mapTdMessage(mensaje({ interaction_info: { reply_info: { reply_count: 3 } } }), '9', 'Bruno');
    expect(marcado.web?.thread).toEqual({ comments: 3, canOpen: true });
    expect(messageRow(marcado).thread).toEqual({ comments: 3, canOpen: true });
    const efimero = mapTdMessage(mensaje({ interaction_info: { reply_info: { reply_count: 3 } }, self_destruct_type: { _: 'selfDestructTypeTimed', ttl: 10 } }), '9', 'Bruno');
    expect(efimero.web?.thread).toBeUndefined();
  });
});

describe('la cabecera del hilo', () => {
  it('sin chat o sin hilo no hay cabecera', () => {
    expect(threadSummary(undefined)).toBeUndefined();
    expect(threadSummary({ _: 'messageThreadInfo', chat_id: '23' })).toBeUndefined();
    expect(threadSummary({ _: 'messageThreadInfo', chat_id: '0', message_thread_id: '9001' })).toBeUndefined();
    expect(threadSummary({ _: 'messageThreadInfo', chat_id: 23, message_thread_id: 9001 })).toEqual({ chatId: '23', threadId: '9001', comments: 0, unread: 0 });
  });

  it('los contadores salen de replyInfo y de unreadMessageCount', () => {
    expect(threadSummary(info())).toMatchObject({ chatId: '23', threadId: '9001', comments: 3, unread: 1 });
    expect(threadSummary(info({ reply_info: undefined, unread_message_count: -2 }))).toMatchObject({ comments: 0, unread: 0 });
  });
});

describe('el pie de la paginación', () => {
  it('la página nueva manda el identificador más antiguo', () => {
    expect(threadCursor([{ id: '30' }, { id: '28' }, null] as TdValue[], 0)).toBe(28);
  });

  it('una página que no retrocede corta la lista', () => {
    expect(threadCursor([{ id: '30' }, { id: '28' }], 28)).toBe(0);
    expect(threadCursor([], 28)).toBe(0);
    expect(threadCursor(undefined, 0)).toBe(0);
  });
});

describe('thread.load como lo responde el puente', () => {
  it('pide la cabecera a Telegram y luego la página, con su límite de 40', async () => {
    const store = caja({ info: info(), page: { messages: [{ id: '30' }, { id: '28' }] } });
    const page = await threadLoad(contexto(store), { messageId: '40', before: '0' }, '22');
    expect(store.queries).toEqual([
      { _: 'getMessageThread', chat_id: '22', message_id: 40 },
      { _: 'getMessageThreadHistory', chat_id: '22', message_id: 40, from_message_id: 0, offset: 0, limit: THREAD_PAGE },
    ]);
    expect(page).toEqual({
      chatId: '23', threadId: '9001', comments: 3, unread: 1, next: true,
      messages: [{ id: '30', proyectado: 0 }, { id: '28', proyectado: 1 }],
    });
  });

  it('la segunda página respeta el cursor que trae la pantalla', async () => {
    const store = caja({ info: info(), page: { messages: [{ id: '20' }] } });
    const page = await threadLoad(contexto(store), { messageId: 40, before: '28' }, '22');
    expect(store.queries[1]).toMatchObject({ from_message_id: 28 });
    expect(page.next).toBe(true);
    const agotada = await threadLoad(contexto(caja({ info: info(), page: { messages: [{ id: '28' }] } })), { messageId: 40, before: 28 }, '22');
    expect(agotada.next).toBe(false);
  });

  it('sin mensaje raíz no hay hilo que abrir', async () => {
    const store = caja({ info: info() });
    await expect(threadLoad(contexto(store), {}, '22')).rejects.toThrow(THREAD_NO_ROOT);
    await expect(threadLoad(contexto(store), { messageId: '0' }, '22')).rejects.toBeInstanceOf(TelegramGatewayError);
    expect(store.queries).toEqual([]);
  });

  it('una cabecera vacía se dice con la frase del puente', async () => {
    await expect(threadLoad(contexto(caja({ info: { _: 'messageThreadInfo', chat_id: '0', message_thread_id: '0' } })), { messageId: 40 }, '22'))
      .rejects.toThrow(THREAD_NO_HEAD);
  });

  it('lo que falla es la proyección de las filas, no la llamada', async () => {
    const store = caja({ info: info(), page: { messages: [{ id: '30' }] }, roto: true });
    await expect(threadLoad(contexto(store), { messageId: 40 }, '22')).rejects.toThrow(THREAD_FAILED);
    expect(store.queries).toHaveLength(2);
  });
});

describe('thread.load cruzando la puerta de operaciones', () => {
  const session = (store: Caja) => ({
    invoke: contexto(store).invoke, activeId: () => '100', projectMessages: contexto(store).projectMessages,
  }) as unknown as WebOperationContext;

  it('el chat sale del panel abierto, no de la conversación activa', async () => {
    const store = caja({ info: info(), page: { messages: [{ id: '30' }] } });
    const page = await executeWebOperation(session(store), 'thread.load', { id: '22', messageId: '40', before: '0' });
    expect(store.queries[0]).toEqual({ _: 'getMessageThread', chat_id: '22', message_id: 40 });
    expect(page).toMatchObject({ chatId: '23', threadId: '9001', comments: 3, unread: 1, next: true });
    expect((page as TdValue).messages).toEqual([{ id: '30', proyectado: 0 }]);
  });

  it('la puerta sigue exigiendo el mensaje raíz', async () => {
    const store = caja({ info: info() });
    await expect(executeWebOperation(session(store), 'thread.load', { id: '22' })).rejects.toThrow(THREAD_NO_ROOT);
    expect(store.queries).toEqual([]);
  });
});
