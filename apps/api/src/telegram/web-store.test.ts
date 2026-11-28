import { describe, expect, it } from 'vitest';
import { WebChatStore } from './web-store';
import type { LiveChat, LiveMessage } from '@wrgram/telegram';

const chat = (id: string, overrides: Partial<LiveChat> = {}): LiveChat => ({
  id, accountId: '9', title: `Chat ${id}`, initials: 'C', color: 'blue', kind: 'private',
  preview: 'hola', time: '10:00', unread: 0, pinned: false, messageScope: 'global',
  lastMessageAt: 1_700_000_000, lastMessageId: 1, isSelf: false, canSendText: true,
  readOutgoingId: 0, ...overrides,
});
const message = (id: string, chatId = '123'): LiveMessage => ({
  id, chatId, text: `Texto ${id}`, sender: 'Ana', outgoing: false, time: '10:00',
  accountId: '9', messageId: Number(id), sentAt: 1_700_000_000, editedAt: 0, kind: 'text',
});

describe('acumulador de estado web', () => {
  it('proyecta un estado inicial que el puente acepta', () => {
    const store = new WebChatStore();
    store.setSelf('9', 'Webrom'); store.setAuth('ready'); store.setConnection('connected');
    store.replaceChats([chat('123')], null); store.setActive('123'); store.replaceMessages('123', [message('7')]);
    const state = store.project();
    expect(state.access).toEqual({ checked: true, allowed: true, blocked: false, expiresAt: 0 });
    expect(state.ready).toBe(true);
    expect(state.auth).toBe('ready');
    expect(state.chats.map(row => row.id)).toEqual(['123']);
    expect(state.messages.map(row => row.id)).toEqual(['7']);
    expect(state.canSend).toBe(true);
  });
  it('la ventana de mensajes es solo la del chat activo', () => {
    const store = new WebChatStore();
    store.replaceChats([chat('123'), chat('456')], null);
    store.replaceMessages('123', [message('7')]); store.replaceMessages('456', [message('8', '456')]);
    store.setActive('456');
    expect(store.project().messages.map(row => row.id)).toEqual(['8']);
  });
  it('los mensajes más antiguos se anteponen sin repetir id', () => {
    const store = new WebChatStore();
    store.setActive('123'); store.replaceMessages('123', [message('7')]);
    store.prependMessages('123', [message('5'), message('6')], null);
    expect(store.activeMessages().map(item => item.id)).toEqual(['5', '6', '7']);
    store.prependMessages('123', [message('6')], null);
    expect(store.activeMessages().map(item => item.id)).toEqual(['5', '6', '7']);
  });
  it('un mensaje nuevo del chat activo entra en la ventana y reordena la lista', () => {
    const store = new WebChatStore();
    store.replaceChats([chat('123'), chat('456')], null);
    store.setActive('456'); store.replaceMessages('456', [message('8', '456')]);
    store.upsertMessage(message('9', '456'));
    expect(store.activeMessages().map(item => item.id)).toEqual(['8', '9']);
    store.upsertChat(chat('456', { lastMessageAt: 1_800_000_000, preview: 'Texto 9' }));
    expect(store.project().chats.map(row => row.id)).toEqual(['456', '123']);
  });
  it('la paginación avanza y avisa de que se acabó', () => {
    const store = new WebChatStore();
    store.replaceChats([chat('123')], 'c1');
    expect(store.hasMoreChats()).toBe(true);
    store.appendChats([chat('456')], null);
    expect(store.chatsFor('main').map(item => item.id)).toEqual(['123', '456']);
    expect(store.hasMoreChats()).toBe(false);
  });
  it('la lista archivada deja fuera los chats principales', () => {
    const store = new WebChatStore();
    store.replaceChats([chat('123'), chat('456', { archived: true })], null);
    expect(store.chatsFor('main').map(item => item.id)).toEqual(['123']);
    expect(store.chatsFor('archive').map(item => item.id)).toEqual(['456']);
  });
  it('una carpeta pide su propia lista de chats a TDLib', () => {
    const store = new WebChatStore();
    store.setList('folder:3');
    expect(store.chatListTd()).toEqual({ _: 'chatListFolder', chat_folder_id: 3 });
    expect(store.activeList()).toBe('folder:3');
    store.setList('archive');
    expect(store.chatListTd()).toEqual({ _: 'chatListArchive' });
    store.setList('cualquiera');
    expect(store.chatListTd()).toEqual({ _: 'chatListMain' });
  });
  it('la carpeta se proyecta tal cual la anunció Telegram, archivados incluidos', () => {
    const store = new WebChatStore();
    store.setFolders([{ id: 3, title: 'Familia', shareable: true, hasLinks: false }]);
    store.setList('folder:3');
    store.replaceChats([chat('123'), chat('456', { archived: true })], null);
    expect(store.project().folders).toEqual([{ id: 3, title: 'Familia' }]);
    expect(store.chatsFor(store.activeList()).map(item => item.id)).toEqual(['123', '456']);
    store.setList('main');
    expect(store.chatsFor(store.activeList()).map(item => item.id)).toEqual(['123']);
  });
  it('las etiquetas se leen del anuncio de carpetas', () => {
    const store = new WebChatStore();
    expect(store.folderTags()).toBe(false);
    store.setFolderTags(true);
    expect(store.folderTags()).toBe(true);
  });
  it('la ventana que carga o que falló lo dice en el estado', () => {
    const store = new WebChatStore();
    store.setActive('123');
    store.setHistoryLoading(true);
    expect(store.project().history).toMatchObject({ loading: true, error: '' });
    store.setHistoryLoading(false, 'No llegaron los mensajes anteriores');
    expect(store.project().history).toMatchObject({ loading: false, error: 'No llegaron los mensajes anteriores' });
  });
  it('un leído saliente no borra el contador de no leídos entrantes', () => {
    const store = new WebChatStore();
    store.replaceChats([chat('123', { unread: 3 })], null);
    store.markRead('123', 9, 0);
    expect(store.project().chats[0].unread).toBe(0);
    store.replaceChats([chat('123', { unread: 3 })], null);
    store.markRead('123', 12);
    expect(store.project().chats[0].unread).toBe(3);
  });
  it('el final de la lista de chats y el del historial son dos cosas distintas', () => {
    const store = new WebChatStore();
    store.replaceChats([chat('123')], 'c1');
    store.setActive('123');
    store.replaceMessages('123', [message('7')], '5');
    expect(store.project()).toMatchObject({ chatsEnd: false, history: { end: false } });
    expect(store.olderCursorOf('123')).toBe('5');
    store.prependMessages('123', [message('4')], null);
    expect(store.project()).toMatchObject({ chatsEnd: false, history: { end: true } });
    expect(store.olderCursorOf('123')).toBeNull();
  });
});

