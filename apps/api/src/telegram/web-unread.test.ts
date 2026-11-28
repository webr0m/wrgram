import { describe, expect, it, vi } from 'vitest';
import { TdlibSession, firstUnreadFromEnd, unreadOffset } from './tdlib';
import { handleRpc } from './rpc';
import { WebChatStore } from './web-store';
import type { LiveMessage } from '@wrgram/telegram';
import type { TelegramWebConfig } from './config';

/**
 * La ronda DM lleva a la web la apertura anclada en el primer no leído de `TdSession.java:788-862` y el
 * `loadNewer` de `:1063-1083`, con las tres marcas que `HistoryWindow.java:17-25` guarda en cada ventana.
 * Las pruebas de número son las de Android: `unreadOffset` y `firstUnreadFromEnd` son `static` en el puente
 * justamente para poder medirlas solas, y aquí se miden con los mismos casos.
 */

const live = (id: number, chatId = '100', overrides: Partial<LiveMessage> = {}): LiveMessage => ({
  id: `${chatId}/${id}`, chatId, accountId: '9', messageId: id, text: `Texto ${id}`, sender: 'Ana',
  outgoing: false, sentAt: 1_700_000_000, editedAt: 0, kind: 'text', time: '10:00', ...overrides,
});
const td = (id: number, outgoing = false) => ({
  _: 'message', id, chat_id: '100', date: 1_700_000_000, is_outgoing: outgoing,
  sender_id: { _: 'messageSenderUser', user_id: outgoing ? '9' : '8' },
  content: { _: 'messageText', text: { text: `m${id}`, entities: [] } },
});

describe('los números del ancla, medidos como los mide Android', () => {
  it('el offset negativo cuenta el propio mensaje de la frontera', () => {
    // `TdSession.java:867-870`.
    expect(unreadOffset(3, false)).toBe(0);
    expect(unreadOffset(0, true)).toBe(-1);
    expect(unreadOffset(3, true)).toBe(-4);
    expect(unreadOffset(-2, true)).toBe(-1);
    expect(unreadOffset(500, true)).toBe(-99);
  });
  it('sin frontera el divisor es el enésimo entrante contando desde el último', () => {
    // `TdSession.java:877-891`.
    expect(firstUnreadFromEnd([], 3)).toBe(0);
    expect(firstUnreadFromEnd([td(10, true), td(11, true)], 2)).toBe(10);
    expect(firstUnreadFromEnd([td(10), td(11), td(12)], 2)).toBe(11);
    expect(firstUnreadFromEnd([td(10), td(11), td(12)], 9)).toBe(10);
    // El orden de la página no está garantizado: `:879` lo dice y por eso Android recoge los ids en un conjunto.
    expect(firstUnreadFromEnd([td(12), td(10), td(11)], 2)).toBe(11);
    expect(firstUnreadFromEnd([td(10), td(11), td(12)], 0)).toBe(12);
  });
});

