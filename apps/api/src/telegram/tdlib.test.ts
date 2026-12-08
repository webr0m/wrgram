import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { TdlibSession, TelegramGatewayError, emojiStatusMark, extractContent, mapTdChat, mapTdMessage, safeTdlibError, type TdChatLookup } from './tdlib';
import type { TelegramWebConfig } from './config'; import { SECRET_CLOSED, SECRET_WAIT_KEY } from './web-secret';

const lookup = (values: { user?: Record<string, unknown>; supergroup?: Record<string, unknown>; basicGroup?: Record<string, unknown>; secret?: Record<string, unknown> } = {}): TdChatLookup => ({
  user: (id) => values.user && String(values.user.id) === id ? values.user : undefined,
  supergroup: (id) => values.supergroup && String(values.supergroup.id) === id ? values.supergroup : undefined,
  basicGroup: (id) => values.basicGroup && String(values.basicGroup.id) === id ? values.basicGroup : undefined, secret: (id) => values.secret && String(values.secret.id) === id ? values.secret : undefined,
});

function privateChat(overrides: Record<string, unknown> = {}) {
  return {
    _: 'chat',
    id: '100',
    type: { _: 'chatTypePrivate', user_id: '9' },
    title: 'Ana',
    permissions: { _: 'chatPermissions', can_send_basic_messages: true },
    positions: [{ _: 'chatPosition', list: { _: 'chatListMain' }, order: '10', is_pinned: false }],
    last_message: {
      _: 'message', id: '7', chat_id: '100', date: 1_700_000_000, is_outgoing: false,
      sender_id: { _: 'messageSenderUser', user_id: '9' },
      content: { _: 'messageText', text: { _: 'formattedText', text: 'Hola desde Telegram' } },
    },
    unread_count: 2,
    last_read_inbox_message_id: '5',
    last_read_outbox_message_id: '0',
    ...overrides,
  };
}

describe('mapeo TDLib → contrato web', () => {
  it('extrae texto, medios y contenido temporal sin descargar adjuntos', () => {
    expect(extractContent({ _: 'messageText', text: { text: 'Hola' } })).toEqual({ text: 'Hola', kind: 'text' });
    // `TdSession.java:1386`: con pie, el pie a secas; sin pie, «Foto». La ronda DG quitó el cartel de «visualización
    // pendiente», que mentía desde que la foto se proyecta y se reproduce en la propia conversación.
    expect(extractContent({ _: 'messagePhoto', caption: { text: { text: 'Pie' } } })).toEqual({ text: 'Pie', kind: 'unsupported' });
    expect(extractContent({ _: 'messagePhoto' })).toEqual({ text: 'Foto', kind: 'unsupported' });
    // Los siete brazos que Android lista por su nombre (`TdSession.java:1387-1404`).
    for (const [content, texto] of [
      [{ _: 'messageVideo', video: {} }, 'Vídeo'],
      [{ _: 'messageAnimation', animation: {} }, 'GIF'],
      [{ _: 'messageAudio', audio: {} }, 'Audio'],
      [{ _: 'messageVoiceNote', voice_note: {} }, 'Nota de voz'],
      [{ _: 'messageVideoNote', video_note: {} }, 'Videomensaje'],
      [{ _: 'messageSticker', sticker: { emoji: '🥳' } }, '🥳'],
      [{ _: 'messageSticker', sticker: {} }, 'Sticker'],
      [{ _: 'messageDocument', document: { file_name: 'temario.pdf' } }, 'temario.pdf'],
      [{ _: 'messageDocument', document: {} }, 'Documento'],
    ] as const) expect(extractContent(content), content._).toEqual({ text: texto, kind: 'unsupported' });
    expect(extractContent({ _: 'messagePinMessage' })).toEqual({ text: 'Alguien fijó un mensaje', kind: 'service' }); // ronda EX: `NativeSnapshot.contentCaption:480` llama a `ServiceMessages.text` sin sesión y `actor:145` dice «Alguien»
    expect(extractContent({ _: 'messageChatClear' })).toEqual({ text: 'Mensaje de servicio de Telegram.', kind: 'service' }); // el paraguas sigue para el servicio que `ServiceMessages.isService:26` no nombra
  });

  it('mapea un mensaje de texto con identidad aislada por cuenta y chat', () => {
    const message = mapTdMessage({
      _: 'message', id: '7', chat_id: '100', date: 1_700_000_000, edit_date: 1_700_000_100,
      is_outgoing: false, self_destruct_in: 0,
      sender_id: { _: 'messageSenderUser', user_id: '9' },
      content: { _: 'messageText', text: { text: 'Hola desde Telegram' } },
    }, '42', 'Ana');
    expect(message).toMatchObject({
      id: '42/100/7', accountId: '42', chatId: '100', messageId: 7, sender: 'Ana',
      outgoing: false, text: 'Hola desde Telegram', kind: 'text', sentAt: 1_700_000_000_000,
      editedAt: 1_700_000_100_000,
    });
    expect(message.time).toMatch(/^\d{2}:\d{2}$/);
  });

  it('oculta el contenido autodestructible', () => {
    const message = mapTdMessage({
      _: 'message', id: '8', chat_id: '100', date: 1_700_000_000, is_outgoing: false, self_destruct_in: 30,
      content: { _: 'messageText', text: { text: 'secreto' } },
    }, '42', 'Ana');
    expect(message.kind).toBe('temporary');
    expect(message.text).not.toContain('secreto');
  });

  it('anuncia la encuesta en la lista sin proyectarla', () => {
    expect(extractContent({ _: 'messagePoll', poll: { question: { text: '  ¿Pizza o sushi?  ' } } }))
      .toEqual({ text: 'Encuesta · ¿Pizza o sushi?', kind: 'unsupported' });
    expect(extractContent({ _: 'messagePoll' })).toEqual({ text: 'Encuesta', kind: 'unsupported' });
    expect(extractContent({ _: 'messagePoll', poll: { question: { text: 'x'.repeat(200) } } }).text).toBe(`Encuesta · ${'x'.repeat(160)}…`); // el recorte del puente (`NativeSnapshot.java:552`) cierra con punto suspensivo.
  });

  it('proyecta la encuesta con sus opciones en el orden de Telegram', () => {
    const message = mapTdMessage({
      _: 'message', id: '9', chat_id: '100', date: 1_700_000_000, is_outgoing: true,
      content: {
        _: 'messagePoll', description: { text: 'Cena del viernes' },
        poll: {
          question: { text: '¿Comida?' }, total_voter_count: 12, is_anonymous: false,
          allows_multiple_answers: true, allows_revoting: true, is_closed: false,
          can_see_results: true, can_get_voters: true, close_date: 1_700_000_600, option_order: [2, 0, 1],
          type: { _: 'pollTypeRegular' },
          options: [
            { text: { text: 'Pizza' }, voter_count: 5, vote_percentage: 42, is_chosen: true },
            { text: { text: 'Sushi' }, voter_count: 3, vote_percentage: 25, is_being_chosen: true },
            { text: { text: 'Ensalada' }, voter_count: 4, vote_percentage: 33 },
          ],
        },
      },
    }, '42', 'Ana');
    expect(message.kind).toBe('unsupported');
    expect(message.web?.poll).toMatchObject({
      question: '¿Comida?', description: 'Cena del viernes', totalVoters: 12, anonymous: false,
      multiple: true, revoting: true, closed: false, canSeeResults: true, canGetVoters: true,
      canStop: true, quiz: false, closesAt: 1_700_000_600,
    });
    // `option_order` manda: el tercer hueco es la opción 1, y cada uno conserva su índice real.
    expect(message.web?.poll?.options.map(option => [option.index, option.text, option.votes])).toEqual([
      [2, 'Ensalada', 4], [0, 'Pizza', 5], [1, 'Sushi', 3],
    ]);
    expect(message.web?.poll?.options[1]).toMatchObject({ chosen: true });
    expect(message.web?.poll?.options[2]).toMatchObject({ choosing: true });
    expect(message.web?.poll?.options[0].media).toBeUndefined();
  });

  it('ignora un orden inventado y respeta el puesto cuando Telegram no lo manda', () => {
    const options = [{ text: { text: 'A' } }, { text: { text: 'B' } }];
    const withBadOrder = mapTdMessage({
      _: 'message', id: '10', chat_id: '100', date: 1_700_000_000, is_outgoing: false,
      content: { _: 'messagePoll', poll: { question: { text: '¿?' }, options, option_order: [7, 1] } },
    }, '42', 'Ana').web?.poll;
    expect(withBadOrder?.options.map(option => option.text)).toEqual(['A', 'B']);
    // El hueco válido se mueve y el siguiente cae en su puesto: nunca se duplica ni se pierde una opción.
    const withPartialOrder = mapTdMessage({
      _: 'message', id: '11', chat_id: '100', date: 1_700_000_000, is_outgoing: false,
      content: { _: 'messagePoll', poll: { question: { text: '¿?' }, options, option_order: [1] } },
    }, '42', 'Ana').web?.poll;
    expect(withPartialOrder?.options.map(option => option.index)).toEqual([1, 1]);
  });

  it('recorta la encuesta de un test y calla los permisos que Telegram no dio', () => {
    const message = mapTdMessage({
      _: 'message', id: '12', chat_id: '100', date: 1_700_000_000, is_outgoing: true,
      content: {
        _: 'messagePoll',
        poll: {
          question: { text: '¿Capital de Italia?' }, options: [{ text: { text: 'Roma' } }],
          is_closed: true, type: { _: 'pollTypeQuiz', explanation: { text: 'Roma es la capital.' } },
          vote_restriction_reason: { _: 'pollVoteRestrictionReasonMembershipRequired' },
        },
      },
    }, '42', 'Ana').web?.poll;
    expect(message).toMatchObject({
      quiz: true, closed: true, canStop: false, canSeeResults: false, canGetVoters: false,
      explanation: 'Roma es la capital.', restriction: 'Debes llevar más de un día en el chat para votar.',
    });
    expect(message?.closesAt).toBeUndefined();
  });

  it('sólo publica la foto y el sticker de una opción', () => {
    const poll = (media: Record<string, unknown>) => mapTdMessage({
      _: 'message', id: '13', chat_id: '100', date: 1_700_000_000, is_outgoing: false,
      content: {
        _: 'messagePoll',
        poll: { question: { text: '¿?' }, options: [{ text: { text: 'A' }, media }] },
      },
    }, '42', 'Ana').web?.poll?.options?.[0]?.media;
    expect(poll({
      _: 'pollMediaPhoto',
      photo: { id: 310, sizes: [{ type: 'x', width: 90, height: 90, photo: { id: 311, local: { is_downloading_completed: true } } }] },
    })).toMatchObject({ id: 311, mime: 'image/jpeg', kind: 'image', name: 'Foto de la opción', ready: true });
    expect(poll({
      _: 'pollMediaSticker',
      sticker: { emoji: '🍕', format: { _: 'stickerFormatWebp' }, width: 512, height: 512, sticker: { id: 320, local: { is_downloading_completed: false } } },
    })).toMatchObject({ id: 320, mime: 'image/webp', name: '🍕', ready: false });
    // Un vídeo o un audio de opción necesitan reproductor: anunciarlos dejaría un hueco que nada carga.
    expect(poll({ _: 'pollMediaVideo', video: { video: { id: 330 } } })).toBeUndefined();
    expect(poll({ _: 'pollMediaAudio', audio: { audio: { id: 340 } } })).toBeUndefined();
  });

  it('no proyecta una encuesta donde no la hay', () => {
    const message = mapTdMessage({
      _: 'message', id: '14', chat_id: '100', date: 1_700_000_000, is_outgoing: false,
      content: { _: 'messageText', text: { text: 'sin encuesta' } },
    }, '42', 'Ana');
    expect(message.web?.poll).toBeUndefined();
  });

  it('respeta permiso de publicación en canales y alcance por canal', () => {
    const chat = mapTdChat({
      ...privateChat(), id: '-100200', title: 'Canal WR',
      type: { _: 'chatTypeSupergroup', supergroup_id: '200', is_channel: true },
    }, '42', lookup({
      supergroup: { id: 200, is_channel: true, status: { _: 'chatMemberStatusMember' }, member_count: 1200 },
    }));
    expect(chat.kind).toBe('channel');
    expect(chat.canSendText).toBe(false);
    expect(chat.readOnlyReason).toContain('canal');
    expect(chat.messageScope).toBe('channel');
  });

  it.each([
    ['chatMemberStatusCreator', { is_member: true }, true],
    ['chatMemberStatusCreator', { is_member: false }, false],
    ['chatMemberStatusAdministrator', { rights: { can_post_messages: true } }, true],
    ['chatMemberStatusAdministrator', { rights: { can_post_messages: false } }, false],
    ['chatMemberStatusAdministrator', { rights: {} }, false],
    ['chatMemberStatusMember', {}, false],
    ['chatMemberStatusLeft', {}, false],
  ] as const)('publicación en canales según permiso real: %s %o', (status, extra, expected) => {
    const chat=mapTdChat({...privateChat(),id:'-100200',title:'Canal propio',type:{_:'chatTypeSupergroup',supergroup_id:'200',is_channel:true}},'42',lookup({supergroup:{id:200,is_channel:true,status:{_:status,...extra}}}));
    expect(chat.canSendText).toBe(expected);
    expect(chat.readOnlyReason===undefined).toBe(expected);
  });

  it('escribe en foros y deshabilita cuentas eliminadas', () => {
    // `canSend()` (`TdSession.java:730-744`) no mira `isForum`: en un foro se escribe en el tema abierto y, sin
    // tema, en el general, que es el 0 de `activeTopic` (`:1123`). La ronda DL cableó ese número en la web.
    const forum = mapTdChat({
      ...privateChat(), id: '-100201', title: 'Foro',
      type: { _: 'chatTypeSupergroup', supergroup_id: '201', is_channel: false },
    }, '42', lookup({ supergroup: { id: 201, is_channel: false, is_forum: true, status: { _: 'chatMemberStatusMember' } } }));
    expect(forum.canSendText).toBe(true);
    expect(forum.readOnlyReason).toBeUndefined();
    // `NativeSnapshot.java:105`: la fila lleva el marcador de foro porque la pantalla decide con él el panel de temas.
    expect(forum.web?.isForum).toBe(true);
    const silenced = mapTdChat({
      ...privateChat(), id: '-100202', title: 'Foro callado',
      type: { _: 'chatTypeSupergroup', supergroup_id: '202', is_channel: false },
    }, '42', lookup({ supergroup: { id: 202, is_channel: false, is_forum: true, status: { _: 'chatMemberStatusRestricted', is_member: true, permissions: { can_send_basic_messages: false } } } }));
    expect(silenced.canSendText).toBe(false);
    expect(silenced.web?.isForum).toBe(true);

    const deleted = mapTdChat(privateChat(), '42', lookup({ user: { id: 9, first_name: 'Ana', type: { _: 'userTypeDeleted' } } }));
    expect(deleted.canSendText).toBe(false);
    expect(deleted.readOnlyReason).toContain('no está disponible');
  });

  it('usa la miniatura de TDLib sin descargar el archivo original', () => {
    const chat = mapTdChat(privateChat({
      photo: { _: 'chatPhotoInfo', small: { _: 'file', id: 77 }, big: { _: 'file', id: 78 }, minithumbnail: { data: 'AAECAw==' } },
    }), '42', lookup());
    expect(chat.photo).toBe('data:image/jpeg;base64,AAECAw==');
    expect(chat.photoKey).toBe('77');
    expect(mapTdChat(privateChat(), '42', lookup()).photo).toBeUndefined();
  });

  it('lee silencio y archivado de la posición y los avisos de TDLib', () => {
    const callado = mapTdChat(privateChat({
      notification_settings: { _: 'chatNotificationSettings', use_default_mute_for: false, mute_for: 3_600 },
      positions: [{ _: 'chatPosition', list: { _: 'chatListArchive' }, order: '10', is_pinned: false }],
    }), '9', lookup());
    expect([callado.muted, callado.archived]).toEqual([true, true]);
    const normal = mapTdChat(privateChat(), '9', lookup());
    expect([normal.muted, normal.archived]).toEqual([false, false]);
  });

  it('marca los mensajes guardados y detecta verificación', () => {
    const saved = mapTdChat(privateChat({ title: '' }), '9', lookup({
      user: { id: 9, first_name: 'Ana', verification_status: { is_verified: true }, type: { _: 'userTypeRegular' } },
    }));
    expect(saved.isSelf).toBe(true);
    expect(saved.title).toBe('Mensajes guardados');
    expect(saved.verified).toBe(true);
    expect(saved.canSendText).toBe(true);
  });

  it('proyecta los botones inline y apaga los que el navegador no puede resolver', () => {
    const message = mapTdMessage({
      _: 'message', id: '11', chat_id: '100', date: 1_700_000_000, is_outgoing: false,
      content: { _: 'messageText', text: { text: 'Elige una opción' } },
      reply_markup: {
        _: 'replyMarkupInlineKeyboard',
        rows: [
          [
            { text: 'Abrir', type: { _: 'inlineKeyboardButtonTypeUrl', url: 'https://webrom.cc' }, style: { _: 'buttonStylePrimary' } },
            { text: 'Mini App', type: { _: 'inlineKeyboardButtonTypeWebApp', url: 'https://t.me/wr_bot/game' } },
            { text: 'Copiar', type: { _: 'inlineKeyboardButtonTypeCopyText', text: '1234' } },
            { text: 'Buscar', type: { _: 'inlineKeyboardButtonTypeSwitchInline', query: 'gato', target_chat: { _: 'targetChatCurrent' } } },
            { text: 'Enlace', type: { _: 'inlineKeyboardButtonTypeSwitchInline', query: 'gato', target_chat: { _: 'targetChatInternalLink', link: { _: 'internalLinkTypeSettings' } } } },
          ],
          Array.from({ length: 12 }, (_, index) => ({ text: `B${index}`, type: { _: 'inlineKeyboardButtonTypeCallback', data: String(index) } })),
        ],
      },
    }, '42', 'Ana');
    expect(message.web?.inlineKeyboard?.[0]).toEqual([
      { text: 'Abrir', kind: 'url', enabled: true, style: 'primary' },
      { text: 'Mini App', kind: 'webapp', enabled: true },
      { text: 'Copiar', kind: 'copy', enabled: true },
      { text: 'Buscar', kind: 'switch', enabled: true },
      { text: 'Enlace', kind: 'switch', enabled: false },
    ]);
    // Ocho por fila es el techo que publica Telegram; lo que pase de ahí no se pinta.
    expect(message.web?.inlineKeyboard?.[1]).toHaveLength(8);
    expect(mapTdMessage({ _: 'message', id: '12', chat_id: '100', date: 1_700_000_000, content: { _: 'messageText', text: { text: 'Sin botones' } } }, '42', 'Ana').web?.inlineKeyboard).toBeUndefined();
    // Un mensaje autodestructible se oculta entero: su teclado tampoco llega a la pantalla.
    expect(mapTdMessage({
      _: 'message', id: '13', chat_id: '100', date: 1_700_000_000, self_destruct_in: 30,
      content: { _: 'messageText', text: { text: 'secreto' } },
      reply_markup: { _: 'replyMarkupInlineKeyboard', rows: [[{ text: 'Ir', type: { _: 'inlineKeyboardButtonTypeUrl', url: 'https://webrom.cc' } }]] },
    }, '42', 'Ana').web?.inlineKeyboard).toBeUndefined();
  });

  it('anuncia el teclado vigente solo mientras Telegram mantenga el mensaje que nombra', () => {
    const source = (overrides: Record<string, unknown> = {}) => ({
      _: 'message', id: '12', chat_id: '100', date: 1_700_000_000,
      content: { _: 'messageText', text: { _: 'formattedText', text: 'Menú del bot' } },
      reply_markup: {
        _: 'replyMarkupShowKeyboard',
        rows: [[
          { text: 'Texto', type: { _: 'keyboardButtonTypeText' } },
          { text: 'Mini App', type: { _: 'keyboardButtonTypeWebApp', url: 'https://t.me/wr_bot/menu' } },
          { text: 'Ubicación', type: { _: 'keyboardButtonTypeRequestLocation' } },
        ]],
      },
      ...overrides,
    });
    const withKeyboard = (value: Record<string, unknown> | undefined) => ({ ...lookup(), keyboard: () => value });
    expect(mapTdChat(privateChat({ reply_markup_message_id: '12' }), '42', withKeyboard(source())).web?.keyboard).toEqual({
      messageId: '12',
      rows: [[
        { text: 'Texto', kind: 'text', enabled: true },
        { text: 'Mini App', kind: 'webapp', enabled: true },
        { text: 'Ubicación', kind: 'location', enabled: false },
      ]],
    });
    // El mensaje nombrado ya no es ése, o la sesión todavía no lo leyó: sin teclado, nunca filas inventadas.
    expect(mapTdChat(privateChat({ reply_markup_message_id: '13' }), '42', withKeyboard(source())).web?.keyboard).toBeUndefined();
    expect(mapTdChat(privateChat({ reply_markup_message_id: '12' }), '42', withKeyboard(undefined)).web?.keyboard).toBeUndefined();
    expect(mapTdChat(privateChat({ reply_markup_message_id: '12' }), '42', withKeyboard(source({ reply_markup: { _: 'replyMarkupRemoveKeyboard' } }))).web?.keyboard).toBeUndefined();
    // Android no proyecta el teclado de un chat secreto ni de un mensaje efímero: la web hace lo mismo.
    expect(mapTdChat(privateChat({ reply_markup_message_id: '12', type: { _: 'chatTypeSecret', user_id: '9', secret: 'x' } }), '42', withKeyboard(source())).web?.keyboard).toBeUndefined();
    expect(mapTdChat(privateChat({ reply_markup_message_id: '12' }), '42', withKeyboard(source({ ephemeral_content: { _: 'ephemeralContent' } }))).web?.keyboard).toBeUndefined();
    expect(mapTdChat(privateChat({ reply_markup_message_id: '12' }), '42', withKeyboard(source({ self_destruct_type: { _: 'selfDestructMessageExpiresTypeTotalSender' } }))).web?.keyboard).toBeUndefined();
  });
});

