import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import {
  channelCanPublish,closedForumTopicCanSend,messageKey,
  type LiveChat,
  type LiveConnectionState,
  type LiveMessage,
  type Page,
  type TelegramWebAuth,
  type TelegramWebEvent,
  type WebEmojiStatus,
  type WebMedia,
  type WebMessage,
  type WebPoll,
  type WebPollOption,
  type WebState, type WebWallet,
} from '@wrgram/telegram';
import type { TelegramWebConfig } from './config';
import { WebCalls } from './web-calls';
import { telegramUploadLimit } from '@wrgram/telegram'; import { WebPushManager } from './web-push';
import { WebChatStore } from './web-store'; import { executeWebOperation } from './web-operations'; import { fromTdDraft, fromTdEntities } from './web-text'; import { WebImageStore } from './web-images'; import { WebSearchFilterStore } from './web-settings'; import { TelegramCooldowns } from './web-telegram-cooldown'; import { WebAgeStore, ageAccessFile, ageGranted, ageStateOf } from './web-access'; import { WebDownloadStore } from './web-downloads'; import { WebBotStore } from './web-bots'; import { callBotApi, httpsTransport, type BotCaller } from './web-botapi'; import { WebUploadStore } from './web-uploads'; import { safetyNotice } from './web-safety'; import { chatKeyboard, inlineKeyboard, type WebInlineBatch, type WebInlineSelection } from './web-keyboard'; import { chatPhotoMedia, messageMedia, photoMedia, profilePhotoMedia, stickerMedia, messageRow } from '@wrgram/telegram'; import { projectSponsored, supportsSponsored, SPONSORED_UNAVAILABLE, type WebSponsoredReport } from './web-sponsor'; import { messageExtra } from './web-extras'; import { unsentInfo } from './web-unsent'; import { chatSendsExpressions, type CatalogSelection } from './web-catalog'; import { type WebReportFlow } from './web-report'; import { WebCacheStore } from './web-cache'; import type { WebPendingStarPayment } from './web-stars'; import { SECRET_CLOSED, SECRET_WAIT_KEY, secretFingerprint, secretReady, secretStateOf } from './web-secret'; import { qrLoginImage } from './web-qr'; import { citation, citedSource, type CitedOriginal } from './web-quote'; import { richMessage, richSummary } from './web-rich'; import { serviceCaption, serviceInfo, serviceText, type ServiceNames } from './web-service'; import { summaryLine } from './web-summary'; import { threadBadge } from './web-thread'; import { forwardNames, forwardOrigin, type ForwardNames } from './web-forward'; import { linkPreview } from './web-preview'; import { albumIdOf } from './web-album'; import { paidMediaInfo } from './web-paid'; import { giftInfo } from './web-gift'; import { invoiceInfo } from './web-invoice'; import { WebBackgroundSlotStore } from './web-backgrounds'; // la ronda FA baja la chapa de procedencia de un reenvío al fotograma, la FB la tarjeta del eslabón y la FC la del álbum; la FD escribe la ficha de la multimedia de pago y la FE las del regalo y de la factura

type TdObject = Record<string, any>;

interface TdClient {
  invoke(query: Record<string, unknown>): Promise<TdObject>;
  on(event: string, listener: (...args: any[]) => void): unknown;
  off(event: string, listener: (...args: any[]) => void): unknown;
  close(): Promise<void>;
  isClosed(): boolean;
}

interface TdlibModules {
  createClient(options: Record<string, unknown>): TdClient;
}

let modules: Promise<TdlibModules> | null = null;

/** Carga perezosa: sin WRGRAM_TELEGRAM_WEB=1 el proceso ni siquiera abre tdjson. */
async function loadTdlib(): Promise<TdlibModules> {
  if (modules) return modules;
  modules = (async () => {
    const tdl: any = await import('tdl');
    const prebuilt: any = await import('prebuilt-tdlib');
    const configure = tdl.configure ?? tdl.default?.configure;
    const createClient = tdl.createClient ?? tdl.default?.createClient;
    const getTdjson = prebuilt.getTdjson ?? prebuilt.default?.getTdjson;
    if (typeof configure !== 'function' || typeof createClient !== 'function' || typeof getTdjson !== 'function') {
      throw new Error('TDLIB_UNAVAILABLE');
    }
    configure({ tdjson: getTdjson(), verbosityLevel: 0 });
    const setLogMessageCallback = tdl.setLogMessageCallback ?? tdl.default?.setLogMessageCallback;
    if (typeof setLogMessageCallback === 'function') setLogMessageCallback(0, null);
    return { createClient };
  })();
  return modules;
}

export class TelegramGatewayError extends Error {
  constructor(readonly statusCode: number, message: string) {
    super(message);
    this.name = 'TelegramGatewayError';
  }
}

export function idString(value: unknown): string {
  if (typeof value === 'string' && /^-?\d{1,20}$/.test(value)) return value;
  if (typeof value === 'number' && Number.isSafeInteger(value)) return String(value);
  throw new TelegramGatewayError(400, 'Telegram devolvió un identificador no válido.');
}

export function toSafeNumber(value: unknown): number {
  const parsed = typeof value === 'string' ? Number(value) : value;
  if (typeof parsed !== 'number' || !Number.isSafeInteger(parsed)) {
    throw new TelegramGatewayError(400, 'Telegram devolvió un identificador no válido.');
  }
  return parsed;
}

function positiveNumber(value: unknown): number {
  const parsed = typeof value === 'string' ? Number(value) : value;
  return typeof parsed === 'number' && Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
}

/**
 * `NativeSnapshot.emojiStatus:51-60`: la chapa que la persona lleva junto al nombre. Exige que sea Premium
 * (`addPremiumMark:123-124`), que `NativeSnapshot.java:55` no la haya caducado —contra el reloj de la sesión, no
 * contra el del visitante— y que `NativeSnapshot.java:56` sea el emoji propio o `NativeSnapshot.java:57` el modelo
 * del regalo mejorado, por su `model_custom_emoji_id`. Todo lo demás sale `undefined` y la pantalla pinta la
 * estrella: un identificador que Telegram no dio no se inventa.
 */
export function emojiStatusMark(user: TdObject | undefined, now = Math.floor(Date.now() / 1000)): WebEmojiStatus | undefined {
  const status = user?.is_premium === true ? user.emoji_status : undefined;
  if (!status) return undefined;
  const expiration = positiveNumber(status.expiration_date);
  if (expiration && expiration <= now) return undefined;
  const raw = status.type?._ === 'emojiStatusTypeCustomEmoji' ? status.type.custom_emoji_id
    : status.type?._ === 'emojiStatusTypeUpgradedGift' ? status.type.model_custom_emoji_id : undefined;
  if (raw == null || raw === '' || raw === 0 || raw === '0') return undefined;
  return { customEmojiId: idString(raw), expiration };
}

function displayName(user: TdObject | undefined): string {
  if (!user) return '';
  const name = [user.first_name, user.last_name].filter((part) => typeof part === 'string' && part.trim()).join(' ').trim();
  if (name) return name;
  const username = user.usernames?.editable_username ?? user.usernames?.active_usernames?.[0];
  return typeof username === 'string' && username ? username : '';
}

function safeUsername(user: TdObject | undefined): string {
  return displayName(user) || 'Cuenta de Telegram';
}

function verified(user: TdObject | undefined, supergroup: TdObject | undefined): boolean {
  return Boolean(user?.verification_status?.is_verified || supergroup?.verification_status?.is_verified);
}

function formatTime(seconds: number): string {
  const date = new Date(seconds * 1000);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
}
/** Recorte por caracteres UTF-16 y con punto suspensivo, como `NativeSnapshot.java:552`: el puente cierra con `text.substring(0,size)+"…"`, y desde la FE la web no corta en seco. */
function limit(value: string, size: number): string {
  return value.length > size ? `${value.slice(0, size)}…` : value;
}
function previewText(text: string): string {
  const compact = text.replace(/\s+/g, ' ').trim();
  const characters = Array.from(compact);
  return characters.length > 180 ? `${characters.slice(0, 177).join('')}…` : compact;
}

const SERVICE_CONTENT = /^message(?:Chat|BasicGroupChat|SupergroupChat|PinMessage|CustomServiceAction|GameScore|PaymentSuccessful|PaymentRefunded|PaymentSuccessfulBot|GiftedPremium|GiftedStars|Giveaway|PremiumGiftCode|ScreenshotTaken)/;
/** `TdSession.java:486`: el grito de Android cuando el envío no cuaja, carácter a carácter. */
const SEND_FAILED = 'Telegram no confirmó un envío. Revisa su estado en el chat antes de volver a enviarlo.';

/**
 * `TdSession.text` (`TdSession.java:1392-1410`) para lo que esta versión ya enseña: el pie del mensaje cuando lo
 * hay y, si no, el nombre corto con el que Android lo lista. Antes se añadía `[Foto]` debajo del pie y la frase
 * «visualización pendiente en este cliente web» para lo que sí se abre: la lista prometía un hueco que la
 * conversación no tenía.
 */
function shown(label: string, caption?: TdObject): { text: string; kind: LiveMessage['kind'] } {
  const text = (typeof caption?.text === 'string' ? caption.text : typeof caption?.text?.text === 'string' ? caption.text.text : '').trim(); // `FormattedText.text` (`TdApi.java:26433`) es la cadena pelada; la forma anidada sigue valiendo por lo ya cribado.
  return { text: text || label, kind: 'unsupported' };
}
/** Lo que Android pone en la lista cuando el archivo no tiene pie: el nombre real (`TdSession.java:1394`). */
function named(fallback: string, name: unknown, caption?: TdObject): { text: string; kind: LiveMessage['kind'] } {
  const pie = typeof caption?.text === 'string' ? caption.text : typeof caption?.text?.text === 'string' ? caption.text.text : ''; return { text: pie.trim() || String(name ?? '').trim() || fallback, kind: 'unsupported' }; // el pie manda porque `formatted:508` lo entrega antes de que `TdSession.text` mire el nombre del archivo
}

export function extractContent(content: TdObject | undefined): { text: string; kind: LiveMessage['kind'] } {
  if (!content || typeof content._ !== 'string') return { text: 'Contenido no compatible todavía.', kind: 'unsupported' };
  switch (content._) {
    case 'messageText': {
      const text = typeof content.text?.text === 'string' ? content.text.text : '';
      return { text: text || 'Mensaje vacío.', kind: 'text' };
    }
    // Los ocho brazos que la ronda DG proyecta (`contentMedia`, `NativeSnapshot.java:396-405`) se listan con el
    // nombre que usa `TdSession.text` (`TdSession.java:1392-1397`): el pie si lo hay y, si no, lo que Android escribe.
    case 'messagePhoto': return shown('Foto', content.caption);
    case 'messageVideo': return shown('Vídeo', content.caption);
    case 'messageAnimation': return shown('GIF', content.caption);
    case 'messageAudio': return shown('Audio', content.caption);
    case 'messageVoiceNote': return { text: 'Nota de voz', kind: 'unsupported' };
    case 'messageVideoNote': return { text: 'Videomensaje', kind: 'unsupported' };
    case 'messageSticker': return named('Sticker', content.sticker?.emoji);
    case 'messageDocument': return named('Documento', content.document?.file_name, content.caption); // `formatted:508`: el pie manda sobre el nombre del archivo
    case 'messageLocation': return { text: summaryLine(content), kind: 'unsupported' }; // `MessageExtras.summary:15`, la palabra suelta con que Android la lista
    case 'messageVenue': return { text: summaryLine(content), kind: 'unsupported' }; // `:17-20`, el nombre del lugar si lo hay
    case 'messageContact': return { text: summaryLine(content), kind: 'unsupported' }; // `:21-24`, con el nombre resuelto como `contactName:137`
    // La tarjeta se pinta con `web.poll`; esta línea es solo lo que se lee en la lista de chats.
    case 'messagePoll': {
      const question = String(content.poll?.question?.text ?? '').trim();
      return { text: question ? `Encuesta · ${limit(question, 160)}` : 'Encuesta', kind: 'unsupported' };
    }
    // La lista se pinta con su tarjeta propia (`web.checklist`); el texto solo sirve para la previsualización del chat.
    case 'messageChecklist': {
      const title = String(content.list?.title?.text ?? '').trim();
      return { text: title ? `Lista de tareas · ${limit(title, 2000)}` : 'Lista de tareas', kind: 'unsupported' };
    }
    case 'messageDice': return { text: summaryLine(content), kind: 'unsupported' }; case 'messageRichMessage': return { text: richSummary(content) || 'Mensaje con formato de Telegram', kind: 'text' }; // `TdSession.java:1399`: la lista de chats se alimenta del resumen del bloque, y la frase del puente cuando el resumen sale vacío. El dado, en cambio, sale por `MessageExtras.summary:26`: su cara y su tirada.
    case 'messageGame': return { text: summaryLine(content), kind: 'unsupported' }; // `:28-31`, con el texto del juego delante como `formatted:511`
    case 'messageInvoice': return { text: summaryLine(content), kind: 'unsupported' }; // `TdSession.text:1406`: «Solicitud de pago», no una factura que aquí no se pide
    case 'messageCall': return { text: 'Llamada de Telegram.', kind: 'service' };
    case 'messageExpiredPhoto': return { text: 'Foto temporal expirada.', kind: 'temporary' };
    case 'messageExpiredVideo': return { text: 'Vídeo temporal expirado.', kind: 'temporary' };
    case 'messageExpiredVideoNote': return { text: 'Vídeo circular temporal expirado.', kind: 'temporary' };
    case 'messageExpiredVoiceNote': return { text: 'Nota de voz temporal expirada.', kind: 'temporary' };
    case 'messageUnsupported': return { text: summaryLine(content), kind: 'unsupported' }; case 'messageStory': case 'messageLiveLocation': case 'messageAnimatedEmoji': case 'messageStakeDice': case 'messageGift': return { text: summaryLine(content), kind: 'unsupported' }; case 'messagePaidMedia': return shown('Multimedia de pago', content.caption); // Los cinco que `MessageExtras.summary:16-33` y `caption:487` nombran y el catálogo no conocía; la multimedia de pago, con su pie delante como `formatted:510`.
    default:
      { const linea = serviceCaption(content); if (linea || SERVICE_CONTENT.test(content._)) return { text: linea ?? 'Mensaje de servicio de Telegram.', kind: 'service' }; } // la frase de `NativeSnapshot.contentCaption:480`, leída sin sesión, y para lo que Android tampoco nombra el paraguas de siempre
      return { text: 'Contenido no compatible todavía.', kind: 'unsupported' };
  }
}

/**
 * `MessageChecklist` proyectada para la tarjeta de la interfaz. Es copia de `NativeSnapshot.java:183`:
 * una tarea está hecha cuando Telegram dice quién la completó, y los permisos los anuncia TDLib, no se deducen.
 */
function checklistInfo(content: TdObject | undefined) {
  const list = content?._ === 'messageChecklist' ? content.list : undefined;
  if (!list) return undefined;
  return {
    title: limit(String(list.title?.text ?? ''), 2000),
    othersCanAdd: list.others_can_add_tasks === true,
    othersCanMark: list.others_can_mark_tasks_as_done === true,
    canAdd: list.can_add_tasks === true,
    canMark: list.can_mark_tasks_as_done === true,
    tasks: (Array.isArray(list.tasks) ? list.tasks : []).map((task: TdObject) => ({
      id: Number(task.id) || 0, text: limit(String(task.text?.text ?? ''), 2000), done: Boolean(task.completed_by),
    })),
  };
}

/** `PollVoteRestrictionReason` de Android reducido a la frase que la tarjeta ya enseña. */
function pollRestriction(reason: TdObject): string {
  if (reason._ === 'pollVoteRestrictionReasonClosed') return 'La encuesta está cerrada.';
  if (reason._ === 'pollVoteRestrictionReasonYetUnsent') return 'La encuesta aún no se ha enviado.';
  if (reason._ === 'pollVoteRestrictionReasonScheduled') return 'La encuesta está programada.';
  if (reason._ === 'pollVoteRestrictionReasonCountryRestricted') return 'Tu país no puede participar en esta encuesta.';
  if (reason._ === 'pollVoteRestrictionReasonMembershipRequired') return 'Debes llevar más de un día en el chat para votar.';
  return 'No puedes votar en esta encuesta.';
}

/**
 * La imagen de una opción. Solo la foto y el sticker se sirven: una opción con vídeo, animación, audio o
 * documento sigue necesitando el reproductor de la aplicación, y anunciarla sin él dejaría un hueco vacío.
 */
function pollOptionMedia(media: TdObject | undefined): WebMedia | undefined {
  if (media?._ === 'pollMediaPhoto') return photoMedia(media.photo, 'Foto de la opción');
  if (media?._ === 'pollMediaSticker') return stickerMedia(media.sticker);
  return undefined;
}

/**
 * `MessagePoll` proyectada para `PollCard`, copia de `NativeSnapshot.java:194`. El orden de las opciones es
 * el que anunció Telegram en `option_order`, y `canStop` es lo que Android deduce: salida propia y abierta.
 */
function pollInfo(content: TdObject | undefined, outgoing: boolean): WebPoll | undefined {
  if (content?._ !== 'messagePoll' || !content.poll) return undefined;
  const poll: TdObject = content.poll;
  const quiz = poll.type?._ === 'pollTypeQuiz';
  const source: TdObject[] = Array.isArray(poll.options) ? poll.options : [];
  const order: TdObject[] = Array.isArray(poll.option_order) && poll.option_order.length ? poll.option_order : [];
  const options: WebPollOption[] = [];
  for (let position = 0; position < source.length; position += 1) {
    // `option_order` dice en cada hueco qué opción va primero; un índice fuera de la lista se ignora.
    let index = order.length && position < order.length ? Number(order[position]) : position;
    if (!Number.isInteger(index) || index < 0 || index >= source.length) index = position;
    const option = source[index];
    if (!option) continue;
    const media = pollOptionMedia(option.media);
    options.push({
      index, text: limit(String(option.text?.text ?? ''), 100), votes: Number(option.voter_count) || 0,
      percentage: Number(option.vote_percentage) || 0, chosen: option.is_chosen === true, choosing: option.is_being_chosen === true,
      ...(media ? { media } : {}),
    });
  }
  const explanation = quiz ? poll.type?.explanation?.text : undefined;
  return {
    question: limit(String(poll.question?.text ?? ''), 300),
    description: limit(String(content.description?.text ?? ''), 600),
    totalVoters: Number(poll.total_voter_count) || 0, anonymous: poll.is_anonymous === true,
    multiple: poll.allows_multiple_answers === true, revoting: poll.allows_revoting === true,
    closed: poll.is_closed === true, canSeeResults: poll.can_see_results === true, canGetVoters: poll.can_get_voters === true,
    canStop: outgoing && poll.is_closed !== true, quiz,
    ...(Number(poll.close_date) > 0 ? { closesAt: Number(poll.close_date) } : {}),
    ...(explanation ? { explanation: limit(String(explanation), 300) } : {}),
    ...(poll.vote_restriction_reason ? { restriction: pollRestriction(poll.vote_restriction_reason) } : {}),
    options,
  };
}

/**
 * `NativeSnapshot.speechDto`: la transcripción que Telegram ya colgó dentro de la nota de voz o del vídeo
 * circular. `recognizeSpeech` no devuelve el texto: llega después, por `updateMessageContent`, y la fila se
 * vuelve a proyectar. Sin resultado todavía no se miente con un estado vacío.
 */
