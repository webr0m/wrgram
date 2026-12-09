import { photoMedia, type WebServiceInfo } from '@wrgram/telegram';
import { recorta, type TdValue } from './web-text';

/**
 * Las líneas de servicio de Android proyectadas para la web. `ServiceMessages.java` es el único sitio donde el
 * teléfono traduce los ochenta y tres `messageContent` de sistema a una frase, y la pantalla web ya tenía su
 * mitad desde la ronda CS: `ServiceMessage.tsx` pinta la pastilla con `kind`, `text`, `photo` y el salto a
 * `messageId`, y `App.tsx:1289` la elige antes que la burbuja. Lo que faltaba era el puente: sin estas líneas
 * todo un ciclo de vida de grupo —quién entró, quién expulsó, qué se fijó, qué se pagó, qué se regaló— se leía
 * «Mensaje de servicio de Telegram».
 *
 * Tres adaptaciones, todas por naturaleza del puente y no por comodidad:
 *
 * · Android prueba con `instanceof` sobre sus clases; aquí se compara el descriptor `._` de JSON con la lista de
 *   los ochenta y tres, que es el mismo conjunto (`ServiceMessages.java:26`).
 * · Android resuelve nombres contra su sesión (`TdSession.senderName:1310-1316`); el puente no tiene sesión a
 *   mano dentro de la proyección, así que el nombre llega por el resolvedor que le pasa `mapTdMessage`. Sin
 *   resolvedor se obtiene lo mismo que saca Android con `session == null` —«Alguien», «un usuario», «un
 *   miembro»—, que es exactamente el camino de `NativeSnapshot.contentCaption:480`.
 * · Android formatea la hora corta con `SimpleDateFormat("d MMM, HH:mm", es_ES)`; Node escribe ese mismo patrón
 *   como «5 de mar», así que la tabla de meses va a mano y el resto es aritmética.
 */

/** Los ochenta y tres descriptores que `ServiceMessages.isService:26` reconoce como línea de servicio. */
export const SERVICE_TYPES: readonly string[] = [
  'messageWidget',
  'messageBasicGroupChatCreate', 'messageSupergroupChatCreate', 'messageChatChangeTitle', 'messageChatChangePhoto', 'messageChatDeletePhoto',
  'messageChatOwnerLeft', 'messageChatOwnerChanged', 'messageChatHasProtectedContentToggled', 'messageChatHasProtectedContentDisableRequested',
  'messageChatAddMembers', 'messageChatJoinByLink', 'messageChatJoinByRequest', 'messageChatJoinFromCommunity', 'messageChatDeleteMember',
  'messageChatAddedToCommunity', 'messageChatRemovedFromCommunity', 'messageChatUpgradeTo', 'messageChatUpgradeFrom', 'messagePinMessage',
  'messageScreenshotTaken', 'messageChatSetBackground', 'messageChatSetTheme', 'messageChatSetMessageAutoDeleteTime', 'messageChatBoost',
  'messageForumTopicCreated', 'messageForumTopicEdited', 'messageForumTopicIsClosedToggled', 'messageForumTopicIsHiddenToggled',
  'messageSuggestProfilePhoto', 'messageSuggestBirthdate', 'messageCustomServiceAction', 'messageGameScore', 'messageManagedBotCreated', 'messageBotInvite',
  'messagePaymentSuccessful', 'messagePaymentSuccessfulBot', 'messagePaymentRefunded', 'messageGiftedPremium', 'messagePremiumGiftCode',
  'messageGiveawayCreated', 'messageGiveaway', 'messageGiveawayCompleted', 'messageGiveawayWinners', 'messageGiftedStars', 'messageGiftedGrams',
  'messageGiveawayPrizeStars', 'messageTonWalletTransfer', 'messageTonConnectRequest', 'messageUpgradedGift', 'messageRefundedUpgradedGift',
  'messageUpgradedGiftPurchaseOffer', 'messageUpgradedGiftPurchaseOfferRejected', 'messageUpgradedGiftOnChainPurchaseOffer', 'messagePaidMessagesRefunded', 'messagePaidMessagePriceChanged',
  'messageDirectMessagePriceChanged', 'messageUnpaidMessagesAllowedByLink', 'messageChecklistTasksDone', 'messageChecklistTasksAdded',
  'messageSuggestedPostApprovalFailed', 'messageSuggestedPostApproved', 'messageSuggestedPostDeclined', 'messageSuggestedPostPaid',
  'messageSuggestedPostRefunded', 'messageContactRegistered', 'messageUsersShared', 'messageChatShared', 'messageBotWriteAccessAllowed',
  'messageWebAppDataSent', 'messageWebAppDataReceived', 'messagePassportDataSent', 'messagePassportDataReceived', 'messageProximityAlertTriggered',
  'messageCall', 'messageGroupCall', 'messageVideoChatScheduled', 'messageVideoChatStarted', 'messageVideoChatEnded',
  'messageInviteVideoChatParticipants', 'messagePollOptionAdded', 'messagePollOptionDeleted',
  'messageExpiredPhoto', 'messageExpiredVideo', 'messageExpiredVideoNote', 'messageExpiredVoiceNote',
];