describe('errores seguros de TDLib', () => {
  it('traduce códigos conocidos sin exponer el objeto original', () => {
    expect(safeTdlibError({ code: 400, message: 'PHONE_CODE_INVALID' })).toMatchObject({ statusCode: 400 });
    expect(safeTdlibError({ code: 400, message: 'PHONE_CODE_INVALID' }).message).toContain('código');
  });

  it('respeta FLOOD_WAIT y no filtra mensajes internos', () => {
    expect(safeTdlibError({ code: 420, message: 'FLOOD_WAIT_30' })).toMatchObject({ statusCode: 429 });
    const unknown = safeTdlibError({ code: 500, message: 'SECRET_INTERNAL_TOKEN' });
    expect(unknown.statusCode).toBe(502);
    expect(unknown.message).not.toContain('SECRET_INTERNAL_TOKEN');
  });
});

const webConfig: TelegramWebConfig = {
  apiId: 1, apiHash: 'a'.repeat(32), dataDir: '/tmp/wrgram-sin-apertura',
  secureCookies: false, sessionTtlMs: 60_000, authTtlMs: 10_000, maxSessions: 4, maxSessionsPerIp: 4,
  persist: false, dbKey: null,
};

type Shadow = {
  meId: string;
  chats: Map<string, Record<string, unknown>>;
  users: Map<string, Record<string, unknown>>;
  store: { setActive(id: string): void; folderTags(): boolean; upsertChat(chat: unknown): void };
  onUpdate(update: Record<string, unknown>): void;
  mappingQueue: Promise<void>;
  invoke(query: Record<string, unknown>): Promise<Record<string, unknown>>;
  webSponsoredAds: Map<string, Record<string, unknown>>;
  webSponsoredReports: Map<string, unknown>;
};

describe('sesión web y estado proyectado', () => {
  it('empuja el estado completo detrás de cada evento', async () => {
    const session = new TdlibSession(webConfig, 'hash');
    const sombra = session as unknown as Shadow;
    sombra.meId = '9';
    sombra.chats.set('100', privateChat());
    sombra.users.set('9', { id: 9, first_name: 'Ana', type: { _: 'userTypeRegular' } });
    sombra.store.setActive('100');
    const events: Record<string, unknown>[] = [];
    const unsubscribe = session.subscribe(event => events.push(event as unknown as Record<string, unknown>));
    sombra.onUpdate({
      _: 'updateNewMessage',
      message: {
        _: 'message', id: '9', chat_id: '100', date: 1_700_000_900, is_outgoing: false,
        sender_id: { _: 'messageSenderUser', user_id: '9' },
        content: { _: 'messageText', text: { _: 'formattedText', text: 'Nuevo' } },
      },
    });
    await sombra.mappingQueue;
    unsubscribe();
    expect(events.map(event => event.type)).toEqual(['message', 'state']);
    const state = events[1].state as { messages: { text: string }[]; chats: { preview: string }[] };
    expect(state.messages.map(message => message.text)).toEqual(['Nuevo']);
    expect(state.chats[0].preview).toBe('Nuevo');
  });

  it('el estado que se empuja es el mismo que devuelve stateSnapshot', async () => {
    const session = new TdlibSession(webConfig, 'hash');
    const sombra = session as unknown as Shadow;
    sombra.meId = '9';
    sombra.chats.set('100', privateChat());
    const events: Record<string, unknown>[] = [];
    session.subscribe(event => events.push(event as unknown as Record<string, unknown>));
    sombra.onUpdate({ _: 'updateChatReadInbox', chat_id: '100', last_read_inbox_message_id: '9', unread_count: 0 });
    expect(events.map(event => event.type)).toEqual(['read', 'state']);
    expect(events[1].state).toEqual(session.stateSnapshot());
  });

  it('las carpetas anunciadas por Telegram llegan a las pestañas de la bandeja', () => {
    const session = new TdlibSession(webConfig, 'hash');
    const sombra = session as unknown as Shadow;
    const events: Record<string, unknown>[] = [];
    session.subscribe(event => events.push(event as unknown as Record<string, unknown>));
    sombra.onUpdate({
      _: 'updateChatFolders', are_tags_enabled: true, main_chat_list_position: 0,
      chat_folders: [
        { _: 'chatFolderInfo', id: 3, name: { _: 'chatFolderName', text: { _: 'formattedText', text: 'Familia' } }, color_id: 1, is_shareable: true, has_my_invite_links: false },
        { _: 'chatFolderInfo', id: 4, name: { _: 'chatFolderName', text: { _: 'formattedText', text: 'Trabajo' } }, color_id: 2, is_shareable: false, has_my_invite_links: true },
      ],
    });
    expect(events.map(event => event.type)).toEqual(['state']);
    expect(session.stateSnapshot().folders).toEqual([{ id: 3, title: 'Familia' }, { id: 4, title: 'Trabajo' }]);
    expect(sombra.store.folderTags()).toBe(true);
  });

  it('el teclado vigente entra y sale con el mensaje que Telegram nombra', () => {
    const session = new TdlibSession(webConfig, 'hash');
    const sombra = session as unknown as Shadow;
    sombra.meId = '9';
    sombra.chats.set('100', privateChat());
    // La fila ya está en la bandeja: sin ella la sesión no proyecta el chat y no hay teclado que enseñar.
    sombra.store.upsertChat(mapTdChat(privateChat(), '9', lookup()));
    sombra.store.setActive('100');
    sombra.onUpdate({
      _: 'updateChatReplyMarkup', chat_id: '100', reply_markup_message: {
        _: 'message', id: '12', chat_id: '100', date: 1_700_000_000,
        content: { _: 'messageText', text: { _: 'formattedText', text: 'Menú del bot' } },
        reply_markup: { _: 'replyMarkupShowKeyboard', rows: [[{ text: 'Pedir', type: { _: 'keyboardButtonTypeText' } }]] },
      },
    });
    const teclado = { messageId: '12', rows: [[{ text: 'Pedir', kind: 'text', enabled: true }]] };
    expect(session.stateSnapshot().botKeyboard).toEqual(teclado);
    expect(session.stateSnapshot().chats[0].keyboard).toEqual(teclado);
    // Telegram retiró el teclado: la bandeja se queda sin filas en vez de conservar las últimas visibles.
    sombra.onUpdate({ _: 'updateChatReplyMarkup', chat_id: '100' });
    expect(session.stateSnapshot().botKeyboard).toBeNull();
    expect(session.stateSnapshot().chats[0].keyboard).toBeUndefined();
  });

  it('no mete en la lista los chats que el navegador aún no pidió', async () => {
    const session = new TdlibSession(webConfig, 'hash');
    const sombra = session as unknown as Shadow;
    sombra.meId = '9';
    sombra.chats.set('100', privateChat());
    const events: Record<string, unknown>[] = [];
    session.subscribe(event => events.push(event as unknown as Record<string, unknown>));
    sombra.onUpdate({ _: 'updateChatTitle', chat_id: '100', title: 'Nombre nuevo' });
    await sombra.mappingQueue;
    expect(events).toEqual([]);
    expect(session.stateSnapshot().chats).toEqual([]);
  });
});