export function speechInfo(result: TdObject | undefined): { state: 'pending' | 'text' | 'error'; partial?: string; text?: string; error?: string } | undefined {
  const kind = typeof result?._ === 'string' ? result._ : '';
  const source = result ?? {};
  if (kind === 'speechRecognitionResultText') return { state: 'text', text: limit(String(source.text ?? ''), 4000) };
  if (kind === 'speechRecognitionResultPending') return { state: 'pending', partial: limit(String(source.partial_text ?? ''), 600) };
  if (kind === 'speechRecognitionResultError') return { state: 'error', error: limit(String(source.error?.message ?? ''), 200) || 'Error de Telegram' };
  return undefined;
}

export function mapTdMessage(message: TdObject, accountId: string, sender: string, chat?: TdObject, cited?: (chatId: string, messageId: string) => CitedOriginal | undefined, author?: TdObject, names?: ServiceNames, origin?: ForwardNames): LiveMessage {  const chatId = idString(message.chat_id);
  const messageId = toSafeNumber(message.id);
  const sentAt = positiveNumber(message.date);
  const editedAt = positiveNumber(message.edit_date);
  const temporal = positiveNumber(message.self_destruct_in) > 0 || Boolean(message.self_destruct_type) || Boolean(message.ephemeral_content);
  const content = temporal
    ? { text: 'Contenido temporal: ábrelo en el cliente oficial.', kind: 'temporary' as const }
    : extractContent(message.content);
  const outgoing = Boolean(message.is_outgoing);
  // `messageTopic` (`TdSession.java:943`): el foro reparte sus mensajes en temas y la fila tiene que decir cuál
  // es el suyo, porque la ventana que se pinta es la del tema abierto.
  const topic = message.topic_id?._ === 'messageTopicForum' ? toSafeNumber(message.topic_id.forum_topic_id) : 0;
  const checklist = checklistInfo(message.content);
  const poll = pollInfo(message.content, outgoing);
  // `MessageExtras.card` necesita el chat para saber si está protegido; sin `chat` la tarjeta se queda sin emitir,
  // igual que Android no dibuja la tarjeta de un chat que no tiene delante.
  const extra = temporal || !chat ? undefined : messageExtra(message, chat);
  const note = temporal ? undefined
    : message.content?._ === 'messageVoiceNote' ? message.content.voice_note
      : message.content?._ === 'messageVideoNote' ? message.content.video_note : undefined;
  const speech = speechInfo(note?.speech_recognition_result);
  // `NativeSnapshot.java:147`: la marca de «sin enviar» viaja con la fila, no en una lista aparte, y solo cuando
  // el mensaje es propio y Telegram todavía no lo dio por bueno (`UnsentMessages.waiting`). Android la pone también
  // en el contenido temporal; aquí viaja dentro de `web`, que es la bolsa que el contenido efímero no proyecta.
  const unsent = unsentInfo(message); const thread = temporal ? undefined : threadBadge(message); const forward = temporal ? undefined : forwardOrigin(message.forward_info, origin); const preview = temporal ? undefined : linkPreview(message, chat); const album = albumIdOf(message); const paid = temporal ? undefined : paidMediaInfo(message.content); const gift = temporal ? undefined : giftInfo(message.content); const invoice = temporal ? undefined : invoiceInfo(message.content); // `NativeSnapshot.java:230`: el contador de comentarios sale del `interactionInfo` que la sesión ya tiene, sin preguntar nada a Telegram (`MessageThread.badge:18-26`). La ficha de la multimedia de pago viaja con la fila, dentro del `if(!temporary)` con que el puente la escribe. Las del regalo (`:182`) y de la factura (`:171`) viajan igual, del mismo bloque del puente.
  // `NativeSnapshot.java:148-151` y `:226`: la fila dice quién la escribió con lo que la pantalla pinta —avatar,
  // chapa de Premium y estado emoji—. Android saca la persona de su cache (`session.user`) y el avatar del canal
  // cuando el remitente es un canal (`TdSession.senderPhoto:1318`); aquí llega ya resuelto en `author`, que la
  // sesión lee del mismo cache. La chapa solo existe si la persona es Premium (`addPremiumMark:123-124`), y ninguna
  // de las claves pinta en una fila temporal: las tres van dentro de `if(!temporary)`, como `:226`. El nombre de
  // descarga es el de `media.register` de `:226` —«Foto del remitente»— para las dos ramas, no el del retrato propio.
  const byUser = message.sender_id?._ === 'messageSenderUser';
  const mark = byUser && author?.is_premium === true ? emojiStatusMark(author) : undefined;
  const avatar = temporal || !author ? undefined
    : byUser ? photoMedia(author.profile_photo, 'Foto del remitente')
      : message.sender_id?._ === 'messageSenderChat' ? photoMedia(author.photo, 'Foto del remitente') : undefined;
  // `NativeSnapshot.java:159-164`: la fila programada dice su fecha, y si Telegram la manda recurrente también su
  // periodo, que es lo que esconde los dos botones del diálogo (`App.tsx:875`). La otra rama es «cuando se conecte»,
  // que no lleva fecha. Como las marcas de la persona, nada de esto pinta en una fila temporal: las cuatro claves
  // salen del `schedulingState` de la fila, del mismo modo que Android lo lee antes de escribir el `data`.
  const dated = !temporal && message.scheduling_state?._ === 'messageSchedulingStateSendAtDate' ? message.scheduling_state : undefined;
  const schedule = dated ? { scheduledAt: Number(dated.send_date) || 0, ...((Number(dated.repeat_period) || 0) > 0 ? { scheduledRepeat: true, repeatPeriod: Number(dated.repeat_period) } : {}) }
    : !temporal && message.scheduling_state?._ === 'messageSchedulingStateSendWhenOnline' ? { scheduledOnline: true } : undefined; const rich = temporal ? undefined : richMessage(message.content); const service = temporal ? undefined : serviceInfo(message, accountId, names); const dicho = service ? serviceText(message, accountId, names) : undefined; // `NativeSnapshot.java:145` escribe `caption(message)` en la fila: la frase entera, sin el recorte a 700 que sufre la pastilla (`ServiceMessages.java:38`), y `:165` baja aparte el objeto `service`.
  return {
    id: messageKey(accountId, chatId, messageId),
    accountId,
    chatId,
    messageId,
    ...(topic ? { topicId: topic } : {}),
    sender: outgoing ? 'Tú' : sender,
    outgoing,
    text: dicho ?? content.text,
    time: formatTime(sentAt),
    sentAt: sentAt * 1000,
    editedAt: editedAt * 1000,
    kind: service ? 'service' as const : content.kind, web: temporal ? {} : { ...(service ? { service } : {}), ...(rich ? { rich } : {}), ...(messageMedia(message) ? { media: messageMedia(message), text: message.content?.caption?.text ?? '' } : {}), ...(topic ? { forumTopicId: topic } : {}), entities: fromTdEntities(message.content?.text ?? message.content?.caption), ...citation(message, cited), ...(message.sender_id?._ === 'messageSenderUser' ? { authorKind: 'user' as const, authorId: String(message.sender_id.user_id ?? 0) } : message.sender_id?._ === 'messageSenderChat' ? { authorKind: 'chat' as const, authorId: String(message.sender_id.chat_id ?? 0) } : {}), status: message.sending_state?._ === 'messageSendingStatePending' ? 'pending' : message.sending_state?._ === 'messageSendingStateFailed' ? 'failed' : outgoing ? 'sent' : '', reactions: (message.interaction_info?.reactions?.reactions ?? []).flatMap((r: TdObject) => r.type?._ === 'reactionTypeEmoji' ? [{ emoji: r.type.emoji, count: r.total_count, chosen: r.is_chosen === true }] : r.type?._ === 'reactionTypeCustomEmoji' ? [{ emoji: '', kind: 'custom' as const, customEmojiId: String(r.type.custom_emoji_id), count: r.total_count, chosen: r.is_chosen === true }] : []), ...(checklist ? { checklist } : {}), ...(poll ? { poll } : {}), ...(note ? { transcribable: true } : {}), ...(speech ? { speech } : {}), ...(message.reply_markup?._ === 'replyMarkupInlineKeyboard' ? { inlineKeyboard: inlineKeyboard(message.reply_markup.rows) } : {}), ...(extra ? { extra } : {}), ...(unsent ? { unsent } : {}), ...(byUser && author?.is_premium === true ? { senderPremium: true, ...(mark ? { senderEmojiStatus: mark } : {}) } : {}), ...(avatar ? { senderPhoto: avatar } : {}), ...(schedule ?? {}), ...(thread ? { thread } : {}), ...(forward ? { forward } : {}), ...(preview ? { preview } : {}), ...(album ? { albumId: album } : {}), ...(paid ? { paidMedia: paid } : {}), ...(gift ? { gift } : {}), ...(invoice ? { invoice } : {}) },
  };
}

export interface TdChatLookup {
  user(id: string): TdObject | undefined;
  supergroup(id: string): TdObject | undefined;
  basicGroup(id: string): TdObject | undefined;
  /** Mensaje del que Telegram dijo que sale el teclado de respuestas del chat, si la sesión ya lo leyó. */
  keyboard?(chatId: string): TdObject | undefined; secret?(id: string): TdObject | undefined; /** `TdSession.java:733`: `secret(chat)` lee del cache de la sesión, nunca pregunta a Telegram por la fila. */ stories?(chatId: string): number; /** `TdSession.java:52`: las historias activas no vienen en el `chat`, las recuerda la sesión del aviso; sin cache la fila sale en cero, igual que `activeStoryCount:156`. */
  /** `TdSession.senderName:1310-1316`: el nombre que Android pinta en el chip del remitente, resuelto contra su cache de usuarios y chats. */ senderName?(sender: TdObject): string;
}

function memberStatus(status: TdObject | undefined): 'member' | 'admin' | 'left' | 'restricted' {
  if (!status || typeof status._ !== 'string') return 'member';
  if (status._ === 'chatMemberStatusCreator') return status.is_member===false?'left':'admin';
  if (status._ === 'chatMemberStatusAdministrator') return 'admin';
  if (status._ === 'chatMemberStatusLeft' || status._ === 'chatMemberStatusBanned') return 'left';
  if (status._ === 'chatMemberStatusRestricted') return status.is_member ? 'restricted' : 'left';
  return 'member';
}

export function mapTdChat(chat: TdObject, accountId: string, lookup: TdChatLookup): LiveChat {
  const type = chat.type ?? {};
  const typeId = String(type._ ?? '');
  const supergroupId = typeId === 'chatTypeSupergroup' ? idString(type.supergroup_id) : '';
  const userId = typeId === 'chatTypePrivate' || typeId === 'chatTypeSecret' ? idString(type.user_id) : '';
  const basicGroupId = typeId === 'chatTypeBasicGroup' ? idString(type.basic_group_id) : '';
  const supergroup = supergroupId ? lookup.supergroup(supergroupId) : undefined;
  const user = userId ? lookup.user(userId) : undefined; const secret = typeId === 'chatTypeSecret' ? lookup.secret?.(String(type.secret_chat_id ?? '')) : undefined;
  const basicGroup = basicGroupId ? lookup.basicGroup(basicGroupId) : undefined;
  const isPrivate = Boolean(userId);
  const isSecret = typeId === 'chatTypeSecret'; const secretOk = secretReady(secret); const secretPrint = isSecret ? secretFingerprint(secret?.key_hash) : '';
  const isSelf = isPrivate && userId === accountId;
  const isChannel = Boolean(type.is_channel || supergroup?.is_channel);
  const kind: LiveChat['kind'] = isPrivate
    ? user?.type?._ === 'userTypeBot' ? 'bot' : 'private'
    : isChannel ? 'channel' : 'group';
  const status = memberStatus(isPrivate ? undefined : supergroup?.status ?? basicGroup?.status);
  const unavailable = Boolean(
    (isSecret && !secret) ||
    (user?.type?._ === 'userTypeDeleted') ||
    (supergroup && !isChannel && status === 'left') ||
    (basicGroup && (!basicGroup.is_active || status === 'left')),
  );
  const forum = Boolean(supergroup?.is_forum);
  const special = Boolean(supergroup?.is_direct_messages_group || supergroup?.is_administered_direct_messages_group || supergroup?.is_broadcast_group);
  const permissions = supergroup && status === 'restricted' ? supergroup.status?.permissions : chat.permissions;
  const canSendPermission = permissions ? Boolean(permissions.can_send_basic_messages) : status !== 'left';
  // `canSend()` no mira `isForum`: en un foro se escribe en el tema abierto, y cuando no hay ninguno el número
  // que viaja es 0, el tema general de `activeTopic`. Los canales conservan su permiso propio `can_post_messages`.
  const canSendText = !unavailable && !special && status !== 'left' && (isSecret ? secretOk : isChannel ? channelCanPublish(supergroup?.status) : status === 'admin' || canSendPermission);
  // `TdSession.canSendExpressions:745-752`, proyectada como la lee `NativeSnapshot.java:103`: la pantalla pinta
  // o esconde la pestaña de stickers y GIF con este dato, así que el puente lo calcula con las dos guardas de
  // Android —el supergrupo manda sobre los permisos por defecto del chat— y no con un criterio propio.
  const canSendExpressions = chatSendsExpressions(chat, supergroup);
  // Los canales usan permiso propio de publicación; los temas cerrados se comprueban sobre el fotograma.
  const readOnlyReason = unavailable ? 'Esta conversación no está disponible para tu cuenta.'
    : isSecret ? (secretOk ? undefined : secretStateOf(secret) === 'pending' ? SECRET_WAIT_KEY : SECRET_CLOSED)
    : special ? 'El envío a conversaciones especiales aún no está disponible.'
    : !canSendText ? isChannel ? 'Telegram no permite publicar en este canal.' : 'Telegram no permite escribir en esta conversación.' : undefined;
  const last = chat.last_message && typeof chat.last_message === 'object' ? chat.last_message : null;
  const lastText = last ? (positiveNumber(last.self_destruct_in) > 0
    ? 'Contenido temporal: ábrelo en el cliente oficial.'
    : serviceText(last, accountId, lookup.senderName) || extractContent(last.content).text) : ''; // `NativeSnapshot.java:483`: la línea de servicio manda sobre el contenido también en la previsualización de la lista
  const lastAt = last ? positiveNumber(last.date) : 0;
  const unread = Number.isSafeInteger(chat.unread_count) && chat.unread_count > 0 ? chat.unread_count : 0;
  const title = isSelf ? 'Mensajes guardados' : (typeof chat.title === 'string' && chat.title.trim()) || safeUsername(user);
  const initials = isSelf ? 'MG' : title.split(/\s+/).slice(0, 2).map((part) => Array.from(part)[0] ?? '').join('').toUpperCase() || 'TG';
  const memberCount = supergroup?.member_count ?? basicGroup?.member_count;
  const members = isSelf ? 'Tu espacio personal en Telegram'
    : kind === 'channel' ? `Canal de Telegram · ${canSendText ? 'con publicación' : 'solo lectura'}`
    : kind === 'group' ? (memberCount ? `${memberCount} miembros` : 'Grupo de Telegram')
    : kind === 'bot' ? 'Bot de Telegram' : 'Conversación privada de Telegram';
  const pinned = Array.isArray(chat.positions) && chat.positions.some((position: TdObject) =>
    position?.list?._ === 'chatListMain' && position.is_pinned === true);
  const notification = chat.notification_settings && typeof chat.notification_settings === 'object' ? chat.notification_settings : {};
  const notice = safetyNotice(chat);
  // Con use_default_mute_for el silencio vive en el alcance por tipo de chat y el corte 1 no lo lee: ese chat sale sin silenciar.
  const muted = notification.use_default_mute_for === true ? false : positiveNumber(notification.mute_for) > 0;
  const archived = Array.isArray(chat.positions) && chat.positions.some((position: TdObject) => position?.list?._ === 'chatListArchive');
  // TDLib entrega el minithumbnail borroso junto al chat: sirve de reserva, pero la clave de la foto
  // tiene que ser la talla real más pequeña (`chatPhoto.sizes`), no el `small` del esquema anterior.
  const photoInfo = chat.photo && typeof chat.photo === 'object' ? chat.photo : null;
  const smallPhoto = photoInfo?.small && typeof photoInfo.small === 'object' ? photoInfo.small
    : (Array.isArray(photoInfo?.sizes) ? photoInfo.sizes.filter((size: TdObject) => Number.isInteger(size?.photo?.id) && size.photo.id > 0).sort((left: TdObject, right: TdObject) => (left.width * left.height) - (right.width * right.height))[0]?.photo : null);
  const mini = photoInfo?.minithumbnail?.data;
  const photo = typeof mini === 'string' && mini.length > 0 && mini.length <= 22000 ? `data:image/jpeg;base64,${mini}` : undefined;
  const photoKey = smallPhoto && smallPhoto.id !== undefined && smallPhoto.id !== null ? String(smallPhoto.id) : undefined;
  // El teclado de respuestas no viene en el chat: Telegram nombra el mensaje que lo trae y la sesión lo recuerda.
  const keyboard = chatKeyboard(chat, lookup.keyboard?.(idString(chat.id)));
  // `NativeSnapshot.java:119` (`if(chat.messageSenderId!=null)`): la fila solo lleva chip cuando Telegram dio una
  // identidad. `messageSenderOther` no tiene hueco en el contrato —Android lo llama «other» y la interfaz lo ignora—,
  // así que sale igual que si no hubiera nada, y `chat.senders.set` ya rechaza ese caso por su cuenta.
  const chosen = chat.message_sender_id && typeof chat.message_sender_id === 'object' ? chat.message_sender_id : null;
  const senderKind = chosen?._ === 'messageSenderUser' ? 'user' : chosen?._ === 'messageSenderChat' ? 'chat' : '';
  const senderId = senderKind === 'user' ? idString(chosen?.user_id) : senderKind === 'chat' ? idString(chosen?.chat_id) : '';
  const senderName = senderKind && senderId ? lookup.senderName?.(chosen as TdObject) : undefined;
  // `NativeSnapshot.java:104` y `:113`: la cabecera del chat privado pinta la chapa de la persona con la que se
  // habla (`App.tsx:1283`). Android la saca de `session.user(userId)` solo para privada y secreta, y `addPremiumMark`
  // no escribe nada si la persona no es Premium —la clave ausente vale igual para «no Premium» y para «aún no cacheado»—.
  const peerMark = user?.is_premium === true ? emojiStatusMark(user) : undefined;
  return {
    ...(photo ? { photo } : {}),
    ...(photoKey ? { photoKey } : {}),
    id: idString(chat.id),
    accountId,
    title,
    initials,
    color: kind === 'bot' ? 'amber' : kind === 'group' ? 'mint' : kind === 'channel' ? 'violet' : 'blue',
    kind,
    preview: previewText(lastText) || 'Sin mensajes recientes',
    time: lastAt ? formatTime(lastAt) : '',
    unread,
    pinned,
    verified: verified(user, supergroup),
    members,
    messageScope: supergroupId ? 'channel' : 'global',
    lastMessageAt: lastAt * 1000,
    lastMessageId: last ? toSafeNumber(last.id) : 0,
    isSelf, web: { ...(chatPhotoMedia(chat) ? { photo: chatPhotoMedia(chat) } : {}), marked: chat.is_marked_as_unread === true, draft: chat.draft_message?.content?.text?.text ?? '', draftEntities: fromTdDraft(chat.draft_message?.content?.text), draftReply: chat.draft_message?.reply_to?.message_id ? String(chat.draft_message.reply_to.message_id) : '', defaultSilent: chat.default_disable_notification === true, translatable: chat.is_translatable === true, automaticTranslation: supergroup?.has_automatic_translation === true, ...(notice ? { notice } : {}), canReport: chat.can_be_reported === true, ...(keyboard ? { keyboard } : {}), ...(forum ? { isForum: true } : {}), ...(isSecret ? { type: 'secret', secretState: secretStateOf(secret), ...(secretPrint ? { fingerprint: secretPrint } : {}) } : {}), activeStories: lookup.stories?.(idString(chat.id)) ?? 0, ...(positiveNumber(chat.pending_join_requests?.total_count) > 0 ? { requests: positiveNumber(chat.pending_join_requests?.total_count) } : {}), readInbox: String(positiveNumber(chat.last_read_inbox_message_id)), ...(senderKind && senderId ? { senderKind, senderId, ...(senderName ? { senderName } : {}) } : {}), ...(userId && user?.is_premium === true ? { premium: true, ...(peerMark ? { emojiStatus: peerMark } : {}) } : {}), ...(typeId === 'chatTypePrivate' ? { isContact: user?.is_contact === true } : {}) },
    canSendText,
    canSendExpressions,
    readOnlyReason,
    readOutgoingId: positiveNumber(chat.last_read_outbox_message_id),
    muted,
    archived,
  };
}

