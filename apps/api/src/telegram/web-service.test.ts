import { describe, expect, it } from 'vitest';
import { messageRow } from '@wrgram/telegram';
import { extractContent, mapTdMessage } from './tdlib';
import { SERVICE_TYPES, participants, serviceCaption, serviceInfo, serviceText } from './web-service';

type TdObject = Record<string, unknown>;

/**
 * La ronda EX baja a la web las líneas de servicio de Android (`ServiceMessages.java`). Las aserciones van
 * contra el JSON que devuelve TDLib —descriptores en camelCase con la primera letra en minúscula y campos en
 * `snake_case`—, porque lo que se compara con el teléfono es la proyección: `isService:26` para el conjunto,
 * `info:47-136` para la frase y `dto:34-45` para la ficha que pinta `ServiceMessage.tsx`.
 */

const YO = '9';
const USUARIOS: Record<string, string> = { '7': 'Bruno', '8': 'Camila', '11': 'Dani', '12': 'Elena' };
/** La pareja de `TdSession.senderName:1310-1316`: «Tú» para una misma, nombre cacheado si lo hay, relleno si no. */
const nombre = (sender: TdObject): string => sender?._ === 'messageSenderUser'
  ? (String(sender.user_id) === YO ? 'Tú' : USUARIOS[String(sender.user_id)] ?? 'Usuario de Telegram')
  : sender?._ === 'messageSenderChat' ? 'Canal de Notas' : 'Telegram';

const mensaje = (content: unknown, over: Record<string, unknown> = {}): TdObject => ({
  _: 'message', id: '40', chat_id: '100', date: 1_700_000_000, is_outgoing: false,
  sender_id: { _: 'messageSenderUser', user_id: '7' }, content, ...over,
});
const ficha = (content: unknown, over: Record<string, unknown> = {}) => serviceInfo(mensaje(content, over), YO, nombre);
const frase = (content: unknown, over: Record<string, unknown> = {}) => serviceText(mensaje(content, over), YO, nombre);

/** El `kind` que `ServiceMessages.info` elige para cada uno de los ochenta y seis descriptores. */
const KINDS: Record<string, string> = {
  messageWidget: 'widget',
  messageBasicGroupChatCreate: 'members', messageSupergroupChatCreate: 'members', messageChatChangeTitle: 'title',
  messageChatChangePhoto: 'photo', messageChatDeletePhoto: 'photo', messageChatOwnerLeft: 'members',
  messageChatOwnerChanged: 'members', messageChatHasProtectedContentToggled: 'security',
  messageChatHasProtectedContentDisableRequested: 'security', messageChatAddMembers: 'members',
  messageChatJoinByLink: 'members', messageChatJoinByRequest: 'members', messageChatJoinFromCommunity: 'members',
  messageChatDeleteMember: 'members', messageChatAddedToCommunity: 'community', messageChatRemovedFromCommunity: 'community',
  messageChatUpgradeTo: 'title', messageChatUpgradeFrom: 'title', messagePinMessage: 'pin', messageScreenshotTaken: 'security',
  messageChatSetBackground: 'background', messageChatSetTheme: 'theme', messageChatSetMessageAutoDeleteTime: 'timer',
  messageChatBoost: 'boost', messageForumTopicCreated: 'topic', messageForumTopicEdited: 'topic',
  messageForumTopicIsClosedToggled: 'topic', messageForumTopicIsHiddenToggled: 'topic', messageSuggestProfilePhoto: 'photo',
  messageSuggestBirthdate: 'profile', messageCustomServiceAction: 'system', messageGameScore: 'game',
  messageManagedBotCreated: 'bot', messageBotInvite: 'bot', messagePaymentSuccessful: 'payment', messagePaymentSuccessfulBot: 'payment',
  messagePaymentRefunded: 'payment', messageGiftedPremium: 'gift', messagePremiumGiftCode: 'gift',
  messageGiveawayCreated: 'giveaway', messageGiveaway: 'giveaway', messageGiveawayCompleted: 'giveaway',
  messageGiveawayWinners: 'giveaway', messageGiftedStars: 'gift', messageGiftedGrams: 'gift',
  messageGiveawayPrizeStars: 'giveaway', messageTonWalletTransfer: 'ton', messageTonConnectRequest: 'ton',
  messageUpgradedGift: 'gift', messageRefundedUpgradedGift: 'gift', messageUpgradedGiftPurchaseOffer: 'gift',
  messageUpgradedGiftPurchaseOfferRejected: 'gift', messageUpgradedGiftOnChainPurchaseOffer: 'gift', messagePaidMessagesRefunded: 'payment',
  messagePaidMessagePriceChanged: 'payment', messageDirectMessagePriceChanged: 'payment',
  messageUnpaidMessagesAllowedByLink: 'payment', messageChecklistTasksDone: 'checklist', messageChecklistTasksAdded: 'checklist',
  messageSuggestedPostApprovalFailed: 'post', messageSuggestedPostApproved: 'post', messageSuggestedPostDeclined: 'post',
  messageSuggestedPostPaid: 'post', messageSuggestedPostRefunded: 'post', messageContactRegistered: 'members',
  messageUsersShared: 'contact', messageChatShared: 'contact', messageBotWriteAccessAllowed: 'webapp',
  messageWebAppDataSent: 'webapp', messageWebAppDataReceived: 'webapp', messagePassportDataSent: 'security',
  messagePassportDataReceived: 'security', messageProximityAlertTriggered: 'contact', messageCall: 'call',
  messageGroupCall: 'call', messageVideoChatScheduled: 'call', messageVideoChatStarted: 'call', messageVideoChatEnded: 'call',
  messageInviteVideoChatParticipants: 'call', messagePollOptionAdded: 'poll', messagePollOptionDeleted: 'poll',
  messageExpiredPhoto: 'system', messageExpiredVideo: 'system', messageExpiredVideoNote: 'system', messageExpiredVoiceNote: 'system',
};

