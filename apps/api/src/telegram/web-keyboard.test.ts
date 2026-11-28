import { describe, expect, it } from 'vitest';
import {
  BUTTON_GONE, BUTTON_TEXT, COMMAND_NAME, INLINE_BAD_TOKEN, INLINE_CACHE, INLINE_MISSING, INLINE_RESULTS,
  KEYBOARD_BAD_PLACE, KEYBOARD_CHANGED, appendResults, callbackAnswer, chatKeyboard, commandRows,
  commandsPayload, copyAnswer, inlineBatchDto, inlineHasTarget, inlineKeyboard, inlineResultsDto, inlineSelectionDto,
  inlineTargetAllowed, inlineToken, markupButton, menuButton, rememberInline, replyKeyboard, sameInlineTypes,
  switchEnabled,
} from './web-keyboard';

/** Un `user` de TDLib con la dirección activa que se le indique. */
const botUser = (username: string, overrides: Record<string, unknown> = {}) => ({
  _: 'user', id: '55', first_name: 'Giphy', type: { _: 'userTypeBot' },
  usernames: { active_usernames: [username], editable_username: null, extra_usernames: [] },
  ...overrides,
});

describe('proyección de los botones del bot', () => {
  it('mantiene vivos solo los tipos que el navegador resuelve', () => {
    expect(inlineKeyboard([[
      { text: 'Abrir', type: { _: 'inlineKeyboardButtonTypeUrl', url: 'https://webrom.cc' } },
      { text: 'Entrar', type: { _: 'inlineKeyboardButtonTypeLoginUrl', id: 3, url: 'https://webrom.cc' } },
      { text: 'Aviso', type: { _: 'inlineKeyboardButtonTypeCallback', data: 'AA==' } },
      { text: 'Clave', type: { _: 'inlineKeyboardButtonTypeCallbackWithPassword', data: 'AA==' } },
      { text: 'Jugar', type: { _: 'inlineKeyboardButtonTypeCallbackGame' } },
      { text: 'Copiar', type: { _: 'inlineKeyboardButtonTypeCopyText', text: 'dato' } },
      { text: 'Perfil', type: { _: 'inlineKeyboardButtonTypeUser', user_id: '9' } },
      { text: 'Mini App', type: { _: 'inlineKeyboardButtonTypeWebApp', url: 'https://t.me/wr/1' } },
    ]])[0].map(button => [button.kind, button.enabled])).toEqual([
      ['url', true], ['login', true], ['callback', true], ['callbackPassword', true], ['game', true],
      ['copy', true], ['user', true], ['webapp', true],
    ]);
    // Un tipo que el puente no sabe traducir sale apagado, no convertido en un botón cualquiera.
    expect(inlineKeyboard([[{ text: 'Comprar', type: { _: 'inlineKeyboardButtonTypeBuy' } }]])[0][0]).toEqual({ text: 'Comprar', kind: 'unsupported', enabled: false });
  });

  it('recorta el texto y las filas a lo que Telegram publica', () => {
    const wide = inlineKeyboard([Array.from({ length: 12 }, (_, index) => ({ text: `x`.repeat(200), type: { _: 'inlineKeyboardButtonTypeCallback', data: String(index) } }))]);
    expect(wide[0]).toHaveLength(8);
    expect(wide[0][0].text).toHaveLength(BUTTON_TEXT + 1); // HH: `buttonDto` recorta el texto del botón con el punto de `NativeSnapshot.java:255`.
    // Filas y columnas de más se sueltan: ocho por lado es el techo del puente nativo.
    expect(inlineKeyboard(Array.from({ length: 12 }, () => [{ text: 'A', type: { _: 'inlineKeyboardButtonTypeUrl', url: 'https://webrom.cc' } }]))).toHaveLength(8);
    expect(inlineKeyboard(undefined)).toEqual([]);
    expect(inlineKeyboard([null as any])).toEqual([[]]);
  });

  it('apaga el botón inline que apunta a un destino que la web no puede confirmar', () => {
    expect(switchEnabled({ _: 'targetChatCurrent' })).toBe(true);
    expect(switchEnabled({ _: 'targetChatChosen' })).toBe(true);
    expect(switchEnabled({ _: 'targetChatInternalLink', link: { _: 'internalLinkTypePublicChat' } })).toBe(true);
    expect(switchEnabled({ _: 'targetChatInternalLink', link: { _: 'internalLinkTypeSettings' } })).toBe(false);
    // Sin destino dicho por Telegram vale el chat abierto, igual que en el puente nativo.
    expect(switchEnabled(undefined)).toBe(true);
    expect(inlineKeyboard([[{ text: 'Buscar', type: { _: 'inlineKeyboardButtonTypeSwitchInline', query: 'gato' } }]])[0][0]).toEqual({ text: 'Buscar', kind: 'switch', enabled: true });
  });

  it('el teclado de respuestas deja escribir texto y apaga los selectores nativos', () => {
    expect(replyKeyboard([[
      { text: 'Hola', type: { _: 'keyboardButtonTypeText' }, style: { _: 'buttonStyleDanger' } },
      { text: 'Teléfono', type: { _: 'keyboardButtonTypeRequestPhoneNumber' } },
      { text: 'Ubicación', type: { _: 'keyboardButtonTypeRequestLocation' } },
      { text: 'Encuesta', type: { _: 'keyboardButtonTypeRequestPoll' } },
      { text: 'Usuarios', type: { _: 'keyboardButtonTypeRequestUsers' } },
      { text: 'Canal', type: { _: 'keyboardButtonTypeRequestChat' } },
      { text: 'Bot', type: { _: 'keyboardButtonTypeRequestManagedBot' } },
      { text: 'Mini App', type: { _: 'keyboardButtonTypeWebApp', url: 'https://t.me/wr/1' } },
    ]])[0].map(button => [button.kind, button.enabled, button.style])).toEqual([
      ['text', true, 'danger'], ['sharePhone', false, undefined], ['location', false, undefined], ['poll', false, undefined],
      ['users', false, undefined], ['requestChat', false, undefined], ['managedBot', false, undefined], ['webapp', true, undefined],
    ]);
  });

  it('el teclado vigente es el del mensaje que Telegram nombra y nada más', () => {
    const chat = { id: '100', type: { _: 'chatTypePrivate', user_id: '9' }, reply_markup_message_id: '12' };
    const source = {
      _: 'message', id: '12', chat_id: '100',
      reply_markup: { _: 'replyMarkupShowKeyboard', rows: [[{ text: 'Pedir', type: { _: 'keyboardButtonTypeText' } }]] },
    };
    expect(chatKeyboard(chat, source)).toEqual({ messageId: '12', rows: [[{ text: 'Pedir', kind: 'text', enabled: true }]] });
    // Sin mensaje nombrado, con otro mensaje o sin teclado que mostrar: la bandeja no pinta filas.
    expect(chatKeyboard({ ...chat, reply_markup_message_id: '0' }, source)).toBeUndefined();
    expect(chatKeyboard(chat, { ...source, id: '13' })).toBeUndefined();
    expect(chatKeyboard(chat, undefined)).toBeUndefined();
    expect(chatKeyboard(chat, { ...source, reply_markup: { _: 'replyMarkupRemoveKeyboard' } })).toBeUndefined();
    expect(chatKeyboard({ id: '100', type: { _: 'chatTypeSecret', secret: 'x' }, reply_markup_message_id: '12' }, source)).toBeUndefined();
    expect(chatKeyboard(chat, { ...source, self_destruct_type: { _: 'selfDestructMessageExpiresTypeTotalSender' } })).toBeUndefined();
    expect(chatKeyboard(chat, { ...source, ephemeral_content: { _: 'ephemeralContent' } })).toBeUndefined();
  });
});