export function safeTdlibError(error: unknown): { statusCode: number; message: string } {
  if (error instanceof TelegramGatewayError) return { statusCode: error.statusCode, message: error.message };
  const raw = error as { code?: unknown; message?: unknown } | null;
  const text = typeof raw?.message === 'string' ? raw.message : '';
  const flood = /(?:FLOOD_WAIT_|SLOWMODE_WAIT_|retry after\s+)(\d+)/i.exec(text);
  if (flood) return { statusCode: 429, message: `Telegram pide esperar ${flood[1]} segundos. No se reintentará automáticamente.` };
  const code = text.split(':')[0].trim().toUpperCase();
  const known: Record<string, string> = {
    PHONE_NUMBER_INVALID: 'Revisa el número con prefijo internacional.',
    PHONE_NUMBER_BANNED: 'Telegram ha rechazado este número. Consulta su soporte oficial.',
    PHONE_CODE_INVALID: 'El código no es correcto. Introdúcelo de nuevo.',
    PHONE_CODE_EXPIRED: 'El código ha caducado. Cancela y vuelve a iniciar sesión.',
    PASSWORD_HASH_INVALID: 'La contraseña 2FA no es correcta.',
    AUTH_RESTART: 'Telegram solicita reiniciar la autenticación. Vuelve a empezar.',
    API_ID_INVALID: 'Telegram ha rechazado las credenciales de aplicación del servidor.',
    CHAT_WRITE_FORBIDDEN: 'No tienes permiso para escribir en esta conversación.',
    USER_BANNED_IN_CHANNEL: 'No puedes escribir en este grupo o canal.',
    CHANNEL_PRIVATE: 'Telegram no permite acceder a este grupo o canal.',
    CHAT_ADMIN_REQUIRED: 'Esta operación requiere permisos de administración.',
    SESSION_REVOKED: 'La sesión fue revocada. Cierra sesión e inicia de nuevo.',
    AUTH_KEY_UNREGISTERED: 'La sesión ya no está autorizada. Vuelve a iniciar sesión.',
    MESSAGE_ID_INVALID: 'El mensaje ya no está disponible.',
    MESSAGE_DELETE_FORBIDDEN: 'No se puede eliminar ese mensaje.',
    MESSAGE_TOO_LONG: 'El mensaje es demasiado largo para Telegram.',
    MESSAGE_TEXT_EMPTY: 'El mensaje no puede estar vacío.',
    CHAT_NOT_FOUND: 'La conversación ya no está disponible.',
    CHAT_RESTRICTED: 'No puedes escribir en esta conversación.',
    USER_IS_BLOCKED: 'No puedes escribir a este usuario porque te ha bloqueado o lo has bloqueado.',
  };
  if (known[code]) return { statusCode: 400, message: known[code] };
  return { statusCode: 502, message: 'Telegram no pudo completar la operación. No se muestran datos privados del error.' };
}

function codeTypeLabel(type: TdObject | undefined): string {
  switch (type?._) {
    case 'authenticationCodeTypeSms': return 'SMS';
    case 'authenticationCodeTypeCall': return 'llamada de voz';
    case 'authenticationCodeTypeFlashCall': return 'llamada flash';
    case 'authenticationCodeTypeMissedCall': return 'llamada perdida';
    case 'authenticationCodeTypeFragment': return 'Fragment';
    case 'authenticationCodeTypeFirebaseAndroid':
    case 'authenticationCodeTypeFirebaseIos': return 'notificación push';
    case 'authenticationCodeTypeTelegramMessage': return 'mensaje de Telegram';
    default: return 'Telegram';
  }
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), ms);
        timer.unref?.();
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => { setTimeout(() => resolve(), ms).unref?.(); });
}

export async function mapWithLimit<T, R>(items: readonly T[], limit: number, mapper: (item: T) => Promise<R>): Promise<R[]> {
  const result = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(Math.max(1, limit), items.length) }, async () => {
    while (true) {
      const index = next++;
      if (index >= items.length) return;
      result[index] = await mapper(items[index]);
    }
  });
  await Promise.all(workers);
  return result;
}

export class TdlibSession {
  readonly id: string;
  readonly createdAt = Date.now();
  lastSeen = Date.now();
  private readonly dir: string;
  private readonly encryptionKey: string;
  private client: TdClient | null = null;
  private auth: TelegramWebAuth = { enabled: true, active: true, step: 'starting' };
  private connection: LiveConnectionState = 'connecting';
  private listeners = new Set<(event: TelegramWebEvent) => void>();
  private authWaiters = new Set<() => void>();
  private readonly chats = new Map<string, TdObject>();
  private readonly store = new WebChatStore();
  private readonly users = new Map<string, TdObject>();
  private readonly supergroups = new Map<string, TdObject>(); private activeTopicOwned = false;
  private readonly basicGroups = new Map<string, TdObject>();
  /**
   * Mensaje del teclado de respuestas vigente, por chat. `chat.reply_markup_message_id` sólo lo nombra: sin
   * guardarlo aquí la web tendría que volver a pedir el mensaje cada vez que se proyecta la lista de chats.
   */
  private readonly chatKeyboards = new Map<string, TdObject>();
  /**
   * Orígenes de Mensajes guardados. TDLib no tiene un método que devuelva la lista: sólo existen mientras
   * llegan por `updateSavedMessagesTopic`, así que la sesión los cachea y `loadSavedMessagesTopics` los rellena.
   */
  private readonly savedTopics = new Map<string, TdObject>();
  private savedTopicsEnd = false;
  private savedTopicWaiters = new Set<() => void>();
  /**
   * Respuestas rápidas de Telegram Business. Tampoco tienen un método de lectura: `loadQuickReplyShortcuts`
   * pide el paquete y TDLib lo escupe por `updateQuickReplyShortcuts` y un aviso por atajo, igual que los
   * mensajes por `updateQuickReplyShortcutMessages`. La lista que ve la pantalla sale de este cache.
   */
  private readonly quickReplies = new Map<number, TdObject>();
  private quickReplyOrder: number[] = [];
  private readonly quickReplyMessages = new Map<number, TdObject[]>(); private readonly secretChats = new Map<string, TdObject>(); /** `TdSession.java:32`: los `SecretChat` que la sesión oyó por `UpdateSecretChat` (`TdSession.java:317`), la única fuente del estado y de la huella de `NativeSnapshot.java:120`. El cache no se pide a Telegram: `TdSession.java:733` lo lee y aquí se lee igual. */ private readonly activeStories = new Map<string, number>(); /** `TdSession.java:52`: Android recuerda el objeto entero, pero lo que `NativeSnapshot.java:91` escribe es `activeStoryCount` (`TdSession.java:156`), el largo de las historias. Aquí se guarda ese número, que es lo único que la pantalla lee. */
  private meId = ''; private premiumOption?: boolean; /** `TdSession.java:90`: el saldo que la sesión oyó, crudo como lo devolvió TDLib. `undefined` es «nunca lo dijo», y `wallet()` lo traduce a ceros igual que `NativeSnapshot.java:49`. */ private starAmount?: TdObject;
  private chatExhausted = false;
  private chatLock: Promise<void> = Promise.resolve();
  private mappingQueue: Promise<void> = Promise.resolve();
  private disposed = false;
  private webCalls?:WebCalls;
  private calls():WebCalls { return this.webCalls??=new WebCalls(query=>this.invoke(query),()=>this.meId,event=>{for(const listener of this.listeners){try{listener(event);}catch{/* closed SSE */}}},peer=>displayName(this.users.get(peer))||'Contacto de Telegram'); }
  callSnapshot(){return this.webCalls?.snapshot()??null;}

  constructor(private readonly config: TelegramWebConfig, readonly tokenHash: string, id = randomUUID()) {
    this.id = id; this.store.wallet = () => this.wallet(); // `NativeSnapshot.java:44`: el fotograma lleva la cartera junto al recibo de edad, y la lee de la sesión en cada proyección.
    // La cookie del navegador es el índice: el hash del token nombra la base y deriva su clave,
    // así que tras reiniciar el servidor la misma cookie vuelve a su propia base.
    this.dir = join(config.dataDir, 'sessions', tokenHash);
    this.encryptionKey = config.persist && config.dbKey
      ? createHmac('sha256', config.dbKey).update(tokenHash).digest('base64')
      : randomBytes(32).toString('base64');
  }

  async open(): Promise<void> {
    try {
      await mkdir(this.dir, { recursive: true, mode: 0o700 }); this.store.access = () => ageStateOf(this)!; await this.age().load(); await this.uploads().restore(); void this.push().ready();
    } catch {
      throw new TelegramGatewayError(503, 'No se pudo preparar el directorio privado de TDLib en el servidor. Revisa WRGRAM_TELEGRAM_DATA_DIR y sus permisos.');
    }
    let createClient: TdlibModules['createClient'];
    try {
      ({ createClient } = await loadTdlib());
    } catch {
      if (!this.config.persist) await this.cleanupDirectory();
      throw new TelegramGatewayError(503, 'TDLib no pudo cargarse en el servidor. Revisa la instalación de la biblioteca nativa y vuelve a intentarlo.');
    }
    try {
      this.client = createClient({
        apiId: this.config.apiId,
        apiHash: this.config.apiHash,
        databaseDirectory: join(this.dir, 'database'),
        filesDirectory: join(this.dir, 'files'),
        databaseEncryptionKey: this.encryptionKey,
        useTestDc: false,
        tdlibParameters: {
          use_message_database: true,
          use_secret_chats: false,
          use_chat_info_database: true,
          use_file_database: false,
          system_language_code: 'es',
          application_version: '1.0.0-beta49-web',
          device_model: 'WRGram Web',
          system_version: process.platform,
        },
      });
    } catch {
      if (!this.config.persist) await this.cleanupDirectory();
      throw new TelegramGatewayError(503, 'TDLib no pudo iniciarse en el servidor. Revisa la instalación de la biblioteca nativa.');
    }
    this.client.on('update', this.onUpdate);
    this.client.on('error', this.onClientError);
  }

  authSnapshot(): TelegramWebAuth { return { ...this.auth }; } /** `NativeBridge.java:528` llama a `session.requestQrAuthentication()` y `TdSession.java:589-595` es el cuerpo: solo mientras Telegram espera teléfono, código o contraseña, y un 408 se contesta con la frase de Android, no con un mutis. En el navegador no hay otras cuentas locales que ofrecer, así que `other_user_ids` va vacío. */ async loginQr(): Promise<void> { const paso = this.auth.step; if (paso !== 'phone' && paso !== 'code' && paso !== 'password') throw new TelegramGatewayError(409, 'El QR solo se puede solicitar durante el inicio de sesión.'); try { await this.invoke({ _: 'requestQrCodeAuthentication', other_user_ids: [] }); } catch (error) { if (/408/.test(String((error as { message?: unknown } | undefined)?.message ?? error))) throw new TelegramGatewayError(504, 'Telegram no confirmó la solicitud QR. Puedes seguir con teléfono y código.'); throw error; } }
  getConnectionState(): LiveConnectionState { return this.connection; }
  get streamCount(): number { return this.listeners.size; }
  get accountId(): string { return this.meId; } /** `TdSession.java:160`: `rememberStars` guarda el saldo y avisa; el aviso web es `pushState()`, el fotograma entero. Un saldo que no vino no borra el que ya se tenía. */ rememberStars(value: TdObject | undefined): void { if (!value) return; this.starAmount = value; this.pushState(); } /** `NativeSnapshot.java:47-49`: la cartera del fotograma, leída del cache de la sesión y del usuario propio —nunca de una consulta—, con los mismos ceros de `:49` cuando la sesión aún no oyó nada. */ wallet(): WebWallet { const self = this.meId ? this.users.get(this.meId) : undefined; return { stars: Number(this.starAmount?.star_count) || 0, nanostars: Number(this.starAmount?.nanostar_count) || 0, premium: this.premiumOption ?? self?.is_premium === true }; } /** `NativeMediaStore.register` (`NativeMediaStore.java:56`) en el borde: lo que sale de la sesión hacia el navegador da de alta los archivos que trae dentro, para que `/media/:id` conozca el id antes de que la pestaña lo pida. */ publishMedia(value: unknown): void { if (typeof value === 'object' && value !== null && Array.isArray((value as { mediaReady?: unknown }).mediaReady)) this.images().advertiseReadyIds((value as { mediaReady: unknown[] }).mediaReady); else this.images().rememberTree(value); }

  /** El mismo objeto que viaja por el SSE: `state` por rpc y el flujo empujante coinciden por construcción. */
  stateSnapshot(): WebState { const state = this.store.project(); if(state.topic?.id&&state.topic.closed&&!this.activeTopicOwned){const chat=this.chats.get(this.store.activeId()),group=this.supergroups.get(idString(chat?.type?.supergroup_id)),status=group?.status; if(status?._!=='chatMemberStatusCreator'&&!(status?._==='chatMemberStatusAdministrator'&&status.rights?.can_manage_topics===true))state.canSend=false;} this.images().beginStatePublication(); this.images().rememberTree(state); return { ...state, notifications: this.push().status(), mediaReady: this.images().readyIds(), mediaLoading: this.images().loadingIds(), mediaFailed: this.images().failedIds(), mediaProgress:this.images().progressSnapshot(), accountBackgrounds: this.backgrounds().slots(this.meId) }; } // `NativeSnapshot.java:545` mete `AccountBackgrounds.slots` en el bloque `appearance`; aquí el campo sale suelto y `httpPort.ts` lo pliega antes de entregarle el fotograma a la interfaz.

  /**
   * Las imágenes que una fila de mensaje puede pedir: la adjunta y las opciones de una encuesta. Sin las
   * segundas, `/media/:id` respondería 404 y la tarjeta saldría con el hueco en blanco.
   */
  private rememberMedia(message: WebMessage): void {
    this.images().remember(message.media);
    for (const option of message.poll?.options ?? []) this.images().remember(option.media); this.images().remember(message.preview?.photo); // la foto de la tarjeta del eslabón se registra aquí, como la arma `media.register` de `NativeSnapshot.java:464` y la apunta el puente antes de escribirla en `:227`.
  }

  /** Lista activa (principal, archivada o una carpeta) con su primera página. */
  async selectChatList(list: string): Promise<WebState> {
    const folder = /^folder:(\d{1,9})$/.exec(list);
    // Una carpeta que TDLib todavía no anunció dejaría la bandeja vacía sin decir por qué.
    if (folder && !this.store.folderList().some(item => item.id === Number(folder[1]))) throw new TelegramGatewayError(400, 'La carpeta ya no está disponible.');
    if (!folder && list !== 'archive' && list !== 'main') throw new TelegramGatewayError(400, 'Esta lista de chats todavía no está disponible en la web.');
    this.store.setList(list); this.chatExhausted = false;
    await this.getChats();
    return this.pushState();
  }

  /** Página siguiente de la lista activa; si ya se acabó, devuelve el estado tal cual. */
  async moreChats(): Promise<WebState> {
    const cursor = this.store.chatCursor();
    if (cursor !== null) await this.getChats(cursor);
    return this.pushState();
  }

  /**
   * `searchChats` de Android (`NativeBridge.java:3232-3254`): dos ámbitos, tres queries y un techo.
   * `public` resuelve título y usuario contra Telegram (`SearchPublicChats`, `:3240`); `account`
   * pregunta a la lista propia por el servidor cuando hay conexión (`searchChatsOnServer`) y por la
   * caché de TDLib cuando no (`searchChats`) —el mismo ternario de `:3241-3242`—. Los mínimos de
   * longitud, 3 y 2, son los de `:3238`, y las treinta filas con que se corta el recorrido son las de
   * `:3249`; por debajo del mínimo la pantalla ya no pregunta (`Inbox.tsx:142-143`). Ningún resultado
   * entra en la lista que se ve: Android arma un array aparte (`:3244`) y aquí tampoco se toca el
   * almacén, porque una búsqueda no es una conversación abierta.
   */
  async searchChats(query: string, scope: string): Promise<LiveChat[]> {
    this.requireReady();
    if (scope !== 'public' && scope !== 'account') throw new TelegramGatewayError(400, 'Búsqueda no válida.');
    const needle = query.trim();
    if (needle.length < (scope === 'public' ? 3 : 2)) return [];
    const found = await this.invoke(scope === 'public'
      ? { _: 'searchPublicChats', query: needle }
      : this.connection === 'connected'
        ? { _: 'searchChatsOnServer', query: needle, limit: 30 }
        : { _: 'searchChats', query: needle, limit: 30 });
    const ids = (Array.isArray(found.chat_ids) ? found.chat_ids : []).map(idString).slice(0, 30);
    const rows = await mapWithLimit(ids, 6, async (id) => {
      // `session.chat(id)` de `:3247`: un id que TDLib no entrega no puede pintarse ni abrirse.
      const chat = await this.ensureChat(id);
      if (!chat) return null;
      await this.enrichChat(chat);
      return mapTdChat(chat, this.meId, this.lookup());
    });
    return rows.filter((chat): chat is LiveChat => Boolean(chat));
  }

  /** Pone el chat al frente, se asegura de que la lista tenga su fila y carga la primera ventana. */
  async openChat(chatId: string, messageId?: number, topicId?: number): Promise<void> {
    this.requireReady(); const previous = this.store.activeId(); const same = previous === chatId;
    // `TdSession.open` (`:761-787`): `CloseChat` y `OpenChat` solo ocurren al cambiar de conversación; reabrir la
    // que ya está delante no la cierra ni la vuelve a abrir en TDLib, y `:778` suelta con ella el resto de la pantalla.
    if (!same) {
      if (previous) await this.invoke({ _: 'closeChat', chat_id: previous });
      await this.invoke({ _: 'openChat', chat_id: chatId });
    }
    const live = await this.liveChat(chatId);
    if (live) this.store.upsertChat(live);
    if (!same) this.store.setActive(chatId);
    const generation = ++this.sponsoredGeneration;
    this.pushState();
    // Los anuncios se piden a la vez que el historial: Telegram puede tardar y la conversación no debe esperarlos.
    if (!same) { this.webSponsoredAds.clear(); this.loadSponsored(chatId, 0, generation); }
    // `openChatDestination` (`NativeBridge.java:3208-3230`): con tema pedido el destino es el hilo y el mensaje se
    // busca dentro de él. Sin tema, `:767-768` decide entre el ancla y volver al foro entero desde un hilo abierto.
    if (topicId) { await this.openTopic(chatId, topicId, messageId); return; }
    if (same && !messageId && this.store.topicId()) { await this.closeTopic(); return; }
    // `:766-775`, el mismo ternario que `:782-785` para el chat que cambia: con no leídos la ventana se abre en el
    // primero de ellos; si no, se reutiliza la copia de menos de veinte segundos; si no, se pide la última página.
    if (messageId) await this.loadAround(chatId, messageId);
    else if (this.openAtUnread(live)) await this.loadUnread(chatId, live);
    else if (this.store.canReuseLatest(chatId)) { this.store.resetAnchor(chatId); this.pushState(); }
    else await this.loadWindow(chatId, null);
  }