describe('el paso de acceso con el motivo que dijo Telegram', () => {
  // «unsupported» es el único paso sin formulario: sin el motivo, la pantalla se queda
  // en «Preparando conexión segura…» sin decir nunca qué pasó.
  it('lleva el motivo del paso al hueco que la pantalla lee', () => {
    const store = new WebChatStore();
    store.setAuth('unsupported', 'Esta cuenta pide una aplicación autorizada.');
    expect(store.project()).toMatchObject({ auth: 'unsupported', error: 'Esta cuenta pide una aplicación autorizada.' });
  });
  it('un paso con formulario no saca motivo ninguno', () => {
    const store = new WebChatStore();
    store.setAuth('phone', 'no toca');
    expect(store.project().error).toBe('');
  });
  // `NativeSnapshot.java:22-23`: los campos del paso viajan con el paso. Guardarlos sin borrarlos dejaría
  // la pista de una contraseña vieja pintada en el formulario de registro.
  it('los campos del paso entran y salen con el paso que los trajo', () => {
    const store = new WebChatStore();
    store.setAuth('registration', '', { authTerms: 'Los términos.', authMinAge: 13 });
    expect(store.project()).toMatchObject({ auth: 'registration', authTerms: 'Los términos.', authMinAge: 13 });
    expect(store.project().authHint).toBeUndefined();
    store.setAuth('password', '', { authHint: 'El gato', authRecoveryAvailable: true, authRecoveryPattern: 'r*_@d***.com' });
    expect(store.project()).toMatchObject({ auth: 'password', authHint: 'El gato', authRecoveryAvailable: true, authRecoveryPattern: 'r*_@d***.com' });
    expect(store.project().authTerms).toBeUndefined();
    store.setAuth('phone');
    const limpio = store.project();
    for (const clave of ['authHint', 'authRecoveryAvailable', 'authRecoveryPattern', 'authTerms', 'authMinAge'] as const) {
      expect(limpio[clave], clave).toBeUndefined();
    }
  });
});