/** El nombre de un remitente, con la misma promesa que `TdSession.senderName:1310`: nunca devuelve vacío. */
export type ServiceNames = (sender: TdValue) => string;

/** Lo que `ServiceMessages.Info:18-23` guarda antes de que `dto:34` lo convierta en JSON. */
interface Nota { kind: string; text: string; extra: Record<string, string | number>; photo?: TdValue }

const num = (value: unknown): number => {
  const parsed = typeof value === 'string' ? Number(value) : value;
  return typeof parsed === 'number' && Number.isFinite(parsed) ? Math.trunc(parsed) : 0;
};
/** Un entero de 64 bits dicho como lo diría Java: `String.valueOf(long)`, sin notación científica. */
const plain = (value: unknown): string => {
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) return value.trim();
  const parsed = num(value);
  return parsed === 0 ? String(num(value)) : String(parsed);
};
/** `String.isBlank()` de Java: nulo o todo espacios. */
const blank = (value: unknown): boolean => typeof value !== 'string' || value.trim() === '';
const size = (value: unknown): number => (Array.isArray(value) ? value.length : 0);

/**
 * `Double.toString` de Java deja siempre un punto en los enteros —`amount/100.0` de `money:196` escribe «10.0»,
 * no «10»— y Node no. Fuera del rango decimal normal el exponente se escribe distinto que en Java; son
 * cantidades de nanogramos imposibles de ver en un chat, y queda dicho en vez de fingido.
 */