  /**
   * `TdSession.openTopic` (`:963-978`) sobre el `getForumTopic` que Android manda desde
   * `NativeBridge.java:3213`: el nombre del tema, si está cerrado, su lectura y su borrador solo los sabe
   * Telegram, así que la pantalla no los escribe nunca.
   */
  async openTopic(chatId: string, topicId: number, around?: number): Promise<void> {
    this.requireReady();
    const topic = await this.invoke({ _: 'getForumTopic', chat_id: chatId, forum_topic_id: topicId });
    await this.showTopic(topic, around);
  }

  /** Escribe la ventana del tema en el store y la llena: `openTopic` entra por el foro, `closeTopic` sale de él. */
  private async showTopic(topic: TdObject, around?: number): Promise<void> {
    const info = topic.info; this.activeTopicOwned = info?.is_outgoing === true;
    const chatId = idString(info?.chat_id ?? '');
    if (!chatId || !toSafeNumber(info?.forum_topic_id)) throw new TelegramGatewayError(404, 'Este tema ya no está disponible.');
    // `TdSession.java:978` llama «Tema» a un tema sin nombre; la lista (`NativeBridge.java:2352`) lo llama «Tema general».
    this.store.setTopic({
      id: toSafeNumber(info.forum_topic_id),
      name: String(info.name ?? '').trim() || 'Tema',
      closed: info.is_closed === true,
      readInbox: String(toSafeNumber(topic.last_read_inbox_message_id)),
      unread: positiveNumber(topic.unread_count),
      draft: topic.draft_message?.content?.text?.text ?? '',
      draftEntities: fromTdDraft(topic.draft_message?.content?.text),
      ...(topic.draft_message?.reply_to?.message_id ? { draftReply: String(topic.draft_message.reply_to.message_id) } : {}),
    }, toSafeNumber(topic.last_message?.id));
    // `openTopic` (`:976-978`): el tema con no leídos se abre en el primero de ellos; sin no leídos se reutiliza
    // la ventana del hilo si tiene menos de veinte segundos; si no, se pide su última página.
    if (around) { await this.loadAround(chatId, around); return; }
    const state = this.store.topicState();
    const readInbox = Number(state?.readInbox ?? '0') || 0;
    const unreadCount = state?.unread ?? 0;
    if (unreadCount > 0 && (readInbox <= 0 || this.store.topicNewestId() > readInbox)) await this.loadUnread(chatId);
    else if (this.store.canReuseLatest(chatId)) { this.store.resetAnchor(chatId); this.pushState(); }
    else await this.loadWindow(chatId, null);
  }

  /**
   * `TdSession.closeTopic` (`:980-986`): se suelta el tema y la ventana vuelve a ser la del foro entero. No hay
   * cola que cancelar (`invalidateTopicRead`, `:987-992`): cada lectura web se espera dentro de la propia llamada.
   */
  async closeTopic(): Promise<void> {
    const chatId = this.store.activeId();
    if (!this.store.topicId()) { this.pushState(); return; }
    this.store.setTopic(null);
    // `:984-985`: al salir del hilo la ventana del foro vale tal cual si ya estaba cargada y fresca; si no, se
    // vuelve a pedir. `resetAnchor` no se llama: el foro conservaba su divisor y Android tampoco se lo quita.
    if (!this.store.reusableOnClose(chatId)) await this.loadWindow(chatId, null);
    else this.pushState();
  }

  /**
   * `topicClosed`, `topicRenamed` y `topicDeleted` (`TdSession.java:999-1005`): los avisos que Android pinta en la
   * barra del tema. `:993-994` solo mueven el hilo que se está mirando; `:995-998` barre la ventana del tema aunque
   * no fuese la abierta, porque Telegram ya no la tiene.
   */
  async touchTopic(chatId: string, topicId: number, patch: { closed?: boolean; name?: string; deleted?: boolean; owned?: boolean }): Promise<void> {
    if (patch.deleted) this.store.dropTopicWindow(chatId, topicId);
    const current = this.store.topicState();
    if (!current || current.id !== topicId || this.store.activeId() !== chatId) return;
    if (patch.deleted) { await this.closeTopic(); return; }
    if (patch.owned !== undefined) this.activeTopicOwned = patch.owned;
    this.store.setTopic({
      ...current,
      ...(patch.closed === undefined ? {} : { closed: patch.closed }),
      ...(patch.name && patch.name.trim() ? { name: patch.name.trim() } : {}),
    });
    this.pushState();
  }

  /** `TdSession.clearError` (`:303`): `error = ""; emit("connection")` —la persona cerró el aviso y el siguiente fallo lo trae de vuelta. */
  clearError(): void { this.store.setError(''); this.emit({ type: 'connection', state: this.connection }); }

  /**
   * `TdSession.retry` (`:1355`), y `NativeBridge.java:690` lo atiende sin esperar nada: el aviso se borra en el
   * acto y la bandeja y la conversación se releen por detrás, igual que en el worker de Android. Un fallo de
   * Telegram no puede quedarse sin dueño, así que vuelve a escribir el aviso que el botón acababa de borrar.
   * No se re-declara el tipo de red (`queueNetworkRefresh`, `:1356-1359`): TDLib corre en el miniPC, donde nadie
   * sabe por qué NIC sale el proceso, y mentirle con `networkTypeWifi` cambiaría el estado que Telegram publica.
   */
  retry(): void {
    this.store.setError('');
    this.emit({ type: 'connection', state: this.connection });
    const chatId = this.store.activeId();
    const reload: Promise<unknown>[] = [this.getChats()];
    if (chatId) reload.push(this.refreshHistory());
    Promise.all(reload).catch(error => {
      this.store.setError(error instanceof Error ? error.message : 'No se pudo reintentar la lectura. Vuelve a probarlo en unos segundos.');
      this.pushState();
    });
  }

  /** `TdSession.bot`: TDLib solo tiene patrocinados en chats con bots y en canales. */
  private botChat(chat: TdObject | undefined): boolean {
    const userId = chat?.type?._ === 'chatTypePrivate' ? idString(chat.type.user_id ?? '') : '';
    return Boolean(userId) && this.users.get(userId)?.type?._ === 'userTypeBot';
  }

  /**
   * `TdSession.fetchSponsoredMessages`: un fallo de red se reintenta una vez y, si vuelve a fallar, deja el
   * aviso que lee la interfaz. El resto de los fallos calla: un chat sin anuncios no es una avería.
   */
  private loadSponsored(chatId: string, retry: number, generation: number): void {
    const stale = () => this.disposed || generation !== this.sponsoredGeneration || this.store.activeId() !== chatId;
    if (stale()) return;
    const chat = this.chats.get(chatId);
    if (!supportsSponsored(chat, this.botChat(chat))) return;
    void this.invoke({ _: 'getChatSponsoredMessages', chat_id: chatId }).then(answer => {
      if (stale()) return;
      const ads = Array.isArray(answer.messages) ? answer.messages : [];
      this.webSponsoredAds.clear();
      for (const ad of ads) this.webSponsoredAds.set(idString(ad.message_id ?? ''), ad);
      this.store.setSponsored(projectSponsored(chatId, ads));
      this.pushState();
    }, error => {
      if (stale()) return;
      const code = error instanceof TelegramGatewayError ? error.statusCode : 0;
      const transient = code === 408 || code === 429 || code >= 500;
      if (transient && retry === 0) {
        setTimeout(() => this.loadSponsored(chatId, 1, generation), 1800);
        return;
      }
      this.webSponsoredAds.clear();
      this.store.setSponsored([], transient ? SPONSORED_UNAVAILABLE : '');
      this.pushState();
    });
  }

  /** `TdSession.retrySponsoredMessages`: el botón «Reintentar» del aviso, solo donde Telegram anuncia. */
  retrySponsored(): void {
    const chatId = this.store.activeId();
    const chat = this.chats.get(chatId);
    if (!chatId || !supportsSponsored(chat, this.botChat(chat))) return;
    this.webSponsoredAds.clear();
    this.store.setSponsored([]);
    this.pushState();
    this.loadSponsored(chatId, 0, ++this.sponsoredGeneration);
  }

  /** `false` cuando no hay más atrás: la interfaz usa el booleano para su contabilidad del scroll. */
  async loadOlder(): Promise<boolean> {
    const chatId = this.store.activeId();
    const cursor = chatId ? this.store.olderCursorOf(chatId) : null;
    if (!chatId || cursor === null) return false;
    await this.loadWindow(chatId, cursor);
    return true;
  }

  async refreshHistory(): Promise<WebState> {
    const chatId = this.store.activeId();
    if (chatId) await this.loadWindow(chatId, null);
    return this.stateSnapshot();
  }

  /**
   * Sin identificador de mensaje se usa el último ya cargado: la interfaz llama a `chat.read` también
   * sin parámetros (App.tsx:503) cuando el botón de bajar aparece, y rechazar esos casos sería un toast.
   */
  async readActive(chatIdValue?: string, messageIdValue?: number): Promise<WebState> {
    const chatId = chatIdValue || this.store.activeId();
    if (!chatId) return this.stateSnapshot();
    await this.markRead(chatId, messageIdValue || this.newestLoadedId());
    this.syncChat(chatId);
    return this.stateSnapshot();
  }

  /** El chat abierto es el destinatario: el compositor solo escribe sobre la ventana activa. */
  async sendText(textValue: string, chatIdValue?: string, options: Record<string, unknown> = {}): Promise<WebState> {
    const chatId = chatIdValue || this.store.activeId();
    if (!chatId) throw new TelegramGatewayError(409, 'No hay ninguna conversación abierta.');
    await this.webOperation('send.text', { ...options, text: textValue, chatId });
    return this.stateSnapshot();
  }

  async setActiveTyping(active: boolean): Promise<void> {
    const chatId = this.store.activeId();
    if (chatId) await this.setTyping(chatId, active);
  }

  private newestLoadedId(): number { return this.store.activeMessages().at(-1)?.messageId ?? 0; }

  /** Ventana de historial con su señal de carga: si falla, el fallo se lee en `history.error`. */
  private async loadWindow(chatId: string, cursor: string | null): Promise<void> {
    this.store.setHistoryLoading(true);
    try {
      await this.getMessages(chatId, cursor ?? undefined);
      this.store.setHistoryLoading(false);
    } catch {
      this.store.setHistoryLoading(false, cursor ? 'No llegaron los mensajes anteriores' : 'No se pudo cargar la conversación');
    }
    this.pushState();
  }

  /**
   * `openAtUnread` (`TdSession.java:794-799`): un privado cuya lectura todavía no se sabe declara `readInbox` a
   * cero y no leídos a la vez, y negarse a ese caso era lo que abría exactamente esos chats por el final. La
   * marca llega con la fila de la lista, que es como Android la lee de su `chats.get(id)`.
   */
  private openAtUnread(chat: LiveChat | undefined): boolean {
    if (!chat || chat.unread <= 0 || chat.lastMessageId <= 0) return false;
    const boundary = Number(chat.web?.readInbox ?? '0') || 0;
    return boundary <= 0 || boundary < chat.lastMessageId;
  }

  /** El destino sigue siendo el de antes de esperar: `activeChat != chatId || activeTopic != topic` (`:806`, `:815`). */
  private windowStill(chatId: string, topic: number): boolean {
    return this.store.activeId() === chatId && this.store.topicId() === topic;
  }

  /**
   * `loadUnread` (`TdSession.java:801-809`): la ventana se pone a cargar desde su frontera de lectura. La
   * frontera es `lastReadInboxMessageId` del chat, o la del tema abierto cuando lo hay (`:796` pasa
   * `activeTopic` a `topicWindow`).
   */
  private async loadUnread(chatId: string, chat?: LiveChat): Promise<void> {
    const topic = this.store.topicId();
    const boundary = topic
      ? Number(this.store.topicState()?.readInbox ?? '0') || 0
      : Number(chat?.web?.readInbox ?? '0') || 0;
    const newest = topic ? this.store.topicNewestId() : chat?.lastMessageId ?? 0;
    const unread = topic ? this.store.topicState()?.unread ?? 0 : chat?.unread ?? 0;
    this.store.setHistoryLoading(true);
    try {
      await this.fetchUnreadPage(chatId, topic, boundary, newest, unread);
    } catch {
      this.store.setHistoryLoading(false, 'No se pudo cargar la conversación');
      return;
    }
    this.store.setHistoryLoading(false);
    this.pushState();
  }

  /**
   * `fetchUnreadPage` (`TdSession.java:810-837`): el offset negativo de TDLib también devuelve mensajes
   * siguientes, así que pedir exactamente los no leídos dejaría contexto viejo por encima del divisor en vez de
   * una página que empieza en él. Con una fila y más no leídos prometidos Android reintenta a los 300 y a los
   * 800 ms (`:817-821`) porque la base de mensajes puede estar abriendo; la web espera dentro de la misma
   * llamada, que es lo que su `await` permite sin una cola de mensajes diferidos.
   */
  private async fetchUnreadPage(chatId: string, topic: number, boundary: number, newest: number, unread: number): Promise<void> {
    const offset = unreadOffset(unread, boundary > 0);
    let raw: TdObject[] = [];
    for (let attempt = 0; ; attempt++) {
      const response = await this.invoke(this.historyQuery(chatId, boundary, offset, 100));
      raw = tdPage(response);
      if (raw.length > 1 || unread <= 1 || attempt >= 2) break;
      await new Promise<void>(resolve => setTimeout(resolve, attempt === 0 ? 300 : 800));
    }
    if (!this.windowStill(chatId, topic)) return;
    // `:822-825`: sin frontera no hay divisor que pedir, así que se busca el primer no leído contando entrantes
    // desde el final, hacia atrás si la primera página no alcanza.
    if (!boundary && raw.length > 0) { await this.locateUnreadFromEnd(chatId, topic, raw, unread, true); return; }
    const rows = await this.pageRows(chatId, raw);
    if (!this.windowStill(chatId, topic)) return;
    // `:826-829`: la ventana del salto es esta página entera; abajo queda el hueco que `loadNewer` cerrará.
    this.store.jumpWindow(chatId, rows, firstAfter(raw, boundary), !boundary || (newest > 0 && newestId(raw) >= newest));
  }

  /**
   * `locateUnreadFromEnd` (`TdSession.java:839-868`): sin marca de lectura el divisor es el enésimo entrante
   * contando desde el último mensaje, así que hay que bajar páginas hasta juntar los que el chat declara.
   * Android baja de cien en cien y se queda con la primera página que los contiene; la web recorre el mismo
   * camino y se detiene en el mismo sitio. El divisor se cuenta con los no leídos que quedaban al entrar en esa
   * página (`:843` usa su `remaining`, y `:856` se lo pasa ya descontado), no con los del chat.
   */
  private async locateUnreadFromEnd(chatId: string, topic: number, page: TdObject[], remaining: number, atLatest: boolean): Promise<void> {
    let current = page;
    let left = remaining;
    let latest = atLatest;
    for (;;) {
      const incoming = current.filter(message => message.is_outgoing !== true).length;
      const oldest = current.reduce((low, message) => Math.min(low, toSafeNumber(message.id)), Number.MAX_SAFE_INTEGER);
      if (incoming >= left || oldest === Number.MAX_SAFE_INTEGER) break;
      const response = await this.invoke(this.historyQuery(chatId, oldest, 0, 100));
      const older = tdPage(response).filter(message => toSafeNumber(message.id) < oldest);
      if (!this.windowStill(chatId, topic)) return;
      if (!older.length) break;
      current = older;
      left -= incoming;
      latest = false;
    }
    const rows = await this.pageRows(chatId, current);
    if (!this.windowStill(chatId, topic)) return;
    this.store.jumpWindow(chatId, rows, firstUnreadFromEnd(current, left), latest);
  }

  /**
   * `loadNewer` (`TdSession.java:1069-1089`): la ventana anclada baja el tramo siguiente, no salta al final. El
   * cursor es su propio último mensaje y el offset negativo pide hacia abajo, como en `:1074-1075`. Android
   * aborta con la ventana cargando o ya al día (`:1067`); la web añade un requisito: sin filas no hay cursor.
   */
  async loadNewer(): Promise<void> {
    this.requireReady();
    const chatId = this.store.activeId();
    const topic = this.store.topicId();
    const rows = this.store.activeMessages();
    if (!chatId || !rows.length || this.store.isLoading() || this.store.historyLatestOf(chatId)) return;
    const cursor = rows[rows.length - 1].messageId;
    const chat = this.chats.get(chatId);
    const newest = topic ? this.store.topicNewestId() : Number(chat?.last_message?.id ?? 0) || 0;
    // `beginNewer` (`TdSession.java:1074`) y su `emit("history-state")` de `:1072`: la ventana pasa a cargando,
    // lo que a la web —con una sola bandera— le sirve también para que un segundo toque no pida el mismo tramo.
    this.store.setHistoryLoading(true);
    this.pushState();
    let raw: TdObject[];
    try {
      raw = tdPage(await this.invoke(this.historyQuery(chatId, cursor, -40, 40)));
    } catch {
      this.store.setHistoryLoading(false, 'No llegaron los mensajes siguientes. Puedes reintentar.');
      this.pushState();
      return;
    }
    const projected = await this.pageRows(chatId, raw);
    // `:1077`: ya no es la ventana de la petición. Android dejaría la bandera colgada porque la lleva por
    // ventana; la web es una sola, así que se baja aquí en vez de dársela al chat que se abrió después.
    if (!this.windowStill(chatId, topic)) { this.store.setHistoryLoading(false); return; }
    this.store.appendNewer(chatId, projected, newest > 0 && newestId(raw) >= newest, newest > cursor);
    this.pushState();
  }

  /** Enriquece y proyecta una página cruda: el mismo trabajo que `getMessages` hace con la suya. */
  private async pageRows(chatId: string, raw: TdObject[]): Promise<LiveMessage[]> {
    const chat = this.chats.get(chatId);
    this.noteKeyboard(chatId, raw);
    await Promise.all([...new Set(raw.map(message => message.sender_id).filter(Boolean).map(sender => JSON.stringify(sender)))]
      .map(async sender => { await this.ensureSender(JSON.parse(sender)); }));
    return raw.map(message => mapTdMessage(message, this.meId, this.senderName(message.sender_id, chat), chat, citedSource(raw, this.store.activeMessages(), sender => this.senderName(sender, chat)), this.authorOf(message.sender_id), (sender: TdObject) => this.chatSenderName(sender), forwardNames(this.users, this.chats)));
  }

  /** Chat ya enriquecido en forma de fila, o `undefined` si Telegram ya no lo devuelve. */
  private async liveChat(chatId: string): Promise<LiveChat | undefined> {
    const chat = await this.ensureChat(chatId);
    if (!chat) return undefined;
    await this.enrichChat(chat);
    return mapTdChat(chat, this.meId, this.lookup());
  }

  private emit(event: TelegramWebEvent) {
    this.applyToStore(event);
    const outgoing: TelegramWebEvent[] = event.type === 'state' ? [event] : [event, { type: 'state', state: this.stateSnapshot() }];
    for (const listener of this.listeners) {
      for (const frame of outgoing) {
        try { listener(frame); } catch { /* Un flujo SSE roto no debe afectar a la sesión. */ }
      }
    }
  }