describe('el botón que se pulsa, leído del mensaje recién traído', () => {
  const inline = { _: 'message', id: '7', chat_id: '100', reply_markup: { _: 'replyMarkupInlineKeyboard', rows: [[{ text: 'Ir', type: { _: 'inlineKeyboardButtonTypeUrl', url: 'https://webrom.cc' } }]] } };
  const reply = { _: 'message', id: '7', chat_id: '100', reply_markup: { _: 'replyMarkupShowKeyboard', rows: [[{ text: 'Hola', type: { _: 'keyboardButtonTypeText' } }]] } };
  it('devuelve el botón pedido', () => {
    expect(markupButton(inline, false, 0, 0).text).toBe('Ir');
    expect(markupButton(reply, true, 0, 0).text).toBe('Hola');
  });
  it('distingue el teclado retirado del hueco inexistente', () => {
    expect(() => markupButton(inline, true, 0, 0)).toThrow(KEYBOARD_CHANGED);
    expect(() => markupButton(reply, false, 0, 0)).toThrow(INLINE_MISSING);
    expect(() => markupButton(inline, false, 0, 1)).toThrow(KEYBOARD_BAD_PLACE);
    expect(() => markupButton(inline, false, 9, 0)).toThrow(KEYBOARD_BAD_PLACE);
    expect(BUTTON_GONE).toContain('ya no está disponible');
  });
});