describe('el conjunto de servicio', () => {
  it('reconoce los ochenta y seis descriptores de Android, en su orden', () => {
    expect(SERVICE_TYPES).toHaveLength(86);
    expect(new Set(SERVICE_TYPES).size).toBe(86);
    expect(Object.keys(KINDS)).toHaveLength(86);
    expect([...SERVICE_TYPES].sort()).toEqual(Object.keys(KINDS).sort());
  });

  it('nombra cada descriptor con su clase y una frase, sin sesión y sin resolvedor', () => {
    for (const tipo of SERVICE_TYPES) {
      const valor = serviceInfo({ _: 'message', id: '1', chat_id: '9', content: { _: tipo } }, '', undefined);
      expect(valor, tipo).toBeTruthy();
      expect(valor!.kind, tipo).toBe(KINDS[tipo]);
      expect(valor!.text.length, tipo).toBeGreaterThan(0);
    }
  });

  it('deja fuera lo que Android no considera línea de servicio', () => {
    for (const content of [{ _: 'messageText', text: { text: 'Hola' } }, { _: 'messagePhoto' }, { _: 'messageChatClear' }, { _: 'messageChatDraft' }, undefined]) {
      expect(serviceInfo({ _: 'message', content }, YO, nombre)).toBeUndefined();
      expect(serviceText({ _: 'message', content }, YO, nombre)).toBeUndefined();
    }
  });
});

describe('la vida del grupo', () => {
  it('dice el título cuando lo hay y su ausencia cuando no', () => {
    expect(frase({ _: 'messageBasicGroupChatCreate', title: 'Familia' })).toBe('Se creó el grupo «Familia»');
    expect(frase({ _: 'messageBasicGroupChatCreate', title: '   ' })).toBe('Se creó un grupo');
    expect(frase({ _: 'messageSupergroupChatCreate', title: '' })).toBe('Se creó un grupo o canal');
    expect(frase({ _: 'messageChatChangeTitle', title: 'Notas de clase' })).toBe('El título del chat cambió a «Notas de clase»');
    expect(frase({ _: 'messageChatChangeTitle' })).toBe('Se eliminó el título del chat');
    expect(frase({ _: 'messageChatUpgradeFrom', title: 'Grupo viejo' })).toBe('El grupo «Grupo viejo» se convirtió en un supergrupo');
    expect(frase({ _: 'messageChatUpgradeTo' })).toBe('El grupo se convirtió en un supergrupo');
    expect(frase({ _: 'messageChatAddedToCommunity' })).toBe('El chat se añadió a una comunidad');
    expect(frase({ _: 'messageChatRemovedFromCommunity' })).toBe('El chat se eliminó de la comunidad');
    expect(frase({ _: 'messageChatJoinFromCommunity' })).toBe('Bruno se unió al grupo desde una comunidad');
  });

  it('habla en primera persona cuando la cuenta es la que actuó', () => {
    expect(frase({ _: 'messageChatJoinByLink' }, { is_outgoing: true })).toBe('Te uniste al grupo mediante un enlace');
    expect(frase({ _: 'messageChatJoinByRequest' })).toBe('Bruno se unió al grupo mediante una solicitud');
    expect(frase({ _: 'messageContactRegistered' }, { sender_id: { _: 'messageSenderUser', user_id: YO } })).toBe('Te uniste a Telegram');
    expect(frase({ _: 'messagePinMessage', message_id: '77' }, { is_outgoing: true })).toBe('Fijaste un mensaje');
    expect(ficha({ _: 'messagePinMessage', message_id: '77' })).toEqual({ kind: 'pin', text: 'Bruno fijó un mensaje', messageId: '77' });
  });

  it('cuenta a los nuevos sin pasar de tres nombres y avisa de los que quedan fuera', () => {
    expect(frase({ _: 'messageChatAddMembers', member_user_ids: ['8'] })).toBe('Bruno añadió a Camila');
    expect(frase({ _: 'messageChatAddMembers', member_user_ids: ['8', '11'] })).toBe('Bruno añadió a Camila y Dani');
    expect(frase({ _: 'messageChatAddMembers', member_user_ids: ['8', '11', '12'] })).toBe('Bruno añadió a Camila, Dani y Elena');
    expect(frase({ _: 'messageChatAddMembers', member_user_ids: ['8', '11', '12', '13'] })).toBe('Bruno añadió a Camila, Dani, Elena y 1 más');
    expect(frase({ _: 'messageChatAddMembers', member_user_ids: [] })).toBe('Bruno añadió a un miembro');
    expect(frase({ _: 'messageChatAddMembers', member_user_ids: [0] })).toBe('Bruno añadió a un miembro');
    expect(frase({ _: 'messageChatAddMembers', member_user_ids: ['9'] })).toBe('Bruno te añadió al grupo');
    expect(frase({ _: 'messageChatAddMembers', member_user_ids: ['9'] }, { is_outgoing: true })).toBe('Añadiste a Tú');
    expect(frase({ _: 'messageChatAddMembers', member_user_ids: ['8', '99'] })).toBe('Bruno añadió a Camila y Usuario de Telegram');
  });

  it('distingue quién salió: uno mismo, un expulsado o un tercero', () => {
    expect(frase({ _: 'messageChatDeleteMember', user_id: YO })).toBe('Saliste del grupo');
    expect(frase({ _: 'messageChatDeleteMember', user_id: '8' }, { is_outgoing: true })).toBe('Expulsaste a Camila');
    expect(frase({ _: 'messageChatDeleteMember', user_id: '8' })).toBe('Bruno expulsó a Camila');
    expect(frase({ _: 'messageChatOwnerLeft', new_owner_user_id: '8' })).toBe('El propietario salió del chat · el nuevo propietario será Camila');
    expect(frase({ _: 'messageChatOwnerLeft' })).toBe('El propietario salió del chat');
    expect(frase({ _: 'messageChatOwnerChanged', new_owner_user_id: YO })).toBe('Ahora eres el propietario del chat');
    expect(frase({ _: 'messageChatOwnerChanged', new_owner_user_id: '8' })).toBe('Camila es el propietario del chat');
  });

  it('lee la protección de contenido en sus cuatro estados', () => {
    expect(frase({ _: 'messageChatHasProtectedContentToggled', old_has_protected_content: false, new_has_protected_content: true })).toBe('Se activó la protección de contenido del chat');
    expect(frase({ _: 'messageChatHasProtectedContentToggled', old_has_protected_content: true, new_has_protected_content: false })).toBe('Se desactivó la protección de contenido del chat');
    expect(frase({ _: 'messageChatHasProtectedContentToggled', old_has_protected_content: true, new_has_protected_content: true })).toBe('La solicitud para cambiar la protección de contenido fue rechazada');
    expect(frase({ _: 'messageChatHasProtectedContentDisableRequested', is_expired: true })).toBe('La solicitud para desactivar la protección de contenido caducó');
    expect(frase({ _: 'messageChatHasProtectedContentDisableRequested' })).toBe('Se solicitó desactivar la protección de contenido del chat');
    expect(frase({ _: 'messageScreenshotTaken' })).toBe('Se hizo una captura de pantalla');
    expect(frase({ _: 'messagePassportDataSent' })).toBe('Se enviaron datos de Telegram Passport');
    expect(frase({ _: 'messagePassportDataReceived' })).toBe('Se recibieron datos de Telegram Passport');
  });
});