  /**
   * El store es la sombra de lo que los eventos ya dijeron: si aquí se añadiera información que ningún
   * evento aporta, `state` por rpc y el SSE dejarían de coincidir con lo que el navegador va a recibir.
   */
  private applyToStore(event: TelegramWebEvent) {
    switch (event.type) {
      case 'auth':
        this.store.setAuth(event.auth.step, event.auth.unsupportedReason ?? '', {
          ...(event.auth.passwordHint === undefined ? {} : { authHint: event.auth.passwordHint }),
          ...(event.auth.recoveryAvailable === undefined ? {} : { authRecoveryAvailable: event.auth.recoveryAvailable }),
          ...(event.auth.recoveryPattern === undefined ? {} : { authRecoveryPattern: event.auth.recoveryPattern }),
          ...(event.auth.emailPattern === undefined ? {} : { authEmailPattern: event.auth.emailPattern }),
          ...(event.auth.step === 'emailCode' && event.auth.codeLength !== undefined ? { authCodeLength: event.auth.codeLength } : {}),
          ...(event.auth.terms === undefined ? {} : { authTerms: event.auth.terms }),
          ...(event.auth.minAge === undefined ? {} : { authMinAge: event.auth.minAge }), ...(event.auth.qrImage === undefined ? {} : { qrImage: event.auth.qrImage }),
        });
        if (event.auth.step === 'ready' && event.auth.accountId) this.store.setSelf(event.auth.accountId, event.auth.displayName ?? '');
        break;
      case 'connection': this.store.setConnection(event.state); break;
      case 'message':
        // `TdSession.java:479`: `window.remove(oldMessageId)` antes de `putMessage`, y la cuenta de la fila es la
        // de la sesión, que es la única clave que `removeMessages` entiende.
        if (Number.isSafeInteger(event.replaces) && event.replaces !== event.message.messageId) this.store.removeMessages(event.message.chatId, [messageKey(event.message.accountId, event.message.chatId, event.replaces!)]);
        this.store.upsertMessage(event.message);
        this.store.upsertChat(event.chat);
        break;
      case 'read':
        this.store.markRead(event.chatId, event.maxId, event.outbox ? undefined : event.unread);
        break;
      case 'deleted': {
        if (!event.chatId) break;
        const { accountId, chatId, messageIds } = event;
        this.store.removeMessages(chatId, messageIds.map(id => messageKey(accountId, chatId, id)));
        break;
      }
      case 'error': this.store.setError(event.message); break;
      default: break;
    }
  }

  /** Empuja el estado cuando el store cambió sin un evento de Telegram que lo arrastre. */
  private pushState(): WebState {
    const state = this.stateSnapshot();
    this.emit({ type: 'state', state });
    return state;
  }

  /**
   * Remapea un chat desde la caché de TDLib hacia el store. Solo los que el navegador ya tiene en su
   * lista: si no, un `updateNewChat` del arranque —TDLib los anuncia todos— llenaría la bandeja por
   * fuera de la paginación de `chats.list`.
   */
  private syncChat(chatId: string): void {
    if (!this.store.hasChat(chatId)) return;
    const chat = this.chats.get(chatId);
    if (!chat) return;
    this.store.upsertChat(mapTdChat(chat, this.meId, this.lookup()));
    this.pushState();
  }

  subscribe(listener: (event: TelegramWebEvent) => void): () => void {
    this.listeners.add(listener);
    this.lastSeen = Date.now();
    return () => { this.listeners.delete(listener); };
  }

  private setAuth(patch: Partial<TelegramWebAuth>) {
    const next = { ...this.auth, ...patch };
    if (patch.step && patch.step !== 'ready') {
      delete next.displayName;
      delete next.accountId;
    }
    if (patch.step && patch.step !== 'code') {
      delete next.codeType;
      delete next.codeTimeout;
    }
    // `NativeSnapshot.java:21`: el largo del código lo tienen los dos pasos que esperan uno, el del SMS y el
    // del correo, así que sólo se borra cuando el paso ya no pide código ninguno.
    if (patch.step && patch.step !== 'code' && patch.step !== 'emailCode') delete next.codeLength;
    if (patch.step && patch.step !== 'emailCode') delete next.emailPattern;
    // Los campos de `NativeSnapshot.java:22-23` viven dentro de su paso: cambiar de paso los borra, porque
    // una pista o unos términos viejos seguirían pintándose en el formulario equivocado.
    if (patch.step && patch.step !== 'password') {
      delete next.passwordHint;
      delete next.recoveryAvailable;
      delete next.recoveryPattern;
    }
    if (patch.step && patch.step !== 'registration') {
      delete next.terms; delete next.minAge;
    }
    if (patch.step && patch.step !== 'qr') delete next.qrImage; // `NativeSnapshot.java:24`: el QR caduca y un paso distinto no tiene que heredar su imagen.
    this.auth = next;
    const event: TelegramWebEvent = { type: 'auth', auth: this.authSnapshot() };
    this.emit(event);
    for (const waiter of [...this.authWaiters]) waiter();
  }

  private setConnection(state: LiveConnectionState) {
    if (this.connection === state) return;
    this.connection = state;
    this.emit({ type: 'connection', state });
  }

  private requireReady() {
    if (this.disposed || !this.client) throw new TelegramGatewayError(503, 'La sesión TDLib no está disponible.');
    if (this.auth.step !== 'ready') throw new TelegramGatewayError(409, 'La cuenta aún no ha iniciado sesión en Telegram.');
  }

  private readonly telegramCooldowns = new TelegramCooldowns(); private async invoke(query: Record<string, unknown>): Promise<TdObject> {
    if (!this.client || this.disposed) throw new TelegramGatewayError(503, 'La sesión TDLib no está disponible.');
    const remaining = this.telegramCooldowns.remaining(query); if(remaining)throw new TelegramGatewayError(429,`Telegram pide esperar ${remaining} segundos. No se reintentará automáticamente.`); const result = await withTimeout(this.client.invoke(query), 45_000).catch(error=>{const wait=this.telegramCooldowns.record(query,error);if(wait)throw new TelegramGatewayError(429,`Telegram pide esperar ${wait} segundos. No se reintentará automáticamente.`);throw error;});
    if (result === null) {
      throw new TelegramGatewayError(504, 'Telegram no respondió a tiempo. Comprueba la conexión e inténtalo de nuevo.');
    }
    return result;
  }

  private onClientError = (error: Error) => {
    if (this.disposed) return;
    if (this.auth.step === 'ready') {
      // Una actualización fallida no debe cerrar una cuenta ya autorizada ni simular
      // una desconexión que TDLib no ha notificado.
      this.emit({ type: 'error', message: 'Una actualización de Telegram no se pudo procesar. La sesión sigue activa; actualiza la conversación si falta algún cambio.' });
    } else {
      this.setAuth({ step: 'unsupported', unsupportedReason: safeTdlibError(error).message });
      this.setConnection('offline');
    }
    // No se registra el mensaje original: puede contener contexto interno de TDLib.
    void error;
  };

  private onUpdate = (update: TdObject) => {
    if (this.disposed || !update || typeof update._ !== 'string') return;
    // lastSeen refleja actividad del navegador/API, no el tráfico continuo de Telegram:
    // una pestaña cerrada no debe mantener la autorización indefinidamente.
    switch (update._) {
      case 'updateCall': this.calls().update(update.call); break;
      case 'updateNewCallSignalingData': this.webCalls?.signal(update.call_id,update.data); break;
      case 'updateOption': { if (update.name === 'is_premium' && update.value?._ === 'optionValueBoolean' && typeof update.value.value === 'boolean') { this.premiumOption = update.value.value; this.pushState(); } break; } case 'updateAuthorizationState':
        this.handleAuthorizationState(update.authorization_state ?? {});
        break;
      case 'updateConnectionState':
        this.handleConnectionState(update.state ?? {});
        break;
      case 'updateNewChat':
        if (update.chat?.id != null) this.chats.set(idString(update.chat.id), update.chat);
        break;
      // TDLib no tiene «getChatFolders»: las carpetas existen cuando llegan por aquí. Con este aviso viven
      // las pestañas de la bandeja, el listado de Ajustes y `chat.folderTags`.
      case 'updateChatFolders':
        this.store.setFolders((update.chat_folders ?? []).map((folder: TdObject) => ({
          id: Number(folder.id), title: String(folder.name?.text?.text ?? ''),
          shareable: folder.is_shareable === true, hasLinks: folder.has_my_invite_links === true,
        })));
        this.store.setFolderTags(update.are_tags_enabled === true);
        this.pushState();
        break;
      // Las respuestas rápidas solo existen cuando llegan por aquí: TDLib no tiene un lector de la lista.
      case 'updateQuickReplyShortcuts':
        this.quickReplyOrder = (update.shortcut_ids ?? []).map(Number).filter((id: number) => Number.isSafeInteger(id) && id > 0);
        break;
      case 'updateQuickReplyShortcut':
        if (update.shortcut?.id != null) this.quickReplies.set(Number(update.shortcut.id), update.shortcut);
        break;
      case 'updateQuickReplyShortcutDeleted': {
        const removed = Number(update.shortcut_id);
        this.quickReplies.delete(removed);
        this.quickReplyMessages.delete(removed);
        this.quickReplyOrder = this.quickReplyOrder.filter(id => id !== removed);
        break;
      }
      case 'updateQuickReplyShortcutMessages':
        if (update.shortcut_id != null) this.quickReplyMessages.set(Number(update.shortcut_id), (update.messages ?? []).filter(Boolean));
        break;
      // Mismo caso que las carpetas: los orígenes de Guardados sólo se conocen por este aviso.
      // `order` a cero es Telegram diciendo que el origen dejó de existir.
      case 'updateSavedMessagesTopic': {
        const topic = update.topic;
        if (!topic?.id) break;
        const key = String(topic.id);
        if (positiveNumber(topic.order) === 0) this.savedTopics.delete(key);
        else this.savedTopics.set(key, topic);
        this.releaseSavedTopics();
        break;
      }
      case 'updateChatTitle':
        this.patchChat(update.chat_id, { title: update.title });
        break;
      case 'updateChatPhoto': this.patchChat(update.chat_id, { photo: update.photo }); break;
      case 'updateChatDraftMessage': this.patchChat(update.chat_id, { draft_message: update.draft_message }); break;
      case 'updateChatNotificationSettings': this.patchChat(update.chat_id, { notification_settings: update.notification_settings }); break;
      // `TdSession.java:311`: el lote de avisos se atiende aquí y nada más —en Android tampoco pasa de
      // `PushNotifications.update` (`PushNotifications.java:39-52`)—, así que la web lo usa para lo mismo: mandar la fila al servicio de
      // push del navegador, si es que alguien la pidió con `notifications.enable`.
      case 'updateNotificationGroup': this.push().onNotificationGroup(update); break;
      case 'updateChatIsMarkedAsUnread': this.patchChat(update.chat_id, { is_marked_as_unread: update.is_marked_as_unread }); break;
      case 'updateChatDefaultDisableNotification': this.patchChat(update.chat_id, { default_disable_notification: update.default_disable_notification }); break;
      case 'updateChatIsTranslatable': this.patchChat(update.chat_id, { is_translatable: update.is_translatable }); break;
      case 'updateChatLastMessage':
        this.patchChat(update.chat_id, {
          ...(update.last_message ? { last_message: update.last_message } : { last_message: undefined }),
          ...(Array.isArray(update.positions) ? { positions: update.positions } : {}),
        });
        break;
      case 'updateChatReadInbox': {
        const chatId = idString(update.chat_id);
        this.patchChat(chatId, {
          last_read_inbox_message_id: update.last_read_inbox_message_id,
          unread_count: update.unread_count,
        });
        this.emit({
          type: 'read',
          chatId,
          outbox: false,
          maxId: positiveNumber(update.last_read_inbox_message_id),
          unread: positiveNumber(update.unread_count),
        });
        break;
      }
      // `TdSession.java:411-415`: Telegram avisa de la lectura de un hilo del foro. Si es el abierto, la frontera
      // sube y su contador se calla al alcanzar el último mensaje del tema; la ventana del hilo pierde el divisor
      // cuando la lectura lo cruzó. `is_pinned` del aviso no tiene espejo: la fila del tema no proyecta fijado, por
      // el mismo motivo que el `updateMessageIsPinned` dejado en la ronda ER.
      case 'updateForumTopicInfo': {
        const info=update.info??{};const chatId=idString(info.chat_id);const topicId=positiveNumber(info.forum_topic_id);
        if(chatId&&topicId)void this.touchTopic(chatId,topicId,{closed:info.is_closed===true,name:typeof info.name==='string'?info.name:undefined,owned:info.is_outgoing===true});
        break;
      }
      case 'updateForumTopic': {
        const chatId = idString(update.chat_id);
        const topicId = positiveNumber(update.forum_topic_id);
        if (topicId && this.store.topicRead(chatId, topicId, positiveNumber(update.last_read_inbox_message_id))) this.pushState();
        break;
      }
      case 'updateChatReadOutbox': {
        const chatId = idString(update.chat_id);
        this.patchChat(chatId, { last_read_outbox_message_id: update.last_read_outbox_message_id });
        this.emit({ type: 'read', chatId, outbox: true, maxId: positiveNumber(update.last_read_outbox_message_id), unread: 0 });
        break;
      }
      case 'updateChatPosition': {
        const chatId = idString(update.chat_id);
        const current = this.chats.get(chatId);
        const position = update.position;
        if (!current || !position || typeof position !== 'object') break;
        const listKey = JSON.stringify(position.list ?? null);
        const positions = (Array.isArray(current.positions) ? current.positions : [])
          .filter((item: TdObject) => JSON.stringify(item?.list ?? null) !== listKey);
        if (Number(position.order) !== 0) positions.push(position);
        this.chats.set(chatId, { ...current, positions });
        this.syncChat(chatId);
        break;
      }
      case 'updateChatPermissions':
        this.patchChat(update.chat_id, { permissions: update.permissions });
        break;
      // La barra que Telegram pidió mostrar: descartar el aviso o que aparezco cambia la señal del panel.
      case 'updateChatActionBar':
        this.patchChat(update.chat_id, { action_bar: update.action_bar });
        break;
      // `TdSession.java:428-430`: Android fusiona la identidad en su fila y re-emite la bandeja. Aquí `patchChat`
      // hace las dos cosas, y además va a por el nombre que el chip necesita: `senderName` (`TdSession.java:1319`)
      // dispara `requestUser` cuando no tiene al usuario, así que el aviso se procesa dos veces —la primera pinta el
      // chip con el nombre genérico y la segunda, ya con el perfil leído, lo retaiza— en vez de prometer un dato que
      // aún no está. Si la sesión no cachea el chat, no hay fila que tocar, igual que el `containsKey` de Android.
      case 'updateChatMessageSender': {
        const chatId = idString(update.chat_id);
        if (!this.chats.has(chatId)) break;
        this.patchChat(chatId, { message_sender_id: update.message_sender_id });
        this.enqueueMapping(async () => { await this.ensureSender(update.message_sender_id); this.patchChat(chatId, { message_sender_id: update.message_sender_id }); });
        break;
      }
      case 'updateChatActiveStories': { const row = update.active_stories; if (row?.chat_id != null) { const key = idString(row.chat_id); this.activeStories.set(key, Array.isArray(row.stories) ? row.stories.length : 0); this.syncChat(key); } } break; // `TdSession.java:389`: el aviso trae la lista del chat y Android re-emite la bandeja; aquí se guarda el recuento que `TdSession.java:156` calcula y se re-mapea solo la fila tocada.
      case 'updateChatPendingJoinRequests': this.patchChat(update.chat_id, { pending_join_requests: update.pending_join_requests }); break; // `TdSession.java:422-425`: el recuento vive dentro del `chat`, así que basta fusionar el campo y dejar que la proyección decida si la fila lleva la insignia de `NativeSnapshot.java:94`.
      // El teclado de respuestas vigente: TDLib manda el mensaje completo, que es donde vive el marcado.
      case 'updateChatReplyMarkup': {
        const source = update.reply_markup_message;
        const chatId = idString(update.chat_id);
        // Primero se recuerda el mensaje y después se toca el chat: la proyección que dispara `patchChat`
        // lee el teclado de aquí, y en el orden contrario se quedaría con las filas anteriores.
        if (source && source.reply_markup?._ === 'replyMarkupShowKeyboard' && !source.self_destruct_type && !source.ephemeral_content) this.chatKeyboards.set(chatId, source);
        else this.chatKeyboards.delete(chatId);
        this.patchChat(update.chat_id, { reply_markup_message_id: source ? positiveNumber(source.id) : 0 });
        break;
      }
      case 'updateUser': {
        if (update.user?.id == null) break;
        const userId = idString(update.user.id);
        this.users.set(userId, update.user); if (userId === this.meId && typeof update.user.is_premium === 'boolean') this.premiumOption = update.user.is_premium;
        // `TdSession.java:361-364`: con cada persona Android emite bandeja e historial enteros, porque su fotograma
        // se reconstruye desde cero. Aquí la bandeja y la ventana ya están proyectadas, así que se repinta solo lo
        // que depende de esa persona: el retrato propio (`NativeSnapshot.java:27-28`), la fila de los chats privados y
        // secretos con ella (`:104`, `:113`) y las filas de mensaje que escribió (`:148-151`, `:226`). Nada se pregunta
        // a Telegram: el aviso trae al usuario entero, y lo que el aviso no trae —una persona que no está en la
        // ventana— no se inventa.
        let touched = false;
        if (this.meId && userId === this.meId) { this.store.setSelfStatus(emojiStatusMark(update.user) ?? null); touched = true; }
        for (const [chatId, chat] of this.chats) {
          const type = chat.type ?? {};
          if ((type._ === 'chatTypePrivate' || type._ === 'chatTypeSecret') && idString(type.user_id) === userId) { this.syncChat(chatId); touched = true; }
        }
        if (this.store.paintSender(userId, {
          premium: update.user.is_premium === true,
          emojiStatus: emojiStatusMark(update.user) ?? null,
          photo: profilePhotoMedia(update.user.profile_photo) ?? null,
        })) touched = true;
        if (touched) this.pushState(); // `NativeSnapshot.java:49`: la cuenta propia es la única cuyo Premium cambia la cartera del fotograma.
        break;
      } case 'updateSecretChat': { const row = update.secret_chat; if (row?.id != null) { const key = idString(row.id); this.secretChats.set(key, row); for (const [chatId, chat] of this.chats) if (chat.type?._ === 'chatTypeSecret' && String(chat.type.secret_chat_id ?? '') === key) this.syncChat(chatId); } } break; // `TdSession.java:317`: el aviso guarda la clave y re-emite la lista de chats; aquí se re-mapea solo la fila que miraba a esa clave.
      case 'updateOwnedStarCount': this.rememberStars(update.star_amount); break; // `TdSession.java:504-505`: el saldo lo escribe el aviso, nunca una consulta de la pantalla. `star_amount` es obligatorio en el esquema, así que el `if (!value)` de `:160` no descarta ningún aviso real.
      case 'updateBasicGroup': {
        const row = update.basic_group;
        if (row?.id != null) { const key = idString(row.id); this.basicGroups.set(key, row); this.repaintGroupRows('basic', key); }
        break;
      } case 'updateSupergroup': {
        const row = update.supergroup;
        if (row?.id != null) { const key = idString(row.id); this.supergroups.set(key, row); this.repaintGroupRows('super', key); }
        break;
      } // `TdSession.java:312` guarda el supergrupo y re-emite la lista; aquí se re-mapea solo la fila que lo mira.
      case 'updateNewMessage':
        this.enqueueMapping(() => this.handleNewMessage(update.message));
        break;
      case 'updateMessageContent':
      case 'updateMessageEdited':
      case 'updateMessageInteractionInfo':
        this.enqueueMapping(() => this.handleEdited(update.chat_id, update.message_id));
        break;
      case 'updateDeleteMessages': {
        const chatId = idString(update.chat_id);
        const messageIds = Array.isArray(update.message_ids) ? update.message_ids.map(toSafeNumber) : [];
        if (messageIds.length) this.emit({ type: 'deleted', accountId: this.meId, chatId, messageIds });
        break;
      }
      case 'updateChatAction':
        if (String(update.chat_id) === this.store.activeId()) { this.store.setTyping(update.action?._ === 'chatActionTyping' ? 'Escribiendo…' : ''); this.pushState(); }
        break;
      case 'updateFile':
        // La foto ya está en disco: `mediaReady` lo dice y la interfaz deja de considerarla pendiente.
        if (this.images().observe(update.file ?? {})) this.scheduleFilePush();
        break;
      case 'updateFileDownloads': this.downloads().note(update); break; // `TdSession.java:313`: las tres cifras de la cola entera, sin preguntarlas.
      // `TdSession.java:476-480`: el aviso trae la fila definitiva con su identificador de Telegram y el
      // `old_message_id` del borrador. La ventana se arregla en `applyToStore`, que quita el provisional antes
      // de volcar la buena, igual que el `window.remove` + `putMessage` de Android.
      case 'updateMessageSendSucceeded': void this.uploadStore?.messageFinished(update.message?.chat_id, update.old_message_id).catch(() => undefined);
        this.enqueueMapping(() => this.handleNewMessage(update.message, positiveNumber(update.old_message_id)));
        break;
      case 'updateMessageSendFailed': void this.uploadStore?.messageFailed(update.message?.chat_id, update.old_message_id, update.message?.id).catch(() => undefined);
        // `TdSession.java:481-486`: el mismo cambio de fila, pero la que llega va con `sending_state` fallido
        // y además Android avisa a gritos, porque el texto pudo haber salido de la cuenta. El grito entra por las
        // dos ventanas: `error`, que el store compartido proyecta en `state.error`, y `notice`, que es el campo que
        // la pestaña publicada sí convierte en aviso (`App.tsx:515`) porque su puente solo lee fotogramas `state`.
        this.enqueueMapping(async () => { await this.handleNewMessage(update.message, positiveNumber(update.old_message_id)); this.store.setNotice(SEND_FAILED); this.emit({ type: 'error', message: SEND_FAILED }); });
        break;
      case 'updateDefaultBackground': this.backgrounds().note(update); void this.backgrounds().absorb(this.meId).then(() => this.pushState()); break; // `TdSession.java:318` guarda la fila del modo que dice `for_dark_theme` y emite `appearance`; `NativeBridge.java:127` oye ese aviso, pasa lo oído a la tienda con `rememberCloudBackgrounds` (`:5447-5458`) y cierra con un `schedule()` sin condición —que aquí es este `pushState()`— porque el aspecto se repinta aunque la tienda no cambiara.
      default: break;
    }
  };