describe('las tres marcas de la ventana', () => {
  it('el salto se queda con su divisor solo si la fila está dentro', () => {
    // `HistoryWindow.java:70`: `anchor = anchorId > 0 && items.containsKey(anchorId) ? anchorId : 0`.
    const store = new WebChatStore();
    store.jumpWindow('100', [live(11), live(12)], 11, false);
    expect(store.anchorOf('100')).toBe('11');
    expect(store.historyLatestOf('100')).toBe(false);
    // `:69`: `end = false` —debajo queda el hueco que `history.newer` cerrará— y arriba, la página entera.
    expect(store.olderCursorOf('100')).toBe('11');
    const otra = new WebChatStore();
    otra.jumpWindow('100', [live(20)], 11, false);
    expect(otra.anchorOf('100')).toBe('0');
  });
  it('la lectura que alcanza el divisor se lo lleva', () => {
    // `TdSession.java:405` llama a `clearAnchor` en cuanto `lastReadInboxMessageId` llega al ancla.
    const store = new WebChatStore();
    store.setSelf('9', 'Webrom'); store.setAuth('ready'); store.setConnection('connected');
    store.replaceChats([{ id: '100', accountId: '9', title: 'Ana', initials: 'A', color: 'blue', kind: 'private',
      preview: 'hola', time: '10:00', unread: 2, pinned: false, messageScope: 'global', lastMessageAt: 1,
      lastMessageId: 12, isSelf: false, canSendText: true, readOutgoingId: 0 }], null);
    store.setActive('100');
    store.jumpWindow('100', [live(11), live(12)], 11, false);
    // `HistoryWindow.java:74`: por debajo del ancla la marca no se mueve; el lector todavía no la alcanzó.
    store.markRead('100', 10);
    expect(store.anchorOf('100')).toBe('11');
    store.markRead('100', 11);
    expect(store.anchorOf('100')).toBe('0');
  });
  it('lo que llega vivo por encima del hueco no se cuela en la ventana', () => {
    // `HistoryWindow.java:101-107`: `if (!latest && !items.isEmpty() && message.id > items.lastKey()) return;`.
    const store = new WebChatStore();
    store.setActive('100');
    store.jumpWindow('100', [live(11), live(12)], 11, false);
    store.upsertMessage(live(30));
    expect(store.activeMessages().map(row => row.messageId)).toEqual([11, 12]);
    // La misma ventana al día sí que guarda lo que llega: la guarda de `:104` solo vale para el tramo anclado.
    store.jumpWindow('100', [live(11), live(12)], 11, true);
    store.upsertMessage(live(30));
    expect(store.activeMessages().map(row => row.messageId)).toEqual([11, 12, 30]);
  });
  it('la copia solo vale veinte segundos y nunca si no está al día', () => {
    // `canReuseLatest` (`HistoryWindow.java:77-79`). `!stale` es el `stale = !connected` de `:82`.
    const store = new WebChatStore();
    store.setConnection('connected');
    expect(store.canReuseLatest('100')).toBe(false);
    store.replaceMessages('100', [live(1)], null);
    expect(store.canReuseLatest('100')).toBe(true);
    expect(store.canReuseLatest('100', Date.now() + 20_001)).toBe(false);
    store.jumpWindow('100', [live(1)], 1, false);
    expect(store.canReuseLatest('100')).toBe(false);
    store.setHistoryLoading(true);
    expect(store.canReuseLatest('100')).toBe(false);
    store.setConnection('offline');
    expect(store.canReuseLatest('100')).toBe(false);
  });
  it('la ventana no pasa de las trescientas filas del puente', () => {
    // `HistoryWindow.LIMIT` (`:12`) y el `pollLastEntry` de `:99` al pagar hacia atrás: se suelta el techo, no
    // el suelo, porque lo que se acaba de descubrir es lo más viejo.
    const store = new WebChatStore();
    store.setActive('100');
    store.replaceMessages('100', Array.from({ length: 300 }, (_, i) => live(101 + i)), '101');
    store.prependMessages('100', Array.from({ length: 250 }, (_, i) => live(i + 1)), '1');
    const rows = store.activeMessages();
    expect(rows.length).toBe(300);
    expect(rows[0].messageId).toBe(1);
    expect(rows[rows.length - 1].messageId).toBe(300);
    expect(store.historyLatestOf('100')).toBe(false);
  });
  it('bajar un tramo cierra la ventana solo cuando Telegram dice que llegó', () => {
    // `newer` (`HistoryWindow.java:80-90`).
    const store = new WebChatStore();
    store.setActive('100');
    store.setConnection('connected');
    store.jumpWindow('100', [live(11), live(12)], 11, false);
    store.appendNewer('100', [live(13), live(14)], false, true);
    expect(store.activeMessages().map(row => row.messageId)).toEqual([11, 12, 13, 14]);
    expect(store.historyLatestOf('100')).toBe(false);
    // Página vacía con el hueco esperado: la frase del puente, no un silencio.
    store.appendNewer('100', [], false, true);
    expect(store.project().history.error).toBe('Telegram aún no devolvió los mensajes siguientes. Puedes reintentar.');
    // Página vacía sin nada que esperar (`added == 0 && !knownNewer`, `:86`): ya se está al día. El aviso
    // anterior no lo borra la respuesta —`newer()` solo escribe (`:87-88`)—, lo borra el `beginNewer` de la
    // ronda siguiente, que en la web es el `setHistoryLoading(true)` de `loadNewer`.
    store.appendNewer('100', [], false, false);
    expect(store.historyLatestOf('100')).toBe(true);
    expect(store.project().history.error).toBe('Telegram aún no devolvió los mensajes siguientes. Puedes reintentar.');
    store.setHistoryLoading(true);
    expect(store.project().history.error).toBe('');
    store.setHistoryLoading(false);
    store.jumpWindow('100', [live(11)], 11, false);
    store.appendNewer('100', [live(12)], true, true);
    expect(store.historyLatestOf('100')).toBe(true);
  });
  it('las filas nuevas por debajo del cursor no reescriben la ventana', () => {
    // `message.id > read.cursor` (`:84`): la página de «más reciente» no toca lo ya leído.
    const store = new WebChatStore();
    store.setActive('100');
    store.jumpWindow('100', [live(12, '100', { text: 'antes' })], 0, false);
    store.appendNewer('100', [live(11, '100', { text: 'después' })], false, true);
    expect(store.activeMessages().map(row => row.text)).toEqual(['antes']);
  });
  it('el ancla viaja en el fotograma como en `NativeSnapshot.java:38`', () => {
    const store = new WebChatStore();
    store.setActive('100');
    expect(store.project().history.anchor).toBe('0');
    store.jumpWindow('100', [live(11), live(12)], 11, false);
    expect(store.project().history).toEqual({ loading: false, error: '', end: false, latest: false, anchor: '11' });
  });
});