describe('los temas, el fondo y el temporizador', () => {
  it('distingue el tema general del tema nombrado y del cerrado', () => {
    expect(frase({ _: 'messageForumTopicCreated', name: 'Dudas', is_name_implicit: false })).toBe('Se creó el tema «Dudas»');
    expect(frase({ _: 'messageForumTopicCreated', name: 'Dudas', is_name_implicit: true })).toBe('Se creó el tema general');
    expect(frase({ _: 'messageForumTopicCreated' })).toBe('Se creó el tema general');
    expect(frase({ _: 'messageForumTopicEdited', name: 'Dudas rápidas' })).toBe('El tema pasó a llamarse «Dudas rápidas»');
    expect(frase({ _: 'messageForumTopicEdited', name: '  ' })).toBe('Se editó el tema');
    expect(frase({ _: 'messageForumTopicIsClosedToggled', is_closed: true })).toBe('Se cerró el tema');
    expect(frase({ _: 'messageForumTopicIsClosedToggled' })).toBe('Se reabrió el tema');
    expect(frase({ _: 'messageForumTopicIsHiddenToggled', is_hidden: true })).toBe('Se ocultó el tema general');
    expect(frase({ _: 'messageForumTopicIsHiddenToggled' })).toBe('Se mostró el tema general');
  });

  it('pone el nombre del emoji de tema y calla sobre el tema de un regalo', () => {
    expect(frase({ _: 'messageChatSetTheme', theme: { _: 'chatThemeEmoji', name: 'Fuego' } })).toBe('Se cambió el tema del chat a «Fuego»');
    expect(frase({ _: 'messageChatSetTheme', theme: { _: 'chatThemeEmoji', name: '' } })).toBe('Se aplicó el tema de un regalo');
    expect(frase({ _: 'messageChatSetTheme', theme: { _: 'chatThemeGift' } })).toBe('Se aplicó el tema de un regalo');
    expect(frase({ _: 'messageChatSetTheme' })).toBe('Se restableció el tema del chat');
    expect(frase({ _: 'messageChatSetBackground', only_for_self: true })).toBe('Cambiaste el fondo del chat para ti');
    expect(frase({ _: 'messageChatSetBackground', old_background_message_id: '12' })).toBe('Se volvió a usar un fondo anterior');
    expect(frase({ _: 'messageChatSetBackground' })).toBe('Se cambió el fondo del chat');
  });

  it('cambia el temporizador con las tres formas de duración de Android', () => {
    expect(frase({ _: 'messageChatSetMessageAutoDeleteTime' })).toBe('Se desactivó la eliminación automática de mensajes');
    expect(frase({ _: 'messageChatSetMessageAutoDeleteTime', message_auto_delete_time: 45 })).toBe('Los mensajes se eliminan automáticamente después de 45 s');
    expect(frase({ _: 'messageChatSetMessageAutoDeleteTime', message_auto_delete_time: 125 })).toBe('Los mensajes se eliminan automáticamente después de 2 min 5 s');
    expect(frase({ _: 'messageChatSetMessageAutoDeleteTime', message_auto_delete_time: 7_325 })).toBe('Los mensajes se eliminan automáticamente después de 2 h 2 min');
    expect(frase({ _: 'messageChatSetMessageAutoDeleteTime', message_auto_delete_time: -9 })).toBe('Se desactivó la eliminación automática de mensajes'); // el umbral de \`ServiceMessages.java:76\` es «menor o igual que cero».
    expect(frase({ _: 'messageChatSetMessageAutoDeleteTime', message_auto_delete_time: 60, from_user_id: '8' })).toBe('Camila cambió el temporizador · Los mensajes se eliminan automáticamente después de 1 min 0 s');
    expect(frase({ _: 'messageChatSetMessageAutoDeleteTime', message_auto_delete_time: 60, from_user_id: '99' })).toBe('Usuario de Telegram cambió el temporizador · Los mensajes se eliminan automáticamente después de 1 min 0 s'); // \`ServiceMessages.java:76\` antepon el nombre a la frase entera.
    expect(frase({ _: 'messageChatBoost', boost_count: 1 })).toBe('El chat recibió 1 mejora');
    expect(frase({ _: 'messageChatBoost', boost_count: 4 })).toBe('El chat recibió 4 mejoras');
    expect(frase({ _: 'messageChatBoost' })).toBe('El chat alcanzó un nuevo nivel con mejoras');
  });
});