  private filePush?: ReturnType<typeof setTimeout>;
  /** Las descargas llegan de golpe (una lista entera de avatares): un repintado por tanda, no por archivo. */
  private scheduleFilePush(): void {
    if (this.filePush) return;
    this.filePush = setTimeout(() => { this.filePush = undefined; if (!this.disposed) this.pushState(); }, 250);
    this.filePush.unref?.();
  }

  private patchChat(chatIdValue: unknown, patch: TdObject) {
    const chatId = idString(chatIdValue);
    const current = this.chats.get(chatId);
    if (!current) return;
    this.chats.set(chatId, { ...current, ...patch });
    this.syncChat(chatId);
  }

  /**
   * La fila del chat no lleva el grupo dentro: `mapTdChat` lo busca en la caché y de ahí saca el tipo de chat
   * (`is_channel`, `is_direct_messages_group`), el puesto propio (`status`), si es foro y los permisos del
   * restringido (`:372-391`). Un `updateSupergroup` que solo escribe la caché deja la fila pintando el canal
   * como grupo, o el puesto de administrador como miembro, hasta que otro aviso toque ese chat. Android no tiene
   * ese problema porque reconstruye la lista entera (`TdSession.java:312`), así que aquí se repinta cada fila que
   * mira al grupo que cambió —los dos tipos, porque el grupo básico también se lee en `:387` y en Android no
   * existe contraparte que lo haga.
   */
  private repaintGroupRows(kind: 'basic' | 'super', groupId: string): void {
    if (!groupId) return;
    for (const [chatId, chat] of this.chats) {
      const type = chat.type ?? {};
      const key = kind === 'super'
        ? (type._ === 'chatTypeSupergroup' ? idString(type.supergroup_id) : '')
        : (type._ === 'chatTypeBasicGroup' ? idString(type.basic_group_id) : '');
      if (key === groupId) this.syncChat(chatId);
    }
  }

  /**
   * `chat.reply_markup_message_id` nombra el mensaje, pero el teclado de respuestas vive dentro de ese mensaje.
   * Al leer el historial se guarda la fila que ya venía, porque TDLib sólo manda `updateChatReplyMarkup` cuando
   * el teclado cambia: un chat abierto antes de este código se quedaría sin teclado.
   */
  private noteKeyboard(chatIdValue: unknown, messages: TdObject[]): void {
    const chatId = idString(chatIdValue);
    const named = positiveNumber(this.chats.get(chatId)?.reply_markup_message_id);
    if (!chatId || !named) return;
    const source = messages.find(message => positiveNumber(message.id) === named);
    if (!source) return;
    const stored = this.chatKeyboards.get(chatId);
    if (source.reply_markup?._ === 'replyMarkupShowKeyboard' && !source.self_destruct_type && !source.ephemeral_content) {
      if (stored === source) return;
      this.chatKeyboards.set(chatId, source);
    } else {
      if (!stored) return;
      this.chatKeyboards.delete(chatId);
    }
    // El historial llegó antes de que existiera el teclado proyectado: hay que volver a pintar la fila del chat.
    this.syncChat(chatId);
  }

  private handleConnectionState(state: TdObject) {
    switch (state._) {
      case 'connectionStateReady': this.setConnection('connected'); break;
      case 'connectionStateUpdating': this.setConnection('updating'); break;
      case 'connectionStateConnecting':
      case 'connectionStateConnectingToProxy': this.setConnection('connecting'); break;
      case 'connectionStateWaitingForNetwork': this.setConnection('offline'); break;
      default: break;
    }
  }

  private handleAuthorizationState(state: TdObject) {
    switch (state._) {
      case 'authorizationStateWaitTdlibParameters':
      case 'authorizationStateWaitEncryptionKey':
        this.setAuth({ step: 'starting' });
        break;
      case 'authorizationStateWaitPhoneNumber':
        this.setAuth({ step: 'phone' });
        break;
      case 'authorizationStateWaitCode': {
        const info = state.code_info ?? {};
        this.setAuth({
          step: 'code',
          codeLength: positiveNumber(info.type?.length) || positiveNumber(info.length) || undefined,
          codeType: codeTypeLabel(info.type),
          codeTimeout: positiveNumber(info.timeout) || undefined,
        });
        break;
      }
      case 'authorizationStateWaitPassword':
        // `NativeSnapshot.java:22`: sin estos tres campos la pantalla no puede ofrecer «Recuperar contraseña»,
        // aunque Telegram diga que hay un correo de recuperación configurado.
        this.setAuth({
          step: 'password',
          passwordHint: typeof state.password_hint === 'string' ? state.password_hint : undefined,
          recoveryAvailable: state.has_recovery_email_address === true,
          recoveryPattern: typeof state.recovery_email_address_pattern === 'string' ? state.recovery_email_address_pattern : '',
        });
        break;
      case 'authorizationStateWaitEmailAddress':
        // `NativeSnapshot.java:18`: el paso tiene nombre propio, no se esconde detrás de «unsupported».
        this.setAuth({ step: 'email' });
        break;
      case 'authorizationStateWaitEmailCode': {
        // `NativeSnapshot.java:21`: la máscara del correo y el largo del código salen del `code_info` del propio
        // estado, que es lo único que permite a la pantalla decir «el código enviado a r*_@d***.com».
        const info = state.code_info ?? {};
        this.setAuth({
          step: 'emailCode',
          emailPattern: typeof info.email_address_pattern === 'string' ? info.email_address_pattern : '',
          codeLength: positiveNumber(info.length) || undefined,
        });
        break;
      }
      case 'authorizationStateWaitRegistration': {
        // `NativeSnapshot.java:23`: el formulario de registro necesita los términos y la edad mínima para
        // poder mostrarlos; `TdSession.java:557-564` los acompaña con `registerUser`.
        const terms = state.terms_of_service;
        const raw = typeof terms?.text?.text === 'string' ? terms.text.text : '';
        this.setAuth({
          step: 'registration',
          minAge: Number.isFinite(terms?.min_user_age) ? Math.max(0, Math.trunc(Number(terms.min_user_age))) : undefined,
          terms: raw ? (raw.length > 4000 ? `${raw.slice(0, 4000)}…` : raw) : undefined,
        });
        break;
      }
      case 'authorizationStateWaitOtherDeviceConfirmation': { // `NativeSnapshot.java:19`: este paso se llama `qr`, no `unsupported`.
        // `NativeSnapshot.java:24` pinta el `link` y solo manda el PNG; `QrCodeImage.java:18-21` hace lo mismo en Android.
        const qr = qrLoginImage(state.link);
        this.setAuth({ step: 'qr', ...(qr ? { qrImage: qr } : { unsupportedReason: 'Telegram dio un enlace de acceso que este cliente no sabe dibujar. Usa el código.' }) });
        break;
      }
      case 'authorizationStateWaitPremiumPurchase':
        this.setAuth({
          step: 'unsupported',
          unsupportedReason: 'Telegram solicita una compra premium en el inicio de sesión. Este flujo no está disponible.',
        });
        break;
      case 'authorizationStateReady':
        // No se anuncia "ready" hasta tener el perfil: el navegador necesita accountId.
        this.setConnection('connected');
        void this.loadMe();
        break;
      case 'authorizationStateLoggingOut':
        this.setAuth({ step: 'closed' });
        break;
      case 'authorizationStateClosing':
      case 'authorizationStateClosed':
        this.setAuth({ step: 'closed' });
        this.setConnection('offline');
        break;
      default:
        break;
    }
  }