describe('la lista de comandos que el bot publica', () => {
  it('solo toma los nombres que Telegram escribe tal cual', () => {
    const commands = commandRows(botUser('wr_bot'), 'Giphy', [
      { command: 'start', description: 'x'.repeat(200) },
      { command: 'no_serve', description: 'Va' },
      { command: 'con espacio', description: 'No' },
      { command: 'demasiado_largo_' + 'x'.repeat(40), description: 'No' },
      null as any,
      { command: '', description: 'No' },
    ]);
    expect(commands.map(command => [command.name, command.username, command.botName, command.botId])).toEqual([
      ['start', 'wr_bot', 'Giphy', '55'], ['no_serve', 'wr_bot', 'Giphy', '55'],
    ]);
    expect(commands[0].description).toHaveLength(64);
    expect(COMMAND_NAME.test('ayuda_2')).toBe(true);
    // Un bot sin dirección activa no puede recomendar un comando invocable: la lista sigue vacía.
    expect(commandRows({ ...botUser('wr_bot'), usernames: { active_usernames: [] } }, 'Giphy', [{ command: 'start' }])[0].username).toBe('');
  });

  it('el botón del menú sale solo cuando Telegram dio una url', () => {
    expect(menuButton(botUser('wr_bot'), { menu_button: { _: 'botMenuButtonDefault' } })).toBeNull();
    expect(menuButton(botUser('wr_bot'), { menu_button: { text: 'Abrir menú', url: 'https://t.me/wr_bot/app' } })).toEqual({ text: 'Abrir menú', kind: 'webapp' });
    expect(menuButton(botUser('wr_bot', { type: { _: 'userTypeBot', has_main_web_app: true } }), { menu_button: { text: '', url: '  ' } })).toEqual({ text: 'Abrir Mini App', kind: 'main' });
    expect(commandsPayload('100', [{ name: 'start' }], null)).toEqual({ chatId: '100', commands: [{ name: 'start' }], menu: null });
  });
});