describe('el dinero, las estrellas y las mejoras', () => {
  it('escribe la cantidad como la escribe Java', () => {
    expect(ficha({ _: 'messagePaymentSuccessful', currency: 'EUR', total_amount: 1050, invoice_message_id: '31' }))
      .toEqual({ kind: 'payment', text: 'Pago completado · 10.5 EUR', messageId: '31' });
    expect(frase({ _: 'messagePaymentSuccessful', currency: 'EUR', total_amount: 1000 })).toBe('Pago completado · 10.0 EUR');
    expect(frase({ _: 'messagePaymentSuccessful', currency: 'XTR', total_amount: 250 })).toBe('Pago completado · 250 ⭐');
    expect(frase({ _: 'messagePaymentSuccessful', currency: 'EUR', total_amount: 10, is_recurring: true })).toBe('Pago completado · 0.1 EUR · renovación');
    expect(frase({ _: 'messagePaymentSuccessful', currency: 'EUR', total_amount: 10, is_recurring: true, is_first_recurring: true })).toBe('Pago completado · 0.1 EUR · primera renovación');
    expect(frase({ _: 'messagePaymentSuccessful', currency: 'EUR', total_amount: 10, is_first_recurring: true })).toBe('Pago completado · 0.1 EUR');
    expect(ficha({ _: 'messagePaymentSuccessfulBot', currency: 'EUR', total_amount: 999 })).toEqual({ kind: 'payment', text: 'Pago recibido · 9.99 EUR', currency: 'EUR', amount: 999 });
    expect(ficha({ _: 'messagePaymentRefunded', total_amount: 5 })).toEqual({ kind: 'payment', text: 'Pago reembolsado · 0.05 ', currency: '', amount: 5 });
    expect(frase({ _: 'messagePaidMessagesRefunded', message_count: 1, star_count: '4000' })).toBe('Se reembolsaron 1 mensaje de pago · 4000 ⭐');
    expect(frase({ _: 'messagePaidMessagesRefunded', message_count: 3, star_count: 20 })).toBe('Se reembolsaron 3 mensajes de pago · 20 ⭐');
    expect(frase({ _: 'messagePaidMessagePriceChanged', paid_message_star_count: 0 })).toBe('Se desactivaron los mensajes de pago');
    expect(frase({ _: 'messagePaidMessagePriceChanged', paid_message_star_count: '75' })).toBe('El precio de los mensajes de pago ahora es 75 ⭐');
    expect(frase({ _: 'messageDirectMessagePriceChanged', is_enabled: true, paid_message_star_count: 30 })).toBe('Se habilitaron los mensajes directos · 30 ⭐');
    expect(frase({ _: 'messageDirectMessagePriceChanged', is_enabled: true })).toBe('Se habilitaron los mensajes directos');
    expect(frase({ _: 'messageDirectMessagePriceChanged' })).toBe('Se deshabilitaron los mensajes directos');
    expect(frase({ _: 'messageUnpaidMessagesAllowedByLink' })).toBe('Se permitieron mensajes sin pago mediante enlace');
  });

  it('cuenta los nanogramos de TON y la nota de la transferencia', () => {
    expect(frase({ _: 'messageTonWalletTransfer', amount: 2_500_000_000 })).toBe('Transferencia TON recibida · 2.5 TON');
    expect(frase({ _: 'messageTonWalletTransfer', amount: '1000000000', comment: '  ' })).toBe('Transferencia TON recibida · 1.0 TON');
    expect(frase({ _: 'messageTonWalletTransfer', amount: 5_000_000_000, comment: 'por el café' })).toBe('Transferencia TON recibida · 5.0 TON · por el café');
    expect(frase({ _: 'messageTonConnectRequest', dapp_name: 'Market', state: { _: 'tonConnectRequestStateAccepted' } })).toBe('Se aceptó la solicitud de TON Connect de Market');
    expect(frase({ _: 'messageTonConnectRequest', state: { _: 'tonConnectRequestStateRejected' } })).toBe('Se rechazó la solicitud de TON Connect de una dApp');
    expect(frase({ _: 'messageTonConnectRequest', dapp_name: 'Market' })).toBe('Solicitud de TON Connect de Market');
  });

  it('nombra las mejoras del chat y las opciones de la encuesta', () => {
    expect(frase({ _: 'messageGameScore', score: 4_200, game_message_id: '18' })).toBe('Nueva puntuación del juego: 4200');
    expect(ficha({ _: 'messageGameScore', score: 7, game_message_id: '0' })).toEqual({ kind: 'game', text: 'Nueva puntuación del juego: 7' });
    expect(ficha({ _: 'messagePollOptionAdded', poll_message_id: '21', text: { text: 'Azul' } }))
      .toEqual({ kind: 'poll', text: 'Se añadió una opción a la encuesta · Azul', messageId: '21' });
    expect(frase({ _: 'messagePollOptionDeleted', poll_message_id: '21', text: { text: '  ' } })).toBe('Se eliminó una opción de la encuesta');
    expect(frase({ _: 'messageChecklistTasksAdded', checklist_message_id: '6', tasks: [{ id: 1 }, { id: 2 }] })).toBe('Se añadieron 2 tareas a la lista');
    expect(frase({ _: 'messageChecklistTasksDone', checklist_message_id: '6', marked_as_done_task_ids: [1], marked_as_not_done_task_ids: [2, 3] })).toBe('Se actualizaron 3 tareas de la lista');
    expect(frase({ _: 'messageChecklistTasksDone', checklist_message_id: '6' })).toBe('Se actualizaron 0 tareas de la lista');
  });
});