  private async loadMe() {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const user = await this.invoke({ _: 'getMe' });
        this.meId = idString(user.id);
        this.users.set(this.meId, user);
        this.store.setSelfPhoto(profilePhotoMedia(user.profile_photo) ?? null);
        // `NativeSnapshot.java:27-28` (`data.put("emojiStatus",ownStatus==null?JSONObject.NULL:ownStatus)`), que
        // `PremiumMark.tsx:35-38` pinta sobre el avatar de la cuenta: `null` es «sin chapa» y clave ausente «`getMe`
        // aún no llegó», igual que con la foto.
        this.store.setSelfStatus(emojiStatusMark(user) ?? null);
        this.setAuth({ step: 'ready', accountId: this.meId, displayName: safeUsername(user) }); await this.primeChats();
        return;
      } catch {
        await delay(400);
      }
    }
    this.setAuth({
      step: 'unsupported',
      unsupportedReason: 'Telegram autorizó la cuenta, pero no se pudo leer el perfil. Cierra la sesión y vuelve a intentarlo.',
    });
  }

  private enqueueMapping(task: () => Promise<void>) {
    this.mappingQueue = this.mappingQueue.then(task).catch(() => undefined);
  }

  private async handleNewMessage(message: TdObject, replaces = 0) {
    if (!message || message.is_scheduled) return;
    const chatId = idString(message.chat_id);
    const chat = await this.ensureChat(chatId);
    if (!chat) return;
    await this.ensureSender(message.sender_id);
    const liveMessage = mapTdMessage(message, this.meId, this.senderName(message.sender_id, chat), chat, citedSource([], this.store.activeMessages(), sender => this.senderName(sender, chat)), this.authorOf(message.sender_id), (sender: TdObject) => this.chatSenderName(sender), forwardNames(this.users, this.chats));
    const last = chat.last_message;
    const newer = !last || positiveNumber(message.date) >= positiveNumber(last.date);
    // TDLib mantiene unread_count mediante updateChatReadInbox; no se duplica aquí.
    const nextChat = newer ? { ...chat, last_message: message } : chat;
    this.chats.set(chatId, nextChat);
    const liveChat = mapTdChat(nextChat, this.meId, this.lookup());
    // `replaces` es el identificador provisional que la fila buena viene a sustituir; sin él el borrador del
    // envío conviviría con el mensaje confirmado hasta recargar el historial.
    this.emit({ type: 'message', message: liveMessage, chat: liveChat, edited: false, ...(replaces ? { replaces } : {}) });
  }

  private async handleEdited(chatIdValue: unknown, messageIdValue: unknown) {
    try {
      const chatId = idString(chatIdValue);
      const messageId = toSafeNumber(messageIdValue);
      const message = await this.invoke({ _: 'getMessage', chat_id: chatId, message_id: messageId });
      if (!message || message._ !== 'message') return;
      const chat = await this.ensureChat(chatId);
      if (!chat) return;
      await this.ensureSender(message.sender_id);
      const liveMessage = mapTdMessage(message, this.meId, this.senderName(message.sender_id, chat), chat, citedSource([], this.store.activeMessages(), sender => this.senderName(sender, chat)), this.authorOf(message.sender_id), (sender: TdObject) => this.chatSenderName(sender), forwardNames(this.users, this.chats));
      const liveChat = mapTdChat(chat, this.meId, this.lookup());
      this.emit({ type: 'message', message: liveMessage, chat: liveChat, edited: true });
    } catch {
      // Un mensaje editado puede haberse borrado antes de la consulta.
    }
  }

  private async ensureChat(chatId: string): Promise<TdObject | undefined> {
    const cached = this.chats.get(chatId);
    if (cached) return cached;
    try {
      const chat = await this.invoke({ _: 'getChat', chat_id: chatId });
      if (chat?._ === 'chat') {
        this.chats.set(chatId, chat);
        return chat;
      }
    } catch {
      // La conversación puede haber sido eliminada o no ser accesible.
    }
    return undefined;
  }

  private async ensureUser(userIdValue: unknown): Promise<TdObject | undefined> {
    const userId = idString(userIdValue);
    const cached = this.users.get(userId);
    if (cached) return cached;
    try {
      const user = await this.invoke({ _: 'getUser', user_id: userId });
      if (user?._ === 'user') {
        this.users.set(userId, user);
        return user;
      }
    } catch {
      // Sin acceso al perfil.
    }
    return undefined;
  }

  private async ensureSender(sender: TdObject | undefined) {
    if (!sender || typeof sender._ !== 'string') return;
    if (sender._ === 'messageSenderUser') await this.ensureUser(sender.user_id);
    else if (sender._ === 'messageSenderChat') await this.ensureChat(idString(sender.chat_id));
  }

  private senderName(sender: TdObject | undefined, chat: TdObject | undefined): string {
    if (!sender) return 'Usuario de Telegram';
    try {
      if (sender._ === 'messageSenderUser') {
        const user = this.users.get(idString(sender.user_id));
        return user?.type?._ === 'userTypeDeleted' ? 'Cuenta eliminada' : (displayName(user) || 'Usuario de Telegram');
      }
      if (sender._ === 'messageSenderChat') {
        const chatId = idString(sender.chat_id);
        const found = this.chats.get(chatId);
        return typeof found?.title === 'string' && found.title.trim() ? found.title : 'Canal de Telegram';
      }
    } catch {
      // Identificador no válido: se usa el texto genérico.
    }
    return chat && typeof chat.title === 'string' && chat.title ? chat.title : 'Usuario de Telegram';
  }

  /**
   * `TdSession.senderName:1310-1316`, la lectura con la que Android pinta el chip de la fila: «Tú» cuando la
   * identidad elegida es la propia, el nombre del usuario si ya está cacheado y «Conversación» para un canal que la
   * sesión aún no leyó. No se reutiliza `senderName` a secas porque esa es la de las filas de mensaje, donde el
   * remitente nunca es uno mismo y por eso no existe la rama del «Tú».
   */
  private chatSenderName(sender: TdObject): string {
    if (sender?._ === 'messageSenderUser') {
      const userId = idString(sender.user_id);
      if (userId === this.meId) return 'Tú';
      const user = this.users.get(userId);
      return user?.type?._ === 'userTypeDeleted' ? 'Cuenta eliminada' : displayName(user) || 'Usuario de Telegram';
    }
    if (sender?._ === 'messageSenderChat') return String(this.chats.get(idString(sender.chat_id))?.title ?? '') || 'Conversación';
    return 'Telegram';
  }

  /**
   * `NativeSnapshot.java:149` y `TdSession.senderPhoto:1318`: la fila de quién escribió, leída del cache de la
   * sesión. Android no pregunta a Telegram por ella —`users` y `chats` son su memoria—, y aquí tampoco: un remitente
   * aún no cacheado sale sin chapa ni avatar, que es lo que la pantalla hace con la clave ausente.
   */
  private authorOf(senderId: TdObject | undefined): TdObject | undefined {
    if (senderId?._ === 'messageSenderUser') return this.users.get(idString(senderId.user_id));
    if (senderId?._ === 'messageSenderChat') return this.chats.get(idString(senderId.chat_id));
    return undefined;
  }

  private lookup(): TdChatLookup {
    return {
      user: (id) => this.users.get(id),
      supergroup: (id) => this.supergroups.get(id),
      basicGroup: (id) => this.basicGroups.get(id),
      keyboard: (id) => this.chatKeyboards.get(id), secret: (id) => this.secretChats.get(id), stories: (id) => this.activeStories.get(id) ?? 0,
      senderName: (sender) => this.chatSenderName(sender),
    };
  }

  private async enrichChat(chat: TdObject) {
    const type = chat.type ?? {};
    try {
      if (type._ === 'chatTypePrivate' || type._ === 'chatTypeSecret') await this.ensureUser(type.user_id);
      else if (type._ === 'chatTypeBasicGroup') {
        const id = idString(type.basic_group_id);
        if (!this.basicGroups.has(id)) {
          const group = await this.invoke({ _: 'getBasicGroup', basic_group_id: id });
          if (group?._ === 'basicGroup') this.basicGroups.set(id, group);
        }
      } else if (type._ === 'chatTypeSupergroup') {
        const id = idString(type.supergroup_id);
        if (!this.supergroups.has(id)) {
          const group = await this.invoke({ _: 'getSupergroup', supergroup_id: id });
          if (group?._ === 'supergroup') this.supergroups.set(id, group);
        }
      }
    } catch {
      // La información del par puede no estar disponible; el chat sigue siendo utilizable.
    }
  }

  private async withChatLock<T>(task: () => Promise<T>): Promise<T> {
    const previous = this.chatLock;
    let release!: () => void;
    this.chatLock = new Promise<void>((resolve) => { release = resolve; });
    await previous;
    try { return await task(); } finally { release(); }
  }

  async getChats(cursor?: string, signal?: AbortSignal): Promise<Page<LiveChat>> {
    this.requireReady();
    const PAGE = 30;
    const MAX = 500;
    return this.withChatLock(async () => {
      signal?.throwIfAborted(); this.store.setChatsLoading(true); this.pushState();
      const offset = cursor ? Number(cursor) : 0;
      if (!Number.isSafeInteger(offset) || offset < 0) {
        throw new TelegramGatewayError(400, 'Página de conversaciones no válida.');
      }
      if (offset >= MAX) {
        this.store.appendChats([], null);
        return { items: [], nextCursor: null };
      }
      const requested = Math.min(offset + PAGE + 1, MAX);
      const chatList = this.store.chatListTd();
      let ids: string[] = [];
      for (let attempt = 0; attempt < 3; attempt++) {
        if (!this.chatExhausted) {
          try {
            await this.invoke({ _: 'loadChats', chat_list: chatList, limit: requested });
          } catch (error) {
            if ((error as { code?: number })?.code === 404) this.chatExhausted = true;
            else throw error;
          }
        }
        signal?.throwIfAborted();
        const list = await this.invoke({ _: 'getChats', chat_list: chatList, limit: requested });
        ids = Array.isArray(list.chat_ids) ? list.chat_ids.map(idString) : [];
        if (ids.length > offset || this.chatExhausted) break;
      }
      const newIds = ids.slice(offset, offset + PAGE);
      const moreLoaded = ids.length > offset + newIds.length;
      const moreRemote = !this.chatExhausted && newIds.length === PAGE;
      const nextOffset = offset + newIds.length;
      const items = await mapWithLimit(newIds, 6, async (id) => {
        signal?.throwIfAborted();
        const chat = await this.ensureChat(id);
        if (!chat) return null;
        await this.enrichChat(chat);
        return mapTdChat(chat, this.meId, this.lookup());
      });
      signal?.throwIfAborted();
      const nextCursor = newIds.length > 0 && (moreLoaded || moreRemote) && nextOffset < MAX
        ? String(nextOffset)
        : null;
      const page: Page<LiveChat> = { items: items.filter((chat): chat is LiveChat => Boolean(chat)), nextCursor };
      if (cursor) this.store.appendChats(page.items, page.nextCursor);
      else this.store.replaceChats(page.items, page.nextCursor);
      return page;
    }).finally(() => { this.store.setChatsLoading(false); this.pushState(); });
  }

  /**
   * La query de la ventana activa: `getChatHistory` para el foro entero y `getForumTopicHistory` para un tema,
   * que es el mismo ternario que Android (`TdSession.java:818-819` y `:849-850`, también en `:903` y `:1075`).
   * `getChatHistory` no sabe de temas: con uno abierto devolvería otras filas y mezclaría dos hilos en la pantalla.
   */
  private historyQuery(chatId: string, from: number, offset: number, limit: number): TdObject {
    const topic = this.store.activeId() === chatId ? this.store.topicId() : 0;
    if (topic) return { _: 'getForumTopicHistory', chat_id: chatId, forum_topic_id: topic, from_message_id: from, offset, limit };
    return { _: 'getChatHistory', chat_id: chatId, from_message_id: from, offset, limit, only_local: false };
  }

  async getMessages(chatId: string, cursor?: string, signal?: AbortSignal): Promise<Page<LiveMessage>> {
    this.requireReady();
    const from = cursor ? Number(cursor) : 0;
    if (cursor && (!Number.isSafeInteger(from) || from <= 0)) throw new TelegramGatewayError(400, 'Página de historial no válida.');
    const response = await this.invoke(this.historyQuery(chatId, from, 0, 40));
    signal?.throwIfAborted();
    const messages = (Array.isArray(response.messages) ? response.messages : []).filter((message: TdObject | null): message is TdObject => Boolean(message && message._ === 'message'));
    const chat = await this.ensureChat(chatId);
    if (chat) await this.enrichChat(chat);
    this.noteKeyboard(chatId, messages);
    await Promise.all([...new Set(messages.map((message: TdObject) => message.sender_id).filter(Boolean).map((sender: TdObject) => JSON.stringify(sender)))].map(async (serialized) => {
      await this.ensureSender(JSON.parse(serialized));
    }));
    signal?.throwIfAborted();
    const items = messages.map((message: TdObject) => mapTdMessage(message, this.meId, this.senderName(message.sender_id, chat), chat, citedSource(messages, this.store.activeMessages(), sender => this.senderName(sender, chat)), this.authorOf(message.sender_id), (sender: TdObject) => this.chatSenderName(sender), forwardNames(this.users, this.chats)));
    const ids = messages.map((message: TdObject) => toSafeNumber(message.id)).filter((id: number) => id > 0);
    const oldest = ids.length ? Math.min(...ids) : 0;
    // TDLib puede devolver menos de 40 aunque haya más historial; el cursor sigue siendo
    // válido hasta que una página llegue vacía.
    const nextCursor = messages.length > 0 && oldest > 0 && (!from || oldest < from) ? String(oldest) : null;
    if (cursor) this.store.prependMessages(chatId, items, nextCursor);
    else this.store.replaceMessages(chatId, items, nextCursor);
    return { items, nextCursor };
  }

  async sendMessage(chatId: string, text: string): Promise<LiveMessage> {
    this.requireReady();
    const chat = await this.ensureChat(chatId);
    if (!chat) throw new TelegramGatewayError(404, 'La conversación ya no está disponible.');
    await this.enrichChat(chat);
    const liveChat = mapTdChat(chat, this.meId, this.lookup());
    if (!liveChat.canSendText) throw new TelegramGatewayError(403, liveChat.readOnlyReason ?? 'No puedes enviar mensajes a esta conversación.');
    const sent = await this.invoke({
      _: 'sendMessage',
      chat_id: chatId,
      input_message_content: {
        _: 'inputMessageText',
        text: { _: 'formattedText', text },
        link_preview_options: { _: 'linkPreviewOptions', is_disabled: true },
        clear_draft: false,
      },
    });
    if (!sent || sent._ !== 'message') throw new TelegramGatewayError(502, 'Telegram no confirmó el envío.');
    await this.ensureSender(sent.sender_id);
    const live = mapTdMessage(sent, this.meId, this.senderName(sent.sender_id, chat), chat, citedSource([], this.store.activeMessages(), sender => this.senderName(sender, chat)), this.authorOf(sent.sender_id), (sender: TdObject) => this.chatSenderName(sender), forwardNames(this.users, this.chats));
    this.chats.set(chatId, { ...chat, last_message: sent });
    this.store.upsertMessage(live);
    this.syncChat(chatId);
    return live;
  }

  async markRead(chatId: string, maxId: number): Promise<void> {
    this.requireReady();
    if (!Number.isSafeInteger(maxId) || maxId <= 0) return;
    // `markReadThrough` (`TdSession.java:1224`): con un tema abierto la lectura es del hilo
    // (`messageSourceForumTopicHistory`), no del chat entero; sin tema, del historial normal. Sin ese `source`
    // TDLib adivina por el estado del chat y marcaría leído un hilo que nadie miró.
    const topic = this.store.activeId() === chatId ? this.store.topicId() : 0;
    await this.invoke({
      _: 'viewMessages', chat_id: chatId, message_ids: [maxId], force_read: true,
      source: { _: topic ? 'messageSourceForumTopicHistory' : 'messageSourceChatHistory' },
    });
    const chat = this.chats.get(chatId);
    if (chat && positiveNumber(chat.last_message?.id) <= maxId) {
      this.chats.set(chatId, { ...chat, unread_count: 0, last_read_inbox_message_id: maxId });
    }
  }

  async setTyping(chatId: string, active: boolean): Promise<void> {
    this.requireReady();
    const chat = this.chats.get(chatId);
    if (!chat) return;
    await this.enrichChat(chat);
    if (!mapTdChat(chat, this.meId, this.lookup()).canSendText) return;
    await this.invoke({ _: 'sendChatAction', chat_id: chatId, action: active ? { _: 'chatActionTyping' } : { _: 'chatActionCancel' } });
  }

  async loginPhone(phone: string): Promise<TelegramWebAuth> {
    if (this.auth.step !== 'phone') throw new TelegramGatewayError(409, 'La sesión no está esperando un número de teléfono.');
    await this.invoke({ _: 'setAuthenticationPhoneNumber', phone_number: phone });
    return this.waitForStepChange('phone');
  }

  async loginCode(code: string): Promise<TelegramWebAuth> {
    if (this.auth.step !== 'code') throw new TelegramGatewayError(409, 'La sesión no está esperando un código.');
    await this.invoke({ _: 'checkAuthenticationCode', code });
    return this.waitForStepChange('code');
  }

  /**
   * `TdSession.java:542-545`: el correo se normaliza en el puente y el tope de espera es de 45 segundos, el
   * doble que el del código, porque aquí es Telegram quien tiene que abrir el buzón. El paso al que se entra
   * después no lo decide el cliente: puede ser «emailCode», «password» o el registro.
   */
  async loginEmail(email: string): Promise<TelegramWebAuth> {
    if (this.auth.step !== 'email') throw new TelegramGatewayError(409, 'La sesión no está esperando un correo electrónico.');
    await this.invoke({ _: 'setAuthenticationEmailAddress', email_address: email });
    return this.waitForStepChange('email');
  }

  /** `TdSession.java:546-549`: el código de correo viaja envuelto en `emailAddressAuthenticationCode`, que es la forma que TDLib espera. */
  async loginEmailCode(code: string): Promise<TelegramWebAuth> {
    if (this.auth.step !== 'emailCode') throw new TelegramGatewayError(409, 'La sesión no está esperando un código de correo.');
    await this.invoke({ _: 'checkAuthenticationEmailCode', code: { _: 'emailAddressAuthenticationCode', code } });
    return this.waitForStepChange('emailCode');
  }

  async loginPassword(password: string): Promise<TelegramWebAuth> {
    if (this.auth.step !== 'password') throw new TelegramGatewayError(409, 'La sesión no está esperando una contraseña 2FA.');
    await this.invoke({ _: 'checkAuthenticationPassword', password });
    return this.waitForStepChange('password');
  }

  /**
   * `TdSession.java:557-564`. El registro es el paso que la web cerraba con un «ve a otro cliente»; TDLib lo
   * resuelve con `registerUser` y el formulario (`App.tsx:1606`) ya estaba escrito. Los dos topes de 64 son los
   * de Android, y la misma frase cubre el nombre vacío y el nombre larguísimo porque el puente tampoco los separa.
   * No se espera el cambio de paso: `authorizationStateReady` llega solo por la actualización, como en el puente.
   */
  async loginRegister(firstName: string, lastName: string): Promise<void> {
    if (this.auth.step !== 'registration') throw new TelegramGatewayError(409, 'El registro ya no está pendiente.');
    const first = firstName.trim(), last = lastName.trim();
    if (!first || first.length > 64 || last.length > 64) throw new TelegramGatewayError(400, 'Escribe tu nombre (obligatorio) y tu apellido (opcional).');
    await this.invoke({ _: 'registerUser', first_name: first, last_name: last, disable_notification: false });
  }

  /**
   * `TdSession.java:566-571`. Telegram responde con otro `authorizationStateWaitPassword` que trae la máscara
   * del correo (`r*_@d***.com`), y esa actualización es la que le sale al navegador por el SSE.
   */
  async loginRecoveryRequest(): Promise<void> {
    if (this.auth.step !== 'password') throw new TelegramGatewayError(409, 'La recuperación solo está disponible cuando Telegram pide la contraseña.');
    await this.invoke({ _: 'requestAuthenticationPasswordRecovery' });
  }

  /** `TdSession.java:573-580`: el código llega al correo, la contraseña nueva se escribe aquí y el resto lo decide Telegram. */
  async loginRecoveryReset(code: string, password: string, hint: string): Promise<void> {
    if (this.auth.step !== 'password') throw new TelegramGatewayError(409, 'La recuperación solo está disponible cuando Telegram pide la contraseña.');
    if (!code.trim()) throw new TelegramGatewayError(400, 'Falta el código de recuperación.');
    if (!password) throw new TelegramGatewayError(400, 'Escribe la nueva contraseña o déjala vacía solo si quieres quitarla.');
    await this.invoke({ _: 'recoverAuthenticationPassword', recovery_code: code.trim(), new_password: password, new_hint: hint.trim() });
  }

  /**
   * `TdSession.java:582-587`: sólo tiene sentido mientras Telegram espera un código, del SMS o del correo, y
   * el aviso «Código reenviado.» es lo único que confirma al usuario que el botón hizo algo, porque el paso no cambia.
   */
  async loginResend(): Promise<void> {
    if (this.auth.step !== 'code' && this.auth.step !== 'emailCode') throw new TelegramGatewayError(409, 'Ahora mismo no se puede reenviar un código.');
    await this.invoke({ _: 'resendAuthenticationCode' });
    this.store.setNotice('Código reenviado.');
  }

  /**
   * Reabrir una base guardada: espera la primera señal real de TDLib. Si la base
   * no estaba cifrada con esta clave, el error llega como paso «unsupported».
   */
  async resume(): Promise<TelegramWebAuth> { return this.waitForStepChange('starting'); }

  private async waitForStepChange(step: TelegramWebAuth['step']): Promise<TelegramWebAuth> {
    if (this.auth.step !== step) return this.authSnapshot();
    await new Promise<void>((resolve) => {
      const finish = () => { clearTimeout(timer); this.authWaiters.delete(finish); resolve(); };
      const timer = setTimeout(finish, 6000);
      timer.unref?.();
      this.authWaiters.add(finish);
    });
    return this.authSnapshot();
  }

  private async cleanupDirectory() {
    try {
      await rm(this.dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    } catch { /* Mejor esfuerzo: Windows puede retener la base unos instantes. */ }
  }

  async dispose(options: { purge?: boolean } = {}): Promise<void> {
    if (this.disposed) return;
    await this.webCalls?.close().catch(()=>undefined);
    this.disposed = true; this.imageStore?.dispose();
    // Los archivos que alguien eligió sin llegar a enviarlos no pueden sobrevivir a la sesión ni
    // quedarse en el disco cuando la persistencia mantiene el directorio autorizado.
    await this.uploadStore?.clear({ preserveInFlight: !(options.purge ?? !this.config.persist) });
    const purge = options.purge ?? !this.config.persist;
    // Borrar la sesión es el equivalente del `RegisterDevice` con token vacío de `PushNotifications.java:25`: se avisa
    // al servicio del navegador y se suelta la marca. Con la persistencia encendida la ventana sigue registrada.
    if (purge) await this.pushStore?.unregister();
    this.setAuth({ step: 'closed' });
    this.listeners.clear();
    this.authWaiters.clear();
    // `NativeBridge.destroy():126` y `syncAccount():128` tiran el catálogo: las claves mintadas con la cuenta que
    // se va no pueden seguir valiendo para la que viene.
    this.webCatalog.clear(); this.secretChats.clear(); this.activeStories.clear(); /** `TdSession.java:340`: el reset tira `secretChats` y `activeStories` con el resto del estado de la cuenta; una huella o un anillo de historias de la cuenta que se va no pueden pintarse en la que viene. */
    // Una página de orígenes a medio esperar no puede dejar la promesa del RPC colgada hasta el plazo.
    this.releaseSavedTopics();
    const client = this.client;
    this.client = null;
    if (client && !client.isClosed()) {
      try {
        // Solo se revoca ante el cierre de sesión pedido por el usuario; apagar el servidor
        // con la persistencia activada debe dejar la autorización intacta para reanudarla.
        if (purge && this.meId) await withTimeout(client.invoke({ _: 'logOut' }).catch(() => undefined), 8000);
      } catch { /* La revocación puede fallar sin red. */ }
      try {
        // close espera a authorizationStateClosed y libera los descriptores de la base.
        await withTimeout(client.close().catch(() => undefined), 8000);
      } catch { /* Se intenta destroy a continuación. */ }
      if (!client.isClosed()) {
        try {
          await withTimeout(client.invoke({ _: 'destroy' }).catch(() => undefined), 4000);
        } catch { /* La carpeta se intenta borrar igualmente. */ }
      }
    }
    if (purge) await this.cleanupDirectory();
  }

  private readonly webSearches = new Map<string, { key: string; offset: number }>();
  /** Con qué cuenta y con qué filtro se pidió la última página del registro de llamadas de esta sesión. */
  private readonly webCallLog = { owner: '', missed: false, offset: '' };
  /**
   * `linkOwner`/`linkChat`/`linkRevoked`/`linkOffsetDate`/`linkOffsetLink` de `NativeBridge.java:61`: con qué
   * cuenta, en qué chat y en qué pestaña se cortó la última página de enlaces de invitación.
   */
  private readonly webInvites = { owner: '', chat: '', revoked: false, date: 0, link: '' };
  /**
   * La compartida en directo de esta sesión, los cuatro campos del puente hechos objeto (`liveChat`, `liveMessage`,
   * `livePeriod` y `liveAnswer`/`pending` de `NativeBridge.java:4829-4833`). No se persiste: Android la pierde al
   * cerrar la app y aquí se pierde al cerrar la sesión, que es lo que hace que la segunda compartida se niegue con
   * su frase y no con un silencio.
   */
  private readonly webLive = { chat: '', message: 0, period: 0, expiresAt: 0, pending: false };
  /**
   * Las baldosas del selector que esta sesión listó de verdad (`NativeCatalog.mint:111`): la clave opaca que ve la
   * pantalla apunta al contenido que devolvió TDLib, nunca a un identificador escrito desde el navegador. Android la
   * tira al cambiar de cuenta y al destruir el puente (`NativeBridge.java:126` y `:128`); `dispose` hace lo propio,
   * que es el mismo ciclo de vida.
   */
  private readonly webCatalog = new Map<string, CatalogSelection>();
  /**
   * Lotes de resultados inline y selecciones de chat pendientes, bajo un token opaco. `getInlineQueryResults`
   * no recuerda nada entre llamadas: sin guardar la respuesta aquí la web no podría pedir la página siguiente
   * ni enviar la tercera fila de la lista que ya se mostró, y el visitante no manda resultados inventados.
   */
  private readonly webInlineBatches = new Map<string, WebInlineBatch>();
  private readonly webInlineSelections = new Map<string, WebInlineSelection>();
  /**
   * Los anuncios patrocinados del chat abierto, crudos tal como los devolvió TDLib: `sponsored.open` necesita la
   * dirección del patrocinador y `sponsored.report` su bandera de denuncia, y ninguna de las dos puede llegar
   * escrita por quien usa la consola. La generación corta las respuestas tardías de un chat ya cerrado.
   */
  private readonly webSponsoredAds = new Map<string, TdObject>();
  private readonly webSponsoredReports = new Map<string, WebSponsoredReport>();
  /**
   * Las historias que esta sesión abrió, por su clave `chat:historia`: `story.close` solo escribe sobre una de
   * estas, igual que el `openStoryViews` de Android (`NativeBridge.java:64`), que se vacía al cambiar de cuenta.
   */
  private readonly webStoryViews = new Set<string>();
  /** El asistente de denuncia abierto, con los `bytes` del motivo y los mensajes ofertados: ver `web-report.ts`. */
  private readonly webReportFlows = new Map<string, WebReportFlow>();
  private sponsoredGeneration = 0;
  private async primeChats(): Promise<void> {
    try { await this.getChats(); }
    catch { if (!this.disposed) { this.store.setError('No se pudieron cargar las conversaciones. Actualiza la lista para reintentar.'); this.pushState(); } }
  }
  private imageStore?: WebImageStore;
  /** El almacén de archivos de esta sesión. Su `changed` es el `schedule()` del puente: un archivo que cae solo, cae en pantalla. */
  private images(): WebImageStore { return this.imageStore ??= new WebImageStore(this.dir, query => this.invoke(query), () => this.scheduleFilePush()); }
  private uploadStore?: WebUploadStore;
  private filterStore?: WebSearchFilterStore; /** `AgeAccessStore.java:26`: el recibo de edad, en el directorio de la sesión. */ private ageStore?: WebAgeStore; /** `PushNotifications.java:21`: el `enabled` y las ventanas registradas de esta sesión. */ private pushStore?: WebPushManager; /** `TelegramCache.java:64`: la política de caché de esta cuenta, en el directorio privado de la sesión. */ private cacheStore?: WebCacheStore; /** `NativeBridge.java:66`: las facturas de Stars abiertas en esta sesión, con su techo de doce y su plazo de dos minutos (`web-stars.ts`). */ private webPendingStars = new Map<string, WebPendingStarPayment>(); /** `NativeBridge.java:5437-5439`: los dos huecos de fondo de esta cuenta, con la dueña dentro del JSON. */ private backgroundStore?: WebBackgroundSlotStore;
  /** Guardado en el directorio privado de la sesión: es la equivalencia del `SharedPreferences` de Android. */
  private filters(): WebSearchFilterStore { return this.filterStore ??= new WebSearchFilterStore(join(this.dir, 'search-filters.json')); } /** `TelegramCache.java:76-83`: el JSON con los cuatro campos normalizados y sus cien excepciones. */ cache(): WebCacheStore { return this.cacheStore ??= new WebCacheStore(join(this.dir, 'cache-policy.json')); } /** `AccountBackgrounds.java:113-157` sobre `web-backgrounds.ts`: el JSON de los dos huecos, en el directorio privado de la sesión. */ backgrounds(): WebBackgroundSlotStore { return this.backgroundStore ??= new WebBackgroundSlotStore(join(this.dir, 'backgrounds.json'), () => this.pushState()); } // el segundo argumento es el `schedule()` de `NativeBridge.java:127`, que es lo que re-publica el aspecto cuando cae la tienda
  /**
   * `PushNotifications.java:21-25`: la marca `enabled` y las suscripciones del aparato, que en Android viven en las
   * preferencias `notifications` y aquí en `push.json`, dentro del mismo directorio privado de la sesión y con el
   * mismo `0600` de `filters()`. Su retrato es el que `NativeSnapshot.java:44` mete en el fotograma.
   */
  push(): WebPushManager {
    return this.pushStore ??= new WebPushManager(join(this.dir, 'push.json'), {}, {
      // `PushNotifications.java:35`, `:39`: sin recibo de edad no se avisa a nadie, y un chat silenciado a mano se calla.
      ageAllowed: () => ageGranted(this),
      muted: chat => this.explicitlyMuted(chat),
      changed: () => this.pushState(),
    });
  }
  /** `ChatNotificationPolicy.java:7-10`: el silencio que puso alguien, no el que viene de fábrica. */
  private explicitlyMuted(chatId: string): boolean {
    const settings = this.chats.get(chatId)?.notification_settings as TdObject | undefined;
    return !!settings && settings.use_default_mute_for !== true && Number(settings.mute_for ?? 0) > 0;
  }
  /**
   * `TdSession.java:120` proyecta `accessState()` y `:122` expone el almacén con `ageStore()`: el recibo de edad y residencia de esta sesión de navegador, con su
   * archivo dentro del directorio privado. Android lo sella con clave de `AndroidKeyStore`
   * (`AgeAccessStore.java:51-58`); aquí manda el modo `0600` sobre el directorio `0700`, como `filters()`.
   */
  age(): WebAgeStore { return this.ageStore ??= new WebAgeStore(ageAccessFile(this.dir)); }
  /**
   * `NativeBridge.java:500`: la declaración escribe el recibo, el puente responde el estado nuevo y `schedule()`
   * lo empuja. Sin stream —la web solo lo abre con sesión activa— la pantalla aplica la respuesta que acaba de
   * recibir, que es el mismo objeto.
   */
  async declareAccess(params: Record<string, unknown>): Promise<unknown> {
    const next = await this.age().declare(params);
    this.pushState();
    return next;
  }
  /** Directorio de la sesión: lo que se sube aquí solo lo lee TDLib y lo borra el cierre de sesión. */
  uploads(): WebUploadStore { return this.uploadStore ??= new WebUploadStore(this.dir, () => telegramUploadLimit(this.wallet().premium)); }

  async readWebImage(id: number): Promise<{ bytes: Buffer; mime: string }> {
    this.requireReady();
    return this.images().read(id);
  }
  /**
   * Lo que pide `/media/:id`. La foto devuelve sus bytes porque hay que mirar qué imagen es; el documento
   * devuelve su ruta, porque un archivo de 64 MB cabe en el disco del visitante pero no en la memoria del
   * proceso que responde.
   */
  async readWebMedia(id: number): Promise<{ bytes?: Buffer; path?: string; mime: string; size?: number }> {
    this.requireReady();
    const store = this.images();
    if (store.docInfo(id)) { const file = await store.stream(id); return { path: file.path, mime: file.mime, size: file.size }; }
    const image = await store.read(id);
    return { bytes: image.bytes, mime: image.mime };
  }

  private async projectWebMessages(messages: TdObject[]) {
    return mapWithLimit(messages, 6, async message => {
      const chat = await this.ensureChat(idString(message.chat_id));
      await this.ensureSender(message.sender_id);
      const row = messageRow(mapTdMessage(message, this.meId, this.senderName(message.sender_id, chat), chat, citedSource(messages, this.store.activeMessages(), sender => this.senderName(sender, chat)), this.authorOf(message.sender_id), (sender: TdObject) => this.chatSenderName(sender), forwardNames(this.users, this.chats)));
      this.rememberMedia(row);
      return row;
    });
  }

  /** Orígenes de Guardados en el orden de Telegram: `order` descendente y, a igualdad, id descendente. */
  private savedTopicList(): TdObject[] {
    return [...this.savedTopics.values()]
      .sort((left, right) => Number(right.order ?? 0) - Number(left.order ?? 0) || Number(right.id ?? 0) - Number(left.id ?? 0));
  }

  /** El aviso llega después de la respuesta: sin esta espera la primera página de orígenes iría vacía. */
  private releaseSavedTopics(): void {
    if (!this.savedTopicWaiters.size) return;
    const waiters = [...this.savedTopicWaiters];
    this.savedTopicWaiters.clear();
    waiters.forEach(wait => wait());
  }

  /**
   * Pide una tanda más de orígenes y espera a que TDLib los anuncie. El 404 es Telegram diciendo que ya no
   * hay más: a partir de ahí la sesión deja de insistir y la página se da por cerrada.
   */
  private async loadSavedTopics(): Promise<void> {
    if (this.savedTopicsEnd) return;
    const known = this.savedTopics.size;
    try { await this.invoke({ _: 'loadSavedMessagesTopics', limit: 40 }); }
    catch (error) {
      if (Number((error as { code?: unknown })?.code) === 404) { this.savedTopicsEnd = true; return; }
      throw error;
    }
    if (this.savedTopics.size !== known) return;
    await new Promise<void>(resolve => {
      const timer = setTimeout(() => { this.savedTopicWaiters.delete(wait); resolve(); }, 2_000);
      const wait = () => { clearTimeout(timer); resolve(); };
      this.savedTopicWaiters.add(wait);
    });
  }

  private async loadAround(chatId: string, messageId: number): Promise<void> {
    this.requireReady();
    const result = await this.invoke(this.historyQuery(chatId, messageId, -20, 40));
    const raw: TdObject[] = (result.messages ?? []).filter(Boolean);
    for (const message of raw) await this.ensureSender(message.sender_id);
    this.noteKeyboard(chatId, raw);
    const chat = this.chats.get(chatId);
    this.store.replaceMessages(chatId, raw.map(message => mapTdMessage(message, this.meId, this.senderName(message.sender_id, chat), chat, citedSource(raw, this.store.activeMessages(), sender => this.senderName(sender, chat)), this.authorOf(message.sender_id), (sender: TdObject) => this.chatSenderName(sender), forwardNames(this.users, this.chats))), raw.length ? String(raw.at(-1)!.id) : null);
    this.store.setHistoryLatest(chatId, false);
    this.pushState();
  }

  async webOperation(method: string, params: Record<string, unknown>): Promise<unknown> {
    this.requireReady();
    if(method.startsWith('call.'))return this.calls().operation(method,params);
    if (method === 'media.load') {
      const id = params.id;
      if (typeof id !== 'number' || !Number.isSafeInteger(id) || id <= 0) throw new TelegramGatewayError(400, 'Imagen no válida.');
      // Un documento se manda a TDLib y se espera al aviso, como `NativeMediaStore.load` (`NativeMediaStore.java:104`);
      // una foto se baja aquí mismo, que es lo que hace el `<img>` del navegador cuando llega su turno.
      const store = this.images();
      if (store.docInfo(id)) await store.prepare(id); else await this.readWebImage(id);
      this.pushState(); return true;
    }
    return executeWebOperation({
      invoke: query => this.invoke(query),
      activeId: () => this.store.activeId(),
      // Las cinco manos del envío (`TdSession.java:63-64`, `:154-159`, `:1106-1135`): la marca de «enviando», su
      // lectura, la duda del vencimiento y su reconocimiento; las dos escrituras empujan el fotograma al navegador.
      markSending: (chat, on) => { this.store.markSending(chat, on); this.pushState(); },
      markUncertain: (chat) => { this.store.markUncertainSend(chat); this.pushState(); },
      uncertainNow: (chat) => this.store.uncertainSend(chat), isSending: (chat) => this.store.isSending(chat),
      acknowledgeUncertain: (chat) => this.store.acknowledgeUncertainSend(chat),
      selfId: () => this.meId, rememberStars: (amount: TdObject | undefined) => this.rememberStars(amount), wallet: () => this.wallet(),
      searches: this.webSearches,
      callLog: this.webCallLog,
      invites: this.webInvites,
      live: this.webLive,
      catalog: this.webCatalog, pendingStars: this.webPendingStars, secretOf: (chat: TdObject | undefined) => (chat?.type?._ === 'chatTypeSecret' ? this.secretChats.get(String(chat.type.secret_chat_id ?? '')) : undefined),
      inlineBatches: this.webInlineBatches,
      inlineSelections: this.webInlineSelections,
      sponsoredAds: this.webSponsoredAds,
      sponsoredReports: this.webSponsoredReports,
      storyViews: this.webStoryViews,
      retrySponsored: () => this.retrySponsored(),
      reportFlows: this.webReportFlows,
      history: () => this.store.activeMessages() as unknown as TdObject[],
      openChat: (id, messageId, topicId) => this.openChat(id, messageId, topicId),
      // La ventana del tema la manda la sesión (`TdSession.java:969` `openTopic`, `:980` `closeTopic`,
      // `:993-1000` los tres avisos), nunca el visitante: qué tema está abierto decide de qué hilo se lee y a
      // qué hilo se escribe.
      openTopic: topic => this.showTopic(topic),
      closeTopic: () => this.closeTopic(),
      touchTopic: (chat, topic, patch) => this.touchTopic(chat, topic, patch),
      topicOf: () => this.store.topicId(),
      canSendChat: (chat, topic) => this.canSendChat(chat, topic),
      closeChat: async () => {
        const id = this.store.activeId();
        if (id) await this.invoke({ _: 'closeChat', chat_id: id });
        // `TdSession.closeChat` sube la generación: un patrocinado que llegue después del cierre ya no tiene pantalla.
        this.sponsoredGeneration += 1;
        this.webSponsoredAds.clear();
        this.store.setActive(''); this.pushState();
      },
      refreshChat: async id => {
        const chat = await this.invoke({ _: 'getChat', chat_id: id });
        this.chats.set(id, chat); if (chat.type?._ === 'chatTypeSupergroup') this.supergroups.delete(String(chat.type.supergroup_id)); await this.enrichChat(chat);
        this.store.upsertChat(mapTdChat(chat, this.meId, this.lookup())); this.pushState();
      },
      refreshHistory: () => this.refreshHistory(),
      projectMessages: messages => this.projectWebMessages(messages),
      chatFolders: () => this.store.folderList(),
      folderTags: () => this.store.folderTags(),
      savedTopics: () => this.savedTopicList(),
      savedTopicsEnded: () => this.savedTopicsEnd,
      loadSavedTopics: () => this.loadSavedTopics(),
      quickReplies: () => ({ order: this.quickReplyOrder, shortcuts: this.quickReplies, messages: this.quickReplyMessages }),
      loadQuickReplies: async () => { await this.invoke({ _: 'loadQuickReplyShortcuts' }).catch(() => undefined); },
      loadQuickReplyMessages: async shortcut => { await this.invoke({ _: 'loadQuickReplyShortcutMessages', shortcut_id: shortcut }).catch(() => undefined); },
      chatOf: chatId => this.ensureChat(chatId), chatKnown: chatId => this.chats.has(chatId), // la GG necesita saber cuáles faltan, como `session.chat(id)==null` de `NativeBridge.java:4298`
      userOf: userId => this.ensureUser(userId),
      uploads: () => this.uploads(),
      searchFilters: () => this.filters(), cachePolicy: () => this.cache(), push: () => this.push(), backgrounds: () => this.backgrounds(),
      publishImages: items => { for (const item of items) this.images().remember(item); },
      documents: this.images(), downloads: () => this.downloads(), bots: () => this.bots(), botCall: this.botCall,
      // `NativeBridge.java:846`: reanuda cada archivo de `media.failedIds()` sin esperar los bytes y avisa a la
      // pantalla con su `schedule()`. El brazo vive en `web-operations.ts`; aquí solo está la capacidad de la sesión.
      retryMedia: () => { const retried = this.images().retry(); this.pushState(); return retried; },
      // `NativeSnapshot.java:27-28`: el retrato propio trae foto y chapa del mismo `getMe`, y la chapa exige el
      // usuario fresco —`emojiStatus.set` cambia justo eso—, así que la respuesta se guarda además en el cache.
      refreshSelf: async () => { const me = await this.invoke({ _: 'getMe' }); if (me?.id != null) this.users.set(idString(me.id), me); this.store.setSelfPhoto(profilePhotoMedia(me?.profile_photo) ?? null); this.store.setSelfStatus(emojiStatusMark(me) ?? null); this.pushState(); },
    }, method, params);
  }

  private downloadStore?: WebDownloadStore;
  /**
   * Las cuatro cifras de la cola, la pausa y el JSON de las reglas por red (`NativeBridge.java:629-638`). El
   * tamaño de cada archivo y el título de su chat los da la sesión en el momento de armar la página, igual que
   * Android desde sus dos cachés (`TdSession.java:628` y `:631`); lo único que se guarda son las reglas, porque
   * Telegram no deja leerlas fijadas.
   */
  private downloads(): WebDownloadStore {
    return this.downloadStore ??= new WebDownloadStore(this.dir, query => this.invoke(query), id => String(this.chats.get(id)?.title ?? ''));
  }

  private botStore?: WebBotStore;
  /**
   * El token cifrado de un bot administrado (`BotAccounts.java:12-24` y `TdSession.java:151`). Android lo guarda
   * junto a sus otros dos archivos privados; aquí vive en el directorio de la sesión, cifrado con la misma clave
   * que abre la base de TDLib y con el id de la cuenta metido en el texto autenticado, de modo que el archivo de
   * otra persona no descifra. La red no pasa por la sesión: `botCall` llama a `api.telegram.org` desde el
   * proceso del gateway y nunca recibe una URL del navegador.
   */
  private bots(): WebBotStore {
    return this.botStore ??= new WebBotStore(this.dir, this.encryptionKey);
  }
  /** `BotApi.java:33-36` y `:57`: el host fijo, los veinte segundos de plazo y la respuesta de como mucho 64 KB. */
  private readonly botCall: BotCaller = callBotApi(httpsTransport);
/** Fresh server-side check; callers cannot bypass closed-topic or member restrictions. */
  async canSendChat(chatIdValue: string, topicIdValue = 0): Promise<boolean> {
    try {
      if (!this.meId) return false;
      const chatId=idString(chatIdValue),topicId=Number.isSafeInteger(topicIdValue)&&topicIdValue>0?Math.floor(topicIdValue):0;
      let chat=this.chats.get(chatId);if(!chat)chat=await this.invoke({_:'getChat',chat_id:chatId});if(!chat)return false;
      const type=chat.type??{},typeId=String(type._??'');const supergroupId=typeId==='chatTypeSupergroup'?idString(type.supergroup_id):'';
      const basicGroupId=typeId==='chatTypeBasicGroup'?idString(type.basic_group_id):'';const userId=typeId==='chatTypePrivate'||typeId==='chatTypeSecret'?idString(type.user_id):'';
      const baseLookup=this.lookup();
      let supergroup=supergroupId?baseLookup.supergroup(supergroupId):undefined;let basicGroup=basicGroupId?baseLookup.basicGroup(basicGroupId):undefined;let user=userId?baseLookup.user(userId):undefined;
      if(supergroupId&&!supergroup)supergroup=await this.invoke({_:'getSupergroup',supergroup_id:supergroupId});
      if(basicGroupId&&!basicGroup)basicGroup=await this.invoke({_:'getBasicGroup',basic_group_id:basicGroupId});
      if(userId&&!user)user=await this.invoke({_:'getUser',user_id:userId});
      const lookup:TdChatLookup={...baseLookup,supergroup:(id)=>id===supergroupId?supergroup??baseLookup.supergroup(id):baseLookup.supergroup(id),basicGroup:(id)=>id===basicGroupId?basicGroup??baseLookup.basicGroup(id):baseLookup.basicGroup(id),user:(id)=>id===userId?user??baseLookup.user(id):baseLookup.user(id)};
      if(!mapTdChat(chat,this.meId,lookup).canSendText)return false;
      if(!topicId||!supergroup?.is_forum||typeId!=='chatTypeSupergroup')return true;
      const topic=await this.invoke({_:'getForumTopic',chat_id:chatId,forum_topic_id:topicId});const info=topic.info??{};
      const status=supergroup.status;const canManageTopics=status?._==='chatMemberStatusCreator'||status?._==='chatMemberStatusAdministrator'&&status.rights?.can_manage_topics===true;
      return closedForumTopicCanSend(info.is_closed===true,info.is_outgoing===true,canManageTopics);
    }catch{return false;}
  }

  }