/** El mismo anuncio que `getChatSponsoredMessages` devuelve, en la forma cruda de TDLib. */
const sponsoredAd = {
  _: 'sponsoredMessage', message_id: 41, is_recommended: false, can_be_reported: true, accent_color_id: 1,
  title: 'Gatos de raza', button_text: 'Ver más', additional_info: '', background_custom_emoji_id: '0',
  content: { _: 'messagePhoto', caption: { text: { text: 'Adopta un gato' } }, photo: { sizes: [{ width: 320, height: 240, photo: { _: 'file', id: 77 } }] } },
  sponsor: { _: 'advertisementSponsor', url: 'https://webrom.cc/gatos', info: 'Webrom SL' },
};

const channel = () => privateChat({ type: { _: 'chatTypeSupergroup', supergroup_id: '4', is_channel: true } });

/** Sesión con TDLib simulado: apunta al chat de prueba y cuenta lo que le llegó de Telegram. */
function sesionDeAnuncios(chat: Record<string, unknown>, over: { error?: number; messages?: Record<string, unknown>[] } = {}) {
  const session = new TdlibSession(webConfig, 'hash');
  const sombra = session as unknown as Shadow;
  sombra.meId = '9';
  sombra.chats.set('100', chat);
  sombra.users.set('9', { id: 9, first_name: 'Ana', type: { _: 'userTypeRegular' } });
  sombra.store.setActive('100');
  const pedidos: Record<string, unknown>[] = [];
  sombra.invoke = async (query: Record<string, unknown>) => {
    pedidos.push(query);
    if (query._ === 'getChatSponsoredMessages') {
      if (over.error) throw new TelegramGatewayError(over.error, 'Telegram no respondió.');
      return { _: 'sponsoredMessages', messages: over.messages ?? [sponsoredAd], messages_between: 0 };
    }
    return { _: 'ok' };
  };
  return { session, sombra, pedidos };
}

describe('los anuncios patrocinados del chat abierto', () => {
  it('los pide solo donde Telegram anuncia y los proyecta con su foto', async () => {
    const { session, sombra, pedidos } = sesionDeAnuncios(channel());
    session.retrySponsored();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(pedidos.map(query => query._)).toEqual(['getChatSponsoredMessages']);
    expect(session.stateSnapshot().sponsored).toEqual([{
      id: '41', chatId: '100', title: 'Gatos de raza', text: 'Adopta un gato', label: 'Patrocinado',
      button: 'Ver más', info: '', canReport: true, sponsor: 'Webrom SL',
      media: expect.objectContaining({ id: 77, kind: 'image', name: 'Foto patrocinada' }),
    }]);
    expect(session.stateSnapshot().sponsoredError).toBe('');
    // La foto del anuncio se sirve por `/media/:id`: su identificador tiene estar en la lista de la sesión.
    const imagenes = (sombra as unknown as { imageStore?: { allowed: Set<number> } }).imageStore;
    expect(imagenes?.allowed.has(77)).toBe(true);
  });

  it('un privado sin bot y un grupo no le preguntan nada a Telegram', async () => {
    for (const chat of [privateChat(), privateChat({ type: { _: 'chatTypeBasicGroup', basic_group_id: '3' } }),
      privateChat({ type: { _: 'chatTypeSupergroup', supergroup_id: '4', is_channel: false } })]) {
      const { session, pedidos } = sesionDeAnuncios(chat);
      session.retrySponsored();
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(pedidos).toEqual([]);
      expect(session.stateSnapshot().sponsored).toEqual([]);
    }
    // Un chat con bot sí anuncia: es el otro sitio donde Telegram mete patrocinados.
    const conBot = sesionDeAnuncios(privateChat());
    conBot.sombra.users.set('9', { id: 9, first_name: 'Giphy', type: { _: 'userTypeBot' } });
    conBot.session.retrySponsored();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(conBot.pedidos.map(query => query._)).toEqual(['getChatSponsoredMessages']);
  });

  it('un fallo pasajero se reintenta una vez y entonces deja el aviso', async () => {
    vi.useFakeTimers();
    try {
      const { session, pedidos } = sesionDeAnuncios(channel(), { error: 503 });
      session.retrySponsored();
      await vi.advanceTimersByTimeAsync(0);
      expect(pedidos).toHaveLength(1);
      expect(session.stateSnapshot().sponsoredError).toBe('');
      await vi.advanceTimersByTimeAsync(1800);
      expect(pedidos).toHaveLength(2);
      expect(session.stateSnapshot().sponsoredError).toBe('Los anuncios patrocinados no están disponibles ahora.');
      await vi.advanceTimersByTimeAsync(30_000);
      expect(pedidos).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('un rechazo de Telegram no es una avería que anunciar', async () => {
    const { session, pedidos } = sesionDeAnuncios(channel(), { error: 400 });
    session.retrySponsored();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(pedidos).toHaveLength(1);
    expect(session.stateSnapshot().sponsored).toEqual([]);
    expect(session.stateSnapshot().sponsoredError).toBe('');
  });

  it('cambiar de chat retira los anuncios y la respuesta tardía no los devuelve', async () => {
    const { session, sombra, pedidos } = sesionDeAnuncios(channel());
    let soltar: (value: Record<string, unknown>) => void = () => undefined;
    sombra.invoke = async (query: Record<string, unknown>) => {
      pedidos.push(query);
      return await new Promise(resolve => { soltar = resolve; });
    };
    session.retrySponsored();
    expect(pedidos).toHaveLength(1);
    // La persona entra en otra conversación antes de que Telegram conteste la anterior.
    sombra.store.setActive('200');
    expect(session.stateSnapshot().sponsored).toEqual([]);
    soltar({ _: 'sponsoredMessages', messages: [sponsoredAd], messages_between: 0 });
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(session.stateSnapshot().sponsored).toEqual([]);
    expect(sombra.webSponsoredAds.size).toBe(0);
  });
});

const directorios: string[] = [];
afterEach(async () => {
  for (const directorio of directorios.splice(0)) await rm(directorio, { recursive: true, force: true });
});

const secreto = 's'.repeat(24);
const persistConfig: TelegramWebConfig = { ...webConfig, persist: true, dbKey: secreto };

type PersistShadow = { client: unknown; encryptionKey: string; dir: string; meId: string };

async function sesionConBaseEnDisco(config: TelegramWebConfig, tokenHash = 'cookie-1') {
  const dataDir = await mkdtemp(join(tmpdir(), 'wrgram-persist-'));
  directorios.push(dataDir);
  const base = join(dataDir, 'sessions', tokenHash, 'database');
  await mkdir(base, { recursive: true, mode: 0o700 });
  return { session: new TdlibSession({ ...config, dataDir }, tokenHash), base };
}

describe('persistencia opt-in de la base TDLib', () => {
  it('deriva la clave de la cookie y del secreto, no del azar del proceso', () => {
    const clave = (tokenHash: string, config: TelegramWebConfig) =>
      (new TdlibSession(config, tokenHash) as unknown as PersistShadow).encryptionKey;
    expect(clave('cookie-1', persistConfig)).toBe(clave('cookie-1', persistConfig));
    expect(clave('cookie-1', persistConfig)).not.toBe(clave('cookie-2', persistConfig));
    expect(clave('cookie-1', persistConfig)).not.toBe(clave('cookie-1', webConfig));
    expect(clave('cookie-1', webConfig)).not.toBe(clave('cookie-1', webConfig));
  });

  it('usa el hash de la cookie como directorio de la base', () => {
    const session = new TdlibSession(persistConfig, 'cookie-1') as unknown as PersistShadow;
    expect(session.dir).toBe(join(webConfig.dataDir, 'sessions', 'cookie-1'));
  });

  it('las subidas pendientes viven en el directorio de la sesión y se van con ella', async () => {
    const { session } = await sesionConBaseEnDisco(persistConfig);
    const dir = (session as unknown as PersistShadow).dir;
    const uploads = session.uploads();
    const upload = await uploads.put({ name: 'playa.jpg', mime: 'image/jpeg', bytes: Buffer.from([255, 216, 255, 224]) });
    expect(upload.path.startsWith(join(dir, 'uploads'))).toBe(true);
    expect(existsSync(upload.path)).toBe(true);
    // Sin `purge` la base se conserva para reanudar la cuenta; el archivo del visitante no.
    await session.dispose();
    expect(uploads.list()).toEqual([]);
    expect(existsSync(upload.path)).toBe(false);
  });

  it('deja la base en disco al apagarse el servidor si la persistencia está activada', async () => {    const { session, base } = await sesionConBaseEnDisco(persistConfig);
    await session.dispose();
    expect(existsSync(base)).toBe(true);
  });

  it('borra la base cuando el usuario cierra sesión aunque la persistencia esté activada', async () => {
    const { session, base } = await sesionConBaseEnDisco(persistConfig);
    await session.dispose({ purge: true });
    expect(existsSync(base)).toBe(false);
  });

  it('borra la base al apagarse cuando la persistencia está desactivada', async () => {
    const { session, base } = await sesionConBaseEnDisco(webConfig);
    await session.dispose();
    expect(existsSync(base)).toBe(false);
  });

  it('no revoca la autorización de Telegram al apagar el servidor si la base persiste', async () => {
    const { session } = await sesionConBaseEnDisco(persistConfig);
    const sombra = session as unknown as PersistShadow;
    const invoke = vi.fn(async () => ({ _: 'ok' }));
    let cerrado = false;
    sombra.meId = '9';
    sombra.client = { isClosed: () => cerrado, invoke, close: async () => { cerrado = true; } };
    await session.dispose();
    expect(invoke).not.toHaveBeenCalled();
    expect(cerrado).toBe(true);
  });

  it('revoca la autorización de Telegram cuando el usuario pide salir', async () => {
    const { session } = await sesionConBaseEnDisco(persistConfig);
    const sombra = session as unknown as PersistShadow;
    const invoke = vi.fn(async () => ({ _: 'ok' }));
    let cerrado = false;
    sombra.meId = '9';
    sombra.client = { isClosed: () => cerrado, invoke, close: async () => { cerrado = true; } };
    await session.dispose({ purge: true });
    expect(invoke).toHaveBeenCalledWith({ _: 'logOut' });
    expect(cerrado).toBe(true);
  });
});

type AvatarShadow = {
  auth: { step: string };
  disposed: boolean;
  client: { invoke(query: Record<string, unknown>): Promise<Record<string, unknown>> } | null;
};

const avatarUser = (withPhoto: boolean) => ({
  _: 'user', id: '9', first_name: 'Ana',
  profile_photo: withPhoto
    ? { _: 'profilePhoto', id: '42', small: { _: 'file', id: 70, size: 9_000 }, big: { _: 'file', id: 71, size: 48_000 } }
    : undefined,
});

function sesionConAvatar(leer: (query: Record<string, unknown>) => Record<string, unknown>) {
  const session = new TdlibSession(webConfig, 'hash');
  const sombra = session as unknown as AvatarShadow;
  const queries: Record<string, unknown>[] = [];
  sombra.disposed = false;
  sombra.auth = { step: 'ready' };
  sombra.client = {
    invoke: vi.fn(async (query: Record<string, unknown>) => { queries.push(query); return leer(query); }),
  };
  return { session, queries };
}

describe('el avatar de la cuenta llega al estado web', () => {
  it('sin leer getMe el estado no se inventa una foto', () => {
    const { session } = sesionConAvatar(() => ({}));
    expect(session.stateSnapshot().profilePhoto).toBeUndefined();
  });

  it('borrar la foto vuelve a leer getMe y la interfaz se queda con las iniciales', async () => {
    let leido = 0;
    const { session, queries } = sesionConAvatar(query => (query._ === 'getMe' ? avatarUser(++leido === 1) : { _: 'ok' }));
    expect(await session.webOperation('account.photo.delete', {})).toBe(true);
    expect(queries.map(query => query._)).toEqual(['getMe', 'deleteProfilePhoto', 'getMe']);
    expect(queries[1]).toEqual({ _: 'deleteProfilePhoto', profile_photo_id: '42' });
    expect(session.stateSnapshot().profilePhoto).toBeNull();
  });

  it('el avatar publicado viaja con las dos tallas que usa la interfaz', async () => {
    const { session } = sesionConAvatar(query => (query._ === 'getMe' ? avatarUser(true) : { _: 'ok' }));
    expect(await session.webOperation('account.photo.delete', {})).toBe(true);
    const media = session.stateSnapshot().profilePhoto;
    expect(media).toMatchObject({
      id: 71, name: 'Foto de perfil', width: 640, height: 640,
      variants: [{ id: 70, width: 160, height: 160 }, { id: 71, width: 640, height: 640 }],
    });
    expect(media?.thumbnail?.id).toBe(70);
  });
});

type SavedShadow = {
  savedTopics: Map<string, Record<string, unknown>>;
  savedTopicsEnd: boolean;
  savedTopicList(): Record<string, unknown>[];
  loadSavedTopics(): Promise<void>;
  onUpdate(update: Record<string, unknown>): void;
  client: { invoke(query: Record<string, unknown>): Promise<Record<string, unknown>> } | null;
};

const aviso = (topic: Record<string, unknown>) => ({ _: 'updateSavedMessagesTopic', topic: { _: 'savedMessagesTopic', ...topic } });

describe('los orígenes de Guardados viven del aviso de Telegram', () => {
  it('la lista se ordena como Telegram y un `order` a cero borra el origen', () => {
    const sombra = new TdlibSession(webConfig, 'hash') as unknown as SavedShadow;
    sombra.onUpdate(aviso({ id: 3, order: '20' }));
    sombra.onUpdate(aviso({ id: 4, order: '80' }));
    sombra.onUpdate(aviso({ id: 5, order: '80' }));
    expect(sombra.savedTopicList().map(topic => topic.id)).toEqual([5, 4, 3]);
    sombra.onUpdate(aviso({ id: 4, order: '0' }));
    expect(sombra.savedTopicList().map(topic => topic.id)).toEqual([5, 3]);
  });

  it('el aviso no llega con la respuesta: la carga espera a que existan', async () => {
    const session = new TdlibSession(webConfig, 'hash');
    const sombra = session as unknown as SavedShadow;
    let resolver: (value: Record<string, unknown>) => void = () => undefined;
    sombra.client = { invoke: async () => await new Promise<Record<string, unknown>>(resolve => { resolver = resolve; }) };
    let resuelta = false;
    const carga = sombra.loadSavedTopics().then(() => { resuelta = true; });
    resolver({ _: 'ok' });
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(resuelta).toBe(false);
    sombra.onUpdate(aviso({ id: 9, order: '10' }));
    await carga;
    expect(resuelta).toBe(true);
    expect(sombra.savedTopicList().map(topic => topic.id)).toEqual([9]);
  });

  it('el 404 cierra la lista y no se vuelve a preguntar', async () => {
    const sombra = new TdlibSession(webConfig, 'hash') as unknown as SavedShadow;
    const peticiones: string[] = [];
    sombra.client = {
      invoke: async query => {
        peticiones.push(String(query._));
        throw Object.assign(new Error('saved messages topics fully loaded'), { code: 404 });
      },
    };
    await sombra.loadSavedTopics();
    expect(sombra.savedTopicsEnd).toBe(true);
    await sombra.loadSavedTopics();
    expect(peticiones).toEqual(['loadSavedMessagesTopics']);
  });

  it('cerrar la sesión suelta la página que estaba esperando el aviso', async () => {
    const session = new TdlibSession(webConfig, 'hash');
    const sombra = session as unknown as SavedShadow;
    sombra.client = { invoke: async () => ({ _: 'ok' }), isClosed: () => true } as unknown as SavedShadow['client'];
    const carga = sombra.loadSavedTopics();
    await new Promise(resolve => setTimeout(resolve, 0));
    await session.dispose();
    await expect(carga).resolves.toBeUndefined();
  });
});

/**
 * Ronda CZ · el paso de acceso se proyecta y se escribe como en Android.
 *
 * **Qué faltaba.** `NativeSnapshot.java:22-23` publica la pista, la disponibilidad del correo de recuperación
 * y su máscara en el paso «password», y los términos y la edad mínima en «registration»; `TdSession.java:552-582`
 * resuelve los cuatro pasos con `registerUser`, `requestAuthenticationPasswordRecovery`,
 * `recoverAuthenticationPassword` y `resendAuthenticationCode`. La web convertía el registro en un paso
 * «unsupported» y nunca decía nada del correo de recuperación, así que los formularios de `App.tsx:1604-1606`
 * no tenían con qué aparecer.
 *
 * **Las frases se leen del java.** Como en el resto del repo, la prueba compara contra el texto del puente:
 * si alguien cambia la palabra en `TdSession.java`, esto se rompe en lugar de dejar la web contestando viejo.
 */
const tdSessionJava = readFileSync(new URL('../../../mobile/android/app/src/main/java/cc/webrom/wrgram/TdSession.java', import.meta.url), 'utf8');
const snapshotJava = readFileSync(new URL('../../../mobile/android/app/src/main/java/cc/webrom/wrgram/NativeSnapshot.java', import.meta.url), 'utf8');
const fraseTd = (marcador: string): string => {
  const linea = tdSessionJava.split('\n').find(row => row.includes(marcador) && row.includes('fail("'));
  if (!linea) throw new Error(`ninguna negativa de TdSession menciona ${marcador}`);
  return /fail\("([^"]+)"\)/.exec(linea)![1];
};
const AVISO_REENVIO = /void resendAuthenticationCode\(\)[\s\S]*?notice = "([^"]+)";/.exec(tdSessionJava)![1];