describe('los regalos y los sorteos', () => {
  it('elige entre las cinco salidas de la línea de regalo', () => {
    expect(frase({ _: 'messageGiftedPremium', gifter_user_id: '8', receiver_user_id: '8', month_count: 1 })).toBe('Camila recibió Telegram Premium · 1 mes');
    expect(frase({ _: 'messageGiftedPremium', gifter_user_id: '8', receiver_user_id: '11', month_count: 3 })).toBe('Camila regaló Telegram Premium a Dani · 3 meses');
    expect(frase({ _: 'messageGiftedPremium', gifter_user_id: YO, receiver_user_id: '8', day_count: 2 })).toBe('Regalaste Telegram Premium a Camila · 2 días');
    expect(frase({ _: 'messageGiftedPremium', gifter_user_id: '8', receiver_user_id: YO })).toBe('Camila te regaló Telegram Premium');
    expect(frase({ _: 'messageGiftedPremium' })).toBe('Se regaló Telegram Premium');
    expect(frase({ _: 'messageGiftedPremium', gifter_user_id: '8', receiver_user_id: '11', day_count: 1 })).toBe('Camila regaló Telegram Premium a Dani · 1 día');
    expect(frase({ _: 'messageGiftedStars', gifter_user_id: '8', receiver_user_id: YO, star_count: '1500' })).toBe('Camila te regaló 1500 ⭐');
    expect(frase({ _: 'messageGiftedGrams', gifter_user_id: '8', receiver_user_id: '11', gram_amount: '5000000000' })).toBe('Camila regaló 5000000000 Grams a Dani');
    expect(frase({ _: 'messagePremiumGiftCode' })).toBe('Se creó un código de regalo de Telegram Premium');
    expect(frase({ _: 'messageGiveawayPrizeStars', star_count: 90, is_unclaimed: true })).toBe('Recibiste 90 ⭐ de un sorteo sin reclamar');
    expect(frase({ _: 'messageGiveawayPrizeStars', star_count: 90 })).toBe('Recibiste 90 ⭐ de un sorteo');
  });

  it('anuncia el sorteo con sus ganadores y su reembolso', () => {
    expect(frase({ _: 'messageGiveawayCreated', star_count: '3000' })).toBe('Se creó un sorteo de 3000 ⭐');
    expect(frase({ _: 'messageGiveawayCreated' })).toBe('Se creó un sorteo');
    expect(frase({ _: 'messageGiveaway', winner_count: 1 })).toBe('Sorteo · 1 ganador');
    expect(frase({ _: 'messageGiveaway', winner_count: 5 })).toBe('Sorteo · 5 ganadores');
    expect(ficha({ _: 'messageGiveawayCompleted', winner_count: 2, unclaimed_prize_count: 1, giveaway_message_id: '14' }))
      .toEqual({ kind: 'giveaway', text: 'El sorteo terminó · 2 ganadores · 1 premio sin reclamar', messageId: '14' });
    expect(frase({ _: 'messageGiveawayCompleted', winner_count: 0 })).toBe('El sorteo terminó · 0 ganadores'); // el plural de \`ServiceMessages.java:94\` solo es singular con uno.
    expect(frase({ _: 'messageGiveawayWinners', winner_count: 3, was_refunded: true })).toBe('El sorteo se canceló y se reembolsó');
    expect(frase({ _: 'messageGiveawayWinners', winner_count: 3, giveaway_message_id: '9' })).toBe('Se eligieron 3 ganadores del sorteo');
    expect(frase({ _: 'messageUpgradedGift', text: { text: 'Un regalo único' } })).toBe('Un regalo único');
    expect(frase({ _: 'messageUpgradedGift', is_private: true, is_saved: true })).toBe('Regalo mejorado · privado · guardado');
    expect(frase({ _: 'messageRefundedUpgradedGift' })).toBe('Se reembolsó un regalo mejorado');
    expect(frase({ _: 'messageUpgradedGiftPurchaseOffer', state: { _: 'giftPurchaseOfferStateAccepted' } })).toBe('Se aceptó una oferta de compra de un regalo');
    expect(frase({ _: 'messageUpgradedGiftPurchaseOffer' })).toBe('Oferta de compra de un regalo');
    expect(frase({ _: 'messageUpgradedGiftPurchaseOffer', state: { _: 'giftPurchaseOfferStateRejected' } })).toBe('Se rechazó una oferta de compra de un regalo');
    expect(ficha({ _: 'messageUpgradedGiftPurchaseOfferRejected', offer_message_id: '55', was_expired: true })).toEqual({ kind: 'gift', text: 'La oferta de compra de un regalo caducó', messageId: '55' });
  });

  it('cuenta las publicaciones sugeridas y su motivo de reembolso', () => {
    expect(frase({ _: 'messageSuggestedPostDeclined', suggested_post_message_id: '70', comment: 'no encaja' })).toBe('Se rechazó la publicación sugerida · no encaja');
    expect(frase({ _: 'messageSuggestedPostApprovalFailed' })).toBe('No se pudo aprobar la publicación sugerida');
    expect(frase({ _: 'messageSuggestedPostPaid', suggested_post_message_id: '71', star_amount: { star_count: 500 } })).toBe('Se pagó la publicación sugerida · 500 ⭐');
    expect(frase({ _: 'messageSuggestedPostPaid', gram_amount: 3_000_000_000 })).toBe('Se pagó la publicación sugerida · 3.0 TON');
    expect(frase({ _: 'messageSuggestedPostPaid', star_amount: { star_count: 0 }, gram_amount: 0 })).toBe('Se pagó la publicación sugerida');
    expect(frase({ _: 'messageSuggestedPostRefunded', reason: { _: 'suggestedPostRefundReasonPostDeleted' } })).toBe('Se reembolsó la publicación sugerida · la publicación se eliminó');
    expect(frase({ _: 'messageSuggestedPostRefunded', reason: { _: 'suggestedPostRefundReasonPaymentRefunded' } })).toBe('Se reembolsó la publicación sugerida · el pago se reembolsó');
    expect(frase({ _: 'messageSuggestedPostRefunded' })).toBe('Se reembolsó la publicación sugerida');
    expect(ficha({ _: 'messageSuggestedPostApproved', suggested_post_message_id: '72', send_date: 1_700_000_400 }))
      .toMatchObject({ kind: 'post', messageId: '72', date: 1_700_000_400 });
  });
});