/** `result.messages == null ? new TdApi.Message[0]` (`TdSession.java:822`): la página vacío es vacío, no `undefined`. */
function tdPage(response: TdObject): TdObject[] {
  return (Array.isArray(response?.messages) ? response.messages : [])
    .filter((message: TdObject | null): message is TdObject => Boolean(message && message._ === 'message'));
}

/**
 * `unreadOffset` (`TdSession.java:873-876`): TDLib cuenta el propio mensaje de la frontera dentro del offset
 * negativo, así que sin el uno extra la página empezaría en el segundo no leído y el divisor quedaría fuera.
 * El tope de 99 es el de Android: más que la página de cien no se pide nunca.
 */
export function unreadOffset(unread: number, hasBoundary: boolean): number {
  if (!hasBoundary) return 0;
  return -Math.min(Math.max(unread, 0) + 1, 99);
}

/**
 * `firstAfter` (`TdSession.java:877-881`): el entrante más viejo por encima de la frontera leída. Con él la
 * pantalla pinta el divisor sobre su mensaje; sin él, la ventana se abre sin raya.
 */
function firstAfter(page: TdObject[], boundary: number): number {
  let anchor = 0;
  for (const message of page) {
    const id = toSafeNumber(message?.id);
    if (message?.is_outgoing === true || id <= boundary) continue;
    if (anchor === 0 || id < anchor) anchor = id;
  }
  return anchor;
}

/**
 * `firstUnreadFromEnd` (`TdSession.java:883-897`): sin frontera de lectura el divisor es el enésimo entrante
 * contando desde el último mensaje. TDLib no garantiza el orden de la página, por eso Android recoge los ids
 * entrantes en un conjunto ordenado antes de descartar los `unread - 1` más nuevos.
 */
export function firstUnreadFromEnd(page: TdObject[], unread: number): number {
  if (!page.length) return 0;
  const incoming: number[] = [];
  let oldest = 0;
  for (const message of page) {
    const id = toSafeNumber(message?.id);
    if (!id) continue;
    if (oldest === 0 || id < oldest) oldest = id;
    if (message.is_outgoing !== true) incoming.push(id);
  }
  if (!incoming.length) return oldest;
  const sorted = [...new Set(incoming)].sort((left, right) => left - right);
  let skip = Math.max(unread, 1) - 1;
  while (skip-- > 0 && sorted.length > 1) sorted.pop();
  return sorted[sorted.length - 1];
}

/** `newestId` (`TdSession.java:898-902`): el id más alto de la página, 0 si está vacía. */
function newestId(page: TdObject[]): number {
  return page.reduce((newest, message) => Math.max(newest, toSafeNumber(message?.id)), 0);
}