describe('abrir el chat donde está el primer no leído', () => {
  const sesion = (chat: Record<string, unknown>, page: Record<string, unknown>[]) => {
    const session = new TdlibSession({ persist: false, dataDir: '.private/tests-not-opened' } as TelegramWebConfig, 'test-web-parity'); (session as unknown as { ageStore: { allowed(): boolean } }).ageStore = { allowed: () => true }; // El muro de edad consulta el almacén, y estos dobles no escriben en el directorio que juran no abrir.
    const invoke = vi.fn(async (query: Record<string, any>): Promise<Record<string, any>> => {
      if (query._ === 'getChat') return { _: 'chat', id: '100', title: 'Ana', type: { _: 'chatTypePrivate', user_id: '9' }, permissions: { can_send_basic_messages: true }, ...chat };
      if (query._ === 'getUser') return { _: 'user', id: '9', first_name: 'Ana', type: { _: 'userTypeRegular' } };
      if (query._ === 'getChatHistory') return { messages: page };
      return { _: 'ok' };
    });
    const internals = session as unknown as { client: unknown; auth: unknown; meId: string; store: WebChatStore };
    internals.client = { invoke };
    internals.auth = { step: 'ready' };
    internals.meId = '9';
    // `stale = !connected` (`HistoryWindow.java:69`): sin conexión la ventana no se declara al día, y las
    // pruebas de abajo miden la sesión conectada.
    internals.store.setConnection('connected');
    return { session, invoke };
  };
  const sinLeer = { unread_count: 3, last_read_inbox_message_id: 10, last_message: td(13) };

  it('la página pide la frontera con su offset y la ventana nace anclada', async () => {
    // La página se detiene antes del último mensaje que Telegram conoce (`newest`, `:826`): el hueco de abajo
    // es justo lo que `history.newer` tendrá que cerrar.
    const { session, invoke } = sesion(sinLeer, [td(11), td(12)]);
    await session.openChat('100');
    expect(invoke).toHaveBeenCalledWith(expect.objectContaining({
      _: 'getChatHistory', chat_id: '100', from_message_id: 10, offset: -4, limit: 100,
    }));
    const state = session.stateSnapshot();
    expect(state.history).toMatchObject({ latest: false, anchor: '11' });
    expect(state.messages.map(message => message.id)).toEqual(['11', '12']);
    expect(state.chats.find(chat => chat.id === '100')?.readInbox).toBe('10');
  });
  it('un chat leído al final entra por la última página de siempre', async () => {
    const { session, invoke } = sesion({ unread_count: 0, last_read_inbox_message_id: 13, last_message: td(13) }, [td(13)]);
    await session.openChat('100');
    expect(invoke).toHaveBeenCalledWith(expect.objectContaining({ _: 'getChatHistory', from_message_id: 0, offset: 0, limit: 40 }));
    expect(session.stateSnapshot().history).toMatchObject({ latest: true, anchor: '0' });
  });
  it('la marca de lectura desconocida no deja el chat anclado al final', async () => {
    // `:789-790`: privado sin `readInbox` declarado, con no leídos —es el caso que se negaba antes—.
    const { session, invoke } = sesion({ unread_count: 2, last_message: td(12) }, [td(10), td(11), td(12)]);
    await session.openChat('100');
    expect(invoke).toHaveBeenCalledWith(expect.objectContaining({ _: 'getChatHistory', from_message_id: 0, offset: 0, limit: 100 }));
    expect(session.stateSnapshot().history.anchor).toBe('11');
  });
  it('la página corta se reintenta con los dos plazos del puente', async () => {
    // `:817-821`: una fila con más no leídos prometidos es base de datos abriendo, no chat vacío.
    const session = new TdlibSession({ persist: false, dataDir: '.private/tests-not-opened' } as TelegramWebConfig, 'test-web-parity'); (session as unknown as { ageStore: { allowed(): boolean } }).ageStore = { allowed: () => true }; // El muro de edad consulta el almacén, y estos dobles no escriben en el directorio que juran no abrir.
    const respuestas = [[td(11)], [td(11), td(12), td(13)]];
    let turno = 0;
    const invoke = vi.fn(async (query: Record<string, any>): Promise<Record<string, any>> => {
      if (query._ === 'getChat') return { _: 'chat', id: '100', title: 'Ana', type: { _: 'chatTypePrivate', user_id: '9' }, ...sinLeer };
      if (query._ === 'getUser') return { _: 'user', id: '9', first_name: 'Ana', type: { _: 'userTypeRegular' } };
      if (query._ === 'getChatHistory') return { messages: respuestas[Math.min(turno++, respuestas.length - 1)] };
      return { _: 'ok' };
    });
    Object.assign(session as unknown as Record<string, unknown>, { client: { invoke }, auth: { step: 'ready' }, meId: '9' });
    const inicio = Date.now();
    await session.openChat('100');
    expect(Date.now() - inicio).toBeGreaterThanOrEqual(280);
    expect(session.stateSnapshot().history.anchor).toBe('11');
  });
  it('sin frontera se baja hasta juntar los no leídos prometidos', async () => {
    // `locateUnreadFromEnd` (`:833-862`): la primera página tiene dos entrantes y el chat declara cinco.
    const session = new TdlibSession({ persist: false, dataDir: '.private/tests-not-opened' } as TelegramWebConfig, 'test-web-parity'); (session as unknown as { ageStore: { allowed(): boolean } }).ageStore = { allowed: () => true }; // El muro de edad consulta el almacén, y estos dobles no escriben en el directorio que juran no abrir.
    const invoke = vi.fn(async (query: Record<string, any>): Promise<Record<string, any>> => {
      if (query._ === 'getChat') return { _: 'chat', id: '100', title: 'Ana', type: { _: 'chatTypePrivate', user_id: '9' }, unread_count: 5, last_message: td(20) };
      if (query._ === 'getUser') return { _: 'user', id: '9', first_name: 'Ana', type: { _: 'userTypeRegular' } };
      if (query._ === 'getChatHistory') {
        return { messages: query.from_message_id === 0 ? [td(19), td(20)] : [td(14), td(15), td(16), td(17), td(18)] };
      }
      return { _: 'ok' };
    });
    Object.assign(session as unknown as Record<string, unknown>, { client: { invoke }, auth: { step: 'ready' }, meId: '9' });
    await session.openChat('100');
    expect(invoke).toHaveBeenCalledWith(expect.objectContaining({ _: 'getChatHistory', from_message_id: 19, offset: 0, limit: 100 }));
    const state = session.stateSnapshot();
    // `:843` cuenta el divisor con los no leídos que quedaban al entrar en la página (`left` de `:851`), no con
    // los cinco del chat: de `[14..18]` se descartan los tres más nuevos y la raya queda en el 16.
    expect(state.history).toMatchObject({ latest: false, anchor: '16' });
    expect(state.messages.map(message => message.id)).toEqual(['14', '15', '16', '17', '18']);
  });
  it('reabrir el chat leído no vuelve a pedir nada', async () => {
    // `canReuseLatest` (`:773`, `:784`): la copia de menos de veinte segundos se reutiliza.
    const { session, invoke } = sesion({ unread_count: 0, last_read_inbox_message_id: 13, last_message: td(13) }, [td(13)]);
    await session.openChat('100');
    const paginas = invoke.mock.calls.filter(call => (call[0] as { _: string })._ === 'getChatHistory').length;
    await session.openChat('100');
    expect(invoke.mock.calls.filter(call => (call[0] as { _: string })._ === 'getChatHistory').length).toBe(paginas);
    expect(session.stateSnapshot().messages.map(message => message.id)).toEqual(['13']);
  });
  it('reabrir el chat con no leídos vuelve a buscar el divisor', async () => {
    // `:772` va delante de `:773`: mientras queden no leídos la apertura manda, y `resetAnchor` solo se llama al
    // reutilizar la ventana de un chat ya leído.
    const { session, invoke } = sesion(sinLeer, [td(11), td(12), td(13)]);
    await session.openChat('100');
    expect(session.stateSnapshot().history.anchor).toBe('11');
    const paginas = invoke.mock.calls.filter(call => (call[0] as { _: string })._ === 'getChatHistory').length;
    await session.openChat('100');
    expect(invoke.mock.calls.filter(call => (call[0] as { _: string })._ === 'getChatHistory').length).toBe(paginas + 1);
  });
});