describe('las llamadas', () => {
  it('dice la duración y el motivo con las cuatro formas de Android', () => {
    expect(ficha({ _: 'messageCall', is_video: true, discard_reason: { _: 'callDiscardReasonMissed' }, duration: 0 }))
      .toEqual({ kind: 'call', text: 'Videollamada perdida', duration: 0 });
    expect(frase({ _: 'messageCall', discard_reason: { _: 'callDiscardReasonDeclined' } })).toBe('Llamada rechazada');
    expect(frase({ _: 'messageCall', discard_reason: { _: 'callDiscardReasonDisconnected' } })).toBe('Llamada interrumpida');
    expect(frase({ _: 'messageCall', duration: 95 })).toBe('Llamada finalizada · 1 min 35 s');
    expect(frase({ _: 'messageCall' })).toBe('Llamada finalizada');
    expect(frase({ _: 'messageVideoChatEnded', duration: 3_660 })).toBe('Videollamada finalizada · 1 h 1 min');
    expect(frase({ _: 'messageVideoChatStarted' })).toBe('Videollamada iniciada');
  });

  it('nombra a los otros participantes sin pasar de tres y sin duplicar «Alguien»', () => {
    expect(participants([])).toBe('');
    expect(participants(['Ana'])).toBe('Ana');
    expect(participants(['Ana', 'Bruno'])).toBe('Ana y Bruno');
    expect(participants(['Ana', 'Bruno', 'Camila'])).toBe('Ana, Bruno y Camila');
    expect(participants(['Ana', 'Bruno', 'Camila', 'Dani'])).toBe('Ana, Bruno y Camila…');
    const llamada = { _: 'messageGroupCall', is_video: false, was_missed: false, is_active: true, other_participant_ids: [{ _: 'messageSenderUser', user_id: '8' }, { _: 'messageSenderUser', user_id: '11' }] };
    expect(frase(llamada)).toBe('Llamada de voz en curso · Otros participantes: Camila y Dani');
    expect(frase({ _: 'messageGroupCall', was_missed: true })).toBe('Llamada de voz perdida'); // sin \`is_video\` el prefijo es el de voz (\`ServiceMessages.java:126\`).
    expect(frase({ _: 'messageGroupCall', is_video: true, was_missed: true })).toBe('Videollamada perdida');
    expect(frase({ _: 'messageGroupCall', duration: 60, other_participant_ids: [{ _: 'messageSenderUser', user_id: '8' }, { _: 'messageSenderUser', user_id: '99' }] })).toBe('Llamada de voz finalizada · 1 min 0 s · Otros participantes: Camila y Usuario de Telegram');
  });

  it('programa la videollamada con la hora corta en español', () => {
    const fichaSobre = ficha({ _: 'messageVideoChatScheduled', start_date: 1_700_000_400 });
    expect(fichaSobre!.text).toMatch(/^Videollamada programada · \d{1,2} nov\., \d{2}:\d{2}$/); // la hora depende del huso de la máquina; la forma, no.
    expect(fichaSobre!.date).toBe(1_700_000_400);
    expect(ficha({ _: 'messageVideoChatScheduled', start_date: 0 })).toEqual({ kind: 'call', text: 'Videollamada programada · ', date: 0 }); // \`ServiceMessages.java:192\` concatena aunque la fecha esté vacía.
  });

  it('dice quién invitó a la videollamada y a quién', () => {
    expect(frase({ _: 'messageInviteVideoChatParticipants', user_ids: [] }, { is_outgoing: true })).toBe('Invitaste a la videollamada');
    expect(frase({ _: 'messageInviteVideoChatParticipants', user_ids: ['8'] }, { is_outgoing: true })).toBe('Invitaste a Camila a la videollamada');
    expect(frase({ _: 'messageInviteVideoChatParticipants', user_ids: ['9'] })).toBe('Bruno te invitó a la videollamada');
    expect(frase({ _: 'messageInviteVideoChatParticipants', user_ids: ['8', '11'] })).toBe('Bruno invitó a Camila y Dani a la videollamada');
    expect(frase({ _: 'messageInviteVideoChatParticipants' })).toBe('Bruno invitó a la videollamada');
    expect(frase({ _: 'messageProximityAlertTriggered', traveler_id: { _: 'messageSenderUser', user_id: '8' }, watcher_id: { _: 'messageSenderChat', chat_id: '3' }, distance: 120 })).toBe('Camila está a 120 m de Canal de Notas');
  });
});