describe('la cartera que la sesión aporta', () => {
  it('el fotograma lleva el saldo que la sesión oyó', () => {
    const store = new WebChatStore();
    store.setSelf('9', 'Webrom'); store.setAuth('ready');
    expect(store.project().wallet).toEqual({ stars: 0, nanostars: 0, premium: false });
    // `NativeSnapshot.java:47-49`: la bandeja no calcula nada, solo pregunta a la sesión, y esa respuesta entra
    // en cada fotograma mientras siga de pie.
    let saldo = { stars: 12, nanostars: 940, premium: true };
    store.wallet = () => saldo;
    expect(store.project().wallet).toEqual({ stars: 12, nanostars: 940, premium: true });
    saldo = { stars: 4, nanostars: 0, premium: true };
    expect(store.project().wallet).toEqual({ stars: 4, nanostars: 0, premium: true });
  });
});

/**
 * Ronda EG: las dos marcas del envío. `TdSession.java:63-64` lleva un `Set` de chats enviando y un `Map` de los
 * que vencieron sin confirmación, y `NativeSnapshot.java:20` manda al puente solo los del chat abierto. El store
 * web es el equivalente de ese par de campos, así que las pruebas miden lo mismo: a quién se le pone la marca,
 * quién la ve proyectada y qué la borra.
 */
describe('las dos marcas del envío', () => {
  const listo = () => {
    const store = new WebChatStore();
    store.setSelf('9', 'Webrom'); store.setAuth('ready'); store.setConnection('connected');
    store.replaceChats([chat('123'), chat('456')], null); store.setActive('123');
    return store;
  };
  it('empiezan apagadas y viajan en el fotograma', () => {
    const state = listo().project();
    expect(state.sending).toBe(false);
    expect(state.uncertain).toBe(false);
  });
  it('la marca es del chat que envía, no del que se mira después', () => {
    const store = listo();
    store.markSending('123', true);
    expect(store.project().sending).toBe(true);
    store.setActive('456');
    expect(store.project().sending).toBe(false);
    store.markSending('456', true);
    store.setActive('123');
    expect(store.project().sending).toBe(true);
    store.markSending('123', false);
    expect(store.project().sending).toBe(false);
    expect(store.isSending('456')).toBe(true);
  });
  it('el vencimiento deja el chat dudoso hasta que la persona reconozca', () => {
    const store = listo();
    store.markUncertainSend('123');
    expect(store.uncertainSend('123')).toBe(true);
    expect(store.project().uncertain).toBe(true);
    store.acknowledgeUncertainSend('123');
    expect(store.uncertainSend('123')).toBe(false);
    expect(store.project().uncertain).toBe(false);
  });
  it('la fila propia que llega deshace la duda, la ajena no', () => {
    const store = listo();
    store.markUncertainSend('123');
    store.upsertMessage(message('9'));
    expect(store.uncertainSend('123')).toBe(true); // Lo que escribió otro no dice nada del envío propio.
    store.upsertMessage({ ...message('10'), outgoing: true });
    expect(store.uncertainSend('123')).toBe(false);
  });
  it('la duda de otro chat no se ve desde el que está delante', () => {
    const store = listo();
    store.markUncertainSend('456');
    expect(store.project().uncertain).toBe(false);
    store.setActive('456');
    expect(store.project().uncertain).toBe(true);
  });
  it('caer la sesión barre las dos marcas', () => {
    const store = listo();
    store.markSending('123', true); store.markUncertainSend('123');
    store.setAuth('closed');
    expect(store.isSending('123')).toBe(false);
    expect(store.uncertainSend('123')).toBe(false);
    store.setAuth('ready');
    expect(store.project().sending).toBe(false);
    expect(store.project().uncertain).toBe(false);
  });
  it('un chat sin abrir no puede estar enviando', () => {
    const store = new WebChatStore();
    store.setAuth('ready');
    expect(store.project().sending).toBe(false);
    expect(store.project().uncertain).toBe(false);
  });
});