type AccesoShadow = {
  auth: Record<string, unknown>;
  disposed: boolean;
  client: { invoke(query: Record<string, unknown>): Promise<Record<string, unknown>> } | null;
  onUpdate(update: Record<string, unknown>): void;
};

function sesionDeAcceso(paso = 'password') {
  const session = new TdlibSession(webConfig, 'hash');
  const sombra = session as unknown as AccesoShadow;
  const peticiones: Record<string, unknown>[] = [];
  sombra.disposed = false;
  sombra.auth = { enabled: true, active: true, step: paso };
  sombra.client = { invoke: vi.fn(async (query: Record<string, unknown>) => { peticiones.push(query); return { _: 'ok' }; }) };
  return { session, sombra, peticiones };
}

describe('ronda CZ · el paso de acceso se proyecta', () => {
  const password = (over: Record<string, unknown> = {}) => ({
    _: 'authorizationStateWaitPassword', password_hint: 'El gato', has_recovery_email_address: true,
    has_passport_data: false, recovery_email_address_pattern: '', ...over,
  });

  it('la contraseña dice lo que dice el puente en su paso', () => {
    const { session, sombra } = sesionDeAcceso('phone');
    sombra.onUpdate({ _: 'updateAuthorizationState', authorization_state: password() });
    const estado = session.stateSnapshot();
    expect(estado.auth).toBe('password');
    expect(estado.authHint).toBe('El gato');
    expect(estado.authRecoveryAvailable).toBe(true);
    expect(estado.authRecoveryPattern).toBe('');
  });

  it('la máscara del correo llega cuando Telegram la manda', () => {
    const { session, sombra } = sesionDeAcceso('password');
    sombra.onUpdate({ _: 'updateAuthorizationState', authorization_state: password({ recovery_email_address_pattern: 'r*_@d***.com' }) });
    expect(session.stateSnapshot().authRecoveryPattern).toBe('r*_@d***.com');
  });

  it('el registro trae los términos y la edad, no un «ve a otro cliente»', () => {
    const { session, sombra } = sesionDeAcceso('code');
    sombra.onUpdate({
      _: 'updateAuthorizationState',
      authorization_state: {
        _: 'authorizationStateWaitRegistration',
        terms_of_service: { _: 'termsOfService', text: { _: 'formattedText', text: 'Aceptas los términos de Telegram.' }, min_user_age: 13, show_popup: true },
      },
    });
    const estado = session.stateSnapshot();
    expect(estado.auth).toBe('registration');
    expect(estado.authTerms).toBe('Aceptas los términos de Telegram.');
    expect(estado.authMinAge).toBe(13);
  });

  it('un registro sin términos sigue siendo registro: la pantalla tiene su formulario', () => {
    const { session, sombra } = sesionDeAcceso('code');
    sombra.onUpdate({ _: 'updateAuthorizationState', authorization_state: { _: 'authorizationStateWaitRegistration' } });
    expect(session.stateSnapshot().auth).toBe('registration');
  });

  it('los términos largos se cortan donde los corta Android', () => {
    const { session, sombra } = sesionDeAcceso('code');
    sombra.onUpdate({
      _: 'updateAuthorizationState',
      authorization_state: { _: 'authorizationStateWaitRegistration', terms_of_service: { _: 'termsOfService', text: { _: 'formattedText', text: 'a'.repeat(4200) }, min_user_age: 0 } },
    });
    const texto = session.stateSnapshot().authTerms!;
    expect(snapshotJava).toContain('data.put("authTerms",limit(terms.text.text,4000));');
    expect(texto.length).toBe(4001);
    expect(texto.endsWith('…')).toBe(true);
  });

  // Android reconstruye el estado entero en cada update; aquí los campos tienen que morir al cambiar de paso.
  it('cambiar de paso retira lo que ya no aplica', () => {
    const { session, sombra } = sesionDeAcceso('phone');
    sombra.onUpdate({ _: 'updateAuthorizationState', authorization_state: password() });
    expect(session.stateSnapshot().authHint).toBe('El gato');
    sombra.onUpdate({ _: 'updateAuthorizationState', authorization_state: { _: 'authorizationStateWaitPhoneNumber' } });
    const estado = session.stateSnapshot();
    expect(estado.auth).toBe('phone');
    expect(estado.authHint).toBeUndefined();
    expect(estado.authRecoveryAvailable).toBeUndefined();
    expect(estado.authRecoveryPattern).toBeUndefined();
    expect(estado.authTerms).toBeUndefined();
    expect(estado.authMinAge).toBeUndefined();
  });
});

describe('ronda CZ · los cuatro pasos se escriben en Telegram', () => {
  it('el registro manda el nombre recortado con la bandera de siempre', async () => {
    const { session, peticiones } = sesionDeAcceso('registration');
    await session.loginRegister('  Ana  ', '  Pérez ');
    expect(peticiones).toEqual([{ _: 'registerUser', first_name: 'Ana', last_name: 'Pérez', disable_notification: false }]);
  });

  it('el nombre que falta o desborda no llega a TDLib', async () => {
    for (const [first, last] of [['', 'Pérez'], ['   ', ''], ['A'.repeat(65), ''], ['Ana', 'P'.repeat(65)]] as [string, string][]) {
      const { session, peticiones } = sesionDeAcceso('registration');
      await expect(session.loginRegister(first, last)).rejects.toMatchObject({ message: fraseTd('Escribe tu nombre') });
      expect(peticiones).toEqual([]);
    }
  });

  it('fuera del paso de registro el nombre no se acepta', async () => {
    const { session, peticiones } = sesionDeAcceso('password');
    await expect(session.loginRegister('Ana', '')).rejects.toMatchObject({ message: fraseTd('pendiente') });
    expect(peticiones).toEqual([]);
  });

  it('pedir la recuperación escribe la orden justa de TDLib', async () => {
    const { session, peticiones } = sesionDeAcceso('password');
    await session.loginRecoveryRequest();
    expect(peticiones).toEqual([{ _: 'requestAuthenticationPasswordRecovery' }]);
  });

  it('recuperar fuera del paso de contraseña es la misma negativa que la del pedido', async () => {
    for (const paso of ['phone', 'code', 'ready']) {
      const { session, peticiones } = sesionDeAcceso(paso);
      await expect(session.loginRecoveryRequest()).rejects.toMatchObject({ message: fraseTd('La recuperación solo') });
      await expect(session.loginRecoveryReset('8KD', 'nueva', '')).rejects.toMatchObject({ message: fraseTd('La recuperación solo') });
      expect(peticiones).toEqual([]);
    }
  });

  it('el restablecimiento manda el código recortado, la contraseña tal cual y la pista recortada', async () => {
    const { session, peticiones } = sesionDeAcceso('password');
    await session.loginRecoveryReset('  8KD-2Q ', 'mi clave nueva', '  el gato ');
    expect(peticiones).toEqual([{ _: 'recoverAuthenticationPassword', recovery_code: '8KD-2Q', new_password: 'mi clave nueva', new_hint: 'el gato' }]);
  });

  it('sin código o sin contraseña nueva no se escribe nada', async () => {
    for (const [code, password] of [['', 'nueva'], ['   ', 'nueva'], ['8KD', '']]) {
      const { session, peticiones } = sesionDeAcceso('password');
      await expect(session.loginRecoveryReset(code, password, '')).rejects.toMatchObject({
        message: code.trim() ? fraseTd('déjala vacía') : fraseTd('Falta el código'),
      });
      expect(peticiones).toEqual([]);
    }
  });

  it('reenviar el código no inventa un motivo y deja el aviso del puente', async () => {
    const { session, peticiones } = sesionDeAcceso('code');
    await session.loginResend();
    expect(peticiones).toEqual([{ _: 'resendAuthenticationCode' }]);
    expect(session.stateSnapshot().notice).toBe(AVISO_REENVIO);
  });

  it('fuera de un paso con código, reenviar se niega con la frase del puente', async () => {
    for (const paso of ['phone', 'password', 'ready']) {
      const { session, peticiones } = sesionDeAcceso(paso);
      await expect(session.loginResend()).rejects.toMatchObject({ message: fraseTd('se puede reenviar') });
      expect(peticiones).toEqual([]);
      expect(session.stateSnapshot().notice).toBe('');
    }
  });

  it('todas las negativas salen de una fila de TdSession.java con su orden', () => {
    for (const marcador of ['Escribe tu nombre', 'pendiente', 'La recuperación solo', 'Falta el código', 'déjala vacía', 'se puede reenviar']) {
      expect(fraseTd(marcador).length, marcador).toBeGreaterThan(10);
    }
    expect(tdSessionJava).toContain('new TdApi.RegisterUser(first, last, false)');
    expect(tdSessionJava).toContain('new TdApi.RequestAuthenticationPasswordRecovery()');
    expect(tdSessionJava).toContain('new TdApi.RecoverAuthenticationPassword(code.trim(), password, hint == null ? "" : hint.trim())');
    expect(tdSessionJava).toContain('new TdApi.ResendAuthenticationCode(null)');
  });
});