describe('la Mini App y los contactos', () => {
  it('dice de dónde sacó el bot su permiso', () => {
    expect(frase({ _: 'messageBotWriteAccessAllowed', reason: { _: 'botWriteAccessAllowReasonConnectedWebsite' } })).toBe('El bot obtuvo acceso a través de un sitio conectado');
    expect(frase({ _: 'messageBotWriteAccessAllowed', reason: { _: 'botWriteAccessAllowReasonAddedToAttachmentMenu' } })).toBe('El bot se añadió al menú de adjuntar');
    expect(frase({ _: 'messageBotWriteAccessAllowed', reason: { _: 'botWriteAccessAllowReasonLaunchedWebApp' } })).toBe('El bot obtuvo acceso desde una Mini App');
    expect(frase({ _: 'messageBotWriteAccessAllowed' })).toBe('El bot obtuvo permiso para escribirte');
    expect(frase({ _: 'messageWebAppDataSent', button_text: 'Enviar' })).toBe('Se enviaron datos a una Mini App · Enviar');
    expect(frase({ _: 'messageWebAppDataReceived' })).toBe('Se recibieron datos de una Mini App');
    expect(frase({ _: 'messageUsersShared', users: [{}, {}] })).toBe('Se compartieron 2 contactos');
    expect(frase({ _: 'messageUsersShared' })).toBe('Se compartieron 0 contactos');
    expect(frase({ _: 'messageChatShared' })).toBe('Se compartió un chat');
    expect(frase({ _: 'messageManagedBotCreated' })).toBe('Se creó un bot gestionado');
  });

  it('acepta la frase que Telegram escribió por su cuenta', () => {
    expect(frase({ _: 'messageCustomServiceAction', text: 'Se unieron dos chats' })).toBe('Se unieron dos chats');
    expect(frase({ _: 'messageCustomServiceAction', text: '   ' })).toBe('Mensaje de servicio');
    expect(frase({ _: 'messageExpiredVoiceNote' })).toBe('El contenido temporal caducó');
    expect(frase({ _: 'messageExpiredPhoto' })).toBe('El contenido temporal caducó');
    expect(frase({ _: 'messageSuggestBirthdate' })).toBe('Se sugirió una fecha de nacimiento');
  });
});

describe('la ficha que pinta ServiceMessage.tsx', () => {
  const foto = { sizes: [{ type: 's', width: 100, height: 100, photo: { id: 7, local: { is_downloading_completed: true } } }, { type: 'x', width: 800, height: 600, photo: { id: 8, local: { is_downloading_completed: false } } }] };

  it('baja la foto solo en las dos ramas que la traen, con el nombre de Android', () => {
    expect(ficha({ _: 'messageChatChangePhoto', photo: foto })!.photo).toMatchObject({ kind: 'image', name: 'Foto del chat', id: 8 });
    expect(ficha({ _: 'messageSuggestProfilePhoto', photo: foto })!.photo).toMatchObject({ name: 'Foto del chat' });
    expect(ficha({ _: 'messageChatDeletePhoto', photo: foto })!.photo).toBeUndefined();
    expect(ficha({ _: 'messageChatChangePhoto' })!.photo).toBeUndefined();
  });

  it('no inventa el identificador cuando Telegram no lo dio', () => {
    expect(ficha({ _: 'messagePinMessage' })!.messageId).toBeUndefined();
    expect(ficha({ _: 'messagePinMessage', message_id: '0' })!.messageId).toBeUndefined();
    expect(ficha({ _: 'messageGiveawayCompleted', giveaway_message_id: '999999999999' })!.messageId).toBe('999999999999');
  });

  it('recorta la frase a 700 caracteres con la elipsis del puente', () => {
    const larga = frase({ _: 'messageCustomServiceAction', text: 'a'.repeat(900) });
    expect(larga).toHaveLength(900);
    const valor = ficha({ _: 'messageCustomServiceAction', text: 'a'.repeat(900) })!;
    expect(valor.text).toHaveLength(701);
    expect(valor.text.endsWith('a…')).toBe(true);
  });
});