describe('el tramo siguiente de una ventana anclada', () => {
  const sesion = (page: Record<string, unknown>[], newer: Record<string, unknown>[], chat: Record<string, unknown> = {}) => {
    const session = new TdlibSession({ persist: false, dataDir: '.private/tests-not-opened' } as TelegramWebConfig, 'test-web-parity'); (session as unknown as { ageStore: { allowed(): boolean } }).ageStore = { allowed: () => true }; // El muro de edad consulta el almacén, y estos dobles no escriben en el directorio que juran no abrir.
    const invoke = vi.fn(async (query: Record<string, any>): Promise<Record<string, any>> => {
      if (query._ === 'getChat') return { _: 'chat', id: '100', title: 'Ana', type: { _: 'chatTypePrivate', user_id: '9' }, ...chat };
      if (query._ === 'getUser') return { _: 'user', id: '9', first_name: 'Ana', type: { _: 'userTypeRegular' } };
      // La página del ancla es la de cien (`:812-813`); el tramo siguiente pide cuarenta (`:1074-1075`).
      if (query._ === 'getChatHistory') return { messages: query.limit === 100 ? page : newer };
      return { _: 'ok' };
    });
    Object.assign(session as unknown as Record<string, unknown>, { client: { invoke }, auth: { step: 'ready' }, meId: '9' });
    (session as unknown as { store: WebChatStore }).store.setConnection('connected');
    return { session, invoke };
  };

  it('baja desde su propio techo y se cierra al alcanzar el último', async () => {
    const { session, invoke } = sesion([td(11), td(12)], [td(13)], { unread_count: 3, last_read_inbox_message_id: 10, last_message: td(13) });
    await session.openChat('100');
    expect(session.stateSnapshot().history).toMatchObject({ latest: false, anchor: '11' });
    await session.loadNewer();
    expect(invoke).toHaveBeenCalledWith(expect.objectContaining({ _: 'getChatHistory', from_message_id: 12, offset: -40, limit: 40 }));
    const state = session.stateSnapshot();
    expect(state.messages.map(message => message.id)).toEqual(['11', '12', '13']);
    expect(state.history).toMatchObject({ latest: true, anchor: '11' });
  });
  it('con la ventana al día no se pide nada', async () => {
    const { session, invoke } = sesion([td(13)], [], { unread_count: 0 });
    await session.openChat('100');
    const paginas = invoke.mock.calls.length;
    await session.loadNewer();
    expect(invoke.mock.calls.length).toBe(paginas);
  });
  it('el rpc contesta cierto y sin parámetros, como el puente', async () => {
    const session = { loadNewer: vi.fn(async () => undefined), age: () => ({ allowed: () => true }) } as unknown as Record<string, any> & TdlibSession;
    expect(await handleRpc(session, 'history.newer', {})).toBe(true);
    expect(session.loadNewer).toHaveBeenCalledTimes(1);
  });
});