describe('ronda DD · la marca de sin enviar viaja con la fila', () => {
  /** Mensaje propio del chat abierto, en el estado de envío que la prueba pida. */
  const propio = (state: Record<string, unknown> | undefined, over: Record<string, unknown> = {}) => mapTdMessage({
    _: 'message', id: '7', chat_id: '100', date: 1_700_000_000, is_outgoing: true,
    sender_id: { _: 'messageSenderUser', user_id: '9' },
    content: { _: 'messageText', text: { text: 'hola' } },
    ...(state ? { sending_state: state } : {}), ...over,
  }, '42', 'Tú').web?.unsent;

  it('un fallido trae lo que Telegram dijo, en el mismo orden de claves que la clase java', () => {
    expect(propio({
      _: 'messageSendingStateFailed', error: { _: 'error', code: 420, message: 'Flood wait 30s' },
      can_retry: true, need_drop_reply: true, required_paid_message_star_count: 3, retry_after: 12.4,
    })).toEqual({
      pending: false, code: 420, telegram: 'Flood wait 30s', canRetry: true, anotherSender: false,
      otherQuote: false, dropsReply: true, stars: '3', wait: 13,
    });
  });

  it('un pendiente solo dice que sigue saliendo', () => {
    expect(propio({ _: 'messageSendingStatePending' })).toMatchObject({ pending: true, code: 0, telegram: '', canRetry: false, stars: '0', wait: 0 });
  });

  it('lo que ya está en Telegram, y lo recibido, no llevan marca', () => {
    expect(propio(undefined)).toBeUndefined();
    expect(propio({ _: 'messageSendingStateFailed', can_retry: true }, { is_outgoing: false })).toBeUndefined();
  });

  it('el contenido efímero no proyecta bolsa de web, así que la marca tampoco', () => {
    expect(propio({ _: 'messageSendingStateFailed', can_retry: true }, { self_destruct_in: 30 })).toBeUndefined();
  });
});

describe('la cartera del fotograma', () => {
  it('el aviso de saldo entra en el estado empujado, sin que nadie lo pida', () => {
    const session = new TdlibSession(webConfig, 'hash');
    const sombra = session as unknown as Shadow;
    sombra.meId = '9';
    sombra.users.set('9', { id: 9, first_name: 'Ana', type: { _: 'userTypeRegular' }, is_premium: true });
    const events: Record<string, unknown>[] = [];
    session.subscribe(event => events.push(event as unknown as Record<string, unknown>));
    sombra.onUpdate({ _: 'updateOwnedStarCount', star_amount: { star_count: 42, nanostar_count: 500 } });
    expect(events.map(event => event.type)).toEqual(['state']);
    expect(session.stateSnapshot().wallet).toEqual({ stars: 42, nanostars: 500, premium: true });
  });

  it('un aviso sin saldo no borra el que ya se tenía', () => {
    const session = new TdlibSession(webConfig, 'hash');
    const sombra = session as unknown as Shadow;
    sombra.meId = '9';
    session.rememberStars({ star_count: 8, nanostar_count: 0 });
    const events: Record<string, unknown>[] = [];
    session.subscribe(event => events.push(event as unknown as Record<string, unknown>));
    session.rememberStars(undefined);
    expect(events).toEqual([]);
    expect(session.wallet().stars).toBe(8);
  });

  it('el Premium lo dice el usuario propio, y solo él mueve el fotograma', () => {
    const session = new TdlibSession(webConfig, 'hash');
    const sombra = session as unknown as Shadow;
    sombra.meId = '9';
    sombra.users.set('9', { id: 9, first_name: 'Ana', type: { _: 'userTypeRegular' } });
    sombra.users.set('12', { id: 12, first_name: 'Bruno', type: { _: 'userTypeRegular' }, is_premium: true });
    expect(session.wallet().premium).toBe(false);
    const events: Record<string, unknown>[] = [];
    session.subscribe(event => events.push(event as unknown as Record<string, unknown>));
    // La fila de otra persona no cambia nada del fotograma: Android emite bandeja e historial (`TdSession.java:363-364`),
    // que en la web sería un viaje de quinientas filas por un nombre que ya estaba.
    sombra.onUpdate({ _: 'updateUser', user: { id: 12, first_name: 'Bruno', type: { _: 'userTypeRegular' }, is_premium: true } });
    expect(events).toEqual([]);
    sombra.onUpdate({ _: 'updateUser', user: { id: 9, first_name: 'Ana', type: { _: 'userTypeRegular' }, is_premium: true } });
    expect(events.map(event => event.type)).toEqual(['state']);
    expect(session.wallet().premium).toBe(true);
  });
});

/**
 * Ronda DZ: la fila de la bandeja lleva lo que `NativeSnapshot.java:120` lleva en Android —el tipo `secret`, el
 * estado del acuerdo de clave y la huella—, leído del `SecretChat` que la sesión cachea por aviso
 * (`TdSession.java:32` lo declara, `TdSession.java:317` lo refresca) y nunca por consulta (`TdSession.java:728`).
 * Las claves se escriben solo en un chat secreto: una fila privada no sale con `secretState: 'closed'` por defecto,
 * porque la pantalla pediría una clave que no existe.
 */
describe('la fila del chat secreto', () => {
  const huella = Buffer.from(Array.from({ length: 32 }, (_, at) => at * 5 + 1)).toString('base64');
  const secreto = (chatId: string, state: string, extras: Record<string, unknown> = {}) => mapTdChat(
    { ...privateChat(), id: '-77', type: { _: 'chatTypeSecret', secret_chat_id: chatId, user_id: '500' } },
    '42',
    lookup({
      user: { id: '500', first_name: 'Ana', type: { _: 'userTypeRegular' } },
      secret: { _: 'secretChat', id: chatId, user_id: '500', state: { _: state }, key_hash: huella, ...extras },
    }),
  );

  it('con la clave acordada se escribe, y la huella viaja en 32 pares de octavos por líneas', () => {
    const fila = secreto('31', 'secretChatStateReady');
    expect(fila.kind).toBe('private');
    expect(fila.web?.type).toBe('secret');
    expect(fila.web?.secretState).toBe('ready');
    expect(fila.canSendText).toBe(true);
    expect(fila.readOnlyReason).toBeUndefined();
    const impresa = String(fila.web?.fingerprint ?? '');
    expect(impresa.split('\n')).toHaveLength(4);
    expect(impresa.split(/\s+/).filter(Boolean)).toHaveLength(32);
    expect(impresa.startsWith('01 06 0b 10 15 1a 1f 24')).toBe(true);
  });

  it('el estado del acuerdo manda sobre los permisos del chat', () => {
    // `ChatAccessPolicy.java:7` y `TdSession.canSend:733`: en un chat secreto no pregunta por `can_send_basic_messages`,
    // pregunta por la clave. La fila de abajo los trae abiertos y aun así no escribe mientras no haya acuerdo.
    const pendiente = secreto('31', 'secretChatStatePending');
    expect(pendiente.web?.secretState).toBe('pending');
    expect(pendiente.canSendText).toBe(false);
    expect(pendiente.readOnlyReason).toBe(SECRET_WAIT_KEY);
    const cerrado = secreto('31', 'secretChatStateClosed');
    expect(cerrado.web?.secretState).toBe('closed');
    expect(cerrado.canSendText).toBe(false);
    expect(cerrado.readOnlyReason).toBe(SECRET_CLOSED);
  });

  it('un estado que el puente no conoce se pinta como cerrado', () => {
    const raro = secreto('31', 'secretChatStateFuturo');
    expect(raro.web?.secretState).toBe('closed');
    expect(raro.canSendText).toBe(false);
  });

  it('sin huella de 32 bytes no viaja la clave', () => {
    // `NativeSnapshot.java:120` escribe `fingerprint` solo cuando la fila la trae entera; media huella es peor que
    // ninguna, porque la pantalla la ofrecería como comparación y sería falsa.
    const corta = secreto('31', 'secretChatStateReady', { key_hash: Buffer.from(Array.from({ length: 31 }, (_, at) => at)).toString('base64') });
    expect(corta.web?.secretState).toBe('ready');
    expect(corta.canSendText).toBe(true);
    expect(corta.web).not.toHaveProperty('fingerprint');
  });

  it('de la fila que la sesión aún no oyó no se promete nada', () => {
    const sinCache = mapTdChat({ ...privateChat(), id: '-77', type: { _: 'chatTypeSecret', secret_chat_id: '31', user_id: '500' } }, '42', lookup());
    expect(sinCache.canSendText).toBe(false);
    expect(sinCache.readOnlyReason).toBe('Esta conversación no está disponible para tu cuenta.');
    expect(sinCache.web?.secretState).toBe('closed');
  });

  it('una fila privada normal sale sin las claves del secreto', () => {
    const normal = mapTdChat(privateChat(), '42', lookup({ user: { id: '9', first_name: 'Ana', type: { _: 'userTypeRegular' } } }));
    expect(normal.web?.type).toBeUndefined();
    expect(normal.web).not.toHaveProperty('secretState');
    expect(normal.web).not.toHaveProperty('fingerprint');
  });

  it('el aviso de la clave llena el cache con el que se pinta la fila', () => {
    const session = new TdlibSession(webConfig, 'hash');
    const sombra = session as unknown as Shadow & { secretChats: Map<string, unknown>; lookup(): TdChatLookup };
    expect(sombra.secretChats.size, 'TdSession.java:32: la sesión nace sin filas de clave').toBe(0);
    sombra.onUpdate({ _: 'updateSecretChat', secret_chat: { _: 'secretChat', id: 31, user_id: 500, state: { _: 'secretChatStatePending' }, key_hash: huella } });
    expect(sombra.secretChats.get('31'), 'TdSession.java:317: el aviso guarda la fila por su id').toBeDefined();
    expect(sombra.lookup().secret?.('31')).toBeDefined();
    expect(sombra.lookup().secret?.('99')).toBeUndefined();
    const fila = mapTdChat({ ...privateChat(), id: '-77', type: { _: 'chatTypeSecret', secret_chat_id: 31, user_id: '500' } }, '42', sombra.lookup());
    expect(fila.web?.secretState).toBe('pending');
    expect(fila.canSendText).toBe(false);
  });

  it('cerrar la sesión tira las huellas de la cuenta que se va', async () => {
    const session = new TdlibSession(webConfig, 'hash');
    const sombra = session as unknown as Shadow & { secretChats: Map<string, unknown> };
    sombra.onUpdate({ _: 'updateSecretChat', secret_chat: { _: 'secretChat', id: 31, state: { _: 'secretChatStateReady' }, key_hash: huella } });
    expect(sombra.secretChats.size).toBe(1);
    await session.dispose({ purge: true });
    // `TdSession.java:340`: el reset del teléfono limpia `secretChats` junto a `users` y `supergroups`, y aquí se
    // limpia igual: la huella de una cuenta no puede volver a pintarse como si fuera de la siguiente.
    expect(sombra.secretChats.size).toBe(0);
  });
});

/**
 * Ronda EJ · Telegram también abre cuentas por correo, y el puente lo atiende desde hace tiempo.
 *
 * `TdSession.java:537-544` tiene los dos brazos (`setAuthenticationEmailAddress` y `checkAuthenticationEmailCode`)
 * y `NativeSnapshot.java:18` les da nombre propio en el fotograma; el gateway web, en cambio, metía los dos
 * estados en «unsupported», de modo que la pantalla de acceso se quedaba sin el formulario que ya tenía escrito.
 * Aquí se clava el comportamiento contra el java, no contra un recuerdo.
 */