describe('la fila proyectada', () => {
  it('lleva la línea de servicio en su texto, su clase y su clave `web.service`', () => {
    const fila = mapTdMessage(mensaje({ _: 'messageChatAddMembers', member_user_ids: ['8'] }, { sender_id: { _: 'messageSenderUser', user_id: '7' } }), YO, 'Bruno', undefined, undefined, undefined, nombre);
    expect(fila.kind).toBe('service');
    expect(fila.text).toBe('Bruno añadió a Camila');
    expect(fila.web?.service).toEqual({ kind: 'members', text: 'Bruno añadió a Camila' });
    const pareja = messageRow(fila);
    expect(pareja.service).toEqual({ kind: 'members', text: 'Bruno añadió a Camila' });
    expect(pareja.text).toBe('Bruno añadió a Camila');
  });

  it('baja la línea aunque la hoja no sepa el nombre de nadie', () => {
    const fila = mapTdMessage(mensaje({ _: 'messageChatAddMembers', member_user_ids: ['8'] }), YO, 'Bruno');
    expect(fila.text).toBe('Alguien añadió a un usuario'); // los rellenos de \`ServiceMessages.java:63\` con sesión nula.
    expect(fila.web?.service).toEqual({ kind: 'members', text: 'Alguien añadió a un usuario' });
    const tuya = mapTdMessage(mensaje({ _: 'messageChatAddMembers', member_user_ids: [YO] }), YO, 'Bruno');
    expect(tuya.text).toBe('Alguien te añadió al grupo'); // «containsSelf» no necesita saber el nombre de nadie.
  });

  it('no toca una fila temporal ni un mensaje normal', () => {
    const temporal = mapTdMessage(mensaje({ _: 'messageChatAddMembers', member_user_ids: ['8'] }, { self_destruct_type: { _: 'selfDestructTypeTimed', ttl: 30 } }), YO, 'Bruno', undefined, undefined, undefined, nombre);
    expect(temporal.text).toBe('Contenido temporal: ábrelo en el cliente oficial.');
    expect(temporal.web).toEqual({});
    const normal = mapTdMessage(mensaje({ _: 'messageText', text: { text: 'Hola' } }), YO, 'Bruno', undefined, undefined, undefined, nombre);
    expect(normal.text).toBe('Hola');
    expect(normal.web?.service).toBeUndefined();
  });

  it('los cinco brazos que el catálogo no pisa siguen diciendo lo de antes', () => {
    // `extractContent` consulta el catálogo en su `default` (`tdlib.ts:193`), así que `messageCall` y los cuatro
    // caducados conservan la frase que la web usaba desde antes de EX. La fila no: ahí manda `dicho` (`tdlib.ts:341`).
    expect(extractContent({ _: 'messageCall' })).toEqual({ text: 'Llamada de Telegram.', kind: 'service' });
    expect(extractContent({ _: 'messageExpiredPhoto' })).toEqual({ text: 'Foto temporal expirada.', kind: 'temporary' });
    const caducado = mapTdMessage(mensaje({ _: 'messageExpiredPhoto' }), YO, 'Bruno', undefined, undefined, undefined, nombre);
    expect(caducado.text).toBe('El contenido temporal caducó'); // `ServiceMessages.java:133`.
    expect(caducado.kind).toBe('service');
    expect(caducado.web?.service).toEqual({ kind: 'system', text: 'El contenido temporal caducó' });
    const llamada = mapTdMessage(mensaje({ _: 'messageCall', is_video: true, duration: 0, discard_reason: { _: 'callDiscardReasonMissed' } }), YO, 'Bruno', undefined, undefined, undefined, nombre);
    expect(llamada.text).toBe('Videollamada perdida'); // `ServiceMessages.java:125`, con la fila ya convertida en pastilla.
  });
});

describe('la sesión ausente de contentCaption', () => {
  it('degrada los nombres a los rellenos de Android sin sesión', () => {
    expect(serviceCaption({ _: 'messagePinMessage', message_id: '77' })).toBe('Alguien fijó un mensaje');
    expect(serviceCaption({ _: 'messageChatAddMembers', member_user_ids: ['8'] })).toBe('Alguien añadió a un usuario');
    expect(serviceCaption({ _: 'messageChatAddMembers' })).toBe('Alguien añadió a un miembro');
    expect(serviceCaption({ _: 'messageChatJoinByLink' })).toBe('Alguien se unió al grupo mediante un enlace');
    expect(serviceCaption({ _: 'messageChatDeleteMember', user_id: '8' })).toBe('Alguien expulsó a un usuario');
    expect(serviceCaption({ _: 'messageGiftedStars', gifter_user_id: '8', receiver_user_id: '11', star_count: 4 })).toBe('un usuario regaló 4 ⭐ a un usuario');
    expect(serviceCaption({ _: 'messageCall', duration: 30 })).toBe('Llamada finalizada · 30 s');
    expect(serviceCaption(undefined)).toBeUndefined();
    expect(serviceCaption({ _: 'messageText', text: { text: 'Hola' } })).toBeUndefined();
  });
});