/**
 * `TdSession.java:406-410`: el aviso de lectura de un hilo del foro. Android lo atiende porque su barra de tema y
 * su divisor viven de la frontera en memoria; la web tiene el mismo par de cosas (`WebTopic` en el fotograma y el
 * divisor por ventana), así que el aviso no puede caer en `default`.
 */
describe('ronda ES · el aviso de lectura del tema abierto', () => {
  /** Foro con el tema 77 abierto, leído hasta el 40 con tres no leídos y el último mensaje en el 60. */
  function conTema() {
    const store = new WebChatStore();
    store.setSelf('9', 'Webrom'); store.setAuth('ready'); store.setConnection('connected');
    store.replaceChats([chat('123')], null);
    store.setActive('123');
    store.setTopic({ id: 77, name: 'Trabajo', closed: false, readInbox: '40', unread: 3 }, 60);
    return store;
  }

  it('la frontera sube y el contador se calla al alcanzar el mensaje más nuevo', () => {
    const store = conTema();
    expect(store.topicRead('123', 77, 60), 'leer hasta el último mensaje es un cambio').toBe(true);
    expect(store.topicState()).toMatchObject({ readInbox: '60', unread: 0 });
    expect(store.project().topic, 'la barra del tema se pinta del fotograma').toMatchObject({ readInbox: '60', unread: 0 });
  });

  it('un aviso a medias deja el contador donde estaba', () => {
    const store = conTema();
    expect(store.topicRead('123', 77, 55)).toBe(true);
    expect(store.topicState()).toMatchObject({ readInbox: '55', unread: 3 });
  });

  it('un aviso más viejo que la frontera no la baja', () => {
    const store = conTema();
    expect(store.topicRead('123', 77, 20), 'TDLib pudo mandar el aviso viejo después: no hay nada que cambiar').toBe(false);
    expect(store.topicState()).toMatchObject({ readInbox: '40', unread: 3 });
  });

  it('otro tema no mueve la barra del abierto', () => {
    const store = conTema();
    expect(store.topicRead('123', 88, 90)).toBe(false);
    expect(store.topicState()).toMatchObject({ readInbox: '40', unread: 3 });
  });

  it('el divisor del hilo cae cuando la lectura lo cruzó, y solo entonces', () => {
    const store = conTema();
    store.jumpWindow('123', [message('45'), message('50')], 45, true);
    expect(store.anchorOf('123')).toBe('45');
    expect(store.topicRead('123', 77, 44), 'la frontera sube; el divisor, todavía no').toBe(true);
    expect(store.anchorOf('123')).toBe('45');
    expect(store.topicRead('123', 77, 44), 'el mismo aviso repetido no tiene nada que contar').toBe(false);
    expect(store.topicRead('123', 77, 45)).toBe(true);
    expect(store.anchorOf('123'), '`clearAnchor` (`HistoryWindow.java:73-75`)').toBe('0');
  });

  it('el divisor del foro no se toca por leer un tema', () => {
    const store = new WebChatStore();
    store.setSelf('9', 'Webrom'); store.setAuth('ready'); store.replaceChats([chat('123')], null);
    store.setActive('123');
    store.jumpWindow('123', [message('45'), message('50')], 45, true);
    store.setTopic({ id: 77, name: 'Trabajo', closed: false, readInbox: '40', unread: 3 }, 60);
    store.topicRead('123', 77, 60);
    store.setTopic(null);
    expect(store.anchorOf('123'), 'la ventana del foro conserva su divisor: es otra clave').toBe('45');
  });
});