describe('los resultados inline que devuelve el bot', () => {
  it('traduce cada forma conocida a lo que la pantalla puede pintar', () => {
    const { rows, media } = inlineResultsDto([
      { _: 'inlineQueryResultArticle', title: 'Artículo', description: 'Bajada', url: 'https://webrom.cc' },
      { _: 'inlineQueryResultPhoto', title: 'Foto', photo: { sizes: [{ width: 80, height: 80, photo: { _: 'file', id: 4 } }] } },
      { _: 'inlineQueryResultVideo', title: 'Vídeo', video: { thumbnail: { _: 'thumbnail', format: { _: 'thumbnailFormatJpeg' }, file: { _: 'file', id: 5 }, width: 50, height: 50 } } },
      { _: 'inlineQueryResultContact', contact: { first_name: 'Ana', last_name: 'Pérez', phone_number: '+34' } },
      { _: 'inlineQueryResultLocation', title: 'Casa', location: { latitude: 1, longitude: 2 } },
      { _: 'inlineQueryResultVoiceNote', title: 'Nota de voz' },
      { _: 'inlineQueryResultSticker', sticker: { emoji: '🎉', width: 512, height: 512, format: { _: 'stickerFormatWebp' }, sticker: { _: 'file', id: 6 } } },
      { _: 'inlineQueryResultGame', game: { title: 'Cuatro en línea' } },
      { _: 'inlineQueryResultRide' },
    ]);
    expect(rows.map(row => [row.index, row.kind, row.title])).toEqual([
      [0, 'article', 'Artículo'], [1, 'photo', 'Foto'], [2, 'video', 'Vídeo'], [3, 'contact', 'Ana Pérez'],
      [4, 'location', 'Casa'], [5, 'voice', 'Nota de voz'], [6, 'sticker', '🎉'], [7, 'game', 'Cuatro en línea'], [8, 'message', 'Resultado inline'],
    ]);
    // Cada fila lleva su índice real: la interfaz manda ese número al enviar, no la posición tras un filtro.
    expect(rows[1].media).toMatchObject({ id: 4, kind: 'image', name: 'Foto' });
    expect(rows[2].media).toMatchObject({ id: 5, mime: 'image/jpeg' });
    expect(rows[3].media).toBeUndefined();
    // Solo foto, vídeo y sticker traen imagen; el resto de las formas se listan sin medio que pedir.
    expect(media.filter(Boolean)).toHaveLength(3);
    expect(inlineResultsDto(undefined).rows).toEqual([]);
  });

  it('un contacto sin nombre sigue teniendo fila', () => {
    expect(inlineResultsDto([{ _: 'inlineQueryResultContact', contact: {} }]).rows[0]).toMatchObject({ title: 'Resultado inline', kind: 'contact' });
  });
});

describe('los lotes que recuerdan la búsqueda', () => {
  const batch = () => ({
    owner: '9', origin: '100', target: '100', bot: '55', botName: 'gif', targetTitle: 'Ana',
    query: 'gato', queryId: '', next: '', expiresAt: 0, results: [],
  });
  const result = (index: number) => ({ _: 'inlineQueryResultArticle', title: `R${index}`, description: '' });

  it('concatena páginas y cierra el cursor al llegar al techo', () => {
    const store = batch();
    appendResults(store, { inline_query_id: 'q1', next_offset: 'p2', results: Array.from({ length: 20 }, (_, index) => result(index)) });
    expect([store.queryId, store.next, store.results.length]).toEqual(['q1', 'p2', 20]);
    appendResults(store, { inline_query_id: 'q2', next_offset: 'p3', results: Array.from({ length: 20 }, (_, index) => result(20 + index)) });
    expect(store.results).toHaveLength(INLINE_RESULTS);
    expect(store.next).toBe('');
    expect(store.queryId).toBe('q2');
    // Una respuesta vacía no borra lo que ya se mostró, pero sí el camino para pedir más.
    appendResults(store, { next_offset: '' });
    expect(store.results).toHaveLength(INLINE_RESULTS);
  });

  it('la tabla no crece sola: el lote más viejo sale cuando pasan de dieciséis', () => {
    const cache = new Map<string, unknown>();
    for (let index = 0; index < INLINE_CACHE + 5; index += 1) rememberInline(cache, `t${index}`, index);
    expect(cache.size).toBe(INLINE_CACHE);
    expect(cache.has('t0')).toBe(false);
    expect(cache.has(`t${INLINE_CACHE + 4}`)).toBe(true);
  });

  it('el cuerpo que lee la interfaz dice el destino y si queda página', () => {
    const store = batch();
    store.targetTitle = 'Canal de pruebas';
    store.botName = 'gif';
    appendResults(store, { inline_query_id: 'q1', next_offset: 'p2', results: [result(0)] });
    expect(inlineBatchDto('token-1', store, [{ index: 0, title: 'R0', kind: 'article' }])).toEqual({
      inline: true, token: 'token-1', bot: 'gif', query: 'gato', target: 'Canal de pruebas',
      results: [{ index: 0, title: 'R0', kind: 'article' }], hasMore: true,
    });
    // Un bot o un destino sin nombre se anuncian con uno genérico, nunca con un hueco.
    expect(inlineBatchDto('t', { ...store, botName: '', targetTitle: '' }, [])).toMatchObject({ bot: 'bot', target: 'chat actual' });
  });

  it('la selección de chat arrastra los cuatro tipos que el bot acepta', () => {
    const selection = {
      owner: '9', origin: '100', message: '7', row: 1, column: 2, bot: '55', query: 'gato', botName: 'gif',
      types: { allow_user_chats: true, allow_bot_chats: false, allow_group_chats: true, allow_channel_chats: undefined }, expiresAt: 1,
    };
    expect(inlineSelectionDto('token-9', selection)).toEqual({
      selectChat: true, token: 'token-9', bot: 'gif',
      allowUserChats: true, allowBotChats: false, allowGroupChats: true, allowChannelChats: false,
    });
  });

  it('los tipos del botón se comparan campo a campo', () => {
    const types = { allow_user_chats: true, allow_bot_chats: false, allow_group_chats: true, allow_channel_chats: false };
    expect(sameInlineTypes(types, { ...types })).toBe(true);
    expect(sameInlineTypes(types, { ...types, allow_bot_chats: true })).toBe(false);
    expect(sameInlineTypes(types, undefined)).toBe(false);
    expect(inlineHasTarget(types)).toBe(true);
    expect(inlineHasTarget({ allow_user_chats: false, allow_bot_chats: false, allow_group_chats: false, allow_channel_chats: false })).toBe(false);
    expect(inlineHasTarget(undefined)).toBe(false);
  });

  it('un chat solo sirve si el bot aceptó su tipo', () => {
    const types = { allow_user_chats: true, allow_bot_chats: false, allow_group_chats: true, allow_channel_chats: false };
    expect(inlineTargetAllowed({ _: 'chatTypePrivate', user_id: '9' }, false, types)).toBe(true);
    expect(inlineTargetAllowed({ _: 'chatTypePrivate', user_id: '9' }, true, types)).toBe(false);
    expect(inlineTargetAllowed({ _: 'chatTypeBasicGroup', basic_group_id: '3' }, false, types)).toBe(true);
    expect(inlineTargetAllowed({ _: 'chatTypeSupergroup', supergroup_id: '4', is_channel: false }, false, types)).toBe(true);
    expect(inlineTargetAllowed({ _: 'chatTypeSupergroup', supergroup_id: '4', is_channel: true }, false, types)).toBe(false);
    expect(inlineTargetAllowed({ _: 'chatTypeSecret', secret: 'x' }, false, types)).toBe(false);
    expect(inlineTargetAllowed(undefined, false, types)).toBe(false);
  });
});