const double = (value: number): string => (Number.isInteger(value) && Math.abs(value) < 1e21 ? `${value}.0` : String(value));
const duracion = (seconds: unknown): string => {
  const total = Math.max(0, num(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) return `${hours} h ${minutes} min`;
  if (minutes > 0) return `${minutes} min ${secs} s`;
  return `${secs} s`;
};
/** Los meses cortos que la tabla de Java para `es-ES` escribe con punto, de `SimpleDateFormat:192`. */
const MESES = ['ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.', 'jul.', 'ago.', 'sept.', 'oct.', 'nov.', 'dic.'];
const fecha = (timestamp: unknown): string => {
  const at = num(timestamp);
  if (at <= 0) return '';
  const local = new Date(at * 1000);
  if (Number.isNaN(local.getTime())) return '';
  const two = (value: number) => String(value).padStart(2, '0');
  return `${local.getDate()} ${MESES[local.getMonth()]}, ${two(local.getHours())}:${two(local.getMinutes())}`;
};
const estrellas = (count: unknown): string => `${plain(count)} ⭐`;
const gramos = (nanograms: unknown): string => `${double(num(nanograms) / 1_000_000_000)} TON`;
const dinero = (currency: unknown, amount: unknown): string => {
  const code = typeof currency === 'string' ? currency : '';
  return code === 'XTR' ? estrellas(amount) : `${double(num(amount) / 100)} ${code}`;
};

/**
 * `ServiceMessages.info:47-136`. Entra el mensaje crudo de TDLib —solo hace falta su `content`, y para el resto
 * `is_outgoing`, `sender_id` y el identificador propio— y sale la clase, la frase sin recortar y las cifras
 * sueltas. Devuelve `undefined` para cualquier otro contenido, igual que Android.
 */
function info(message: TdValue, meId: string, names?: ServiceNames): Nota | undefined {
  const c: TdValue = message?.content;
  if (!c || typeof c._ !== 'string' || !SERVICE_TYPES.includes(c._)) return undefined;
  const outgoing = message.is_outgoing === true;
  /** `isSelfUser:139-143`: sin identificador propio solo vale el `is_outgoing`; con él, el remitente de la fila. */
  const selfUser = (other: number): boolean => {
    if (!meId) return outgoing && other === 0;
    if (other > 0 && String(other) === meId) return true;
    return message.sender_id?._ === 'messageSenderUser' && String(message.sender_id.user_id ?? 0) === meId;
  };
  const self = outgoing || selfUser(0);
  /** `nameOfSender:148` y `actor:145`: sin resolvedor caen en «Alguien», que es lo que hace la sesión nula. */
  const actor = (sender: TdValue | undefined): string => (names ? names(sender ?? {}) : 'Alguien');
  /** `nameOf:146-147`: «un usuario» sin sesión; con ella, el nombre resuelto contra el identificador. */
  const nameOf = (id: number): string => (names ? names({ _: 'messageSenderUser', user_id: String(id) }) : 'un usuario');
  /** `contains:144`: una lista sin ids o un identificador cero no contienen nada. */
  const contains = (ids: unknown, value: number): boolean => Array.isArray(ids) && value !== 0 && ids.some(item => num(item) === value);
  /** `names:149-157`: como mucho tres nombres, y la cifra de los que quedan fuera. */
  const nombres = (ids: unknown): string => {
    if (!Array.isArray(ids) || ids.length === 0) return 'un miembro';
    const values: string[] = [];
    let total = 0;
    for (const item of ids) {
      const id = num(item);
      if (id === 0) continue;
      total += 1;
      if (values.length < 3) values.push(nameOf(id));
    }
    if (values.length === 0) return 'un miembro';
    if (total > values.length) return `${values.join(', ')} y ${total - values.length} más`;
    if (values.length === 1) return values[0];
    return `${values.slice(0, -1).join(', ')} y ${values[values.length - 1]}`;
  };
  /** `senderNames:160-165`: los nombres resueltos sin duplicar, porque «Alguien y Alguien» no es información. */
  const senderNames = (senders: unknown): string[] => {
    if (!Array.isArray(senders)) return [];
    const out: string[] = [];
    for (const sender of senders) {
      if (!sender || typeof sender !== 'object') continue;
      const nombre = actor(sender as TdValue);
      if (blank(nombre) || out.includes(nombre)) continue;
      out.push(nombre);
    }
    return out;
  };
  /** `giftLine:179-185`, con sus cinco salidas: el auto-regalo, el regalo sin autor, el recibido, el hecho y el narrado. */
  const giftLine = (gifter: number, receiver: number, gift: string): string => {
    if (gifter > 0 && receiver > 0 && gifter === receiver) return `${nameOf(gifter)} recibió ${gift}`;
    if (gifter === 0) return `Se regaló ${gift}`;
    if (receiver > 0 && meId !== '' && String(receiver) === meId) return `${nameOf(gifter)} te regaló ${gift}`;
    if (meId !== '' && String(gifter) === meId) return `Regalaste ${gift}${receiver > 0 ? ` a ${nameOf(receiver)}` : ''}`;
    return `${nameOf(gifter)} regaló ${gift}${receiver > 0 ? ` a ${nameOf(receiver)}` : ''}`;
  };

  const note = (kind: string, text: string, extra: Record<string, string | number> = {}): Nota => ({ kind, text, extra });
  /** `Info.id:21`: el identificador del mensaje relacionado solo viaja si Telegram dio uno; el cero no señala nada. */
  const id = (kind: string, text: string, messageId: unknown): Nota => {
    const value = num(messageId);
    return note(kind, text, value > 0 ? { messageId: plain(messageId) } : {});
  };

  if (c._ === 'messageWidget') {
    const caption = typeof c.caption?.text === 'string' ? c.caption.text.trim() : '';
    return note('widget', caption ? `${caption} · Widget HTML no compatible.` : 'Widget HTML no compatible.');
  }
  if (c._ === 'messageBasicGroupChatCreate') return note('members', blank(c.title) ? 'Se creó un grupo' : `Se creó el grupo «${c.title}»`);
  if (c._ === 'messageSupergroupChatCreate') return note('members', blank(c.title) ? 'Se creó un grupo o canal' : `Se creó «${c.title}»`);
  if (c._ === 'messageChatChangeTitle') return note('title', blank(c.title) ? 'Se eliminó el título del chat' : `El título del chat cambió a «${c.title}»`);
  if (c._ === 'messageChatChangePhoto') return { ...note('photo', 'Se cambió la foto del chat'), photo: c.photo };
  if (c._ === 'messageChatDeletePhoto') return note('photo', 'Se eliminó la foto del chat');
  if (c._ === 'messageChatOwnerLeft') {
    const next = num(c.new_owner_user_id);
    return note('members', next > 0 ? `El propietario salió del chat · el nuevo propietario será ${nameOf(next)}` : 'El propietario salió del chat');
  }
  if (c._ === 'messageChatOwnerChanged') {
    const next = num(c.new_owner_user_id);
    return note('members', meId !== '' && String(next) === meId ? 'Ahora eres el propietario del chat' : `${nameOf(next)} es el propietario del chat`);
  }
  if (c._ === 'messageChatHasProtectedContentToggled') {
    const old = c.old_has_protected_content === true, now = c.new_has_protected_content === true;
    return note('security', old === now ? 'La solicitud para cambiar la protección de contenido fue rechazada'
      : now ? 'Se activó la protección de contenido del chat' : 'Se desactivó la protección de contenido del chat');
  }
  if (c._ === 'messageChatHasProtectedContentDisableRequested') {
    return note('security', c.is_expired === true ? 'La solicitud para desactivar la protección de contenido caducó' : 'Se solicitó desactivar la protección de contenido del chat');
  }
  if (c._ === 'messageChatAddMembers') {
    const joined = `Añadiste a ${nombres(c.member_user_ids)}`;
    return note('members', self ? joined
      : contains(c.member_user_ids, num(meId)) ? `${actor(message.sender_id)} te añadió al grupo`
        : `${actor(message.sender_id)} añadió a ${nombres(c.member_user_ids)}`);
  }
  if (c._ === 'messageChatJoinByLink') return note('members', self ? 'Te uniste al grupo mediante un enlace' : `${actor(message.sender_id)} se unió al grupo mediante un enlace`);
  if (c._ === 'messageChatJoinByRequest') return note('members', self ? 'Te uniste al grupo mediante una solicitud' : `${actor(message.sender_id)} se unió al grupo mediante una solicitud`);
  if (c._ === 'messageChatJoinFromCommunity') return note('members', self ? 'Te uniste al grupo desde una comunidad' : `${actor(message.sender_id)} se unió al grupo desde una comunidad`);
  if (c._ === 'messageChatDeleteMember') {
    const gone = num(c.user_id);
    return note('members', selfUser(gone) ? 'Saliste del grupo'
      : self ? `Expulsaste a ${nameOf(gone)}` : `${actor(message.sender_id)} expulsó a ${nameOf(gone)}`);
  }
  if (c._ === 'messageChatAddedToCommunity') return note('community', 'El chat se añadió a una comunidad');
  if (c._ === 'messageChatRemovedFromCommunity') return note('community', 'El chat se eliminó de la comunidad');
  if (c._ === 'messageChatUpgradeTo') return note('title', 'El grupo se convirtió en un supergrupo');
  if (c._ === 'messageChatUpgradeFrom') return note('title', blank(c.title) ? 'El grupo se convirtió en un supergrupo' : `El grupo «${c.title}» se convirtió en un supergrupo`);
  if (c._ === 'messagePinMessage') return id('pin', self ? 'Fijaste un mensaje' : `${actor(message.sender_id)} fijó un mensaje`, c.message_id);
  if (c._ === 'messageScreenshotTaken') return note('security', 'Se hizo una captura de pantalla');
  if (c._ === 'messageChatSetBackground') {
    return note('background', c.only_for_self === true ? 'Cambiaste el fondo del chat para ti'
      : num(c.old_background_message_id) > 0 ? 'Se volvió a usar un fondo anterior' : 'Se cambió el fondo del chat');
  }
  if (c._ === 'messageChatSetTheme') {
    const theme: TdValue | undefined = c.theme;
    return note('theme', theme?._ === 'chatThemeEmoji' && !blank(theme.name) ? `Se cambió el tema del chat a «${theme.name}»`
      : theme ? 'Se aplicó el tema de un regalo' : 'Se restableció el tema del chat');
  }
  if (c._ === 'messageChatSetMessageAutoDeleteTime') {
    const ttl = num(c.message_auto_delete_time);
    const timer = ttl <= 0 ? 'Se desactivó la eliminación automática de mensajes' : `Los mensajes se eliminan automáticamente después de ${duracion(ttl)}`;
    const owner = num(c.from_user_id);
    return note('timer', owner > 0 ? `${nameOf(owner)} cambió el temporizador · ${timer}` : timer);
  }
  if (c._ === 'messageChatBoost') {
    const boost = num(c.boost_count);
    return note('boost', boost > 0 ? `El chat recibió ${boost} mejora${boost === 1 ? '' : 's'}` : 'El chat alcanzó un nuevo nivel con mejoras');
  }
  if (c._ === 'messageForumTopicCreated') {
    return note('topic', c.is_name_implicit === true || blank(c.name) ? 'Se creó el tema general' : `Se creó el tema «${c.name}»`);
  }
  if (c._ === 'messageForumTopicEdited') return note('topic', blank(c.name) ? 'Se editó el tema' : `El tema pasó a llamarse «${c.name}»`);
  if (c._ === 'messageForumTopicIsClosedToggled') return note('topic', c.is_closed === true ? 'Se cerró el tema' : 'Se reabrió el tema');
  if (c._ === 'messageForumTopicIsHiddenToggled') return note('topic', c.is_hidden === true ? 'Se ocultó el tema general' : 'Se mostró el tema general');
  if (c._ === 'messageSuggestProfilePhoto') return { ...note('photo', 'Se sugirió una foto de perfil'), photo: c.photo };
  if (c._ === 'messageSuggestBirthdate') return note('profile', 'Se sugirió una fecha de nacimiento');
  if (c._ === 'messageCustomServiceAction') return note('system', blank(c.text) ? 'Mensaje de servicio' : c.text);
  if (c._ === 'messageGameScore') return id('game', `Nueva puntuación del juego: ${num(c.score)}`, c.game_message_id);
  if (c._ === 'messageManagedBotCreated') return note('bot', 'Se creó un bot gestionado');
  if (c._ === 'messageBotInvite') return note('bot', `${nameOf(num(c.inviter_user_id))} invitó a un usuario al chat privado del bot`);
  if (c._ === 'messagePaymentSuccessful') {
    const recurring = c.is_recurring === true ? (c.is_first_recurring === true ? ' · primera renovación' : ' · renovación') : '';
    return id('payment', `Pago completado · ${dinero(c.currency, c.total_amount)}${recurring}`, c.invoice_message_id);
  }
  if (c._ === 'messagePaymentSuccessfulBot') {
    return note('payment', `Pago recibido · ${dinero(c.currency, c.total_amount)}`, { currency: typeof c.currency === 'string' ? c.currency : '', amount: num(c.total_amount) });
  }
  if (c._ === 'messagePaymentRefunded') {
    return note('payment', `Pago reembolsado · ${dinero(c.currency, c.total_amount)}`, { currency: typeof c.currency === 'string' ? c.currency : '', amount: num(c.total_amount) });
  }
  if (c._ === 'messageGiftedPremium') {
    const months = num(c.month_count), days = num(c.day_count);
    return note('gift', `${giftLine(num(c.gifter_user_id), num(c.receiver_user_id), 'Telegram Premium')}${months > 0 ? ` · ${months} ${months === 1 ? 'mes' : 'meses'}` : days > 0 ? ` · ${days} ${days === 1 ? 'día' : 'días'}` : ''}`);
  }
  if (c._ === 'messagePremiumGiftCode') return note('gift', 'Se creó un código de regalo de Telegram Premium');
  if (c._ === 'messageGiveawayCreated') return note('giveaway', num(c.star_count) > 0 ? `Se creó un sorteo de ${estrellas(c.star_count)}` : 'Se creó un sorteo');
  if (c._ === 'messageGiveaway') {
    const winners = num(c.winner_count);
    return note('giveaway', `Sorteo · ${winners} ganador${winners === 1 ? '' : 'es'}`);
  }
  if (c._ === 'messageGiveawayCompleted') {
    const winners = num(c.winner_count), unclaimed = num(c.unclaimed_prize_count);
    return id('giveaway', `El sorteo terminó · ${winners} ganador${winners === 1 ? '' : 'es'}${unclaimed > 0 ? ` · ${unclaimed} premio${unclaimed === 1 ? '' : 's'} sin reclamar` : ''}`, c.giveaway_message_id);
  }
  if (c._ === 'messageGiveawayWinners') {
    const winners = num(c.winner_count);
    return id('giveaway', c.was_refunded === true ? 'El sorteo se canceló y se reembolsó' : `Se eligieron ${winners} ganador${winners === 1 ? '' : 'es'} del sorteo`, c.giveaway_message_id);
  }
  if (c._ === 'messageGiftedStars') return note('gift', giftLine(num(c.gifter_user_id), num(c.receiver_user_id), estrellas(c.star_count)));
  if (c._ === 'messageGiftedGrams') return note('gift', giftLine(num(c.gifter_user_id), num(c.receiver_user_id), `${plain(c.gram_amount)} Grams`));
  if (c._ === 'messageGiveawayPrizeStars') {
    return note('giveaway', c.is_unclaimed === true ? `Recibiste ${estrellas(c.star_count)} de un sorteo sin reclamar` : `Recibiste ${estrellas(c.star_count)} de un sorteo`);
  }
  if (c._ === 'messageTonWalletTransfer') return note('ton', `Transferencia TON recibida · ${gramos(c.amount)}${blank(c.comment) ? '' : ` · ${c.comment}`}`);
  if (c._ === 'messageTonConnectRequest') {
    const app = blank(c.dapp_name) ? 'una dApp' : c.dapp_name;
    const state = c.state?._;
    return note('ton', state === 'tonConnectRequestStateAccepted' ? `Se aceptó la solicitud de TON Connect de ${app}`
      : state === 'tonConnectRequestStateRejected' ? `Se rechazó la solicitud de TON Connect de ${app}` : `Solicitud de TON Connect de ${app}`);
  }
  if (c._ === 'messageUpgradedGift') {
    const written = c.text?.text;
    return note('gift', !blank(written) ? written
      : `Regalo mejorado${c.is_private === true ? ' · privado' : ''}${c.is_saved === true ? ' · guardado' : ''}`);
  }
  if (c._ === 'messageRefundedUpgradedGift') return note('gift', 'Se reembolsó un regalo mejorado');
  if (c._ === 'messageUpgradedGiftPurchaseOffer') {
    const state = c.state?._;
    return note('gift', state === 'giftPurchaseOfferStateAccepted' ? 'Se aceptó una oferta de compra de un regalo'
      : state === 'giftPurchaseOfferStateRejected' ? 'Se rechazó una oferta de compra de un regalo' : 'Oferta de compra de un regalo');
  }
  if (c._ === 'messageUpgradedGiftPurchaseOfferRejected') {
    return id('gift', c.was_expired === true ? 'La oferta de compra de un regalo caducó' : 'Se rechazó la oferta de compra de un regalo', c.offer_message_id);
  }
  if (c._ === 'messageUpgradedGiftOnChainPurchaseOffer') {
    const stateName = typeof c.state?._ === 'string' ? c.state._ : '';
    const state = stateName === 'giftOnChainPurchaseOfferStateAccepted' ? 'aceptada' : stateName === 'giftOnChainPurchaseOfferStateSettled' ? 'en transferencia'
      : stateName === 'giftOnChainPurchaseOfferStateDeclined' ? 'rechazada' : stateName === 'giftOnChainPurchaseOfferStateCanceled' ? 'cancelada'
        : stateName === 'giftOnChainPurchaseOfferStateCanceling' ? 'cancelándose'
          : stateName === 'giftOnChainPurchaseOfferStateExpired' ? 'caducada' : stateName === 'giftOnChainPurchaseOfferStatePending' ? 'pendiente' : 'estado desconocido';
    const expiration = num(c.expiration_date);
    const expirationDate = expiration > 0 ? ` · ${fecha(expiration)}` : '';
    return id('gift', `${c.is_buyer === true ? 'Enviaste' : 'Recibiste'} una oferta on-chain de compra de un regalo · ${gramos(c.gram_amount)} · fee ${num(c.fee_basis_points) / 100}% · ${state}${expirationDate}`, c.offer_message_id);
  }
  if (c._ === 'messagePaidMessagesRefunded') {
    const count = num(c.message_count);
    return note('payment', `Se reembolsaron ${count} mensaje${count === 1 ? '' : 's'} de pago · ${estrellas(c.star_count)}`);
  }
  if (c._ === 'messagePaidMessagePriceChanged') {
    const price = num(c.paid_message_star_count);
    return note('payment', price <= 0 ? 'Se desactivaron los mensajes de pago' : `El precio de los mensajes de pago ahora es ${estrellas(price)}`);
  }
  if (c._ === 'messageDirectMessagePriceChanged') {
    const price = num(c.paid_message_star_count);
    return note('payment', c.is_enabled === true ? `Se habilitaron los mensajes directos${price > 0 ? ` · ${estrellas(price)}` : ''}` : 'Se deshabilitaron los mensajes directos');
  }
  if (c._ === 'messageUnpaidMessagesAllowedByLink') return note('payment', 'Se permitieron mensajes sin pago mediante enlace');
  if (c._ === 'messageChecklistTasksDone') {
    const count = size(c.marked_as_done_task_ids) + size(c.marked_as_not_done_task_ids);
    return id('checklist', `Se actualizaron ${count} tarea${count === 1 ? '' : 's'} de la lista`, c.checklist_message_id);
  }
  if (c._ === 'messageChecklistTasksAdded') {
    const count = size(c.tasks);
    return id('checklist', `Se añadieron ${count} tarea${count === 1 ? '' : 's'} a la lista`, c.checklist_message_id);
  }
  if (c._ === 'messageSuggestedPostApprovalFailed') return id('post', 'No se pudo aprobar la publicación sugerida', c.suggested_post_message_id);
  if (c._ === 'messageSuggestedPostApproved') {
    const sendDate = num(c.send_date);
    return { ...id('post', `Se aprobó la publicación sugerida${sendDate > 0 ? ` · ${fecha(sendDate)}` : ''}`, c.suggested_post_message_id), extra: { messageId: plain(c.suggested_post_message_id), date: sendDate } };
  }
  if (c._ === 'messageSuggestedPostDeclined') return id('post', `Se rechazó la publicación sugerida${blank(c.comment) ? '' : ` · ${c.comment}`}`, c.suggested_post_message_id);
  if (c._ === 'messageSuggestedPostPaid') {
    const paid = num(c.star_amount?.star_count), grams = num(c.gram_amount);
    return id('post', `Se pagó la publicación sugerida${paid > 0 ? ` · ${estrellas(paid)}` : grams > 0 ? ` · ${gramos(grams)}` : ''}`, c.suggested_post_message_id);
  }
  if (c._ === 'messageSuggestedPostRefunded') {
    const reason = c.reason?._;
    return id('post', `Se reembolsó la publicación sugerida${reason === 'suggestedPostRefundReasonPostDeleted' ? ' · la publicación se eliminó' : reason === 'suggestedPostRefundReasonPaymentRefunded' ? ' · el pago se reembolsó' : ''}`, c.suggested_post_message_id);
  }
  if (c._ === 'messageContactRegistered') return note('members', self ? 'Te uniste a Telegram' : `${actor(message.sender_id)} se unió a Telegram`);
  if (c._ === 'messageUsersShared') {
    const count = size(c.users);
    return note('contact', `Se compartieron ${count} contacto${count === 1 ? '' : 's'}`);
  }
  if (c._ === 'messageChatShared') return note('contact', 'Se compartió un chat');
  if (c._ === 'messageBotWriteAccessAllowed') {
    const reason = c.reason?._;
    return note('webapp', reason === 'botWriteAccessAllowReasonConnectedWebsite' ? 'El bot obtuvo acceso a través de un sitio conectado'
      : reason === 'botWriteAccessAllowReasonAddedToAttachmentMenu' ? 'El bot se añadió al menú de adjuntar'
        : reason === 'botWriteAccessAllowReasonLaunchedWebApp' ? 'El bot obtuvo acceso desde una Mini App' : 'El bot obtuvo permiso para escribirte');
  }
  if (c._ === 'messageWebAppDataSent') return note('webapp', `Se enviaron datos a una Mini App${blank(c.button_text) ? '' : ` · ${c.button_text}`}`);
  if (c._ === 'messageWebAppDataReceived') return note('webapp', 'Se recibieron datos de una Mini App');
  if (c._ === 'messagePassportDataSent') return note('security', 'Se enviaron datos de Telegram Passport');
  if (c._ === 'messagePassportDataReceived') return note('security', 'Se recibieron datos de Telegram Passport');
  if (c._ === 'messageProximityAlertTriggered') return note('contact', `${actor(c.traveler_id)} está a ${num(c.distance)} m de ${actor(c.watcher_id)}`);
  if (c._ === 'messageCall') {
    const type = c.is_video === true ? 'Videollamada' : 'Llamada';
    const reason = c.discard_reason?._;
    const text = reason === 'callDiscardReasonMissed' ? `${type} perdida`
      : reason === 'callDiscardReasonDeclined' ? `${type} rechazada`
        : reason === 'callDiscardReasonDisconnected' ? `${type} interrumpida`
          : `${type} finalizada${num(c.duration) > 0 ? ` · ${duracion(c.duration)}` : ''}`;
    return note('call', text, { duration: num(c.duration) });
  }
  if (c._ === 'messageGroupCall') {
    const type = c.is_video === true ? 'Videollamada' : 'Llamada de voz';
    let text = c.was_missed === true ? `${type} perdida` : c.is_active === true ? `${type} en curso`
      : `${type} finalizada${num(c.duration) > 0 ? ` · ${duracion(c.duration)}` : ''}`;
    const otros = participants(senderNames(c.other_participant_ids));
    if (otros) text += ` · Otros participantes: ${otros}`;
    return note('call', text, { duration: num(c.duration) });
  }
  if (c._ === 'messageVideoChatScheduled') return note('call', `Videollamada programada · ${fecha(c.start_date)}`, { date: num(c.start_date) });
  if (c._ === 'messageVideoChatStarted') return note('call', 'Videollamada iniciada');
  if (c._ === 'messageVideoChatEnded') return note('call', `Videollamada finalizada${num(c.duration) > 0 ? ` · ${duracion(c.duration)}` : ''}`, { duration: num(c.duration) });
  if (c._ === 'messageInviteVideoChatParticipants') {
    const ids = Array.isArray(c.user_ids) && c.user_ids.length > 0 ? nombres(c.user_ids) : '';
    const invited = contains(c.user_ids, num(meId));
    const who = actor(message.sender_id);
    return note('call', self ? (ids ? `Invitaste a ${ids} a la videollamada` : 'Invitaste a la videollamada')
      : invited ? `${who} te invitó a la videollamada` : ids ? `${who} invitó a ${ids} a la videollamada` : `${who} invitó a la videollamada`);
  }
  if (c._ === 'messagePollOptionAdded') return id('poll', `Se añadió una opción a la encuesta${blank(c.text?.text) ? '' : ` · ${c.text.text}`}`, c.poll_message_id);
  if (c._ === 'messagePollOptionDeleted') return id('poll', `Se eliminó una opción de la encuesta${blank(c.text?.text) ? '' : ` · ${c.text.text}`}`, c.poll_message_id);
  if (c._ === 'messageExpiredPhoto' || c._ === 'messageExpiredVideo' || c._ === 'messageExpiredVideoNote' || c._ === 'messageExpiredVoiceNote') return note('system', 'El contenido temporal caducó');
  return undefined;
}

/**
 * `participantList:170-177`: tres nombres como mucho y sin cifra de «más». `otherParticipantIds` se documenta
 * como «some other call participants», así que lo que llega no es el censo de la llamada y un número se leería
 * como total; lo que sobra se corta con puntos suspensivos.
 */
export function participants(names: string[]): string {
  if (!Array.isArray(names) || names.length === 0) return '';
  const shown = Math.min(3, names.length);
  if (shown === 1) return names[0];
  const values = names.slice(0, shown);
  const joined = `${values.slice(0, -1).join(', ')} y ${values[values.length - 1]}`;
  return names.length > shown ? `${joined}…` : joined;
}

/** La frase sin recortar, como la devuelve `ServiceMessages.text:29-32`. */
export function serviceText(message: TdValue, meId = '', names?: ServiceNames): string | undefined {
  return info(message, meId, names)?.text;
}

/**
 * `ServiceMessages.dto:34-45`, la ficha que la pantalla pinta. El texto sale recortado a 700 caracteres con la
 * elipsis de `NativeSnapshot.limit:552` —la fila, en cambio, lleva la frase entera, que es lo que hace
 * `caption:483`—, las cifras viajan solo para las ocho claves que Android autoriza, y la foto sale de las dos
 * ramas que traen `ChatPhoto` (`:41`), con el nombre de descarga que Android fija en `:42`.
 */
export function serviceInfo(message: TdValue, meId = '', names?: ServiceNames): WebServiceInfo | undefined {
  const note = info(message, meId, names);
  if (!note) return undefined;
  const cifra = note.extra;
  const value: WebServiceInfo = { kind: note.kind, text: recorta(note.text, 700) };
  if (cifra.messageId !== undefined) value.messageId = String(cifra.messageId);
  if (cifra.currency !== undefined) value.currency = String(cifra.currency);
  for (const key of ['amount', 'date', 'duration', 'count'] as const) if (cifra[key] !== undefined) value[key] = num(cifra[key]);
  for (const key of ['chatId', 'userId'] as const) if (cifra[key] !== undefined) value[key] = String(cifra[key]);
  const photo = note.photo ? photoMedia(note.photo, 'Foto del chat') : undefined;
  if (photo) value.photo = photo;
  return value;
}

/**
 * `NativeSnapshot.contentCaption:480`: la línea de servicio leída solo del contenido, con la sesión ausente.
 * Es lo que puede ofrecer `extractContent`, que nunca ve el mensaje entero; `serviceText` es la versión con
 * nombre y cuenta, la de `caption:483`.
 */
export function serviceCaption(content: TdValue | undefined): string | undefined {
  return info({ content } as TdValue, '', undefined)?.text;
}