describe('ronda ET · repintar a quien escribe', () => {
  const fila = (id: string, web: Record<string, unknown>, chatId = '123'): LiveMessage => ({
    ...message(id, chatId), web: web as never,
  });
  const estado = { customEmojiId: '77', expiration: 2_000_000_000 };

  it('solo cambia las filas de esa persona y avisa que hubo trabajo', () => {
    const store = new WebChatStore();
    store.setSelf('9', 'Webrom'); store.setAuth('ready'); store.replaceChats([chat('123')], null);
    store.setActive('123');
    store.replaceMessages('123', [fila('7', { authorKind: 'user', authorId: '42' }), fila('8', { authorKind: 'user', authorId: '77' })]);
    expect(store.paintSender('42', { premium: true, emojiStatus: estado })).toBe(true);
    const [primera, segunda] = store.project().messages;
    expect(primera).toMatchObject({ id: '7', senderPremium: true, senderEmojiStatus: estado });
    expect(segunda, 'la fila de otra persona no se toca').not.toHaveProperty('senderPremium');
  });

  it('nada viene sin decir, todo se quita poniéndolo a nulo', () => {
    const store = new WebChatStore();
    store.replaceChats([chat('123')], null); store.setActive('123');
    store.replaceMessages('123', [fila('7', { authorKind: 'user', authorId: '42', senderPremium: true, senderEmojiStatus: estado, senderPhoto: { id: 501, kind: 'image' } })]);
    expect(store.paintSender('42', { premium: undefined }), 'la clave ausente no borra lo que el aviso no trae').toBe(false);
    expect(store.project().messages[0]).toMatchObject({ senderPremium: true });
    expect(store.paintSender('42', { premium: false, emojiStatus: null, photo: null })).toBe(true);
    const tras = store.project().messages[0];
    expect(tras).not.toHaveProperty('senderPremium');
    expect(tras).not.toHaveProperty('senderEmojiStatus');
    expect(tras, 'así se retira el avatar cuando la persona se quita la foto').not.toHaveProperty('senderPhoto');
    expect(store.paintSender('42', { premium: false, emojiStatus: null, photo: null }), 'retirar lo que ya no estaba no es un cambio').toBe(false);
  });

  it('se repintan también las ventanas que no están delante', () => {
    const store = new WebChatStore();
    store.replaceChats([chat('123'), chat('456')], null);
    store.replaceMessages('123', [fila('7', { authorKind: 'user', authorId: '42' })]);
    store.replaceMessages('456', [fila('8', { authorKind: 'user', authorId: '42' }, '456')]);
    store.setActive('123');
    expect(store.paintSender('42', { premium: true })).toBe(true);
    expect(store.project().messages[0]).toMatchObject({ senderPremium: true });
    store.setActive('456');
    expect(store.project().messages[0], 'la ventana leída antes no se queda sin su chapa').toMatchObject({ id: '8', senderPremium: true });
  });

  it('el canal con el mismo número no se confunde con la persona', () => {
    const store = new WebChatStore();
    store.replaceChats([chat('42')], null); store.setActive('42');
    store.replaceMessages('42', [fila('7', { authorKind: 'chat', authorId: '42' })]);
    expect(store.paintSender('42', { premium: true }), 'NativeSnapshot.java:150 escribe la chapa en ramas distintas').toBe(false);
    expect(store.project().messages[0]).not.toHaveProperty('senderPremium');
    expect(store.paintSender('', { premium: true })).toBe(false);
  });

  it('repetir el mismo marcado deja la fila en su sitio', () => {
    const store = new WebChatStore();
    store.replaceChats([chat('123')], null); store.setActive('123');
    store.replaceMessages('123', [fila('7', { authorKind: 'user', authorId: '42' })]);
    expect(store.paintSender('42', { premium: true, emojiStatus: estado })).toBe(true);
    expect(store.paintSender('42', { premium: true, emojiStatus: { ...estado, expiration: 2_000_000_000 } }), 'la comparación es por contenido, no por referencia').toBe(false);
    expect(store.paintSender('42', { emojiStatus: { customEmojiId: '88', expiration: estado.expiration } })).toBe(true);
    expect(store.project().messages[0].senderEmojiStatus).toEqual({ customEmojiId: '88', expiration: estado.expiration });
  });

  it('un retrato propio nuevo sale en el fotograma', () => {
    const store = new WebChatStore();
    store.setSelf('9', 'Webrom'); store.setAuth('ready'); store.replaceChats([chat('123')], null);
    expect(store.project(), 'sin aviso no hay clave que prometer').not.toHaveProperty('emojiStatus');
    store.setSelfStatus(estado);
    expect(store.project().emojiStatus).toEqual(estado);
    store.setSelfStatus(null);
    expect(store.project().emojiStatus, 'a nulo sí se proyecta: la pantalla quita la estrella').toBeNull();
  });
});
