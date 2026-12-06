import { describe, expect, it, vi } from 'vitest';
import { executeWebOperation, type WebOperationContext } from './web-operations';
import type { WebUpload, WebUploadStore } from './web-uploads'; import { SAFETY_ACCOUNT } from './web-account-safety'; import { SCOPE_BAD, SCOPE_BAD_KEY, SCOPE_BAD_MUTE, SCOPE_BAD_SOUND, SCOPE_MAX_MUTE, SCOPE_MUTE_CONFLICT, SCOPE_NOT_FLAG, SCOPE_NOTHING, SCOPE_SOUNDS_FAILED, SCOPE_UNKNOWN_SOUND } from './web-scopes'; import { STATS_BROKEN, STATS_CHANGED, STATS_NOT_A_COMMUNITY, STATS_NO_RIGHT } from './web-statistics'; // las nueve frases con las que la FN rechaza lo que Telegram no va a aceptar, y las cuatro con las que la FO niega lo que la comunidad no contesta
import type { WebSearchFilterStore } from './web-settings'; import { MEDIA_ALBUM_TYPE, MEDIA_CHANGED, MEDIA_NOT_MEDIA, MEDIA_REFUSED } from './web-media-edit'; // las cuatro frases con las que la FF corta el cambio de medio
import { MEMBERSHIP_ACCOUNT, MEMBERSHIP_BLOCKED, MEMBERSHIP_INSIDE, MEMBERSHIP_OUTSIDE, MEMBERSHIP_UNKNOWN, MEMBERSHIP_UNSUPPORTED } from './web-members'; import { STORE_PURCHASE_UNAVAILABLE, STAR_BAD_GIFT_CODE } from './web-stars'; // la FL lee la frase de tienda del puente // la FM la del código de regalo
import { UNSENT_ACCOUNT, UNSENT_ALREADY_SENT, UNSENT_DELETE_INCOMING, UNSENT_DELETE_SENT, UNSENT_INCOMING, UNSENT_NO_RETRY, UNSENT_NOT_ALLOWED, UNSENT_NOT_LOADED, UNSENT_PENDING, UNSENT_QUOTE, UNSENT_SENDER } from './web-unsent'; import { FEED_ACCOUNT } from './web-feed'; import { DOC_NOT_TEXT, DOC_TEXT_BYTES, type WebDocumentReader } from './web-documents'; import { DOWN_ADD_FAILED } from './web-downloads'; import type { WebBackgroundSlotStore } from './web-backgrounds'; import { BG_ACCOUNT, BG_BAD_ANGLE, BG_BAD_COLOR, BG_BAD_ID, BG_NOTHING } from './web-backgrounds'; // las cinco frases con las que la FP corta el fondo que la cuenta no va a aceptar

/** Archivos ya subidos: la ruta la pone el servidor, nunca aparece en los parámetros del visitante. */
const uploaded = (token: string, over: Partial<WebUpload> = {}): WebUpload => ({
  token, path: `/sessions/hash/uploads/${token}.jpg`, name: `${token}.jpg`, mime: 'image/jpeg', size: 18_000, kind: 'photo',
  width: 1600, height: 900, duration: 0, waveform: '', ...over,
});

/** Origen de Guardados tal como lo anuncia `updateSavedMessagesTopic`. */
const topic = (id: number, order: string, type: Record<string, any>, last?: Record<string, any> | null, over: Record<string, any> = {}) => ({
  _: 'savedMessagesTopic', id, order, is_pinned: false, type,
  last_message: last === undefined ? null : { _: 'message', chat_id: '777', ...last }, ...over,
});

function fixture(overrides: Partial<WebOperationContext> = {}) {
  const invoke = vi.fn(async (query: Record<string, any>): Promise<Record<string, any>> => {
    if (query._ === 'getChat') return { _: 'chat', id: '100', title: 'Ana', type: { _: 'chatTypePrivate', user_id: '9' }, notification_settings: { mute_for: 10, show_preview: false } };
    if (query._ === 'getMessageProperties') return { can_be_edited: true, can_be_deleted_only_for_self: true, can_be_deleted_for_all_users: false, can_be_forwarded: true, can_be_saved: true };
    if (query._ === 'getMessage') return { _: 'message', id: 7, chat_id: '100', can_be_saved: true, content: { _: 'messageText', text: { text: 'hola', entities: [] } } };
    if (query._ === 'getMe' || query._ === 'getUser') return { _: 'user', id: '9', first_name: 'Ana', last_name: 'Pérez', usernames: { editable_username: 'ana' }, type: { _: 'userTypeRegular' } };
    if (query._ === 'getUserFullInfo') return { bio: { text: 'Una bio', entities: [] } };
    if (query._ === 'getChatFolder') return {
      _: 'chatFolder', name: { _: 'chatFolderName', text: { text: 'Familia', entities: [] }, animate_custom_emoji: false },
      color_id: 2, is_shareable: true, pinned_chat_ids: [100], included_chat_ids: [101], excluded_chat_ids: [102],
      include_contacts: true, include_non_contacts: false, include_bots: true, include_groups: true, include_channels: false,
      exclude_muted: false, exclude_read: true, exclude_archived: false,
    };
    if (query._ === 'getChatsForChatFolderInviteLink') return { _: 'chats', chat_ids: [100, 101] };
    if (query._ === 'createChatFolderInviteLink') return { _: 'chatFolderInviteLink', invite_link: 'https://t.me/addlist/abc123', name: query.name, chat_ids: query.chat_ids };
    if (query._ === 'getChatFolderInviteLinks') return { _: 'chatFolderInviteLinks', invite_links: [{ _: 'chatFolderInviteLink', invite_link: 'https://t.me/addlist/abc123', name: 'Familia', chat_ids: [100] }] };
    if (query._ === 'checkChatFolderInviteLink') return { _: 'chatFolderInviteLinkInfo', added_chat_ids: [100], missing_chat_ids: [101] };
    if (query._ === 'sendMessage') return { _: 'message', id: 71, chat_id: '100' };
    if (query._ === 'editMessageMedia') return { _: 'message', id: 7, chat_id: '100' };
    if (query._ === 'sendMessageAlbum') return { _: 'messages', messages: (query.input_message_contents ?? []).map((_item: unknown, index: number) => ({ _: 'message', id: 71 + index, chat_id: '100' })) };
    return { _: 'ok' };
  });
  const uploads = new Map<string, WebUpload>([
    ['subida-foto', uploaded('subida-foto')],
    ['subida-foto2', uploaded('subida-foto2', { path: '/sessions/hash/uploads/foto2.jpg' })],
    ['subida-gif', uploaded('subida-gif', { mime: 'image/gif', kind: 'animation', path: '/sessions/hash/uploads/gif.gif' })],
    ['subida-doc', uploaded('subida-doc', { mime: 'application/pdf', kind: 'document', path: '/sessions/hash/uploads/doc.pdf', width: 0, height: 0 })],
    ['subida-nota', uploaded('subida-nota', { mime: 'video/mp4', kind: 'videoNote', path: '/sessions/hash/uploads/nota.mp4', width: 900, height: 900, duration: 145 })],
    ['subida-voz', uploaded('subida-voz', { mime: 'audio/mp4', kind: 'voiceNote', path: '/sessions/hash/uploads/voz.m4a', name: 'Nota de voz.m4a', size: 40_000, width: 0, height: 0, duration: 7, waveform: 'Hgs=' })],
  ]);
  const dropped: string[] = [];
  const store = {
    get: (token: string) => uploads.get(token),
    drop: vi.fn(async (token: string) => { if (uploads.delete(token)) dropped.push(token); }),
  } as unknown as WebUploadStore;
  // Dos orígenes ya anunciados por `updateSavedMessagesTopic`: uno con conversación de origen y otro propio.
  const topics: Record<string, any>[] = [
    topic(30, '900', { _: 'savedMessagesTopicTypeSavedFromChat', chat_id: '100' }, { id: 5, date: 1_700_000_900, content: { _: 'messageText', text: { text: 'Apunte guardado' } } }),
    topic(29, '800', { _: 'savedMessagesTopicTypeMyNotes' }, { id: 6, date: 1_700_000_800, content: { _: 'messagePhoto', caption: { text: { text: 'Con pie' } } } }),
  ];
  let ended = true;
  // Los filtros guardados viven en un archivo por sesión; el test simula el almacén sin tocar el disco.
  let saved: Record<string, any>[] = [];
  const filterStore = {
    list: async () => saved,
    replace: async (items: Record<string, any>[]) => { saved = items.map(item => ({ ...item })); },
  };
  const published: Record<string, any>[] = [];
  const context: WebOperationContext = {
    invoke, activeId: () => '100', selfId: () => '9',
    openChat: vi.fn(async () => undefined), closeChat: vi.fn(async () => undefined),
    refreshChat: vi.fn(async () => undefined), refreshHistory: vi.fn(async () => undefined),
    searchFilters: () => filterStore as unknown as WebSearchFilterStore,
    publishImages: items => { published.push(...items.filter(Boolean) as unknown as Record<string, any>[]); },
    chatFolders: () => [{ id: 3, title: 'Familia', shareable: true, hasLinks: true }],
    folderTags: () => true,
    chatOf: async (chatId: string) => (chatId === '100' ? { _: 'chat', id: '100', title: 'Ana', type: { _: 'chatTypePrivate', user_id: '9' } } : undefined),
    savedTopics: () => topics,
    savedTopicsEnded: () => ended,
    loadSavedTopics: vi.fn(async () => { topics.push(topic(21, '700', { _: 'savedMessagesTopicTypeAuthorHidden' })); }),
    uploads: () => store,
    // Los lotes inline viven en la sesión: el test los comparte para seguir el ciclo query → more → send.
    inlineBatches: new Map<string, any>(), inlineSelections: new Map<string, any>(),
    // Los anuncios del chat abierto y sus pasos de denuncia también viven en la sesión, no en el visitante.
    sponsoredAds: new Map<string, any>(), sponsoredReports: new Map<string, any>(), retrySponsored: vi.fn(),
    projectMessages: vi.fn(async (items: Record<string, any>[]) => items.map(item => ({ id: String(item.id), chatId: String(item.chat_id), text: item.content?.text?.text ?? '' }))),
    ...overrides,
  };
  // Cuando el test aporta su propio `invoke`, el espía que hay que mirar es ese, no el genérico del fixture.
  return { context, invoke: (overrides.invoke ?? invoke) as typeof invoke, uploads, dropped, topics, published, filterStore, endWith: (value: boolean) => { ended = value; } };
}

describe('integraciones web reales: chats y perfil', () => {
  it('silenciar conserva los ajustes no modificados de Telegram', async () => {
    const { context, invoke } = fixture();
    expect(await executeWebOperation(context, 'chat.mute', { id: '100', value: true, muteFor: 3600 })).toBe(true);
    expect(invoke).toHaveBeenLastCalledWith({
      _: 'setChatNotificationSettings', chat_id: '100',
      notification_settings: { mute_for: 3600, show_preview: false, use_default_mute_for: false },
    });
    expect(context.refreshChat).toHaveBeenCalledWith('100');
  });
  it.each([
    ['chat.pin', { id: '100', value: true }, { _: 'toggleChatIsPinned', chat_id: '100', chat_list: { _: 'chatListMain' }, is_pinned: true }],
    ['chat.archive', { id: '100', value: true }, { _: 'addChatToList', chat_id: '100', chat_list: { _: 'chatListArchive' } }],
    ['chat.unread', { id: '100', value: false }, { _: 'toggleChatIsMarkedAsUnread', chat_id: '100', is_marked_as_unread: false }],
    ['chat.defaultSilent', { id: '100', value: true }, { _: 'toggleChatDefaultDisableNotification', chat_id: '100', default_disable_notification: true }],
    ['chat.autoDelete.set', { id: '100', seconds: 86400 }, { _: 'setChatMessageAutoDeleteTime', chat_id: '100', message_auto_delete_time: 86400 }],
    ['account.name', { firstName: 'Ana', lastName: 'Pérez' }, { _: 'setName', first_name: 'Ana', last_name: 'Pérez' }],
    ['account.bio', { bio: '' }, { _: 'setBio', bio: '' }],
    ['account.username', { username: 'ana_nueva' }, { _: 'setUsername', username: 'ana_nueva' }],
  ])('%s invoca su función TDLib, no una respuesta simulada', async (method, params, expected) => {
    const { context, invoke } = fixture();
    expect(await executeWebOperation(context, method, params)).toBe(true);
    expect(invoke.mock.calls.some(([query]) => JSON.stringify(query) === JSON.stringify(expected))).toBe(true);
  });
  it('rechaza identificadores y booleanos mal formados antes de escribir', async () => {
    const { context, invoke } = fixture();
    await expect(executeWebOperation(context, 'chat.pin', { id: '../../base', value: true })).rejects.toThrow();
    await expect(executeWebOperation(context, 'chat.pin', { id: '100', value: 'false' })).rejects.toThrow();
    expect(invoke).not.toHaveBeenCalled();
  });
  it('traduce el perfil completo al contrato de la interfaz', async () => {
    const { context } = fixture();
    expect(await executeWebOperation(context, 'account.profile', {})).toMatchObject({
      id: '9', firstName: 'Ana', lastName: 'Pérez', username: 'ana', bio: 'Una bio', photoId: '0',
    });
  });
  it('abrir un contacto usa el chat devuelto por Telegram, no el id del usuario', async () => {
    const { context, invoke } = fixture();
    invoke.mockResolvedValueOnce({ _: 'chat', id: '200' });
    expect(await executeWebOperation(context, 'contacts.open', { id: '9' })).toBe('200');
    expect(invoke).toHaveBeenCalledWith({ _: 'createPrivateChat', user_id: '9', force: false });
    expect(context.openChat).toHaveBeenCalledWith('200');
  });
});

describe('integraciones web reales: mensajes', () => {
  it('las propiedades proceden de Telegram y no conceden borrar para todos', async () => {
    const { context } = fixture();
    expect(await executeWebOperation(context, 'message.properties', { id: '7' })).toMatchObject({
      edit: true, deleteSelf: true, deleteAll: false, forward: true,
    });
  });
  it('no borra para todos si Telegram solo permite borrar para sí', async () => {
    const { context, invoke } = fixture();
    await expect(executeWebOperation(context, 'message.delete', { id: '7', revoke: true })).rejects.toThrow();
    expect(invoke.mock.calls.some(([query]) => query._ === 'deleteMessages')).toBe(false);
  });
  it('borra para sí y solo refresca después de la confirmación', async () => {
    const { context, invoke } = fixture();
    expect(await executeWebOperation(context, 'message.delete', { id: '7', revoke: false })).toBe(true);
    expect(invoke).toHaveBeenCalledWith({ _: 'deleteMessages', chat_id: '100', message_ids: [7], revoke: false });
    expect(context.refreshHistory).toHaveBeenCalled();
  });
  it('no consume una respuesta fallida ni actualiza el estado como si hubiese escrito', async () => {
    const { context, invoke } = fixture();
    invoke.mockImplementation(async query => {
      if (query._ === 'deleteMessages') throw new Error('fallo de transporte');
      return { can_be_deleted_only_for_self: true };
    });
    await expect(executeWebOperation(context, 'message.delete', { id: '7', revoke: false })).rejects.toThrow();
    expect(context.refreshHistory).not.toHaveBeenCalled();
  });
  it('editar mantiene el texto y las entidades UTF-16', async () => {
    const { context, invoke } = fixture();
    expect(await executeWebOperation(context, 'message.edit', { id: '7', text: 'Hola 😀', entities: [{ type: 'bold', offset: 0, length: 4 }] })).toBe(true);
    expect(invoke).toHaveBeenCalledWith({
      _: 'editMessageText', chat_id: '100', message_id: 7,
      input_message_content: { _: 'inputMessageText', text: { _: 'formattedText', text: 'Hola 😀', entities: [{ _: 'textEntity', offset: 0, length: 4, type: { _: 'textEntityTypeBold' } }] }, clear_draft: false },
    });
  });
  it('no acepta entidades fuera del texto', async () => {
    const { context, invoke } = fixture();
    await expect(executeWebOperation(context, 'message.edit', { id: '7', text: 'a', entities: [{ type: 'bold', offset: 0, length: 20 }] })).rejects.toThrow();
    expect(invoke.mock.calls.some(([query]) => query._ === 'editMessageText')).toBe(false);
  });
  it('los borradores vacíos borran el borrador remoto y conservan el alcance', async () => {
    const { context, invoke } = fixture();
    expect(await executeWebOperation(context, 'draft.set', { chatId: '100', text: '', entities: [], reply: '0' })).toEqual({ chatId: '100', topicId: 0 });
    expect(invoke).toHaveBeenCalledWith({ _: 'setChatDraftMessage', chat_id: '100', topic_id: null, draft_message: null });
  });
  it('no consulta TDLib con un nombre arbitrario ni pierde precisión en los ids', async () => {
    const { context, invoke } = fixture();
    await expect(executeWebOperation(context, 'invoke', { _: 'destroy' })).rejects.toThrow();
    await expect(executeWebOperation(context, 'message.delete', { id: '9007199254740993', revoke: false })).rejects.toThrow();
    expect(invoke).not.toHaveBeenCalled();
  });
});

describe('contratos de funciones TDLib y confirmaciones', () => {
  it('la traducción automática utiliza el supergrupo del canal, no una función inventada', async () => {
    const { context, invoke } = fixture();
    invoke.mockResolvedValueOnce({ _: 'chat', id: '-1001', type: { _: 'chatTypeSupergroup', supergroup_id: '55', is_channel: true } });
    await executeWebOperation(context, 'chat.autotranslate', { id: '-1001', value: true });
    expect(invoke).toHaveBeenCalledWith({ _: 'toggleSupergroupHasAutomaticTranslation', supergroup_id: '55', has_automatic_translation: true });
  });
  it('la autodestrucción predeterminada usa el objeto y la función de la versión instalada', async () => {
    const { context, invoke } = fixture();
    await executeWebOperation(context, 'privacy.autoDelete.set', { seconds: 86400 });
    expect(invoke).toHaveBeenCalledWith({ _: 'setDefaultMessageAutoDeleteTime', message_auto_delete_time: { _: 'messageAutoDeleteTime', time: 86400 } });
    await expect(executeWebOperation(context, 'privacy.autoDelete.set', { seconds: 10 })).rejects.toThrow();
  });
  it('las reacciones del menú proceden de las disponibles para ese mensaje', async () => {
    const { context, invoke } = fixture();
    const original = invoke.getMockImplementation()!;
    invoke.mockImplementation(async query => query._ === 'getMessageAvailableReactions'
      ? { top_reactions: [{ type: { _: 'reactionTypeEmoji', emoji: '👍' } }], allow_custom_emoji: true }
      : original(query));
    expect(await executeWebOperation(context, 'message.properties', { id: '7' })).toMatchObject({ reactions: [{ kind: 'emoji', emoji: '👍' }], allowCustom: true });
  });
  it('el permiso de copiar no se confunde con el de reenviar', async () => {
    const { context, invoke } = fixture();
    invoke.mockImplementation(async query => query._ === 'getMessageProperties' ? { can_be_forwarded: false, can_be_copied: true } : { messages: [{ id: 7 }] });
    expect(await executeWebOperation(context, 'message.forward', { id: '7', to: '200', sendCopy: true })).toBe(true);
    expect(invoke).toHaveBeenCalledWith(expect.objectContaining({ _: 'forwardMessages', send_copy: true, from_chat_id: '100', chat_id: '200' }));
  });
  it('no reenvía todo el lote si uno de sus mensajes está protegido', async () => {
    const { context, invoke } = fixture();
    invoke.mockImplementation(async query => ({ can_be_forwarded: query.message_id !== 8 }));
    await expect(executeWebOperation(context, 'messages.forward', { ids: ['7', '8'], to: '200' })).rejects.toThrow();
    expect(invoke.mock.calls.some(([query]) => query._ === 'forwardMessages')).toBe(false);
  });
  it('las búsquedas paginan sin mezclar consultas o conversaciones', async () => {
    const { context, invoke } = fixture({ searches: new Map() });
    const original = invoke.getMockImplementation()!;
    invoke.mockImplementation(async query => query._ === 'searchChatMessages'
      ? { messages: query.from_message_id ? [] : [{ id: 7, chat_id: '100', date: 1700000000, content: { text: { text: 'hola' } } }] }
      : original(query));
    expect(await executeWebOperation(context, 'messages.search', { query: 'hola', page: true })).toMatchObject({ next: true, messages: [{ id: '7' }] });
    await expect(executeWebOperation(context, 'messages.search.more', { query: 'otra' })).rejects.toThrow('La búsqueda cambió');
    expect(await executeWebOperation(context, 'messages.search.more', { query: 'hola' })).toEqual({ messages: [], next: false });
    expect(invoke).toHaveBeenCalledWith(expect.objectContaining({ _: 'searchChatMessages', from_message_id: 7, chat_id: '100', query: 'hola' }));
  });
  it('no revoca la sesión actual al manipular un identificador de dispositivo', async () => {
    const { context, invoke } = fixture();
    invoke.mockResolvedValue({ sessions: [{ id: '1', is_current: true }] });
    await expect(executeWebOperation(context, 'account.session.revoke', { id: '1' })).rejects.toThrow();
    expect(invoke.mock.calls.some(([query]) => query._ === 'terminateSession')).toBe(false);
  });
  it('message.link abre el enlace de la vista previa, no inventa un permalink de mensaje', async () => {
    const { context, invoke } = fixture();
    invoke.mockResolvedValue({ content: { _: 'messageText', link_preview: { url: 'https://example.com/foto' } } });
    expect(await executeWebOperation(context, 'message.link', { id: '7' })).toEqual({ action: 'link', url: 'https://example.com/foto' });
    expect(invoke).toHaveBeenCalledWith({ _: 'getMessage', chat_id: '100', message_id: 7 });
  });
  /** La base de `NativeBridge.java:425`, escrita aquí en vez de importada: si el puente cambia de buscador, se ve. */
  const MAPS_URL = 'https://www.google.com/maps/search/?api=1&query=';
  /** El puente simulado de los dos brazos de ubicación: la fila, su chat y la propiedad que manda sobre `can_be_saved`. */
  const locus = (message: Record<string, any>, over: { chat?: Record<string, any>; properties?: Record<string, any> } = {}) => vi.fn(async (query: Record<string, any>) => {
    if (query._ === 'getMessage') return { _: 'message', id: 7, chat_id: '100', is_outgoing: true, can_be_saved: true, ...message };
    if (query._ === 'getChat') return { _: 'chat', id: '100', type: { _: 'chatTypePrivate', user_id: '9' }, ...over.chat };
    if (query._ === 'getMessageProperties') return { can_be_saved: true, ...over.properties };
    return { _: 'ok' };
  });
  it.each([
    ['una ubicación', { content: { _: 'messageLocation', location: { latitude: 40.4168, longitude: -3.7038 } } }, '40.4168,-3.7038'],
    ['un lugar', { content: { _: 'messageVenue', venue: { title: 'El taller', location: { latitude: 40.42, longitude: -3.7 } } } }, '40.42,-3.7'],
    ['una ubicación en vivo', { content: { _: 'messageLiveLocation', location: { location: { latitude: 1, longitude: 2 } } } }, '1,2'],
  ])('message.location.open entrega la dirección de %s en vez de fingir que abrió el mapa', async (_, mensaje, punto) => {
    const invoke = locus(mensaje);
    const { context } = fixture({ invoke });
    expect(await executeWebOperation(context, 'message.location.open', { id: '7' })).toEqual({ action: 'link', url: `${MAPS_URL}${punto}` });
    expect(invoke).toHaveBeenCalledWith({ _: 'getMessage', chat_id: '100', message_id: 7 });
    expect(invoke).toHaveBeenCalledWith({ _: 'getChat', chat_id: '100' });
    expect(invoke).toHaveBeenCalledWith({ _: 'getMessageProperties', chat_id: '100', message_id: 7 });
  });
  it.each([
    ['el chat protege su contenido', { chat: { has_protected_content: true } }, {}],
    ['el chat es secreto', { chat: { type: { _: 'chatTypeSecret' } } }, {}],
    ['el mensaje se autodestruye', {}, { self_destruct_type: {} }],
    ['el contenido es efímero', {}, { ephemeral_content: {} }],
    ['Telegram niega guardarlo', { properties: { can_be_saved: false } }, {}],
  ])('message.location.open cierra la salida cuando %s', async (_, puente, mensaje) => {
    const { context } = fixture({ invoke: locus({ content: { _: 'messageLocation', location: { latitude: 1, longitude: 1 } }, ...mensaje }, puente) });
    await expect(executeWebOperation(context, 'message.location.open', { id: '7' })).rejects.toMatchObject({
      statusCode: 403, message: 'Esta ubicación solo se puede ver dentro de este chat.',
    });
  });
  it('message.location.open niega aparte la coordenada que ya no está', async () => {
    const { context } = fixture({ invoke: locus({ content: { _: 'messageLocation', location: { latitude: 200, longitude: 0 } } }) });
    await expect(executeWebOperation(context, 'message.location.open', { id: '7' })).rejects.toMatchObject({
      statusCode: 400, message: 'La ubicación ya no está disponible.',
    });
  });
  it('location.live.stop escribe el apagado real en Telegram', async () => {
    const { context, invoke } = fixture({ invoke: locus({ content: { _: 'messageLiveLocation', expires_in: 120, location: { location: { latitude: 1, longitude: 1 } } } }) });
    expect(await executeWebOperation(context, 'location.live.stop', { id: '7' })).toBe(true);
    expect(invoke).toHaveBeenCalledWith({ _: 'editMessageLiveLocation', chat_id: '100', message_id: 7, location: null, reply_markup: null });
    expect(context.refreshHistory).toHaveBeenCalled();
  });
  it.each([
    ['el mensaje es recibido', { is_outgoing: false }, '100'],
    ['el contenido ya no es una ubicación', { content: { _: 'messageText' } }, '100'],
    ['la fila es de otra conversación', {}, '200'],
  ])('location.live.stop avisa de que no se comparte nada cuando %s', async (_, mensaje, chatId) => {
    const { context, invoke } = fixture({ invoke: locus({ content: { _: 'messageLiveLocation', expires_in: 120 }, ...mensaje }) });
    await expect(executeWebOperation(context, 'location.live.stop', { id: '7', chatId })).rejects.toMatchObject({
      statusCode: 400, message: 'No estás compartiendo ninguna ubicación en directo en este chat.',
    });
    expect(invoke.mock.calls.some(([query]) => query._ === 'editMessageLiveLocation')).toBe(false);
  });
  it('location.live.stop distingue el tiempo agotado de no estar compartiendo', async () => {
    const { context, invoke } = fixture({ invoke: locus({ content: { _: 'messageLiveLocation', expires_in: 0 } }) });
    await expect(executeWebOperation(context, 'location.live.stop', { id: '7' })).rejects.toMatchObject({
      statusCode: 400, message: 'La ubicación ya no está disponible.',
    });
    expect(invoke.mock.calls.some(([query]) => query._ === 'editMessageLiveLocation')).toBe(false);
  });
  it('el texto programado conserva la fecha y no se envía como inmediato', async () => {
    const { context, invoke } = fixture();
    invoke.mockResolvedValue({ _: 'message', id: 7 });
    await executeWebOperation(context, 'send.text', { text: 'Programado', schedule: 1900000000, reply: '5', silent: true });
    expect(invoke).toHaveBeenCalledWith(expect.objectContaining({
      _: 'sendMessage', options: { _: 'messageSendOptions', disable_notification: true, scheduling_state: { _: 'messageSchedulingStateSendAtDate', send_date: 1900000000 } },
      reply_to: { _: 'inputMessageReplyToMessage', message_id: 5 },
    }));
  });
  it('solo devuelve texto copiable después de comprobar la protección del mensaje', async () => {
    const { context, invoke } = fixture();
    expect(await executeWebOperation(context, 'message.copy', { id: '7' })).toEqual({ copyText: 'hola' });
    invoke.mockResolvedValue({ can_be_saved: false });
    await expect(executeWebOperation(context, 'message.copy', { id: '7' })).rejects.toMatchObject({ statusCode: 403 });
  });
});

describe('carpetas de chats', () => {
  it('lista las carpetas que la sesión anunció, sin inventar nombres', async () => {
    const { context, invoke } = fixture();
    expect(await executeWebOperation(context, 'folders.list', {})).toEqual([{ id: 3, title: 'Familia', shareable: true, hasLinks: true }]);
    expect(invoke).not.toHaveBeenCalled();
  });
  it('pasa la ficha de TDLib al formulario de la interfaz', async () => {
    const { context } = fixture();
    expect(await executeWebOperation(context, 'folders.get', { id: 3 })).toMatchObject({
      id: 3, title: 'Familia', shareable: true, colorId: 2,
      includeContacts: true, includeNonContacts: false, includeBots: true, includeGroups: true, includeChannels: false,
      excludeMuted: false, excludeRead: true, excludeArchived: false,
      pinned: ['100'], included: ['101'], excluded: ['102'],
    });
  });
  it('crea con createChatFolder y edita con editChatFolder según el id del borrador', async () => {
    const { context, invoke } = fixture();
    const draft = { id: 0, title: 'Trabajo', included: ['100'], includeChannels: true, excludeArchived: true };
    expect(await executeWebOperation(context, 'folders.save', draft)).toBe(true);
    expect(invoke.mock.calls[0][0]).toMatchObject({
      _: 'createChatFolder',
      folder: {
        _: 'chatFolder', name: { _: 'chatFolderName', text: { _: 'formattedText', text: 'Trabajo', entities: [] } },
        included_chat_ids: [100], include_channels: true, exclude_archived: true, is_shareable: false, color_id: -1,
      },
    });
    await executeWebOperation(context, 'folders.save', { ...draft, id: 3 });
    expect(invoke.mock.calls[1][0]).toMatchObject({ _: 'editChatFolder', chat_folder_id: 3 });
  });
  it('rechaza un título vacío antes de escribir en Telegram', async () => {
    const { context, invoke } = fixture();
    await expect(executeWebOperation(context, 'folders.save', { id: 0, title: '  ' })).rejects.toThrow();
    expect(invoke).not.toHaveBeenCalled();
  });
  it('dejar una carpeta sólo puede usarse con el enlace que devolvió Telegram', async () => {
    const { context, invoke } = fixture();
    await expect(executeWebOperation(context, 'folders.join', { link: 'https://evil.example/addlist/abc' })).rejects.toThrow();
    await executeWebOperation(context, 'folders.join', { link: 't.me/addlist/abc123' });
    expect(invoke).toHaveBeenLastCalledWith({ _: 'addChatFolderByInviteLink', invite_link: 'https://t.me/addlist/abc123', chat_ids: [100, 101] });
  });
  it('crear el enlace pide primero los chats que Telegram permite publicar', async () => {
    const { context, invoke } = fixture();
    expect(await executeWebOperation(context, 'folders.link', { id: 3, name: 'Familia' })).toEqual({ link: 'https://t.me/addlist/abc123', name: 'Familia' });
    const [query] = invoke.mock.calls.find(([q]) => q._ === 'createChatFolderInviteLink') ?? [];
    expect(query).toMatchObject({ chat_folder_id: 3, chat_ids: [100, 101] });
  });
  it('edita el nombre conservando los chats del enlace y niega el selector de chats', async () => {
    const { context, invoke } = fixture();
    expect(await executeWebOperation(context, 'folders.links.edit', { id: 3, link: 'https://t.me/addlist/abc123', name: 'Casa' })).toBe(true);
    expect(invoke).toHaveBeenLastCalledWith({ _: 'editChatFolderInviteLink', chat_folder_id: 3, invite_link: 'https://t.me/addlist/abc123', name: 'Casa', chat_ids: [100] });
    await expect(executeWebOperation(context, 'folders.links.edit', { id: 3, link: 'https://t.me/addlist/abc123', name: 'Casa', chooseChats: true })).rejects.toThrow(/web/);
  });
  it('lee y conmuta las etiquetas sin tocar un chat', async () => {
    const { context, invoke } = fixture();
    expect(await executeWebOperation(context, 'chat.folderTags', {})).toEqual({ enabled: true });
    expect(invoke).not.toHaveBeenCalled();
    expect(await executeWebOperation(context, 'chat.folderTags', { enabled: false })).toEqual({ enabled: false });
    expect(invoke).toHaveBeenLastCalledWith({ _: 'toggleChatFolderTags', are_tags_enabled: false });
  });
});
/** Última consulta TDLib de ese tipo: si no salió ninguna, el test falla con el nombre del_missing. */
function sent(invoke: { mock: { calls: [Record<string, any>][] } }, type: string): Record<string, any> {
  const found = invoke.mock.calls.filter(([query]) => query?._ === type).pop();
  if (!found) throw new Error(`TDLib no recibió ningún ${type}.`);
  return found[0];
}

describe('adjuntos salientes: el vale decide la ruta', () => {
  it('envía la foto subida al servidor y retira el vale al confirmar Telegram', async () => {
    const { context, invoke, dropped } = fixture();
    expect(await executeWebOperation(context, 'send.attachment', { token: 'subida-foto', reply: '5', silent: true })).toBe(true);
    expect(invoke).toHaveBeenCalledWith(expect.objectContaining({
      _: 'sendMessage', chat_id: '100',
      reply_to: { _: 'inputMessageReplyToMessage', message_id: 5 },
      options: { _: 'messageSendOptions', disable_notification: true, scheduling_state: null },
      input_message_content: expect.objectContaining({
        _: 'inputMessagePhoto',
        photo: expect.objectContaining({ photo: { _: 'inputFileLocal', path: '/sessions/hash/uploads/subida-foto.jpg' }, width: 1600, height: 900 }),
      }),
    }));
    expect(dropped).toEqual(['subida-foto']);
    expect(context.refreshChat).toHaveBeenCalledWith('100');
  });
  it('una ruta o un contenido del visitante no llegan a TDLib', async () => {
    const { context, invoke } = fixture();
    await executeWebOperation(context, 'send.attachment', {
      token: 'subida-foto', path: 'C:/Windows/win.ini',
      content: { _: 'inputMessageText', text: { text: 'colado', entities: [] } },
      input_message_content: { _: 'inputMessageText', text: { text: 'colado', entities: [] } },
    });
    const query = sent(invoke, 'sendMessage');
    expect(JSON.stringify(query)).toContain('/sessions/hash/uploads/subida-foto.jpg');
    expect(JSON.stringify(query)).not.toContain('win.ini');
    expect(JSON.stringify(query)).not.toContain('colado');
  });
  it('un vale caducado se rebate antes de escribir en Telegram', async () => {
    const { context, invoke } = fixture();
    await expect(executeWebOperation(context, 'send.attachment', { token: 'noexiste' })).rejects.toThrow(/Vuelve a elegirlo/);
    await expect(executeWebOperation(context, 'send.attachment', { token: '../../etc/passwd' })).rejects.toThrow(/Vuelve a elegirlo/);
    expect(invoke).not.toHaveBeenCalled();
  });
  it.each([
    ['subida-gif', 'inputMessageAnimation'],
    ['subida-doc', 'inputMessageDocument'],
  ])('%s se envía como la clase que decidió el servidor', async (token, expected) => {
    const { context, invoke } = fixture();
    await executeWebOperation(context, 'send.attachment', { token });
    const query = sent(invoke, 'sendMessage');
    expect(query.input_message_content._).toBe(expected);
  });
  it('el videomensaje entra en los márgenes que exige TDLib: 60 s y 640 px', async () => {
    const { context, invoke } = fixture();
    await executeWebOperation(context, 'send.attachment', { token: 'subida-nota' });
    const query = sent(invoke, 'sendMessage');
    expect(query.input_message_content).toEqual({
      _: 'inputMessageVideoNote',
      video_note: { _: 'inputVideoNote', video_note: { _: 'inputFileLocal', path: '/sessions/hash/uploads/nota.mp4' }, thumbnail: null, duration: 60, length: 640 },
      self_destruct_type: null,
    });
  });
  it('la nota de voz sale con la duración y la forma de cinco bits que midió el navegador', async () => {
    const { context, invoke, dropped } = fixture();
    expect(await executeWebOperation(context, 'send.attachment', { token: 'subida-voz' })).toBe(true);
    expect(sent(invoke, 'sendMessage').input_message_content).toEqual({
      _: 'inputMessageVoiceNote',
      voice_note: { _: 'inputVoiceNote', voice_note: { _: 'inputFileLocal', path: '/sessions/hash/uploads/voz.m4a' }, duration: 7, waveform: 'Hgs=' },
      caption: { _: 'formattedText', text: '', entities: [] }, self_destruct_type: null,
    });
    expect(dropped).toEqual(['subida-voz']);
  });
  it('sin forma medida la nota lleva la barra en cero de Android y nunca una duración de cero segundos', async () => {
    const { context, invoke, uploads } = fixture();
    uploads.set('subida-muda', uploaded('subida-muda', { mime: 'audio/mp4', kind: 'voiceNote', path: '/sessions/hash/uploads/muda.m4a', duration: 0, waveform: '' }));
    await executeWebOperation(context, 'send.attachment', { token: 'subida-muda' });
    const note = sent(invoke, 'sendMessage').input_message_content.voice_note;
    // `voiceLevels` vacío se sustituye por `new byte[]{0}` (`:4949`) y un segundo redondeado hacia arriba.
    expect(note).toMatchObject({ duration: 1, waveform: 'AA==' });
  });
  it('el chat que no permite voz, videomensajes o GIF se rebate con la frase de Android y sin escribir', async () => {
    const chatOf = async () => ({
      _: 'chat', id: '100', type: { _: 'chatTypeSupergroup', supergroup_id: '3', is_channel: false },
      permissions: { _: 'chatPermissions', can_send_voice_notes: false, can_send_video_notes: false, can_send_other_messages: false },
    });
    const cases = [
      ['subida-voz', 'Este chat no permite notas de voz.'],
      ['subida-nota', 'Este chat no permite videomensajes.'],
      ['subida-gif', 'Este chat no permite enviar GIF o stickers.'],
    ] as const;
    for (const [token, phrase] of cases) {
      const { context, invoke } = fixture({ chatOf });
      await expect(executeWebOperation(context, 'send.attachment', { token })).rejects.toThrow(phrase);
      expect(invoke).not.toHaveBeenCalled();
    }
  });
  it('un GIF sigue su camino cuando el chat sí deja mandar otros mensajes', async () => {
    const chatOf = async () => ({ _: 'chat', id: '100', permissions: { _: 'chatPermissions', can_send_other_messages: true } });
    const { context, invoke } = fixture({ chatOf });
    expect(await executeWebOperation(context, 'send.attachment', { token: 'subida-gif' })).toBe(true);
    expect(sent(invoke, 'sendMessage').input_message_content._).toBe('inputMessageAnimation');
  });
  it('el álbum manda el lote junto y deja el pie solo en el primero', async () => {
    const { context, invoke, dropped } = fixture();
    expect(await executeWebOperation(context, 'send.album', { tokens: ['subida-foto', 'subida-foto2'], text: 'verano' })).toBe(true);
    const query = sent(invoke, 'sendMessageAlbum');
    expect(query.input_message_contents).toHaveLength(2);
    expect(query.input_message_contents[0].caption.text).toBe('verano');
    expect(query.input_message_contents[1].caption.text).toBe('');
    expect(dropped).toEqual(['subida-foto', 'subida-foto2']);
  });
  it('el álbum no mezcla tipos ni acepta un lote de uno', async () => {
    const { context, invoke } = fixture();
    await expect(executeWebOperation(context, 'send.album', { tokens: ['subida-foto', 'subida-doc'] })).rejects.toThrow(/tipos distintos/);
    await expect(executeWebOperation(context, 'send.album', { tokens: ['subida-foto'] })).rejects.toThrow(/entre 2 y 10/);
    await expect(executeWebOperation(context, 'send.album', { tokens: 'subida-foto' })).rejects.toThrow(/entre 2 y 10/);
    expect(invoke).not.toHaveBeenCalled();
  });
  it('descartar es idempotente: Android responde true aunque el archivo ya se hubiera enviado', async () => {
    const { context, invoke, dropped } = fixture();
    expect(await executeWebOperation(context, 'attachment.discard', { token: 'subida-foto' })).toBe(true);
    expect(await executeWebOperation(context, 'attachment.discard', { token: 'subida-foto' })).toBe(true);
    expect(await executeWebOperation(context, 'attachment.discard', { token: '../invento' })).toBe(true);
    expect(dropped).toEqual(['subida-foto']);
    expect(invoke).not.toHaveBeenCalled();
  });
  it('sustituir el archivo conserva el pie y las entidades del mensaje', async () => {
    const invoke = vi.fn(async (query: Record<string, any>) => {
      if (query._ === 'getMessage') return {
        _: 'message', id: 7, chat_id: '100',
        content: { _: 'messagePhoto', caption: { text: 'fuerte y claro', entities: [{ offset: 0, length: 6, type: 'bold' }] }, has_spoiler: true },
      };
      if (query._ === 'getMessageProperties') return { _: 'messageProperties', can_edit_media: true };
      if (query._ === 'editMessageMedia') return { _: 'message', id: 7, chat_id: '100' };
      return { _: 'ok' };
    });
    const { context, dropped } = fixture({ invoke });
    expect(await executeWebOperation(context, 'message.edit.media', { id: '7', token: 'subida-foto', content: { _: 'inputMessageText', text: { text: 'colado', entities: [] } } })).toBe(true);
    const query = sent(invoke, 'editMessageMedia');
    expect(query.chat_id).toBe('100');
    expect(query.message_id).toBe(7);
    expect(query.input_message_content._).toBe('inputMessagePhoto');
    expect(query.input_message_content.has_spoiler).toBe(true);
    expect(query.input_message_content.caption).toEqual({ _: 'formattedText', text: 'fuerte y claro', entities: [{ _: 'textEntity', offset: 0, length: 6, type: { _: 'textEntityTypeBold' } }] });
    expect(JSON.stringify(query)).not.toContain('colado');
    expect(dropped).toEqual(['subida-foto']);
  });
});

describe('compartir y votar: encuestas, contactos, ubicación y pago', () => {
  it('la encuesta normal manda opciones, anonimato y cierre a TDLib', async () => {
    const { context, invoke } = fixture();
    expect(await executeWebOperation(context, 'poll.send', {
      question: '¿Comida?', options: ['Pizza', 'Sushi'], description: 'Elige uno',
      quiz: false, multiple: true, anonymous: false, revoting: true, hide: false, duration: 3600, reply: '0',
    })).toBe(true);
    const query = sent(invoke, 'sendMessage');
    expect(query.input_message_content).toMatchObject({
      _: 'inputMessagePoll',
      question: { _: 'formattedText', text: '¿Comida?', entities: [] },
      options: [
        { _: 'inputPollOption', text: { _: 'formattedText', text: 'Pizza', entities: [] }, media: null },
        { _: 'inputPollOption', text: { _: 'formattedText', text: 'Sushi', entities: [] }, media: null },
      ],
      is_anonymous: false, allows_multiple_answers: true, allows_revoting: true,
      type: { _: 'inputPollTypeRegular', allow_adding_options: false },
      open_period: 3600,
    });
    expect(query.input_message_content.description).toEqual({ _: 'formattedText', text: 'Elige uno', entities: [] });
  });

  it('el test deja una sola respuesta correcta y su explicación', async () => {
    const { context, invoke } = fixture();
    expect(await executeWebOperation(context, 'poll.send', {
      question: '¿Capital de Italia?', options: ['Roma', 'Milán'], quiz: true, correct: 0,
      explanation: 'Roma es la capital.', multiple: true, duration: 0,
    })).toBe(true);
    const poll = sent(invoke, 'sendMessage').input_message_content;
    expect(poll.allows_multiple_answers).toBe(false);
    expect(poll.type).toMatchObject({ _: 'inputPollTypeQuiz', correct_option_ids: [0] });
    expect(poll.type.explanation.text).toBe('Roma es la capital.');
    await expect(executeWebOperation(context, 'poll.send', { question: '¿Y?', options: ['A', 'B'], quiz: true, correct: 2 })).rejects.toThrow(/respuesta correcta/);
    await expect(executeWebOperation(context, 'poll.send', { question: '¿Y?', options: ['A', 'B'], quiz: true })).rejects.toThrow(/respuesta correcta/);
  });

  it('las imágenes de las opciones salen del cache del servidor y se retiran al enviar', async () => {
    const { context, invoke, dropped } = fixture();
    expect(await executeWebOperation(context, 'poll.send', {
      question: '¿Cuál?', options: ['Uno', 'Dos'], media: ['subida-foto', 'subida-foto2'],
    })).toBe(true);
    const poll = sent(invoke, 'sendMessage').input_message_content;
    expect(poll.options[0].media).toEqual({
      _: 'inputPollMediaPhoto',
      photo: {
        _: 'inputPhoto', photo: { _: 'inputFileLocal', path: '/sessions/hash/uploads/subida-foto.jpg' },
        thumbnail: null, video: null, added_sticker_file_ids: [], width: 1600, height: 900,
      },
    });
    expect(poll.options[1].media.photo.photo.path).toContain('foto2.jpg');
    expect(dropped).toEqual(['subida-foto', 'subida-foto2']);
  });

  it('la encuesta se niega antes de escribir: opciones, imágenes y cierre', async () => {
    const { context } = fixture();
    await expect(executeWebOperation(context, 'poll.send', { question: '¿Y?', options: ['A', 'a'] })).rejects.toThrow(/repetirse/);
    await expect(executeWebOperation(context, 'poll.send', { question: '¿Y?', options: ['A'] })).rejects.toThrow(/entre 2 y 12/);
    await expect(executeWebOperation(context, 'poll.send', { question: '¿Y?', options: ['A', 'B'], media: ['subida-foto'] })).rejects.toThrow(/cada opción/);
    await expect(executeWebOperation(context, 'poll.send', { question: '¿Y?', options: ['A', 'B'], media: ['subida-gif', 'subida-foto'] })).rejects.toThrow(/JPG, PNG o WebP/);
    await expect(executeWebOperation(context, 'poll.send', { question: '¿Y?', options: ['A', 'B'], duration: 2 })).rejects.toThrow(/5 segundos/);
    const sinPermisoInvoke = vi.fn(async (query: Record<string, any>) => (query._ === 'getChat'
      ? { _: 'chat', id: '100', type: { _: 'chatTypePrivate', user_id: '9' }, permissions: { _: 'chatPermissions', can_send_polls: false } }
      : { _: 'ok' }));
    const { context: sinPermiso } = fixture({ invoke: sinPermisoInvoke });
    await expect(executeWebOperation(sinPermiso, 'poll.send', { question: '¿Y?', options: ['A', 'B'] })).rejects.toThrow(/no permite encuestas/);
    expect(sinPermisoInvoke.mock.calls.some(([query]) => query._ === 'sendMessage')).toBe(false);
  });

  it('un chat privado que no es bot ni Guardados no admite encuesta', async () => {
    const invoke = vi.fn(async (query: Record<string, any>) => {
      if (query._ === 'getChat') return { _: 'chat', id: '100', type: { _: 'chatTypePrivate', user_id: '55' } };
      if (query._ === 'getUser') return { _: 'user', id: '55', first_name: 'Pedro', type: { _: 'userTypeRegular' } };
      return { _: 'ok' };
    });
    const { context } = fixture({ invoke });
    await expect(executeWebOperation(context, 'poll.send', { question: '¿Y?', options: ['A', 'B'] })).rejects.toThrow(/bots o a Mensajes guardados/);
    expect(invoke.mock.calls.some(([query]) => query._ === 'sendMessage')).toBe(false);
  });

  it('compartir un contacto usa el número que Telegram ya expone', async () => {
    const invoke = vi.fn(async (query: Record<string, any>) => {
      if (query._ === 'getChat') return { _: 'chat', id: '100', type: { _: 'chatTypePrivate', user_id: '9' }, permissions: { _: 'chatPermissions', can_send_other_messages: true } };
      if (query._ === 'getUser') return { _: 'user', id: '9', first_name: 'Ana', last_name: '', phone_number: ' +34600111222 ', type: { _: 'userTypeRegular' } };
      if (query._ === 'sendMessage') return { _: 'message', id: 71, chat_id: '100' };
      return { _: 'ok' };
    });
    const { context } = fixture({ invoke });
    expect(await executeWebOperation(context, 'share.contact', { id: '9', reply: '0', silent: true })).toBe(true);
    const query = sent(invoke, 'sendMessage');
    expect(query.input_message_content).toEqual({
      _: 'inputMessageContact',
      contact: { _: 'contact', phone_number: '+34600111222', first_name: 'Ana', last_name: '', vcard: '', user_id: 9 },
    });
    expect(query.options.disable_notification).toBe(true);
  });

  it('no comparte un contacto cuyo número Telegram no muestra', async () => {
    const { context, invoke } = fixture();
    await expect(executeWebOperation(context, 'share.contact', { id: '9' })).rejects.toThrow(/número de teléfono/);
    expect(invoke.mock.calls.some(([query]) => query._ === 'sendMessage')).toBe(false);
  });

  it('la ubicación viaja con las coordenadas que leyó el navegador', async () => {
    const invoke = vi.fn(async (query: Record<string, any>) => (query._ === 'getChat'
      ? { _: 'chat', id: '100', type: { _: 'chatTypeSupergroup', supergroup_id: '3', is_channel: false }, permissions: { _: 'chatPermissions', can_send_other_messages: true } }
      : query._ === 'sendMessage' ? { _: 'message', id: 71, chat_id: '100' } : { _: 'ok' }));
    const { context } = fixture({ invoke });
    expect(await executeWebOperation(context, 'share.location', { latitude: 40.4167754, longitude: -3.7037902, accuracy: 1840.6, silent: false })).toBe(true);
    expect(sent(invoke, 'sendMessage').input_message_content).toEqual({
      _: 'inputMessageLocation',
      location: { _: 'location', latitude: 40.416775, longitude: -3.70379, horizontal_accuracy: 500 },
    });
    expect(await executeWebOperation(context, 'share.location', { latitude: 0, longitude: 0 })).toBe(true);
    expect(sent(invoke, 'sendMessage').input_message_content.location.horizontal_accuracy).toBe(0);
  });

  it('no se envía una ubicación inventada ni fuera de rango', async () => {
    const { context, invoke } = fixture();
    await expect(executeWebOperation(context, 'share.location', { latitude: 91, longitude: 0 })).rejects.toThrow(/ubicación/);
    await expect(executeWebOperation(context, 'share.location', { latitude: 'no', longitude: 0 })).rejects.toThrow(/ubicación/);
    expect(invoke.mock.calls.some(([query]) => query._ === 'sendMessage')).toBe(false);
  });

  it('la multimedia de pago pide el canal, el permiso de Telegram y el tope de Stars', async () => {
    const invoke = vi.fn(async (query: Record<string, any>) => {
      if (query._ === 'getChat') return { _: 'chat', id: '100', type: { _: 'chatTypeSupergroup', supergroup_id: '3', is_channel: true } };
      if (query._ === 'getSupergroupFullInfo') return { _: 'supergroupFullInfo', has_paid_media_allowed: true };
      if (query._ === 'getOption') return { _: 'optionValueInteger', value: '5000' };
      if (query._ === 'sendMessage') return { _: 'message', id: 71, chat_id: '100' };
      return { _: 'ok' };
    });
    const { context, dropped } = fixture({ invoke });
    expect(await executeWebOperation(context, 'send.paidMedia', { tokens: ['subida-foto'], starCount: 25, text: 'Solo para suscriptores' })).toBe(true);
    const query = sent(invoke, 'sendMessage');
    expect(query.input_message_content).toMatchObject({
      _: 'inputMessagePaidMedia', star_count: 25, payload: '',
      paid_media: [{ _: 'inputPaidMedia', type: { _: 'inputPaidMediaTypePhoto', video: null }, media: { _: 'inputFileLocal', path: '/sessions/hash/uploads/subida-foto.jpg' }, width: 1600, height: 900 }],
    });
    expect(query.input_message_content.caption.text).toBe('Solo para suscriptores');
    expect(sent(invoke, 'getOption').name).toBe('paid_media_message_star_count_max');
    expect(dropped).toEqual(['subida-foto']);
    await expect(executeWebOperation(context, 'send.paidMedia', { tokens: ['subida-foto2'], starCount: 5001 })).rejects.toThrow(/entre 1 y 5000 Stars/);
    await expect(executeWebOperation(context, 'send.paidMedia', { tokens: ['subida-doc'], starCount: 10 })).rejects.toThrow(/solo admite fotos/);
  });

  it('sin el ajuste activado no se publica nada y un privado no es canal', async () => {
    const cerradoInvoke = vi.fn(async (query: Record<string, any>) => (query._ === 'getChat'
      ? { _: 'chat', id: '100', type: { _: 'chatTypeSupergroup', supergroup_id: '3', is_channel: true } }
      : { _: 'supergroupFullInfo', has_paid_media_allowed: false }));
    const { context: cerrado } = fixture({ invoke: cerradoInvoke });
    await expect(executeWebOperation(cerrado, 'send.paidMedia', { tokens: ['subida-foto'], starCount: 10 })).rejects.toThrow(/contenido de pago en Telegram/);
    expect(cerradoInvoke.mock.calls.some(([query]) => query._ === 'sendMessage')).toBe(false);
    const { context } = fixture();
    await expect(executeWebOperation(context, 'send.paidMedia', { tokens: ['subida-foto'], starCount: 10 })).rejects.toThrow(/solo se puede publicar en un canal/);
  });
});

describe('la foto de la cuenta y de la comunidad', () => {
  function avatarFixture(over: Record<string, any> = {}) {
    const invoke = vi.fn(async (query: Record<string, any>) => {
      if (query._ === 'getChat') return {
        _: 'chat', id: '100', title: 'Grupo WR',
        photo: { _: 'chatPhotoInfo', small: { _: 'file', id: 77 } },
        type: { _: 'chatTypeSupergroup', supergroup_id: '3', is_channel: false },
        ...over.chat,
      };
      if (query._ === 'getChatMember') return { _: 'chatMember', status: over.member ?? { _: 'chatMemberStatusAdministrator', rights: { _: 'chatAdministratorRights', can_change_info: true } } };
      if (query._ === 'getMe') return { _: 'user', id: '9', first_name: 'Ana', profile_photo: { _: 'profilePhoto', id: '4242', small: { _: 'file', id: 70 }, big: { _: 'file', id: 71 } }, ...over.me };
      return { _: 'ok' };
    });
    const uploads = new Map<string, WebUpload>([
      ['avatar-01', uploaded('avatar-01', { path: '/sessions/hash/uploads/avatar.jpg' })],
      ['subida-foto', uploaded('subida-foto')],
      ['subida-gif', uploaded('subida-gif', { mime: 'image/gif', kind: 'animation', path: '/sessions/hash/uploads/gif.gif' })],
      ['subida-doc', uploaded('subida-doc', { mime: 'application/pdf', kind: 'document', path: '/sessions/hash/uploads/doc.pdf', width: 0, height: 0 })],
    ]);
    const dropped: string[] = [];
    const store = {
      get: (token: string) => uploads.get(token),
      drop: vi.fn(async (token: string) => { if (uploads.delete(token)) dropped.push(token); }),
    } as unknown as WebUploadStore;
    const base = fixture({ invoke });
    return { context: { ...base.context, uploads: () => store } as WebOperationContext, invoke, dropped };
  }

  it('publicar la foto de la comunidad usa la ruta del servidor y exige el derecho', async () => {
    const { context, invoke, dropped } = avatarFixture();
    expect(await executeWebOperation(context, 'chat.photo.pick', { id: '100', token: 'avatar-01' })).toBe(true);
    expect(sent(invoke, 'setChatPhoto')).toEqual({
      _: 'setChatPhoto', chat_id: '100',
      photo: { _: 'inputChatPhotoStatic', photo: { _: 'inputFileLocal', path: '/sessions/hash/uploads/avatar.jpg' } },
    });
    expect(sent(invoke, 'getChatMember').member_id).toEqual({ _: 'messageSenderUser', user_id: '9' });
    expect(dropped).toEqual(['avatar-01']);
    expect(context.refreshChat).toHaveBeenCalledWith('100');
  });

  it('un miembro ordinario de un supergrupo no puede cambiar la foto', async () => {
    const { context, invoke } = avatarFixture({ member: { _: 'chatMemberStatusMember' } });
    await expect(executeWebOperation(context, 'chat.photo.pick', { id: '100', token: 'avatar-01' })).rejects.toThrow(/permiso para cambiar la información/);
    expect(invoke.mock.calls.some(([query]) => query._ === 'setChatPhoto')).toBe(false);
  });

  it('quitar la foto manda el vacío documentado y sin foto responde false', async () => {
    const { context, invoke } = avatarFixture();
    expect(await executeWebOperation(context, 'chat.photo.delete', { id: '100' })).toBe(true);
    expect(sent(invoke, 'setChatPhoto')).toEqual({ _: 'setChatPhoto', chat_id: '100', photo: null });
    const sinFoto = avatarFixture({ chat: { photo: undefined } });
    expect(await executeWebOperation(sinFoto.context, 'chat.photo.delete', { id: '100' })).toBe(false);
    expect(sinFoto.invoke.mock.calls.filter(([query]) => query._ === 'setChatPhoto')).toHaveLength(0);
  });

  it('un privado no es una comunidad y la foto no se toca', async () => {
    const { context, invoke } = fixture();
    await expect(executeWebOperation(context, 'chat.photo.delete', { id: '100' })).rejects.toThrow(/grupos, supergrupos y canales/);
    await expect(executeWebOperation(context, 'chat.photo.pick', { id: '100', token: 'subida-foto' })).rejects.toThrow(/grupos, supergrupos y canales/);
    expect(invoke.mock.calls.some(([query]) => query._ === 'setChatPhoto')).toBe(false);
  });

  it('la foto de perfil se publica con la ruta del servidor y avisa a la sesión', async () => {
    const { context, invoke, dropped } = avatarFixture();
    const refreshSelf = vi.fn(async () => undefined);
    expect(await executeWebOperation({ ...context, refreshSelf }, 'account.photo.pick', { token: 'subida-foto' })).toBe(true);
    expect(sent(invoke, 'setProfilePhoto')).toEqual({
      _: 'setProfilePhoto', is_public: false,
      photo: { _: 'inputChatPhotoStatic', photo: { _: 'inputFileLocal', path: '/sessions/hash/uploads/subida-foto.jpg' } },
    });
    expect(refreshSelf).toHaveBeenCalledOnce();
    expect(dropped).toEqual(['subida-foto']);
    await expect(executeWebOperation({ ...context, refreshSelf }, 'account.photo.pick', { token: 'subida-gif' })).rejects.toThrow(/JPEG, PNG o WebP/);
    await expect(executeWebOperation({ ...context, refreshSelf }, 'account.photo.pick', { token: 'subida-foto' })).rejects.toThrow(/no está disponible/);
  });

  it('borrar el avatar pide el id que trae getMe y sin foto dice false', async () => {
    const { context, invoke } = avatarFixture();
    const refreshSelf = vi.fn(async () => undefined);
    expect(await executeWebOperation({ ...context, refreshSelf }, 'account.photo.delete', {})).toBe(true);
    expect(sent(invoke, 'deleteProfilePhoto')).toEqual({ _: 'deleteProfilePhoto', profile_photo_id: '4242' });
    expect(refreshSelf).toHaveBeenCalledOnce();
    const sinFoto = avatarFixture({ me: { profile_photo: undefined } });
    expect(await executeWebOperation(sinFoto.context, 'account.photo.delete', {})).toBe(false);
    expect(sinFoto.invoke.mock.calls.filter(([query]) => query._ === 'deleteProfilePhoto')).toHaveLength(0);
  });
});

describe('las colecciones: orígenes de Guardados y galería compartida', () => {
  it('los orígenes salen en el orden de la sesión con el título de su conversación', async () => {
    const { context } = fixture();
    expect(await executeWebOperation(context, 'saved.sources', { cursor: '' })).toEqual({
      items: [
        { id: '30', title: 'Ana', preview: 'Apunte guardado', date: 1_700_000_900, pinned: false },
        { id: '29', title: 'Mis notas', preview: 'Con pie', date: 1_700_000_800, pinned: false },
      ],
      next: '',
    });
    // La lista ya está en la sesión: pedir otra tanda cuando Telegram dijo que se acabó sería insistir.
    expect(context.loadSavedTopics).not.toHaveBeenCalled();
  });

  it('una lista corta pide su tanda antes de responder y la página sigue abierta', async () => {
    const { context, topics, endWith } = fixture();
    endWith(false);
    const page = await executeWebOperation(context, 'saved.sources', { cursor: '' }) as { items: { id: string }[]; next: string };
    expect(context.loadSavedTopics).toHaveBeenCalledOnce();
    expect(page.items.map(item => item.id)).toEqual(['30', '29', '21']);
    expect(page.next).toBe('21');
    expect(topics).toHaveLength(3);
  });

  it('un cursor que dejó de existir avisa de que la lista cambió, sin insistir a Telegram', async () => {
    const { context } = fixture();
    await expect(executeWebOperation(context, 'saved.sources', { cursor: '999' })).rejects.toThrow(/La lista cambió/);
    expect(context.loadSavedTopics).not.toHaveBeenCalled();
  });

  it('la historia del origen no repite el mensaje por el que ya se reanudó', async () => {
    const leer = vi.fn(async (query: Record<string, any>) => (query._ === 'getSavedMessagesTopicHistory' ? {
      _: 'messages', messages: [
        { _: 'message', id: 9, chat_id: '777', content: { _: 'messageText', text: { text: 'hoy' } } },
        { _: 'message', id: 8, chat_id: '777', content: { _: 'messageText', text: { text: 'ayer' } } },
      ],
    } : { _: 'ok' }));
    const { context } = fixture({ invoke: leer });
    expect(await executeWebOperation(context, 'saved.history', { id: '30', cursor: '' })).toEqual({
      items: [expect.objectContaining({ id: '9' }), expect.objectContaining({ id: '8' })], next: '8',
    });
    expect(sent(leer, 'getSavedMessagesTopicHistory')).toEqual({
      _: 'getSavedMessagesTopicHistory', saved_messages_topic_id: 30, from_message_id: 0, offset: 0, limit: 31,
    });
    expect(await executeWebOperation(context, 'saved.history', { id: '30', cursor: '9' })).toEqual({
      items: [expect.objectContaining({ id: '8' })], next: '8',
    });
  });

  it('un origen que la sesión no conoce no abre historia ni fijado', async () => {
    const { context, invoke } = fixture();
    await expect(executeWebOperation(context, 'saved.history', { id: '999' })).rejects.toThrow(/Este origen ya no está disponible/);
    await expect(executeWebOperation(context, 'saved.topics.pin', { id: '999', pin: true })).rejects.toThrow(/Este origen ya no está disponible/);
    expect(invoke.mock.calls.length).toBe(0);
  });

  it('buscar por etiqueta traduce la marca al tipo que acepta TDLib', async () => {
    const leer = vi.fn(async (query: Record<string, any>) => (query._ === 'searchSavedMessages' ? {
      _: 'messages', messages: [{ _: 'message', id: 4, chat_id: '777', content: { _: 'messageText', text: { text: 'nota' } } }],
    } : { _: 'ok' }));
    const { context } = fixture({ invoke: leer });
    expect(await executeWebOperation(context, 'saved.search', { topic: '30', tag: { kind: 'emoji', emoji: '👍' }, query: 'nota' })).toEqual({
      items: [expect.objectContaining({ id: '4' })], next: '4',
    });
    expect(sent(leer, 'searchSavedMessages')).toEqual({
      _: 'searchSavedMessages', saved_messages_topic_id: 30, tag: { _: 'reactionTypeEmoji', emoji: '👍' }, query: 'nota', from_message_id: 0, offset: 0, limit: 31,
    });
    await expect(executeWebOperation(context, 'saved.search', { topic: '30' })).rejects.toThrow(/Etiqueta no válida/);
  });

  it('las etiquetas llegan en la forma del contrato y las marcas raras se quedan fuera', async () => {
    const leer = vi.fn(async (query: Record<string, any>) => (query._ === 'getSavedMessagesTags' ? {
      _: 'savedMessagesTags', tags: [
        { _: 'savedMessagesTag', tag: { _: 'reactionTypeEmoji', emoji: '❤️' }, label: 'Familia', count: 4 },
        { _: 'savedMessagesTag', tag: { _: 'reactionTypeCustomEmoji', custom_emoji_id: '55' }, label: '', count: 1 },
        { _: 'savedMessagesTag', tag: { _: 'reactionTypePaid' }, label: 'marca que el contrato no tiene', count: 9 },
      ],
    } : { _: 'ok' }));
    const { context } = fixture({ invoke: leer });
    expect(await executeWebOperation(context, 'saved.tags', { topic: '30' })).toEqual([
      { kind: 'emoji', emoji: '❤️', label: 'Familia', count: 4 },
      { kind: 'custom', customEmojiId: '55', label: '', count: 1 },
    ]);
    expect(sent(leer, 'getSavedMessagesTags')).toEqual({ _: 'getSavedMessagesTags', saved_messages_topic_id: 30 });
  });

  it('el nombre de una etiqueta cabe en doce caracteres y el vacío restaura el de Telegram', async () => {
    const { context, invoke } = fixture();
    expect(await executeWebOperation(context, 'saved.tag.label', { tag: { kind: 'custom', customEmojiId: '55' }, label: '' })).toBe(true);
    expect(sent(invoke, 'setSavedMessagesTagLabel')).toEqual({
      _: 'setSavedMessagesTagLabel', tag: { _: 'reactionTypeCustomEmoji', custom_emoji_id: '55' }, label: '',
    });
    await expect(executeWebOperation(context, 'saved.tag.label', { tag: { kind: 'emoji', emoji: '👍' }, label: 'un nombre demasiado largo' })).rejects.toThrow();
    await expect(executeWebOperation(context, 'saved.tag.label', { tag: { kind: 'custom', customEmojiId: 'no-pega' }, label: 'uno' })).rejects.toThrow();
  });

  it('fijar un origen manda el estado pedido a Telegram', async () => {
    const { context, invoke } = fixture();
    expect(await executeWebOperation(context, 'saved.topics.pin', { id: '29', pin: true })).toBe(true);
    expect(sent(invoke, 'toggleSavedMessagesTopicIsPinned')).toEqual({
      _: 'toggleSavedMessagesTopicIsPinned', saved_messages_topic_id: 29, is_pinned: true,
    });
  });

  it('la galería entra por el mensaje del día y corta al salir de la ventana', async () => {
    const leer = vi.fn(async (query: Record<string, any>) => (query._ === 'getChatMessageByDate'
      ? { _: 'message', id: 40, date: 1_700_000_500 }
      : query._ === 'searchChatMessages' ? {
        _: 'messages', next_from_message_id: 37, messages: [
          { _: 'message', id: 40, chat_id: '100', date: 1_700_000_500, content: { _: 'messagePhoto' } },
          { _: 'message', id: 39, chat_id: '100', date: 1_699_900_000, content: { _: 'messagePhoto' } },
        ],
      } : { _: 'ok' }));
    const { context } = fixture({ invoke: leer });
    expect(await executeWebOperation(context, 'gallery.list', { id: '100', filter: 'photos', from: 1_700_000_000, until: 1_700_008_640 })).toEqual({
      items: [expect.objectContaining({ id: '40' })], next: '',
    });
    expect(sent(leer, 'getChatMessageByDate')).toEqual({ _: 'getChatMessageByDate', chat_id: '100', date: 1_700_008_639 });
    expect(sent(leer, 'searchChatMessages')).toEqual({
      _: 'searchChatMessages', chat_id: '100', query: '', sender_id: null, from_message_id: 40, offset: 0, limit: 30,
      filter: { _: 'searchMessagesFilterPhoto' }, topic_id: null,
    });
  });

  it('sin fecha la galería recorre el filtro elegido y omite lo autodestructible', async () => {
    const leer = vi.fn(async (query: Record<string, any>) => (query._ === 'searchChatMessages' ? {
      _: 'messages', next_from_message_id: 37, messages: [
        { _: 'message', id: 40, chat_id: '100', date: 1_700_000_500, content: { _: 'messageVideo' } },
        { _: 'message', id: 38, chat_id: '100', date: 1_700_000_400, self_destruct_type: { _: 'selfDestructTypeTimer' }, content: { _: 'messagePhoto' } },
        { _: 'message', id: 37, chat_id: '100', date: 1_700_000_300, ephemeral_content: { messages: [] }, content: { _: 'messagePhoto' } },
      ],
    } : { _: 'ok' }));
    const { context } = fixture({ invoke: leer });
    expect(await executeWebOperation(context, 'gallery.list', { id: '100', filter: 'photoVideo' })).toEqual({
      items: [expect.objectContaining({ id: '40' })], next: '37',
    });
    expect(sent(leer, 'searchChatMessages').filter._).toBe('searchMessagesFilterPhotoAndVideo');
  });

  it('la galería niega el filtro que la pantalla no ofrece y el chat que no conoce', async () => {
    const { context, invoke } = fixture();
    await expect(executeWebOperation(context, 'gallery.list', { id: '100', filter: 'pinned' })).rejects.toThrow(/filtro de multimedia no es válido/);
    await expect(executeWebOperation(context, 'gallery.list', { id: '555', filter: 'photos' })).rejects.toThrow(/No se puede abrir la galería/);
    await expect(executeWebOperation(context, 'gallery.list', { id: '100', filter: 'photos', from: 100, until: 90 })).rejects.toThrow(/La fecha no es válida/);
    expect(invoke.mock.calls.length).toBe(0);
  });

  it('un día sin mensajes se responde vacío sin llegar a buscar', async () => {
    const sinAncla = fixture({ invoke: vi.fn(async () => ({ _: 'ok' })) });
    expect(await executeWebOperation(sinAncla.context, 'gallery.list', { id: '100', filter: 'photos', from: 1_700_000_000, until: 1_700_008_640 })).toEqual({ items: [], next: '' });
    expect(sinAncla.invoke.mock.calls.filter(([query]) => query._ === 'searchChatMessages')).toHaveLength(0);
    // El mensaje más cercano hacia atrás es del día anterior: la ventana no tiene nada que enseñar.
    const antes = fixture({ invoke: vi.fn(async (query: Record<string, any>) => (query._ === 'getChatMessageByDate' ? { _: 'message', id: 12, date: 1_699_999_000 } : { _: 'ok' })) });
    expect(await executeWebOperation(antes.context, 'gallery.list', { id: '100', filter: 'voice', from: 1_700_000_000, until: 1_700_008_640 })).toEqual({ items: [], next: '' });
    expect(antes.invoke.mock.calls.filter(([query]) => query._ === 'searchChatMessages')).toHaveLength(0);
  });
});

/** Un `stickerSetInfo` con miniatura descargada: la forma que TDLib devuelve para un pack instalado. */
const stickerSet = (over: Record<string, any> = {}) => ({
  _: 'stickerSet', id: '55', title: 'Animales', name: 'Animals', size: 12,
  sticker_type: { _: 'stickerTypeRegular' }, is_installed: true, is_archived: false, is_official: true,
  thumbnail: { file: { id: 900, size: 4000, local: { is_downloading_completed: true } }, width: 160, height: 160, type: 'thumbnail', format: { _: 'thumbnailFormatJpeg' } },
  stickers: [], ...over,
});
const WEBP = (id: number, emoji = '😀') => ({
  _: 'sticker', emoji, width: 512, height: 512, format: { _: 'stickerFormatWebp' },
  sticker: { id, size: 20_000, local: { is_downloading_completed: false } },
  thumbnail: { file: { id: id + 5000, size: 900 }, width: 100, height: 100, type: 'thumbnail', format: { _: 'thumbnailFormatWebp' } },
});

describe('packs de stickers y de emojis', () => {
  it('los packs instalados se proyectan y publican su miniatura', async () => {
    const leer = vi.fn(async (query: Record<string, any>) => (query._ === 'getInstalledStickerSets'
      ? { _: 'stickerSets', sets: [stickerSet({ title: 'X'.repeat(200) })] }
      : { _: 'ok' }));
    const { context, published } = fixture({ invoke: leer });
    expect(await executeWebOperation(context, 'stickers.installed', {})).toEqual([{
      id: '55', title: `${'X'.repeat(128)}…`, name: 'Animals', size: 12, // HH: `NativeBridge.java:4990` recorta el título del pack con punto.
      installed: true, archived: false, official: true,
      thumbnail: { id: 900, ready: true, mime: 'image/jpeg', kind: 'image', name: 'Miniatura del pack', size: 4000, width: 160, height: 160, downloadLimit: 8 * 1024 * 1024 },
    }]);
    expect(sent(leer, 'getInstalledStickerSets')).toEqual({ _: 'getInstalledStickerSets', sticker_type: { _: 'stickerTypeRegular' } });
    expect(published.map(item => item.id)).toEqual([900]);
  });

  it('la pestaña de destacados paga con el cursor que llega en texto', async () => {
    const leer = vi.fn(async (query: Record<string, any>) => (query._ === 'getTrendingStickerSets'
      ? { _: 'trendingStickerSets', sets: [stickerSet({ thumbnail: undefined, covers: [{ ...WEBP(940, '🎉') }] })], total_count: 100 }
      : { _: 'ok' }));
    const { context } = fixture({ invoke: leer });
    expect(await executeWebOperation(context, 'emojiPacks.list', { kind: 'featured', query: '', offset: '24' })).toEqual({
      items: [{
        id: '55', title: 'Animales', name: 'Animals', size: 12, installed: true, archived: false, official: true, emoji: '🎉',
        thumbnail: { id: 940, ready: false, mime: 'image/webp', kind: 'image', name: '🎉', size: 20_000, width: 512, height: 512, downloadLimit: 8 * 1024 * 1024 },
      }],
      nextOffset: 25,
    });
    expect(sent(leer, 'getTrendingStickerSets')).toEqual({ _: 'getTrendingStickerSets', sticker_type: { _: 'stickerTypeCustomEmoji' }, offset: 24, limit: 24 });
  });

  it('una sección desconocida no consulta Telegram', async () => {
    const leer = vi.fn(async () => ({ _: 'ok' }));
    const { context } = fixture({ invoke: leer });
    await expect(executeWebOperation(context, 'emojiPacks.list', { kind: 'mios' })).rejects.toThrow(/Sección de emojis no válida/);
    expect(leer.mock.calls).toHaveLength(0);
  });

  it('la búsqueda acepta el enlace del pack y rechaza un nombre con espacios', async () => {
    const leer = vi.fn(async (query: Record<string, any>) => (query._ === 'searchStickerSet' ? stickerSet() : { _: 'ok' }));
    const { context } = fixture({ invoke: leer });
    expect(await executeWebOperation(context, 'stickers.search', { name: 'https://t.me/addstickers/Animals' })).toMatchObject({ id: '55', name: 'Animals' });
    expect(sent(leer, 'searchStickerSet')).toEqual({ _: 'searchStickerSet', name: 'Animals', ignore_cache: false });
    await expect(executeWebOperation(context, 'stickers.search', { name: 'animales raros' })).rejects.toThrow(/nombre corto del pack/);
  });

  it('un webp se sirve entero y un tgs trae su animación con la miniatura detrás', async () => {
    const lleno = stickerSet({ stickers: Array.from({ length: 25 }, (_item, index) => WEBP(1000 + index)) });
    const leer = vi.fn(async (query: Record<string, any>) => (query._ === 'getStickerSet' ? lleno : { _: 'ok' }));
    const { context, published } = fixture({ invoke: leer });
    const pack = await executeWebOperation(context, 'stickers.get', { id: '55' }) as Record<string, any>;
    expect(pack.stickers).toHaveLength(24);
    expect(pack.stickers[0]).toEqual({ id: 1000, ready: false, mime: 'image/webp', kind: 'image', name: '😀', size: 20_000, width: 512, height: 512, downloadLimit: 8 * 1024 * 1024 });
    expect(published.map(item => item.id)).toEqual([...pack.stickers.map((item: Record<string, any>) => item.id), 900]);
    // La ronda DG abrió `stickerMedia` a los tres formatos de `NativeSnapshot.sticker` (`NativeSnapshot.java:446-453`):
    // el `.tgs` ya no se rinde a su miniatura fija, viaja con su propio id y los dos megabytes de Android.
    const animado = fixture({ invoke: vi.fn(async (query: Record<string, any>) => (query._ === 'getStickerSet'
      ? stickerSet({ stickers: [{ ...WEBP(2000), format: { _: 'stickerFormatTgs' } }] }) : { _: 'ok' })) });
    expect((await executeWebOperation(animado.context, 'stickers.get', { id: '55' }) as Record<string, any>).stickers[0])
      .toMatchObject({ id: 2000, kind: 'sticker', mime: 'application/x-tgsticker', downloadLimit: 2 * 1024 * 1024, thumbnail: { id: 7000, mime: 'image/webp' } });
    expect(animado.published.map(item => item.id)).toEqual([2000, 900]);
  });

  it('un pack de emojis niega el que no lo es y proyecta el que sí', async () => {
    const normal = fixture({ invoke: vi.fn(async () => stickerSet()) });
    await expect(executeWebOperation(normal.context, 'emojiPacks.get', { id: '55' })).rejects.toThrow(/no contiene emojis personalizados/);
    const propio = fixture({ invoke: vi.fn(async (query: Record<string, any>) => (query._ === 'getStickerSet' ? stickerSet({
      sticker_type: { _: 'stickerTypeCustomEmoji' },
      stickers: [
        { ...WEBP(1000, '🙂'), full_type: { _: 'stickerFullTypeCustomEmoji', custom_emoji_id: '77', need_purchase: false } },
        { ...WEBP(1001, '🙃') },
      ],
    }) : { _: 'ok' })) });
    expect(await executeWebOperation(propio.context, 'emojiPacks.get', { id: '55' })).toMatchObject({
      items: [{ id: '77', emoji: '🙂', media: { id: 1000 } }],
    });
  });

  it('instalar manda el estado pedido sin archivar el pack', async () => {
    const { context, invoke } = fixture();
    expect(await executeWebOperation(context, 'stickers.install', { id: '55', installed: false })).toBe(true);
    expect(invoke).toHaveBeenLastCalledWith({ _: 'changeStickerSet', set_id: '55', is_installed: false, is_archived: false });
  });
});

describe('señales de seguridad del chat', () => {
  const privado = (over: Record<string, any> = {}) => ({
    _: 'chat', id: '300', title: 'Pedro', can_be_reported: true, has_protected_content: true,
    type: { _: 'chatTypePrivate', user_id: '9' }, ...over,
  });
  it('ordena las señales de Telegram y traduce su barra', async () => {
    const leer = vi.fn(async (query: Record<string, any>) => (query._ === 'getChat' ? privado({
      action_bar: { _: 'chatActionBarReportAddBlock', can_unarchive: false, account_info: { registration_year: 2024, registration_month: 3 } },
    }) : query._ === 'getUser' ? {
      _: 'user', id: '9', first_name: 'Pedro', type: { _: 'userTypeRegular' },
      verification_status: { is_scam: true, is_fake: false, is_verified: false },
      restriction_info: { restriction_reason: 'Suplantación de identidad' },
    } : query._ === 'getUserFullInfo' ? { uses_unofficial_app: true, has_private_forwards: true, group_in_common_count: 4000 } : { _: 'ok' }));
    const { context } = fixture({ invoke: leer });
    expect(await executeWebOperation(context, 'chat.safety', { id: '300', accountId: '9' })).toEqual({
      id: '300', canReport: true, dismissible: true,
      notice: { kind: 'unknown', tone: 'warn', canUnarchive: false, registered: '2024-03' },
      signals: [
        { id: 'scam', tone: 'bad', value: '' },
        { id: 'restricted', tone: 'bad', value: 'Suplantación de identidad' },
        { id: 'notContact', tone: 'warn', value: '' },
        { id: 'unofficialApp', tone: 'warn', value: '' },
        { id: 'privateForwards', tone: 'info', value: '' },
        { id: 'commonGroups', tone: 'info', value: '999' },
        { id: 'protectedContent', tone: 'info', value: '' },
      ],
    });
  });
  it('un chat secreto no tiene señales que añadir', async () => {
    const leer = vi.fn(async (query: Record<string, any>) => (query._ === 'getChat'
      ? privado({ type: { _: 'chatTypeSecret' } }) : { _: 'ok' }));
    const { context } = fixture({ invoke: leer });
    await expect(executeWebOperation(context, 'chat.safety', { id: '300' })).rejects.toThrow(/ya cifran de extremo a extremo/);
    expect(leer.mock.calls.some(([query]) => query._ === 'getUser')).toBe(false);
  });
  it('las señales del canal salen del supergrupo, no de una persona', async () => {
    const leer = vi.fn(async (query: Record<string, any>) => (query._ === 'getChat'
      ? privado({ title: 'Avisos', type: { _: 'chatTypeSupergroup', supergroup_id: '80', is_channel: true }, action_bar: { _: 'chatActionBarInviteMembers' } })
      : query._ === 'getSupergroup' ? {
        _: 'supergroup', id: '80', is_channel: true, show_message_sender: false, sign_messages: true,
        join_by_request: true, join_to_send_messages: false, verification_status: { is_scam: false, is_fake: false, is_verified: true },
      } : { _: 'ok' }));
    const { context } = fixture({ invoke: leer });
    expect(await executeWebOperation(context, 'chat.safety', { id: '300' })).toEqual({
      id: '300', canReport: true, dismissible: false, notice: { kind: 'invite', tone: 'info' },
      signals: [{ id: 'verified', tone: 'good', value: '' }, { id: 'anonymousSenders', tone: 'info', value: '' },
        { id: 'signMessages', tone: 'info', value: '' }, { id: 'joinByRequest', tone: 'info', value: '' },
        { id: 'protectedContent', tone: 'info', value: '' }],
    });
  });
  it('descartar el aviso pide a Telegram que lo quite y refresca el chat', async () => {
    const conAviso = fixture({ invoke: vi.fn(async (query: Record<string, any>) => (query._ === 'getChat'
      ? privado({ action_bar: { _: 'chatActionBarReportSpam', can_unarchive: true } }) : { _: 'ok' })) });
    expect(await executeWebOperation(conAviso.context, 'chat.safety.dismiss', { id: '300', accountId: '9' })).toBe(true);
    expect(sent(conAviso.invoke, 'removeChatActionBar')).toEqual({ _: 'removeChatActionBar', chat_id: '300' });
    expect(conAviso.context.refreshChat).toHaveBeenCalledWith('300');
    // La cuenta cambió: Android responde Cancelar, y aquí tampoco se escribe.
    const otra = fixture();
    expect(await executeWebOperation(otra.context, 'chat.safety.dismiss', { id: '300', accountId: '11' })).toBe(false);
    expect(otra.invoke.mock.calls).toHaveLength(0);
    // Sin barra que quitar ya no hay nada que descartar.
    const limpio = fixture({ invoke: vi.fn(async () => privado()) });
    await expect(executeWebOperation(limpio.context, 'chat.safety.dismiss', { id: '300' })).rejects.toThrow(/ya no muestra ningún aviso/);
    expect(limpio.invoke.mock.calls.some(([query]) => query._ === 'removeChatActionBar')).toBe(false);
  });
});

describe('reacciones de pago, participantes relacionados y filtros guardados', () => {
  it('gasta los Stars que Telegram permite y confirma el lote', async () => {
    const leer = vi.fn(async (query: Record<string, any>) => (query._ === 'getOption' ? { _: 'optionValueInteger', value: 50 } : { _: 'ok' }));
    const { context } = fixture({ invoke: leer });
    expect(await executeWebOperation(context, 'message.react.paid', { id: '7', count: '30' })).toBe(true);
    expect(sent(leer, 'addPendingPaidMessageReaction')).toEqual({ _: 'addPendingPaidMessageReaction', chat_id: '100', message_id: 7, star_count: 30, type: null });
    expect(sent(leer, 'commitPendingPaidMessageReactions')).toEqual({ _: 'commitPendingPaidMessageReactions', chat_id: '100', message_id: 7 });
    await expect(executeWebOperation(context, 'message.react.paid', { id: '7', count: '80' })).rejects.toThrow(/hasta 50 Stars por reacción/);
    await expect(executeWebOperation(context, 'message.react.paid', { id: '7', count: 'cien' })).rejects.toThrow();
    expect(leer.mock.calls.filter(([query]) => query._ === 'addPendingPaidMessageReaction')).toHaveLength(1);
  });
  it('los grupos en común salen de la cache de la sesión con su cursor', async () => {
    const leer = vi.fn(async (query: Record<string, any>) => (query._ === 'getChat'
      ? { _: 'chat', id: '300', type: { _: 'chatTypePrivate', user_id: '9' } }
      : query._ === 'getGroupsInCommon' ? { _: 'chats', chat_ids: [401, 402] } : { _: 'ok' }));
    const { context, published } = fixture({
      invoke: leer,
      chatOf: async (value: string) => ({ _: 'chat', id: value, title: `Grupo ${value}`, photo: { small: { id: Number(value) + 9000, local: { is_downloading_completed: true } } } }),
    });
    expect(await executeWebOperation(context, 'profile.related', { id: '300', offset: 0, cursor: '400' })).toEqual({
      chats: [
        { id: '401', title: 'Grupo 401', photo: expect.objectContaining({ id: 9401, name: 'Foto del chat' }) },
        { id: '402', title: 'Grupo 402', photo: expect.objectContaining({ id: 9402 }) },
      ],
      nextCursor: '0',
    });
    expect(sent(leer, 'getGroupsInCommon')).toEqual({ _: 'getGroupsInCommon', user_id: '9', offset_chat_id: 400, limit: 30 });
    expect(published.map(item => item.id)).toEqual([9401, 9402]);
  });
  it('los miembros de un grupo básico se parten en local con su rol', async () => {    const leer = vi.fn(async (query: Record<string, any>) => (query._ === 'getChat'
      ? { _: 'chat', id: '300', type: { _: 'chatTypeBasicGroup', basic_group_id: '60' } }
      : query._ === 'getBasicGroupFullInfo' ? {
        _: 'basicGroupFullInfo', members: [
          { member_id: { _: 'messageSenderUser', user_id: '21' }, status: { _: 'chatMemberStatusCreator' } },
          { member_id: { _: 'messageSenderUser', user_id: '22' }, status: { _: 'chatMemberStatusAdministrator' } },
          { member_id: { _: 'messageSenderUser', user_id: '23' }, status: { _: 'chatMemberStatusMember' } },
          { member_id: { _: 'messageSenderChat', chat_id: '24' }, status: { _: 'chatMemberStatusMember' } },
        ],
      } : { _: 'ok' }));
    const { context } = fixture({ invoke: leer });
    expect(await executeWebOperation(context, 'profile.related', { id: '300', offset: 1, cursor: '0' })).toEqual({
      members: [
        { id: '22', name: 'Usuario de Telegram', role: 'Administrador' },
        { id: '23', name: 'Usuario de Telegram', role: '' },
      ],
      nextOffset: 4, hasMore: false,
    });
    expect(sent(leer, 'getBasicGroupFullInfo')).toEqual({ _: 'getBasicGroupFullInfo', basic_group_id: '60' });
  });
  it('un chat secreto no tiene lista de participantes', async () => {
    const { context, invoke } = fixture({ invoke: vi.fn(async () => ({ _: 'chat', id: '300', type: { _: 'chatTypeSecret' } })) });
    await expect(executeWebOperation(context, 'profile.related', { id: '300' })).rejects.toThrow(/No hay una lista de participantes/);
    expect(invoke.mock.calls).toHaveLength(1);
  });
  it('los filtros guardados se numeran, conviven por chat y se borran', async () => {
    const { context, filterStore } = fixture();
    expect(await executeWebOperation(context, 'search.filters.save', { name: '  Fotos  ', query: 'gato', filter: 'photos', mode: 'global' })).toEqual([
      { id: 'f1', name: 'Fotos', query: 'gato', filter: 'photos', mode: 'global' },
    ]);
    expect(await executeWebOperation(context, 'search.filters.save', { name: 'Del chat', query: 'perro', mode: 'chat', chatId: '100' })).toEqual([
      { id: 'f1', name: 'Fotos', query: 'gato', filter: 'photos', mode: 'global' },
      { id: 'f2', name: 'Del chat', query: 'perro', filter: '', mode: 'chat', chatId: '100' },
    ]);
    expect(await filterStore.list()).toHaveLength(2);
    expect(await executeWebOperation(context, 'search.filters.list', {})).toHaveLength(2);
    expect(await executeWebOperation(context, 'search.filters.delete', { id: 'f1' })).toEqual([
      { id: 'f2', name: 'Del chat', query: 'perro', filter: '', mode: 'chat', chatId: '100' },
    ]);
  });
  it('un filtro sin nombre, sin texto o con un modo inventado no se guarda', async () => {
    const { context, filterStore } = fixture();
    await expect(executeWebOperation(context, 'search.filters.save', { name: '   ', query: 'gato', mode: 'global' })).rejects.toThrow(/Escribe un nombre para el filtro/);
    await expect(executeWebOperation(context, 'search.filters.save', { name: 'X', query: 'g', mode: 'global' })).rejects.toThrow(/necesita texto o un filtro/);
    await expect(executeWebOperation(context, 'search.filters.save', { name: 'X', query: 'gato', filter: 'stickers', mode: 'global' })).rejects.toThrow(/Filtro de búsqueda no válido/);
    await expect(executeWebOperation(context, 'search.filters.save', { name: 'X', query: 'gato', mode: 'amigos' })).rejects.toThrow(/El modo del filtro no es válido/);
    expect(await filterStore.list()).toHaveLength(0);
    // El veinteno es el último que cabe.
    for (let index = 0; index < 20; index += 1) await executeWebOperation(context, 'search.filters.save', { name: `F${index}`, query: 'gato', mode: 'global' });
    await expect(executeWebOperation(context, 'search.filters.save', { name: 'Otro', query: 'gato', mode: 'global' })).rejects.toThrow(/hasta 20 filtros/);
  });
});

/** Un `messageChecklist` con las tareas numeradas que Telegram asignó la primera vez. */
const checklistMessage = (tasks: Record<string, any>[] = [{ id: 3 }, { id: 7 }]) => ({
  _: 'message', id: 7, chat_id: '100', content: { _: 'messageChecklist', list: {
    _: 'checklist', title: { text: 'Lista', entities: [] }, others_can_add_tasks: true, others_can_mark_tasks_as_done: false,
    tasks: tasks.map((task, index) => ({ text: { text: `Tarea ${index + 1}`, entities: [] }, date: 1_700_000_000 + index, is_done: false, ...task })),
  } },
});

describe('listas de tareas', () => {
  it('escribe la lista con las ids que Telegram no ha usado todavía', async () => {
    const { context, invoke } = fixture();
    expect(await executeWebOperation(context, 'checklist.send', {
      title: ' Compras ', tasks: [{ text: 'Pan' }, { id: 9, text: 'Leche' }], othersCanAdd: true, othersCanDone: false, reply: '0',
    })).toBe(true);
    expect(sent(invoke, 'sendMessage').input_message_content).toEqual({
      _: 'inputMessageChecklist', checklist: {
        _: 'inputChecklist',
        title: { _: 'formattedText', text: 'Compras', entities: [] },
        tasks: [
          { _: 'inputChecklistTask', id: 1, text: { _: 'formattedText', text: 'Pan', entities: [] } },
          { _: 'inputChecklistTask', id: 9, text: { _: 'formattedText', text: 'Leche', entities: [] } },
        ],
        others_can_add_tasks: true, others_can_mark_tasks_as_done: false,
      },
    });
    expect(sent(invoke, 'sendMessage').chat_id).toBe('100');
  });

  it('un canal o un chat secreto no admiten listas', async () => {
    const canal = fixture({ invoke: vi.fn(async (query: Record<string, any>) => (query._ === 'getChat'
      ? { _: 'chat', id: '100', type: { _: 'chatTypeSupergroup', supergroup_id: '80', is_channel: true } } : { _: 'ok' })) });
    await expect(executeWebOperation(canal.context, 'checklist.send', { title: 'Lista', tasks: [{ text: 'Uno' }] })).rejects.toThrow(/canales no admiten listas/);
    expect(canal.invoke.mock.calls.some(([query]) => query._ === 'sendMessage')).toBe(false);
    const secreto = fixture({ invoke: vi.fn(async (query: Record<string, any>) => (query._ === 'getChat'
      ? { _: 'chat', id: '100', type: { _: 'chatTypeSecret' } } : { _: 'ok' })) });
    await expect(executeWebOperation(secreto.context, 'checklist.send', { title: 'Lista', tasks: [{ text: 'Uno' }] })).rejects.toThrow(/secretos no admiten listas/);
  });

  it('una lista sin título, sin tareas o con una tarea vacía no se envía', async () => {
    const { context, invoke } = fixture();
    await expect(executeWebOperation(context, 'checklist.send', { title: '   ', tasks: [{ text: 'Uno' }] })).rejects.toThrow(/Escribe un título para la lista/);
    await expect(executeWebOperation(context, 'checklist.send', { title: 'Lista', tasks: [] })).rejects.toThrow(/entre 1 y 100 tareas/);
    await expect(executeWebOperation(context, 'checklist.send', { title: 'Lista', tasks: [{ text: '  ' }] })).rejects.toThrow(/Cada tarea necesita texto/);
    expect(invoke.mock.calls.some(([query]) => query._ === 'sendMessage')).toBe(false);
  });

  it('añadir continúa la numeración y marcar manda los dos grupos de ids', async () => {
    const escribir = vi.fn(async (query: Record<string, any>) => (query._ === 'getMessage' ? checklistMessage() : { _: 'ok' }));
    const { context } = fixture({ invoke: escribir });
    await executeWebOperation(context, 'checklist.add', { id: '7', tasks: [{ text: 'Nueva' }] });
    expect(sent(escribir, 'addChecklistTasks')).toEqual({
      _: 'addChecklistTasks', chat_id: '100', message_id: 7,
      tasks: [{ _: 'inputChecklistTask', id: 8, text: { _: 'formattedText', text: 'Nueva', entities: [] } }],
    });
    await executeWebOperation(context, 'checklist.toggle', { id: '7', done: [3], notDone: [7] });
    expect(sent(escribir, 'markChecklistTasksAsDone')).toEqual({
      _: 'markChecklistTasksAsDone', chat_id: '100', message_id: 7, marked_as_done_task_ids: [3], marked_as_not_done_task_ids: [7],
    });
    await executeWebOperation(context, 'checklist.edit', { id: '7', title: 'Lista', tasks: [{ id: 3, text: 'Uno' }], othersCanAdd: false });
    expect(sent(escribir, 'editMessageChecklist')).toEqual({
      _: 'editMessageChecklist', chat_id: '100', message_id: 7, reply_markup: null,
      checklist: {
        _: 'inputChecklist', title: { _: 'formattedText', text: 'Lista', entities: [] },
        tasks: [{ _: 'inputChecklistTask', id: 3, text: { _: 'formattedText', text: 'Uno', entities: [] } }],
        others_can_add_tasks: false, others_can_mark_tasks_as_done: false,
      },
    });
  });

  it('nada que marcar no escribe y una tarea repetida no se acepta', async () => {
    const escribir = vi.fn(async (query: Record<string, any>) => (query._ === 'getMessage' ? checklistMessage() : { _: 'ok' }));
    const { context } = fixture({ invoke: escribir });
    expect(await executeWebOperation(context, 'checklist.toggle', { id: '7', done: [], notDone: [] })).toBe(true);
    expect(escribir.mock.calls.some(([query]) => query._ === 'markChecklistTasksAsDone')).toBe(false);
    await expect(executeWebOperation(context, 'checklist.toggle', { id: '7', done: [3, 3] })).rejects.toThrow(/Tarea no válida/);
    await expect(executeWebOperation(context, 'checklist.toggle', { id: '7', done: [0] })).rejects.toThrow(/Tarea no válida/);
    const texto = fixture();
    await expect(executeWebOperation(texto.context, 'checklist.add', { id: '7', tasks: [{ text: 'Nueva' }] })).rejects.toThrow(/ya no es una lista de tareas/);
  });
});

const GIFT_STICKER = {
  _: 'sticker', emoji: '🧸', width: 512, height: 512, format: { _: 'stickerFormatWebp' },
  sticker: { id: 900, size: 5000 }, thumbnail: { file: { id: 901, size: 800 }, format: { _: 'thumbnailFormatJpeg' }, width: 100, height: 100 },
};
const REGALO = {
  _: 'gift', id: 300, star_count: 150, default_sell_star_count: 40, upgrade_star_count: 50, upgrade_variant_count: 3,
  has_colors: true, is_premium: false, is_for_birthday: false, next_send_date: 0, publisher_chat_id: 0, sticker: GIFT_STICKER,
};
const UNICO = {
  _: 'upgradedGift', id: 'u1', regular_gift_id: '300', title: 'Oso Único', name: 'OSO-1', number: 7,
  total_upgraded_count: 100, max_upgraded_count: 500, is_premium: true, is_crafted: false, is_burned: false, publisher_chat_id: 0,
  model: { _: 'upgradedGiftModel', name: 'Corona', is_crafted: false, rarity: { _: 'upgradedGiftAttributeRarityRare' }, sticker: { ...GIFT_STICKER, sticker: { id: 960, size: 6000 } } },
  symbol: { _: 'upgradedGiftSymbol', name: 'Estrella', rarity: { _: 'upgradedGiftAttributeRarityUncommon' }, sticker: { ...GIFT_STICKER, sticker: { id: 961, size: 6000 } } },
  backdrop: {
    _: 'upgradedGiftBackdrop', id: 5, name: 'Noche', rarity: { _: 'upgradedGiftAttributeRarityPerMille', per_mille: 25 },
    colors: { _: 'upgradedGiftBackdropColors', center_color: 0x11_22_33, edge_color: 0x44_55_66, symbol_color: 0x77_88_99, text_color: 0xAA_BB_CC },
  },
};

describe('regalos de Telegram Star', () => {
  it('dice si un regalo se puede enviar con la razón de Telegram', async () => {
    const cambiar = (result: Record<string, any>) => fixture({ invoke: vi.fn(async (query: Record<string, any>) => (query._ === 'canSendGift' ? result : { _: 'ok' })) });
    const permitido = cambiar({ _: 'canSendGiftResultOk' });
    expect(await executeWebOperation(permitido.context, 'gifts.canSend', { gift: '300' })).toEqual({ allowed: true, reason: '' });
    expect(sent(permitido.invoke, 'canSendGift')).toEqual({ _: 'canSendGift', gift_id: '300' });
    expect(await executeWebOperation(cambiar({ _: 'canSendGiftResultFail', reason: { text: 'Espera un poco' } }).context, 'gifts.canSend', { gift: '300' }))
      .toEqual({ allowed: false, reason: 'Espera un poco' });
    expect(await executeWebOperation(cambiar({ _: 'ok' }).context, 'gifts.canSend', { gift: '300' }))
      .toEqual({ allowed: false, reason: 'Telegram no permite enviar este regalo ahora.' });
  });

  it('el catálogo traduce las tarifas y publica los stickers', async () => {
    const leer = vi.fn(async (query: Record<string, any>) => (query._ === 'getAvailableGifts'
      ? { _: 'availableGifts', gifts: [{ _: 'availableGift', gift: REGALO, resale_count: 2, min_resale_star_count: 90, title: 'Oso de terciopelo' }] } : { _: 'ok' }));
    const { context, published } = fixture({ invoke: leer });
    expect(await executeWebOperation(context, 'gifts.catalog', {})).toEqual({
      gifts: [{
        id: '300', starCount: 150, defaultSellStarCount: 40, upgradeStarCount: 50, upgradeVariantCount: 3, hasColors: true,
        isPremium: false, isForBirthday: false, nextSendDate: 0, publisherChatId: '0', resaleCount: 2, minResaleStarCount: 90,
        upgradedTitle: 'Oso de terciopelo', sticker: { id: 900, ready: false, mime: 'image/webp', kind: 'image', name: '🧸', size: 5000, width: 512, height: 512, downloadLimit: 8 * 1024 * 1024 },
      }],
    });
    expect(published.map(item => item.id)).toEqual([900]);
  });

  it('las tarifas de pago salen en la forma de la hoja de Stars', async () => {
    const leer = vi.fn(async (query: Record<string, any>) => (query._ === 'getChat'
      ? { _: 'chat', id: '300', type: { _: 'chatTypePrivate', user_id: '9' } }
      : query._ === 'getStarGiftPaymentOptions'
        ? { _: 'starPaymentOptions', options: [{ _: 'starPaymentOption', currency: 'EUR', amount: 1.5, star_count: 100, is_additional: true, store_product_id: '' }] } : { _: 'ok' }));
    const { context } = fixture({ invoke: leer });
    expect(await executeWebOperation(context, 'gifts.options', { id: '300' })).toEqual({
      options: [{ currency: 'EUR', amount: 1.5, starCount: 100, additional: true }], notice: '',
    });
    // Android reutiliza el id del chat privado; aquí se lee el usuario de verdad.
    expect(sent(leer, 'getStarGiftPaymentOptions')).toEqual({ _: 'getStarGiftPaymentOptions', user_id: 9 });
  });

  it('la vista de guardados filtra en Telegram y proyecta las dos clases de regalo', async () => {
    const leer = vi.fn(async (query: Record<string, any>) => (query._ === 'getReceivedGifts' ? {
      _: 'receivedGifts', total_count: 2, next_offset: 'siguiente', are_notifications_enabled: true,
      gifts: [
        { _: 'receivedGift', received_gift_id: 'r1', date: 1_700_000_000, is_saved: true, is_private: true, can_be_upgraded: true, can_be_deleted: true, sell_star_count: 40, sender_id: { _: 'messageSenderUser', user_id: '9' }, gift: { _: 'sentGiftRegular', gift: REGALO }, text: { text: 'Felicidades', entities: [] } },
        { _: 'receivedGift', received_gift_id: 'r2', date: 1_700_000_500, can_be_transferred: true, transfer_star_count: 250, sender_id: { _: 'messageSenderChat', chat_id: '70' }, gift: { _: 'sentGiftUpgraded', gift: UNICO } },
      ],
    } : query._ === 'getUser' ? { _: 'user', id: '9', first_name: 'Ana', last_name: 'Pérez' } : query._ === 'getChat' ? { _: 'chat', id: '70', title: 'Avisos' } : { _: 'ok' }));
    const { context, published } = fixture({ invoke: leer });
    const page = await executeWebOperation(context, 'gifts.received', { view: 'saved', limit: 40, offset: '', sort: true }) as Record<string, any>;
    expect(sent(leer, 'getReceivedGifts')).toEqual({ _: 'getReceivedGifts', owner_id: { _: 'messageSenderUser', user_id: 9 }, offset: '', limit: 40, sort_by_price: true, exclude_unsaved: true });
    expect(page).toMatchObject({ total: 2, offset: 'siguiente', notifications: true });
    expect(page.gifts[0]).toMatchObject({ id: 'r1', date: 1_700_000_000, saved: true, private: true, canUpgrade: true, sellStarCount: 40, sender: 'Ana Pérez', senderId: '9', text: 'Felicidades', kind: 'regular', giftId: '300', starCount: 150, upgradeStarCount: 50, sticker: { id: 900 } });
    expect(page.gifts[1]).toMatchObject({ kind: 'upgraded', sender: 'Avisos', senderId: '70', canTransfer: true, transferStarCount: 250, unique: {
      title: 'Oso Único', name: 'OSO-1', number: 7, isPremium: true,
      model: { name: 'Corona', rarity: 'rare', perMille: 0, crafted: false },
      symbol: { name: 'Estrella', rarity: 'uncommon', perMille: 0 },
      backdrop: { id: 5, name: 'Noche', rarity: 'common', perMille: 25, colors: { center: '#112233', edge: '#445566', symbol: '#778899', text: '#AABBCC' } },
      sticker: { id: 960 },
    } });
    expect(page.gifts[1].sticker).toBeUndefined();
    expect(published.map(item => item.id)).toEqual([900, 960]);
  });

  it('una vista inventada o una página fuera de techo no consulta Telegram', async () => {
    const leer = vi.fn(async () => ({ _: 'ok' }));
    const { context } = fixture({ invoke: leer });
    await expect(executeWebOperation(context, 'gifts.received', { view: 'recibidos' })).rejects.toThrow(/Ese filtro de regalos no existe en Telegram/);
    await expect(executeWebOperation(context, 'gifts.received', { limit: 200 })).rejects.toThrow(/Elige entre 1 y 100 regalos por página/);
    await expect(executeWebOperation(context, 'gifts.received', { limit: 'muchos' })).rejects.toThrow(/Elige entre 1 y 100/);
    expect(leer.mock.calls).toHaveLength(0);
  });

  it('fijar y guardar hablan con el dueño correcto', async () => {
    const { context, invoke } = fixture();
    expect(await executeWebOperation(context, 'gifts.pin', { ids: ['r1', 'r1', 'r2'] })).toBe(true);
    expect(sent(invoke, 'setPinnedGifts')).toEqual({ _: 'setPinnedGifts', owner_id: { _: 'messageSenderUser', user_id: 9 }, received_gift_ids: ['r1', 'r2'] });
    await executeWebOperation(context, 'gifts.save', { id: 'r3', value: true });
    expect(sent(invoke, 'toggleGiftIsSaved')).toEqual({ _: 'toggleGiftIsSaved', received_gift_id: 'r3', is_saved: true });
    // Con chat indicado solo un canal guarda regalos.
    await expect(executeWebOperation(context, 'gifts.pin', { id: '100', ids: ['r1'] })).rejects.toThrow(/Solo tu cuenta y tus canales guardan regalos/);
    await expect(executeWebOperation(context, 'gifts.save', { id: 'rr/' })).rejects.toThrow(/Identificador de regalo no válido/);
    await expect(executeWebOperation(context, 'gifts.pin', { ids: [] })).rejects.toThrow(/Elige entre 1 y 64 regalos/);
  });

  it('un regalo se envía a una persona o a un canal y solo si Telegram lo ofrece', async () => {
    const enviar = vi.fn(async (query: Record<string, any>) => (query._ === 'getChat'
      ? { _: 'chat', id: '300', type: { _: 'chatTypePrivate', user_id: '9' } }
      : query._ === 'getAvailableGifts' ? { _: 'availableGifts', gifts: [{ _: 'availableGift', gift: REGALO }] } : { _: 'ok' }));
    const { context } = fixture({ invoke: enviar });
    expect(await executeWebOperation(context, 'gifts.send', { gift: '300', id: '300', text: '  Felicidades  ', private: true, upgrade: false })).toBe(true);
    expect(sent(enviar, 'sendGift')).toEqual({
      _: 'sendGift', gift_id: 300, owner_id: { _: 'messageSenderUser', user_id: 9 },
      text: { _: 'formattedText', text: 'Felicidades', entities: [] }, is_private: true, pay_for_upgrade: false,
    });
    const fuera = fixture({ invoke: vi.fn(async (query: Record<string, any>) => (query._ === 'getChat'
      ? { _: 'chat', id: '300', type: { _: 'chatTypeBasicGroup', basic_group_id: '60' } } : { _: 'ok' })) });
    await expect(executeWebOperation(fuera.context, 'gifts.send', { gift: '300', id: '300' })).rejects.toThrow(/a una persona o a un canal/);
    const sinCatalogo = fixture({ invoke: vi.fn(async (query: Record<string, any>) => (query._ === 'getChat'
      ? { _: 'chat', id: '300', type: { _: 'chatTypePrivate', user_id: '9' } } : { _: 'ok' })) });
    await expect(executeWebOperation(sinCatalogo.context, 'gifts.send', { gift: '300', id: '300' })).rejects.toThrow(/ya no ofrece ese regalo/);
    expect(sinCatalogo.invoke.mock.calls.some(([query]) => query._ === 'sendGift')).toBe(false);
    await expect(executeWebOperation(context, 'gifts.send', { gift: '300', id: '300', text: 'x'.repeat(501) })).rejects.toThrow(/no puede superar 500 caracteres/);
  });

  it('vender y borrar solo actúan sobre un regalo que Telegram tasó', async () => {
    const tasado = fixture({ invoke: vi.fn(async (query: Record<string, any>) => (query._ === 'getReceivedGift'
      ? { _: 'receivedGift', received_gift_id: 'r1', sell_star_count: 40 } : { _: 'ok' })) });
    expect(await executeWebOperation(tasado.context, 'gifts.sell', { id: 'r1' })).toBe(true);
    expect(sent(tasado.invoke, 'sellGift')).toEqual({ _: 'sellGift', business_connection_id: '', received_gift_id: 'r1' });
    const sinPrecio = fixture({ invoke: vi.fn(async (query: Record<string, any>) => (query._ === 'getReceivedGift'
      ? { _: 'receivedGift', received_gift_id: 'r1', sell_star_count: 0 } : { _: 'ok' })) });
    await expect(executeWebOperation(sinPrecio.context, 'gifts.sell', { id: 'r1' })).rejects.toThrow(/no puede cambiarse por Stars/);
    expect(sinPrecio.invoke.mock.calls.some(([query]) => query._ === 'sellGift')).toBe(false);
    const borrar = fixture();
    expect(await executeWebOperation(borrar.context, 'gifts.delete', { id: 'r1' })).toBe(true);
    expect(sent(borrar.invoke, 'deleteGift')).toEqual({ _: 'deleteGift', business_connection_id: '', received_gift_id: 'r1' });
  });

  it('mejorar paga lo que falta y devuelve el regalo único', async () => {
    const leer = vi.fn(async (query: Record<string, any>) => (query._ === 'getReceivedGift'
      ? { _: 'receivedGift', received_gift_id: 'r1', can_be_upgraded: true, gift: { _: 'sentGiftRegular', gift: REGALO } }
      : query._ === 'upgradeGift' ? { _: 'upgradeGiftResult', received_gift_id: 'r9', is_saved: true, can_be_transferred: true, transfer_star_count: 100, gift: UNICO } : { _: 'ok' }));
    const { context } = fixture({ invoke: leer });
    const mejorado = await executeWebOperation(context, 'gifts.upgrade', { id: 'r1', keepOriginal: true }) as Record<string, any>;
    expect(sent(leer, 'upgradeGift')).toEqual({ _: 'upgradeGift', business_connection_id: '', received_gift_id: 'r1', keep_original_details: true, star_count: 50 });
    expect(mejorado).toMatchObject({ id: 'r9', saved: true, canTransfer: true, transferStarCount: 100, unique: { title: 'Oso Único', sticker: { id: 960 } } });
    // Un regalo ya mejorado no vuelve a mejorarse, y Telegram puede negarlo.
    const unico = fixture({ invoke: vi.fn(async (query: Record<string, any>) => (query._ === 'getReceivedGift'
      ? { _: 'receivedGift', received_gift_id: 'r2', can_be_upgraded: true, gift: { _: 'sentGiftUpgraded', gift: UNICO } } : { _: 'ok' })) });
    await expect(executeWebOperation(unico.context, 'gifts.upgrade', { id: 'r2' })).rejects.toThrow(/ya está mejorado/);
    const negado = fixture({ invoke: vi.fn(async (query: Record<string, any>) => (query._ === 'getReceivedGift'
      ? { _: 'receivedGift', received_gift_id: 'r1', can_be_upgraded: false, gift: { _: 'sentGiftRegular', gift: REGALO } } : { _: 'ok' })) });
    await expect(executeWebOperation(negado.context, 'gifts.upgrade', { id: 'r1' })).rejects.toThrow(/no permite mejorar este regalo/);
    expect(negado.invoke.mock.calls.some(([query]) => query._ === 'upgradeGift')).toBe(false);
  });

  it('transferir respeta el plazo y el precio de Telegram', async () => {
    const futuro = Math.floor(Date.now() / 1000) + 86_400;
    const listo = vi.fn(async (query: Record<string, any>) => (query._ === 'getChat'
      ? { _: 'chat', id: '300', type: { _: 'chatTypePrivate', user_id: '9' } }
      : query._ === 'getReceivedGift' ? { _: 'receivedGift', received_gift_id: 'r1', can_be_transferred: true, next_transfer_date: 0, transfer_star_count: 250 } : { _: 'ok' }));
    const { context } = fixture({ invoke: listo });
    expect(await executeWebOperation(context, 'gifts.transfer', { id: 'r1', to: '300' })).toBe(true);
    expect(sent(listo, 'transferGift')).toEqual({ _: 'transferGift', business_connection_id: '', received_gift_id: 'r1', new_owner_id: { _: 'messageSenderUser', user_id: 9 }, star_count: 250 });
    const pronto = fixture({ invoke: vi.fn(async (query: Record<string, any>) => (query._ === 'getChat'
      ? { _: 'chat', id: '300', type: { _: 'chatTypePrivate', user_id: '9' } }
      : query._ === 'getReceivedGift' ? { _: 'receivedGift', received_gift_id: 'r1', can_be_transferred: true, next_transfer_date: futuro } : { _: 'ok' })) });
    await expect(executeWebOperation(pronto.context, 'gifts.transfer', { id: 'r1', to: '300' })).rejects.toThrow(/Telegram permitirá transferir este regalo el /);
    const normal = fixture({ invoke: vi.fn(async (query: Record<string, any>) => (query._ === 'getChat'
      ? { _: 'chat', id: '300', type: { _: 'chatTypePrivate', user_id: '9' } }
      : query._ === 'getReceivedGift' ? { _: 'receivedGift', received_gift_id: 'r1', can_be_transferred: false } : { _: 'ok' })) });
    await expect(executeWebOperation(normal.context, 'gifts.transfer', { id: 'r1', to: '300' })).rejects.toThrow(/solo las versiones mejoradas cambian de dueño/);
    expect(normal.invoke.mock.calls.some(([query]) => query._ === 'transferGift')).toBe(false);
  });

  it('la vista previa de la mejora enumera modelos, símbolos y precios', async () => {
    const leer = vi.fn(async (query: Record<string, any>) => (query._ === 'getGiftUpgradePreview' ? {
      _: 'giftUpgradePreview',
      models: [UNICO.model], symbols: [UNICO.symbol], backdrops: [UNICO.backdrop],
      prices: [{ _: 'giftUpgradePrice', date: 1_700_000_000, star_count: 50 }], next_prices: [],
    } : { _: 'ok' }));
    const { context, published } = fixture({ invoke: leer });
    expect(await executeWebOperation(context, 'gifts.upgrade.preview', { gift: '300' })).toEqual({
      models: [{ name: 'Corona', rarity: 'rare', perMille: 0, crafted: false, sticker: { id: 960, ready: false, mime: 'image/webp', kind: 'image', name: '🧸', size: 6000, width: 512, height: 512, downloadLimit: 8 * 1024 * 1024 } }],
      symbols: [{ name: 'Estrella', rarity: 'uncommon', perMille: 0, sticker: { id: 961, ready: false, mime: 'image/webp', kind: 'image', name: '🧸', size: 6000, width: 512, height: 512, downloadLimit: 8 * 1024 * 1024 } }],
      backdrops: [{ id: 5, name: 'Noche', rarity: 'common', perMille: 25, colors: { center: '#112233', edge: '#445566', symbol: '#778899', text: '#AABBCC' } }],
      prices: [{ date: 1_700_000_000, starCount: 50 }], nextPrices: [],
    });
    expect(sent(leer, 'getGiftUpgradePreview')).toEqual({ _: 'getGiftUpgradePreview', regular_gift_id: '300' });
    expect(published.map(item => item.id)).toEqual([960, 961]);
  });
});

describe('identidad con la que se escribe', () => {
  /** `chatAvailableMessageSenders`: la propia cuenta, un canal libre y un canal que pide Premium. */
  const disponibles = (target: Record<string, any>) => vi.fn(async (query: Record<string, any>) => {
    if (query._ === 'getChat') return String(query.chat_id) === String(target.id) ? target : { _: 'chat', id: String(query.chat_id), title: `Canal ${query.chat_id}` };
    if (query._ === 'getChatAvailableMessageSenders') return {
      _: 'chatMessageSenders', senders: [
        { _: 'chatMessageSender', sender: { _: 'messageSenderUser', user_id: '9' }, needs_premium: false },
        { _: 'chatMessageSender', sender: { _: 'messageSenderChat', chat_id: '70' }, needs_premium: false },
        { _: 'chatMessageSender', sender: { _: 'messageSenderChat', chat_id: '71' }, needs_premium: true },
      ],
    };
    if (query._ === 'getUser') return { _: 'user', id: '9', first_name: 'Ana', last_name: 'Pérez' };
    return { _: 'ok' };
  });

  it('Telegram cierra la pantalla cuando el chat no elige remitente', async () => {
    const { context, invoke } = fixture();
    expect(await executeWebOperation(context, 'chat.senders.get', { id: '100' })).toEqual({ canChoose: false, senders: [] });
    expect(invoke.mock.calls.some(([query]) => query._ === 'getChatAvailableMessageSenders')).toBe(false);
  });

  it('la lista marca cuál está activo y respeta el chat que llega', async () => {
    const leer = disponibles({ _: 'chat', id: '555', message_sender_id: { _: 'messageSenderChat', chat_id: '71' } });
    const { context } = fixture({ invoke: leer });
    expect(await executeWebOperation(context, 'chat.senders.get', { id: '555' })).toEqual({
      canChoose: true,
      senders: [
        { kind: 'user', id: '9', name: 'Ana Pérez', premium: false },
        { kind: 'chat', id: '70', name: 'Canal 70', premium: false },
        { kind: 'chat', id: '71', name: 'Canal 71', premium: true },
      ],
      current: { kind: 'chat', id: '71', name: 'Canal 71', premium: true },
    });
    expect(leer.mock.calls[0][0]).toEqual({ _: 'getChat', chat_id: '555' });
    expect(sent(leer, 'getChatAvailableMessageSenders')).toEqual({ _: 'getChatAvailableMessageSenders', chat_id: '555' });
  });

  it('solo se elige una identidad que Telegram ofreció', async () => {
    const cambiar = disponibles({ _: 'chat', id: '555', message_sender_id: { _: 'messageSenderChat', chat_id: '71' } });
    const { context } = fixture({ invoke: cambiar });
    expect(await executeWebOperation(context, 'chat.senders.set', { id: '555', kind: 'chat', senderId: '70' })).toBe(true);
    expect(sent(cambiar, 'setChatMessageSender')).toEqual({ _: 'setChatMessageSender', chat_id: '555', message_sender_id: { _: 'messageSenderChat', chat_id: '70' } });
    expect(context.refreshChat).toHaveBeenCalledWith('555');
    // Ya está elegida: no se escribe otra vez.
    const igual = disponibles({ _: 'chat', id: '555', message_sender_id: { _: 'messageSenderChat', chat_id: '70' } });
    expect(await executeWebOperation(fixture({ invoke: igual }).context, 'chat.senders.set', { id: '555', kind: 'chat', senderId: '70' })).toBe(true);
    expect(igual.mock.calls.some(([query]) => query._ === 'setChatMessageSender')).toBe(false);
    await expect(executeWebOperation(context, 'chat.senders.set', { id: '555', kind: 'chat', senderId: '71' })).rejects.toThrow(/requiere Premium para escribir con ese canal/);
    await expect(executeWebOperation(context, 'chat.senders.set', { id: '555', kind: 'chat', senderId: '99' })).rejects.toThrow(/no ofrece esa identidad/);
    await expect(executeWebOperation(context, 'chat.senders.set', { id: '555', kind: 'user', senderId: '11' })).rejects.toThrow(/no ofrece esa identidad/);
    await expect(executeWebOperation(context, 'chat.senders.set', { id: '555', kind: 'bot', senderId: '71' })).rejects.toThrow(/no ofrece esa identidad/);
    const cerrado = fixture();
    await expect(executeWebOperation(cerrado.context, 'chat.senders.set', { id: '100', kind: 'chat', senderId: '70' })).rejects.toThrow(/no permite cambiar el remitente/);
  });
});

describe('los paneles leen el chat que reciben', () => {
  it('un panel abierto desde otra ficha no usa la conversación activa', async () => {
    const mirar = vi.fn(async (query: Record<string, any>) => (query._ === 'getForumTopics' ? { _: 'forumTopics', topics: [] } : query._ === 'getSupergroup' ? { _: 'supergroup', id: '55', is_forum: true } : { _: 'ok' }));
    const { context } = fixture({ invoke: mirar, chatOf: async (chatId: string) => ({ _: 'chat', id: chatId, type: { _: 'chatTypeSupergroup', supergroup_id: '55' } }) });
    await executeWebOperation(context, 'forum.topics', { id: '555', limit: 50 });
    expect(sent(mirar, 'getForumTopics').chat_id).toBe('555');
    const seguridad = fixture();
    await executeWebOperation(seguridad.context, 'chat.safety', { id: '555' });
    expect(sent(seguridad.invoke, 'getChat')).toEqual({ _: 'getChat', chat_id: '555' });
    const relacionados = fixture({ invoke: vi.fn(async (query: Record<string, any>) => (query._ === 'getChat'
      ? { _: 'chat', id: '555', type: { _: 'chatTypeSupergroup', supergroup_id: '80' } } : { _: 'ok' })) });
    await executeWebOperation(relacionados.context, 'profile.related', { id: '555' });
    expect(sent(relacionados.invoke, 'getSupergroupMembers')).toMatchObject({ supergroup_id: '80', offset: 0, limit: 30 });
  });

  it('un mensaje sí pertenece a la conversación abierta', async () => {
    const escribir = vi.fn(async (query: Record<string, any>) => (query._ === 'getMessage' ? checklistMessage([{ id: 1 }]) : { _: 'ok' }));
    const { context } = fixture({ invoke: escribir });
    expect(await executeWebOperation(context, 'checklist.toggle', { id: '7', done: [1] })).toBe(true);
    expect(sent(escribir, 'getMessage')).toEqual({ _: 'getMessage', chat_id: '100', message_id: 7 });
    expect(sent(escribir, 'markChecklistTasksAsDone').chat_id).toBe('100');
  });
});

/** `messagePoll` con las opciones que Telegram devuelve tras el último voto. */
const pollMessage = (over: Record<string, any> = {}) => ({
  _: 'message', id: 7, chat_id: '100',
  content: {
    _: 'messagePoll', poll: {
      id: '55', question: { text: '¿Comida?' }, total_voter_count: 8, can_get_voters: true, can_see_results: true,
      type: { _: 'pollTypeRegular' }, options: [{ text: { text: 'Pizza' } }, { text: { text: 'Sushi' } }], ...over,
    },
  },
});

describe('votar, cerrar y consultar una encuesta', () => {
  it('el voto va a las opciones elegidas de un mensaje que sí es encuesta', async () => {
    const escribir = vi.fn(async (query: Record<string, any>) => (query._ === 'getMessage' ? pollMessage() : { _: 'ok' }));
    const { context } = fixture({ invoke: escribir });
    expect(await executeWebOperation(context, 'poll.answer', { id: '7', options: [0, 2] })).toBe(true);
    expect(sent(escribir, 'setPollAnswer')).toEqual({ _: 'setPollAnswer', chat_id: '100', message_id: 7, option_ids: [0, 2] });
    expect(context.refreshHistory).toHaveBeenCalled();
    // Una repetición no se manda dos veces y el orden no importa: Telegram compara el conjunto.
    expect(await executeWebOperation(context, 'poll.answer', { id: '7', options: [1, 1] })).toBe(true);
    expect(sent(escribir, 'setPollAnswer').option_ids).toEqual([1]);
  });

  it('nada de votar fuera de una encuesta ni sin opciones', async () => {
    const escribir = vi.fn(async (query: Record<string, any>) => (query._ === 'getMessage' ? pollMessage() : { _: 'ok' }));
    const { context } = fixture({ invoke: escribir });
    await expect(executeWebOperation(context, 'poll.answer', { id: '7', options: [] })).rejects.toThrow(/entre 1 y 12 opciones/);
    await expect(executeWebOperation(context, 'poll.answer', { id: '7', options: Array.from({ length: 13 }, (_, index) => index) })).rejects.toThrow(/entre 1 y 12 opciones/);
    await expect(executeWebOperation(context, 'poll.answer', { id: '7', options: [-1] })).rejects.toThrow(/esa opción/i);
    await expect(executeWebOperation(context, 'poll.answer', { id: '7', options: ['0'] })).rejects.toThrow(/esa opción/i);
    expect(escribir.mock.calls.filter(([query]) => query._ === 'setPollAnswer')).toHaveLength(0);
    // El fixture por defecto responde un `messageText`: votar ahí se rehúsa antes de escribir.
    const texto = fixture();
    await expect(executeWebOperation(texto.context, 'poll.answer', { id: '7', options: [0] })).rejects.toThrow(/no contiene una encuesta/);
    expect(sent(texto.invoke, 'getMessage')).toEqual({ _: 'getMessage', chat_id: '100', message_id: 7 });
    expect(texto.invoke.mock.calls.some(([query]) => query._ === 'setPollAnswer')).toBe(false);
  });

  it('cerrar pide permiso a Telegram antes de tocar la encuesta', async () => {
    const editable = vi.fn(async (query: Record<string, any>) => (query._ === 'getMessage'
      ? pollMessage()
      : query._ === 'getMessageProperties' ? { can_be_edited: true } : { _: 'ok' }));
    const { context } = fixture({ invoke: editable });
    expect(await executeWebOperation(context, 'poll.stop', { id: '7' })).toBe(true);
    expect(sent(editable, 'getMessageProperties')).toEqual({ _: 'getMessageProperties', chat_id: '100', message_id: 7 });
    expect(sent(editable, 'stopPoll')).toEqual({ _: 'stopPoll', chat_id: '100', message_id: 7, reply_markup: null });

    const ajena = vi.fn(async (query: Record<string, any>) => {
      if (query._ === 'getMessage') return pollMessage();
      if (query._ === 'getMessageProperties') return { can_be_edited: false };
      return { _: 'ok' };
    });
    const cerrado = fixture({ invoke: ajena });
    await expect(executeWebOperation(cerrado.context, 'poll.stop', { id: '7' })).rejects.toThrow(/no permite cerrar esta encuesta/);
    expect(ajena.mock.calls.some(([query]) => query._ === 'stopPoll')).toBe(false);
    const texto = fixture();
    await expect(executeWebOperation(texto.context, 'poll.stop', { id: '7' })).rejects.toThrow(/no contiene una encuesta/);
    expect(texto.invoke.mock.calls.some(([query]) => query._ === 'getMessageProperties')).toBe(false);
  });

  it('los votantes salen con nombre y fecha, no con el id de Telegram', async () => {
    const leer = vi.fn(async (query: Record<string, any>) => {
      if (query._ === 'getMessage') return pollMessage();
      if (query._ === 'getPollVoters') return {
        _: 'pollVoters', total_count: 3, voters: [
          { voter_id: { _: 'messageSenderUser', user_id: '9' }, date: 1_700_000_100 },
          { voter_id: { _: 'messageSenderChat', chat_id: '555' }, date: 1_700_000_200 },
          { voter_id: { _: 'messageSenderUser', user_id: '77' }, date: 1_700_000_300 },
        ],
      };
      if (query._ === 'getUser') {
        if (String(query.user_id) === '9') return { _: 'user', id: '9', first_name: 'Ana', last_name: 'Pérez' };
        return { _: 'ok' };
      }
      if (query._ === 'getChat') {
        if (String(query.chat_id) === '555') return { _: 'chat', id: '555', title: 'Noticias', type: { _: 'chatTypeSupergroup', supergroup_id: '80' } };
        return { _: 'chat', id: '100', title: 'Ana', type: { _: 'chatTypePrivate', user_id: '9' } };
      }
      return { _: 'ok' };
    });
    const { context } = fixture({ invoke: leer });
    expect(await executeWebOperation(context, 'poll.voters', { id: '7', option: 1, limit: 50 })).toEqual({
      total: 3,
      items: [
        { name: 'Ana Pérez', date: 1_700_000_100 },
        { name: 'Noticias', date: 1_700_000_200 },
        { name: 'Usuario de Telegram', date: 1_700_000_300 },
      ],
    });
    expect(sent(leer, 'getPollVoters')).toEqual({ _: 'getPollVoters', chat_id: '100', message_id: 7, option_id: 1, offset: 0, limit: 50 });
    // `option` se elige siempre: sin él no hay a qué opción se mira.
    await expect(executeWebOperation(context, 'poll.voters', { id: '7' })).rejects.toThrow(/no son válidos/);
    await expect(executeWebOperation(context, 'poll.voters', { id: '7', option: -1 })).rejects.toThrow(/no son válidos/);
    const texto = fixture();
    await expect(executeWebOperation(texto.context, 'poll.voters', { id: '7', option: 0 })).rejects.toThrow(/no contiene una encuesta/);
    expect(texto.invoke.mock.calls.some(([query]) => query._ === 'getPollVoters')).toBe(false);
  });

  it('una encuesta sin votantes devuelve la lista vacía', async () => {
    const leer = vi.fn(async (query: Record<string, any>) => (query._ === 'getMessage'
      ? pollMessage({ is_closed: true })
      : { _: 'ok' }));
    const { context } = fixture({ invoke: leer });
    expect(await executeWebOperation(context, 'poll.voters', { id: '7', option: 0 })).toEqual({ total: 0, items: [] });
  });
});


/** `chatPermissions` con las banderas que la hoja de permisos lee. */
const permissions = (over: Record<string, any> = {}) => ({
  _: 'chatPermissions', can_send_basic_messages: true, can_send_audios: true, can_send_documents: true,
  can_send_photos: true, can_send_videos: true, can_send_video_notes: false, can_send_voice_notes: false,
  can_send_polls: true, can_send_other_messages: false, can_add_link_previews: true, can_react_to_messages: true,
  can_edit_tag: false, can_change_info: false, can_invite_users: true, can_pin_messages: true, can_create_topics: false, ...over,
});

/** `chatAdministratorRights` con todo lo que un foro o un canal puede delegar; las historias se niegan. */
const adminRights = (over: Record<string, any> = {}) => ({
  _: 'chatAdministratorRights', can_manage_chat: true, can_change_info: true, can_post_messages: true,
  can_edit_messages: true, can_delete_messages: true, can_invite_users: true, can_restrict_members: true,
  can_pin_messages: true, can_manage_topics: true, can_promote_members: true, can_manage_video_chats: true,
  can_manage_direct_messages: true, can_manage_tags: true, can_send_welcome_messages: true,
  can_post_stories: false, can_edit_stories: false, can_delete_stories: false, is_anonymous: false, ...over,
});

/** Las dieciséis casillas de la hoja de administración, todas desmarcadas salvo las que el test pida. */
const rightsForm = (over: Record<string, boolean> = {}) => Object.fromEntries([
  'canChangeInfo', 'canPostMessages', 'canEditMessages', 'canDeleteMessages', 'canInviteUsers', 'canRestrictMembers',
  'canPinMessages', 'canManageTopics', 'canPromoteMembers', 'canManageVideoChats', 'canPostStories', 'canEditStories',
  'canDeleteStories', 'canManageDirectMessages', 'canManageTags', 'canSendWelcomeMessages',
].map(field => [field, over[field] === true]));

/** La cuenta propia, administradora del grupo y con los derechos que la hoja necesita. */
const selfAdmin = (rights: Record<string, any> = {}) => ({
  _: 'chatMember', member_id: { _: 'messageSenderUser', user_id: '9' },
  status: { _: 'chatMemberStatusAdministrator', can_be_edited: false, rights: adminRights(rights) },
});

const memberRow = (userId: string, status: Record<string, any>, over: Record<string, any> = {}) => ({
  _: 'chatMember', member_id: { _: 'messageSenderUser', user_id: userId },
  tag: '', inviter_user_id: 0, joined_chat_date: 1_700_000_000, status, ...over,
});

/** Persona cruda, con su nombre y su @ escritos por Telegram. */
const person = (userId: string, first: string, over: Record<string, any> = {}) => ({
  _: 'user', id: userId, first_name: first, last_name: '',
  usernames: { editable_username: '', active_usernames: [`${first.toLowerCase()}x`] }, type: { _: 'userTypeRegular' }, ...over,
});

const bot = (userId: string, over: Record<string, any> = {}) => ({
  _: 'user', id: userId, first_name: 'Bot', last_name: '', usernames: { editable_username: `bot${userId}`, active_usernames: [] },
  type: { _: 'userTypeBot', can_be_edited: true, can_join_groups: true, ...over },
});

const groupChat = (over: Record<string, any> = {}) => ({
  _: 'chat', id: '200', title: 'Comunidad', type: { _: 'chatTypeSupergroup', supergroup_id: '30', is_channel: false },
  permissions: permissions(), ...over,
});

const BASIC_CHAT = { _: 'chat', id: '200', title: 'Grupo', type: { _: 'chatTypeBasicGroup', basic_group_id: '30' } };
const PRIVATE_CHAT = { _: 'chat', id: '200', title: 'Ana', type: { _: 'chatTypePrivate', user_id: '9' } };
const NO_RIGHTS = { _: 'chatMember', member_id: { _: 'messageSenderUser', user_id: '9' }, status: { _: 'chatMemberStatusMember' } };
const READER = { _: 'chatMember', member_id: { _: 'messageSenderUser', user_id: '9' }, status: { _: 'chatMemberStatusAdministrator', can_be_edited: false, rights: adminRights({ can_restrict_members: false }) } };

/** Comunidad con la cuenta administrando, tres filas y las escrituras que se intentan. */
function community(over: Record<string, any> = {}) {
  const writes: Record<string, any>[] = [];
  const members: Record<string, any>[] = over.members ?? [
    memberRow('21', { _: 'chatMemberStatusMember' }),
    memberRow('22', { _: 'chatMemberStatusAdministrator', can_be_edited: true, rights: adminRights({ can_change_info: false }) }),
    memberRow('23', { _: 'chatMemberStatusBanned', banned_until_date: 0 }),
  ];
  const users: Record<string, any> = {
    '9': person('9', 'Ana'), '21': person('21', 'Bruno'), '22': person('22', 'Cara'), '23': person('23', 'Damián'),
    ...(over.users ?? {}),
  };
  const leer = vi.fn(async (query: Record<string, any>) => {
    switch (query._) {
      case 'getChat': return over.chat ?? groupChat();
      case 'getSupergroup': return over.supergroup ?? { _: 'supergroup', id: '30', is_channel: false, is_forum: false, member_count: 40 };
      case 'getBasicGroup': return over.basicGroup ?? { _: 'basicGroup', id: '30', member_count: 4, upgraded_to_supergroup_id: 0, status: { _: 'chatMemberStatusCreator', is_member: true } };
      case 'getBasicGroupFullInfo': return over.basicFull ?? {
        _: 'basicGroupFullInfo', creator_user_id: 9,
        members: [
          memberRow('21', { _: 'chatMemberStatusMember' }),
          memberRow('23', { _: 'chatMemberStatusLeft' }, { inviter_user_id: 21 }),
          memberRow('22', { _: 'chatMemberStatusAdministrator', can_be_edited: false, rights: adminRights() }),
          memberRow('9', { _: 'chatMemberStatusCreator', is_member: true }, { joined_chat_date: 1_600_000_000 }),
        ],
      };
      case 'getChatMember': return String(query.member_id?.user_id) === '9'
        ? (over.actor ?? selfAdmin())
        : (members.find(row => String(row.member_id.user_id) === String(query.member_id?.user_id)) ?? memberRow(String(query.member_id?.user_id), { _: 'chatMemberStatusLeft' }));
      case 'getUser': return users[String(query.user_id)] ?? { _: 'user', id: String(query.user_id), first_name: '', last_name: '', type: { _: 'userTypeRegular' } };
      case 'getSupergroupMembers': case 'searchChatMembers': return over.list ?? { _: 'chatMembers', members, total_count: 40 };
      case 'getOwnedBots': return over.owned ?? { _: 'users', user_ids: [] };
      case 'getUserFullInfo': return over.full ?? { _: 'userFullInfo' };
      default:
        writes.push(query);
        return query._ === 'addChatMember' ? (over.addResult ?? { _: 'ok' }) : { _: 'ok' };
    }
  });
  const { context } = fixture({ invoke: leer, userOf: async (userId: string) => users[userId] });
  return { context, leer, writes, users };
}

/**
 * `executeWebOperation` devuelve `unknown` porque cada brazo habla su propio DTO; las pruebas de esta hoja
 * leen ese DTO con las claves de contrato, que es exactamente lo que el cliente va a recibir.
 */
const op = async (context: Record<string, any>, method: string, params: Record<string, any> = {}): Promise<Record<string, any>> =>
  await executeWebOperation(context as never, method, params) as Record<string, any>;

describe('la lista de miembros de una comunidad', () => {
  it('pinta nombre, estado y lo que esta cuenta puede hacer con cada fila', async () => {
    const { context } = community();
    const rows = await op(context, 'groups.members', { id: '200' });
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({ id: '21', name: 'Bruno', status: 'Miembro', canBan: true, canRestrict: true, canPromote: true, canUnban: false, bot: false, until: 0 });
    expect(rows[0].currentRights).toBeUndefined();
    expect(rows[0].adminRights).toMatchObject({ canChangeInfo: true, canPostMessages: false, canManageTopics: false, canManageTags: true });
    expect(rows[1]).toMatchObject({ id: '22', status: 'Administrador', admin: true, canDemote: true, canEditRights: true, canPromote: false });
    expect(rows[1].currentRights).toMatchObject({ canChangeInfo: false, canInviteUsers: true, canPostStories: false });
    expect(rows[2]).toMatchObject({ id: '23', status: 'Baneado', banned: true, canUnban: true, canBan: false });
  });

  it('la fila sin nombre sigue teniendo a quién expulsar', async () => {
    const { context } = community({ users: { '21': undefined } });
    const rows = await op(context, 'groups.members', { id: '200' });
    expect(rows[0]).toMatchObject({ id: '21', name: 'Usuario de Telegram', canBan: true });
  });

  it('sin restringir ni promover no hay lista que abrir', async () => {
    const { context } = community({ actor: NO_RIGHTS });
    await expect(op(context, 'groups.members', { id: '200' })).rejects.toThrow('Telegram no concede a esta cuenta permisos para administrar miembros.');
  });

  it('un privado no se administra y un filtro raro no se inventa', async () => {
    const privado = community({ chat: PRIVATE_CHAT });
    await expect(op(privado.context, 'groups.members', { id: '200' })).rejects.toThrow('La administración solo está disponible en supergrupos y canales.');
    const { context } = community();
    await expect(op(context, 'groups.members.page', { id: '200', filter: 'mencionados' })).rejects.toThrow('Filtro de miembros no válido.');
  });

  it('la página avanza el despaze y una búsqueda no promete más', async () => {
    const { context, leer } = community({ list: { _: 'chatMembers', members: [memberRow('21', { _: 'chatMemberStatusMember' })], total_count: 40 } });
    expect(await op(context, 'groups.members.page', { id: '200', offset: 3, limit: 1 })).toMatchObject({ nextOffset: 4, hasMore: true });
    expect(leer.mock.calls.find(([query]) => query._ === 'getSupergroupMembers')?.[0].filter).toEqual({ _: 'supergroupMembersFilterRecent' });
    expect(await op(context, 'groups.members.page', { id: '200', query: 'run' })).toMatchObject({ nextOffset: 0, hasMore: false, members: [{ id: '21' }] });
    expect(leer.mock.calls.find(([query]) => query._ === 'searchChatMembers')?.[0].filter).toEqual({ _: 'chatMembersFilterMembers' });
  });

  it('la lista entera solo la da un básico y la búsqueda tiene techo', async () => {
    const { context } = community();
    await expect(op(context, 'groups.members.basic', { id: '200' })).rejects.toThrow('La lista entera de un chat solo la da Telegram en los grupos básicos');
    const basico = community({ chat: BASIC_CHAT });
    await expect(op(basico.context, 'groups.members.basic', { id: '200', query: 'x'.repeat(81) })).rejects.toThrow('La búsqueda de miembros admite hasta 80 caracteres.');
  });

  it('la lista de un básico ordena, cuenta y dice qué se puede hacer con ella', async () => {
    const { context } = community({ chat: BASIC_CHAT });
    const roster = await op(context, 'groups.members.basic', { id: '200' });
    expect(roster.members.map((row: Record<string, any>) => row.id)).toEqual(['9', '22', '21', '23']);
    expect(roster.members[0]).toMatchObject({ name: 'Ana', status: 'Propietario', inside: true, self: true, invitedByName: '' });
    expect(roster.members[3]).toMatchObject({ name: 'Damián', status: 'Salió', inside: false, invitedBy: '21', invitedByName: 'Bruno', username: '@damiánx' });
    expect(roster).toMatchObject({ shown: 4, listed: 4, inside: 3, creator: '9', manage: true, remaining: 197 });
    expect(roster.note).toBe('Telegram devolvió 4 personas de la lista completa del grupo; 3 siguen dentro y 1 se fue o fue expulsada.');
    expect(roster.scope).toBe('En un grupo básico Telegram solo permite expulsar o invitar: no hay permisos parciales ni administración a la carta.');
  });

  it('busca en nombre y en usuario sin mover el orden de la lista', async () => {
    const { context } = community({ chat: BASIC_CHAT });
    const roster = await op(context, 'groups.members.basic', { id: '200', query: ' DAMIÁN ' });
    expect(roster.members.map((row: Record<string, any>) => row.id)).toEqual(['23']);
    expect(roster).toMatchObject({ shown: 1, listed: 4, inside: 3 });
    expect((await op(context, 'groups.members.basic', { id: '200', query: 'MIÁNX' })).members.map((row: Record<string, any>) => row.id)).toEqual(['23']);
    // La `@` es literal: la regla de Android compara con el usuario sin prefijo, que es lo que la fila pinta.
    expect((await op(context, 'groups.members.basic', { id: '200', query: '@damián' })).members).toEqual([]);
  });

  it('un básico sin creador dicho lo dice y las cifras cuadran', async () => {
    const { context } = community({ chat: BASIC_CHAT, basicFull: { _: 'basicGroupFullInfo', creator_user_id: 0, members: [memberRow('21', { _: 'chatMemberStatusLeft' })] } });
    const roster = await op(context, 'groups.members.basic', { id: '200' });
    expect(roster).toMatchObject({ shown: 1, listed: 1, inside: 0, creator: '0', manage: true });
    expect(roster.note).toBe('Telegram devolvió 1 persona de la lista completa del grupo; ninguna sigue dentro: los demás se fueron o fueron expulsados. Telegram no dice quién creó este grupo.');
  });
});

describe('sancionar a alguien de una comunidad', () => {
  it('expulsar escribe el baneo con su plazo y borra al pedido', async () => {
    const { context, writes } = community();
    expect(await op(context, 'groups.member.ban', { id: '200', userId: '21', duration: 86_400, deleteMessages: true })).toBe(true);
    const before = Math.floor(Date.now() / 1000);
    const status = writes.find(query => query._ === 'setChatMemberStatus')!.status;
    expect(status._).toBe('chatMemberStatusBanned');
    expect(status.banned_until_date).toBeGreaterThanOrEqual(before + 86_400);
    expect(status.banned_until_date).toBeLessThanOrEqual(Math.floor(Date.now() / 1000) + 86_400);
    expect(writes.some(query => query._ === 'deleteChatMessagesBySender' && query.sender_id.user_id === 21)).toBe(true);
  });

  it('el plazo fuera de rango, el propio y el de un administrador se niegan antes de escribir', async () => {
    const { context, writes } = community();
    await expect(op(context, 'groups.member.ban', { id: '200', userId: '21', duration: 30 })).rejects.toThrow('La duración debe ser permanente o estar entre 1 minuto y 366 días.');
    await expect(op(context, 'groups.member.ban', { id: '200', userId: '9' })).rejects.toThrow('No puedes cambiar tu propio estado desde este menú.');
    await expect(op(context, 'groups.member.ban', { id: '200', userId: '22' })).rejects.toThrow('Telegram solo permite aplicar esta acción a un miembro normal o ya restringido. Los administradores deben perder su rol primero.');
    const canal = community({ chat: groupChat({ type: { _: 'chatTypeSupergroup', supergroup_id: '30', is_channel: true } }) });
    await expect(op(canal.context, 'groups.member.ban', { id: '200', userId: '21', duration: 0, deleteMessages: true })).rejects.toThrow('Telegram no permite borrar mensajes de un miembro desde este tipo de chat o tu cuenta no tiene ese permiso.');
    const sinBorrar = community({ actor: selfAdmin({ can_delete_messages: false }) });
    await expect(op(sinBorrar.context, 'groups.member.ban', { id: '200', userId: '21', duration: 0, deleteMessages: true })).rejects.toThrow('Telegram no permite borrar mensajes de un miembro desde este tipo de chat o tu cuenta no tiene ese permiso.');
    await expect(op(context, 'groups.member.ban', { id: '200' })).rejects.toThrow('Identificador no válido.');
    expect(writes).toHaveLength(0);
  });

  it('restringir quita las dieciséis banderas y un canal no se restringe', async () => {
    const { context, writes } = community();
    expect(await op(context, 'groups.member.restrict', { id: '200', userId: '21', duration: 3600 })).toBe(true);
    const status = writes.find(query => query._ === 'setChatMemberStatus')!.status;
    expect(status).toMatchObject({ _: 'chatMemberStatusRestricted', is_member: true });
    expect(Object.keys(status.permissions)).toHaveLength(17);
    expect(Object.values(status.permissions).filter(value => value === true)).toEqual([]);
    const canal = community({ chat: groupChat({ type: { _: 'chatTypeSupergroup', supergroup_id: '30', is_channel: true } }) });
    await expect(op(canal.context, 'groups.member.restrict', { id: '200', userId: '21', duration: 3600 })).rejects.toThrow('Los canales no admiten restricciones de miembros; usa Banear para expulsar del canal.');
  });

  it('borrar los mensajes falla aparte y lo dice', async () => {
    const roto = vi.fn(async (query: Record<string, any>) => {
      if (query._ === 'deleteChatMessagesBySender') throw new Error('PRIVACY_INVALID');
      return community().leer(query);
    });
    const { context: contexto } = fixture({ invoke: roto, userOf: async () => person('21', 'Bruno') });
    await expect(op(contexto, 'groups.member.ban', { id: '200', userId: '21', duration: 0, deleteMessages: true }))
      .rejects.toThrow('La restricción se aplicó, pero Telegram no permitió borrar los mensajes: PRIVACY_INVALID');
  });

  it('levantar una restricción devuelve el estado que correspondía', async () => {
    const fuera = community({ members: [memberRow('21', { _: 'chatMemberStatusRestricted', is_member: false, restricted_until_date: 1, permissions: permissions() })] });
    expect(await op(fuera.context, 'groups.member.unban', { id: '200', userId: '21' })).toBe(true);
    expect(fuera.writes[0]).toMatchObject({ _: 'setChatMemberStatus', status: { _: 'chatMemberStatusLeft' } });
    const dentro = community({ members: [memberRow('21', { _: 'chatMemberStatusBanned', banned_until_date: 0 })] });
    expect(await op(dentro.context, 'groups.member.unban', { id: '200', userId: '21' })).toBe(true);
    expect(dentro.writes[0]).toMatchObject({ status: { _: 'chatMemberStatusMember', member_until_date: 0 } });
    const limpio = community({ members: [memberRow('21', { _: 'chatMemberStatusMember' })] });
    await expect(op(limpio.context, 'groups.member.unban', { id: '200', userId: '21' })).rejects.toThrow('Este usuario ya no figura como baneado o restringido.');
    await expect(op(community({ actor: READER }).context, 'groups.member.unban', { id: '200', userId: '21' })).rejects.toThrow('Telegram no concede permiso para quitar restricciones.');
  });
});

describe('el rol de administrador de una comunidad', () => {
  it('promover manda los dieciséis permisos y los dieciocho de la schema', async () => {
    const { context, writes } = community();
    expect(await op(context, 'groups.member.promote', { id: '200', userId: '21', ...rightsForm({ canChangeInfo: true, canInviteUsers: true }) })).toBe(true);
    const status = writes[0].status;
    expect(status).toMatchObject({ _: 'chatMemberStatusAdministrator', can_be_edited: false });
    expect(Object.keys(status.rights)).toHaveLength(19);
    expect(status.rights).toMatchObject({ can_manage_chat: true, can_change_info: true, can_invite_users: true, can_post_messages: false, can_post_stories: false, is_anonymous: false });
  });

  it('editar un administrador conserva lo que la cuenta propia no tiene', async () => {
    const { context, writes } = community();
    expect(await op(context, 'groups.member.promote', { id: '200', userId: '22', ...rightsForm({ canChangeInfo: true, canInviteUsers: true, canPostStories: true }) })).toBe(true);
    const status = writes[0].status;
    expect(status).toMatchObject({ can_be_edited: true });
    // `can_post_messages` no lo tiene esta cuenta: se hereda del rol actual; `can_post_stories` se niega.
    expect(status.rights.can_post_messages).toBe(false);
    expect(status.rights.can_manage_topics).toBe(false);
  });

  it('los permisos incompatibles, vacíos o no poseídos se rechazan', async () => {
    const { context, writes } = community();
    await expect(op(context, 'groups.member.promote', { id: '200', userId: '21', ...rightsForm() })).rejects.toThrow('Selecciona al menos un permiso administrativo.');
    await expect(op(context, 'groups.member.promote', { id: '200', userId: '21', ...rightsForm({ canPostMessages: true }) })).rejects.toThrow('Uno de los permisos no es compatible con este tipo de chat.');
    await expect(op(context, 'groups.member.promote', { id: '200', userId: '21', ...rightsForm({ canManageTopics: true }) })).rejects.toThrow('Uno de los permisos no es compatible con este tipo de chat.');
    await expect(op(context, 'groups.member.promote', { id: '200', userId: '21', ...rightsForm({ canPostStories: true }) })).rejects.toThrow('No puedes delegar un permiso que no tienes en Telegram.');
    await expect(op(context, 'groups.member.promote', { id: '200', userId: '21', ...rightsForm({ canChangeInfo: true, canInviteUsers: true, canPinMessages: true, canManageTopics: true, canPromoteMembers: true, canRestrictMembers: true, canDeleteMessages: true, canManageVideoChats: true, canSendWelcomeMessages: true, canManageTags: true, canManageDirectMessages: true, canEditMessages: true }) })).rejects.toThrow('Uno de los permisos no es compatible con este tipo de chat.');
    expect(writes.filter(query => query._ === 'setChatMemberStatus')).toHaveLength(0);
  });

  it('un tema del foro abre los permisos de temas y un canal los de publicación', async () => {
    const foro = community({ supergroup: { _: 'supergroup', id: '30', is_channel: false, is_forum: true, member_count: 40 } });
    expect(await op(foro.context, 'groups.member.promote', { id: '200', userId: '21', ...rightsForm({ canManageTopics: true }) })).toBe(true);
    const canal = community({ chat: groupChat({ type: { _: 'chatTypeSupergroup', supergroup_id: '30', is_channel: true } }) });
    expect(await op(canal.context, 'groups.member.promote', { id: '200', userId: '21', ...rightsForm({ canPostMessages: true, canEditMessages: true, canManageDirectMessages: true }) })).toBe(true);
    await expect(op(canal.context, 'groups.member.promote', { id: '200', userId: '21', ...rightsForm({ canPostMessages: true, canPinMessages: true }) })).rejects.toThrow('Uno de los permisos no es compatible con este tipo de chat.');
  });

  it('quitar el rol solo funciona con un administrador editable', async () => {
    const { context, writes } = community();
    expect(await op(context, 'groups.member.demote', { id: '200', userId: '22' })).toBe(true);
    expect(writes[0]).toMatchObject({ _: 'setChatMemberStatus', status: { _: 'chatMemberStatusMember', member_until_date: 0 } });
    await expect(op(context, 'groups.member.demote', { id: '200', userId: '21' })).rejects.toThrow('Telegram no permite editar este rol de administrador.');
    await expect(op(context, 'groups.member.demote', { id: '200', userId: '9' })).rejects.toThrow('No puedes cambiar tu propio rol desde aquí.');
    await expect(op(community({ actor: NO_RIGHTS }).context, 'groups.member.demote', { id: '200', userId: '22' })).rejects.toThrow('Telegram no concede a esta cuenta permiso para quitar roles de administrador.');
  });

  it('un básico no reparte permisos', async () => {
    const basico = community({ chat: BASIC_CHAT });
    await expect(op(basico.context, 'groups.member.promote', { id: '200', userId: '21', ...rightsForm({ canChangeInfo: true }) })).rejects.toThrow('En un grupo básico la administración no se reparte en permisos');
    await expect(op(basico.context, 'groups.member.demote', { id: '200', userId: '21' })).rejects.toThrow('En un grupo básico la administración no se reparte en permisos');
  });
});

describe('los permisos del grupo y el permiso de invitar', () => {
  it('la lectura viene en claves de contrato y la escritura exige la lista entera', async () => {
    const { context, writes } = community();
    const value = await op(context, 'groups.permissions.get', { id: '200' });
    expect(Object.keys(value)).toHaveLength(16);
    expect(value).toMatchObject({ canSendBasicMessages: true, canSendVideoNotes: false, canCreateTopics: false, canReactToMessages: true });
    expect(await op(context, 'groups.permissions.set', { id: '200', permissions: { ...value, canInviteUsers: false } })).toBe(true);
    expect(writes[0]).toMatchObject({ _: 'setChatPermissions', permissions: { _: 'chatPermissions', can_invite_users: false, can_send_basic_messages: true } });
    await expect(op(context, 'groups.permissions.set', { id: '200', permissions: { canInviteUsers: false } })).rejects.toThrow('Falta el permiso canSendBasicMessages.');
    await expect(op(context, 'groups.permissions.set', { id: '200' })).rejects.toThrow('Falta la lista de permisos del grupo.');
    await expect(op(community({ actor: READER }).context, 'groups.permissions.get', { id: '200' })).rejects.toThrow('Telegram no concede a esta cuenta el permiso para cambiar permisos del grupo.');
    const sinPermisos = community({ chat: { _: 'chat', id: '200', title: 'Comunidad', type: { _: 'chatTypeSupergroup', supergroup_id: '30', is_channel: false } } });
    await expect(op(community({ chat: { ...groupChat(), permissions: undefined } }).context, 'groups.permissions.get', { id: '200' })).rejects.toThrow('Telegram aún no cargó los permisos predeterminados.');
    expect(sinPermisos.writes).toHaveLength(0);
  });

  it('el permiso de invitar se lee del grupo, no de lo que la interfaz recuerda', async () => {
    const { context } = community();
    expect(await op(context, 'groups.add.info', { id: '200' })).toEqual({ allowed: true, reason: '', forward: false, remaining: -1 });
    const fuera = community({ actor: { _: 'chatMember', member_id: { _: 'messageSenderUser', user_id: '9' }, status: { _: 'chatMemberStatusLeft' } } });
    expect(await op(fuera.context, 'groups.add.info', { id: '200' })).toMatchObject({ allowed: false, reason: 'Primero tienes que estar dentro del grupo para invitar a alguien.' });
    const privado = community({ chat: PRIVATE_CHAT });
    expect(await op(privado.context, 'groups.add.info', { id: '200' })).toMatchObject({ allowed: false, forward: false, remaining: -1, reason: 'Solo en grupos se añade a otras personas; en un privado o un secreto Telegram decide quién está.' });
    const basic = community({ chat: BASIC_CHAT });
    expect(await op(basic.context, 'groups.add.info', { id: '200' })).toEqual({ allowed: true, reason: '', forward: true, remaining: 196 });
    const migrado = community({ chat: BASIC_CHAT, basicGroup: { _: 'basicGroup', id: '30', member_count: 4, upgraded_to_supergroup_id: 55, status: { _: 'chatMemberStatusCreator', is_member: true } } });
    expect(await op(migrado.context, 'groups.add.info', { id: '200' })).toMatchObject({ allowed: false, reason: 'Ese grupo se convirtió en supergrupo; añade a las personas desde el chat nuevo.' });
    const lleno = community({ chat: BASIC_CHAT, basicGroup: { _: 'basicGroup', id: '30', member_count: 200, upgraded_to_supergroup_id: 0, status: { _: 'chatMemberStatusCreator', is_member: true } } });
    expect(await op(lleno.context, 'groups.add.info', { id: '200' })).toMatchObject({ allowed: false, remaining: 0, reason: 'Un grupo básico llega hasta 200 miembros y ya está lleno; Telegram lo convierte en supergrupo antes de admitir más.' });
  });
});

describe('la tanda de altas de un grupo', () => {
  it('confirma cada entrada y cuenta dónde se paró', async () => {
    const { context, writes } = community({
      addResult: { _: 'failedToAddMembers', failed_to_add_members: [{ _: 'failedToAddMember', user_id: 22, premium_would_allow_invite: true, premium_required_to_send_messages: false }] },
    });
    const batch = await op(context, 'groups.member.add', { id: '200', userIds: ['21', '22', '21', '9', '24'] });
    expect(batch.results).toEqual([
      { id: '21', name: 'Bruno', state: 'added', reason: '' },
      { id: '22', name: 'Cara', state: 'rejected', reason: 'Telegram solo permite invitar a esta persona con una cuenta con Telegram Premium.' },
      { id: '24', name: 'Usuario de Telegram', state: 'unclear', reason: 'Telegram respondió pero no confirmó la membresía; revisa la lista antes de repetir.' },
    ]);
    expect(batch.stopped).toBe('');
    expect(writes.filter(query => query._ === 'addChatMember').map(query => query.user_id)).toEqual([21, 22, 24]);
  });

  it('un miembro confirmado queda añadida y sin motivo que contar', async () => {
    const dentro = community({ members: [memberRow('21', { _: 'chatMemberStatusMember' })] });
    const batch = await op(dentro.context, 'groups.member.add', { id: '200', userIds: ['21'] });
    expect(batch.results).toEqual([{ id: '21', name: 'Bruno', state: 'added', reason: '' }]);
  });

  it('un error de fondo corta la tanda y se dice dónde', async () => {
    const { context } = community();
    const roto = vi.fn(async (query: Record<string, any>) => {
      if (query._ === 'addChatMember') throw new Error('El chat tiene la invitación bloqueada.');
      return context.invoke(query);
    });
    const { context: contexto } = fixture({ invoke: roto, userOf: async () => person('21', 'Bruno') });
    const batch = await op(contexto, 'groups.member.add', { id: '200', userIds: ['21', '22'] });
    expect(batch.results).toHaveLength(1);
    expect(batch.results[0]).toMatchObject({ state: 'unclear', reason: 'El chat tiene la invitación bloqueada.' });
    expect(batch.stopped).toBe('El chat tiene la invitación bloqueada.');
  });

  it('la tanda exige ids de texto, hasta veinte personas y un plazo chico', async () => {
    const { context } = community();
    await expect(op(context, 'groups.member.add', { id: '200', userIds: [] })).rejects.toThrow('Elige al menos una persona para añadir.');
    await expect(op(context, 'groups.member.add', { id: '200', userIds: [21 as unknown as string] })).rejects.toThrow('Alguna de las personas elegidas no tiene un identificador de Telegram válido.');
    await expect(op(context, 'groups.member.add', { id: '200', userIds: ['0'] })).rejects.toThrow('Alguna de las personas elegidas no tiene un identificador de Telegram válido.');
    await expect(op(context, 'groups.member.add', { id: '200', userIds: Array.from({ length: 21 }, (_, index) => String(21 + index)) })).rejects.toThrow('Telegram añade de una en una: selecciona hasta 20 personas por vez.');
    await expect(op(context, 'groups.member.add', { id: '200', userIds: ['21'], forwardLimit: '200' })).rejects.toThrow('Los mensajes que ve al entrar tienen que ser entre 0 y 100.');
    await expect(op(context, 'groups.member.add', { id: '200', userIds: ['21'], forwardLimit: 'muchos' })).rejects.toThrow('Los mensajes que ve al entrar tienen que ser entre 0 y 100.');
  });

  it('el historial solo se manda en un grupo básico', async () => {
    const basico = community({ chat: BASIC_CHAT });
    await op(basico.context, 'groups.member.add', { id: '200', userIds: ['21'], forwardLimit: '50' });
    expect(basico.writes.find(query => query._ === 'addChatMember')).toMatchObject({ forward_limit: 50 });
    const supergrupo = community();
    await op(supergrupo.context, 'groups.member.add', { id: '200', userIds: ['21'], forwardLimit: '50' });
    expect(supergrupo.writes.find(query => query._ === 'addChatMember')).toMatchObject({ forward_limit: 0 });
  });
});

describe('los bots de la cuenta en una comunidad', () => {
  it('lista solo los bots, hasta veinte, con sus dos banderas', async () => {
    const { context } = community({
      owned: { _: 'users', user_ids: ['9', '41', '21', '42'] },
      users: { '41': bot('41'), '42': bot('42', { can_be_edited: false, can_join_groups: false }) },
    });
    expect(await op(context, 'chat.bot.owned', {})).toEqual([
      { id: '41', name: 'Bot', username: 'bot41', owned: true, canJoinGroups: true },
      { id: '42', name: 'Bot', username: 'bot42', owned: false, canJoinGroups: false },
    ]);
  });

  it('corta la lista en veinte y calla los ids sin persona', async () => {
    const ids = Array.from({ length: 25 }, (_, index) => String(41 + index));
    const { context } = community({ owned: { _: 'users', user_ids: ids }, users: Object.fromEntries(ids.map(id => [id, undefined])) });
    expect(await op(context, 'chat.bot.owned', {})).toEqual([]);
  });

  it('los permisos que el bot declara los escribió su dueño en @BotFather', async () => {
    const conInfo = community({
      full: { _: 'userFullInfo', bot_info: { _: 'botInfo', default_group_administrator_rights: adminRights(), default_channel_administrator_rights: adminRights({ can_post_messages: true }) } },
    });
    const value = await op(conInfo.context, 'chat.bot.defaults', { botUserId: '41' });
    expect(Object.keys(value.group)).toHaveLength(16);
    expect(Object.keys(value.channel)).toHaveLength(16);
    expect(value).toMatchObject({ known: true, group: { canPostMessages: true, canPostStories: false }, channel: { canPostMessages: true } });
    expect(await op(community().context, 'chat.bot.defaults', { botUserId: '41' })).toEqual({ known: false, group: null, channel: null });
  });

  it('un bot que ya es miembro solo recibe el rol', async () => {
    const { context, writes } = community({ users: { '21': bot('21') } });
    expect(await op(context, 'chat.bot.add', { id: '200', botUserId: '21', ...rightsForm({ canInviteUsers: true }) })).toBe(true);
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatchObject({ _: 'setChatMemberStatus', status: { _: 'chatMemberStatusAdministrator', can_be_edited: false } });
    expect(writes[0].status.rights.can_invite_users).toBe(true);
  });

  it('añade desde fuera y despues da el rol, en dos escrituras', async () => {
    const { context, writes } = community({ users: { '24': bot('24') } });
    expect(await op(context, 'chat.bot.add', { id: '200', botUserId: '24', ...rightsForm({ canInviteUsers: true }) })).toBe(true);
    expect(writes.map(query => query._)).toEqual(['addChatMember', 'setChatMemberStatus']);
    expect(writes[0]).toMatchObject({ user_id: 24, forward_limit: 0 });
  });

  it('nada de bots falsos, bloqueados ni ya administradores', async () => {
    const { context, writes } = community({ users: { '22': bot('22'), '23': bot('23') } });
    await expect(op(context, 'chat.bot.add', { id: '200', botUserId: '9' })).rejects.toThrow('Elige un bot, no tu propia cuenta.');
    await expect(op(context, 'chat.bot.add', { id: '200', botUserId: '' })).rejects.toThrow('Elige un bot de la lista.');
    await expect(op(context, 'chat.bot.add', { id: '200', botUserId: '23' })).rejects.toThrow('El bot está baneado en este chat. Quítale el baneo antes de añadirlo.');
    await expect(op(context, 'chat.bot.add', { id: '200', botUserId: '22' })).rejects.toThrow('El bot ya es administrador. Edita sus permisos desde Miembros.');
    await expect(op(community({ users: { '41': person('41', 'Normal') } }).context, 'chat.bot.add', { id: '200', botUserId: '41', ...rightsForm({ canChangeInfo: true }) })).rejects.toThrow('Ese usuario no es un bot de Telegram.');
    await expect(op(community({ users: { '41': bot('41', { can_join_groups: false }) } }).context, 'chat.bot.add', { id: '200', botUserId: '41', ...rightsForm({ canChangeInfo: true }) })).rejects.toThrow('El bot tiene bloqueada la entrada en grupos y canales. Actívala con @BotFather y vuelve a intentarlo.');
    await expect(op(community({ chat: PRIVATE_CHAT }).context, 'chat.bot.add', { id: '200', botUserId: '41' })).rejects.toThrow('Un bot solo puede administrar supergrupos y canales.');
    await expect(op(community({ actor: NO_RIGHTS }).context, 'chat.bot.add', { id: '200', botUserId: '41' })).rejects.toThrow('Telegram no concede a esta cuenta permiso para añadir miembros a este chat.');
    expect(writes.filter(query => query._ === 'setChatMemberStatus' && query.member_id?.user_id === 41)).toHaveLength(0);
  });

  it('un bot que Telegram no añadió no se promociona a ciegas', async () => {
    const rechazado = community({
      users: { '24': bot('24') },
      addResult: { _: 'failedToAddMembers', failed_to_add_members: [{ _: 'failedToAddMember', user_id: 24, premium_would_allow_invite: false, premium_required_to_send_messages: true }] },
    });
    await expect(op(rechazado.context, 'chat.bot.add', { id: '200', botUserId: '24', ...rightsForm({ canChangeInfo: true }) }))
      .rejects.toThrow('Este chat exige Telegram Premium para añadir a este bot.');
    expect(rechazado.writes.filter(query => query._ === 'setChatMemberStatus')).toHaveLength(0);
    let confirmadas = 0;
    const sinConfirmar = community({ users: { '24': bot('24') } });
    const leer = vi.fn(async (query: Record<string, any>) => {
      if (query._ === 'getChatMember' && String(query.member_id.user_id) === '24') {
        confirmadas += 1;
        return memberRow('24', confirmadas === 1 ? { _: 'chatMemberStatusLeft' } : { _: 'chatMemberStatusBanned', banned_until_date: 0 });
      }
      return sinConfirmar.leer(query);
    });
    const { context } = fixture({ invoke: leer, userOf: async (userId: string) => sinConfirmar.users[userId] });
    await expect(op(context, 'chat.bot.add', { id: '200', botUserId: '24', ...rightsForm({ canChangeInfo: true }) }))
      .rejects.toThrow('Telegram añadió al bot pero no confirmó su membresía. Revisa el chat antes de repetir.');
  });

  it('quitar al bot del chat no es banearlo', async () => {
    const { context, writes } = community();
    expect(await op(context, 'chat.bot.remove', { id: '200', botUserId: '22' })).toBe(true);
    expect(writes[0]).toMatchObject({ _: 'setChatMemberStatus', status: { _: 'chatMemberStatusLeft' } });
    await expect(op(community({ members: [memberRow('21', { _: 'chatMemberStatusLeft' })] }).context, 'chat.bot.remove', { id: '200', botUserId: '21' })).rejects.toThrow('El bot ya no es miembro de este chat.');
    await expect(op(community({ members: [memberRow('21', { _: 'chatMemberStatusBanned', banned_until_date: 0 })] }).context, 'chat.bot.remove', { id: '200', botUserId: '21' })).rejects.toThrow('El bot ya está baneado de este chat.');
    await expect(op(community({ members: [memberRow('21', { _: 'chatMemberStatusCreator', is_member: true })] }).context, 'chat.bot.remove', { id: '200', botUserId: '21' })).rejects.toThrow('El propietario del chat no se quita con esta acción.');
    await expect(op(community({ actor: READER }).context, 'chat.bot.remove', { id: '200', botUserId: '21' })).rejects.toThrow('Telegram no concede a esta cuenta permiso para quitar miembros de este chat.');
    await expect(op(community({ actor: selfAdmin({ can_promote_members: false }) }).context, 'chat.bot.remove', { id: '200', botUserId: '22' })).rejects.toThrow('Telegram no permite quitarle el rol a este bot desde esta cuenta.');
  });
});

/**
 * `SearchCallMessages` solo admite cursor, tamaño y «no contestadas»: ni la palabra que escribe la persona ni
 * los nombres de los demás participantes salen de Telegram. Las dos cosas se resuelven aquí, y por eso las
 * pruebas bajan dos páginas de verdad y no una respuesta ya guapa.
 */
describe('el registro de llamadas', () => {
  const one = (over: Record<string, any> = {}) => ({
    _: 'message', id: over.id ?? 11, chat_id: over.chat_id ?? '100', date: 1_700_000_000,
    content: { _: 'messageCall', is_video: false, duration: 0, discard_reason: { _: 'callDiscardReasonMissed' }, ...over.content },
  });
  const group = (over: Record<string, any> = {}) => ({
    _: 'message', id: over.id ?? 12, chat_id: over.chat_id ?? '300', date: 1_700_000_100,
    content: { _: 'messageGroupCall', is_video: false, was_missed: false, is_active: false, duration: 0, other_participant_ids: [], ...over.content },
  });
  const sender = (userId: string) => ({ _: 'messageSenderUser', user_id: userId });

  function log(over: {
    pages?: Record<string, { messages?: Record<string, any>[]; next?: string; total?: number }>;
    titles?: Record<string, string>; names?: Record<string, string>; callLog?: WebOperationContext['callLog'];
  } = {}) {
    const pages: Record<string, { messages?: Record<string, any>[]; next?: string; total?: number }> = over.pages ?? { '': { messages: [one()] } };
    const invoke = vi.fn(async (query: Record<string, any>) => {
      if (query._ === 'searchCallMessages') {
        const page = pages[String(query.offset)] ?? {};
        return { _: 'foundMessages', messages: page.messages ?? [], total_count: page.total ?? (page.messages?.length ?? 0), next_offset: page.next ?? '' };
      }
      if (query._ === 'getChat') return { _: 'chat', id: query.chat_id, title: over.titles?.[String(query.chat_id)] ?? '' };
      if (query._ === 'getUser') return { _: 'user', id: query.user_id, first_name: over.names?.[String(query.user_id)] ?? '', type: { _: 'userTypeRegular' } };
      return { _: 'ok' };
    });
    // GG: el nombre lo da la sesión (`chatOf`, el `session.chat` + `loadChat` del puente), no un `getChat` suelto del brazo.
    return fixture({ invoke, callLog: over.callLog ?? { owner: '', missed: false, offset: '' }, chatOf: async (chatId: string) => ({ _: 'chat', id: chatId, title: over.titles?.[chatId] ?? '' }), chatKnown: () => false });
  }

  it('la página dice lo que se bajó, lo que se muestra y dónde continuar', async () => {
    const { context, invoke } = log({
      pages: { '': { messages: [one({ id: 21, content: { duration: 65, discard_reason: { _: 'callDiscardReasonEmpty' } } }), { _: 'message', id: 22, content: { _: 'messageText', text: { text: 'no es llamada' } } }], next: 'C1', total: 9 } },
      titles: { '100': 'Ana' },
    });
    expect(await op(context, 'calls.list', {})).toEqual({
      rows: [{ chatId: '100', messageId: '21', title: 'Ana', label: 'Llamada finalizada · 1 min 5 s', date: 1_700_000_000, missed: false, video: false, group: false, duration: 65 }],
      fetched: 1, shown: 1, total: 9, nextOffset: 'C1', more: true,
    });
    expect(sent(invoke, 'searchCallMessages')).toEqual({ _: 'searchCallMessages', offset: '', limit: 50, only_missed: false });
    expect(context.callLog).toEqual({ owner: '9', missed: false, offset: 'C1' });
  });

  it('la página siguiente solo se pide con el cursor que acaba de dar la sesión', async () => {
    const primera = log({ pages: { '': { messages: [one({ id: 31 })], next: 'C1' }, C1: { messages: [one({ id: 32 })], total: 2 } } });
    expect((await op(primera.context, 'calls.list', {})).nextOffset).toBe('C1');
    expect(await op(primera.context, 'calls.list', { offset: 'C1' })).toMatchObject({ shown: 1, more: false });
    expect(sent(primera.invoke, 'searchCallMessages')).toMatchObject({ offset: 'C1' });

    const ajeno = log({ pages: { '': { messages: [one()], next: 'C1' } } });
    await expect(op(ajeno.context, 'calls.list', { offset: 'C1' })).rejects.toThrow('Vuelve a abrir el registro de llamadas para continuar.');
    const otraCuenta = log({ pages: { ZZ: { messages: [one()] } }, callLog: { owner: '9', missed: false, offset: 'ZZ' } });
    await expect(op(otraCuenta.context, 'calls.list', { offset: 'ZZ', onlyMissed: true })).rejects.toThrow('Vuelve a abrir el registro de llamadas para continuar.');
    expect(otraCuenta.invoke.mock.calls.filter(([query]) => query._ === 'searchCallMessages')).toHaveLength(0);
  });

  it('el nombre se corta aquí, sobre lo ya bajado, y sin acentos', async () => {
    const { context, invoke } = log({
      pages: { '': { messages: [one({ id: 41, chat_id: '100' }), group({ id: 42, chat_id: '300' })], total: 2 } },
      titles: { '100': 'José', '300': 'Soporte' },
    });
    const page = await op(context, 'calls.list', { query: 'jose' });
    expect(page).toMatchObject({ fetched: 2, shown: 1, total: 2 });
    expect(page.rows.map((row: Record<string, any>) => row.messageId)).toEqual(['41']);
    expect(sent(invoke, 'searchCallMessages')).toMatchObject({ _: 'searchCallMessages' });
  });

  it('una llamada de grupo nombra a los demás y un cursor largo se rechaza sin preguntar', async () => {
    const { context } = log({
      pages: { '': { messages: [group({ id: 51, content: { duration: 120, other_participant_ids: [sender('5'), sender('6')] } })] } },
      titles: { '300': 'Soporte' }, names: { '5': 'Bea', '6': 'Cin' },
    });
    const row = (await op(context, 'calls.list', {})).rows[0];
    expect(row).toMatchObject({ group: true, title: 'Soporte', duration: 120 });
    expect(row.label).toBe('Llamada de voz finalizada · 2 min 0 s · Otros participantes: Bea y Cin');

    const sucio = log();
    await expect(op(sucio.context, 'calls.list', { offset: 'x'.repeat(65) })).rejects.toThrow('El cursor del registro de llamadas no es válido.');
    expect(sucio.invoke).not.toHaveBeenCalled();
  });

  it('un total que Telegram no sabe nunca se pinta en negativo', async () => {
    const { context } = log({ pages: { '': { messages: [one()], total: -1 } } });
    expect(await op(context, 'calls.list', {})).toMatchObject({ total: 0, nextOffset: '', more: false });
  });
});

describe('transcribir una nota de voz', () => {
  const voice = (over: Record<string, any> = {}) => ({
    _: 'message', id: 7, chat_id: '100', content: { _: 'messageVoiceNote' }, ...over,
  });

  it('manda la petición a Telegram solo cuando la nota se puede reconocer', async () => {
    const { context, invoke } = fixture({
      invoke: vi.fn(async (query: Record<string, any>) => {
        if (query._ === 'getMessage') return voice();
        if (query._ === 'getMessageProperties') return { can_recognize_speech: true };
        return { _: 'ok' };
      }),
    });
    expect(await executeWebOperation(context, 'message.transcribe', { id: '7' })).toBe(true);
    expect(sent(invoke, 'recognizeSpeech')).toEqual({ _: 'recognizeSpeech', chat_id: '100', message_id: 7 });
  });
  it.each([
    ['un texto normal', { message: { _: 'message', id: 7, chat_id: '100', content: { _: 'messageText', text: { text: 'hola' } } }, properties: {} }, 'La transcripción no está disponible para este mensaje.'],
    ['una nota dentro de un efímero', { message: voice({ ephemeral_content: {} }), properties: { can_recognize_speech: true } }, 'La transcripción no está disponible para este mensaje.'],
    ['lo que Telegram no autoriza', { message: voice(), properties: { can_recognize_speech: false } }, 'Telegram no permite transcribir este mensaje con tu cuenta.'],
  ])('no transcribe %s', async (_label, answers, message) => {
    const { context, invoke } = fixture({
      invoke: vi.fn(async (query: Record<string, any>) => {
        if (query._ === 'getMessage') return answers.message;
        if (query._ === 'getMessageProperties') return answers.properties;
        return { _: 'ok' };
      }),
    });
    await expect(executeWebOperation(context, 'message.transcribe', { id: '7' })).rejects.toThrow(message);
    expect(invoke.mock.calls.filter(([query]) => query._ === 'recognizeSpeech')).toHaveLength(0);
  });
  it('la valoración de la transcripción viaja con el pulgar que dio la persona', async () => {
    const { context, invoke } = fixture();
    expect(await executeWebOperation(context, 'message.transcribe.rate', { id: '7', good: true })).toBe(true);
    expect(sent(invoke, 'rateSpeechRecognition')).toEqual({ _: 'rateSpeechRecognition', chat_id: '100', message_id: 7, is_good: true });
  });
});

/**
 * Ajustes de Telegram Business: la pantalla manda campos sueltos y el puente arma el objeto TDLib. Si el brazo
 * dejara pasar el objeto del visitante, cualquiera elegiría qué se escribe en su cuenta, y si devolviera `true`
 * a secas el panel quedaría con los formularios vacíos igual que antes de guardar.
 */
describe('los ajustes de la cuenta de empresa', () => {
  it('los enlaces de invitación salen con el texto plano de Telegram y sus vistas', async () => {
    const { context } = fixture({
      invoke: vi.fn(async (query: Record<string, any>) => (query._ === 'getBusinessChatLinks'
        ? { _: 'businessChatLinks', links: [{ _: 'businessChatLink', link: 'https://t.me/+a', title: 'Citas', text: { _: 'formattedText', text: 'Reserva' }, view_count: 4 }] }
        : { _: 'ok' })),
    });
    expect(await op(context, 'business.links.list', {})).toEqual({
      links: [{ link: 'https://t.me/+a', title: 'Citas', text: 'Reserva', views: 4 }],
    });
  });

  it('sin enlace se crea y con él se edita; el texto es obligatorio en los dos casos', async () => {
    const { context, invoke } = fixture({
      invoke: vi.fn(async (query: Record<string, any>) => (['createBusinessChatLink', 'editBusinessChatLink'].includes(query._)
        ? { _: 'businessChatLink', link: query.link ?? 'https://t.me/+n', title: query.link_info.title, text: { _: 'formattedText', text: query.link_info.text.text }, view_count: 2 }
        : { _: 'ok' })),
    });
    expect(await op(context, 'business.links.save', { link: '', title: 'Citas', text: 'Reserva' })).toEqual({ link: 'https://t.me/+n', title: 'Citas', text: 'Reserva', views: 2 });
    expect(sent(invoke, 'createBusinessChatLink').link_info).toEqual({
      _: 'inputBusinessChatLink', text: { _: 'formattedText', text: 'Reserva', entities: [] }, title: 'Citas',
    });
    await op(context, 'business.links.save', { link: 'https://t.me/+a', title: 'Citas', text: 'Reserva' });
    expect(sent(invoke, 'editBusinessChatLink')).toMatchObject({ link: 'https://t.me/+a' });
    expect(invoke.mock.calls.filter(([query]) => query._ === 'createBusinessChatLink')).toHaveLength(1);
    await expect(op(context, 'business.links.save', { link: '', title: 'Citas' })).rejects.toThrow('Invalid text');
    await expect(op(context, 'business.links.delete', {})).rejects.toThrow('Invalid text');
  });

  it('la ficha del bot conectado trae nombre, destinatarios y derechos', async () => {
    const { context, invoke } = fixture({
      invoke: vi.fn(async (query: Record<string, any>) => {
        if (query._ === 'getBusinessConnectedBot') return { _: 'businessConnectedBotInfo', bot: { _: 'businessConnectedBot', bot_user_id: 77, recipients: { _: 'businessRecipients', select_existing_chats: true }, rights: { _: 'businessBotRights', can_reply: true } }, connection_date: 1_700_000_000, device_model: 'miniPC', location: 'Madrid' };
        if (query._ === 'getUser') return { _: 'user', id: query.user_id, first_name: 'Ana', last_name: 'Pérez', type: { _: 'userTypeBot' } };
        return { _: 'ok' };
      }),
    });
    expect(await op(context, 'business.bot.get', {})).toEqual({
      configured: true, botUserId: '77', name: 'Ana Pérez', connectionDate: 1_700_000_000, deviceModel: 'miniPC', location: 'Madrid',
      recipients: { existing: true, newChats: false, contacts: false, nonContacts: false },
      rights: expect.objectContaining({ canReply: true, canEditBio: false }),
    });
    expect(sent(invoke, 'getUser')).toEqual({ _: 'getUser', user_id: '77' });
    expect(await op(context, 'business.bot.delete', { botUserId: '77' })).toBe(true);
    expect(sent(invoke, 'deleteBusinessConnectedBot')).toEqual({ _: 'deleteBusinessConnectedBot', bot_user_id: 77 });
  });

  it('pausar y quitar el bot del chat bajan los dos brazos de `NativeBridge.java:657-658`', async () => {
    const { context, invoke } = fixture();
    expect(await op(context, 'business.bot.pause', { chatId: '5', value: true })).toBe(true);
    expect(sent(invoke, 'toggleBusinessConnectedBotChatIsPaused')).toEqual({ _: 'toggleBusinessConnectedBotChatIsPaused', chat_id: '5', is_paused: true });
    expect(await op(context, 'business.bot.pause', { chatId: '5', value: false })).toBe(true);
    expect(sent(invoke, 'toggleBusinessConnectedBotChatIsPaused')).toEqual({ _: 'toggleBusinessConnectedBotChatIsPaused', chat_id: '5', is_paused: false });
    expect(await op(context, 'business.bot.remove', { chatId: '5' })).toBe(true);
    expect(sent(invoke, 'removeBusinessConnectedBotFromChat')).toEqual({ _: 'removeBusinessConnectedBotFromChat', chat_id: '5' });
    await expect(op(context, 'business.bot.pause', { chatId: '5' })).rejects.toThrow('Los parámetros de la operación no son válidos.');
    await expect(op(context, 'business.bot.remove', { chatId: '0' })).rejects.toThrow('Identificador no válido.');
  });

  it('configurar el bot arma los derechos sobre las casillas que llegan', async () => {
    const { context, invoke } = fixture();
    await op(context, 'business.bot.set', { botUserId: '77', recipients: { contacts: true }, rights: { canReply: true, canEditName: 'sí' } });
    expect(sent(invoke, 'setBusinessConnectedBot')).toEqual({
      _: 'setBusinessConnectedBot',
      bot: {
        _: 'businessConnectedBot', bot_user_id: 77,
        recipients: { _: 'businessRecipients', chat_ids: [], excluded_chat_ids: [], exclude_selected: false, select_existing_chats: false, select_new_chats: false, select_contacts: true, select_non_contacts: false },
        rights: expect.objectContaining({ _: 'businessBotRights', can_reply: true, can_edit_name: false }),
      },
    });
  });

  it('el saludo y la ausencia se escriben con las reglas de Telegram, no con las de la pantalla', async () => {
    const { context, invoke } = fixture();
    expect(await op(context, 'business.greeting', { shortcutId: '5', inactivityDays: 14, recipients: { existing: true } })).toBe(true);
    expect(sent(invoke, 'setBusinessGreetingMessageSettings')).toMatchObject({
      greeting_message_settings: { _: 'businessGreetingMessageSettings', shortcut_id: 5, inactivity_days: 14 },
    });
    await expect(op(context, 'business.greeting', { shortcutId: '5', inactivityDays: 3 })).rejects.toThrow(/solo acepta 7, 14, 21, 28/);

    expect(await op(context, 'business.away', { shortcutId: '6', offlineOnly: true, schedule: 'custom', startDate: 100, endDate: 200 })).toBe(true);
    expect(sent(invoke, 'setBusinessAwayMessageSettings').away_message_settings).toMatchObject({
      _: 'businessAwayMessageSettings', shortcut_id: 6, offline_only: true,
      schedule: { _: 'businessAwayMessageScheduleCustom', start_date: 100, end_date: 200 },
    });
    await expect(op(context, 'business.away', { shortcutId: '6', schedule: 'custom', startDate: 200, endDate: 100 })).rejects.toThrow('La fecha de fin debe ser posterior a la de inicio.');
  });

  it('el horario y la página de inicio viajan completos', async () => {
    const { context, invoke } = fixture();
    expect(await op(context, 'business.hours', { timeZoneId: 'Europe/Madrid', intervals: [{ startMinute: 540, endMinute: 1080 }] })).toBe(true);
    expect(sent(invoke, 'setBusinessOpeningHours')).toEqual({
      _: 'setBusinessOpeningHours',
      opening_hours: { _: 'businessOpeningHours', time_zone_id: 'Europe/Madrid', opening_hours: [{ _: 'businessOpeningHoursInterval', start_minute: 540, end_minute: 1080 }] },
    });
    await expect(op(context, 'business.hours', { intervals: [{ startMinute: 10, endMinute: 5 }] })).rejects.toThrow(/dentro de la semana/);
    await expect(op(context, 'business.hours', {})).rejects.toThrow('Falta la lista de horarios.');

    expect(await op(context, 'business.start', { title: 'Hola', message: 'Bienvenida' })).toBe(true);
    expect(sent(invoke, 'setBusinessStartPage')).toEqual({
      _: 'setBusinessStartPage', start_page: { _: 'inputBusinessStartPage', title: 'Hola', message: 'Bienvenida' },
    });
    await expect(op(context, 'business.start', { title: 'x'.repeat(65) })).rejects.toThrow('El título no puede superar 64 caracteres.');

    expect(await op(context, 'business.location', { address: 'Calle 1' })).toBe(true);
    expect(sent(invoke, 'setBusinessLocation')).toEqual({ _: 'setBusinessLocation', location: { _: 'businessLocation', address: 'Calle 1' } });
  });

  it('el perfil proyecta lo que la cuenta ya tiene configurado', async () => {
    const { context } = fixture({
      invoke: vi.fn(async (query: Record<string, any>) => {
        if (query._ === 'getMe') return { _: 'user', id: '9', first_name: 'Ana', last_name: 'Pérez', usernames: { editable_username: 'ana' } };
        if (query._ === 'getUserFullInfo') return {
          birthdate: { day: 3, month: 4, year: 1990 },
          business_info: { greeting_message_settings: { shortcut_id: 5, inactivity_days: 14 }, opening_hours: { time_zone_id: 'Europe/Madrid', opening_hours: [] } },
        };
        return { _: 'ok' };
      }),
    });
    expect(await op(context, 'account.profile', {})).toMatchObject({
      birthday: { day: 3, month: 4, year: 1990 },
      business: { timeZoneId: 'Europe/Madrid', hours: [], greeting: { shortcutId: '5', inactivityDays: 14 } },
    });
  });
});

/** `QuickReplyMessages.java`: la lista vive en el cache de la sesión porque `loadQuickReplyShortcuts` no devuelve nada. */
describe('las respuestas rápidas', () => {
  const cache = (over: Record<string, any> = {}) => ({
    order: over.order ?? [5],
    shortcuts: over.shortcuts ?? new Map([[5, { _: 'quickReplyShortcut', id: 5, name: 'Precios', message_count: 1, first_message: { content: { _: 'messageText', text: { text: 'Mira la lista' } } } }]]),
    messages: over.messages ?? new Map([[5, [{ _: 'message', id: 71, can_be_edited: true, content: { _: 'messageText', text: { text: 'Mira la lista', entities: [] } } }]]]),
  });

  it('la lista sale del cache, en el orden que Telegram anunció', async () => {
    const loadQuickReplies = vi.fn(async () => undefined);
    const { context } = fixture({ quickReplies: () => cache(), loadQuickReplies });
    expect(await op(context, 'business.quick.list', {})).toEqual({
      shortcuts: [{ id: 5, name: 'Precios', count: 1, first: 'Mira la lista' }], messages: { 5: ['Mira la lista'] },
    });
    expect(loadQuickReplies).toHaveBeenCalled();
    expect(await op(fixture().context, 'business.quick.list', {})).toEqual({ shortcuts: [], messages: {} });
  });

  it('los mensajes del atajo dicen qué deja reescribir Telegram', async () => {
    const loadQuickReplyMessages = vi.fn(async () => undefined);
    const { context } = fixture({ quickReplies: () => cache(), loadQuickReplyMessages });
    expect(await op(context, 'business.quick.messages', { id: 5 })).toEqual({
      messages: [{ id: '71', text: 'Mira la lista', editable: true }],
    });
    expect(loadQuickReplyMessages).toHaveBeenCalledWith(5);
    await expect(op(context, 'business.quick.messages', { id: 0 })).rejects.toThrow();
  });

  it('crear exige nombre y texto, y manda el texto plano', async () => {
    const { context, invoke } = fixture();
    expect(await op(context, 'business.quick.add', { name: '  Precios  ', text: 'Mira la lista' })).toBe(true);
    expect(sent(invoke, 'addQuickReplyShortcutMessage')).toEqual({
      _: 'addQuickReplyShortcutMessage', shortcut_name: 'Precios', reply_to_message_id: 0,
      input_message_content: { _: 'inputMessageText', text: { _: 'formattedText', text: 'Mira la lista', entities: [] }, link_preview_options: null, clear_draft: false },
    });
    await expect(op(context, 'business.quick.add', { name: '', text: 'Algo' })).rejects.toThrow(/entre 1 y 32/);
    await expect(op(context, 'business.quick.add', { name: 'Precios', text: '   ' })).rejects.toThrow('La respuesta rápida necesita un texto.');
  });

  it('solo se reescribe lo que el cache dice que es editable', async () => {
    const conEnlaces = cache({ messages: new Map([[5, [{ _: 'message', id: 71, can_be_edited: true, content: { _: 'messageText', text: { text: 'Ver', entities: [], link_preview: {} } } }]]]) });
    const { context, invoke } = fixture({ quickReplies: () => conEnlaces });
    await expect(op(context, 'business.quick.edit', { id: 5, messageId: '71', text: 'Nuevo' })).rejects.toThrow('Este mensaje de la respuesta rápida no se puede editar aquí.');
    expect(invoke).not.toHaveBeenCalled();

    const editable = fixture({ quickReplies: () => cache() });
    expect(await op(editable.context, 'business.quick.edit', { id: 5, messageId: '71', text: 'Nuevo' })).toBe(true);
    expect(sent(editable.invoke, 'editQuickReplyMessage')).toMatchObject({ shortcut_id: 5, message_id: 71 });
  });

  it('renombrar, borrar y enviar usan el atajo que se está mirando', async () => {
    const { context, invoke } = fixture();
    expect(await op(context, 'business.quick.name', { id: 5, name: 'Tarifas' })).toBe(true);
    expect(sent(invoke, 'setQuickReplyShortcutName')).toEqual({ _: 'setQuickReplyShortcutName', shortcut_id: 5, name: 'Tarifas' });
    expect(await op(context, 'business.quick.delete', { id: 5 })).toBe(true);
    expect(sent(invoke, 'deleteQuickReplyShortcut')).toEqual({ _: 'deleteQuickReplyShortcut', shortcut_id: 5 });
    expect(await op(context, 'business.quick.send', { id: 5 })).toBe(true);
    expect(sent(invoke, 'sendQuickReplyShortcutMessages')).toEqual({ _: 'sendQuickReplyShortcutMessages', chat_id: 100, shortcut_id: 5, sending_id: 0 });
    await expect(op(context, 'business.quick.name', { id: 5, name: 'x'.repeat(40) })).rejects.toThrow(/entre 1 y 32/);
  });
});

/** Mensaje con el teclado que se pruebe: los botones se leen de aquí, no de lo que mande el visitante. */
const botMessage = (markup: Record<string, any> | undefined, over: Record<string, any> = {}) => ({
  _: 'message', id: 7, chat_id: '100', date: 1_700_000_000, is_outgoing: false,
  sender_id: { _: 'messageSenderUser', user_id: '55' }, via_bot_user_id: '55',
  content: { _: 'messageText', text: { text: 'Menú del bot' } }, reply_markup: markup, ...over,
});
const inlineRows = (buttons: Record<string, any>[]) => ({ _: 'replyMarkupInlineKeyboard', rows: [buttons] });
const replyRows = (buttons: Record<string, any>[]) => ({ _: 'replyMarkupShowKeyboard', rows: [buttons] });
const CHAT_TYPES = { allow_user_chats: true, allow_bot_chats: false, allow_group_chats: true, allow_channel_chats: false };

/** Contexto con un bot delante: `answers` pisa la respuesta de TDLib que el test necesite. */
function botFixture(answers: Record<string, (query: Record<string, any>) => Record<string, any>> = {}, over: Partial<WebOperationContext> = {}) {
  const { context, invoke, published } = fixture({
    invoke: vi.fn(async (query: Record<string, any>) => {
      const hit = answers[query._];
      if (hit) return hit(query);
      if (query._ === 'getChat') return { _: 'chat', id: '100', title: 'Ana', type: { _: 'chatTypePrivate', user_id: '55' } };
      if (query._ === 'getUser') return { _: 'user', id: '55', first_name: 'Giphy', type: { _: 'userTypeBot' }, usernames: { active_usernames: ['gif_bot'] } };
      if (query._ === 'getMessage') return botMessage(inlineRows([{ text: 'Ir', type: { _: 'inlineKeyboardButtonTypeUrl', url: 'https://webrom.cc' } }]));
      return { _: 'ok' };
    }),
    ...over,
  });
  return { context, invoke, published };
}

describe('bots: comandos y botones', () => {
  it('la lista de comandos sale del bot completo que nombra Telegram', async () => {
    const { context, invoke } = botFixture({
      getUserFullInfo: () => ({
        bot_info: {
          commands: [{ command: 'start', description: 'Empezar' }, { command: 'mal formado', description: 'Se descarta' }],
          menu_button: { text: 'Abrir menú', url: 'https://t.me/gif_bot/app' },
        },
      }),
    });
    expect(await op(context, 'bot.commands', { chatId: '100' })).toEqual({
      chatId: '100',
      commands: [{ name: 'start', description: 'Empezar', botId: '55', botName: 'Giphy', username: 'gif_bot' }],
      menu: { text: 'Abrir menú', kind: 'webapp' },
    });
    expect(sent(invoke, 'getUserFullInfo').user_id).toBe('55');
  });

  it('un contacto normal se queda sin comandos y sin botón de menú', async () => {
    const { context, invoke } = botFixture({ getUser: () => ({ _: 'user', id: '55', first_name: 'Ana', type: { _: 'userTypeRegular' } }) });
    expect(await op(context, 'bot.commands', { chatId: '100' })).toEqual({ chatId: '100', commands: [], menu: null });
    expect(invoke.mock.calls.some(([query]) => query._ === 'getUserFullInfo')).toBe(false);
  });

  it('en un grupo se leen los bots de la ficha del grupo, no los que sugiera quien llama', async () => {
    const { context, invoke } = botFixture({
      getChat: () => ({ _: 'chat', id: '300', title: 'Equipo', type: { _: 'chatTypeBasicGroup', basic_group_id: '8' } }),
      getBasicGroupFullInfo: () => ({ bot_commands: [{ bot_user_id: '55', commands: [{ command: 'ayuda', description: 'Socorro' }] }, { bot_user_id: '56', commands: [{ command: 'sorteo', description: 'Gana' }] }] }),
      getUser: (query) => (query.user_id === '55'
        ? { _: 'user', id: '55', first_name: 'Giphy', type: { _: 'userTypeBot' }, usernames: { active_usernames: ['gif_bot'] } }
        : { _: 'user', id: '56', first_name: 'Encuestas', type: { _: 'userTypeBot' }, usernames: { active_usernames: ['voto_bot'] } }),
    }, { activeId: () => '300' });
    const result = await op(context, 'bot.commands', { chatId: '300' });
    expect(result.commands.map((command: Record<string, any>) => command.name)).toEqual(['ayuda', 'sorteo']);
    expect(result.menu).toBeNull();
    expect(sent(invoke, 'getBasicGroupFullInfo')).toEqual({ _: 'getBasicGroupFullInfo', basic_group_id: '8' });
  });

  it('un canal no tiene comandos que listar y cambiar de chat interrumpe la lista', async () => {
    const channel = botFixture({
      getChat: () => ({ _: 'chat', id: '400', title: 'Avisos', type: { _: 'chatTypeSupergroup', supergroup_id: '9', is_channel: true } }),
    });
    expect(await op(channel.context, 'bot.commands', { chatId: '400' })).toEqual({ chatId: '400', commands: [], menu: null });
    let active = '300';
    const moved = botFixture({
      getChat: () => ({ _: 'chat', id: '300', title: 'Equipo', type: { _: 'chatTypeBasicGroup', basic_group_id: '8' } }),
      getBasicGroupFullInfo: () => ({ bot_commands: [{ bot_user_id: '55', commands: [{ command: 'uno' }, { command: 'dos' }] }] }),
    }, { activeId: () => active });
    active = '100';
    await expect(op(moved.context, 'bot.commands', { chatId: '300' })).rejects.toThrow(/cambió/);
  });

  it('el botón de respuesta escribe el texto y avisa a la pantalla', async () => {
    const { context, invoke } = botFixture({
      getMessage: () => botMessage(replyRows([{ text: 'Confirmar', type: { _: 'keyboardButtonTypeText' } }])),
      getChat: () => ({ _: 'chat', id: '100', reply_markup_message_id: 7, type: { _: 'chatTypePrivate', user_id: '55' } }),
    });
    expect(await op(context, 'bot.button', { message: '7', row: 0, column: 0, keyboard: true })).toBe(true);
    expect(sent(invoke, 'sendMessage').input_message_content).toEqual({
      _: 'inputMessageText', clear_draft: false, link_preview_options: null,
      text: { _: 'formattedText', text: 'Confirmar', entities: [] },
    });
    expect(context.refreshHistory).toHaveBeenCalled();
    expect(context.refreshChat).toHaveBeenCalledWith('100');
  });

  it('el teclado retirado y el hueco inexistente se niegan antes de escribir', async () => {
    const moved = botFixture({
      getMessage: () => botMessage(replyRows([{ text: 'Confirmar', type: { _: 'keyboardButtonTypeText' } }])),
      getChat: () => ({ _: 'chat', id: '100', reply_markup_message_id: 9, type: { _: 'chatTypePrivate', user_id: '55' } }),
    });
    await expect(op(moved.context, 'bot.button', { message: '7', row: 0, column: 0, keyboard: true })).rejects.toThrow(/teclado del bot cambió/);
    expect(moved.invoke.mock.calls.some(([query]) => query._ === 'sendMessage')).toBe(false);
    const gone = botFixture({
      getMessage: () => botMessage(replyRows([{ text: 'Confirmar', type: { _: 'keyboardButtonTypeText' } }])),
      getChat: () => ({ _: 'chat', id: '100', reply_markup_message_id: 7, type: { _: 'chatTypePrivate', user_id: '55' } }),
    });
    await expect(op(gone.context, 'bot.button', { message: '7', row: 2, column: 0, keyboard: true })).rejects.toThrow(/ya no está en el mensaje/);
  });

  it.each([
    ['keyboardButtonTypeRequestLocation', 'solo está en la app'],
    ['keyboardButtonTypeRequestUsers', 'solo está en la app'],
  ])('el botón de respuesta %s se niega con nombre', async (type, reason) => {
    const { context, invoke } = botFixture({
      getMessage: () => botMessage(replyRows([{ text: 'Abrir', type: { _: type } }])),
      getChat: () => ({ _: 'chat', id: '100', reply_markup_message_id: 7, type: { _: 'chatTypePrivate', user_id: '55' } }),
    });
    await expect(op(context, 'bot.button', { message: '7', row: 0, column: 0, keyboard: true })).rejects.toThrow(reason);
    expect(invoke.mock.calls.some(([query]) => query._ === 'sendMessage')).toBe(false);
  });

  it('un mensaje de otro chat o autodestructible ya no tiene botones que pulsar', async () => {
    const button = { text: 'Ir', type: { _: 'inlineKeyboardButtonTypeUrl', url: 'https://webrom.cc' } };
    const other = botFixture({ getMessage: () => botMessage(inlineRows([button]), { chat_id: '101' }) });
    await expect(op(other.context, 'bot.button', { message: '7', row: 0, column: 0 })).rejects.toThrow(/ya no está disponible/);
    const burning = botFixture({ getMessage: () => botMessage(inlineRows([button]), { self_destruct_in: 20 }) });
    await expect(op(burning.context, 'bot.button', { message: '7', row: 0, column: 0 })).rejects.toThrow(/ya no está disponible/);
    const noMarkup = botFixture({ getMessage: () => botMessage(undefined) });
    await expect(op(noMarkup.context, 'bot.button', { message: '7', row: 0, column: 0 })).rejects.toThrow(/botones inline/);
  });

  it('los botones que el navegador resuelve salen con su orden', async () => {
    const url = botFixture({ getMessage: () => botMessage(inlineRows([{ text: 'Ir', type: { _: 'inlineKeyboardButtonTypeUrl', url: 'https://webrom.cc' } }])) });
    expect(await op(url.context, 'bot.button', { message: '7', row: 0, column: 0 })).toEqual({ url: 'https://webrom.cc' });
    const callback = botFixture({
      getMessage: () => botMessage(inlineRows([{ text: 'Votar', type: { _: 'inlineKeyboardButtonTypeCallback', data: 'YQ==' } }])),
      getCallbackQueryAnswer: () => ({ text: 'Voto registrado', show_alert: true }),
    });
    expect(await op(callback.context, 'bot.button', { message: '7', row: 0, column: 0 })).toEqual({ text: 'Voto registrado', showAlert: true });
    expect(sent(callback.invoke, 'getCallbackQueryAnswer').payload).toEqual({ _: 'callbackQueryPayloadData', data: 'YQ==' });
    expect(sent(callback.invoke, 'getCallbackQueryAnswer').chat_id).toBe('100');
    const copy = botFixture({ getMessage: () => botMessage(inlineRows([{ text: 'Copiar', type: { _: 'inlineKeyboardButtonTypeCopyText', text: 'IBAN1234' } }])) });
    expect(await op(copy.context, 'bot.button', { message: '7', row: 0, column: 0 })).toEqual({ copy: 'IBAN1234' });
    const user = botFixture({
      getMessage: () => botMessage(inlineRows([{ text: 'Perfil', type: { _: 'inlineKeyboardButtonTypeUser', user_id: '56' } }])),
      createPrivateChat: () => ({ _: 'chat', id: '222' }),
    });
    expect(await op(user.context, 'bot.button', { message: '7', row: 0, column: 0 })).toBe(true);
    expect(sent(user.invoke, 'createPrivateChat')).toEqual({ _: 'createPrivateChat', user_id: '56', force: false });
    expect(user.context.openChat).toHaveBeenCalledWith('222');
    const game = botFixture({
      getMessage: () => botMessage(inlineRows([{ text: 'Jugar', type: { _: 'inlineKeyboardButtonTypeCallbackGame' } }]), { content: { _: 'messageGame', game: { short_name: 'cuatro' } } }),
      getCallbackQueryAnswer: () => ({ text: '' }),
    });
    expect(await op(game.context, 'bot.button', { message: '7', row: 0, column: 0 })).toEqual({ text: '', showAlert: false });
    expect(sent(game.invoke, 'getCallbackQueryAnswer').payload).toEqual({ _: 'callbackQueryPayloadGame', game_short_name: 'cuatro' });
    const webapp = botFixture({
      getMessage: () => botMessage(inlineRows([{ text: 'Abrir', type: { _: 'inlineKeyboardButtonTypeWebApp', url: 'https://t.me/gif_bot/app' } }])),
      openWebApp: () => ({ _: 'webAppInfo', url: { _: 'webAppUrl', url: 'https://t.me/gif_bot/app?startapp=x' }, launch_id: 'l1' }),
    });
    // `NativeBridge.java:1193`: TDLib devuelve la dirección con sus parámetros y la web la entrega al navegador.
    expect(await op(webapp.context, 'bot.button', { message: '7', row: 0, column: 0 })).toEqual({ url: 'https://t.me/gif_bot/app?startapp=x' });
    expect(sent(webapp.invoke, 'openWebApp')).toMatchObject({
      chat_id: '100', bot_user_id: '55', url: 'https://t.me/gif_bot/app',
      parameters: { _: 'webAppOpenParameters', application_name: 'WRGram', mode: { _: 'webAppOpenModeFullSize' } },
    });
  });

  it('la Mini App del teclado de respuestas va por getWebAppUrl y las guardas son las del puente', async () => {
    const inline = { text: 'Abrir', type: { _: 'inlineKeyboardButtonTypeWebApp', url: 'https://t.me/gif_bot/app' } };
    const keyboard = botFixture({
      getMessage: () => botMessage(replyRows([{ text: 'Abrir', type: { _: 'keyboardButtonTypeWebApp', url: 'https://t.me/gif_bot/app' } }])),
      getChat: () => ({ _: 'chat', id: '100', reply_markup_message_id: 7, type: { _: 'chatTypePrivate', user_id: '55' } }),
      getWebAppUrl: () => ({ _: 'webAppUrl', url: 'https://t.me/gif_bot/app?startapp=k' }),
    });
    expect(await op(keyboard.context, 'bot.button', { message: '7', row: 0, column: 0, keyboard: true })).toEqual({ url: 'https://t.me/gif_bot/app?startapp=k' });
    expect(sent(keyboard.invoke, 'getWebAppUrl')).toMatchObject({ bot_user_id: '55', url: 'https://t.me/gif_bot/app' });
    // `:1190`: lo que Android no hospeda en un chat secreto tampoco lo abre la web.
    const secret = botFixture({ getMessage: () => botMessage(inlineRows([inline])) }, { chatOf: async () => ({ _: 'chat', id: '100', type: { _: 'chatTypeSecret' } }) });
    await expect(op(secret.context, 'bot.button', { message: '7', row: 0, column: 0 })).rejects.toThrow('Las Mini Apps no se pueden abrir en chats secretos.');
    // `:1192`: sin remitente identificado no hay bot al que pedirle la dirección.
    const ghost = botFixture({ getMessage: () => botMessage(inlineRows([inline]), { sender_id: { _: 'messageSenderChat', chat_id: '100' } }) });
    await expect(op(ghost.context, 'bot.button', { message: '7', row: 0, column: 0 })).rejects.toThrow('Telegram no identificó al bot que publica esta Mini App.');
    // `:1193`: el autor tiene que seguir siendo un bot, y `:1193` niega con su frase si dejó de serlo.
    const human = botFixture({ getMessage: () => botMessage(inlineRows([inline])), getUser: () => ({ _: 'user', id: '55', type: { _: 'userTypeRegular' } }) });
    await expect(op(human.context, 'bot.button', { message: '7', row: 0, column: 0 })).rejects.toThrow('El autor de este botón ya no es un bot.');
    // La dirección la pone Telegram: sin ella no se inventa ninguna.
    const empty = botFixture({ getMessage: () => botMessage(inlineRows([inline])) });
    await expect(op(empty.context, 'bot.button', { message: '7', row: 0, column: 0 })).rejects.toThrow('Telegram no devolvió la dirección de la Mini App.');
  });

  it('el botón que pide contraseña no la inventa: espera la escrita', async () => {
    const answers = {
      getMessage: () => botMessage(inlineRows([{ text: 'Firmar', type: { _: 'inlineKeyboardButtonTypeCallbackWithPassword', data: 'YQ==' } }])),
      getCallbackQueryAnswer: () => ({ text: 'Firmado' }),
    };
    const empty = botFixture(answers);
    await expect(op(empty.context, 'bot.button', { message: '7', row: 0, column: 0 })).rejects.toThrow(/contraseña/);
    expect(empty.invoke.mock.calls.some(([query]) => query._ === 'getCallbackQueryAnswer')).toBe(false);
    const asked = botFixture(answers);
    expect(await op(asked.context, 'bot.button', { message: '7', row: 0, column: 0, password: 'secreta' })).toEqual({ text: 'Firmado', showAlert: false });
    expect(sent(asked.invoke, 'getCallbackQueryAnswer').payload).toEqual({ _: 'callbackQueryPayloadDataWithPassword', data: 'YQ==', password: 'secreta' });
  });

  it('el inicio con Telegram pide confirmación y solo entonces pide el enlace', async () => {
    const button = { text: 'Entrar', type: { _: 'inlineKeyboardButtonTypeLoginUrl', id: 3, url: 'https://webrom.cc' } };
    const confirmation = () => ({ _: 'loginUrlInfoRequestConfirmation', domain: 'webrom.cc', request_write_access: true });
    const asked = botFixture({ getMessage: () => botMessage(inlineRows([button])), getLoginUrlInfo: confirmation });
    expect(await op(asked.context, 'bot.button', { message: '7', row: 0, column: 0 })).toEqual({ loginConfirm: { domain: 'webrom.cc', requestWriteAccess: true } });
    expect(asked.invoke.mock.calls.some(([query]) => query._ === 'getLoginUrl')).toBe(false);
    const granted = botFixture({ getMessage: () => botMessage(inlineRows([button])), getLoginUrlInfo: confirmation, getLoginUrl: () => ({ _: 'loginUrl', url: 'https://webrom.cc/ok?auth=1' }) });
    expect(await op(granted.context, 'bot.button', { message: '7', row: 0, column: 0, writeAccess: true })).toEqual({ url: 'https://webrom.cc/ok?auth=1' });
    expect(sent(granted.invoke, 'getLoginUrl')).toEqual({ _: 'getLoginUrl', chat_id: '100', message_id: 7, button_id: 3, allow_write_access: true });
    const direct = botFixture({ getMessage: () => botMessage(inlineRows([button])), getLoginUrlInfo: () => ({ _: 'loginUrlInfoOpen', url: 'https://webrom.cc/autologin' }) });
    expect(await op(direct.context, 'bot.button', { message: '7', row: 0, column: 0 })).toEqual({ url: 'https://webrom.cc/autologin' });
    const refused = botFixture({ getMessage: () => botMessage(inlineRows([button])), getLoginUrlInfo: () => ({ _: 'loginUrlInfoReject' }) });
    await expect(op(refused.context, 'bot.button', { message: '7', row: 0, column: 0 })).rejects.toThrow(/no compatible/);
  });
});

describe('bots: búsqueda inline', () => {
  const switchButton = (target: Record<string, any>, query = 'gato') => ({ text: 'Buscar', type: { _: 'inlineKeyboardButtonTypeSwitchInline', query, target_chat: target } });
  const results = (count: number, offset = '') => ({
    inline_query_id: 'q1', next_offset: offset,
    results: Array.from({ length: count }, (_, index) => ({
      _: 'inlineQueryResultArticle', id: `r${index}`, title: `Resultado ${index}`,
      description: 'Bajada', url: 'https://webrom.cc',
    })),
  });

  it('el botón inline consulta al bot del mensaje y guarda el lote tras un token', async () => {
    const { context, invoke, published } = botFixture({
      getMessage: () => botMessage(inlineRows([switchButton({ _: 'targetChatCurrent' })])),
      getInlineQueryResults: () => results(3, ''),
    });
    const page = await op(context, 'bot.button', { message: '7', row: 0, column: 0 });
    expect(page).toMatchObject({ inline: true, bot: 'Giphy', query: 'gato', target: 'Ana', hasMore: false });
    expect(page.results.map((row: Record<string, any>) => [row.index, row.title])).toEqual([[0, 'Resultado 0'], [1, 'Resultado 1'], [2, 'Resultado 2']]);
    expect(sent(invoke, 'getInlineQueryResults')).toEqual({ _: 'getInlineQueryResults', bot_user_id: '55', chat_id: '100', query: 'gato', offset: '' });
    expect(context.inlineBatches?.get(page.token)).toMatchObject({ queryId: 'q1', owner: '9', origin: '100', target: '100' });
    // Un artículo sin miniatura no publica nada: la lista se pinta con su texto.
    expect(published.filter(item => item)).toHaveLength(0);
  });

  it('las fotos del lote se anuncian para que la ruta de medios las sirva', async () => {
    const { context, published } = botFixture({
      getMessage: () => botMessage(inlineRows([switchButton({ _: 'targetChatCurrent' })])),
      getInlineQueryResults: () => ({
        inline_query_id: 'q1', next_offset: '',
        results: [{ _: 'inlineQueryResultPhoto', id: 'p1', title: 'Gato', photo: { sizes: [{ width: 90, height: 90, photo: { _: 'file', id: 401 } }] } }],
      }),
    });
    const page = await op(context, 'bot.button', { message: '7', row: 0, column: 0 });
    expect(page.results[0].media).toMatchObject({ id: 401, kind: 'image' });
    expect(published).toHaveLength(1);
    expect(published[0]).toMatchObject({ id: 401 });
  });

  it('sigue la página y suelta el lote al enviar, una sola vez', async () => {
    const { context, invoke } = botFixture({
      getMessage: () => botMessage(inlineRows([switchButton({ _: 'targetChatCurrent' })])),
      getInlineQueryResults: (query) => (query.offset === '' ? results(2, 'p2') : results(2, '')),
    });
    const first = await op(context, 'bot.button', { message: '7', row: 0, column: 0 });
    expect(first.hasMore).toBe(true);
    const more = await op(context, 'bot.inline.more', { token: first.token });
    expect(sent(invoke, 'getInlineQueryResults').offset).toBe('p2');
    expect(more.results).toHaveLength(4);
    expect(more.hasMore).toBe(false);
    expect(await op(context, 'bot.inline.send', { token: first.token, index: 3 })).toBe(true);
    expect(sent(invoke, 'sendInlineQueryResultMessage')).toEqual({
      _: 'sendInlineQueryResultMessage', chat_id: '100', topic_id: null, reply_to: null, options: null,
      query_id: 'q1', result_id: 'r1', hide_via_bot: false,
    });
    expect(context.refreshHistory).toHaveBeenCalled();
    // El lote ya no está: repetir el clic no manda el mismo resultado dos veces.
    await expect(op(context, 'bot.inline.send', { token: first.token, index: 3 })).rejects.toThrow(/caducaron/);
    await expect(op(context, 'bot.inline.more', { token: first.token })).rejects.toThrow(/caducaron/);
  });

  it('un destino distinto abre el chat al enviar', async () => {
    const { context, invoke } = botFixture({
      getMessage: () => botMessage(inlineRows([switchButton({ _: 'targetChatChosen', types: CHAT_TYPES })])),
      getChat: (query) => (query.chat_id === '300'
        ? { _: 'chat', id: '300', title: 'Equipo', type: { _: 'chatTypeBasicGroup', basic_group_id: '8' } }
        : { _: 'chat', id: '100', title: 'Ana', type: { _: 'chatTypePrivate', user_id: '55' } }),
      getInlineQueryResults: () => results(1, ''),
    });
    const asked = await op(context, 'bot.button', { message: '7', row: 0, column: 0 });
    expect(asked).toMatchObject({ selectChat: true, bot: 'Giphy', allowUserChats: true, allowGroupChats: true, allowBotChats: false, allowChannelChats: false });
    const page = await op(context, 'bot.inline.choose', { token: asked.token, chat: '300' });
    expect(page).toMatchObject({ inline: true, target: 'Equipo', hasMore: false });
    expect(await op(context, 'bot.inline.send', { token: page.token, index: 0 })).toBe(true);
    expect(context.openChat).toHaveBeenCalledWith('300');
    expect(sent(invoke, 'getInlineQueryResults').chat_id).toBe('300');
  });

  it('la selección caduca, se cancela y no sirve un chat que el bot no acepta', async () => {
    const chosen = () => botFixture({
      getMessage: () => botMessage(inlineRows([switchButton({ _: 'targetChatChosen', types: CHAT_TYPES })])),
      getChat: (query) => (query.chat_id === '400'
        ? { _: 'chat', id: '400', title: 'Avisos', type: { _: 'chatTypeSupergroup', supergroup_id: '9', is_channel: true } }
        : { _: 'chat', id: '100', title: 'Ana', type: { _: 'chatTypePrivate', user_id: '55' } }),
      getInlineQueryResults: () => results(1, ''),
    });
    const cancel = chosen();
    const asked = await op(cancel.context, 'bot.button', { message: '7', row: 0, column: 0 });
    expect(await op(cancel.context, 'bot.inline.cancel', { token: asked.token })).toBe(true);
    expect(cancel.context.inlineSelections?.size).toBe(0);
    await expect(op(cancel.context, 'bot.inline.choose', { token: asked.token, chat: '100' })).rejects.toThrow(/caducó/);
    const blocked = chosen();
    const askedAgain = await op(blocked.context, 'bot.button', { message: '7', row: 0, column: 0 });
    await expect(op(blocked.context, 'bot.inline.choose', { token: askedAgain.token, chat: '400' })).rejects.toThrow(/no permite enviar resultados/);
    // Un botón editado desde que se abrió el selector: el token viejo ya no representa al mismo botón.
    const edited = botFixture({
      getMessage: () => botMessage(inlineRows([switchButton({ _: 'targetChatChosen', types: CHAT_TYPES })])),
      getInlineQueryResults: () => results(1, ''),
    });
    const pending = await op(edited.context, 'bot.button', { message: '7', row: 0, column: 0 });
    edited.context.inlineSelections!.set(pending.token, { ...edited.context.inlineSelections!.get(pending.token)!, expiresAt: Date.now() - 1 });
    await expect(op(edited.context, 'bot.inline.choose', { token: pending.token, chat: '100' })).rejects.toThrow(/caducó/);
  });

  it('el botón cambió de consulta o de tipos y el lote se queda sin dueño', async () => {
    // El destino permitido es el chat privado de un bot: si no, el rechazo llegaría por el tipo de chat
    // y la prueba no diría nada del botón.
    const allowed = { ...CHAT_TYPES, allow_bot_chats: true };
    let reads = 0;
    const changed = botFixture({
      getMessage: () => botMessage(inlineRows([switchButton({ _: 'targetChatChosen', types: allowed }, ++reads === 1 ? 'gato' : 'perro')])),
      getInlineQueryResults: () => results(1, ''),
    });
    const asked = await op(changed.context, 'bot.button', { message: '7', row: 0, column: 0 });
    await expect(op(changed.context, 'bot.inline.choose', { token: asked.token, chat: '100' })).rejects.toThrow(/Vuelve a pulsarlo/);
    // Un lote de otra cuenta no se puede seguir aunque el token llegue intacto.
    const other = botFixture({
      getMessage: () => botMessage(inlineRows([switchButton({ _: 'targetChatChosen', types: CHAT_TYPES })])),
      getInlineQueryResults: () => results(1, ''),
    });
    const held = await op(other.context, 'bot.button', { message: '7', row: 0, column: 0 });
    other.context.inlineSelections!.set(held.token, { ...other.context.inlineSelections!.get(held.token)!, owner: '10' });
    await expect(op(other.context, 'bot.inline.choose', { token: held.token, chat: '100' })).rejects.toThrow(/caducó/);
  });

  it('la búsqueda desde la barra del bot usa el bot que Telegram encontró', async () => {
    const { context, invoke } = botFixture({
      searchPublicChat: () => ({ _: 'chat', id: '55', title: 'Giphy', type: { _: 'chatTypePrivate', user_id: '55' } }),
      getInlineQueryResults: () => results(2, ''),
    });
    const page = await op(context, 'bot.inline.query', { bot: '@gif_bot', query: 'gatos' });
    expect(page).toMatchObject({ inline: true, bot: 'Giphy', query: 'gatos', target: 'Ana', hasMore: false });
    expect(sent(invoke, 'searchPublicChat')).toEqual({ _: 'searchPublicChat', username: 'gif_bot' });
    expect(sent(invoke, 'getInlineQueryResults').bot_user_id).toBe('55');
  });

  it('un usuario que no es bot o está restringido no se consulta', async () => {
    const found = { searchPublicChat: () => ({ _: 'chat', id: '55', title: 'Ana', type: { _: 'chatTypePrivate', user_id: '55' } }) };
    const regular = botFixture({ ...found, getUser: () => ({ _: 'user', id: '55', first_name: 'Ana', type: { _: 'userTypeRegular' } }) });
    await expect(op(regular.context, 'bot.inline.query', { bot: 'ana_per', query: 'hola' })).rejects.toThrow(/no es un bot inline/);
    const group = botFixture({ ...found, searchPublicChat: () => ({ _: 'chat', id: '300', title: 'Equipo', type: { _: 'chatTypeBasicGroup', basic_group_id: '8' } }) });
    await expect(op(group.context, 'bot.inline.query', { bot: 'equipo_es', query: 'hola' })).rejects.toThrow(/no es un bot inline/);
    const blocked = botFixture({ ...found, getUser: () => ({ _: 'user', id: '55', first_name: 'Giphy', type: { _: 'userTypeBot' }, restriction_info: { _: 'restrictionReason', restriction_reason: 'spam' } }) });
    await expect(op(blocked.context, 'bot.inline.query', { bot: 'gif_bot', query: 'hola' })).rejects.toThrow(/no está disponible/);
    await expect(op(regular.context, 'bot.inline.query', { bot: 'x', query: 'hola' })).rejects.toThrow(/Nombre de usuario no válido/);
  });

  it('un lote inventado, caducado o de otra conversación no se sigue', async () => {
    const { context } = botFixture({
      getMessage: () => botMessage(inlineRows([switchButton({ _: 'targetChatCurrent' })])),
      getInlineQueryResults: () => results(1, ''),
    });
    await expect(op(context, 'bot.inline.more', { token: 'no-existe' })).rejects.toThrow(/no es válido/);
    await expect(op(context, 'bot.inline.send', { token: '../../sesiones/hash', index: 0 })).rejects.toThrow(/no es válido/);
    const page = await op(context, 'bot.button', { message: '7', row: 0, column: 0 });
    // La página venía sin cursor: no hay más resultados que pedir.
    await expect(op(context, 'bot.inline.more', { token: page.token })).rejects.toThrow(/No hay más resultados/);
    const batch = context.inlineBatches!.get(page.token)!;
    batch.expiresAt = Date.now() - 1;
    await expect(op(context, 'bot.inline.more', { token: page.token })).rejects.toThrow(/caducaron/);
    const moved = botFixture({
      getMessage: () => botMessage(inlineRows([switchButton({ _: 'targetChatCurrent' })])),
      getInlineQueryResults: () => results(1, ''),
    });
    const other = await op(moved.context, 'bot.button', { message: '7', row: 0, column: 0 });
    moved.context.activeId = () => '101';
    await expect(op(moved.context, 'bot.inline.more', { token: other.token })).rejects.toThrow(/caducaron/);
  });

  it('el hueco del resultado tiene que estar en la lista que se mostró', async () => {
    const { context, invoke } = botFixture({
      getMessage: () => botMessage(inlineRows([switchButton({ _: 'targetChatCurrent' })])),
      getInlineQueryResults: () => results(2, ''),
    });
    const page = await op(context, 'bot.button', { message: '7', row: 0, column: 0 });
    await expect(op(context, 'bot.inline.send', { token: page.token, index: 9 })).rejects.toThrow(/lista que te mostró el bot/);
    expect(invoke.mock.calls.some(([query]) => query._ === 'sendInlineQueryResultMessage')).toBe(false);
    await expect(op(context, 'bot.inline.send', { token: page.token, index: '0' })).rejects.toThrow();
  });

  it('un chat secreto o un destino fuera de los tipos del botón se niega al enviar', async () => {
    const { context, invoke } = botFixture({
      getMessage: () => botMessage(inlineRows([switchButton({ _: 'targetChatChosen', types: CHAT_TYPES })])),
      getChat: (query) => (query.chat_id === '500'
        ? { _: 'chat', id: '500', title: 'Secreto', type: { _: 'chatTypeSecret', secret: 'x' } }
        : { _: 'chat', id: '100', title: 'Ana', type: { _: 'chatTypePrivate', user_id: '55' } }),
      getInlineQueryResults: () => results(1, ''),
    });
    const asked = await op(context, 'bot.button', { message: '7', row: 0, column: 0 });
    await expect(op(context, 'bot.inline.choose', { token: asked.token, chat: '500' })).rejects.toThrow(/no permite enviar resultados/);
    expect(invoke.mock.calls.some(([query]) => query._ === 'getInlineQueryResults')).toBe(false);
  });

  it('el enlace interno de un botón inline se niega y un destino raro también', async () => {
    const settings = botFixture({ getMessage: () => botMessage(inlineRows([switchButton({ _: 'targetChatInternalLink', link: { _: 'internalLinkTypeSettings' } })])) });
    await expect(op(settings.context, 'bot.button', { message: '7', row: 0, column: 0 })).rejects.toThrow(/confirmar ese destino/);
    const nothing = botFixture({ getMessage: () => botMessage(inlineRows([switchButton({ _: 'targetChatChosen', types: { allow_user_chats: false, allow_bot_chats: false, allow_group_chats: false, allow_channel_chats: false } })])) });
    await expect(op(nothing.context, 'bot.button', { message: '7', row: 0, column: 0 })).rejects.toThrow(/ningún tipo de chat/);
    const unknown = botFixture({ getMessage: () => botMessage(inlineRows([switchButton({ _: 'targetChatSomethingElse' })])) });
    await expect(op(unknown.context, 'bot.button', { message: '7', row: 0, column: 0 })).rejects.toThrow(/destino interno/);
    const noBot = botFixture({
      getMessage: () => botMessage(inlineRows([switchButton({ _: 'targetChatCurrent' })]), { via_bot_user_id: 0, sender_id: { _: 'messageSenderChat', chat_id: '100' } }),
    });
    await expect(op(noBot.context, 'bot.button', { message: '7', row: 0, column: 0 })).rejects.toThrow(/no identificó el bot/);
    const secretChat = botFixture({
      getChat: () => ({ _: 'chat', id: '100', title: 'Secreto', type: { _: 'chatTypeSecret', secret: 'x' } }),
      getMessage: () => botMessage(inlineRows([switchButton({ _: 'targetChatCurrent' })])),
    });
    await expect(op(secretChat.context, 'bot.button', { message: '7', row: 0, column: 0 })).rejects.toThrow(/chats secretos/);
  });

  it('un botón sin tipo conocido se niega en vez de adivinar', async () => {
    const { context } = botFixture({ getMessage: () => botMessage(inlineRows([{ text: 'Comprar', type: { _: 'inlineKeyboardButtonTypeBuy' } }])) });
    await expect(op(context, 'bot.button', { message: '7', row: 0, column: 0 })).rejects.toThrow(/aún no está disponible/);
  });
});

/** Un anuncio crudo, con la forma que `getChatSponsoredMessages` devuelve a la sesión. */
const adDto = (over: Record<string, any> = {}) => ({
  _: 'sponsoredMessage', message_id: 41, is_recommended: false, can_be_reported: true,
  title: 'Anuncio', button_text: 'Ver', additional_info: '', accent_color_id: 1, background_custom_emoji_id: '0',
  content: { _: 'messageText', text: { text: 'Texto patrocinado', entities: [] } },
  sponsor: { _: 'advertisementSponsor', url: 'https://webrom.cc/anuncio', info: 'Webrom' },
  ...over,
});

function adFixture(ads: Record<string, any>[], answers: Record<string, (query: Record<string, any>) => Record<string, any>> = {}, over: Partial<WebOperationContext> = {}) {
  const { context, invoke } = fixture({
    invoke: vi.fn(async (query: Record<string, any>) => {
      const hit = answers[query._];
      if (hit) return hit(query);
      return { _: 'ok' };
    }),
    sponsoredAds: new Map(ads.map(ad => [String(ad.message_id), ad])),
    ...over,
  });
  return { context, invoke };
}

describe('los anuncios patrocinados del chat', () => {
  it('marcar como visto usa el chat abierto y su fuente de historial', async () => {
    const { context, invoke } = adFixture([adDto()]);
    expect(await op(context, 'sponsored.view', { chat: '100', id: '41' })).toBe(true);
    expect(sent(invoke, 'viewMessages')).toEqual({ _: 'viewMessages', chat_id: '100', message_ids: ['41'], source: { _: 'messageSourceChatHistory' } });
  });

  it('un anuncio de otro chat o ya retirado no se toca', async () => {
    const { context, invoke } = adFixture([adDto()]);
    await expect(op(context, 'sponsored.view', { chat: '300', id: '41' })).rejects.toThrow(/conversación abierta/);
    await expect(op(context, 'sponsored.view', { chat: '100', id: '42' })).rejects.toThrow(/ya no está disponible/);
    expect(invoke).not.toHaveBeenCalled();
  });

  it('abrir el anuncio entrega la dirección de Telegram y avisa del clic', async () => {
    const { context, invoke } = adFixture([adDto()]);
    expect(await op(context, 'sponsored.open', { chat: '100', id: '41' })).toEqual({ url: 'https://webrom.cc/anuncio' });
    expect(sent(invoke, 'clickChatSponsoredMessage')).toMatchObject({ _: 'clickChatSponsoredMessage', chat_id: '100', message_id: '41', is_media_click: false });
  });

  it('un patrocinador sin dirección publicable se niega sin avisar del clic', async () => {
    const cases = [
      { url: 'javascript:alert(1)' }, { url: 'https://usuario:clave@webrom.cc' }, { url: '' }, { url: 'no-es-url' },
      { url: `https://webrom.cc/${'x'.repeat(2100)}` },
    ];
    for (const sponsor of cases) {
      const { context, invoke } = adFixture([adDto({ sponsor: { _: 'advertisementSponsor', url: sponsor.url, info: 'Webrom' } })]);
      await expect(op(context, 'sponsored.open', { chat: '100', id: '41' })).rejects.toThrow(/no publicó el enlace/);
      expect(invoke.mock.calls.some(([query]) => query._ === 'clickChatSponsoredMessage')).toBe(false);
    }
    const sinSponsor = adFixture([adDto({ sponsor: null })]);
    await expect(op(sinSponsor.context, 'sponsored.open', { chat: '100', id: '41' })).rejects.toThrow(/no publicó el enlace/);
  });

  it('reintentar deja hacer a la sesión, que es la que sabe dónde anuncia Telegram', async () => {
    const { context } = adFixture([]);
    expect(await op(context, 'sponsored.retry', {})).toBe(true);
    expect(context.retrySponsored).toHaveBeenCalledTimes(1);
  });

  it('el ajuste se lee de la cuenta y sin Premium no se puede desactivar', async () => {
    const { context, invoke } = adFixture([]);
    expect(await op(context, 'sponsored.settings', { accountId: '9' })).toEqual({ premium: false, canDisable: false, enabled: true });
    expect(sent(invoke, 'getUserFullInfo').user_id).toBe('9');
    const premium = adFixture([], {
      getMe: () => ({ _: 'user', id: '9', first_name: 'Ana', type: { _: 'userTypeRegular' }, is_premium: true }),
      getUserFullInfo: () => ({ has_sponsored_messages_enabled: false }),
    });
    expect(await op(premium.context, 'sponsored.settings', { accountId: '9' })).toEqual({ premium: true, canDisable: true, enabled: false });
  });

  it('el ajuste solo lo acepta la cuenta que está delante', async () => {
    const { context, invoke } = adFixture([]);
    await expect(op(context, 'sponsored.settings', {})).rejects.toThrow(/La cuenta cambió/);
    await expect(op(context, 'sponsored.settings', { accountId: '12' })).rejects.toThrow(/La cuenta cambió/);
    await expect(op(context, 'sponsored.settings.set', { accountId: '12', enabled: false })).rejects.toThrow(/La cuenta cambió/);
    expect(invoke).not.toHaveBeenCalled();
  });

  it('desactivar los anuncios exige Premium y devuelve el estado que Telegram dejó', async () => {
    const normal = adFixture([]);
    await expect(op(normal.context, 'sponsored.settings.set', { accountId: '9', enabled: false })).rejects.toThrow(/cuentas Premium/);
    expect(normal.invoke.mock.calls.some(([query]) => query._ === 'toggleHasSponsoredMessagesEnabled')).toBe(false);
    const premium = adFixture([], {
      getMe: () => ({ _: 'user', id: '9', first_name: 'Ana', type: { _: 'userTypeRegular' }, is_premium: true }),
      getUserFullInfo: () => ({ has_sponsored_messages_enabled: false }),
    });
    expect(await op(premium.context, 'sponsored.settings.set', { accountId: '9', enabled: false })).toEqual({ premium: true, canDisable: true, enabled: false });
    expect(sent(premium.invoke, 'toggleHasSponsoredMessagesEnabled').has_sponsored_messages_enabled).toBe(false);
    // Android tira los anuncios leídos al cambiar el ajuste: la lista vieja ya no vale nada.
    expect(premium.context.retrySponsored).toHaveBeenCalledTimes(1);
    const roto = adFixture([], { getMe: () => ({ _: 'user', id: '9', is_premium: true }) });
    await expect(op(roto.context, 'sponsored.settings.set', { accountId: '9', enabled: 'no' as never })).rejects.toThrow(/Ajuste de publicidad no válido/);
  });

  it('la denuncia empieza sin identificador y Telegram puede pedir un motivo', async () => {
    const step = {
      _: 'reportSponsoredResultOptionRequired', title: '¿Qué pasa con el anuncio?',
      options: [
        { _: 'reportOption', id: 'bWVudWly', text: 'Es engañoso' },
        { _: 'reportOption', id: 'c2V4dWFs', text: 'Contiene sexual' },
        { _: 'reportOption', id: '', text: 'Se descarta sin identificador' },
      ],
    };
    const { context, invoke } = adFixture([adDto()], { reportChatSponsoredMessage: () => step });
    const first = await op(context, 'sponsored.report', { chatId: '100', id: '41', accountId: '9' });
    expect(sent(invoke, 'reportChatSponsoredMessage').option_id).toBe('');
    expect(first.options).toEqual([{ index: 0, text: 'Es engañoso' }, { index: 1, text: 'Contiene sexual' }]);
    expect(first.title).toBe('¿Qué pasa con el anuncio?');
    expect(first.token).toMatch(/^[0-9a-f-]{36}$/);
    // Los bytes reales se quedan en la sesión: la pantalla solo vio posiciones.
    expect(JSON.stringify(first)).not.toContain('bWVudWly');

    await op(context, 'sponsored.report', { chatId: '100', id: '41', accountId: '9', token: first.token, option: 1 });
    expect(sent(invoke, 'reportChatSponsoredMessage').option_id).toBe('c2V4dWFs');
    // El paso se consume: el mismo token no puede denunciar dos veces.
    await expect(op(context, 'sponsored.report', { chatId: '100', id: '41', accountId: '9', token: first.token, option: 0 }))
      .rejects.toThrow(/caducaron/);
  });

  it('los resultados de la denuncia se traducen en lo que la pantalla puede afirmar', async () => {
    const done = adFixture([adDto()], { reportChatSponsoredMessage: () => ({ _: 'reportSponsoredResultOk' }) });
    expect(await op(done.context, 'sponsored.report', { chatId: '100', id: '41', accountId: '9' })).toEqual({ reported: true, hidden: false });
    const hidden = adFixture([adDto()], { reportChatSponsoredMessage: () => ({ _: 'reportSponsoredResultAdsHidden' }) });
    expect(await op(hidden.context, 'sponsored.report', { chatId: '100', id: '41', accountId: '9' })).toEqual({ reported: true, hidden: true });
    expect(hidden.context.retrySponsored).toHaveBeenCalledTimes(1);
    const premium = adFixture([adDto()], { reportChatSponsoredMessage: () => ({ _: 'reportSponsoredResultPremiumRequired' }) });
    await expect(op(premium.context, 'sponsored.report', { chatId: '100', id: '41', accountId: '9' })).rejects.toThrow(/requiere Premium/);
    const failed = adFixture([adDto()], { reportChatSponsoredMessage: () => ({ _: 'reportSponsoredResultFailed' }) });
    await expect(op(failed.context, 'sponsored.report', { chatId: '100', id: '41', accountId: '9' })).rejects.toThrow(/pudo tramitar/);
    const raro = adFixture([adDto()], { reportChatSponsoredMessage: () => ({ _: 'reportChatResultOk' }) });
    await expect(op(raro.context, 'sponsored.report', { chatId: '100', id: '41', accountId: '9' })).rejects.toThrow(/no está disponible/);
  });

  it('un anuncio que no se puede denunciar, o de otra cuenta, no llega a TDLib', async () => {
    const silent = adFixture([adDto({ can_be_reported: false })]);
    await expect(op(silent.context, 'sponsored.report', { chatId: '100', id: '41', accountId: '9' })).rejects.toThrow(/no admite esta operación/);
    expect(silent.invoke).not.toHaveBeenCalled();
    const gone = adFixture([]);
    await expect(op(gone.context, 'sponsored.report', { chatId: '100', id: '41', accountId: '9' })).rejects.toThrow(/no admite esta operación/);
    const moved = adFixture([adDto()], {}, { activeId: () => '300' });
    await expect(op(moved.context, 'sponsored.report', { chatId: '100', id: '41', accountId: '9' })).rejects.toThrow(/conversación abierta/);
  });

  it('un token de paso inventado o fuera de rango no se convierte en bytes para TDLib', async () => {
    const step = {
      _: 'reportSponsoredResultOptionRequired', title: 'Motivo',
      options: [{ _: 'reportOption', id: 'bWVudWly', text: 'Es engañoso' }],
    };
    const { context, invoke } = adFixture([adDto()], { reportChatSponsoredMessage: () => step });
    for (const token of ['1', '../../sesiones/hash', '6F1C2D3E-4B5A-4C6D-8E9F-0A1B2C3D4E5F', '6f1c2d3e-4b5a-4c6d-8e9f-0a1b2c3d4e5e']) {
      await expect(op(context, 'sponsored.report', { chatId: '100', id: '41', accountId: '9', token, option: 0 })).rejects.toThrow(/no es válido|caducaron/);
    }
    const real = await op(context, 'sponsored.report', { chatId: '100', id: '41', accountId: '9' });
    for (const option of [-1, 1, 1.5, '0', undefined]) {
      await expect(op(context, 'sponsored.report', { chatId: '100', id: '41', accountId: '9', token: real.token, option })).rejects.toThrow(/opciones que te mostró/);
    }
    // Ninguna de esas formas llegó a TDLib: solo se llamó al pedir la lista de motivos.
    expect(invoke.mock.calls.filter(([query]) => query._ === 'reportChatSponsoredMessage')).toHaveLength(1);
  });

  it('el paso caducado, el de otro anuncio o el de otra cuenta se rechazan', async () => {
    const step = {
      _: 'reportSponsoredResultOptionRequired', title: 'Motivo',
      options: [{ _: 'reportOption', id: 'bWVudWly', text: 'Es engañoso' }],
    };
    const { context, invoke } = adFixture([adDto()], { reportChatSponsoredMessage: () => step });
    const first = await op(context, 'sponsored.report', { chatId: '100', id: '41', accountId: '9' });
    const flows = context.sponsoredReports as Map<string, any>;
    expect(flows.get(first.token).ids).toEqual(['bWVudWly']);
    flows.get(first.token).expiresAt = Date.now() - 1;
    await expect(op(context, 'sponsored.report', { chatId: '100', id: '41', accountId: '9', token: first.token, option: 0 })).rejects.toThrow(/caducaron/);
    const vivo = await op(context, 'sponsored.report', { chatId: '100', id: '41', accountId: '9' });
    flows.get(vivo.token).id = '42';
    await expect(op(context, 'sponsored.report', { chatId: '100', id: '41', accountId: '9', token: vivo.token, option: 0 })).rejects.toThrow(/caducaron/);
    const ajeno = await op(context, 'sponsored.report', { chatId: '100', id: '41', accountId: '9' });
    flows.get(ajeno.token).owner = '12';
    await expect(op(context, 'sponsored.report', { chatId: '100', id: '41', accountId: '9', token: ajeno.token, option: 0 })).rejects.toThrow(/caducaron/);
    expect(invoke.mock.calls.filter(([query]) => query._ === 'reportChatSponsoredMessage')).toHaveLength(3);
  });
});

/** El chat denunciado: `can_be_reported` y el título los pone Telegram. */
const chatReportable = (over: Record<string, any> = {}) => ({
  _: 'chat', id: '100', title: 'Sala de gatos', type: { _: 'chatTypeSupergroup', supergroup_id: '4' },
  can_be_reported: true, ...over,
});

/** Un mensaje ya cargado, en la forma que la sesión guarda del chat abierto. */
const cargado = (id: number, over: Record<string, any> = {}) => ({
  messageId: id, chatId: '100', sender: 'Ana', text: `Mensaje ${id}`, kind: 'text', web: { status: 'sent' }, ...over,
});

function reportFixture(answers: Record<string, (query: Record<string, any>) => Record<string, any>> = {}, over: Partial<WebOperationContext> = {}) {
  const mensajes = [cargado(7), cargado(8)];
  const { context, invoke } = fixture({
    invoke: vi.fn(async (query: Record<string, any>) => {
      const hit = answers[query._];
      if (hit) return hit(query);
      if (query._ === 'getChat') return chatReportable();
      if (query._ === 'getMessageProperties') return { _: 'messageProperties', can_report_chat: true };
      return { _: 'ok' };
    }),
    reportFlows: new Map<string, any>(),
    history: () => mensajes,
    ...over,
  });
  return { context, invoke, mensajes, flows: (context as Record<string, any>).reportFlows as Map<string, any> };
}

/** Los resultados que TDLib va devolviendo, en orden; el último se repite si la prueba pide más. */
function reportQueue(cola: Record<string, any>[]) {
  return { reportChat: () => (cola.length > 1 ? (cola.shift() as Record<string, any>) : cola[0]) };
}

describe('la denuncia de un chat o de un mensaje', () => {
  it('pide revisión antes de escribir y no abre dos denuncias a la vez', async () => {
    const { context, invoke, flows } = reportFixture();
    const first = await op(context, 'chat.report', { id: '100', accountId: '9' });
    expect(first).toMatchObject({
      step: 'confirm', title: 'Denunciar chat · Sala de gatos',
      text: expect.stringContaining('No se bloquea a nadie ni se borra contenido automáticamente.'),
    });
    expect(first.token).toMatch(/^[0-9a-f-]{36}$/);
    expect(invoke.mock.calls.map(([query]) => query._)).toEqual(['getChat']);
    const [flow] = [...flows.values()];
    expect(flow).toMatchObject({ owner: '9', chat: '100', messageMode: false, ids: [], pending: '', steps: 0 });
    await expect(op(context, 'chat.report', { id: '100', accountId: '9' })).rejects.toThrow(/Ya hay una denuncia abierta/);
  });

  it('denunciar un mensaje abre el flujo con ese mensaje ya puesto', async () => {
    const { context, flows } = reportFixture();
    const first = await op(context, 'message.report', { id: '7', chatId: '100', accountId: '9' });
    expect(first).toMatchObject({ step: 'confirm', title: 'Denunciar mensaje · Sala de gatos' });
    expect([...flows.values()][0]).toMatchObject({ messageMode: true, ids: [7] });
  });

  it('niega el chat que Telegram no abre a denuncias, el secreto y la cuenta que no es esta', async () => {
    const cerrado = reportFixture({ getChat: () => chatReportable({ can_be_reported: false }) });
    await expect(op(cerrado.context, 'chat.report', { id: '100', accountId: '9' })).rejects.toThrow(/no permite denunciar este chat/);
    const secreto = reportFixture({ getChat: () => chatReportable({ type: { _: 'chatTypeSecret', secret: 1 } }) });
    await expect(op(secreto.context, 'chat.report', { id: '100', accountId: '9' })).rejects.toThrow(/chats secretos/);
    const { context, invoke } = reportFixture();
    await expect(op(context, 'chat.report', { id: '100' })).rejects.toThrow(/La cuenta cambió/);
    await expect(op(context, 'chat.report', { id: '100', accountId: '12' })).rejects.toThrow(/La cuenta cambió/);
    expect(invoke).not.toHaveBeenCalled();
  });

  it('un mensaje de otro chat o que Telegram ya no acepta como prueba no se denuncia', async () => {
    const { context, invoke } = reportFixture();
    await expect(op(context, 'message.report', { id: '7', chatId: '200', accountId: '9' })).rejects.toThrow(/La conversación cambió/);
    expect(invoke).not.toHaveBeenCalled();
    const flojo = reportFixture({ getMessageProperties: () => ({ _: 'messageProperties', can_report_chat: false }) });
    await expect(op(flojo.context, 'message.report', { id: '7', chatId: '100', accountId: '9' })).rejects.toThrow(/ya no se puede denunciar/);
  });

  it('la confirmación manda el primer envío y cierra el flujo al aceptar Telegram', async () => {
    const { context, invoke, flows } = reportFixture(reportQueue([{ _: 'reportChatResultOk' }]));
    const first = await op(context, 'message.report', { id: '7', chatId: '100', accountId: '9' });
    expect(await op(context, 'chat.report', { id: '100', accountId: '9', token: first.token, confirm: true })).toBe(true);
    expect(invoke).toHaveBeenLastCalledWith({ _: 'reportChat', chat_id: '100', option_id: '', message_ids: [7], text: '' });
    expect(flows.size).toBe(0);
    await expect(op(context, 'chat.report', { id: '100', accountId: '9', token: first.token, confirm: true })).rejects.toThrow(/caducó/);
  });

  it('cancelar deja la denuncia sin enviar y libera el puesto', async () => {
    const { context, invoke, flows } = reportFixture();
    const first = await op(context, 'chat.report', { id: '100', accountId: '9' });
    expect(await op(context, 'chat.report', { id: '100', accountId: '9', token: first.token, cancel: true })).toBe(false);
    expect(invoke.mock.calls.map(([query]) => query._)).toEqual(['getChat']);
    expect(flows.size).toBe(0);
    await expect(op(context, 'chat.report', { id: '100', accountId: '9' })).resolves.toMatchObject({ step: 'confirm' });
  });

  it('los motivos se ofertan por posición y sus bytes no salen del servidor', async () => {
    const cola = [
      { _: 'reportChatResultOptionRequired', title: 'Motivo', options: [{ _: 'reportOption', id: 'cm9ibw==', text: 'Spam' }, { _: 'reportOption', id: 'b3Rybw==', text: 'Otro' }] },
      { _: 'reportChatResultOk' },
    ];
    const { context, invoke, flows } = reportFixture(reportQueue(cola));
    const first = await op(context, 'chat.report', { id: '100', accountId: '9' });
    const step = await op(context, 'chat.report', { id: '100', accountId: '9', token: first.token, confirm: true });
    expect(step).toEqual({
      step: 'options', title: 'Motivo', token: first.token,
      options: [{ index: 0, text: 'Spam' }, { index: 1, text: 'Otro' }],
    });
    expect(JSON.stringify(step)).not.toContain('cm9ibw==');
    expect([...flows.values()][0].options).toEqual(['cm9ibw==', 'b3Rybw==']);
    expect(await op(context, 'chat.report', { id: '100', accountId: '9', token: first.token, option: 1 })).toBe(true);
    expect(invoke).toHaveBeenLastCalledWith({ _: 'reportChat', chat_id: '100', option_id: 'b3Rybw==', message_ids: [], text: '' });
  });

  it('una respuesta fuera de su paso, con índice inventado o con token ajeno no llega a Telegram', async () => {
    const cola = [
      { _: 'reportChatResultOptionRequired', title: 'Motivo', options: [{ _: 'reportOption', id: 'cm9ibw==', text: 'Spam' }] },
      { _: 'reportChatResultOk' },
    ];
    const { context, invoke, flows } = reportFixture(reportQueue(cola));
    const first = await op(context, 'chat.report', { id: '100', accountId: '9' });
    await expect(op(context, 'chat.report', { id: '100', accountId: '9', token: first.token, option: 0 })).rejects.toThrow(/paso de denuncia no está disponible/);
    const step = await op(context, 'chat.report', { id: '100', accountId: '9', token: first.token, confirm: true });
    await expect(op(context, 'chat.report', { id: '100', accountId: '9', token: step.token, option: 4 })).rejects.toThrow();
    await expect(op(context, 'chat.report', { id: '100', accountId: '9', token: step.token, option: '0' })).rejects.toThrow();
    const forjado = '00000000-0000-4000-8000-000000000000';
    await expect(op(context, 'chat.report', { id: '100', accountId: '9', token: forjado, confirm: true })).rejects.toThrow(/caducó/);
    await expect(op(context, 'chat.report', { id: '100', accountId: '9', token: 'no-es-un-token', confirm: true })).rejects.toThrow();
    flows.get(step.token).owner = '12';
    await expect(op(context, 'chat.report', { id: '100', accountId: '9', token: step.token, option: 0 })).rejects.toThrow(/caducó/);
    expect(invoke.mock.calls.filter(([query]) => query._ === 'reportChat')).toHaveLength(1);
  });

  it('los detalles obligatorios los pide Telegram y viajan recortados', async () => {
    const cola = [{ _: 'reportChatResultTextRequired', option_id: 'bm9kZQ==', is_optional: false }, { _: 'reportChatResultOk' }];
    const { context, invoke } = reportFixture(reportQueue(cola));
    const first = await op(context, 'chat.report', { id: '100', accountId: '9' });
    const step = await op(context, 'chat.report', { id: '100', accountId: '9', token: first.token, confirm: true });
    expect(step).toEqual({ step: 'text', title: 'Detalles para Telegram', text: 'Detalles de la denuncia', optional: false, token: first.token });
    await expect(op(context, 'chat.report', { id: '100', accountId: '9', token: step.token, text: '   ' })).rejects.toThrow(/Telegram solicita detalles/);
    await expect(op(context, 'chat.report', { id: '100', accountId: '9', token: step.token, text: `  ${'d'.repeat(1024)}  ` })).rejects.toThrow();
    expect(await op(context, 'chat.report', { id: '100', accountId: '9', token: step.token, text: '  Anuncios en bucle  ' })).toBe(true);
    expect(invoke).toHaveBeenLastCalledWith({ _: 'reportChat', chat_id: '100', option_id: 'bm9kZQ==', message_ids: [], text: 'Anuncios en bucle' });
  });

  it('cuando Telegram es opcional, un vacío también cierra la denuncia', async () => {
    const cola = [{ _: 'reportChatResultTextRequired', option_id: 'bm9kZQ==', is_optional: true }, { _: 'reportChatResultOk' }];
    const { context, invoke } = reportFixture(reportQueue(cola));
    const first = await op(context, 'chat.report', { id: '100', accountId: '9' });
    const step = await op(context, 'chat.report', { id: '100', accountId: '9', token: first.token, confirm: true });
    expect(step).toMatchObject({ optional: true, text: 'Detalles (opcional)' });
    expect(await op(context, 'chat.report', { id: '100', accountId: '9', token: step.token, text: '' })).toBe(true);
    expect(invoke).toHaveBeenLastCalledWith({ _: 'reportChat', chat_id: '100', option_id: 'bm9kZQ==', message_ids: [], text: '' });
  });

  it('los mensajes para la prueba salen de lo cargado, sin temporales ni envíos pendientes', async () => {
    const cola = [{ _: 'reportChatResultMessagesRequired' }, { _: 'reportChatResultOk' }];
    const { context, invoke, mensajes } = reportFixture(reportQueue(cola));
    mensajes.push(
      cargado(9, { kind: 'temporary' }), cargado(10, { kind: 'service' }), cargado(11, { web: { status: 'pending' } }),
      cargado(12, { text: 'x'.repeat(300) }),
    );
    const first = await op(context, 'chat.report', { id: '100', accountId: '9' });
    const step = await op(context, 'chat.report', { id: '100', accountId: '9', token: first.token, confirm: true });
    expect(step).toMatchObject({ step: 'messages', title: 'Mensajes para denunciar · hasta 20', hint: 'Elige entre 1 y 20 mensajes.' });
    expect(step.messages.map((item: Record<string, any>) => item.label)).toEqual(['Ana: Mensaje 7', 'Ana: Mensaje 8', `Ana: ${'x'.repeat(135)}…`]); // HH: `ChatReportFlow.java:106` cierra la etiqueta con punto.
    expect(step.messages[2].label).toHaveLength(141);
    expect(step.messages[0]).toEqual({ index: 0, label: 'Ana: Mensaje 7' });
    expect(await op(context, 'chat.report', { id: '100', accountId: '9', token: step.token, messages: [2, 0] })).toBe(true);
    expect(invoke).toHaveBeenLastCalledWith({ _: 'reportChat', chat_id: '100', option_id: '', message_ids: [12, 7], text: '' });
  });

  it('las posiciones de los mensajes no se inventan ni se pasan de veinte', async () => {
    const cola = [{ _: 'reportChatResultMessagesRequired' }, { _: 'reportChatResultOk' }];
    const { context, invoke } = reportFixture(reportQueue(cola));
    const first = await op(context, 'chat.report', { id: '100', accountId: '9' });
    const step = await op(context, 'chat.report', { id: '100', accountId: '9', token: first.token, confirm: true });
    for (const value of [[], [7], ['7'], [0, 1, 2], Array.from({ length: 21 }, (_, index) => index % 2)]) {
      await expect(op(context, 'chat.report', { id: '100', accountId: '9', token: step.token, messages: value })).rejects.toThrow(/Elige entre 1 y 20 mensajes/);
    }
    expect(invoke.mock.calls.filter(([query]) => query._ === 'reportChat')).toHaveLength(1);
  });

  it('la lista de mensajes caduca si la persona cerró la conversación', async () => {
    const cola = [{ _: 'reportChatResultMessagesRequired' }, { _: 'reportChatResultOk' }];
    const { context, flows } = reportFixture(reportQueue(cola), { activeId: () => '100' });
    const first = await op(context, 'chat.report', { id: '100', accountId: '9' });
    const step = await op(context, 'chat.report', { id: '100', accountId: '9', token: first.token, confirm: true });
    context.activeId = () => '200';
    await expect(op(context, 'chat.report', { id: '100', accountId: '9', token: step.token, messages: [0] })).rejects.toThrow(/Abre la conversación/);
    expect(flows.size).toBe(0);
  });

  it('un chat que perdió los mensajes ofertados no abre el paso', async () => {
    const cola = [{ _: 'reportChatResultMessagesRequired' }];
    const { context, mensajes } = reportFixture(reportQueue(cola));
    mensajes.length = 0;
    const first = await op(context, 'chat.report', { id: '100', accountId: '9' });
    await expect(op(context, 'chat.report', { id: '100', accountId: '9', token: first.token, confirm: true })).rejects.toThrow(/No hay mensajes cargados/);
    expect((context as Record<string, any>).reportFlows.size).toBe(0);
  });

  it('veinte pasos es el techo: al vigésimo primero se cierra sin escribir', async () => {
    const { context, invoke, flows } = reportFixture(reportQueue([{ _: 'reportChatResultOk' }]));
    const first = await op(context, 'chat.report', { id: '100', accountId: '9' });
    const flow = [...flows.values()][0];
    flow.steps = 20;
    await expect(op(context, 'chat.report', { id: '100', accountId: '9', token: first.token, confirm: true })).rejects.toThrow(/demasiados pasos/);
    expect(invoke.mock.calls.filter(([query]) => query._ === 'reportChat')).toHaveLength(0);
    expect(flows.size).toBe(0);
  });
});

/** El chat público que devuelve TDLib, con el título que la pantalla tiene que repetir. */
const chatPublico = (over: Record<string, any> = {}) => ({
  _: 'chat', id: '300', title: 'Astronomía en Chile', type: { _: 'chatTypeSupergroup', supergroup_id: '8', is_channel: true }, ...over,
});

/**
 * El router de enlaces con TDLib simulado: cada prueba pone la respuesta del `getInternalLinkType` y, si hace
 * falta, la del método que ese brazo encadena. Lo que se mide es qué se pregunta, qué se abre y qué se niega a
 * escribir sin confirmación, que es lo que hace `NativeBridge.java:891-1010` en Android.
 */
function linkFixture(type: Record<string, any>, answers: Record<string, (query: Record<string, any>) => Record<string, any>> = {}, over: Partial<WebOperationContext> = {}) {
  const { context, invoke } = fixture({
    invoke: vi.fn(async (query: Record<string, any>) => {
      const hit = answers[query._];
      if (hit) return hit(query);
      if (query._ === 'getInternalLinkType') return type;
      if (query._ === 'searchPublicChat') return chatPublico();
      if (query._ === 'getChat') return chatPublico();
      if (query._ === 'getChatBoostLinkInfo') return { _: 'chatBoostLinkInfo', is_public: true, chat_id: '300' };
      if (query._ === 'createPrivateChat') return chatPublico({ title: 'Bot de seguridad' });
      return { _: 'ok' };
    }),
    ...over,
  });
  const asked = (name: string) => invoke.mock.calls.filter(([query]) => query._ === name);
  return { context, invoke, asked, abiertos: context.openChat as ReturnType<typeof vi.fn> };
}

describe('el enlace de Telegram por el puente', () => {
  it('cierra una dirección que no es de Telegram sin preguntarle nada a TDLib', async () => {
    const { context, invoke, abiertos } = linkFixture({ _: 'internalLinkTypeSettings' });
    await expect(op(context, 'telegram.link', { url: 'https://example.com/ana' })).rejects.toThrow(/Solo se admiten enlaces de Telegram/);
    await expect(op(context, 'telegram.link', {})).rejects.toThrow(/Solo se admiten enlaces de Telegram/);
    expect(invoke.mock.calls).toHaveLength(0);
    expect(abiertos).not.toHaveBeenCalled();
  });

  it('los dos brazos que son solo pantalla no abren chat', async () => {
    const settings = linkFixture({ _: 'internalLinkTypeSettings' });
    expect(await op(settings.context, 'telegram.link', { url: 'https://t.me/settings' })).toEqual({ action: 'settings' });
    expect(settings.asked('getInternalLinkType')).toHaveLength(1);
    expect(settings.abiertos).not.toHaveBeenCalled();
    const buscador = linkFixture({ _: 'internalLinkTypeSearch' });
    expect(await op(buscador.context, 'telegram.link', { url: 'tg://search' })).toEqual({ action: 'search' });
    expect(buscador.abiertos).not.toHaveBeenCalled();
  });

  it('Guardados se crea y se abre con el chat de la propia cuenta', async () => {
    const { context, asked, abiertos } = linkFixture({ _: 'internalLinkTypeSavedMessages' }, {
      createPrivateChat: () => ({ _: 'chat', id: '9', title: 'Guardados' }),
    });
    expect(await op(context, 'telegram.link', { url: 'https://t.me/saved' })).toEqual({ action: 'saved', chatId: '9', title: 'Guardados' });
    expect(asked('createPrivateChat')[0][0]).toMatchObject({ user_id: '9' });
    expect(abiertos).toHaveBeenCalledWith('9');
  });

  it('el token de pago y el borrador de un chat público se niegan antes de abrir nada', async () => {
    const impagado = linkFixture({ _: 'internalLinkTypePublicChat', chat_username: 'ana_perez', unpaid_messages_token: 'AAH' });
    await expect(op(impagado.context, 'telegram.link', { url: 'https://t.me/ana_perez?starttoken=1' })).rejects.toThrow(/token de pago/);
    expect(impagado.asked('searchPublicChat')).toHaveLength(0);
    const borrador = linkFixture({ _: 'internalLinkTypePublicChat', chat_username: 'ana_perez', draft_text: 'Hola, ¿qué tal?' });
    await expect(op(borrador.context, 'telegram.link', { url: 'https://t.me/ana_perez?text=Hola' })).rejects.toThrow(/incluye un borrador/);
    expect(borrador.abiertos).not.toHaveBeenCalled();
  });

  it('un usuario público se abre con el título que dio Telegram', async () => {
    const { context, asked, abiertos } = linkFixture({ _: 'internalLinkTypePublicChat', chat_username: 'astronomia_cl' });
    expect(await op(context, 'telegram.link', { url: 'https://t.me/astronomia_cl' }))
      .toEqual({ action: 'chat', chatId: '300', title: 'Astronomía en Chile' });
    expect(asked('searchPublicChat')[0][0]).toEqual({ _: 'searchPublicChat', username: 'astronomia_cl' });
    expect(abiertos).toHaveBeenCalledWith('300');
  });

  it('el nombre inválido se corta sin gastar una búsqueda', async () => {
    const { context, asked } = linkFixture({ _: 'internalLinkTypePublicChat', chat_username: 'no vale' });
    await expect(op(context, 'telegram.link', { url: 'https://t.me/no%20vale' })).rejects.toThrow(/usuario válido/);
    expect(asked('searchPublicChat')).toHaveLength(0);
  });

  it('el enlace de mensaje abre la conversación y señala el número', async () => {
    const { context, asked, abiertos } = linkFixture({ _: 'internalLinkTypeMessage', url: 'https://t.me/c/1234/51' }, {
      getMessageLinkInfo: () => ({ _: 'messageLinkInfo', is_public: false, chat_id: '300', message: { _: 'message', id: 51, chat_id: '300' } }),
    });
    expect(await op(context, 'telegram.link', { url: 'https://t.me/c/1234/51' }))
      .toEqual({ action: 'message', chatId: '300', title: 'Astronomía en Chile', messageId: '51' });
    expect(asked('getMessageLinkInfo')[0][0]).toEqual({ _: 'getMessageLinkInfo', url: 'https://t.me/c/1234/51' });
    // `loadAround`, no la última página: la persona quiere ver ese mensaje.
    expect(abiertos).toHaveBeenCalledWith('300', 51);
  });

  it('sin fila solo se abre el chat, y sin chat se dice que no se encontró', async () => {
    const sinMensaje = linkFixture({ _: 'internalLinkTypeMessage', url: 'https://t.me/a/9' }, {
      getMessageLinkInfo: () => ({ _: 'messageLinkInfo', chat_id: '300', message: null }),
    });
    expect(await op(sinMensaje.context, 'telegram.link', { url: 'https://t.me/a/9' }))
      .toEqual({ action: 'chat', chatId: '300', title: 'Astronomía en Chile' });
    expect(sinMensaje.abiertos).toHaveBeenCalledWith('300', undefined);
    const sinChat = linkFixture({ _: 'internalLinkTypeMessage', url: 'https://t.me/a/9' }, {
      getMessageLinkInfo: () => ({ _: 'messageLinkInfo', chat_id: 0, message: null }),
    });
    await expect(op(sinChat.context, 'telegram.link', { url: 'https://t.me/a/9' })).rejects.toThrow(/No se encontró el mensaje/);
    expect(sinChat.abiertos).not.toHaveBeenCalled();
  });

  it('la historia se comprueba en Telegram antes de prometer que se abre', async () => {
    const { context, asked, abiertos } = linkFixture({ _: 'internalLinkTypeStory', story_poster_username: 'ana_perez', story_id: 12 });
    expect(await op(context, 'telegram.link', { url: 'https://t.me/user/12' }))
      .toEqual({ action: 'story', chatId: '300', title: 'Astronomía en Chile', storyId: 12 });
    expect(asked('getStory')[0][0]).toEqual({ _: 'getStory', story_poster_chat_id: '300', story_id: 12, only_local: false });
    expect(abiertos).toHaveBeenCalledWith('300');
    const mala = linkFixture({ _: 'internalLinkTypeStory', story_poster_username: 'x', story_id: 12 });
    await expect(op(mala.context, 'telegram.link', { url: 'https://t.me/x/12' })).rejects.toThrow(/historia válida/);
    expect(mala.asked('searchPublicChat')).toHaveLength(0);
  });

  it('el pack de stickers se enseña sin añadirlo a la cuenta', async () => {
    const { context, invoke, abiertos } = linkFixture({ _: 'internalLinkTypeStickerSet', sticker_set_name: 'Gatos_wr' }, {
      searchStickerSet: () => ({ _: 'stickerSet', id: '55', name: 'Gatos_wr', title: 'Gatos de WRGram', is_installed: false }),
    });
    expect(await op(context, 'telegram.link', { url: 'https://t.me/addstickers/Gatos_wr' }))
      .toEqual({ action: 'sticker', title: 'Gatos de WRGram', installed: false });
    // Android añade el pack detrás de un `Dialogs`; aquí no hay escritura que confirmar.
    expect(invoke.mock.calls.filter(([query]) => query._ === 'changeStickerSet')).toHaveLength(0);
    expect(abiertos).not.toHaveBeenCalled();
    const sucio = linkFixture({ _: 'internalLinkTypeStickerSet', sticker_set_name: '../etc' });
    await expect(op(sucio.context, 'telegram.link', { url: 'https://t.me/addstickers/x' })).rejects.toThrow(/pack de stickers válido/);
  });

  it('el impulso exige un supergrupo y devuelve el nombre del canal', async () => {
    const { context, abiertos } = linkFixture({ _: 'internalLinkTypeChatBoost', url: 'https://t.me/+boost' });
    expect(await op(context, 'telegram.link', { url: 'https://t.me/+boost' }))
      .toEqual({ action: 'boost', chatId: '300', title: 'Astronomía en Chile', channel: true });
    expect(abiertos).toHaveBeenCalledWith('300');
    const grupo = linkFixture({ _: 'internalLinkTypeChatBoost', url: 'https://t.me/+boost' }, {
      getChat: () => ({ _: 'chat', id: '300', title: 'Familia', type: { _: 'chatTypeBasicGroup', basic_group_id: '3' } }),
    });
    await expect(op(grupo.context, 'telegram.link', { url: 'https://t.me/+boost' })).rejects.toThrow(/solo existen en supergrupos/);
    const huero = linkFixture({ _: 'internalLinkTypeChatBoost', url: 'https://t.me/+boost' }, {
      getChatBoostLinkInfo: () => ({ _: 'chatBoostLinkInfo', is_public: true, chat_id: 0 }),
    });
    await expect(op(huero.context, 'telegram.link', { url: 'https://t.me/+boost' })).rejects.toThrow(/no apunta a un chat accesible/);
  });

  it('el título de un impulso se corta donde lo corta Android', async () => {
    const largo = `c${'a'.repeat(200)}`;
    const { context } = linkFixture({ _: 'internalLinkTypeChatBoost', url: 'https://t.me/+boost' }, {
      getChat: () => ({ _: 'chat', id: '300', title: largo, type: { _: 'chatTypeSupergroup', supergroup_id: '8', is_channel: false } }),
    });
    const result = await op(context, 'telegram.link', { url: 'https://t.me/+boost' });
    expect(result.title).toBe(`${largo.slice(0, 180)}…`);
    expect(result.channel).toBe(false);
  });

  it('el bot ofrece el /start y no lo envía hasta que la pantalla confirma', async () => {
    const { context, invoke, abiertos } = linkFixture({ _: 'internalLinkTypeBotStart', bot_username: 'gatos_bot', start_parameter: 'ref7' }, {
      getUser: () => ({ _: 'user', id: '55', first_name: 'Gatos', last_name: 'Bot', type: { _: 'userTypeBot' } }),
      searchPublicChat: () => chatPublico({ title: 'Gatos Bot', type: { _: 'chatTypePrivate', user_id: '55' } }),
      sendBotStartMessage: () => ({ _: 'message', id: 91, chat_id: '300' }),
    });
    expect(await op(context, 'telegram.link', { url: 'https://t.me/gatos_bot?start=ref7' }))
      .toEqual({ action: 'bot_preview', title: 'Gatos Bot', parameter: true });
    expect(invoke.mock.calls.filter(([query]) => query._ === 'sendBotStartMessage')).toHaveLength(0);
    expect(abiertos).not.toHaveBeenCalled();
    expect(await op(context, 'telegram.link', { url: 'https://t.me/gatos_bot?start=ref7', confirmed: true }))
      .toEqual({ action: 'bot', chatId: '300', title: 'Gatos Bot' });
    expect(invoke.mock.calls.filter(([query]) => query._ === 'sendBotStartMessage')[0][0])
      .toEqual({ _: 'sendBotStartMessage', bot_user_id: '55', chat_id: '300', parameter: 'ref7' });
    expect(abiertos).toHaveBeenCalledWith('300');
  });

  it('un usuario que no es bot no se abre como bot', async () => {
    const { context, asked } = linkFixture({ _: 'internalLinkTypeBotStart', bot_username: 'ana_perez', start_parameter: '' });
    await expect(op(context, 'telegram.link', { url: 'https://t.me/ana_perez?start=1' })).rejects.toThrow(/no apunta a un bot/);
    expect(asked('getUser')).toHaveLength(0);
    const persona = linkFixture({ _: 'internalLinkTypeBotStart', bot_username: 'ana_perez', start_parameter: '' }, {
      searchPublicChat: () => chatPublico({ type: { _: 'chatTypePrivate', user_id: '55' } }),
      getUser: () => ({ _: 'user', id: '55', first_name: 'Ana', type: { _: 'userTypeRegular' } }),
    });
    await expect(op(persona.context, 'telegram.link', { url: 'https://t.me/ana_perez' })).rejects.toThrow(/no apunta a un bot/);
  });

  it('la invitación se enseña antes de escribir y la respuesta no lleva el enlace interno', async () => {
    const { context, invoke } = linkFixture({ _: 'internalLinkTypeChatInvite', invite_link: 'https://t.me/+Aprobada91' }, {
      checkChatInviteLink: () => ({ _: 'chatInviteLinkInfo', title: 'Club de lectura', member_count: 38, creates_join_request: true }),
    });
    expect(await op(context, 'telegram.link', { url: 'https://t.me/+Aprobada91' }))
      .toEqual({ action: 'invite_preview', title: 'Club de lectura', members: 38, approval: true });
    expect(invoke.mock.calls.filter(([query]) => query._ === 'joinChatByInviteLink')).toHaveLength(0);
    // El `invite_link` lo guarda el puente: si viajara, la pantalla podría reescribirlo en la consola.
    expect(Object.keys(await op(context, 'telegram.link', { url: 'https://t.me/+Aprobada91' })).sort()).toEqual(['action', 'approval', 'members', 'title']);
  });

  it('una invitación de pago se niega sin llegar al ingreso', async () => {
    const { context, invoke } = linkFixture({ _: 'internalLinkTypeChatInvite', invite_link: 'https://t.me/+DePago93' }, {
      checkChatInviteLink: () => ({ _: 'chatInviteLinkInfo', title: 'Canal de pago', subscription_info: { can_reuse: false, form_id: '7' } }),
    });
    await expect(op(context, 'telegram.link', { url: 'https://t.me/+DePago93', confirmed: true })).rejects.toThrow(/Telegram Stars/);
    expect(invoke.mock.calls.filter(([query]) => query._ === 'joinChatByInviteLink')).toHaveLength(0);
  });

  it('confirmada, cada respuesta de Telegram tiene su acción', async () => {
    const answers = (result: Record<string, any>) => ({
      checkChatInviteLink: () => ({ _: 'chatInviteLinkInfo', title: 'Club de lectura', member_count: 38, creates_join_request: false }),
      joinChatByInviteLink: () => result,
    });
    const dentro = linkFixture({ _: 'internalLinkTypeChatInvite', invite_link: 'https://t.me/+Abierta92' }, answers({ _: 'chatJoinResultSuccess', chat_id: '300' }));
    expect(await op(dentro.context, 'telegram.link', { url: 'https://t.me/+Abierta92', confirmed: true }))
      .toEqual({ action: 'invite', chatId: '300', title: 'Astronomía en Chile' });
    expect(dentro.abiertos).toHaveBeenCalledWith('300');
    const pedida = linkFixture({ _: 'internalLinkTypeChatInvite', invite_link: 'https://t.me/+Aprobada91' }, answers({ _: 'chatJoinResultRequestSent' }));
    expect(await op(pedida.context, 'telegram.link', { url: 'https://t.me/+Aprobada91', confirmed: true }))
      .toEqual({ action: 'request_sent', title: 'Club de lectura' });
    const negada = linkFixture({ _: 'internalLinkTypeChatInvite', invite_link: 'https://t.me/+Negada90' }, answers({ _: 'chatJoinResultDeclined' }));
    expect(await op(negada.context, 'telegram.link', { url: 'https://t.me/+Negada90', confirmed: true }))
      .toEqual({ action: 'join_declined', title: 'Club de lectura' });
    const guard = linkFixture({ _: 'internalLinkTypeChatInvite', invite_link: 'https://t.me/+Bot94' }, answers({ _: 'chatJoinResultGuardBotApprovalRequired', bot_user_id: 71, query_id: 'AQ' }));
    expect(await op(guard.context, 'telegram.link', { url: 'https://t.me/+Bot94', confirmed: true }))
      .toEqual({ action: 'join_guard', title: 'Club de lectura', opened: true });
    expect(guard.abiertos).toHaveBeenCalledWith('300');
    const sinBot = linkFixture({ _: 'internalLinkTypeChatInvite', invite_link: 'https://t.me/+Bot94' }, answers({ _: 'chatJoinResultGuardBotApprovalRequired' }));
    expect(await op(sinBot.context, 'telegram.link', { url: 'https://t.me/+Bot94', confirmed: true }))
      .toEqual({ action: 'join_guard', title: 'Club de lectura', opened: false });
  });

  it('si el chat del bot de seguridad no se abre, la respuesta dice que no se abrió', async () => {
    const { context, abiertos } = linkFixture({ _: 'internalLinkTypeChatInvite', invite_link: 'https://t.me/+Bot94' }, {
      checkChatInviteLink: () => ({ _: 'chatInviteLinkInfo', title: 'Club', creates_join_request: false }),
      joinChatByInviteLink: () => ({ _: 'chatJoinResultGuardBotApprovalRequired', bot_user_id: 71, query_id: 'AQ' }),
      createPrivateChat: () => { throw new Error('CHAT_INVALID'); },
    });
    expect(await op(context, 'telegram.link', { url: 'https://t.me/+Bot94', confirmed: true }))
      .toEqual({ action: 'join_guard', title: 'Club', opened: false });
    expect(abiertos).not.toHaveBeenCalled();
  });

  it('un resultado que WRGram no conoce no se da por bueno', async () => {
    const { context, abiertos } = linkFixture({ _: 'internalLinkTypeChatInvite', invite_link: 'https://t.me/+Raro99' }, {
      checkChatInviteLink: () => ({ _: 'chatInviteLinkInfo', title: 'Club' }),
      joinChatByInviteLink: () => ({ _: 'chatJoinResultRequested' }),
    });
    await expect(op(context, 'telegram.link', { url: 'https://t.me/+Raro99', confirmed: true })).rejects.toThrow(/No se dio por hecho que entraste/);
    expect(abiertos).not.toHaveBeenCalled();
  });

  it('los tipos sin brazo se niegan con la frase de la versión', async () => {
    for (const name of ['internalLinkTypeBackground', 'internalLinkTypeGiftCollection', 'internalLinkTypeVideoChat',
      'internalLinkTypeWebApp', 'internalLinkTypeRequestManagedBot', 'internalLinkTypeMessageDraft', 'internalLinkTypeProxy']) {
      const { context, asked } = linkFixture({ _: name });
      await expect(op(context, 'telegram.link', { url: 'tg://x' }), name).rejects.toThrow(/no se puede abrir dentro de WRGram en esta versión/);
      expect(asked('searchPublicChat'), name).toHaveLength(0);
    }
  });

  it('la cuenta cambia entre el router y el brazo y nada se escribe', async () => {
    let self = '9';
    const { context, invoke, abiertos } = linkFixture(
      { _: 'internalLinkTypeBotStart', bot_username: 'gatos_bot', start_parameter: '', autostart: true },
      {
        // El `await` del router es donde Android comprueba la cuenta; aquí se cambia dentro de esa llamada.
        getInternalLinkType: () => { self = '12'; return { _: 'internalLinkTypeBotStart', bot_username: 'gatos_bot', start_parameter: '' }; },
        getUser: () => ({ _: 'user', id: '55', first_name: 'Gatos', type: { _: 'userTypeBot' } }),
        searchPublicChat: () => chatPublico({ type: { _: 'chatTypePrivate', user_id: '55' } }),
      },
      { selfId: () => self },
    );
    await expect(op(context, 'telegram.link', { url: 'https://t.me/gatos_bot?start=1', confirmed: true })).rejects.toThrow(/La cuenta cambió/);
    expect(invoke.mock.calls.filter(([query]) => query._ === 'sendBotStartMessage')).toHaveLength(0);
    expect(abiertos).not.toHaveBeenCalled();
  });
});

/**
 * La ronda CY trata del panel de historias. El puente web tenía los brazos pero leía los parámetros al revés —el
 * `id` de Android es el chat del autor y la historia viaja en `storyId`—, devolvía el `story` crudo de TDLib en lugar
 * del `OpenStory` que declara `contract.ts:59`, y en `story.reactions` pedía la lista de interacciones. Aquí se mide
 * la forma, la negativa honesta de la historia de vídeo y la marca que autoriza el cierre.
 */
const mini = { _: 'minithumbnail', width: 100, height: 100, data: 'AAAA' };
const storySizes = [
  { _: 'photoSize', type: 'size800', width: 800, height: 450, photo: { _: 'file', id: 502, size: 180_000 } },
  { _: 'photoSize', type: 'size1280', width: 1280, height: 720, photo: { _: 'file', id: 501, size: 400_000, local: { is_downloading_completed: true } } },
  { _: 'photoSize', type: 'size2560', width: 2560, height: 1440, photo: { _: 'file', id: 503, size: 6_000_000 } },
];
const STORY_MEDIA = {
  id: 501, ready: true, mime: 'image/jpeg', kind: 'image', name: 'Historia', size: 400_000,
  width: 1280, height: 720, downloadLimit: 8 * 1024 * 1024, minithumbnail: 'data:image/jpeg;base64,AAAA',
};
const tdStory = (over: Record<string, any> = {}) => ({
  _: 'story', id: 41, poster_chat_id: '300', date: 1_700_000_000,
  caption: { _: 'formattedText', text: 'Un pie largo', entities: [] },
  can_be_edited: true, can_be_deleted: true, can_toggle_is_posted_to_chat_page: true,
  is_posted_to_chat_page: false, can_be_added_to_album: true,
  content: { _: 'storyContentPhoto', photo: { _: 'photo', id: 500, minithumbnail: mini, sizes: storySizes } },
  ...over,
});
const videoStory = {
  _: 'story', id: 42, poster_chat_id: '300',
  content: { _: 'storyContentVideo', video: { _: 'storyVideo', duration: 12, video: { _: 'file', id: 601, size: 4_000_000 } } },
};

/** El puente de la historia: las respuestas de TDLib las pone el test, nunca el visitante. */
function storyFixture(answers: Record<string, (query: Record<string, any>) => Record<string, any>> = {}, story: Record<string, any> = tdStory()) {
  const table: Record<string, (query: Record<string, any>) => Record<string, any>> = {
    getChat: () => ({ _: 'chat', id: '100', title: 'Ana', type: { _: 'chatTypePrivate', user_id: '9' } }),
    getUser: () => ({ _: 'user', id: '9', first_name: 'Ana', last_name: 'Pérez' }),
    getMessage: () => ({ _: 'message', id: 7, chat_id: '100', can_be_saved: true, content: { _: 'messageStory', story_poster_chat_id: '300', story_id: 41, via_mention: false } }),
    getStory: () => story,
    ...answers,
  };
  const invoke = vi.fn(async (query: Record<string, any>) => table[query._]?.(query) ?? { _: 'ok' });
  return fixture({ invoke, storyViews: new Set<string>() });
}
const veces = (invoke: { mock: { calls: [Record<string, any>][] } }, name: string): number => invoke.mock.calls.filter(([query]) => query._ === name).length;

describe('ronda CY · abrir una historia', () => {
  it('la foto servida es la más ancha que cabe en 1280, no el original', async () => {
    const { context } = storyFixture();
    const answer = await executeWebOperation(context, 'story.open', { id: '100', storyId: 41 }) as Record<string, any>;
    expect(answer.media).toEqual(STORY_MEDIA);
  });

  it('el cuerpo es el OpenStory camelCase de la pantalla, con el chat pedido y el autor aparte', async () => {
    const { context } = storyFixture();
    expect(await executeWebOperation(context, 'story.open', { id: '100', storyId: 41 })).toEqual({
      id: 41, chatId: '100', posterChatId: '300', caption: 'Un pie largo', media: STORY_MEDIA,
      canEdit: true, canDelete: true, canToggleProfile: true, isPostedToChatPage: false, canArchive: true,
    });
  });

  it('el pie viaja recortado a los mil caracteres de Android', async () => {
    const { context } = storyFixture({}, tdStory({ caption: { _: 'formattedText', text: 'x'.repeat(1_500), entities: [] } }));
    const answer = await executeWebOperation(context, 'story.open', { id: '100', storyId: 41 }) as Record<string, any>;
    expect(String(answer.caption)).toHaveLength(1_001); // HH: los mil van más el punto de `NativeBridge.java:429`.
  });

  it('primero se lee, luego se marca como vista, y la id de imagen se anuncia', async () => {
    const { context, invoke, published } = storyFixture();
    await executeWebOperation(context, 'story.open', { id: '100', storyId: 41 });
    expect(invoke.mock.calls.map(([query]) => query._)).toEqual(['getChat', 'getStory', 'openStory']);
    expect(invoke).toHaveBeenCalledWith({ _: 'getStory', story_poster_chat_id: 100, story_id: 41, only_local: false });
    expect(invoke).toHaveBeenCalledWith({ _: 'openStory', story_poster_chat_id: 100, story_id: 41 });
    expect(published).toEqual([STORY_MEDIA]);
  });

  it('la historia abierta queda apuntada para que se pueda cerrar', async () => {
    const { context } = storyFixture();
    await executeWebOperation(context, 'story.open', { id: '100', storyId: 41 });
    expect(context.storyViews?.has('100:41')).toBe(true);
  });

  it('la historia de vídeo se abre y anuncia su archivo como documento', async () => {
    // FI: proyectado el brazo de `NativeSnapshot.java:426`, el `openStory` del puente ocurre de verdad y la media sale
    // con `kind:'video'` y su techo de documento, la clase que `/media/:id` sirve por `stream` (`tdlib.ts:2163`) en
    // lugar de leer los bytes y devolver 415 (`web-images.ts:386`). La ficha del documento la guarda el propio
    // `publishImages` al caminar el árbol (`web-images.ts:418`), y el resto del brazo es el de la foto: leer, marcar, publicar, devolver.
    const { context, invoke, published } = storyFixture({}, videoStory);
    const answer = await executeWebOperation(context, 'story.open', { id: '100', storyId: 42 }) as Record<string, any>;
    expect(answer.media).toEqual({ id: 601, ready: false, mime: 'video/mp4', kind: 'video', name: 'Video de historia', size: 4_000_000, downloadLimit: 4000 * 1024 * 1024 });
    expect(veces(invoke, 'openStory')).toBe(1);
    expect(context.storyViews?.has('100:42')).toBe(true);
    expect(published).toEqual([answer.media]);
  });

  it('una historia que no es foto ni vídeo se niega con la frase de Android y no se marca como vista', async () => {
    const { context, invoke } = storyFixture({}, { ...videoStory, id: 43, content: { _: 'storyContentUnsupported' } });
    await expect(executeWebOperation(context, 'story.open', { id: '100', storyId: 43 })).rejects.toThrow('Este formato de historia todavía no está disponible.');
    expect(veces(invoke, 'openStory')).toBe(0);
    expect(context.storyViews?.size).toBe(0);
  });

  it('el chat secreto se niega antes de preguntar a Telegram por la historia', async () => {
    const { context, invoke } = storyFixture({ getChat: () => ({ _: 'chat', id: '100', type: { _: 'chatTypeSecret' } }) });
    await expect(executeWebOperation(context, 'story.open', { id: '100', storyId: 41 })).rejects.toThrow('Los chats secretos no tienen historias compartidas en esta versión.');
    expect(veces(invoke, 'getStory')).toBe(0);
  });

  it('la historia se nombra con storyId: un número cero no se confunde con el chat', async () => {
    const { context, invoke } = storyFixture();
    await expect(executeWebOperation(context, 'story.open', { id: '100', storyId: 0 })).rejects.toThrow();
    expect(veces(invoke, 'getStory')).toBe(0);
  });

  it('la fila compartida entra por el chat del autor que escribió Telegram', async () => {
    const { context, invoke } = storyFixture();
    const answer = await executeWebOperation(context, 'message.story.open', { id: '7' }) as Record<string, any>;
    expect(answer.chatId).toBe('300');
    expect(invoke).toHaveBeenCalledWith({ _: 'getMessage', chat_id: '100', message_id: 7 });
    expect(invoke).toHaveBeenCalledWith({ _: 'getStory', story_poster_chat_id: 300, story_id: 41, only_local: false });
  });

  it.each([
    ['el mensaje se autodestruye', { self_destruct_type: { _: 'selfDestructTypeJustDownload' } }],
    ['no es una historia', { content: { _: 'messageText', text: { text: 'hola' } } }],
    ['Telegram no dejó autor', { content: { _: 'messageStory', story_poster_chat_id: 0, story_id: 41 } }],
    ['la historia no tiene número', { content: { _: 'messageStory', story_poster_chat_id: '300', story_id: 0 } }],
  ])('la fila compartida en que %s se niega con la frase de Android', async (_title, over) => {
    const { context, invoke } = storyFixture({ getMessage: () => ({ _: 'message', id: 7, chat_id: '100', can_be_saved: true, ...over }) });
    await expect(executeWebOperation(context, 'message.story.open', { id: '7' })).rejects.toThrow('Esta historia ya no está disponible.');
    expect(veces(invoke, 'getStory')).toBe(0);
  });
});

describe('ronda CY · cerrar y escribir sobre una historia', () => {
  it('solo se cierra la historia que esta sesión abrió', async () => {
    const { context, invoke } = storyFixture();
    expect(await executeWebOperation(context, 'story.close', { id: '100', storyId: 41 })).toBe(false);
    expect(veces(invoke, 'closeStory')).toBe(0);
  });

  it('abierta y cerrada: la orden llega a Telegram y la marca desaparece', async () => {
    const { context, invoke } = storyFixture();
    await executeWebOperation(context, 'story.open', { id: '100', storyId: 41 });
    expect(await executeWebOperation(context, 'story.close', { id: '100', storyId: 41 })).toBe(true);
    expect(sent(invoke, 'closeStory')).toEqual({ _: 'closeStory', story_poster_chat_id: 100, story_id: 41 });
    expect(context.storyViews?.size).toBe(0);
    expect(await executeWebOperation(context, 'story.close', { id: '100', storyId: 41 })).toBe(false);
  });

  it('sin permiso de Telegram no se elimina nada', async () => {
    const { context, invoke } = storyFixture({}, tdStory({ can_be_deleted: false }));
    await expect(executeWebOperation(context, 'story.delete', { id: '100', storyId: 41 })).rejects.toThrow('Telegram no permite eliminar esta historia.');
    expect(veces(invoke, 'deleteStory')).toBe(0);
  });

  it('eliminar se escribe contra el chat del autor y olvida la vista', async () => {
    const { context, invoke } = storyFixture();
    await executeWebOperation(context, 'story.open', { id: '100', storyId: 41 });
    expect(await executeWebOperation(context, 'story.delete', { id: '100', storyId: 41 })).toBe(true);
    expect(sent(invoke, 'deleteStory')).toEqual({ _: 'deleteStory', story_poster_chat_id: 300, story_id: 41 });
    expect(context.refreshChat).toHaveBeenCalledWith('300');
    expect(context.storyViews?.size).toBe(0);
  });

  it('sin permiso de edición el pie no se toca', async () => {
    const { context, invoke } = storyFixture({}, tdStory({ can_be_edited: false }));
    await expect(executeWebOperation(context, 'story.edit.caption', { id: '100', storyId: 41, caption: 'Otro pie' })).rejects.toThrow('Telegram no permite editar esta historia.');
    expect(veces(invoke, 'editStory')).toBe(0);
  });

  it('el pie nuevo viaja como texto formateado sin entidades', async () => {
    const { context, invoke } = storyFixture();
    expect(await executeWebOperation(context, 'story.edit.caption', { id: '100', storyId: 41, caption: 'Otro pie' })).toBe(true);
    expect(sent(invoke, 'editStory')).toEqual({
      _: 'editStory', story_poster_chat_id: 300, story_id: 41,
      caption: { _: 'formattedText', text: 'Otro pie', entities: [] },
    });
  });

  it.each([
    ['quitar el pie', { caption: '' }],
    ['un pie de mil veinte caracteres', { caption: 'x'.repeat(1_020) }],
  ])('el brazo de editar %s', async (_title, over) => {
    const { context, invoke } = storyFixture();
    expect(await executeWebOperation(context, 'story.edit.caption', { id: '100', storyId: 41, ...over })).toBe(true);
    expect(String(sent(invoke, 'editStory').caption.text)).toBe(String(over.caption ?? ''));
  });

  it('mandar el pie ausente no es lo mismo que mandarlo vacío', async () => {
    // `BridgePolicy.text:61`: sin la clave no hay cadena, y el puente se niega en lugar de borrar el pie por detrás.
    const { context, invoke } = storyFixture();
    await expect(executeWebOperation(context, 'story.edit.caption', { id: '100', storyId: 41 })).rejects.toThrow();
    expect(veces(invoke, 'editStory')).toBe(0);
  });

  it('un pie más largo de los 1024 que lee Android se rechaza antes de escribir', async () => {
    const { context, invoke } = storyFixture();
    await expect(executeWebOperation(context, 'story.edit.caption', { id: '100', storyId: 41, caption: 'x'.repeat(1_025) })).rejects.toThrow();
    expect(veces(invoke, 'getStory')).toBe(0);
  });

  it('la visibilidad se niega cuando la historia ya caducó', async () => {
    const { context, invoke } = storyFixture({}, tdStory({ can_toggle_is_posted_to_chat_page: false }));
    await expect(executeWebOperation(context, 'story.profile.toggle', { id: '100', storyId: 41, keep: true })).rejects.toThrow('Telegram no permite cambiar la visibilidad de esta historia después de caducar.');
    expect(veces(invoke, 'toggleStoryIsPostedToChatPage')).toBe(0);
  });

  it('conservar en el perfil escribe la bandera que pidió la pantalla', async () => {
    const { context, invoke } = storyFixture();
    expect(await executeWebOperation(context, 'story.profile.toggle', { id: '100', storyId: 41, keep: true })).toBe(true);
    expect(sent(invoke, 'toggleStoryIsPostedToChatPage')).toEqual({
      _: 'toggleStoryIsPostedToChatPage', story_poster_chat_id: 300, story_id: 41, is_posted_to_chat_page: true,
    });
    await expect(executeWebOperation(context, 'story.profile.toggle', { id: '100', storyId: 41 })).rejects.toThrow();
  });

  it('reaccionar escribe el emoji contra el chat del autor', async () => {
    const { context, invoke } = storyFixture();
    expect(await executeWebOperation(context, 'story.react', { id: '100', storyId: 41, emoji: '❤️', customEmojiId: '' })).toBe(true);
    expect(sent(invoke, 'setStoryReaction')).toEqual({
      _: 'setStoryReaction', story_poster_chat_id: 300, story_id: 41,
      reaction_type: { _: 'reactionTypeEmoji', emoji: '❤️' }, update_recent_reactions: true,
    });
  });

  it('un emoji personalizado viaja por su identificador, no por el texto', async () => {
    const { context, invoke } = storyFixture();
    await executeWebOperation(context, 'story.react', { id: '100', storyId: 41, emoji: '', customEmojiId: '1234567890123456789' });
    expect(sent(invoke, 'setStoryReaction').reaction_type).toEqual({ _: 'reactionTypeCustomEmoji', custom_emoji_id: '1234567890123456789' });
  });

  it('quitar la reacción manda el tipo nulo', async () => {
    const { context, invoke } = storyFixture();
    await executeWebOperation(context, 'story.react', { id: '100', storyId: 41, remove: true });
    expect(sent(invoke, 'setStoryReaction').reaction_type).toBeNull();
  });

  it.each([
    ['sin emoji ni personalizado', { emoji: '', customEmojiId: '' }, 'Elige una reacción.'],
    ['un personalizado que no son cifras', { emoji: '', customEmojiId: 'gato' }, 'Identificador no válido.'],
    ['un personalizado de veinte cifras', { emoji: '', customEmojiId: '1'.repeat(20) }, 'Identificador no válido.'],
    ['un personalizado de veintiún caracteres', { emoji: '', customEmojiId: '1'.repeat(21) }, 'Identificador no válido.'],
  ])('la reacción %s se niega sin escribir en Telegram', async (_title, over, frase) => {
    const { context, invoke } = storyFixture();
    await expect(executeWebOperation(context, 'story.react', { id: '100', storyId: 41, ...over })).rejects.toThrow(frase);
    expect(veces(invoke, 'setStoryReaction')).toBe(0);
  });
});

describe('ronda CY · reacciones, interacciones y la lista del chat', () => {
  const ana = { _: 'user', id: '9', first_name: 'Ana', last_name: 'Pérez' };
  const available = (over: Record<string, any> = {}) => ({
    _: 'availableReactions',
    top_reactions: [
      { _: 'availableReaction', type: { _: 'reactionTypeEmoji', emoji: '❤️' }, needs_premium: false },
      { _: 'availableReaction', type: { _: 'reactionTypeCustomEmoji', custom_emoji_id: '777' }, needs_premium: true },
      { _: 'availableReaction', type: { _: 'reactionTypeEmoji' }, needs_premium: false },
    ],
    recent_reactions: [{ _: 'availableReaction', type: { _: 'reactionTypePaid' }, needs_premium: false }],
    allow_custom_emoji: true,
    ...over,
  });

  it('las reacciones disponibles salen de la fila de veinte de Android', async () => {
    const { context, invoke } = storyFixture();
    await executeWebOperation(context, 'story.reactions', {});
    expect(sent(invoke, 'getStoryAvailableReactions')).toEqual({ _: 'getStoryAvailableReactions', row_size: 20 });
  });

  it('la proyección deja fuera lo que la pantalla no sabe reenviar', async () => {
    const { context } = storyFixture({ getStoryAvailableReactions: () => available() });
    expect(await executeWebOperation(context, 'story.reactions', {})).toEqual({
      top: [
        { kind: 'emoji', emoji: '❤️', needsPremium: false },
        { kind: 'custom', customEmojiId: '777', needsPremium: true },
        { kind: 'emoji', emoji: '', needsPremium: false },
      ],
      recent: [], allowCustom: true,
    });
  });

  it.each([
    ['reactionUnavailabilityReasonAnonymousAdministrator', 'Los administradores anónimos no pueden reaccionar.'],
    ['reactionUnavailabilityReasonGuest', 'Los invitados no pueden reaccionar.'],
    ['reactionUnavailabilityReasonRestricted', 'Telegram restringió las reacciones en esta historia.'],
    ['reactionUnavailabilityReasonUnknown', 'No se puede reaccionar a esta historia.'],
  ])('el motivo %s se traduce con la frase de Android', async (reason, frase) => {
    const { context } = storyFixture({ getStoryAvailableReactions: () => available({ unavailability_reason: { _: reason } }) });
    expect((await executeWebOperation(context, 'story.reactions', {}) as Record<string, any>).restriction).toBe(frase);
  });

  it('sin motivo no viaja la clave, para que la pantalla no pinte un aviso vacío', async () => {
    const { context } = storyFixture();
    expect(Object.keys(await executeWebOperation(context, 'story.reactions', {}) as Record<string, any>)).toEqual(['top', 'recent', 'allowCustom']);
  });

  it('las interacciones se piden como las pide Android: cincuenta, sin preferir reenvíos', async () => {
    const { context, invoke } = storyFixture();
    await executeWebOperation(context, 'story.interactions', { id: '100', storyId: 41 });
    expect(sent(invoke, 'getStoryInteractions')).toEqual({
      _: 'getStoryInteractions', story_id: 41, query: '', only_contacts: false, prefer_forwards: false,
      prefer_with_reaction: false, offset: '', limit: 50,
    });
  });

  it('las banderas de filtro y la búsqueda viajan con sus topes', async () => {
    const { context, invoke } = storyFixture();
    await executeWebOperation(context, 'story.interactions', { storyId: 41, contacts: true, reactions: true, query: 'Ana', offset: 'abc' });
    const query = sent(invoke, 'getStoryInteractions');
    expect([query.only_contacts, query.prefer_with_reaction, query.query, query.offset]).toEqual([true, true, 'Ana', 'abc']);
  });

  it('el recuento y las tres clases de fila salen del cuerpo de Telegram', async () => {
    const { context } = storyFixture({
      getStoryInteractions: () => ({
        _: 'storyInteractions', total_count: 12, total_reaction_count: 4, total_forward_count: 2, next_offset: 'sig',
        interactions: [
          { _: 'storyInteraction', actor_id: { _: 'messageSenderUser', user_id: '11' }, interaction_date: 1_700_000_100, type: { _: 'storyInteractionTypeView', chosen_reaction_type: { _: 'reactionTypeEmoji', emoji: '🔥' } } },
          { _: 'storyInteraction', actor_id: { _: 'messageSenderChat', chat_id: '400' }, interaction_date: 1_700_000_090, type: { _: 'storyInteractionTypeForward' } },
          { _: 'storyInteraction', actor_id: { _: 'messageSenderUser', user_id: '11' }, interaction_date: 1_700_000_080, type: { _: 'storyInteractionTypeRepost' } },
          { _: 'storyInteraction', actor_id: { _: 'messageSenderUser', user_id: '501' }, interaction_date: 1_700_000_070, type: { _: 'storyInteractionTypeView' } },
        ],
      }),
      getUser: (query: Record<string, any>) => (query.user_id === '11' ? ana : { _: 'ok' }),
      getChat: (query: Record<string, any>) => (query.chat_id === '400' ? { _: 'chat', id: '400', title: 'Canal de Ana' } : { _: 'ok' }),
    });
    expect(await executeWebOperation(context, 'story.interactions', { storyId: 41 })).toEqual({
      total: 12, forwards: 2, reactions: 4, next: 'sig',
      items: [
        { name: 'Ana Pérez', date: 1_700_000_100, type: 'view', emoji: '🔥', customEmojiId: '' },
        { name: 'Canal de Ana', date: 1_700_000_090, type: 'forward' },
        { name: 'Ana Pérez', date: 1_700_000_080, type: 'repost' },
        { name: 'Usuario de Telegram', date: 1_700_000_070, type: 'view' },
      ],
    });
  });

  it('las cuatro palabras del autor son las de `TdSession.java:1310-1317`', async () => {
    const fila = (actor: Record<string, any>) => ({ _: 'storyInteractions', interactions: [{ _: 'storyInteraction', actor_id: actor, interaction_date: 5, type: { _: 'storyInteractionTypeView' } }] });
    const casos: [string, Record<string, any>, string][] = [
      ['la cuenta propia', fila({ _: 'messageSenderUser', user_id: '9' }), 'Tú'],
      ['la persona sin nombre pero con usuario', fila({ _: 'messageSenderUser', user_id: '11' }), '@analista'],
      ['el chat que no llegó', fila({ _: 'messageSenderChat', chat_id: '400' }), 'Conversación'],
      ['un remitente que no es ni persona ni chat', fila({ _: 'messageSenderBot', bot_id: '3' }), 'Telegram'],
    ];
    for (const [titulo, respuesta, nombre] of casos) {
      const { context, invoke } = storyFixture({
        getStoryInteractions: () => respuesta,
        getUser: () => ({ _: 'user', id: '11', usernames: { active_usernames: ['analista'] } }),
        getChat: () => { throw new Error('el chat no llegó al puente'); },
      });
      const answer = await executeWebOperation(context, 'story.interactions', { storyId: 41 }) as Record<string, any>;
      expect(answer.items[0].name, titulo).toBe(nombre);
      if (nombre === 'Tú') expect(veces(invoke, 'getUser'), 'la cuenta propia no se pregunta').toBe(0);
    }
  });

  it('un autor solo se pregunta una vez aunque tenga varias filas', async () => {
    const row = { _: 'storyInteraction', actor_id: { _: 'messageSenderUser', user_id: '11' }, interaction_date: 1, type: { _: 'storyInteractionTypeView' } };
    const { context, invoke } = storyFixture({ getStoryInteractions: () => ({ _: 'storyInteractions', interactions: [row, { ...row }, { ...row }] }) });
    await executeWebOperation(context, 'story.interactions', { storyId: 41 });
    expect(veces(invoke, 'getUser')).toBe(1);
  });

  it('las historias activas del chat llevan la marca de mejores amigos y de directo', async () => {
    const { context, invoke } = storyFixture({
      getChatActiveStories: () => ({
        _: 'chatActiveStories', first_story_id: 41,
        stories: [{ _: 'storyInfo', story_id: 41, date: 1_700_000_000, is_for_close_friends: true, is_live: false }],
      }),
    });
    expect(await executeWebOperation(context, 'chat.stories', { id: '100' })).toEqual([{ id: 41, date: 1_700_000_000, closeFriends: true, live: false }]);
    expect(sent(invoke, 'getChatActiveStories')).toEqual({ _: 'getChatActiveStories', chat_id: '100' });
  });

  it('las del perfil son otra orden y no traen esas dos marcas', async () => {
    const { context, invoke } = storyFixture({
      getChatPostedToChatPageStories: () => ({ _: 'stories', stories: [{ _: 'story', id: 41, date: 1_700_000_000, is_for_close_friends: true }] }),
    });
    expect(await executeWebOperation(context, 'chat.stories', { id: '100', posted: true })).toEqual([{ id: 41, date: 1_700_000_000 }]);
    expect(sent(invoke, 'getChatPostedToChatPageStories')).toEqual({ _: 'getChatPostedToChatPageStories', chat_id: 100, from_story_id: 0, limit: 30 });
    expect(veces(invoke, 'getChatActiveStories')).toBe(0);
  });

  it('un chat secreto no tiene historias que listar', async () => {
    const { context, invoke } = storyFixture({ getChat: () => ({ _: 'chat', id: '100', type: { _: 'chatTypeSecret' } }) });
    await expect(executeWebOperation(context, 'chat.stories', { id: '100' })).rejects.toThrow('Los chats secretos no tienen historias compartidas en esta versión.');
    expect(veces(invoke, 'getChatActiveStories')).toBe(0);
  });
});

describe('ronda DC · unirse y salir por el puente', () => {
  const supergroup = { _: 'chat', id: '100', title: 'Comunidad', type: { _: 'chatTypeSupergroup', supergroup_id: '5', is_channel: false } };
  const basic = { _: 'chat', id: '100', title: 'Comunidad', type: { _: 'chatTypeBasicGroup', basic_group_id: '5' } };
  const heir = { _: 'user', id: '11', first_name: 'Álex', last_name: 'Moreno', type: { _: 'userTypeRegular' } };
  const memberStatus = { _: 'chatMemberStatusMember', member_until_date: 0 };
  const creator = { _: 'chatMemberStatusCreator', is_member: true };
  const outside = { _: 'chatMemberStatusLeft' };

  /** El estado de la cuenta dentro del chat, en la forma que `getChatMember` devuelve. */
  const asMember = (status: Record<string, any>) => ({ getChatMember: () => ({ _: 'chatMember', member_id: { _: 'messageSenderUser', user_id: '9' }, status }) });

  /** Todo lo que la ronda lee de Telegram, con las cuatro variantes de `JoinChat` a elección del test. */
  function membershipFixture(over: Record<string, (query: Record<string, any>) => any> = {}) {
    const base: Record<string, (query: Record<string, any>) => any> = {
      getChat: query => ({ ...supergroup, id: String(query.chat_id) }),
      ...asMember(outside),
      joinChat: () => ({ _: 'chatJoinResultSuccess', chat_id: '100' }),
      leaveChat: () => ({ _: 'ok' }),
      getChatOwnerAfterLeaving: () => heir,
      createPrivateChat: () => ({ _: 'chat', id: '300', type: { _: 'chatTypePrivate', user_id: '77' } }),
      getUser: () => heir,
    };
    const { context, invoke } = fixture({ invoke: vi.fn(async (query: Record<string, any>) => {
      const answer = (over[query._] ?? base[query._])?.(query) ?? { _: 'ok' };
      return answer instanceof Error ? Promise.reject(answer) : answer;
    }) });
    return { context, invoke };
  }

  it.each(['chat.join', 'chat.leave'])('%s deja el chat privado y el secreto fuera del método', async method => {
    for (const type of [{ _: 'chatTypePrivate', user_id: '9' }, { _: 'chatTypeSecret' }]) {
      const { context, invoke } = membershipFixture({ getChat: () => ({ _: 'chat', id: '100', title: 'Ana', type }) });
      await expect(executeWebOperation(context, method, { id: '100' })).rejects.toThrow(MEMBERSHIP_UNSUPPORTED);
      expect(invoke.mock.calls.some(([query]) => query._ === 'joinChat' || query._ === 'leaveChat')).toBe(false);
    }
  });

  it('el baneo se dice antes que la pertenencia, que es el orden del puente', async () => {
    const { context, invoke } = membershipFixture(asMember({ _: 'chatMemberStatusBanned', until_date: 0, is_member: true }));
    await expect(executeWebOperation(context, 'chat.join', { id: '100' })).rejects.toThrow(MEMBERSHIP_BLOCKED);
    expect(veces(invoke, 'joinChat')).toBe(0);
  });

  it('ya dentro no se promete un ingreso, y ya fuera no se promete una salida', async () => {
    const dentro = membershipFixture(asMember(memberStatus));
    await expect(executeWebOperation(dentro.context, 'chat.join', { id: '100' })).rejects.toThrow(MEMBERSHIP_INSIDE);
    expect(veces(dentro.invoke, 'joinChat')).toBe(0);
    const fuera = membershipFixture(asMember({ _: 'chatMemberStatusCreator', is_member: false }));
    await expect(executeWebOperation(fuera.context, 'chat.leave', { id: '100' })).rejects.toThrow(MEMBERSHIP_OUTSIDE);
    expect(veces(fuera.invoke, 'leaveChat')).toBe(0);
  });

  it.each([
    ['chatJoinResultSuccess', 'joined'], ['chatJoinResultRequestSent', 'request'],
    ['chatJoinResultDeclined', 'declined'], ['chatJoinResultGuardBotApprovalRequired', 'guard'],
  ])('JoinChat responde %s y la pantalla recibe la clave %s', async (variant, state) => {
    const { context, invoke } = membershipFixture({ joinChat: () => ({ _: variant, chat_id: '100', bot_user_id: '77' }) });
    expect(await executeWebOperation(context, 'chat.join', { id: '100' })).toMatchObject({ state });
    expect(sent(invoke, 'joinChat')).toEqual({ _: 'joinChat', chat_id: '100' });
    expect(context.refreshChat).toHaveBeenCalledWith('100');
  });

  it('un resultado que el puente no conoce se niega en lugar de dar el ingreso por hecho', async () => {
    const { context, invoke } = membershipFixture({ joinChat: () => ({ _: 'chatJoinResultAlgoNuevo' }) });
    await expect(executeWebOperation(context, 'chat.join', { id: '100' })).rejects.toThrow(MEMBERSHIP_UNKNOWN);
    expect(veces(invoke, 'getChatMember')).toBe(1);
    expect(context.refreshChat).not.toHaveBeenCalled();
  });

  it('la aprobación del bot de seguridad abre su chat y dice si no pudo', async () => {
    const guard = { joinChat: () => ({ _: 'chatJoinResultGuardBotApprovalRequired', chat_id: '100', bot_user_id: '77' }) };
    const { context, invoke } = membershipFixture(guard);
    expect(await executeWebOperation(context, 'chat.join', { id: '100' })).toEqual({ state: 'guard', opened: true });
    expect(sent(invoke, 'createPrivateChat')).toEqual({ _: 'createPrivateChat', user_id: '77', force: false });
    expect(context.openChat).toHaveBeenCalledWith('300');
    const roto = membershipFixture({ ...guard, createPrivateChat: () => new Error('TDLib negó el chat') });
    expect(await executeWebOperation(roto.context, 'chat.join', { id: '100' })).toEqual({ state: 'guard', opened: false });
    expect(roto.context.openChat).not.toHaveBeenCalled();
    const sinBot = membershipFixture({ joinChat: () => ({ _: 'chatJoinResultGuardBotApprovalRequired', chat_id: '100', bot_user_id: '0' }) });
    expect(await executeWebOperation(sinBot.context, 'chat.join', { id: '100' })).toEqual({ state: 'guard', opened: false });
    expect(veces(sinBot.invoke, 'createPrivateChat')).toBe(0);
  });

  it('salir siendo propietaria nombra al heredero antes de escribir', async () => {
    const { context, invoke } = membershipFixture(asMember(creator));
    expect(await executeWebOperation(context, 'chat.leave', { id: '456' }))
      .toEqual({ state: 'left', opened: false, owner: true, when: 'seven_days', successor: 'Álex Moreno' });
    const order = invoke.mock.calls.map(([query]) => query._);
    expect(order.indexOf('getChatOwnerAfterLeaving')).toBeLessThan(order.indexOf('leaveChat'));
    expect(sent(invoke, 'getChatOwnerAfterLeaving')).toEqual({ _: 'getChatOwnerAfterLeaving', chat_id: '456' });
    // No era la conversación abierta: la fila se refresca en la bandeja en lugar de cerrarse el chat.
    expect(context.closeChat).not.toHaveBeenCalled();
    expect(context.refreshChat).toHaveBeenCalledWith('456');
  });

  it('un grupo básico entrega la propiedad en cuanto se sale', async () => {
    const { context } = membershipFixture({ ...asMember(creator), getChat: () => basic });
    expect(await executeWebOperation(context, 'chat.leave', { id: '456' })).toMatchObject({ owner: true, when: 'immediate' });
  });

  it('sin respuesta de herencia no hay nombre que prometer, pero la salida es real', async () => {
    const { context, invoke } = membershipFixture({ ...asMember(creator), getChatOwnerAfterLeaving: () => new Error('Telegram no devolvió heredero') });
    expect(await executeWebOperation(context, 'chat.leave', { id: '456' })).toEqual({ state: 'left', opened: false, owner: true, when: 'seven_days', successor: '' });
    expect(veces(invoke, 'leaveChat')).toBe(1);
  });

  it('la salida corriente no inventa propiedad ni plazo', async () => {
    const { context, invoke } = membershipFixture(asMember(memberStatus));
    expect(await executeWebOperation(context, 'chat.leave', { id: '456' })).toEqual({ state: 'left', opened: false });
    expect(veces(invoke, 'getChatOwnerAfterLeaving')).toBe(0);
    expect(sent(invoke, 'leaveChat')).toEqual({ _: 'leaveChat', chat_id: '456' });
  });

  it('dejar la conversación abierta la cierra en lugar de refrescarla', async () => {
    const { context, invoke } = membershipFixture(asMember(memberStatus));
    expect(context.activeId()).toBe('100');
    expect(await executeWebOperation(context, 'chat.leave', { id: '100' })).toEqual({ state: 'left', opened: false });
    expect(context.closeChat).toHaveBeenCalledTimes(1);
    expect(veces(invoke, 'leaveChat')).toBe(1);
  });

  it('una cuenta nueva no escribe con el estado leído de la anterior', async () => {
    let who = '9';
    const invoke = vi.fn();
    const { context } = fixture({ invoke, selfId: () => who });
    invoke.mockImplementation(async (query: Record<string, any>) => {
      // La cuenta cambia entre la lectura del estado y la escritura, que es justo la ventana que Android cierra
      // con `a.owner != session.selfId` en cada callback.
      if (query._ === 'getChatMember') { who = '12'; return { _: 'chatMember', status: memberStatus }; }
      if (query._ === 'getChat') return supergroup;
      return { _: 'ok' };
    });
    await expect(executeWebOperation(context, 'chat.leave', { id: '100' })).rejects.toThrow(MEMBERSHIP_ACCOUNT);
    expect(invoke.mock.calls.some(([query]) => query._ === 'leaveChat')).toBe(false);
  });
});

describe('ronda DD · el reintento y el quitado de un mensaje sin enviar', () => {
  /** El `MessageSendingStateFailed` que Telegram puso en el envío, con lo que la prueba nombre. */
  const sinEnviar = (over: Record<string, unknown> = {}) => ({
    _: 'messageSendingStateFailed', error: { _: 'error', code: 420, message: 'Flood wait 30s' }, can_retry: true, ...over,
  });
  /** La fila propia del chat abierto, en el estado de envío que se pida (`undefined` = ya en Telegram). */
  const fila = (state: Record<string, unknown> | undefined) => ({ _: 'message', id: 7, chat_id: '100', is_outgoing: true, ...(state ? { sending_state: state } : {}) });
  const enviar = (state: Record<string, unknown> | undefined) => vi.fn(async (query: Record<string, any>) => {
    if (query._ === 'getMessage') return fila(state);
    if (query._ === 'getMessageProperties') return { can_be_deleted_only_for_self: true, can_be_deleted_for_all_users: false };
    return { _: 'ok' };
  });

  it('reintentar escribe el `ResendMessages` de Android y refresca la fila', async () => {
    const invoke = enviar(sinEnviar());
    const { context } = fixture({ invoke });
    expect(await executeWebOperation(context, 'message.retry', { id: '7' })).toBe(true);
    expect(invoke).toHaveBeenCalledWith({ _: 'resendMessages', chat_id: '100', message_ids: [7] });
    expect(context.refreshHistory).toHaveBeenCalledTimes(1);
    // `NativeBridge.java:4659` reenvía con `null` de opciones y `0L` de extra: aquí no se inventa ninguno.
    expect(veces(invoke, 'deleteMessages')).toBe(0);
  });

  it('la conversación abierta es la del contexto, que es la que ataba `unsentMessage`', async () => {
    const invoke = enviar(sinEnviar());
    const { context } = fixture({ invoke, activeId: () => '200' });
    await executeWebOperation(context, 'message.retry', { id: '7' });
    expect(invoke.mock.calls[0][0]).toEqual({ _: 'getMessage', chat_id: '200', message_id: 7 });
    expect(await executeWebOperation(context, 'message.retry', { id: '7', chatId: '300' })).toBe(true);
    expect(invoke.mock.calls.some(([query]) => query._ === 'resendMessages' && query.chat_id === '300')).toBe(true);
  });

  it('el mensaje que ya no está cargado se niega con la frase del puente', async () => {
    const invoke = vi.fn(async (query: Record<string, any>) => {
      if (query._ === 'getMessage') throw new Error('not found');
      return { _: 'ok' };
    });
    const { context } = fixture({ invoke });
    await expect(executeWebOperation(context, 'message.retry', { id: '7' })).rejects.toThrow(UNSENT_NOT_LOADED);
    expect(veces(invoke, 'resendMessages')).toBe(0);
  });

  it.each([
    ['propio pero todavía saliendo', { _: 'messageSendingStatePending' }, UNSENT_PENDING],
    ['el que ya está en Telegram', undefined, UNSENT_ALREADY_SENT],
    ['el que Telegram no deja reenviar', { _: 'messageSendingStateFailed', can_retry: false }, UNSENT_NO_RETRY],
    ['el que cuesta Stars', { _: 'messageSendingStateFailed', can_retry: true, required_paid_message_star_count: 40 }, 'Telegram pide 40 Stars'],
    ['el que pide otro remitente', { _: 'messageSendingStateFailed', can_retry: true, need_another_sender: true }, UNSENT_SENDER],
    ['el que pide otra cita', { _: 'messageSendingStateFailed', can_retry: true, need_another_reply_quote: true }, UNSENT_QUOTE],
  ])('un reintento negado por %s no escribe nada', async (_nombre, state, frase) => {
    const invoke = enviar(state === undefined ? undefined : state as Record<string, unknown>);
    const { context } = fixture({ invoke });
    await expect(executeWebOperation(context, 'message.retry', { id: '7' })).rejects.toThrow(frase as string);
    expect(veces(invoke, 'resendMessages')).toBe(0);
    expect(context.refreshHistory).not.toHaveBeenCalled();
  });

  it('un mensaje recibido no se reintenta, aunque la pantalla lo deje pulsar', async () => {
    const invoke = vi.fn(async (query: Record<string, any>) => (query._ === 'getMessage' ? { _: 'message', id: 7, chat_id: '100' } : { _: 'ok' }));
    const { context } = fixture({ invoke });
    await expect(executeWebOperation(context, 'message.retry', { id: '7' })).rejects.toThrow(UNSENT_INCOMING);
    expect(veces(invoke, 'resendMessages')).toBe(0);
  });

  it('la cuenta que cambia entre la lectura y la escritura no reenvía', async () => {
    let who = '9';
    const invoke = vi.fn(async (query: Record<string, any>) => {
      if (query._ === 'getMessage') { who = '12'; return fila(sinEnviar()); }
      return { _: 'ok' };
    });
    const { context } = fixture({ invoke, selfId: () => who });
    await expect(executeWebOperation(context, 'message.retry', { id: '7' })).rejects.toThrow(UNSENT_ACCOUNT);
    expect(veces(invoke, 'resendMessages')).toBe(0);
  });

  it('quitar un pendiente pide el permiso a Telegram y borra sin revocar', async () => {
    const invoke = enviar({ _: 'messageSendingStatePending' });
    const { context } = fixture({ invoke });
    expect(await executeWebOperation(context, 'message.unsent.delete', { id: '7' })).toBe(true);
    expect(invoke).toHaveBeenCalledWith({ _: 'getMessageProperties', chat_id: '100', message_id: 7 });
    expect(invoke).toHaveBeenCalledWith({ _: 'deleteMessages', chat_id: '100', message_ids: [7], revoke: false });
    expect(context.refreshHistory).toHaveBeenCalledTimes(1);
    // `NativeBridge.java:4680`: `DeleteMessages(chatId, new long[]{messageId}, false)` — el tercero es `false`.
    expect(veces(invoke, 'resendMessages')).toBe(0);
  });

  it('quitar lo que ya está en Telegram se niega con la frase de la clase', async () => {
    const invoke = enviar(undefined);
    const { context } = fixture({ invoke });
    await expect(executeWebOperation(context, 'message.unsent.delete', { id: '7' })).rejects.toThrow(UNSENT_DELETE_SENT);
    expect(veces(invoke, 'getMessageProperties')).toBe(0);
  });

  it('un mensaje recibido no se quita por aquí', async () => {
    const invoke = vi.fn(async (query: Record<string, any>) => (query._ === 'getMessage' ? { _: 'message', id: 7, chat_id: '100' } : { _: 'ok' }));
    const { context } = fixture({ invoke });
    await expect(executeWebOperation(context, 'message.unsent.delete', { id: '7' })).rejects.toThrow(UNSENT_DELETE_INCOMING);
    expect(veces(invoke, 'deleteMessages')).toBe(0);
  });

  it('cuando Telegram no da permiso de borrado, la orden se queda antes de escribir', async () => {
    const invoke = vi.fn(async (query: Record<string, any>) => {
      if (query._ === 'getMessage') return fila(sinEnviar({ can_retry: false }));
      if (query._ === 'getMessageProperties') return { can_be_deleted_only_for_self: false, can_be_deleted_for_all_users: false };
      return { _: 'ok' };
    });
    const { context } = fixture({ invoke });
    await expect(executeWebOperation(context, 'message.unsent.delete', { id: '7' })).rejects.toThrow(UNSENT_NOT_ALLOWED);
    expect(veces(invoke, 'deleteMessages')).toBe(0);
    expect(context.refreshHistory).not.toHaveBeenCalled();
  });
});

describe('ronda DE · el feed de canales sale por el puente', () => {
  /** Un canal como los devuelve TDLib: supergrupo con `is_channel`; lo demás se puede parchear. */
  const canal = (id: string, title: string, over: Record<string, unknown> = {}) => ({
    _: 'chat', id, title, type: { _: 'chatTypeSupergroup', supergroup_id: id, is_channel: true }, ...over,
  });
  /** Una publicación del canal, con la fecha con la que el puente ordena. */
  const post = (chatId: string, id: number, date: number, value: string) => ({
    _: 'message', id, chat_id: chatId, date, content: { _: 'messageText', text: { text: value } },
  });
  const chats = (...ids: string[]) => ids.map((value, index) => canal(value, `Canal ${index + 1}`));
  /** El contexto con la lista principal dada y las publicaciones que se pidan por canal. */
  const bandeja = (todos: Record<string, any>[], mensajes: Record<string, any[]> = {}, rotos: string[] = []) => {
    const invoke = vi.fn(async (query: Record<string, any>) => {
      if (query._ === 'getChats') return { _: 'chats', chat_ids: todos.map(chat => chat.id) };
      if (query._ === 'searchChatMessages') {
        if (rotos.includes(String(query.chat_id))) throw new Error('CHAT_NOT_FOUND');
        return { messages: mensajes[String(query.chat_id)] ?? [] };
      }
      return { _: 'ok' };
    });
    const cache = new Map(todos.map(chat => [String(chat.id), chat]));
    const { context } = fixture({ invoke, chatOf: async (value: string) => cache.get(value) });
    return { context, invoke };
  };

  it('lee la lista principal y pide tres publicaciones por canal', async () => {
    const { context, invoke } = bandeja(chats('201', '202'), {
      '201': [post('201', 11, 1_700_000_300, 'tercera'), post('201', 10, 1_700_000_100, 'primera')],
      '202': [post('202', 21, 1_700_000_200, 'segunda')],
    });
    const rows = await executeWebOperation(context, 'feed.channels', {});
    // `NativeBridge.java:4309`: la lista es la principal, no la que se tenga abierta delante.
    expect(invoke.mock.calls.map(([query]) => query._)).toEqual(['loadChats', 'getChats', 'searchChatMessages', 'searchChatMessages']);
    expect(invoke.mock.calls[1][0]).toEqual({ _: 'getChats', chat_list: { _: 'chatListMain' }, limit: 200 });
    // `:4334` escribe el constructor con `(chatId, null, "", null, 0, 0, 3, FilterEmpty())`, y el orden de campos
    // del esquema es chat_id, topic_id, query, sender_id, from_message_id, offset, limit, filter.
    expect(invoke.mock.calls[2][0]).toEqual({
      _: 'searchChatMessages', chat_id: '201', query: '', sender_id: null, topic_id: null,
      from_message_id: 0, offset: 0, limit: 3, filter: { _: 'searchMessagesFilterEmpty' },
    });
    // `:4320`: una sola lista cronológica inversa, sin importar de qué canal venga cada fila.
    expect(rows).toEqual([
      { chatId: '201', messageId: '11', title: 'Canal 1', text: 'tercera', date: 1_700_000_300 },
      { chatId: '202', messageId: '21', title: 'Canal 2', text: 'segunda', date: 1_700_000_200 },
      { chatId: '201', messageId: '10', title: 'Canal 1', text: 'primera', date: 1_700_000_100 },
    ]);
  });

  it('lo que no es canal no se lee: privado, grupo básico y supergrupo de chat', async () => {
    const { context, invoke } = bandeja([
      { _: 'chat', id: '301', title: 'Ana', type: { _: 'chatTypePrivate', user_id: '9' } },
      { _: 'chat', id: '302', title: 'Familia', type: { _: 'chatTypeBasicGroup', basic_group_id: '4' } },
      canal('303', 'Grupo grande', { type: { _: 'chatTypeSupergroup', supergroup_id: '303', is_channel: false } }),
    ]);
    expect(await executeWebOperation(context, 'feed.channels', {})).toEqual([]);
    expect(veces(invoke, 'searchChatMessages')).toBe(0);
  });

  it('sin canales la respuesta es una lista vacía, no un error', async () => {
    const { context, invoke } = bandeja([]);
    expect(await executeWebOperation(context, 'feed.channels', {})).toEqual([]);
    expect(veces(invoke, 'searchChatMessages')).toBe(0);
  });

  it('el tope de Android son 25 canales, y se para al llegar', async () => {
    const { context, invoke } = bandeja(chats(...Array.from({ length: 40 }, (_v, i) => String(400 + i))));
    await executeWebOperation(context, 'feed.channels', {});
    expect(veces(invoke, 'searchChatMessages')).toBe(25);
  });

  it('un canal que no responde se salta: el feed sigue con los demás', async () => {
    const { context, invoke } = bandeja(chats('501', '502'), { '502': [post('502', 31, 1_700_000_500, 'de pie')] }, ['501']);
    const rows = await executeWebOperation(context, 'feed.channels', {});
    expect(rows).toEqual([{ chatId: '502', messageId: '31', title: 'Canal 2', text: 'de pie', date: 1_700_000_500 }]);
    expect(veces(invoke, 'searchChatMessages')).toBe(2);
  });

  it('la cuenta que cambia a mitad del recorrido no pinta filas', async () => {
    let who = '9';
    const todos = chats('601', '602');
    const invoke = vi.fn(async (query: Record<string, any>) => {
      if (query._ === 'getChats') return { _: 'chats', chat_ids: todos.map(chat => chat.id) };
      if (query._ === 'searchChatMessages') { who = '12'; return { messages: [post(String(query.chat_id), 41, 1_700_000_600, 'primera')] }; }
      return { _: 'ok' };
    });
    const cache = new Map(todos.map(chat => [String(chat.id), chat]));
    const { context } = fixture({ invoke, selfId: () => who, chatOf: async (value: string) => cache.get(value) });
    await expect(executeWebOperation(context, 'feed.channels', {})).rejects.toThrow(FEED_ACCOUNT);
    // El paso negado es el segundo: la primera lectura ya se había hecho con la cuenta de delante.
    expect(veces(invoke, 'searchChatMessages')).toBe(1);
  });

  it('ochenta filas, y las que caen son las más viejas', async () => {
    const posts = Array.from({ length: 100 }, (_v, i) => post('701', 1000 + i, 1_700_000_000 + i, `p${i}`));
    const { context } = bandeja(chats('701'), { '701': posts });
    const rows = await executeWebOperation(context, 'feed.channels', {}) as { messageId: string; date: number }[];
    expect(rows).toHaveLength(80);
    expect(rows[0].date).toBe(1_700_000_099);
    expect(rows.at(-1)!.date).toBe(1_700_000_020);
  });

  it('el empate a fecha se resuelve por el orden de la lista, como en Java', async () => {
    const { context } = bandeja(chats('801', '802'), {
      '801': [post('801', 51, 1_700_000_700, 'primero')], '802': [post('802', 52, 1_700_000_700, 'segundo')],
    });
    const rows = await executeWebOperation(context, 'feed.channels', {}) as { messageId: string }[];
    expect(rows.map(row => row.messageId)).toEqual(['51', '52']);
  });

  it('el texto sale recortado a 300 con puntos suspensivos y los ids en texto', async () => {
    // El id más grande que admite el puente: viaja en texto para que el navegador no lo redondee.
    const { context } = bandeja([canal('9007199254740991', 'Canal ancho')], {
      '9007199254740991': [post('9007199254740991', 9007199254740990, 1_700_000_800, 'x'.repeat(400))],
    });
    const [row] = await executeWebOperation(context, 'feed.channels', {}) as { chatId: string; messageId: string; text: string }[];
    expect(row.text).toHaveLength(301);
    expect(row.text.endsWith('…')).toBe(true);
    expect(row.chatId).toBe('9007199254740991');
    expect(row.messageId).toBe('9007199254740990');
  });

  it('un texto de 300 o menos viaja entero, sin los puntos', async () => {
    const { context } = bandeja(chats('902'), { '902': [post('902', 65, 1_700_000_850, 'v'.repeat(300))] });
    const [row] = await executeWebOperation(context, 'feed.channels', {}) as { text: string }[];
    expect(row.text).toBe('v'.repeat(300));
  });

  it('la publicación de un chat que ya no está en la lista no pinta fila', async () => {
    const { context } = bandeja(chats('901'), { '901': [post('902', 61, 1_700_000_900, 'huérfana')] });
    expect(await executeWebOperation(context, 'feed.channels', {})).toEqual([]);
  });

  it('el visitante no nombra la lista de chats que se lee', async () => {
    const { context, invoke } = bandeja(chats('911'));
    await executeWebOperation(context, 'feed.channels', { chat_list: { _: 'chatListArchive' }, limit: 500 });
    const lecturas = invoke.mock.calls.map(([query]) => query).filter(query => query._ === 'getChats' || query._ === 'loadChats');
    expect(lecturas.length).toBe(2);
    for (const query of lecturas) expect(query.chat_list).toEqual({ _: 'chatListMain' });
    expect(lecturas[1].limit).toBe(200);
  });
});

describe('ronda DF · las dos vistas de un documento', () => {
  /** Un ZIP sin entradas: los 22 bytes del registro de cierre, que es lo único que hay que leer para enumerarlo. */
  const zipTail = () => { const tail = Buffer.alloc(22); tail.write('PK\u0005\u0006', 0, 'latin1'); return tail; };
  /** El lector de la sesión, con las tres cosas que Decide Telegram: su mime, su nombre y las rayas de su disco. */
  const reader = (over: Partial<WebDocumentReader> = {}) => ({
    docInfo: (id: number) => ({ mime: 'text/plain', name: `documento-${id}.txt` }),
    localSize: async () => 13,
    localBytes: async () => Buffer.from('hola de texto'),
    ...over,
  } as WebDocumentReader);

  it('el texto se lee en la ventana que fija el gateway, no en la que pide quien visita', async () => {
    const ventanas: [number, number][] = [];
    const { context } = fixture({
      documents: reader({
        localBytes: async (_id, offset, want) => { ventanas.push([offset, want]); return Buffer.from('hola de texto'); },
      }),
    });
    expect(await executeWebOperation(context, 'media.text', { id: 30, offset: 9_000_000, limit: 1 })).toEqual({ text: 'hola de texto', truncated: false });
    expect(ventanas).toEqual([[0, DOC_TEXT_BYTES + 1]]);
  });

  it('el índice sale del ZIP que la sesión ya tiene en disco', async () => {
    const { context } = fixture({
      documents: reader({
        docInfo: id => ({ mime: 'application/zip', name: `paquete-${id}.zip` }),
        localSize: async () => 22,
        localBytes: async () => zipTail(),
      }),
    });
    expect(await executeWebOperation(context, 'media.archive', { id: 40 })).toEqual({ entries: [], total: 0 });
  });

  it('un archivo que no es texto se rebate antes de gastar una lectura', async () => {
    const lee = vi.fn(async () => Buffer.from('%PDF-1.4'));
    const { context } = fixture({ documents: reader({ docInfo: () => ({ mime: 'application/pdf', name: 'factura.pdf' }), localBytes: lee }) });
    await expect(executeWebOperation(context, 'media.text', { id: 41 })).rejects.toMatchObject({ statusCode: 415, message: DOC_NOT_TEXT });
    expect(lee).not.toHaveBeenCalled();
  });

  it('una sesión sin documentos no finge ninguna de las dos vistas', async () => {
    const { context } = fixture();
    await expect(executeWebOperation(context, 'media.text', { id: 30 })).rejects.toMatchObject({ statusCode: 501 });
    await expect(executeWebOperation(context, 'media.archive', { id: 30 })).rejects.toMatchObject({ statusCode: 501 });
  });

  it('el id tiene que ser de la proyección: un número imposible no llega al lector', async () => {
    const info = vi.fn((id: number) => ({ mime: 'text/plain', name: `documento-${id}.txt` }));
    const { context } = fixture({ documents: reader({ docInfo: info }) });
    for (const id of [0, -1, 2147483648, 1.5]) await expect(executeWebOperation(context, 'media.text', { id })).rejects.toThrow();
    expect(info).not.toHaveBeenCalled();
  });
});

describe('ronda DH · media.retry', () => {
  it('devuelve el recuento del almacén sin leer una sola clave del visitante', async () => {
    const retryMedia = vi.fn(() => 3);
    const { context, invoke } = fixture({ retryMedia });
    expect(await executeWebOperation(context, 'media.retry', { ids: [1, 2], id: 99 })).toBe(3);
    expect(retryMedia).toHaveBeenCalledTimes(1);
    // `NativeBridge.java:846`: la lista la guardó la sesión al proyectar; el recuento sale de ahí, no del cuerpo.
    expect(invoke).not.toHaveBeenCalled();
  });
  it('cero archivos fallidos es una respuesta, no un error', async () => {
    const { context } = fixture({ retryMedia: () => 0 });
    expect(await executeWebOperation(context, 'media.retry', {})).toBe(0);
  });
  it('una sesión sin reintento posible no finge que reanudó nada', async () => {
    const { context } = fixture();
    await expect(executeWebOperation(context, 'media.retry', {})).rejects.toMatchObject({ statusCode: 400 });
  });
});

describe('ronda DI · la cola de descargas sale por el puente', () => {
  /** La dueña de la sesión, simulada: los brazos solo la usan para lo que Telegram no responde. */
  function host(over: Record<string, any> = {}) {
    return {
      status: () => ({ paused: false, totalCount: 4, totalSize: 40_000, downloadedSize: 10_000 }),
      pause: vi.fn(async () => undefined),
      queue: vi.fn(async (found: any) => ({ counts: { active: 1, paused: 0, completed: 0 }, items: [], nextOffset: String(found.next_offset ?? '') })),
      rules: vi.fn(async () => ({ networks: [{ network: 'wifi', level: 'low' }, { network: 'mobile', level: '' }, { network: 'roaming', level: '' }, { network: 'other', level: '' }] })),
      setRule: vi.fn(async () => ({ networks: [] })),
      ...over,
    } as any;
  }

  it('la búsqueda pide a Telegram los cinco campos, con su página y sin la del visitante', async () => {
    const { context, invoke } = fixture({ downloads: () => host() });
    await executeWebOperation(context, 'downloads.queue', { query: 'informe', active: true, offset: 'siguiente-2', limit: 5000 });
    expect(invoke).toHaveBeenCalledWith({
      _: 'searchFileDownloads', query: 'informe', only_active: true, only_completed: false, offset: 'siguiente-2', limit: 50,
    });
  });

  it('los dos alcances a la vez no filtran nada, como en el puente nativo', async () => {
    const { context, invoke } = fixture({ downloads: () => host() });
    await executeWebOperation(context, 'downloads.queue', { active: true, completed: true });
    const query = invoke.mock.calls[0][0];
    expect([query.only_active, query.only_completed]).toEqual([false, false]);
  });

  it('la fila sale armada por el almacén, no por el brazo', async () => {
    const store = host();
    const { context } = fixture({ downloads: () => store });
    const page = await executeWebOperation(context, 'downloads.queue', {});
    expect(store.queue).toHaveBeenCalled();
    expect(page).toMatchObject({ counts: { active: 1, paused: 0, completed: 0 }, items: [], nextOffset: '' });
  });

  it('el estado son las cuatro cifras de la sesión, sin preguntar a Telegram', async () => {
    const { context, invoke } = fixture({ downloads: () => host() });
    expect(await executeWebOperation(context, 'downloads.status', {})).toEqual({ paused: false, totalCount: 4, totalSize: 40_000, downloadedSize: 10_000 });
    expect(invoke).not.toHaveBeenCalled();
  });

  it('pausar exige un booleano y se lo pasa al almacén', async () => {
    const store = host();
    const { context } = fixture({ downloads: () => store });
    expect(await executeWebOperation(context, 'downloads.pause', { value: true })).toBe(true);
    expect(store.pause).toHaveBeenCalledWith(true);
    await expect(executeWebOperation(context, 'downloads.pause', {})).rejects.toMatchObject({ statusCode: 400 });
    await expect(executeWebOperation(context, 'downloads.pause', { value: 'si' })).rejects.toMatchObject({ statusCode: 400 });
  });

  it('las cuatro escrituras por archivo usan el id entero y ninguna ruta del visitante', async () => {
    const { context, invoke } = fixture({ downloads: () => host() });
    expect(await executeWebOperation(context, 'downloads.item.pause', { fileId: '31', value: true })).toBe(true);
    expect(invoke.mock.calls.at(-1)?.[0]).toEqual({ _: 'toggleDownloadIsPaused', file_id: 31, is_paused: true });
    expect(await executeWebOperation(context, 'downloads.item.cancel', { fileId: '31' })).toBe(true);
    expect(invoke.mock.calls.at(-1)?.[0]).toEqual({ _: 'cancelDownloadFile', file_id: 31, only_if_pending: false });
    expect(await executeWebOperation(context, 'downloads.item.remove', { fileId: '31' })).toBe(true);
    expect(invoke.mock.calls.at(-1)?.[0]).toEqual({ _: 'removeFileFromDownloads', file_id: 31, delete_from_cache: false });
  });

  it('volver a poner en cola exige el chat y el mensaje, y los ids viajan como texto', async () => {
    const { context, invoke } = fixture({ downloads: () => host() });
    expect(await executeWebOperation(context, 'downloads.item.add', { fileId: '31', chatId: '1234567890123456789', messageId: '5' })).toBe(true);
    expect(invoke.mock.calls.at(-1)?.[0]).toEqual({
      _: 'addFileToDownloads', file_id: 31, chat_id: '1234567890123456789', message_id: '5', priority: 0,
    });
    // `NativeBridge.java:4195`: sin origen no hay de qué reanudar, y la frase es la del puente.
    await expect(executeWebOperation(context, 'downloads.item.add', { fileId: '31', chatId: '0', messageId: '5' })).rejects.toMatchObject({ message: DOWN_ADD_FAILED });
    await expect(executeWebOperation(context, 'downloads.item.add', { fileId: '31' })).rejects.toMatchObject({ message: DOWN_ADD_FAILED });
  });

  it('un id de archivo que no es entero de 32 bits no llega a TDLib', async () => {
    const { context, invoke } = fixture({ downloads: () => host() });
    for (const fileId of ['0', '-4', 'abc', '99999999999', '31.5', 31]) {
      await expect(executeWebOperation(context, 'downloads.item.cancel', { fileId })).rejects.toMatchObject({ statusCode: 400 });
    }
    expect(invoke).not.toHaveBeenCalled();
  });

  it('los presets se proyectan con sus tres etiquetas españolas', async () => {
    const pedidas: string[] = [];
    const { context } = fixture({
      downloads: () => host(),
      invoke: async (query: Record<string, any>) => {
        pedidas.push(query._);
        return query._ === 'getAutoDownloadSettingsPresets'
          ? { _: 'autoDownloadSettingsPresets', low: { _: 'autoDownloadSettings', is_auto_download_enabled: true, max_photo_file_size: 1024, max_video_file_size: 2048, max_other_file_size: 4096, video_upload_bitrate: 3, preload_large_videos: false, preload_next_audio: true, preload_stories: false, use_less_data_for_calls: true } }
          : { _: 'ok' };
      },
    });
    const presets = await executeWebOperation(context, 'downloads.presets', {}) as any;
    expect(presets.low.label).toBe('Bajo');
    expect(presets.medium.label).toBe('Medio');
    expect(presets.high.label).toBe('Alto');
    expect(presets.low.settings).toEqual({ enabled: true, photoLimit: 1024, videoLimit: 2048, otherLimit: 4096, bitrate: 3, preloadVideos: false, preloadAudio: true, preloadStories: false, lessDataForCalls: true });
    expect(presets.high.settings).toEqual({});
    // Una sola pregunta a Telegram, sin argumentos: los presets no dependen de nada que pueda pedir quien visita.
    expect(pedidas).toEqual(['getAutoDownloadSettingsPresets']);
  });

  it('las reglas se leen del almacén de la sesión y escribirse pide al almacén', async () => {
    const store = host();
    const { context } = fixture({ downloads: () => store });
    expect(((await executeWebOperation(context, 'downloads.rules', {})) as any).networks[0]).toEqual({ network: 'wifi', level: 'low' });
    expect(await executeWebOperation(context, 'downloads.rules.set', { network: 'mobile', level: 'off' })).toEqual({ networks: [] });
    expect(store.setRule).toHaveBeenCalledWith({ network: 'mobile', level: 'off' });
  });

  it('una sesión sin cola no finge que la tiene', async () => {
    const { context, invoke } = fixture();
    for (const method of ['downloads.status', 'downloads.pause', 'downloads.queue', 'downloads.rules', 'downloads.rules.set']) {
      await expect(executeWebOperation(context, method, { value: true, network: 'wifi', level: 'low' })).rejects.toMatchObject({ statusCode: 400, message: 'Este cliente no tiene cola de descargas.' });
    }
    expect(invoke).not.toHaveBeenCalled();
  });
});

describe('la ronda DL: el tema abierto mueve los envíos y la barra', () => {
  const hilo = { _: 'messageTopicForum', forum_topic_id: 7 };
  it('el texto viaja con el tema que la sesión tiene delante', async () => {
    const { context, invoke } = fixture({ topicOf: () => 7 });
    invoke.mockResolvedValue({ _: 'message', id: 71, chat_id: '100' });
    expect(await executeWebOperation(context, 'send.text', { text: 'hola' })).toBe(true);
    // `TdSession.java:1123`: `if (activeTopic != 0) send.topicId = new MessageTopicForum(activeTopic)`.
    expect(invoke).toHaveBeenCalledWith(expect.objectContaining({ _: 'sendMessage', chat_id: '100', topic_id: hilo }));
  });
  it('sin tema delante el número es null, que en TDLib es el tema general', async () => {
    const { context, invoke } = fixture();
    invoke.mockResolvedValue({ _: 'message', id: 71, chat_id: '100' });
    await executeWebOperation(context, 'send.text', { text: 'hola' });
    expect(invoke).toHaveBeenCalledWith(expect.objectContaining({ _: 'sendMessage', topic_id: null }));
  });
  it('escribir a otro chat no cuela el hilo que se está mirando', async () => {
    const { context, invoke } = fixture({ topicOf: () => 7 });
    invoke.mockResolvedValue({ _: 'message', id: 71, chat_id: '200' });
    await executeWebOperation(context, 'send.text', { text: 'hola', chatId: '200' });
    expect(invoke).toHaveBeenCalledWith(expect.objectContaining({ _: 'sendMessage', chat_id: '200', topic_id: null }));
  });
  it('el archivo, el álbum y la encuesta salen del mismo tema', async () => {
    const { context, invoke } = fixture({ topicOf: () => 7 });
    invoke.mockResolvedValue({ _: 'message', id: 71, chat_id: '100' });
    // Cada archivo se quema al enviarse (`:1513`), así que el álbum necesita subir con las suyas.
    await executeWebOperation(context, 'send.attachment', { token: 'subida-gif' });
    expect(invoke).toHaveBeenCalledWith(expect.objectContaining({ _: 'sendMessage', topic_id: hilo }));
    invoke.mockResolvedValue({ _: 'messages', messages: [{ _: 'message', id: 71 }, { _: 'message', id: 72 }] });
    await executeWebOperation(context, 'send.album', { tokens: ['subida-foto', 'subida-foto2'] });
    expect(invoke).toHaveBeenCalledWith(expect.objectContaining({ _: 'sendMessageAlbum', topic_id: hilo }));
    invoke.mockResolvedValue({ _: 'message', id: 73, chat_id: '100' });
    await executeWebOperation(context, 'poll.send', { question: '¿Cenamos?', options: ['Sí', 'No'] });
    expect(invoke).toHaveBeenCalledWith(expect.objectContaining({ _: 'sendMessage', topic_id: hilo }));
  });
  it('forum.open pide el tema a Telegram y le entrega la ventana a la sesión', async () => {
    const openTopic = vi.fn(async () => undefined);
    const { context, invoke } = fixture({ openTopic, chatOf: async (chatId: string) => ({ _: 'chat', id: chatId, type: { _: 'chatTypeSupergroup', supergroup_id: '55' } }) });
    invoke.mockImplementation(async (query: Record<string, any>) => (query._ === 'getSupergroup' ? { _: 'supergroup', id: '55', is_forum: true } : { _: 'forumTopic', info: { _: 'forumTopicInfo', chat_id: '100', forum_topic_id: 7, name: 'Diseño', is_closed: false } }));
    expect(await executeWebOperation(context, 'forum.open', { id: '100', topicId: 7 })).toEqual({ id: 7, name: 'Diseño', closed: false });
    // `NativeBridge.java:2358`: primero el `getForumTopic`, y solo después `session.openTopic(topic)`.
    expect(invoke).toHaveBeenCalledWith({ _: 'getForumTopic', chat_id: '100', forum_topic_id: 7 });
    expect(openTopic).toHaveBeenCalledWith(expect.objectContaining({ info: expect.objectContaining({ forum_topic_id: 7 }) }));
  });
  it('forum.open no abre un tema que Telegram no devolvió', async () => {
    const openTopic = vi.fn(async () => undefined);
    const { context } = fixture({ openTopic, chatOf: async (chatId: string) => ({ _: 'chat', id: chatId, type: { _: 'chatTypeSupergroup', supergroup_id: '55' } }) });
    await expect(executeWebOperation(context, 'forum.open', { id: '100', topicId: 7 })).rejects.toThrow();
    expect(openTopic).not.toHaveBeenCalled();
  });
  it('renombrar, cerrar y borrar avisan a la barra del tema', async () => {
    const touchTopic = vi.fn(async () => undefined);
    const { context, invoke } = fixture({ touchTopic, chatOf: async (chatId: string) => ({ _: 'chat', id: chatId, type: { _: 'chatTypeSupergroup', supergroup_id: '55' } }) });
    invoke.mockImplementation(async (query: Record<string, any>) => (query._ === 'getSupergroup' ? { _: 'supergroup', id: '55', is_forum: true } : { _: 'ok' }));
    await executeWebOperation(context, 'forum.rename', { id: '100', topicId: 7, name: 'Off-topic' });
    expect(invoke).toHaveBeenCalledWith({ _: 'editForumTopic', chat_id: '100', forum_topic_id: 7, name: 'Off-topic' });
    expect(touchTopic).toHaveBeenCalledWith('100', 7, { name: 'Off-topic' });
    await executeWebOperation(context, 'forum.closed', { id: '100', topicId: 7, value: true });
    expect(touchTopic).toHaveBeenLastCalledWith('100', 7, { closed: true });
    await executeWebOperation(context, 'forum.delete', { id: '100', topicId: 7 });
    expect(touchTopic).toHaveBeenLastCalledWith('100', 7, { deleted: true });
  });
  it('el borrador del hilo se guarda con su tema', async () => {
    const { context, invoke } = fixture({ topicOf: () => 7 });
    invoke.mockResolvedValue({ _: 'ok' });
    await executeWebOperation(context, 'draft.set', { chatId: '100', topicId: 7, text: 'Apunte', entities: [] });
    expect(invoke).toHaveBeenCalledWith(expect.objectContaining({
      _: 'setChatDraftMessage', chat_id: '100', topic_id: hilo,
    }));
  });
});

describe('EI · share.import pega al chat sin hablar con Telegram', () => {
  it('las cuatro columnas del brazo nativo, con el chat pegado', async () => {
    const { context, invoke, uploads } = fixture();
    const result = await executeWebOperation(context, 'share.import', {
      chat: '100',
      items: [
        { token: 'subida-doc', mime: 'application/pdf' },
        { token: 'subida-foto' },
      ],
    });
    expect(result).toEqual([
      { token: 'subida-doc', name: 'subida-doc.jpg', size: 18_000, mime: 'application/pdf' },
      { token: 'subida-foto', name: 'subida-foto.jpg', size: 18_000, mime: 'image/jpeg' },
    ]);
    expect(uploads.get('subida-doc')?.chat).toBe('100');
    expect(uploads.get('subida-foto')?.chat).toBe('100');
    expect(invoke).not.toHaveBeenCalled();
  });
  it('una conversación que la sesión ya no tiene no importa nada', async () => {
    const { context, uploads } = fixture();
    await expect(executeWebOperation(context, 'share.import', { chat: '999', items: [{ token: 'subida-doc', mime: 'application/pdf' }] }))
      .rejects.toThrow('La conversación ya no está disponible.');
    expect(uploads.get('subida-doc')?.chat).toBeUndefined();
  });
  it('el lote vacío y el undécimo archivo se rebate con la frase de Android', async () => {
    const { context } = fixture();
    const once = Array.from({ length: 11 }, () => ({ token: 'subida-doc', mime: 'application/pdf' }));
    await expect(executeWebOperation(context, 'share.import', { chat: '100', items: [] })).rejects.toThrow('Comparte entre 1 y 10 archivos.');
    await expect(executeWebOperation(context, 'share.import', { chat: '100', items: once })).rejects.toThrow('Comparte entre 1 y 10 archivos.');
    await expect(executeWebOperation(context, 'share.import', { chat: '100' })).rejects.toThrow('Comparte entre 1 y 10 archivos.');
  });
  it('una ruta del visitante no es un archivo compartido', async () => {
    const { context, invoke } = fixture();
    await expect(executeWebOperation(context, 'share.import', {
      chat: '100',
      items: [{ path: 'share-inbox/4f/a.pdf', token: 'subida-doc', mime: 'application/pdf' }],
    })).resolves.toHaveLength(1);
    expect(invoke).not.toHaveBeenCalled();
    await expect(executeWebOperation(context, 'share.import', { chat: '100', items: [{ path: 'C:/Windows/win.ini', mime: 'text/plain' }] }))
      .rejects.toThrow('El archivo compartido ya no está disponible.');
    await expect(executeWebOperation(context, 'share.import', { chat: '100', items: [{ token: '../../etc/passwd', mime: 'text/plain' }] }))
      .rejects.toThrow('El archivo compartido ya no está disponible.');
  });
  it('un tipo imposible se rebate con su frase, y vacío también', async () => {
    const { context } = fixture();
    await expect(executeWebOperation(context, 'share.import', { chat: '100', items: [{ token: 'subida-doc', mime: 'x'.repeat(101) }] }))
      .rejects.toThrow('El tipo del archivo compartido no es válido.');
    await expect(executeWebOperation(context, 'share.import', { chat: '100', items: [{ token: 'subida-doc', mime: '' }] }))
      .rejects.toThrow('El tipo del archivo compartido no es válido.');
  });
  it('si una pieza falla no queda ninguna pegada', async () => {
    const { context, uploads, dropped } = fixture();
    await expect(executeWebOperation(context, 'share.import', {
      chat: '100',
      items: [{ token: 'subida-doc', mime: 'application/pdf' }, { token: 'subida-foto', mime: 'y'.repeat(120) }],
    })).rejects.toThrow('El tipo del archivo compartido no es válido.');
    expect(dropped).toEqual(['subida-doc']);
    expect(uploads.has('subida-doc')).toBe(false);
    expect(uploads.get('subida-foto')?.chat).toBeUndefined();
  });
  it('el vale pegado a un chat no sirve para enviar a otro', async () => {
    const { context, invoke } = fixture();
    await executeWebOperation(context, 'share.import', { chat: '100', items: [{ token: 'subida-doc', mime: 'application/pdf' }] });
    await expect(executeWebOperation(context, 'send.attachment', { token: 'subida-doc', chatId: '555' }))
      .rejects.toThrow('La conversación cambió. Vuelve a compartir los archivos.');
    expect(invoke).not.toHaveBeenCalled();
  });
  it('un adjunto del panel, que no viene de un compartir, sigue eligiendo conversación', async () => {
    const { context, invoke } = fixture();
    invoke.mockResolvedValue({ _: 'message', id: 71, chat_id: '555' });
    expect(await executeWebOperation(context, 'send.attachment', { token: 'subida-doc', chatId: '555' })).toBe(true);
    expect(sent(invoke, 'sendMessage').chat_id).toBe('555');
  });
});

describe('las cuatro guardas del cambio de medio, antes de escribir', () => {
  const brazo = (over: { content?: Record<string, any>; album?: number; canEdit?: boolean; stamp?: string; mime?: string } = {}) => {
    const invoke = vi.fn(async (query: Record<string, any>) => {
      if (query._ === 'getMessage') return { _: 'message', id: 7, chat_id: '100', media_album_id: over.album ?? 0, content: over.content ?? { _: 'messagePhoto', caption: { text: 'pie', entities: [] } } };
      if (query._ === 'getMessageProperties') return { _: 'messageProperties', can_edit_media: over.canEdit !== false };
      if (query._ === 'editMessageMedia') return { _: 'message', id: 7, chat_id: '100' };
      return { _: 'ok' };
    });
    const upload = uploaded('subida-foto', { ...(over.mime ? { mime: over.mime } : {}), ...(over.stamp ? { chat: over.stamp } : {}) });
    const store = { get: () => upload, drop: vi.fn(async () => undefined) } as unknown as WebUploadStore;
    return { context: { ...fixture({ invoke }).context, uploads: () => store } as WebOperationContext, invoke };
  };
  it('un mensaje sin medio de los cinco no se puede sustituir', async () => {
    const { context, invoke } = brazo({ content: { _: 'messageText', text: { text: 'hola', entities: [] } } });
    await expect(executeWebOperation(context, 'message.edit.media', { id: '7', token: 'subida-foto' })).rejects.toMatchObject({ statusCode: 400, message: MEDIA_NOT_MEDIA });
    expect(invoke.mock.calls.some(([query]) => (query as Record<string, any>)._ === 'editMessageMedia')).toBe(false);
  });
  it('sin el permiso de Telegram, la frase es la del permiso y no la del medio', async () => {
    const { context, invoke } = brazo({ canEdit: false });
    await expect(executeWebOperation(context, 'message.edit.media', { id: '7', token: 'subida-foto' })).rejects.toMatchObject({ statusCode: 400, message: MEDIA_REFUSED });
    expect(sent(invoke, 'getMessageProperties')).toBeTruthy();
  });
  it('dentro de un álbum un GIF no sustituye a una foto', async () => {
    const { context, invoke } = brazo({ album: 55, mime: 'image/gif' });
    await expect(executeWebOperation(context, 'message.edit.media', { id: '7', token: 'subida-foto' })).rejects.toMatchObject({ statusCode: 400, message: MEDIA_ALBUM_TYPE });
    expect(invoke.mock.calls.some(([query]) => (query as Record<string, any>)._ === 'editMessageMedia')).toBe(false);
  });
  it('la foto y el vídeo sí se intercambian dentro del álbum', async () => {
    const { context, invoke } = brazo({ album: 55, content: { _: 'messageVideo', video: { file: { id: 1 }, duration: 3 }, caption: { text: 'pie', entities: [] } }, mime: 'image/jpeg' });
    expect(await executeWebOperation(context, 'message.edit.media', { id: '7', token: 'subida-foto' })).toBe(true);
    expect(sent(invoke, 'editMessageMedia').input_message_content._).toBe('inputMessagePhoto');
  });
  it('un vale pegado a otra conversación se descarta sin leer el mensaje', async () => {
    const { context, invoke } = brazo({ stamp: '999' });
    await expect(executeWebOperation(context, 'message.edit.media', { id: '7', token: 'subida-foto' })).rejects.toMatchObject({ statusCode: 400, message: MEDIA_CHANGED });
    expect(invoke).not.toHaveBeenCalled();
  });
  it('el sello de la misma conversación no estorba, y sin sello tampoco', async () => {
    const mismo = brazo({ stamp: '100' });
    expect(await executeWebOperation(mismo.context, 'message.edit.media', { id: '7', token: 'subida-foto' })).toBe(true);
    const suelto = brazo();
    expect(await executeWebOperation(suelto.context, 'message.edit.media', { id: '7', token: 'subida-foto' })).toBe(true);
  });
  it('la guarda va antes de escribir: el pie se conserva igual cuando pasa', async () => {
    const { context, invoke } = brazo();
    expect(await executeWebOperation(context, 'message.edit.media', { id: '7', token: 'subida-foto' })).toBe(true);
    const query = sent(invoke, 'editMessageMedia');
    expect(query.input_message_content.caption.text).toBe('pie');
  });
});

import { EMPTY_SEARCH, MENTIONS_OUTSIDE_CHAT } from './web-search';

describe('la búsqueda global, con sus dos guardas y su título de conversación', () => {
  const hit = (id: number, chat_id: string) => ({ _: 'message', id, chat_id, content: { _: 'messageText', text: { text: 'hola' } } });

  function buscador(over: { messages?: Record<string, any>[]; known?: string[]; titles?: Record<string, string>; next?: string; total?: number } = {}) {
    const invocations: Record<string, any>[] = [];
    const titulos: Record<string, string> = { '100': 'Ana', '300': 'Soporte', ...(over.titles ?? {}) };
    const known = new Set(over.known ?? []);
    const pidieron: string[] = [];
    const invoke = vi.fn(async (query: Record<string, any>) => {
      invocations.push(query);
      if (query._ === 'searchMessages') return { _: 'foundMessages', messages: over.messages ?? [hit(11, '100'), hit(12, '300')], next_offset: over.next ?? 'S1', total_count: over.total ?? 2 };
      return { _: 'ok' };
    });
    const context = fixture({
      invoke,
      chatKnown: (chatId: string) => known.has(chatId),
      chatOf: async (chatId: string) => { if (!known.has(chatId)) pidieron.push(chatId); return titulos[chatId] ? { _: 'chat', id: chatId, title: titulos[chatId] } : undefined; },
      projectMessages: async (items: Record<string, any>[]) => items.map(item => ({ id: String(item.id), chatId: String(item.chat_id), text: 'hola' })),
    }).context;
    return { context, invoke, pidieron, op: async (params: Record<string, any>) => (await executeWebOperation(context, 'messages.search', params)) as Record<string, any> };
  }

  it('fuera de un chat, las menciones se niegan con la frase del puente', async () => {
    const { context, invoke } = buscador();
    await expect(executeWebOperation(context, 'messages.search', { query: 'hola', global: true, filter: 'mentions' })).rejects.toThrow(MENTIONS_OUTSIDE_CHAT);
    expect(invoke, 'la negativa no pregunta a Telegram').not.toHaveBeenCalled();
  });

  it('sin texto y sin filtro la página sale vacía y cerrada', async () => {
    const { context, invoke } = buscador();
    expect(await executeWebOperation(context, 'messages.search', { query: '   ', global: true })).toEqual(EMPTY_SEARCH);
    expect(invoke, 'el atajo de `:4291` no gasta viaje').not.toHaveBeenCalled();
  });

  it('con filtro sí se pregunta, aunque no haya texto', async () => {
    const { invoke, op } = buscador();
    expect(await op({ query: '', global: true, filter: 'photos' })).not.toEqual(EMPTY_SEARCH);
    const enviado = sent(invoke, 'searchMessages');
    expect(enviado.filter).toEqual({ _: 'searchMessagesFilterPhoto' });
    expect(enviado.limit, 'cincuenta filas, como `search.limit=50`').toBe(50);
  });

  it('cada fila sale con el título de su conversación', async () => {
    const { op } = buscador();
    const pagina = await op({ query: 'hola', global: true });
    expect(pagina.messages.map((row: Record<string, any>) => row.chatTitle)).toEqual(['Ana', 'Soporte']);
    expect(pagina).toMatchObject({ nextOffset: 'S1', total: 2 });
  });

  it('la conversación que la sesión no puede nombrar sale con cadena vacía', async () => {
    const { op } = buscador({ messages: [hit(11, '100'), hit(12, '999')] });
    const pagina = await op({ query: 'hola', global: true });
    expect(pagina.messages.map((row: Record<string, any>) => row.chatTitle)).toEqual(['Ana', '']);
  });

  it('el techo son veinte cargas, y no cuenta las que ya estaban', async () => {
    const muchas = Array.from({ length: 25 }, (_, i) => hit(20 + i, String(500 + i)));
    const nombres = Object.fromEntries(muchas.map(row => [String(row.chat_id), `Chat ${row.chat_id}`]));
    const sinCache = buscador({ messages: muchas, titles: nombres });
    const primeras = await sinCache.op({ query: 'hola', global: true });
    expect(sinCache.pidieron.length, 'veinte cargas, ni una más').toBe(20);
    expect(primeras.messages.filter((row: Record<string, any>) => row.chatTitle === '').length, 'las cinco que se quedan fuera salen sin nombre').toBe(5);

    const conCache = buscador({
      messages: muchas, known: ['500', '501', '502', '503', '504'],
      titles: Object.fromEntries(muchas.map(row => [String(row.chat_id), `Chat ${row.chat_id}`])),
    });
    const pagina = await conCache.op({ query: 'hola', global: true });
    expect(conCache.pidieron.length, 'las cinco cacheadas no gastan ninguna de las veinte').toBe(20);
    expect(pagina.messages.filter((row: Record<string, any>) => row.chatTitle === '').length, 'y las veinticinco salen nombradas').toBe(0);
  });

  it('dentro del chat, la mención es la clase del puente y `pinned` deja de ser un filtro', async () => {
    const { invoke, op } = buscador({ messages: [] });
    await op({ query: 'hola', id: '100', filter: 'mentions' });
    expect(sent(invoke, 'searchChatMessages').filter, '`messageFilter:193`').toEqual({ _: 'searchMessagesFilterMention' });
    const fuera = buscador();
    await expect(fuera.op({ query: 'hola', global: true, filter: 'pinned' })).rejects.toThrow(/Filtro de búsqueda no válido/);
  });
});

describe('la lista de temas del foro sale nombrada, como la del puente', () => {
  /** `NativeBridge.java:2352` arma la fila llave por llave; aquí llega el `forumTopics` de TDLib sin tocar. */
  const foro = () => vi.fn(async (query: Record<string, any>) => {
    if (query._ === 'getForumTopics') return {
      _: 'forumTopics', topics: [
        { _: 'forumTopic', is_pinned: true, unread_count: 4, last_read_inbox_message_id: 4412, info: { _: 'forumTopicInfo', forum_topic_id: 1, name: '', is_general: true, is_closed: false, icon: { _: 'forumTopicIcon', color: 0, custom_emoji_id: 0 } }, last_message: { _: 'message', id: 40, date: 1_763_999_000, sender_id: { _: 'messageSenderUser', user_id: '9' }, content: { _: 'messageSticker', sticker: { emoji: '👍' } } } },
        { _: 'forumTopic', unread_count: 2, last_read_inbox_message_id: 4450, info: { _: 'forumTopicInfo', forum_topic_id: 2, name: 'Diseño', icon: { _: 'forumTopicIcon', color: 49882, custom_emoji_id: '106455274147020814' } }, last_message: { _: 'message', id: 88, date: 1_764_000_000, sender_id: { _: 'messageSenderUser', user_id: '9' }, content: { _: 'messageText', text: { text: 'Cerramos el borrador mañana' } } } },
        { _: 'forumTopic', unread_count: 0, last_read_inbox_message_id: 0, info: { _: 'forumTopicInfo', forum_topic_id: 3, name: 'Avisos', is_closed: true }, last_message: { _: 'message', id: 91, date: 1_764_000_900, is_outgoing: true, content: { _: 'messagePhoto', caption: { text: { text: 'x'.repeat(135) } } } } },
        { _: 'forumTopic', info: { _: 'forumTopicInfo', forum_topic_id: 4, name: 'Oculto', is_hidden: true } },
      ],
    };
    if (query._ === 'getUser') return { _: 'user', id: '9', first_name: 'Ana', last_name: 'Pérez' };
    return query._ === 'getSupergroup' ? { _: 'supergroup', id: '55', is_forum: true } : { _: 'ok' };
  });

  it('son las filas del puente, no el objeto de TDLib', async () => {
    const invoke = foro();
    const lista = await executeWebOperation(fixture({ invoke, chatOf: async (chatId: string) => ({ _: 'chat', id: chatId, type: { _: 'chatTypeSupergroup', supergroup_id: '55' } }) }).context, 'forum.topics', { id: '555' });
    // `<ForumTopics>` itera y ordena lo que recibe: un objeto en vez de la lista desmonta el árbol y la pestaña se queda en negro.
    expect(Array.isArray(lista)).toBe(true);
    expect(lista).toEqual([
      { id: 1, name: 'Tema general', closed: false, general: true, pinned: true, unread: 4, readInbox: '4412', iconColor: 0, lastText: '👍', date: 1_763_999_000, lastSender: 'Ana Pérez' },
      { id: 2, name: 'Diseño', closed: false, general: false, pinned: false, unread: 2, readInbox: '4450', iconColor: 49882, iconEmoji: '106455274147020814', lastText: 'Cerramos el borrador mañana', date: 1_764_000_000, lastSender: 'Ana Pérez' },
      { id: 3, name: 'Avisos', closed: true, general: false, pinned: false, unread: 0, readInbox: '0', lastText: `${'x'.repeat(120)}…`, date: 1_764_000_900, lastSender: 'Tú' },
    ]);
    expect(veces(invoke, 'getUser'), 'dos temas del mismo autor comparten su lectura de la persona').toBe(1);
  });

  it('un resultado sin temas se queda en lista vacía', async () => {
    const vacio = vi.fn(async (query: Record<string, any>) => (query._ === 'getForumTopics' ? { _: 'forumTopics' } : query._ === 'getSupergroup' ? { _: 'supergroup', id: '55', is_forum: true } : { _: 'ok' }));
    await expect(executeWebOperation(fixture({ invoke: vacio, chatOf: async (chatId: string) => ({ _: 'chat', id: chatId, type: { _: 'chatTypeSupergroup', supergroup_id: '55' } }) }).context, 'forum.topics', { id: '555' })).resolves.toEqual([]);
  });
});

describe('la guarda del foro es la del puente', () => {
  /** `NativeBridge.java:2342-2348`: sin supergrupo con `is_forum`, ninguno de los ocho brazos llega a Telegram. */
  const ocho = ['forum.topics', 'forum.create', 'forum.rename', 'forum.closed', 'forum.delete', 'forum.pin', 'forum.order', 'forum.open'];
  const escribe = ['createForumTopic', 'editForumTopic', 'toggleForumTopicIsClosed', 'deleteForumTopic', 'toggleForumTopicIsPinned', 'setPinnedForumTopics'];
  const foro = async (chatId: string) => ({ _: 'chat', id: chatId, type: { _: 'chatTypeSupergroup', supergroup_id: '55' } });
  const privado = async (chatId: string) => ({ _: 'chat', id: chatId, type: { _: 'chatTypePrivate', user_id: '9' } });

  it('lo que no es supergrupo se niega antes de preguntar el foro', async () => {
    const invoke = vi.fn(async (_query: Record<string, any>) => ({ _: 'ok' }));
    const { context } = fixture({ invoke, chatOf: privado });
    for (const method of ocho) {
      await expect(executeWebOperation(context, method, { id: '555', topicId: 7, name: 'Recados', topicIds: [7] })).rejects.toThrow(/Los temas solo existen en foros de supergrupos\./);
    }
    expect(veces(invoke, 'getSupergroup'), 'el supergrupo ni se pregunta si el chat ya no lo es').toBe(0);
    for (const verbo of escribe) expect(veces(invoke, verbo), `${verbo} no puede escribirse fuera de un foro`).toBe(0);
  });

  it('un supergrupo sin modo foro se niega con la segunda frase', async () => {
    const invoke = vi.fn(async (query: Record<string, any>) => (query._ === 'getSupergroup' ? { _: 'supergroup', id: '55', is_forum: false } : { _: 'ok' }));
    const { context } = fixture({ invoke, chatOf: foro });
    await expect(executeWebOperation(context, 'forum.topics', { id: '555' })).rejects.toThrow(/Este chat no es un foro\./);
    await expect(executeWebOperation(context, 'forum.create', { id: '555', name: 'Recados' })).rejects.toThrow(/Este chat no es un foro\./);
    expect(veces(invoke, 'getForumTopics')).toBe(0);
    expect(veces(invoke, 'createForumTopic')).toBe(0);
    expect(sent(invoke, 'getSupergroup')).toEqual({ _: 'getSupergroup', supergroup_id: '55' });
  });

  it('el foro pasa: primero el supergrupo, después el tema', async () => {
    const invoke = vi.fn(async (query: Record<string, any>) => (query._ === 'getSupergroup'
      ? { _: 'supergroup', id: '55', is_forum: true }
      : query._ === 'getForumTopic' ? { _: 'forumTopic', info: { _: 'forumTopicInfo', chat_id: '555', forum_topic_id: 7, name: 'Diseño', is_closed: false } } : { _: 'ok' }));
    const { context } = fixture({ invoke, chatOf: foro });
    expect(await executeWebOperation(context, 'forum.open', { id: '100', topicId: 7 })).toEqual({ id: 7, name: 'Diseño', closed: false });
    const orden = invoke.mock.calls.map(([query]) => query._);
    expect(orden.indexOf('getSupergroup'), 'la guarda va delante del tema').toBeLessThan(orden.indexOf('getForumTopic'));
  });
});

describe('los dos brazos de Premium salen con la forma que pinta la pantalla', () => {
  /** `NativeBridge.java:4432` arma `{premium,state,notice,paymentOptions}` y `:4435` arma `{stickers}`. */
  const opcion = (currency: string, amount: number, months: number, over: Record<string, any> = {}) => ({
    _: 'premiumStatePaymentOption', last_transaction_id: '1',
    payment_option: { _: 'premiumPaymentOption', currency, amount, discount_percentage: 0, month_count: months, store_product_id: `${currency}-${months}` },
    is_current: false, is_upgrade: false, ...over,
  });
  const estado = (options: Record<string, any>[], text = 'Premium activo hasta el 12 de diciembre') => ({
    _: 'premiumState', state: { _: 'formattedText', text, entities: [] }, payment_options: options,
  });

  it('la marca sale del usuario propio y cada plan tiene las seis claves del puente', async () => {
    const leer = vi.fn(async (query: Record<string, any>) => (query._ === 'getUser'
      ? { _: 'user', id: '9', is_premium: true }
      : query._ === 'getPremiumState' ? estado([opcion('EUR', 599, 12, { is_current: true }), opcion('USD', 349, 6, { is_upgrade: true })]) : { _: 'ok' }));
    const { context } = fixture({ invoke: leer });
    expect(await executeWebOperation(context, 'premium.state', {})).toEqual({
      premium: true,
      state: 'Premium activo hasta el 12 de diciembre',
      notice: STORE_PURCHASE_UNAVAILABLE,
      paymentOptions: [
        { currency: 'EUR', amount: 599, monthCount: 12, discountPercentage: 0, current: true, upgrade: false },
        { currency: 'USD', amount: 349, monthCount: 6, discountPercentage: 0, current: false, upgrade: true },
      ],
    });
    const orden = leer.mock.calls.map(([query]) => query._);
    expect(orden.indexOf('getUser'), 'la marca del usuario va delante del estado, como en el puente').toBeLessThan(orden.indexOf('getPremiumState'));
  });

  it('sin estado de Premium la pantalla recibe el esqueleto, no un rechazo', async () => {
    const leer = vi.fn(async (query: Record<string, any>) => {
      if (query._ === 'getUser') return { _: 'user', id: '9', is_premium: true };
      if (query._ === 'getPremiumState') throw new Error('TDLib dice que no');
      return { _: 'ok' };
    });
    const { context } = fixture({ invoke: leer });
    expect(await executeWebOperation(context, 'premium.state', {})).toEqual({ premium: true, state: '', notice: STORE_PURCHASE_UNAVAILABLE, paymentOptions: [] });
  });

  it('una cuenta sin Premium no se inventa marca y el texto largo se recorta a seiscientos', async () => {
    const leer = vi.fn(async (query: Record<string, any>) => (query._ === 'getPremiumState'
      ? estado([opcion('EUR', 599, 12, { payment_option: null }), null as unknown as Record<string, any>], 'x'.repeat(650))
      : { _: 'ok' }));
    const { context } = fixture({ invoke: leer });
    const value = await executeWebOperation(context, 'premium.state', {}) as Record<string, any>;
    expect(value.premium, 'sin `is_premium` en el usuario, la marca es falsa').toBe(false);
    expect(value.state).toBe(`${'x'.repeat(600)}…`);
    expect(value.paymentOptions, 'el `null` del puente no llega a la lista').toEqual([
      { currency: '', amount: 0, monthCount: 0, discountPercentage: 0, current: false, upgrade: false },
    ]);
  });

  it('los stickers vienen como media del puente, con el tope de veinticuatro dentro de la orden', async () => {
    const leer = vi.fn(async (query: Record<string, any>) => (query._ === 'getPremiumStickers'
      ? { _: 'stickers', stickers: [WEBP(701), null, { ...WEBP(702, '🎧'), format: { _: 'stickerFormatTgs' } }] }
      : { _: 'ok' }));
    const { context, published } = fixture({ invoke: leer });
    const value = await executeWebOperation(context, 'premium.stickers', {}) as Record<string, any>;
    expect(sent(leer, 'getPremiumStickers'), 'Android manda el límite en la orden, no lo corta la pantalla').toEqual({ _: 'getPremiumStickers', limit: 24 });
    expect(value.stickers.map((media: Record<string, any>) => media.id), 'el sticker nulo no deja un hueco').toEqual([701, 702]);
    expect(value.stickers[0]).toMatchObject({ kind: 'image', mime: 'image/webp', ready: false, size: 20_000, name: '😀' });
    expect(Object.keys(value.stickers[0]).filter(clave => /_/.test(clave)), 'no queda ninguna clave de TDLib').toEqual([]);
    expect(published.map((media: Record<string, any>) => media.id), 'la media se registra en el borde antes de pintar').toEqual([701, 702]);
  });

  it('un `getPremiumStickers` que no trae lista deja `{stickers:[]}`, no un objeto pelado', async () => {
    const leer = vi.fn(async () => ({ _: 'ok' }));
    const { context, published } = fixture({ invoke: leer });
    expect(await executeWebOperation(context, 'premium.stickers', {})).toEqual({ stickers: [] });
    expect(published).toEqual([]);
  });
});

// FM: tres brazos más de la deuda que dejó la FK salen con la forma que la pantalla lee (`ronda-fl-premium-forma.md`).
describe('la búsqueda de emojis y el plan de regalo salen con la forma de la pantalla', () => {
  /** `NativeBridge.java:4431`: `object("id",Long.toString(id),"emoji",…)` y `media` solo cuando el `dto.sticker` la da. */
  const emoji = (id: number, custom: string | null, emoji = '🐙') => ({
    ...WEBP(900 + id, emoji),
    full_type: custom === null ? { _: 'stickerFullTypeRegular' } : { _: 'stickerFullTypeCustomEmoji', custom_emoji_id: custom },
  });

  it('cada fila es `{id,emoji,media}`, con el cero y lo que no es emoji personalizado fuera', async () => {
    const leer = vi.fn(async (query: Record<string, any>) => (query._ === 'searchStickers'
      ? { _: 'stickers', stickers: [emoji(1, '106455274147020814', '🦄'), emoji(2, null), emoji(3, '0'), emoji(4, '12345678901234567')] }
      : { _: 'ok' }));
    const { context, published } = fixture({ invoke: leer });
    const value = await executeWebOperation(context, 'customEmoji.search', { query: '  unicornio  ' }) as Record<string, any>[];
    expect(sent(leer, 'searchStickers'), 'los sesenta y cuatro de búsqueda y los cuarenta y ocho de respuesta van en la orden').toEqual({
      _: 'searchStickers', sticker_type: { _: 'stickerTypeCustomEmoji' }, emojis: '', query: 'unicornio', input_language_codes: [], offset: 0, limit: 48,
    });
    expect(value.map((row: Record<string, any>) => row.id), 'el `id` es texto, como `Long.toString` del puente').toEqual(['106455274147020814', '12345678901234567']);
    expect(value.map((row: Record<string, any>) => row.emoji)).toEqual(['🦄', '🐙']);
    expect(Object.keys(value[0]), 'la fila tiene las tres claves y ninguna de TDLib').toEqual(['id', 'emoji', 'media']);
    expect(value[0].media).toMatchObject({ id: 901, kind: 'image', mime: 'image/webp' });
    expect(published.map((media: Record<string, any>) => media.id), 'la media se registra para que `/media/:id` la sirva').toEqual([901, 904]);
  });

  it('una búsqueda vacía vuelve como lista y una sin `query` se niega antes de preguntar', async () => {
    const sinLista = vi.fn(async () => ({ _: 'ok' }));
    expect(await executeWebOperation(fixture({ invoke: sinLista }).context, 'customEmoji.search', { query: 'zorro' })).toEqual([]);
    const noPregunta = vi.fn(async (_query: Record<string, any>) => ({ _: 'ok' }));
    const { context } = fixture({ invoke: noPregunta });
    await expect(executeWebOperation(context, 'customEmoji.search', {})).rejects.toThrow(/Los parámetros de la operación no son válidos\./);
    expect(veces(noPregunta, 'searchStickers'), 'el puente exige la clave, así que aquí tampoco se inventa una vacía').toBe(0);
  });

  it('el plan de regalo es `{options,notice}` con las cinco claves y sus nulos saltados', async () => {
    const leer = vi.fn(async (query: Record<string, any>) => (query._ === 'getPremiumGiftPaymentOptions'
      ? {
        _: 'premiumGiftPaymentOptions',
        options: [
          { _: 'premiumGiftPaymentOption', currency: 'EUR', amount: 499, star_count: 1900, month_count: 3, discount_percentage: 12 },
          null,
          { _: 'premiumGiftPaymentOption', currency: '', amount: 0, star_count: 0, month_count: 1, discount_percentage: 0 },
        ],
      }
      : { _: 'ok' }));
    const { context } = fixture({ invoke: leer });
    expect(await executeWebOperation(context, 'premium.gift.options', {})).toEqual({
      options: [
        { currency: 'EUR', amount: 499, starCount: 1900, monthCount: 3, discountPercentage: 12 },
        { currency: '', amount: 0, starCount: 0, monthCount: 1, discountPercentage: 0 },
      ],
      notice: STORE_PURCHASE_UNAVAILABLE,
    });
    expect(sent(leer, 'getPremiumGiftPaymentOptions'), 'la orden del puente no lleva parámetros').toEqual({ _: 'getPremiumGiftPaymentOptions' });
    const vacio = vi.fn(async () => ({ _: 'ok' }));
    expect(await executeWebOperation(fixture({ invoke: vacio }).context, 'premium.gift.options', {})).toEqual({ options: [], notice: STORE_PURCHASE_UNAVAILABLE });
  });

  it('el código se criba antes de preguntar y la forma vuelve en camelCase', async () => {
    const malo = vi.fn(async (_query: Record<string, any>) => ({ _: 'ok' }));
    const { context } = fixture({ invoke: malo });
    await expect(executeWebOperation(context, 'premium.gift.check', { code: 'corto' })).rejects.toThrow(STAR_BAD_GIFT_CODE);
    expect(veces(malo, 'checkPremiumGiftCode'), 'ningún código dudoso llega a Telegram').toBe(0);
    await expect(executeWebOperation(context, 'premium.gift.check', { code: `${'a'.repeat(2049)}` })).rejects.toThrow(/Los parámetros de la operación no son válidos\./);
    const limpiar = vi.fn(async (query: Record<string, any>) => (query._ === 'checkPremiumGiftCode'
      ? { _: 'premiumGiftCodeInfo', creation_date: 1_763_000_000, month_count: 3, use_date: 0 }
      : { _: 'ok' }));
    await executeWebOperation(fixture({ invoke: limpiar }).context, 'premium.gift.check', { code: 'https://t.me/premium/AAAA-BBBB_CCCC?x=1' });
    expect(sent(limpiar, 'checkPremiumGiftCode'), 'la criba quita el enlace y deja las doce y más letras').toEqual({ _: 'checkPremiumGiftCode', code: 'AAAA-BBBB_CCCC' });
  });

  it('las siete claves del código salen del `giftCodeInfo`, con el creador solo cuando hay nombre', async () => {
    const info = (over: Record<string, any> = {}) => ({
      _: 'premiumGiftCodeInfo', creation_date: 1_763_000_000, is_from_giveaway: false, month_count: 3, day_count: 0,
      use_date: 0, user_id: '9', giveaway_message_id: 0, creator_id: { _: 'messageSenderUser', user_id: '9' }, ...over,
    });
    const leer = vi.fn(async (query: Record<string, any>) => (query._ === 'checkPremiumGiftCode'
      ? info()
      : query._ === 'getUser' ? { _: 'user', id: '9', first_name: 'Ana', last_name: 'Pérez' } : { _: 'ok' }));
    const { context } = fixture({ invoke: leer });
    expect(await executeWebOperation(context, 'premium.gift.check', { code: 'AAAA-BBBB-CCCC' })).toEqual({
      creationDate: 1_763_000_000, fromGiveaway: false, monthCount: 3, dayCount: 0, useDate: 0, used: false, userId: '9', creator: 'Ana Pérez',
    });
    expect(veces(leer, 'getUser'), 'un mismo remitente se pide una sola vez').toBe(1);
    const usado = vi.fn(async (query: Record<string, any>) => (query._ === 'checkPremiumGiftCode'
      ? info({ is_from_giveaway: true, giveaway_message_id: 4412, use_date: 1_764_000_000, month_count: 0, day_count: 30 })
      : query._ === 'getUser' ? { _: 'user', id: '9', first_name: 'Sorteo', last_name: 'de noviembre' } : { _: 'ok' }));
    expect(await executeWebOperation(fixture({ invoke: usado }).context, 'premium.gift.check', { code: 'AAAA-BBBB-CCCC' })).toEqual({
      creationDate: 1_763_000_000, fromGiveaway: true, monthCount: 0, dayCount: 30, useDate: 1_764_000_000, used: true, userId: '9',
      creator: 'Sorteo de noviembre', giveawayMessageId: '4412',
    });
    expect(veces(usado, 'getUser'), 'el nombre del sorteo también pasa por el mismo `getUser`').toBe(1);
  });

  it('el creador lo resuelve el puente: canal por su título, oculto por «Telegram», fallido por nada', async () => {
    const canal = (creatorId: Record<string, any>, chatOf?: (chatId: string) => Promise<any>) => {
      const leer = vi.fn(async (query: Record<string, any>) => (query._ === 'checkPremiumGiftCode'
        ? { _: 'premiumGiftCodeInfo', creation_date: 1_763_000_000, month_count: 6, use_date: 0, user_id: '9', creator_id: creatorId }
        : { _: 'ok' }));
      return fixture({ invoke: leer, ...(chatOf ? { chatOf } : {}) });
    };
    expect((await executeWebOperation(canal({ _: 'messageSenderChat', chat_id: '100' }).context, 'premium.gift.check', { code: 'AAAA-BBBB-CCCC' }) as Record<string, any>).creator, 'el título que guarda la sesión').toBe('Ana');
    const sinChat = canal({ _: 'messageSenderChat', chat_id: '999' }, async () => undefined);
    expect((await executeWebOperation(sinChat.context, 'premium.gift.check', { code: 'AAAA-BBBB-CCCC' }) as Record<string, any>).creator, 'la reserva de `TdSession.senderName:1315`').toBe('Conversación');
    expect((await executeWebOperation(canal({ _: 'messageSenderHidden' }).context, 'premium.gift.check', { code: 'AAAA-BBBB-CCCC' }) as Record<string, any>).creator).toBe('Telegram');
    const falla = vi.fn(async (query: Record<string, any>) => {
      if (query._ === 'getUser') throw new Error('TDLib no conoce ese usuario');
      return { _: 'premiumGiftCodeInfo', creation_date: 1_763_000_000, month_count: 1, use_date: 0, user_id: '9', creator_id: { _: 'messageSenderUser', user_id: '9' } };
    });
    const value = await executeWebOperation(fixture({ invoke: falla }).context, 'premium.gift.check', { code: 'AAAA-BBBB-CCCC' }) as Record<string, any>;
    expect(Object.keys(value), 'el `answerGiftCode(value,"",…)` del puente no deja clave vacía').toEqual(['creationDate', 'fromGiveaway', 'monthCount', 'dayCount', 'useDate', 'used', 'userId']);
  });

  it('el canje comparte la criba del puente: el mismo código que se comprueba es el que viaja', async () => {
    const aplicar = vi.fn(async (_query: Record<string, any>) => ({ _: 'ok' }));
    const { context } = fixture({ invoke: aplicar });
    await expect(executeWebOperation(context, 'premium.gift.apply', { code: 'corto' })).rejects.toThrow(STAR_BAD_GIFT_CODE);
    expect(veces(aplicar, 'applyPremiumGiftCode'), 'ningún código dudoso llega a Telegram').toBe(0);
    await executeWebOperation(context, 'premium.gift.apply', { code: 'https://t.me/premium/AAAA-BBBB_CCCC?x=1' });
    expect(sent(aplicar, 'applyPremiumGiftCode'), '`NativeBridge.java:4442` criba a dos mil cuarenta y ocho, como el check de `:4437`').toEqual({ _: 'applyPremiumGiftCode', code: 'AAAA-BBBB_CCCC' });
  });
});

describe('ronda FN · los ajustes que Telegram guarda por tipo de chat', () => {
  /** Las once claves de `contract.ts:70`, en el orden en que las escribe `ScopeSettings.java:50-61`. */
  const FILA = ['scope', 'muted', 'muteFor', 'sound', 'preview', 'muteStories', 'storyDefault', 'storySound', 'storyPoster', 'quietPinned', 'quietMentions'];
  const crudo = (over: Record<string, any> = {}) => ({
    _: 'scopeNotificationSettings', mute_for: 0, sound_id: -1, show_preview: true, use_default_mute_stories: true,
    mute_stories: false, story_sound_id: 4812, show_story_poster: true, disable_pinned_message_notifications: false,
    disable_mention_notifications: true, ...over,
  });
  const lista = (sonido: Record<string, any>[]) => ({ _: 'notificationSounds', notification_sounds: sonido });
  const sonido = (id: number, title: string, duration = 1) => ({ _: 'notificationSound', id, title, duration });

  it('los tres alcances se leen uno tras otro y cada fila sale con sus once claves', async () => {
    const leer = vi.fn(async (query: Record<string, any>) => {
      if (query._ === 'getSavedNotificationSounds') return lista([sonido(4812, 'Campana', 2)]);
      const nombre = String(query.scope?._ ?? '');
      return crudo(nombre === 'notificationSettingsScopeGroupChats' ? { mute_for: 3_600 } : nombre === 'notificationSettingsScopeChannelChats' ? { sound_id: 0 } : {});
    });
    const answer = await executeWebOperation(fixture({ invoke: leer }).context, 'notify.scopes', { accountId: '9' }) as Record<string, any>;
    expect(leer.mock.calls.filter(([q]) => q._ === 'getScopeNotificationSettings').map(([q]) => q.scope._), '`ScopeSettings.java:20`: los tres, en el orden en que la pantalla los pinta').toEqual([
      'notificationSettingsScopePrivateChats', 'notificationSettingsScopeGroupChats', 'notificationSettingsScopeChannelChats',
    ]);
    expect(Object.keys(answer.scopes[0]), 'ni una clave más que las once del contrato').toEqual(FILA);
    expect(answer.scopes[0]).toEqual({ scope: 'private', muted: false, muteFor: 0, sound: '-1', preview: true, muteStories: false, storyDefault: true, storySound: '4812', storyPoster: true, quietPinned: false, quietMentions: true });
    expect(answer.scopes[1], '`ScopeSettings.java:52`: lo mudo sale del tiempo restante, no de un campo propio').toMatchObject({ muted: true, muteFor: 3_600 });
    expect(answer.scopes[2], 'un canal silenciado con `sound_id: 0` sigue teniendo su fila').toMatchObject({ muted: false, sound: '0' });
    expect(answer.sounds, 'el identificador viaja en texto: un int64 no sobrevive a un double (`:46`)').toEqual([{ id: '4812', title: 'Campana', duration: 2 }]);
  });

  it('sin la lista de sonidos la lectura sigue en pie, y con la lista sucia solo salen los candidatos', async () => {
    const falla = vi.fn(async (query: Record<string, any>) => {
      if (query._ === 'getSavedNotificationSounds') throw new Error('Telegram no devolvió la lista.');
      return crudo();
    });
    const answer = await executeWebOperation(fixture({ invoke: falla }).context, 'notify.scopes', { accountId: '9' }) as Record<string, any>;
    expect(answer.sounds, '`NativeBridge.java:1486`: contesta con la lista vacía, los dos estados siguen valiendo').toEqual([]);
    expect(answer.scopes).toHaveLength(3);
    const sucia = vi.fn(async (query: Record<string, any>) => (query._ === 'getSavedNotificationSounds'
      ? lista([sonido(-1, 'aplicación'), sonido(0, 'silencio'), sonido(-9, 'raro'), sonido(77, 'X'.repeat(70)), ...Array.from({ length: 70 }, (_, i) => sonido(i + 1, `S${i}`))])
      : crudo()));
    const limpia = await executeWebOperation(fixture({ invoke: sucia }).context, 'notify.scopes', { accountId: '9' }) as Record<string, any>;
    expect(limpia.sounds[0].id, '`ScopeSettings.java:70`: -1, 0 y los negativos no son candidatos').toBe('77');
    expect(limpia.sounds[0].title, 'el título se poda como lo poda `NativeSnapshot.limit`').toBe(`${'X'.repeat(64)}…`);
    expect(limpia.sounds.length, 'sesenta y cuatro y ni uno más').toBe(64);
    expect(limpia.sounds[63].id).toBe('63');
  });

  it('la lectura exige la cuenta con la que se abrió el panel', async () => {
    const leer = vi.fn(async (_query: Record<string, any>) => crudo());
    const { context } = fixture({ invoke: leer });
    await expect(executeWebOperation(context, 'notify.scopes', {})).rejects.toThrow('Identificador no válido.');
    await expect(executeWebOperation(context, 'notify.scopes', { accountId: '11' })).rejects.toThrow(SAFETY_ACCOUNT);
    expect(veces(leer, 'getScopeNotificationSettings'), '`NativeBridge.java:1464`: `AccountSafetyPolicy.owner` antes de la primera pregunta').toBe(0);
  });

  it('la escritura parte de lo que Telegram dice en ese instante y solo cambia lo tocado', async () => {
    const aplicar = vi.fn(async (query: Record<string, any>) => (query._ === 'getScopeNotificationSettings' ? crudo({ mute_for: 600, show_preview: false }) : { _: 'ok' }));
    const answer = await executeWebOperation(fixture({ invoke: aplicar }).context, 'notify.scope.save', { accountId: '9', scope: 'group', patch: { muteFor: 3_600, muted: true } }) as Record<string, any>;
    expect(sent(aplicar, 'setScopeNotificationSettings'), '`SetScopeNotificationSettings` sustituye el objeto entero: lo que no se tocó viaja tal como lo dio la lectura').toEqual({
      _: 'setScopeNotificationSettings', scope: { _: 'notificationSettingsScopeGroupChats' },
      notification_settings: { _: 'scopeNotificationSettings', mute_for: 3_600, sound_id: '-1', show_preview: false, use_default_mute_stories: true, mute_stories: false, story_sound_id: '4812', show_story_poster: true, disable_pinned_message_notifications: false, disable_mention_notifications: true },
    });
    expect(aplicar.mock.calls.map(([q]) => q._), 'leer, escribir y releer (`NativeBridge.java:1499-1526`)').toEqual(['getScopeNotificationSettings', 'setScopeNotificationSettings', 'getScopeNotificationSettings']);
    expect(answer.scope, '`respondScope:1530`: la pantalla pinta la fila releída, no el parche').toBe('group');
    expect(Object.keys(answer)).toEqual(FILA);
  });

  it('la lista de sonidos solo se pide cuando el parche toca un sonido', async () => {
    const aplicar = vi.fn(async (query: Record<string, any>) => (query._ === 'getSavedNotificationSounds' ? lista([sonido(77, 'Suave')]) : crudo()));
    await executeWebOperation(fixture({ invoke: aplicar }).context, 'notify.scope.save', { accountId: '9', scope: 'private', patch: { preview: false } });
    expect(veces(aplicar, 'getSavedNotificationSounds'), '`NativeBridge.java:1500`: sin sonido en el parche no hace falta la lista').toBe(0);
    await executeWebOperation(fixture({ invoke: aplicar }).context, 'notify.scope.save', { accountId: '9', scope: 'private', patch: { sound: '77' } });
    expect(veces(aplicar, 'getSavedNotificationSounds'), 'con sonido, la lista es la guarda del identificador').toBe(1);
    expect(sent(aplicar, 'setScopeNotificationSettings').notification_settings.sound_id).toBe('77');
  });

  it('un sonido nuevo tiene que ser -1, 0 o uno que la cuenta tenga guardado', async () => {
    const aplicar = vi.fn(async (query: Record<string, any>) => (query._ === 'getSavedNotificationSounds' ? lista([sonido(77, 'Suave')]) : crudo()));
    const { context } = fixture({ invoke: aplicar });
    await expect(executeWebOperation(context, 'notify.scope.save', { accountId: '9', scope: 'private', patch: { sound: '4812' } })).rejects.toThrow(SCOPE_UNKNOWN_SOUND);
    await expect(executeWebOperation(context, 'notify.scope.save', { accountId: '9', scope: 'private', patch: { storySound: 'novecuenta' } })).rejects.toThrow(SCOPE_BAD_SOUND('sonido de las historias'));
    expect(veces(aplicar, 'setScopeNotificationSettings'), '`ScopeSettings.java:137-146`: nada de esto llega a escribirse').toBe(0);
    await executeWebOperation(context, 'notify.scope.save', { accountId: '9', scope: 'private', patch: { storySound: '-1' } });
    expect(sent(aplicar, 'setScopeNotificationSettings').notification_settings.story_sound_id, 'los dos estados pasan sin estar en la lista').toBe('-1');
  });

  it('la lista no puede afirmarse y el sonido viaja: la escritura se detiene antes', async () => {
    const aplicar = vi.fn(async (query: Record<string, any>) => {
      if (query._ === 'getSavedNotificationSounds') throw new Error('Telegram no devolvió la lista.');
      return crudo();
    });
    await expect(executeWebOperation(fixture({ invoke: aplicar }).context, 'notify.scope.save', { accountId: '9', scope: 'group', patch: { sound: '77' } })).rejects.toThrow(SCOPE_SOUNDS_FAILED);
    expect(veces(aplicar, 'setScopeNotificationSettings'), '`NativeBridge.java:1504`: aquí la lista no es ornamento').toBe(0);
  });

  it('las claves y los valores que Telegram no admite se rechazan por su nombre', async () => {
    const aplicar = vi.fn(async (query: Record<string, any>) => (query._ === 'getScopeNotificationSettings' ? crudo() : { _: 'ok' }));
    const { context } = fixture({ invoke: aplicar });
    const pedir = (patch: Record<string, any>) => executeWebOperation(context, 'notify.scope.save', { accountId: '9', scope: 'private', patch });
    await expect(pedir({ mudo: true })).rejects.toThrow(SCOPE_BAD_KEY);
    await expect(pedir({ muteFor: 3_600, muted: false })).rejects.toThrow(SCOPE_MUTE_CONFLICT);
    await expect(pedir({ muteFor: 2_147_483_648 })).rejects.toThrow(SCOPE_BAD_MUTE);
    await expect(pedir({ muteFor: 1.5 })).rejects.toThrow(SCOPE_BAD_MUTE);
    await expect(pedir({ preview: 'sí' })).rejects.toThrow(SCOPE_NOT_FLAG);
    await expect(pedir({})).rejects.toThrow(SCOPE_NOTHING);
    expect(veces(aplicar, 'setScopeNotificationSettings'), 'ninguna de las seis escrituras salió del gateway').toBe(0);
    await executeWebOperation(context, 'notify.scope.save', { accountId: '9', scope: 'private', patch: { muted: true } });
    expect(sent(aplicar, 'setScopeNotificationSettings').notification_settings.mute_for, '`muted` solo escribe el tope del puente').toBe(SCOPE_MAX_MUTE);
  });

  it('un parche que no cambia nada no escribe, y la cuenta que cambió responde `false`', async () => {
    const aplicar = vi.fn(async (query: Record<string, any>) => (query._ === 'getScopeNotificationSettings' ? crudo({ mute_for: 0, show_preview: true }) : { _: 'ok' }));
    const { context } = fixture({ invoke: aplicar });
    await expect(executeWebOperation(context, 'notify.scope.save', { accountId: '9', scope: 'private', patch: { preview: true } })).rejects.toThrow(SCOPE_NOTHING);
    expect(veces(aplicar, 'setScopeNotificationSettings'), '`NativeBridge.java:1520`: sin diferencia no hay orden que mandar').toBe(0);
    expect(await executeWebOperation(context, 'notify.scope.save', { accountId: '11', scope: 'private', patch: { preview: false } }), ':1493 — no es un error, es la barra que sigue ahí').toBe(false);
    await expect(executeWebOperation(context, 'notify.scope.save', { accountId: '9', scope: 'supergroup', patch: { preview: false } })).rejects.toThrow(SCOPE_BAD);
    expect(veces(aplicar, 'getScopeNotificationSettings'), '`ScopeSettings.java:23-29`: un alcance inventado no llega a preguntarse').toBe(1);
  });
});

describe('ronda FO · los estados emoji que la cuenta puede ponerse y las estadísticas de la comunidad', () => {
  /** La fila de `NativeBridge.java:325`: el tipo custom es lo único que cuenta, con su caducidad. */
  const marcado = (id: string, expira = 0) => ({ _: 'emojiStatus', expiration_date: expira, type: { _: 'emojiStatusTypeCustomEmoji', custom_emoji_id: id } });
  /** El `Sticker` de `:335`, con el `full_type` que `customEmojiId:4992-4995` mira antes de dar la media. */
  const pegatina = (id: string, emoji = '🙂', over: Record<string, any> = {}) => ({
    ...WEBP(Number(id) % 900 + 10, emoji), full_type: { _: 'stickerFullTypeCustomEmoji', custom_emoji_id: id }, ...over,
  });
  /** El `StatisticalValue` de `TdApi.java:81988`: `value` y `previous_value`, con NaN cuando Telegram no lo sabe. */
  const cifra = (value: number, previous_value = NaN) => ({ _: 'statisticalValue', value, previous_value });

  it('los tres pasos se piden en orden y cada uno sigue adelante aunque el anterior falle', async () => {
    const leer = vi.fn(async (query: Record<string, any>) => {
      if (query._ === 'getDefaultEmojiStatuses') throw new Error('Telegram no dio los por defecto.');
      if (query._ === 'getThemedEmojiStatuses') return { _: 'emojiStatuses', custom_emoji_ids: ['7', '7', '0', '8'] };
      if (query._ === 'getRecentEmojiStatuses') return { _: 'emojiStatuses', emoji_statuses: [marcado('9', 1_800_000_000)] };
      if (query._ === 'getCustomEmojiStickers') return { _: 'stickers', stickers: [pegatina('7'), pegatina('9', '🎧')] };
      return { _: 'ok' };
    });
    const answer = await executeWebOperation(fixture({ invoke: leer }).context, 'emojiStatus.options', {}) as Record<string, any>[];
    expect(leer.mock.calls.map(([q]) => q._), '`NativeBridge.java:318-337`: tres lecturas y la media, en ese orden y ninguna repetida').toEqual(['getDefaultEmojiStatuses', 'getThemedEmojiStatuses', 'getRecentEmojiStatuses', 'getCustomEmojiStickers']);
    expect(answer.map(row => row.id), 'el cero y el repetido no entran (`addEmojiStatusIds:329`) y los recientes van al final').toEqual(['7', '8', '9']);
    expect(answer[0].expiration, '`:329`: los de tema caducan a cero, no se inventa un plazo').toBe(0);
    expect(answer[2].expiration, '`:325`: la caducidad del reciente es la que viaja').toBe(1_800_000_000);
    expect(Object.keys(answer[0]), '`:341-342`: la fila es id, caducidad, media y emoji, y en este orden').toEqual(['id', 'expiration', 'media', 'emoji']);
    expect(answer[1], 'un identificador sin sticker no se inventa: sale sin `media` y sin `emoji`').toEqual({ id: '8', expiration: 0 });
  });

  it('el orden lo fija la primera vez que se vio el identificador, y los recientes solo cambian la caducidad', async () => {
    const leer = vi.fn(async (query: Record<string, any>) => {
      if (query._ === 'getDefaultEmojiStatuses') return { _: 'emojiStatuses', custom_emoji_ids: ['5', '6'] };
      if (query._ === 'getThemedEmojiStatuses') return { _: 'emojiStatuses', custom_emoji_ids: ['5', '4'] };
      if (query._ === 'getRecentEmojiStatuses') return { _: 'emojiStatuses', emoji_statuses: [marcado('5', 4_444), marcado('6', 5_555)] };
      if (query._ === 'getCustomEmojiStickers') return { _: 'stickers', stickers: [] };
      return { _: 'ok' };
    });
    const answer = await executeWebOperation(fixture({ invoke: leer }).context, 'emojiStatus.options', {}) as Record<string, any>[];
    expect(answer.map(row => row.id), '`LinkedHashMap` de `:319`: el cinco entra por defecto y no se mueve por estar en tema o en recientes').toEqual(['5', '6', '4']);
    expect(answer.map(row => row.expiration), '`ids.put` de `:325` écrasina la caducidad sin tocar la plaza').toEqual([4_444, 5_555, 0]);
    expect(sent(leer, 'getCustomEmojiStickers').custom_emoji_ids, 'los tres se piden juntos, en el orden de la lista').toEqual(['5', '6', '4']);
  });

  it('la media puede faltar sin romper la respuesta, y las doscientas plazas son un tope del puente', async () => {
    const desbordado = vi.fn(async (query: Record<string, any>) => {
      if (query._ === 'getDefaultEmojiStatuses' || query._ === 'getThemedEmojiStatuses') return { _: 'emojiStatuses', custom_emoji_ids: [] };
      if (query._ === 'getRecentEmojiStatuses') return { _: 'emojiStatuses', emoji_statuses: Array.from({ length: 250 }, (_x, i) => marcado(String(i + 1))) };
      return { _: 'stickers', stickers: [] };
    });
    await executeWebOperation(fixture({ invoke: desbordado }).context, 'emojiStatus.options', {});
    expect(sent(desbordado, 'getCustomEmojiStickers').custom_emoji_ids, '`emojiStatusMedia:333`: `new long[Math.min(ids.size(),200)]`').toHaveLength(200);
    const rota = vi.fn(async (query: Record<string, any>) => {
      if (query._ === 'getDefaultEmojiStatuses') return { _: 'emojiStatuses', custom_emoji_ids: ['7'] };
      if (query._ === 'getThemedEmojiStatuses' || query._ === 'getRecentEmojiStatuses') return { _: 'emojiStatuses' };
      if (query._ === 'getCustomEmojiStickers') throw new Error('Telegram no bajó la media.');
      return { _: 'ok' };
    });
    const answer = await executeWebOperation(fixture({ invoke: rota }).context, 'emojiStatus.options', {}) as Record<string, any>[];
    expect(answer, '`NativeBridge.java:336`: la rama de error contesta las filas sin medios, no falla').toEqual([{ id: '7', expiration: 0 }]);
  });

  it('sin un solo identificador no hay cuarta lectura, y la media publicada es lo que la pantalla puede ver', async () => {
    const vacia = vi.fn(async (_query: Record<string, any>) => { throw new Error('Telegram no tiene estados para esta cuenta.'); });
    const answer = await executeWebOperation(fixture({ invoke: vacia }).context, 'emojiStatus.options', {}) as Record<string, any>[];
    expect(answer, '`emojiStatusMedia:332`: lista vacía y respuesta vacía, sin preguntar medios').toEqual([]);
    expect(veces(vacia, 'getCustomEmojiStickers'), 'no hay fila cuyo medio pedir').toBe(0);
    const publicadas: Record<string, any>[] = [];
    const lleno = vi.fn(async (query: Record<string, any>) => {
      if (query._ === 'getDefaultEmojiStatuses') return { _: 'emojiStatuses', custom_emoji_ids: ['7', '8'] };
      if (query._ === 'getThemedEmojiStatuses' || query._ === 'getRecentEmojiStatuses') return { _: 'emojiStatuses' };
      if (query._ === 'getCustomEmojiStickers') return { _: 'stickers', stickers: [pegatina('7'), { ...pegatina('8'), full_type: { _: 'stickerFullTypeRegular' } }] };
      return { _: 'ok' };
    });
    const conMedias = await executeWebOperation(fixture({ invoke: lleno, publishImages: items => { publicadas.push(...(items.filter(Boolean) as unknown as Record<string, any>[])); } }).context, 'emojiStatus.options', {}) as Record<string, any>[];
    expect(conMedias.map(row => row.id), '`customEmojiId:4992-4995`: el `full_type` regular no es un estado emoji').toEqual(['7', '8']);
    expect(conMedias[1], 'la fila sin media tampoco tiene emoji').toEqual({ id: '8', expiration: 0 });
    expect(publicadas, '`/media/:id` solo sirve lo que la sesión recuerda: la media buena se registra una sola vez').toHaveLength(1);
  });

  it('fuera de un supergrupo no se pregunta nada, y el `is_dark` del puente no lo elige la pantalla', async () => {
    const leer = vi.fn(async (_query: Record<string, any>) => ({ _: 'chatStatisticsChannel' }));
    const { context } = fixture({ invoke: leer });
    await expect(executeWebOperation(context, 'groups.stats', { id: '100' })).rejects.toThrow(STATS_NOT_A_COMMUNITY);
    await expect(executeWebOperation(context, 'groups.stats', { id: '999' })).rejects.toThrow(STATS_NOT_A_COMMUNITY);
    expect(veces(leer, 'getChatStatistics'), '`NativeBridge.java:887`: el chat se mira antes de preguntarle a Telegram').toBe(0);
    const comunidad = { chatOf: async () => ({ _: 'chat', id: '100', type: { _: 'chatTypeSupergroup', supergroup_id: '55' } }) };
    await executeWebOperation(fixture({ ...comunidad, invoke: leer }).context, 'groups.stats', { id: '100', dark: true });
    expect(sent(leer, 'getChatStatistics'), '`NativeBridge.java:887` pasa `false` siempre: el visitante no pinta los gráficos de Telegram').toEqual({ _: 'getChatStatistics', chat_id: '100', is_dark: false });
  });

  it('un canal sale con sus ocho fichas, el periodo en ISO y la tabla vacía', async () => {
    const leer = vi.fn(async (query: Record<string, any>) => (query._ === 'getChatStatistics' ? {
      _: 'chatStatisticsChannel', period: { _: 'dateRange', start_date: 20261101, end_date: 20261130 },
      member_count: cifra(1204, 1180), mean_message_view_count: cifra(NaN, 400), mean_message_share_count: cifra(12.5),
      mean_message_reaction_count: undefined, mean_story_view_count: cifra(80, NaN), mean_story_share_count: cifra(3),
      mean_story_reaction_count: cifra(1), enabled_notifications_percentage: 64.5,
    } : { _: 'ok' }));
    const answer = await executeWebOperation(fixture({ chatOf: async () => ({ _: 'chat', id: '100', type: { _: 'chatTypeSupergroup', supergroup_id: '55' } }), invoke: leer }).context, 'groups.stats', { id: '100' }) as Record<string, any>;
    expect(answer.kind).toBe('channel');
    expect([answer.from, answer.to], '`GroupChatStats.java:98-100`: `yyyymmdd` a fecha ISO, sin zona horaria de por medio').toEqual(['2026-11-01', '2026-11-30']);
    expect(answer.values.map((card: Record<string, any>) => card.id), 'la ficha sin número acabado se omite (`:84`) y el porcentaje entra al final (`:61-62`)').toEqual(['members', 'sharesPerPost', 'viewsPerStory', 'sharesPerStory', 'reactionsPerStory', 'notifications']);
    expect(answer.values[0], '`previous` solo viaja si también es acabado (`:86`)').toEqual({ id: 'members', value: 1204, previous: 1180 });
    expect(answer.values[1], 'sin `previous` no hay flecha, y su ausencia no es un cero').toEqual({ id: 'sharesPerPost', value: 12.5 });
    expect(answer.top, '`GroupChatStats.java:49`: la tabla de remitentes es de grupo, no de canal').toEqual([]);
    expect(Object.keys(answer), '`contract.ts:252`: kind, periodo, fichas y tabla, y ninguna clave de TDLib').toEqual(['kind', 'from', 'to', 'values', 'top']);
  });

  it('un supergrupo añade la tabla de los que más escriben, con el nombre que sabe la sesión', async () => {
    const leer = vi.fn(async (query: Record<string, any>) => (query._ === 'getChatStatistics' ? {
      _: 'chatStatisticsSupergroup', period: { _: 'dateRange', start_date: 0, end_date: 0 },
      member_count: cifra(300, 250), message_count: cifra(4100, 3900), viewer_count: cifra(180), sender_count: cifra(44),
      top_senders: [{ _: 'chatStatisticsMessageSenderInfo', user_id: '77', sent_message_count: 40, average_character_count: 120 }, null, { _: 'chatStatisticsMessageSenderInfo', user_id: '78' }],
    } : query._ === 'getUser' ? { _: 'user', id: query.user_id, first_name: query.user_id === '77' ? 'Beto' : '', last_name: '', type: { _: 'userTypeRegular' } } : { _: 'ok' }));
    const answer = await executeWebOperation(fixture({ chatOf: async () => ({ _: 'chat', id: '100', type: { _: 'chatTypeSupergroup', supergroup_id: '55' } }), invoke: leer }).context, 'groups.stats', { id: '100' }) as Record<string, any>;
    expect('from' in answer, '`GroupChatStats.java:93`: con ceros no hay periodo que enseñar').toBe(false);
    expect(answer.values.map((card: Record<string, any>) => card.id), '`:67-70`, las cuatro en el orden del puente').toEqual(['members', 'messages', 'viewers', 'senders']);
    expect(answer.top, '`if(sender==null)continue` de `:72` y la reserva de nombre de `:74`').toEqual([
      { name: 'Beto', messages: 40, avgChars: 120 },
      { name: 'Usuario de Telegram', messages: 0, avgChars: 0 },
    ]);
    expect(veces(leer, 'getUser'), 'el nombre sale de la caché de la sesión, como el `session.user(id)` de `:887`').toBe(2);
  });

  it('el rechazo de Telegram se traduce, y lo demás no se reenvía', async () => {
    const comunidad = { chatOf: async () => ({ _: 'chat', id: '100', type: { _: 'chatTypeSupergroup', supergroup_id: '55' } }) };
    const negado = vi.fn(async (_query: Record<string, any>) => { throw new Error('getChatStatistics failed: 403 CHANNEL_ADMIN_REQUIRED'); });
    await expect(executeWebOperation(fixture({ ...comunidad, invoke: negado }).context, 'groups.stats', { id: '100' })).rejects.toThrow(STATS_NO_RIGHT);
    const otro = vi.fn(async (_query: Record<string, any>) => { throw new Error('getChatStatistics failed: 500 algo privado del usuario'); });
    await expect(executeWebOperation(fixture({ ...comunidad, invoke: otro }).context, 'groups.stats', { id: '100' })).rejects.toThrow(STATS_BROKEN);
    const mudo = vi.fn(async (_query: Record<string, any>) => { throw new Error(''); });
    await expect(executeWebOperation(fixture({ ...comunidad, invoke: mudo }).context, 'groups.stats', { id: '100' })).rejects.toThrow(STATS_BROKEN);
  });

  it('una cuenta que cambió a mitad de lectura y una forma que no es de comunidad', async () => {
    const comunidad = { chatOf: async () => ({ _: 'chat', id: '100', type: { _: 'chatTypeSupergroup', supergroup_id: '55' } }) };
    let cuenta = '9';
    const mutante = vi.fn(async (_query: Record<string, any>) => { cuenta = '11'; return { _: 'chatStatisticsChannel', period: { _: 'dateRange', start_date: 20261101, end_date: 20261102 } }; });
    await expect(executeWebOperation(fixture({ ...comunidad, selfId: () => cuenta, invoke: mutante }).context, 'groups.stats', { id: '100' })).rejects.toThrow(STATS_CHANGED);
    const rara = vi.fn(async (query: Record<string, any>) => (query._ === 'getChatStatistics' ? { _: 'chatStatisticsBasicGroup' } : { _: 'ok' }));
    await expect(executeWebOperation(fixture({ ...comunidad, invoke: rara }).context, 'groups.stats', { id: '100' })).rejects.toThrow(STATS_BROKEN);
    expect(veces(rara, 'getUser'), '`GroupChatStats.java:77`: sin forma no hay nombre que preguntar').toBe(0);
  });
});

describe('ronda FP · los fondos de la cuenta se leen proyectados y se ponen en el modo que toca', () => {
  /** La tienda de los dos huecos (`AccountBackgrounds.java:113-157`) simulada sin tocar el disco, como los filtros de `:63`. */
  const huecos = (inicial: Record<string, any> = {}) => {
    let store: Record<string, any> = { ...inicial };
    return {
      get crudo() { return store; },
      chosenId: async (owner: string, dark: boolean) => (store.owner === owner && store[dark ? 'dark' : 'light'] ? String(store[dark ? 'dark' : 'light'].id ?? '') : ''),
      put: async (owner: string, dark: boolean, row: Record<string, any> | null) => {
        if (!owner) return; // `AccountBackgrounds.java:114`
        const key = dark ? 'dark' : 'light';
        const next = { ...store };
        if (row === null) delete next[key]; else next[key] = row; // `:118-119`
        next.owner = owner; // `:120`
        store = next;
      },
      slots: async (owner: string) => (store.owner === owner ? { light: store.light, dark: store.dark } : {}),
    };
  };
  /** El `Background` de `TdApi.java:4982` tal y como lo devuelve TDLib, con su relleno liso por defecto. */
  const fondo = (id: number, over: Record<string, any> = {}) => ({
    _: 'background', id, is_default: false, is_dark: false, name: 'Fondo', document: { _: 'document', id: 1 },
    type: { _: 'backgroundTypeFill', fill: { _: 'backgroundFillSolid', color: 0x112233 } }, ...over,
  });

  it('la lectura proyecta las siete claves de la fila y en el orden del puente', async () => {
    const leer = vi.fn(async (_query: Record<string, any>) => ({
      _: 'backgrounds', backgrounds: [fondo(4_810_000_000_000, { name: 'Clásico', is_default: true }), fondo(12, { is_dark: true })],
    }));
    const answer = await executeWebOperation(fixture({ invoke: leer }).context, 'backgrounds.list', {}) as Record<string, any>;
    expect(answer.rows, '`AccountBackgrounds.java:99-104`: ninguna fila se pierde y ninguna se reordena').toHaveLength(2);
    expect(Object.keys(answer.rows[0]), '`AccountBackgrounds.java:90-96`: id, nombre, modo, serie, elegido, tipo y CSS, en este orden').toEqual(['id', 'name', 'dark', 'stock', 'selected', 'kind', 'css']);
    expect(answer.rows[0].id, '`AccountBackgrounds.java:79-80`: el identificador viaja en texto, no como número').toBe('4810000000000');
    expect(answer.rows[0], 'el de serie trae su marca y su relleno pintable; sin tienda nadie está elegido').toEqual({ id: '4810000000000', name: 'Clásico', dark: false, stock: true, selected: false, kind: 'fill', css: '#112233' });
    expect(answer.rows[1].dark, '`AccountBackgrounds.java:92`: la oscuridad sale del `isDark` de cada fila, no del modo pedido').toBe(true);
  });

  it('el modo pedido solo cambia el orden, y lo que no es `true` vale `false`', async () => {
    const leer = vi.fn(async (_query: Record<string, any>) => ({ _: 'backgrounds', backgrounds: [] }));
    await executeWebOperation(fixture({ invoke: leer }).context, 'backgrounds.list', { dark: true });
    expect(sent(leer, 'getInstalledBackgrounds').for_dark_theme, '`NativeBridge.java:5474`: el `forDarkTheme` del puente').toBe(true);
    const flojo = vi.fn(async (_query: Record<string, any>) => ({ _: 'backgrounds', backgrounds: [] }));
    await executeWebOperation(fixture({ invoke: flojo }).context, 'backgrounds.list', { dark: 'sí' });
    expect(sent(flojo, 'getInstalledBackgrounds').for_dark_theme, '`p.optBoolean("dark")` de `:5473`: un texto no es un booleano y Android lo lee como `false`').toBe(false);
  });

  it('el elegido sale de la tienda del modo pedido, con su dueña delante', async () => {
    const tienda = huecos({ owner: '9', light: { id: '12' }, dark: { id: '77' } });
    const leer = vi.fn(async (_query: Record<string, any>) => ({ _: 'backgrounds', backgrounds: [fondo(12), fondo(77)] }));
    const claro = await executeWebOperation(fixture({ invoke: leer, backgrounds: () => tienda as unknown as WebBackgroundSlotStore }).context, 'backgrounds.list', { dark: false }) as Record<string, any>;
    expect(claro.rows.map((row: Record<string, any>) => row.selected), '`AccountBackgrounds.java:94`: la marca la pone la tienda, no la lectura').toEqual([true, false]);
    const oscuro = await executeWebOperation(fixture({ invoke: leer, backgrounds: () => tienda as unknown as WebBackgroundSlotStore }).context, 'backgrounds.list', { dark: true }) as Record<string, any>;
    expect(oscuro.rows.map((row: Record<string, any>) => row.selected), '`AccountBackgrounds.java:134-138`: el hueco del modo pedido, y solo ese').toEqual([false, true]);
    const ajena = huecos({ owner: '11', light: { id: '12' } });
    const huérfana = await executeWebOperation(fixture({ invoke: leer, backgrounds: () => ajena as unknown as WebBackgroundSlotStore }).context, 'backgrounds.list', {}) as Record<string, any>;
    expect(huérfana.rows.map((row: Record<string, any>) => row.selected), '`chosenId:135`: la cuenta guardada no es esta, así que nadie está elegido').toEqual([false, false]);
  });

  it('una cuenta que cambió entre la orden y la respuesta se niega, y el fondo de una conversación no se toca', async () => {
    let cuenta = '9';
    const mutante = vi.fn(async (_query: Record<string, any>) => { cuenta = '10'; return { _: 'backgrounds', backgrounds: [fondo(12)] }; });
    await expect(executeWebOperation(fixture({ selfId: () => cuenta, invoke: mutante }).context, 'backgrounds.list', {})).rejects.toThrow(BG_ACCOUNT);
    const intacta = vi.fn(async (query: Record<string, any>) => (query._ === 'getInstalledBackgrounds' ? { _: 'backgrounds', backgrounds: [] } : { _: 'ok' }));
    await executeWebOperation(fixture({ invoke: intacta }).context, 'backgrounds.list', {});
    expect(veces(intacta, 'setChatBackground'), '`NativeBridge.java:5491-5513` escribe con `setDefaultBackground`: el de la cuenta, no el de un chat').toBe(0);
  });

  it('con identificador se elige el fondo instalado y el tipo se deja nulo', async () => {
    const tienda = huecos();
    const escrito = vi.fn(async (query: Record<string, any>) => (query._ === 'setDefaultBackground' ? fondo(12, { name: 'Elegido' }) : { _: 'ok' }));
    const answer = await executeWebOperation(fixture({ invoke: escrito, backgrounds: () => tienda as unknown as WebBackgroundSlotStore }).context, 'background.set', { id: '12', dark: true }) as Record<string, any>;
    expect(sent(escrito, 'setDefaultBackground').background, '`NativeBridge.java:5497`: `InputBackgroundRemote` con el identificador de `BridgePolicy.id`').toEqual({ _: 'inputBackgroundRemote', background_id: '12' });
    expect(sent(escrito, 'setDefaultBackground').type === undefined, '`:16-17` del documento: «pass null to use the default type of the remote background»').toBe(true);
    expect(sent(escrito, 'setDefaultBackground').for_dark_theme, '`set.forDarkTheme=p.optBoolean("dark")` de `:5493`').toBe(true);
    expect(answer.selected, '`AccountBackgrounds.java:89`: la fila que devuelve Telegram se marca con su propio identificador').toBe(true);
    expect(tienda.crudo.dark, '`NativeBridge.java:5507-5508`: el hueco del modo pedido, con la dueña delante').toEqual(expect.objectContaining({ id: '12', name: 'Elegido' }));
    expect(tienda.crudo.owner, '`:120`: sin dueña en la tienda, la siguiente cuenta heredaría este fondo').toBe('9');
    expect(tienda.crudo.light, '`putSlot:113-125`: el otro modo no se toca').toBeUndefined();
  });

  it('un color solo crea relleno liso y no mira el giro', async () => {
    const escrito = vi.fn(async (_query: Record<string, any>) => fondo(90, { name: 'Relleno' }));
    await executeWebOperation(fixture({ invoke: escrito }).context, 'background.set', { top: '#0a141e', angle: 37, dark: false });
    expect(sent(escrito, 'setDefaultBackground').type, '`AccountBackgrounds.java:167`: sin segundo color no hay degradado, y el ánglo que no se usa no se discute').toEqual({ _: 'backgroundTypeFill', fill: { _: 'backgroundFillSolid', color: 0x0a141e } });
    expect(sent(escrito, 'setDefaultBackground').background === undefined, '`:5485-5486`: `background` nulo es lo que TDLib pide para crear un fondo relleno nuevo').toBe(true);
  });

  it('dos colores crean degradado con el giro que Telegram admite, y el octeto final se descarta', async () => {
    const escrito = vi.fn(async (_query: Record<string, any>) => fondo(91));
    await executeWebOperation(fixture({ invoke: escrito }).context, 'background.set', { top: '#ff0000', bottom: '#0000ffff', angle: '315' });
    expect(sent(escrito, 'setDefaultBackground').type.fill, '`AccountBackgrounds.java:169-172`: color de arriba, de abajo y su giro; `Palette.parse:129-134` deja el RGB sin alfa').toEqual({ _: 'backgroundFillGradient', top_color: 0xff0000, bottom_color: 0x0000ff, rotation_angle: 315 });
    expect(sent(escrito, 'setDefaultBackground').type.fill.rotation_angle, '`AccountBackgrounds.java:177-181`: el giro puede llegar como texto y viaja como número').toBe(315);
  });

  it('las tres negaciones del puente salen con su palabra y sin llamar a Telegram', async () => {
    const mudo = vi.fn(async (_query: Record<string, any>) => { throw new Error('no se llega'); });
    await expect(executeWebOperation(fixture({ invoke: mudo }).context, 'background.set', {})).rejects.toThrow(BG_NOTHING);
    await expect(executeWebOperation(fixture({ invoke: mudo }).context, 'background.set', { id: 'once' })).rejects.toThrow(BG_BAD_ID);
    await expect(executeWebOperation(fixture({ invoke: mudo }).context, 'background.set', { top: 'ff0000' })).rejects.toThrow(BG_BAD_COLOR);
    await expect(executeWebOperation(fixture({ invoke: mudo }).context, 'background.set', { top: '#ff0000', bottom: '#00ff00', angle: 30 })).rejects.toThrow(BG_BAD_ANGLE);
    expect(veces(mudo, 'setDefaultBackground'), '`NativeBridge.java:5495-5503`: la orden se arma antes de salir y lo que no vale no se envía').toBe(0);
  });

  it('un fondo sin relleno se lista sin pintarse, y el estampado pinta su relleno', async () => {
    const leer = vi.fn(async (_query: Record<string, any>) => ({
      _: 'backgrounds', backgrounds: [
        fondo(1, { type: { _: 'backgroundTypeWallpaper', is_blurred: true, is_moving: false } }),
        fondo(2, { type: { _: 'backgroundTypePattern', fill: { _: 'backgroundFillGradient', top_color: 0x102030, bottom_color: 0x405060, rotation_angle: 90 } } }),
        fondo(3, { type: { _: 'backgroundTypeChatTheme', theme_name: 'classic' } }),
        fondo(4, { type: { _: 'backgroundTypeFill', fill: { _: 'backgroundFillFreeformGradient', colors: [0x111111, 0x222222, 0x333333] } } }),
        fondo(5, { type: { _: 'backgroundTypeFill', fill: { _: 'backgroundFillFreeformGradient', colors: [0x111111, 0x222222] } } }),
        fondo(6, { name: '' }),
      ],
    }));
    const answer = await executeWebOperation(fixture({ invoke: leer }).context, 'backgrounds.list', {}) as Record<string, any>;
    const [papel, estampado, tema, libre, corto] = answer.rows;
    expect([papel.kind, papel.css, estampado.kind, estampado.css], '`AccountBackgrounds.java:17-21`: la imagen no se baja y el estampado pinta su relleno, no su PNG').toEqual(['wallpaper', null, 'pattern', 'linear-gradient(270deg, #102030, #405060)']);
    expect([tema.kind, tema.css], '`AccountBackgrounds.java:19-20`: el tema de conversación no tiene nada que pintar aquí').toEqual(['chatTheme', null]);
    expect(libre.css, '`AccountBackgrounds.java:59-68`: tres o cuatro colores, en su orden, siempre de arriba abajo').toBe('linear-gradient(180deg, #111111, #222222, #333333)');
    expect(corto.css, '`AccountBackgrounds.java:61`: dos colores no son un degradado libre').toBeNull();
    expect(estampado.name, '`AccountBackgrounds.java:91`: la fila conserva el nombre que dio Telegram').toBe('Fondo');
    expect(answer.rows[5].name, '`AccountBackgrounds.java:91`: un nombre vacío viaja vacío, la palabra la pone la pantalla').toBe('');
  });
});


describe('ronda FQ · el canje del regalo escribe lo que la pantalla confirmó', () => {
  it('canjea el código cribado y contesta el booleano que lee la ficha', async () => {
    const aplicar = vi.fn(async (_query: Record<string, any>) => ({ _: 'ok' }));
    const { context } = fixture({ invoke: aplicar });
    await expect(executeWebOperation(context, 'premium.gift.apply', { code: 'https://t.me/premium/AAAA-BBBB_CCCC?x=1', accountId: '9' })).resolves.toBe(true);
    expect(sent(aplicar, 'applyPremiumGiftCode'), '`NativeBridge.java:4443`: la orden viaja con el código que salió de la criba').toEqual({ _: 'applyPremiumGiftCode', code: 'AAAA-BBBB_CCCC' });
  });

  it('la cuenta que abrió la pregunta ya no es la activa: no se canjea nada', async () => {
    const aplicar = vi.fn(async (_query: Record<string, any>) => ({ _: 'ok' }));
    const { context } = fixture({ invoke: aplicar });
    await expect(executeWebOperation(context, 'premium.gift.apply', { code: 'AAAA-BBBB-CCCC', accountId: '11' })).rejects.toThrow('La cuenta cambió. No se canjeó el código.');
    expect(veces(aplicar, 'applyPremiumGiftCode'), 'el guarda de `:4443` cae antes del `perform`, como en el puente').toBe(0);
  });

  it('la criba manda sobre la guarda: el código dudoso se rechaza con su palabra', async () => {
    const aplicar = vi.fn(async (_query: Record<string, any>) => ({ _: 'ok' }));
    const { context } = fixture({ invoke: aplicar });
    await expect(executeWebOperation(context, 'premium.gift.apply', { code: 'corto', accountId: '11' })).rejects.toThrow(STAR_BAD_GIFT_CODE);
    expect(veces(aplicar, 'applyPremiumGiftCode'), '`StarsPolicy.giftCode:461` se ejecuta al entrar, como `:4442`').toBe(0);
  });

  it('un identificador mal formado se descarta sin llegar a comparar con la cuenta', async () => {
    const aplicar = vi.fn(async (_query: Record<string, any>) => ({ _: 'ok' }));
    const { context } = fixture({ invoke: aplicar });
    await expect(executeWebOperation(context, 'premium.gift.apply', { code: 'AAAA-BBBB-CCCC', accountId: 'no-es-id' })).rejects.toThrow('Identificador no válido.');
    expect(veces(aplicar, 'applyPremiumGiftCode'), 'la misma criba de `inviteStaleAccount:1188`, que no inventa un segundo error').toBe(0);
  });
});

describe('Paginación y permisos del foro',()=>{
  it('la página usa el cursor crudo de Telegram, incluye permisos y conserva la compatibilidad',async()=>{
    const invoke=vi.fn(async(query:Record<string,any>):Promise<Record<string,any>>=>{
      if(query._==='getSupergroup')return {is_forum:true,status:{_:'chatMemberStatusAdministrator',rights:{can_manage_topics:true,can_delete_messages:false}}};
      if(query._==='getForumTopics')return {total_count:3,topics:[{info:{forum_topic_id:8,name:'Mío',is_outgoing:true,creation_date:5}},{info:{forum_topic_id:9,is_hidden:true,creation_date:6},last_message:{id:100,date:10}}]};
      return {};
    });
    const context=fixture({invoke,chatOf:async()=>({type:{_:'chatTypeSupergroup',supergroup_id:'55'},permissions:{can_create_topics:false}})}).context;
    const page:any=await executeWebOperation(context,'forum.topics',{id:'555',page:true,limit:2,query:'soporte',offsetDate:3,offsetMessage:20,offsetTopic:4});
    expect(page).toMatchObject({total:3,owned:[8],rights:{create:true,manage:true,pin:true,delete:false},next:{offsetDate:10,offsetMessage:100,offsetTopic:9}});
    expect(page.topics).toHaveLength(1);expect(sent(invoke,'getForumTopics')).toMatchObject({query:'soporte',offset_date:3,offset_message_id:20,offset_forum_topic_id:4,limit:2});
    expect(Array.isArray(await executeWebOperation(context,'forum.topics',{id:'555'}))).toBe(true);
  });
});

describe('Emojis personalizados: contrato de todas las plataformas',()=>{
  it('acepta el id individual, proyecta el medio y lo registra sin rutas privadas',async()=>{
    const invoke=vi.fn(async()=>({stickers:[{emoji:'🦊',format:{_:'stickerFormatTgs'},sticker:{id:77,size:400,local:{is_downloading_completed:true,path:'C:/private/emoji.tgs'}}}]}));
    const {context,published}=fixture({invoke});
    const result=await executeWebOperation(context,'customEmoji.get',{id:'12345'});
    expect(invoke).toHaveBeenCalledWith({_: 'getCustomEmojiStickers',custom_emoji_ids:['12345']});
    expect(result).toMatchObject({id:'12345',emoji:'🦊',media:{id:77,kind:'sticker',mime:'application/x-tgsticker'}});
    expect(published).toHaveLength(1);expect(JSON.stringify(result)).not.toContain('private');
  });
  it('rechaza ids inválidos y emojis retirados sin devolver el DTO crudo',async()=>{
    const {context}=fixture({invoke:vi.fn(async()=>({stickers:[]}))});
    await expect(executeWebOperation(context,'customEmoji.get',{id:'-1'})).rejects.toThrow();
    await expect(executeWebOperation(context,'customEmoji.get',{id:'12345'})).rejects.toThrow('no está disponible');
  });
});
