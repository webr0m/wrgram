import { describe, expect, it, vi } from 'vitest';
import { WebChatStore } from './web-store';
import { handleRpc } from './rpc';
import { mapTdMessage, type TdlibSession } from './tdlib';
import type { LiveChat, LiveMessage } from '@wrgram/telegram';

/**
 * La ronda DL cableó los temas de foro: el store guarda dos ventanas por chat (el foro y el tema abierto),
 * `rpc.ts` deja pasar el número solo en los brazos que lo leen y los envíos lo sacan de la sesión. Cada
 * comportamiento de este archivo tiene su línea de `TdSession.java` encima del método que imita.
 */

const chat = (id: string, overrides: Partial<LiveChat> = {}): LiveChat => ({
  id, accountId: '9', title: `Chat ${id}`, initials: 'C', color: 'blue', kind: 'group',
  preview: 'hola', time: '10:00', unread: 0, pinned: false, messageScope: 'channel',
  lastMessageAt: 1_700_000_000, lastMessageId: 1, isSelf: false, canSendText: true,
  readOutgoingId: 0, ...overrides,
});
const message = (id: string, chatId = '100', topicId = 0, overrides: Partial<LiveMessage> = {}): LiveMessage => ({
  id, chatId, text: `Texto ${id}`, sender: 'Ana', outgoing: false, time: '10:00',
  accountId: '9', messageId: Number(id), sentAt: 1_700_000_000, editedAt: 0, kind: 'text',
  ...(topicId ? { topicId } : {}), ...overrides,
});
const foro = (): WebChatStore => {
  const store = new WebChatStore();
  store.setSelf('9', 'Webrom'); store.setAuth('ready'); store.setConnection('connected');
  store.replaceChats([chat('100')], null); store.setActive('100');
  return store;
};

describe('las dos ventanas de un foro', () => {
  it('el tema abierto tiene su propia ventana y la del foro sigue intacta', () => {
    const store = foro();
    store.replaceMessages('100', [message('10')], null);
    store.setTopic({ id: 7, name: 'Diseño', closed: false }, 0);
    store.replaceMessages('100', [message('12', '100', 7)], null);
    expect(store.activeMessages().map(item => item.id)).toEqual(['12']);
    expect(store.topicId()).toBe(7);
    // Salir del tema (`closeTopic`, `TdSession.java:980-986`) devuelve el foro entero, no una mezcla.
    store.setTopic(null);
    expect(store.activeMessages().map(item => item.id)).toEqual(['10']);
  });
  it('un mensaje de tema descarta su fila si la ventana no está abierta', () => {
    // `putMessage` (`:1084-1092`): sin ventana del tema no se rellena a medias.
    const store = foro();
    store.replaceMessages('100', [message('10')], null);
    store.upsertMessage(message('11', '100', 7));
    expect(store.activeMessages().map(item => item.id)).toEqual(['10']);
    store.setTopic({ id: 7, name: 'Diseño', closed: false }, 0);
    store.upsertMessage(message('12', '100', 7));
    expect(store.activeMessages().map(item => item.id)).toEqual(['12']);
    // El foro no recibió ninguna de las dos filas del hilo.
    store.setTopic(null);
    expect(store.activeMessages().map(item => item.id)).toEqual(['10']);
  });
  it('el tema apunta lo que llega, cuenta lo entrante y la lectura lo cierra', () => {
    const store = foro();
    store.setTopic({ id: 7, name: 'Diseño', closed: false, readInbox: '10', unread: 0 }, 10);
    store.replaceMessages('100', [message('10', '100', 7)], null);
    store.upsertMessage(message('12', '100', 7));
    expect(store.topicState()).toMatchObject({ readInbox: '10', unread: 1 });
    // La misma fila reescrita —un `updateMessageEdited`— no vuelve a contar.
    store.upsertMessage(message('12', '100', 7, { outgoing: true }));
    expect(store.topicState()?.unread).toBe(1);
    // `updateChatReadInbox` (`:408`): alcanzar lo último del tema deja su contador en cero.
    store.markRead('100', 12);
    expect(store.topicState()).toMatchObject({ readInbox: '12', unread: 0 });
    store.setTopic(null);
    store.markRead('100', 20);
    expect(store.project().topic).toEqual({ id: 0, name: '', closed: false });
  });
  it('el tema borrado pierde su ventana y con ella sus filas', () => {
    // `topicDeleted` (`:995-999`): `topicWindows.remove`, y la pantalla vuelve al foro.
    const store = foro();
    store.setTopic({ id: 7, name: 'Diseño', closed: false }, 10);
    store.replaceMessages('100', [message('10', '100', 7)], null);
    store.dropTopicWindow('100', 7);
    store.setTopic(null);
    expect(store.activeMessages()).toEqual([]);
    // `topicWindow` (`:938-942`): al volver a entrar, la ventana nace vacía, no con lo que quedó.
    store.setTopic({ id: 7, name: 'Diseño', closed: false }, 0);
    expect(store.activeMessages()).toEqual([]);
  });
  it('la lista no conserva más de seis hilos con ventana', () => {
    // `while (topicWindows.size() > 6)` (`TdSession.java:940`): se desborda por el más antiguo.
    const store = foro();
    for (const id of [1, 2, 3, 4, 5, 6]) {
      store.setTopic({ id, name: `Tema ${id}`, closed: false }, 0);
      store.upsertMessage(message(String(id * 10), '100', id));
    }
    store.setTopic({ id: 7, name: 'Tema 7', closed: false }, 0);
    store.setTopic({ id: 1, name: 'Tema 1', closed: false }, 0);
    expect(store.activeMessages()).toEqual([]);
    store.setTopic({ id: 6, name: 'Tema 6', closed: false }, 60);
    expect(store.activeMessages().map(item => item.id)).toEqual(['60']);
  });
  it('cambiar de chat suelta el tema y la historia vuelve a ser la del foro', () => {
    const store = foro();
    store.setTopic({ id: 7, name: 'Diseño', closed: false }, 10);
    store.replaceMessages('100', [message('10', '100', 7)], null);
    store.replaceChats([chat('100'), chat('200')], null);
    store.setActive('200');
    expect(store.topicId()).toBe(0);
    expect(store.project().topic).toEqual({ id: 0, name: '', closed: false });
    // `:778`: el tema del chat anterior no se pinta encima del chat nuevo.
    store.setActive('100');
    expect(store.activeMessages()).toEqual([]);
  });
});