describe('ronda EJ · el acceso por correo deja de ser un paso ciego', () => {
  const correo = (over: Record<string, unknown> = {}) => ({ _: 'authorizationStateWaitEmailAddress', ...over });
  const codigoCorreo = (info: Record<string, unknown> | null = { email_address_pattern: 'r*_@d***.com', length: 6 }) => ({
    _: 'authorizationStateWaitEmailCode', ...(info ? { code_info: { _: 'emailAddressAuthenticationCodeInfo', ...info } } : {}),
  });

  it('el paso de correo tiene nombre propio, como en el fotograma nativo', () => {
    const { session, sombra } = sesionDeAcceso('phone');
    sombra.onUpdate({ _: 'updateAuthorizationState', authorization_state: correo() });
    expect(session.stateSnapshot().auth).toBe('email');
    expect(snapshotJava).toContain('AuthorizationStateWaitEmailAddress?"email"');
  });

  it('el código de correo trae la máscara y el largo que Android pone en el fotograma', () => {
    const { session, sombra } = sesionDeAcceso('email');
    sombra.onUpdate({ _: 'updateAuthorizationState', authorization_state: codigoCorreo() });
    const estado = session.stateSnapshot();
    expect(estado.auth).toBe('emailCode');
    expect(estado.authEmailPattern).toBe('r*_@d***.com');
    expect(estado.authCodeLength).toBe(6);
    expect(snapshotJava).toContain('data.put("authEmailPattern",info.emailAddressPattern==null?"":info.emailAddressPattern).put("authCodeLength",info.length)');
  });

  it('sin `code_info`, o sin máscara, el paso sigue siendo código de correo', () => {
    for (const estado of [codigoCorreo(null), codigoCorreo({ length: 0 }), codigoCorreo({ email_address_pattern: null })]) {
      const { session, sombra } = sesionDeAcceso('email');
      sombra.onUpdate({ _: 'updateAuthorizationState', authorization_state: estado });
      const retrato = session.stateSnapshot();
      expect(retrato.auth).toBe('emailCode');
      expect(retrato.authEmailPattern).toBe('');
      expect(retrato.authCodeLength).toBeUndefined();
    }
  });

  it('al salir del paso se retira la máscara: el formulario equivocado no puede heredarla', () => {
    const { session, sombra } = sesionDeAcceso('email');
    sombra.onUpdate({ _: 'updateAuthorizationState', authorization_state: codigoCorreo() });
    expect(session.stateSnapshot().authEmailPattern).toBe('r*_@d***.com');
    sombra.onUpdate({ _: 'updateAuthorizationState', authorization_state: { _: 'authorizationStateWaitPassword', password_hint: 'El gato', has_recovery_email_address: false, recovery_email_address_pattern: '' } });
    const estado = session.stateSnapshot();
    expect(estado.authEmailPattern).toBeUndefined();
    expect(estado.authCodeLength).toBeUndefined();
    expect(estado.authHint).toBe('El gato');
  });

  /** El invoke del puente va seguido de su `updateAuthorizationState`; sin ese orden `waitForStepChange` esperarían los 6 segundos. */
  function sesionQueCambiaDePaso(paso: string, siguiente: Record<string, unknown>) {
    const { session, sombra, peticiones } = sesionDeAcceso(paso);
    sombra.client!.invoke = vi.fn(async (query: Record<string, unknown>) => {
      peticiones.push(query);
      sombra.onUpdate({ _: 'updateAuthorizationState', authorization_state: siguiente });
      return { _: 'ok' };
    });
    return { session, sombra, peticiones };
  }

  it('el correo se escribe en Telegram con el nombre de argumento que espera TDLib', async () => {
    const { session, peticiones } = sesionQueCambiaDePaso('email', codigoCorreo());
    const auth = await session.loginEmail('Rocio@Domínio.com');
    expect(peticiones).toEqual([{ _: 'setAuthenticationEmailAddress', email_address: 'Rocio@Domínio.com' }]);
    expect(auth.step).toBe('emailCode');
  });

  it('el código de correo viaja envuelto, que es la forma del esquema', async () => {
    const { session, peticiones } = sesionQueCambiaDePaso('emailCode', { _: 'authorizationStateWaitPassword', password_hint: '', has_recovery_email_address: false, recovery_email_address_pattern: '' });
    await session.loginEmailCode('4KD92');
    expect(peticiones).toEqual([{ _: 'checkAuthenticationEmailCode', code: { _: 'emailAddressAuthenticationCode', code: '4KD92' } }]);
    expect(tdSessionJava).toContain('new TdApi.CheckAuthenticationEmailCode(code)');
  });

  it('fuera de su paso, ninguna de las dos credenciales llega a TDLib', async () => {
    const { session: una, peticiones: sinCorreo } = sesionDeAcceso('phone');
    await expect(una.loginEmail('ana@dominio.com')).rejects.toMatchObject({ statusCode: 409 });
    expect(sinCorreo).toEqual([]);
    const { session: otra, peticiones: sinCodigo } = sesionDeAcceso('code');
    await expect(otra.loginEmailCode('45213')).rejects.toMatchObject({ statusCode: 409 });
    expect(sinCodigo).toEqual([]);
  });

  it('el reenvío cubre los dos pasos que esperan un código, igual que el puente', async () => {
    expect(tdSessionJava).toMatch(/if \(!\(authorization instanceof TdApi\.AuthorizationStateWaitCode \|\| authorization instanceof TdApi\.AuthorizationStateWaitEmailCode\)\)/);
    for (const paso of ['code', 'emailCode']) {
      const { session, peticiones } = sesionDeAcceso(paso);
      await session.loginResend();
      expect(peticiones).toEqual([{ _: 'resendAuthenticationCode' }]);
      expect(session.stateSnapshot().notice).toBe(AVISO_REENVIO);
    }
    for (const paso of ['phone', 'email', 'password', 'registration']) {
      const { session, peticiones } = sesionDeAcceso(paso);
      await expect(session.loginResend()).rejects.toMatchObject({ message: fraseTd('Ahora mismo no se puede reenviar') });
      expect(peticiones).toEqual([]);
    }
  });
});

describe('ronda EK · la búsqueda de conversaciones pregunta a Telegram', () => {
  /**
   * La sesión con la lista ya en su sitio: `connection` se pone a mano porque el ternario de
   * `NativeBridge.java:3241-3242` decide con `session.connected()`, y `chats` es lo que TDLib
   * respondería por `chat_ids`. `sinChat` nombra el id cuyo `getChat` falla, que es la fila que
   * `:3247` descarta, y `sinIds` reproduce la respuesta de TDLib que no trae `chat_ids`.
   */
  function sesionDeBusqueda(conexion: string, ids: string[], over: { sinChat?: string; sinIds?: boolean } = {}) {
    const session = new TdlibSession(webConfig, 'hash');
    const sombra = session as unknown as AccesoShadow & { connection: string; chats: Map<string, Record<string, unknown>> };
    const peticiones: Record<string, unknown>[] = [];
    sombra.disposed = false;
    sombra.auth = { enabled: true, active: true, step: 'ready' };
    sombra.connection = conexion;
    sombra.chats = new Map();
    sombra.client = {
      invoke: vi.fn(async (query: Record<string, unknown>) => {
        peticiones.push(query);
        if (query._ === 'getChat') {
          const id = String(query.chat_id);
          if (over.sinChat === id) throw new Error('CHAT_NOT_FOUND');
          return privateChat({ id, title: `Charla ${id}`, type: { _: 'chatTypePrivate', user_id: `9${id}` } });
        }
        if (query._ === 'getUser') {
          return { _: 'user', id: String(query.user_id), type: { _: 'userTypeRegular' }, first_name: 'Ana', last_name: '', username: 'ana', status: { _: 'userStatusOffline', was_online: 0 } };
        }
        return over.sinIds ? { _: 'chats' } : { _: 'chats', chat_ids: ids };
      }),
    };
    return { session, sombra, peticiones };
  }

  const nombres = (peticiones: Record<string, unknown>[]) => peticiones.map(query => String(query._));

  it('`public` va a `searchPublicChats` y no toca las dos queries de cuenta', async () => {
    const { session, peticiones } = sesionDeBusqueda('connected', ['101', '102']);
    const filas = await session.searchChats('  estudio  ', 'public');
    expect(peticiones[0]).toEqual({ _: 'searchPublicChats', query: 'estudio' });
    expect(nombres(peticiones)).not.toContain('searchChatsOnServer');
    expect(nombres(peticiones)).not.toContain('searchChats');
    expect(filas.map(fila => fila.id)).toEqual(['101', '102']);
    expect(filas.map(fila => fila.title)).toEqual(['Charla 101', 'Charla 102']);
  });

  it('`account` pregunta al servidor con conexión y a la caché sin ella', async () => {
    const conRed = sesionDeBusqueda('connected', ['101']);
    await conRed.session.searchChats('ana', 'account');
    expect(conRed.peticiones[0]).toEqual({ _: 'searchChatsOnServer', query: 'ana', limit: 30 });
    const sinRed = sesionDeBusqueda('offline', ['101']);
    await sinRed.session.searchChats('ana', 'account');
    expect(sinRed.peticiones[0]).toEqual({ _: 'searchChats', query: 'ana', limit: 30 });
    for (const estado of ['connecting', 'updating'] as const) {
      const intermedia = sesionDeBusqueda(estado, ['101']);
      await intermedia.session.searchChats('ana', 'account');
      expect(nombres(intermedia.peticiones)[0], estado).toBe('searchChats');
    }
  });

  it('los dos mínimos devuelven vacío sin haber llamado a nadie', async () => {
    for (const [scope, query] of [['public', 'an'], ['public', 'a'], ['account', 'a'], ['account', ''], ['account', '   ']] as const) {
      const { session, peticiones } = sesionDeBusqueda('connected', []);
      expect(await session.searchChats(query, scope), `${scope}/${query}`).toEqual([]);
      expect(peticiones, `${scope}/${query}`).toEqual([]);
    }
    // Justo por encima de los dos mínimos sí se pregunta.
    const { session, peticiones } = sesionDeBusqueda('connected', ['101']);
    await expect(session.searchChats('an', 'account')).resolves.toHaveLength(1);
    expect(nombres(peticiones)).toContain('searchChatsOnServer');
  });

  it('una respuesta sin `chat_ids` sale vacía en lugar de reventar', async () => {
    const { session, peticiones } = sesionDeBusqueda('connected', ['101'], { sinIds: true });
    expect(await session.searchChats('estudio', 'account')).toEqual([]);
    expect(nombres(peticiones)).toEqual(['searchChatsOnServer']);
  });

  it('un ámbito que no es de los dos se niega con la frase del puente', async () => {
    for (const scope of ['público', 'todos', '', 'PUBLIC']) {
      const { session, peticiones } = sesionDeBusqueda('connected', ['101']);
      await expect(session.searchChats('estudio', scope)).rejects.toMatchObject({ statusCode: 400, message: 'Búsqueda no válida.' });
      expect(peticiones, scope).toEqual([]);
    }
  });

  it('sin sesión lista no se pregunta nada', async () => {
    const { session, peticiones } = sesionDeBusqueda('connected', ['101']);
    (session as unknown as AccesoShadow).auth = { enabled: true, active: true, step: 'code' };
    await expect(session.searchChats('estudio', 'account')).rejects.toMatchObject({ statusCode: 409 });
    expect(peticiones).toEqual([]);
  });

  it('treinta filas, ni una más, y la fila que TDLib no tiene se descarta', async () => {
    const treinta = Array.from({ length: 40 }, (_, index) => String(200 + index));
    const { session, peticiones } = sesionDeBusqueda('connected', treinta);
    const filas = await session.searchChats('estudio', 'account');
    expect(filas).toHaveLength(30);
    expect(filas.map(fila => fila.id)).toEqual(treinta.slice(0, 30));
    expect(nombres(peticiones).filter(nombre => nombre === 'getChat')).toHaveLength(30);
    const huérfano = sesionDeBusqueda('connected', ['301', '302', '303'], { sinChat: '302' });
    const restantes = await huérfano.session.searchChats('estudio', 'account');
    expect(restantes.map(fila => fila.id)).toEqual(['301', '303']);
  });

  it('buscar no toca la lista que ve la pantalla', async () => {
    const { session } = sesionDeBusqueda('connected', ['101', '102']);
    expect(session.stateSnapshot().chats).toEqual([]);
    await session.searchChats('estudio', 'account');
    expect(session.stateSnapshot().chats).toEqual([]);
  });
});

/**
 * Ronda EP · la bandeja pinta lo que Telegram avisa.
 *
 * `NativeSnapshot.java:91` escribe `activeStories` en toda fila y `:94` añade `requests` solo cuando hay
 * solicitudes pendientes; los dos números los mueven `TdSession.java:389` y `:417-420`. La pantalla —la misma
 * de Android y de la web— ya los lee (`App.tsx:1298`, `PeerProfile.tsx:86`), pero el gateway no escribía
 * ninguno: el contador de historias y la insignia de la cola estaban escritos y muertos. Aquí se cierra el
 * circuito con los avisos reales de TDLib.
 */
describe('historias activas y solicitudes de ingreso de la fila', () => {
  function enBandeja() {
    const session = new TdlibSession(webConfig, 'hash');
    const sombra = session as unknown as Shadow & { activeStories: Map<string, number> };
    sombra.meId = '9';
    sombra.chats.set('100', privateChat());
    // Como con el teclado: si la fila no está en la bandeja, la sesión no la proyecta y no hay nada que actualizar.
    sombra.store.upsertChat(mapTdChat(privateChat(), '9', lookup()));
    return { session, sombra };
  }

  it('un chat sin avisos sale con cero historias y sin insignia', () => {
    const fila = mapTdChat(privateChat(), '9', lookup());
    expect(fila.web?.activeStories, 'NativeSnapshot.java:91: la clave viaja siempre').toBe(0);
    expect(fila.web, 'NativeSnapshot.java:94: la clave solo existe cuando hay solicitudes').not.toHaveProperty('requests');
  });

  it('el recuento que trae el propio chat se proyecta sin esperar aviso', () => {
    const tres = mapTdChat(privateChat({ pending_join_requests: { _: 'chatJoinRequestsInfo', total_count: 3, user_ids: [7, 8, 9] } }), '9', lookup());
    expect(tres.web?.requests).toBe(3);
    // `JoinRequests.java:18-19` es un `Math.max(0,totalCount)`: un cero o un número imposible no pinta insignia.
    for (const total of [0, -4]) {
      const fila = mapTdChat(privateChat({ pending_join_requests: { _: 'chatJoinRequestsInfo', total_count: total, user_ids: [] } }), '9', lookup());
      expect(fila.web?.requests, String(total)).toBeUndefined();
    }
  });

  it('el aviso de historias llena el cache con el que se pinta la fila', () => {
    const { session, sombra } = enBandeja();
    expect(sombra.activeStories.size, 'TdSession.java:52: la sesión nace sin historias').toBe(0);
    sombra.onUpdate({ _: 'updateChatActiveStories', active_stories: { _: 'chatActiveStories', chat_id: 100, stories: [{ id: 1 }, { id: 2 }] } });
    expect(sombra.activeStories.get('100')).toBe(2);
    expect(session.stateSnapshot().chats[0].activeStories).toBe(2);
    // El aviso trae la lista entera del chat: ver la última historia la deja en cero, no en el número anterior.
    sombra.onUpdate({ _: 'updateChatActiveStories', active_stories: { _: 'chatActiveStories', chat_id: 100, stories: [] } });
    expect(session.stateSnapshot().chats[0].activeStories).toBe(0);
  });

  it('un aviso de otro chat no toca la fila que se está mirando', () => {
    const { session, sombra } = enBandeja();
    sombra.onUpdate({ _: 'updateChatActiveStories', active_stories: { _: 'chatActiveStories', chat_id: 555, stories: [{ id: 1 }] } });
    expect(sombra.activeStories.get('555')).toBe(1);
    expect(session.stateSnapshot().chats[0].activeStories).toBe(0);
  });

  it('el aviso de la cola entra y sale de la fila', () => {
    const { session, sombra } = enBandeja();
    sombra.onUpdate({ _: 'updateChatPendingJoinRequests', chat_id: 100, pending_join_requests: { _: 'chatJoinRequestsInfo', total_count: 5, user_ids: [11] } });
    expect(session.stateSnapshot().chats[0].requests).toBe(5);
    // `TdSession.java:417-420` fusiona en el chat lo que Telegram dice de él; con la lista vacía se retira la insignia.
    sombra.onUpdate({ _: 'updateChatPendingJoinRequests', chat_id: 100 });
    expect(session.stateSnapshot().chats[0]).not.toHaveProperty('requests');
  });

  it('cerrar la sesión tira las historias de la cuenta que se va', async () => {
    const { session, sombra } = enBandeja();
    sombra.onUpdate({ _: 'updateChatActiveStories', active_stories: { _: 'chatActiveStories', chat_id: 100, stories: [{ id: 1 }, { id: 2 }, { id: 3 }] } });
    expect(sombra.activeStories.size).toBe(1);
    await session.dispose({ purge: true });
    // `TdSession.java:340`: el reset del teléfono limpia el cache junto a los chats; el anillo de una cuenta no
    // puede volver a pintarse sobre la fila de la siguiente.
    expect(sombra.activeStories.size).toBe(0);
  });
});