describe('lo que el puente devuelve al pulsar', () => {
  it('la respuesta de Telegram llega recortada y con su aviso', () => {
    expect(callbackAnswer({ text: 'x'.repeat(900), show_alert: true })).toEqual({ text: `${'x'.repeat(512)}…`, showAlert: true }); // HH: `NativeBridge.java:1186` muestra la respuesta con punto.
    expect(callbackAnswer({})).toEqual({ text: '', showAlert: false });
    expect(copyAnswer('dato'.repeat(2000)).copy).toHaveLength(4096);
  });

  it('el token del lote es opaco: si cambia de forma, alguien lo fabricó', () => {
    const token = '6f1c2d3e-4b5a-4c6d-8e9f-0a1b2c3d4e5f';
    expect(inlineToken(token)).toBe(token);
    expect(() => inlineToken(undefined)).toThrow(INLINE_BAD_TOKEN);
    expect(() => inlineToken('1')).toThrow(INLINE_BAD_TOKEN);
    expect(() => inlineToken('../../sesiones/hash')).toThrow(INLINE_BAD_TOKEN);
    expect(() => inlineToken(token.toUpperCase())).toThrow(INLINE_BAD_TOKEN);
  });

  it('la Mini App del teclado está viva: la abre el navegador, no un hospedador del aparato', () => {
    const webApp = { text: 'Abrir', url: 'https://t.me/wr/1' };
    expect(inlineKeyboard([[{ ...webApp, type: { _: 'inlineKeyboardButtonTypeWebApp', url: webApp.url } }]])[0][0])
      .toEqual({ text: 'Abrir', kind: 'webapp', enabled: true });
    expect(replyKeyboard([[{ ...webApp, type: { _: 'keyboardButtonTypeWebApp', url: webApp.url } }]])[0][0])
      .toEqual({ text: 'Abrir', kind: 'webapp', enabled: true });
  });
});