describe('la fila del foro sabe de qué tema sale', () => {
  const base = {
    _: 'message', chat_id: '100', date: 1_700_000_000, is_outgoing: false, self_destruct_in: 0,
    sender_id: { _: 'messageSenderUser', user_id: '9' },
    content: { _: 'messageText', text: { text: 'hola', entities: [] } },
  };
  it('proyecta el número en la fila y en su cita saltable', () => {
    const live = mapTdMessage({ ...base, id: 12, topic_id: { _: 'messageTopicForum', forum_topic_id: 7 } }, '9', 'Ana');
    expect(live.topicId).toBe(7);
    expect(live.web?.forumTopicId).toBe(7);
  });
  it('fuera de un foro no inventa ningún tema', () => {
    const live = mapTdMessage({ ...base, id: 13 }, '9', 'Ana');
    expect(live.topicId).toBeUndefined();
    expect(live.web?.forumTopicId).toBeUndefined();
  });
});

describe('el rpc deja de negar lo que ya sabe hacer', () => {
  // La sesión falsa se pasa como `TdlibSession` al despacho y conserva sus espías a la vista: la intersección
  // deja leer `webOperation` como mock sin mentirle al compilador sobre el resto de la clase.
  const sesion = (over: Record<string, unknown> = {}) => ({
    stateSnapshot: () => ({}), webOperation: vi.fn(async () => true),
    openChat: vi.fn(async () => undefined), clearError: vi.fn(), retry: vi.fn(),
    closeTopic: vi.fn(async () => undefined), age: () => ({ allowed: () => true }),
    ...over,
  }) as unknown as Record<string, any> & TdlibSession;
  it('el botón de «Todos los temas» sale del hilo por su propio brazo', async () => {
    const session = sesion();
    // `NativeBridge.java:622`: la orden no lleva número de tema; es la sesión la que sabe cuál estaba delante.
    expect(await handleRpc(session, 'forum.close', {})).toBe(true);
    expect(session.closeTopic).toHaveBeenCalledTimes(1);
    await expect(handleRpc(session, 'forum.close', { topicId: 7 })).rejects.toMatchObject({ name: 'metodo_no_implementado' });
    expect(session.closeTopic).toHaveBeenCalledTimes(1);
  });
  it('los dos botones del aviso atienden a la sesión y responden cierto', async () => {
    const session = sesion();
    expect(await handleRpc(session, 'error.clear', {})).toBe(true);
    expect(session.clearError).toHaveBeenCalledTimes(1);
    expect(await handleRpc(session, 'retry', {})).toBe(true);
    expect(session.retry).toHaveBeenCalledTimes(1);
  });
  it('chat.open lleva el tema a la sesión y los seis brazos de forum lo leen', async () => {
    const session = sesion();
    expect(await handleRpc(session, 'chat.open', { id: '100', topicId: 7 })).toBe(true);
    expect(session.openChat).toHaveBeenCalledWith('100', undefined, 7);
    expect(await handleRpc(session, 'chat.open', { id: '100', messageId: 12, topicId: '9' })).toBe(true);
    expect(session.openChat).toHaveBeenCalledWith('100', 12, 9);
    for (const method of ['draft.set', 'forum.open', 'forum.rename', 'forum.closed', 'forum.pin', 'forum.delete']) {
      await handleRpc(session, method, { id: '100', chatId: '100', topicId: 7 });
      expect(session.webOperation, method).toHaveBeenCalledWith(method, expect.objectContaining({ topicId: 7 }));
    }
  });
  it('un número fuera de esos brazos sigue siendo un destino que la web no mira', async () => {
    const session = sesion();
    await expect(handleRpc(session, 'send.text', { text: 'hola', topicId: 7 })).rejects.toMatchObject({
      name: 'metodo_no_implementado',
    });
    await expect(handleRpc(session, 'chat.read', { chatId: '100', topicId: 7 })).rejects.toMatchObject({
      name: 'metodo_no_implementado',
    });
    expect(session.webOperation).not.toHaveBeenCalled();
  });
  it('un cero o un número imposible no abren un hilo que no existe', async () => {
    const session = sesion();
    await handleRpc(session, 'chat.open', { id: '100', topicId: 0 });
    expect(session.openChat).toHaveBeenLastCalledWith('100', undefined, undefined);
    await handleRpc(session, 'chat.open', { id: '100', topicId: 4000000000 });
    expect(session.openChat).toHaveBeenLastCalledWith('100', undefined, undefined);
    await handleRpc(session, 'chat.open', { id: '100', topicId: 'siete' });
    expect(session.openChat).toHaveBeenLastCalledWith('100', undefined, undefined);
  });
});