describe('ronda ER · el aviso de envío cambia el borrador por la fila de Telegram', () => {
  function propio(id: number, state: Record<string, unknown> | null) {
    return {
      _: 'message', id: String(id), chat_id: '100', date: 1_700_000_900, is_outgoing: true,
      sender_id: { _: 'messageSenderUser', user_id: '9' },
      ...(state ? { sending_state: state } : {}),
      content: { _: 'messageText', text: { _: 'formattedText', text: 'Hola' } },
    };
  }

  /** La ventana arrancada con el borrador que `sendMessage` dejó, igual que al pulsar «Enviar». */
  function conBorrador() {
    const session = new TdlibSession(webConfig, 'hash');
    const sombra = session as unknown as Shadow & { store: { upsertChat(chat: unknown): void; upsertMessage(message: unknown): void } };
    sombra.meId = '9';
    sombra.users.set('9', { id: 9, first_name: 'Ana', type: { _: 'userTypeRegular' } });
    sombra.chats.set('100', privateChat());
    sombra.store.setActive('100');
    sombra.store.upsertChat(mapTdChat(privateChat(), '9', lookup()));
    sombra.store.upsertMessage(mapTdMessage(propio(500, { _: 'messageSendingStatePending' }), '9', 'Tú', privateChat()));
    const events: Record<string, unknown>[] = [];
    session.subscribe(event => events.push(event as unknown as Record<string, unknown>));
    return { session, sombra, events, filas: () => session.stateSnapshot().messages.map(message => message.id) };
  }

  it('el borrador llega antes que cualquier aviso', () => {
    const { filas } = conBorrador();
    expect(filas()).toEqual(['500']);
  });

  it('el éxito retira el borrador y deja la fila confirmada', async () => {
    const { session, sombra, events, filas } = conBorrador();
    sombra.onUpdate({ _: 'updateMessageSendSucceeded', message: propio(77, null), old_message_id: '500' });
    await sombra.mappingQueue;
    // `TdSession.java:473-475`: primero `window.remove(oldMessageId)` y después `putMessage`.
    expect(events[0]).toMatchObject({ type: 'message', replaces: 500 });
    expect(filas()).toEqual(['77']);
    expect(session.stateSnapshot().chats[0].preview).toBe('Hola');
    expect(session.stateSnapshot().notice, 'un envío confirmado no tiene nada que anunciar').toBe('');
  });

  it('sin identificador antiguo no se borra nada por accidente', async () => {
    const { sombra, events, filas } = conBorrador();
    sombra.onUpdate({ _: 'updateMessageSendSucceeded', message: propio(77, null) });
    await sombra.mappingQueue;
    expect(events[0]).not.toHaveProperty('replaces');
    expect(filas()).toEqual(['77', '500']);
  });

  it('el fracaso deja la fila marcada y avisa con la frase de Android', async () => {
    const { session, sombra, events, filas } = conBorrador();
    sombra.onUpdate({ _: 'updateMessageSendFailed', message: propio(78, { _: 'messageSendingStateFailed' }), old_message_id: '500', error_code: 42, error_message: 'FLOOD_WAIT_5' });
    await sombra.mappingQueue;
    expect(events.map(event => event.type)).toEqual(['message', 'state', 'error', 'state']);
    // `TdSession.java:481`, carácter a carácter: el texto pudo salir de la cuenta aunque el aviso diga lo contrario.
    expect(events[2].message).toBe('Telegram no confirmó un envío. Revisa su estado en el chat antes de volver a enviarlo.');
    expect(filas()).toEqual(['78']);
    expect(session.stateSnapshot().messages[0].status).toBe('failed');
    // La pestaña publicada solo lee fotogramas `state` (`httpPort.ts:148`), así que la frase viaja también en
    // `notice`: es el campo que `App.tsx:515` convierte en aviso. El `state` que cierra la secuencia es el del `emit`.
    expect((events[3] as { state?: { notice?: string } }).state?.notice).toBe('Telegram no confirmó un envío. Revisa su estado en el chat antes de volver a enviarlo.');
  });

  it('un mensaje ajeno no arrastra la llave del borrador', async () => {
    const { sombra, events } = conBorrador();
    sombra.onUpdate({ _: 'updateNewMessage', message: { ...propio(90, null), is_outgoing: false } });
    await sombra.mappingQueue;
    expect(events[0]).toMatchObject({ type: 'message' });
    expect(events[0]).not.toHaveProperty('replaces');
  });
});

/**
 * Ronda ES · dos avisos que Android oye y la web dejaba pasar.
 *
 * `TdSession.java:423-425` guarda en la fila del chat la identidad con la que Telegram deja escribir, y
 * `NativeSnapshot.java:119` la convierte en `senderKind`/`senderId`/`senderName` —el chip que
 * `App.tsx:1294` pinta sobre el campo de texto—. `TdSession.java:406-410` mueve la frontera de lectura del hilo
 * abierto y le quita el divisor a su ventana. Sin el primero el chip no aparece nunca en la web, y sin el segundo
 * la barra del tema se queda gritando no-leídos que otro dispositivo ya leyó.
 */
describe('ronda ES · el remitente elegido y la lectura del tema', () => {
  type Sombra = Shadow & {
    chats: Map<string, Record<string, unknown>>;
    store: { setActive(id: string): void; upsertChat(chat: unknown): void; setTopic(topic: unknown, newest?: number): void };
  };
  /** Un foro: `chatTypeSupergroup` con su tema, que es donde Telegram ofrece elegir identidad. */
  const foro = (overrides: Record<string, unknown> = {}) => privateChat({ type: { _: 'chatTypeSupergroup', supergroup_id: '4' }, title: 'Trabajo', ...overrides });
  const conNombre = (nombre: string): TdChatLookup => ({ ...lookup(), senderName: () => nombre });

  function sesion(chat: Record<string, unknown>) {
    const session = new TdlibSession(webConfig, 'hash');
    const sombra = session as unknown as Sombra;
    sombra.meId = '9';
    sombra.users.set('9', { id: 9, first_name: 'Ana', type: { _: 'userTypeRegular' } });
    sombra.chats.set('100', chat);
    sombra.store.setActive('100');
    sombra.store.upsertChat(mapTdChat(chat, '9', lookup()));
    const events: Record<string, unknown>[] = [];
    session.subscribe(event => events.push(event as unknown as Record<string, unknown>));
    return { session, sombra, events };
  }

  it('la fila lleva la identidad que Telegram dio, y nada si no dio ninguna', () => {
    const mia = mapTdChat(foro({ message_sender_id: { _: 'messageSenderUser', user_id: '9' } }), '9', conNombre('Tú'));
    expect(mia.web).toMatchObject({ senderKind: 'user', senderId: '9', senderName: 'Tú' });
    const canal = mapTdChat(foro({ message_sender_id: { _: 'messageSenderChat', chat_id: '300' } }), '9', conNombre('Notas del equipo'));
    expect(canal.web).toMatchObject({ senderKind: 'chat', senderId: '300', senderName: 'Notas del equipo' });
    expect(mapTdChat(foro(), '9', conNombre('Tú')).web, 'sin identidad no hay chip').not.toHaveProperty('senderKind');
    expect(mapTdChat(foro({ message_sender_id: { _: 'messageSenderOther' } }), '9', conNombre('Telegram')).web, 'la identidad sin nombre no entra en el contrato').not.toHaveProperty('senderKind');
  });

  it('el nombre del chip sale del cache de la sesión, no del aviso', async () => {
    const { session, sombra } = sesion(foro());
    sombra.onUpdate({ _: 'updateChatMessageSender', chat_id: '100', message_sender_id: { _: 'messageSenderChat', chat_id: '300' } });
    // `TdSession.senderName:1317`: un canal que la sesión aún no leyó se llama «Conversación», como en Android.
    expect(session.stateSnapshot().chats[0]).toMatchObject({ senderKind: 'chat', senderId: '300', senderName: 'Conversación' });
    sombra.chats.set('300', privateChat({ id: '300', title: 'Notas del equipo', type: { _: 'chatTypeSupergroup', supergroup_id: '8' } }));
    sombra.onUpdate({ _: 'updateChatMessageSender', chat_id: '100', message_sender_id: { _: 'messageSenderChat', chat_id: '300' } });
    expect(session.stateSnapshot().chats[0].senderName, 'el aviso trae la identidad; el nombre lo pone quien la conoce').toBe('Notas del equipo');
    await sombra.mappingQueue;
  });

  it('el aviso de identidad pinta el chip en el fotograma', async () => {
    const { session, sombra, events } = sesion(foro());
    expect(session.stateSnapshot().chats[0], 'antes del aviso no hay chip').not.toHaveProperty('senderKind');
    sombra.onUpdate({ _: 'updateChatMessageSender', chat_id: '100', message_sender_id: { _: 'messageSenderUser', user_id: '9' } });
    expect(session.stateSnapshot().chats[0]).toMatchObject({ senderKind: 'user', senderId: '9', senderName: 'Tú' });
    expect(events.map(event => event.type), 'la fila se re-mapea y el fotograma sale solo').toContain('state');
    // La segunda pasada, la que va a por el nombre del perfil (`TdSession.java:1315`, el `requestUser` de Android).
    await sombra.mappingQueue;
    expect(session.stateSnapshot().chats[0]).toMatchObject({ senderKind: 'user', senderId: '9' });
  });

  it('un chat que la sesión no cachea no se inventa', () => {
    const { session, sombra, events } = sesion(foro());
    sombra.onUpdate({ _: 'updateChatMessageSender', chat_id: '777', message_sender_id: { _: 'messageSenderChat', chat_id: '300' } });
    expect(events, '`chats.containsKey` de `TdSession.java:425`').toEqual([]);
    expect(session.stateSnapshot().chats[0]).not.toHaveProperty('senderKind');
  });

  it('el aviso de lectura del tema abierto llega a la barra', () => {
    const { session, sombra } = sesion(foro());
    sombra.store.setTopic({ id: 77, name: 'Trabajo', closed: false, readInbox: '40', unread: 3 }, 60);
    expect(session.stateSnapshot().topic).toMatchObject({ readInbox: '40', unread: 3 });
    sombra.onUpdate({ _: 'updateForumTopic', chat_id: '100', forum_topic_id: '77', last_read_inbox_message_id: '60', is_pinned: false });
    expect(session.stateSnapshot().topic, 'leído hasta el último mensaje del hilo').toMatchObject({ readInbox: '60', unread: 0 });
    expect(session.stateSnapshot().topic, 'el `is_pinned` del aviso no tiene proyección en la fila').not.toHaveProperty('pinned');
  });

  it('otro tema no toca la barra del abierto', () => {
    const { session, sombra, events } = sesion(foro());
    sombra.store.setTopic({ id: 77, name: 'Trabajo', closed: false, readInbox: '40', unread: 3 }, 60);
    const antes = events.length;
    sombra.onUpdate({ _: 'updateForumTopic', chat_id: '100', forum_topic_id: '88', last_read_inbox_message_id: '90', is_pinned: true });
    expect(events.length, 'sin cambio no hay fotograma').toBe(antes);
    expect(session.stateSnapshot().topic).toMatchObject({ readInbox: '40', unread: 3 });
  });
});


describe('ronda ET · la marca de quien escribe', () => {
  type SombraET = Shadow & {
    store: { setActive(id: string): void; upsertChat(chat: unknown): void; upsertMessage(message: unknown): void };
  };
  const hoy = 1_800_000_000; // el reloj que se pasa a mano, no el del proceso
  const futuro = 2_000_000_000; // 2033: sigue vivo contra el reloj real
  const vencido = 1_700_000_000; // 2023: caducado contra cualquier reloj
  /** Un usuario de TDLib con la forma que `NativeSnapshot.emojiStatus:51-60` sabe leer. */
  const persona = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
    id: 42, first_name: 'Bruno', type: { _: 'userTypeRegular' }, ...overrides,
  });
  const emoji = (id: unknown, expiration = 0) => ({ expiration_date: expiration, type: { _: 'emojiStatusTypeCustomEmoji', custom_emoji_id: id } });
  const foto = (id: unknown) => ({ small: { id, size: 1_200 } });
  /** Una fila de mensaje escrita por la persona 42, sin autor resuelto: lo estaba la sesión al mapear. */
  const fila = (overrides: Record<string, unknown> = {}) => ({
    _: 'message', id: '61', chat_id: '100', date: 1_700_000_610, is_outgoing: false,
    sender_id: { _: 'messageSenderUser', user_id: '42' },
    content: { _: 'messageText', text: { _: 'formattedText', text: 'Aquí Bruno' } }, ...overrides,
  });

  it('la fila lleva chapa, estado emoji y avatar del remitente', () => {
    const live = mapTdMessage(fila(), '9', 'Bruno', privateChat(), undefined,
      persona({ is_premium: true, emoji_status: emoji('77', futuro), profile_photo: foto(501) }));
    expect(live.web).toMatchObject({
      authorKind: 'user', authorId: '42', senderPremium: true,
      senderEmojiStatus: { customEmojiId: '77', expiration: futuro },
    });
    expect(live.web?.senderPhoto).toMatchObject({ id: 501, kind: 'image', name: 'Foto del remitente' });
  });

  it('sin Premium no hay chapa, y un estado caducado tampoco la pinta', () => {
    const pobre = mapTdMessage(fila(), '9', 'Bruno', privateChat(), undefined, persona({ emoji_status: emoji('77'), profile_photo: foto(501) }));
    expect(pobre.web, 'addPremiumMark:123-124 no escribe nada si la persona no es Premium').not.toHaveProperty('senderPremium');
    expect(pobre.web?.senderPhoto, 'el avatar no depende del Premium').toMatchObject({ id: 501 });
    const caducado = mapTdMessage(fila(), '9', 'Bruno', privateChat(), undefined, persona({ is_premium: true, emoji_status: emoji('77', vencido) }));
    expect(caducado.web).toMatchObject({ senderPremium: true });
    expect(caducado.web, 'NativeSnapshot.emojiStatus:55 descarta el estado vencido').not.toHaveProperty('senderEmojiStatus');
    expect(emojiStatusMark(persona({ is_premium: true, emoji_status: emoji('77', hoy - 10) }), hoy), 'el reloj es el de la sesión').toBeUndefined();
  });

  it('el regalo mejorado aporta su emoji de modelo y lo demas se queda sin chapa', () => {
    const regalo = mapTdMessage(fila(), '9', 'Bruno', privateChat(), undefined,
      persona({ is_premium: true, emoji_status: { expiration_date: 0, type: { _: 'emojiStatusTypeUpgradedGift', model_custom_emoji_id: '91' } } }));
    expect(regalo.web?.senderEmojiStatus, 'NativeSnapshot.emojiStatus:57').toEqual({ customEmojiId: '91', expiration: 0 });
    const otro = mapTdMessage(fila(), '9', 'Bruno', privateChat(), undefined,
      persona({ is_premium: true, emoji_status: { expiration_date: 0, type: { _: 'emojiStatusTypeNone' } } }));
    expect(otro.web, ':58: fuera de las dos clases no hay emoji que pintar').toMatchObject({ senderPremium: true });
    expect(otro.web).not.toHaveProperty('senderEmojiStatus');
  });

  it('cuando el remitente es un canal, el avatar sale del canal', () => {
    const live = mapTdMessage(fila({ sender_id: { _: 'messageSenderChat', chat_id: '300' } }), '9', 'Notas', privateChat(), undefined,
      { id: 300, title: 'Notas del equipo', photo: { small: { id: 611, size: 900 } } });
    expect(live.web?.senderPhoto, 'TdSession.senderPhoto:1318 usa chat.photo.small, con el nombre de :226').toMatchObject({ id: 611, kind: 'image', name: 'Foto del remitente' });
    expect(live.web, 'la chapa de Premium es de una persona, no de un canal').not.toHaveProperty('senderPremium');
  });

  it('la fila temporal no pinta ni chapa ni avatar', () => {
    const live = mapTdMessage(fila({ self_destruct_type: { _: 'selfDestructTypeTimed', ttl: 30 } }), '9', 'Bruno', privateChat(), undefined,
      persona({ is_premium: true, emoji_status: emoji('77'), profile_photo: foto(501) }));
    expect(live.web, 'NativeSnapshot.java:226 lo escribe dentro de if(!temporary)').toEqual({});
  });

  it('la fila del chat privado lleva la chapa de la persona', () => {
    const conPersona = (values: { user?: Record<string, unknown> }): TdChatLookup => lookup(values);
    const premium = mapTdChat(privateChat({ type: { _: 'chatTypePrivate', user_id: '42' } }), '9',
      conPersona({ user: persona({ is_premium: true, emoji_status: emoji('77', futuro) }) }));
    expect(premium.web).toMatchObject({ premium: true, emojiStatus: { customEmojiId: '77', expiration: futuro } });
    const normal = mapTdChat(privateChat({ type: { _: 'chatTypePrivate', user_id: '42' } }), '9', conPersona({ user: persona() }));
    expect(normal.web, 'NativeSnapshot.java:104 solo decora la conversación privada').not.toHaveProperty('premium');
    const grupo = mapTdChat(privateChat({ type: { _: 'chatTypeSupergroup', supergroup_id: '4' }, title: 'Trabajo' }), '9',
      conPersona({ user: persona({ is_premium: true, emoji_status: emoji('77') }) }));
    expect(grupo.web).not.toHaveProperty('premium');
  });

  it('la fila privada dice si la persona está en la agenda', () => {
    // `NativeSnapshot.java:104`: `data.put("isContact",privateUser!=null&&privateUser.isContact)` —el booleano se
    // escribe siempre en un privado, y «sin perfil cacheado» vale `false`, no «ausente»: `PeerProfile.tsx:100` decide
    // con él si ofrece «Añadir a contactos» o «Quitar de contactos».
    const enAgenda = mapTdChat(privateChat({ type: { _: 'chatTypePrivate', user_id: '42' } }), '9', lookup({ user: persona({ is_contact: true }) }));
    expect(enAgenda.web).toMatchObject({ isContact: true });
    const sinPerfil = mapTdChat(privateChat({ type: { _: 'chatTypePrivate', user_id: '42' } }), '9', lookup());
    expect(sinPerfil.web, 'la persona aún no cacheada no está en la agenda, igual que en Android').toMatchObject({ isContact: false });
    const conocida = mapTdChat(privateChat({ type: { _: 'chatTypePrivate', user_id: '42' } }), '9', lookup({ user: persona({ is_mutual_contact: true }) }));
    expect(conocida.web, ':104 mira `isContact`, no el reciproco que usa `SafetySignals.java:86`').toMatchObject({ isContact: false });
    const secreta = mapTdChat(privateChat({ type: { _: 'chatTypeSecret', user_id: '42' } }), '9', lookup({ user: persona({ is_contact: true }) }));
    expect(secreta.web, 'el renglón del puente solo cubre `ChatTypePrivate`').not.toHaveProperty('isContact');
    const canal = mapTdChat(privateChat({ type: { _: 'chatTypeSupergroup', supergroup_id: '4' }, title: 'Trabajo' }), '9',
      lookup({ user: persona({ is_contact: true }) }));
    expect(canal.web).not.toHaveProperty('isContact');
  });

  function sesionET(chat: Record<string, unknown>, mensajes: Record<string, unknown>[] = []) {
    const session = new TdlibSession(webConfig, 'hash');
    const sombra = session as unknown as SombraET;
    sombra.meId = '9';
    sombra.users.set('9', persona({ id: 9, first_name: 'Ana' }));
    sombra.chats.set('100', chat);
    sombra.store.setActive('100');
    sombra.store.upsertChat(mapTdChat(chat, '9', lookup()));
    for (const message of mensajes) sombra.store.upsertMessage(mapTdMessage(message, '9', 'Bruno', chat));
    const events: Record<string, unknown>[] = [];
    session.subscribe(event => events.push(event as unknown as Record<string, unknown>));
    return { session, sombra, events };
  }

  it('el aviso de la persona pinta su chapa en las filas que ya están delante', () => {
    const { session, sombra, events } = sesionET(privateChat({ type: { _: 'chatTypePrivate', user_id: '42' } }), [fila()]);
    const antes = session.stateSnapshot().messages[0];
    expect(antes, 'sin perfil cacheado la fila sale sin chapa, como en Android').not.toHaveProperty('senderPremium');
    sombra.onUpdate({ _: 'updateUser', user: persona({ is_premium: true, emoji_status: emoji('77', futuro), profile_photo: foto(501) }) });
    const despues = session.stateSnapshot().messages[0];
    expect(despues).toMatchObject({ senderPremium: true, senderEmojiStatus: { customEmojiId: '77' } });
    expect(despues.senderPhoto).toMatchObject({ id: 501 });
    expect(events.map(event => event.type), 'TdSession.java:364 emite bandeja e historial').toContain('state');
  });

  it('el chat privado re-mapea su fila con la chapa de la persona', () => {
    const { session, sombra } = sesionET(privateChat({ type: { _: 'chatTypePrivate', user_id: '42' } }));
    expect(session.stateSnapshot().chats[0]).not.toHaveProperty('premium');
    sombra.onUpdate({ _: 'updateUser', user: persona({ is_premium: true, emoji_status: emoji('77') }) });
    expect(session.stateSnapshot().chats[0]).toMatchObject({ premium: true, emojiStatus: { customEmojiId: '77' } });
  });

  it('la agenda se actualiza sola cuando Telegram avisa de la persona', () => {
    // La escritura existe (`contacts.add` / `contacts.remove`, con su negativa de «ya es contacto» en
    // `web-operations.ts:1408`), pero la fila no la sabía reflejar: TDLib responde con `updateUser`, y el re-mapeo
    // que la ronda ET abrió para la chapa es lo que hoy trae también la marca de la agenda.
    const { session, sombra, events } = sesionET(privateChat({ type: { _: 'chatTypePrivate', user_id: '42' } }));
    expect(session.stateSnapshot().chats[0]).toMatchObject({ isContact: false });
    events.length = 0;
    sombra.onUpdate({ _: 'updateUser', user: persona({ is_contact: true }) });
    expect(session.stateSnapshot().chats[0]).toMatchObject({ isContact: true });
    expect(events.map(event => event.type), 'el puente emite bandeja tras el aviso').toContain('state');
    sombra.onUpdate({ _: 'updateUser', user: persona({ is_contact: false }) });
    expect(session.stateSnapshot().chats[0]).toMatchObject({ isContact: false });
  });

  it('la cuenta propia cambia su retrato y la persona sin filas no emite nada', () => {
    const { session, sombra, events } = sesionET(privateChat({ type: { _: 'chatTypePrivate', user_id: '42' } }));
    expect(session.stateSnapshot()).not.toHaveProperty('emojiStatus');
    events.length = 0;
    sombra.onUpdate({ _: 'updateUser', user: persona({ id: 9, first_name: 'Ana', is_premium: true, emoji_status: emoji('88', futuro) }) });
    expect(session.stateSnapshot().emojiStatus, 'NativeSnapshot.java:27-28 sobre la propia cuenta').toEqual({ customEmojiId: '88', expiration: futuro });
    expect(events.map(event => event.type)).toEqual(['state']);
    events.length = 0;
    sombra.onUpdate({ _: 'updateUser', user: persona({ id: 777 }) });
    expect(events, 'nadie la nombró en la ventana: no hay nada que redibujar').toEqual([]);
  });

  it('cuando el Premium se apaga, la chapa se retira de la fila', () => {
    const { session, sombra } = sesionET(privateChat({ type: { _: 'chatTypePrivate', user_id: '42' } }), [fila()]);
    sombra.onUpdate({ _: 'updateUser', user: persona({ is_premium: true, emoji_status: emoji('77'), profile_photo: foto(501) }) });
    expect(session.stateSnapshot().messages[0]).toMatchObject({ senderPremium: true });
    sombra.onUpdate({ _: 'updateUser', user: persona({ is_premium: false }) });
    const tras = session.stateSnapshot().messages[0];
    expect(tras).not.toHaveProperty('senderPremium');
    expect(tras).not.toHaveProperty('senderEmojiStatus');
    expect(tras, 'el avatar se retira con la foto, no con el Premium').not.toHaveProperty('senderPhoto');
  });
});

describe('ronda EU · la fila programada dice su horario', () => {
  const fecha = 1_800_003_600;
  const filaEU = (overrides: Record<string, unknown> = {}) => ({
    _: 'message', id: '9001', chat_id: '100', date: 1_700_000_610, is_outgoing: true,
    sender_id: { _: 'messageSenderUser', user_id: '42' },
    content: { _: 'messageText', text: { _: 'formattedText', text: 'Recordad la revisión' } }, ...overrides,
  });
  const cuatro = ['scheduledAt', 'scheduledRepeat', 'repeatPeriod', 'scheduledOnline'] as const;

  it('la fecha sale en segundos, como la lee la pantalla', () => {
    const live = mapTdMessage(filaEU({ scheduling_state: { _: 'messageSchedulingStateSendAtDate', send_date: fecha, repeat_period: 0 } }), '9', 'Tú', privateChat());
    expect(live.web).toMatchObject({ scheduledAt: fecha });
    // `NativeSnapshot.java:162`: el periodo cero no pinta ni la marca ni la cifra.
    for (const clave of ['scheduledRepeat', 'repeatPeriod', 'scheduledOnline'] as const) expect(live.web, clave).not.toHaveProperty(clave);
  });

  it('el recurrente trae su marca y su periodo, que es lo que esconde los botones', () => {
    const live = mapTdMessage(filaEU({ scheduling_state: { _: 'messageSchedulingStateSendAtDate', send_date: fecha, repeat_period: 86_400 } }), '9', 'Tú', privateChat());
    expect(live.web).toMatchObject({ scheduledAt: fecha, scheduledRepeat: true, repeatPeriod: 86_400 });
    expect(live.web).not.toHaveProperty('scheduledOnline');
  });

  it('«cuando se conecte» no tiene fecha', () => {
    const live = mapTdMessage(filaEU({ scheduling_state: { _: 'messageSchedulingStateSendWhenOnline' } }), '9', 'Tú', privateChat());
    expect(live.web).toMatchObject({ scheduledOnline: true });
    for (const clave of ['scheduledAt', 'scheduledRepeat', 'repeatPeriod'] as const) expect(live.web, clave).not.toHaveProperty(clave);
  });

  it('una fila normal no lleva ninguna de las cuatro', () => {
    const live = mapTdMessage(filaEU(), '9', 'Tú', privateChat());
    for (const clave of cuatro) expect(live.web, clave).not.toHaveProperty(clave);
  });

  it('la fila temporal no pinta horario, igual que no pinta chapa', () => {
    const live = mapTdMessage(filaEU({ self_destruct_in: 30, scheduling_state: { _: 'messageSchedulingStateSendAtDate', send_date: fecha, repeat_period: 86_400 } }), '9', 'Tú', privateChat());
    for (const clave of cuatro) expect(live.web, clave).not.toHaveProperty(clave);
  });
});
