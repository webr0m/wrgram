import { randomUUID } from 'node:crypto'; import type { WebWallet } from '@wrgram/telegram';
import type { WebPushManager } from './web-push'; import { loadAlbum } from './web-album'; // la ronda FC mueve la lectura del álbum al módulo que espeja `NativeBridge.java:4066-4071`
import { TelegramGatewayError, extractContent } from './tdlib';
import { REPORT_TTL, rememberReport, sameReport, sponsorLink, sponsoredOptions, sponsoredSettingsDto, sponsoredStep, SPONSORED_ACCOUNT, SPONSORED_BAD_OPTION, SPONSORED_FAILED, SPONSORED_GONE, SPONSORED_NOT_ACTIVE, SPONSORED_NO_LINK, SPONSORED_OPTION_STALE, SPONSORED_PREMIUM_HIDE, SPONSORED_PREMIUM_SETTING, SPONSORED_STEP, type WebSponsoredReport } from './web-sponsor';
import { newReportFlow, reportCandidates, reportConfirm, reportFlowBusy, reportFlowLive, reportKind, reportMessagesStep, reportOptionsStep, reportPicked, reportTextStep, takeReportText, REPORT_BAD_STEP, REPORT_CHAT_CHANGED, REPORT_CLOSED, REPORT_FLOWS, REPORT_FLOW_TTL, REPORT_HISTORY_MOVED, REPORT_MANY_STEPS, REPORT_NEED_TEXT, REPORT_NO_CANDIDATES, REPORT_NO_CHAT, REPORT_NO_MESSAGE, REPORT_OPEN, REPORT_SECRET, REPORT_STALE, REPORT_STEPS, REPORT_TEXT, type WebReportFlow } from './web-report';
import { linkArm, linkBoostUrl, linkInvite, linkInvitePreview, linkJoinOutcome, linkLimit, linkPaid, linkStickerName, linkTitle, linkUsername, normalizeTelegramLink, LINK_BAD_BOT, LINK_BAD_BOOST, LINK_BAD_MESSAGE, LINK_BAD_STICKER, LINK_BAD_STORY, LINK_BAD_USER, LINK_BOOST_TITLE, LINK_DRAFT, LINK_NOT_BOT, LINK_NOT_SUPER, LINK_NOT_TELEGRAM, LINK_NO_BOOST, LINK_NO_MESSAGE, LINK_PAID, LINK_STALE, LINK_TITLE, LINK_UNKNOWN, LINK_UNSUPPORTED, LINK_UNPAID } from './web-links';
import { LOCATION_PROTECTED, LIVE_ALREADY, LIVE_IN_FLIGHT, liveExpiresAt, liveHeading, livePeriod, STORY_ACTOR, STORY_DELETE, STORY_EDIT, STORY_FORMAT, STORY_SECRET, STORY_VISIBILITY, liveStopError, locationOpenLink, sharedStoryTarget, storyActorKey, storyInteractionsDto, storyKey, storyOpenDto, storyReactionType, storyReactionsDto, storyMedia, EMOJI_NO_EFFECT, clickEmojiQuery, emojiPlayBlocked } from './web-extras';
import { fromTdDraft, fromTdEntities, recorta, toTdText, type TdValue } from './web-text'; import { toTdQuote } from './web-quote'; import { deleteProblem, retryProblem, UNSENT_ACCOUNT, UNSENT_NOT_ALLOWED, UNSENT_NOT_LOADED } from './web-unsent'; import { CHANNEL_LIMIT, CHAT_SCAN, FEED_ACCOUNT, PER_CHANNEL, feedRow, isChannelChat, mergeFeed } from './web-feed'; import { documentArchive, documentText, type WebDocumentReader } from './web-documents'; import { JOIN_CURSOR_STALE, JOIN_NAME, JOIN_NOT_GROUP, JOIN_NO_READ, JOIN_NO_WRITE, JOIN_PAGE, JOIN_SELF, joinCursor, joinOffset, joinPage, joinRow } from './web-joinrequests';
import type { WebUpload, WebUploadStore } from './web-uploads'; import { GIF_DENIED, VIDEO_NOTE_DENIED, VOICE_DENIED, VOICE_SILENT_WAVEFORM } from './web-uploads'; import { DOWNLOAD_PAGE, downloadFileId, downloadOffset, downloadPresets, downloadQuery, downloadSource, onlyActive, onlyCompleted, type WebDownloadStore } from './web-downloads';
import type { WebSearchFilterStore } from './web-settings'; import type { BotCaller } from './web-botapi'; import { validToken } from './web-botapi'; import type { WebBotStore } from './web-bots'; import { BOT_ACTION_PREP, BOT_ACTION_SUPER, BOT_BAD_FORMAT, BOT_CIPHER_FAILED, BOT_EDIT_EMPTY, BOT_EMPTY, BOT_AUTHOR, BOT_CHAT_MOVED, BOT_ACCOUNT_CALL, BOT_ACCOUNT_RETRY, BOT_ACCOUNT_SAVED, BOT_ACCOUNT_STORED, BOT_DELETE_MOVED, BOT_FATHER_NOT, BOT_FATHER_VERIFY, BOT_MOVED, BOT_NAME_LIMIT, BOT_NO_CONFIG, BOT_NOT_A_BOT, BOT_NO_USERNAME, BOT_NOT_SUPER, BOT_NO_NETWORK, BOT_NO_STORE, BOT_OTHER_TOKEN, BOT_PICK, BOT_POSTS_PAGE, BOT_POSTS_SUPER, BOT_PUBLISH_MOVED, BOT_PUBLISH_PREP, BOT_READ_FAILED, BOT_SELF_DESTRUCT, BOT_STALE, BOT_TEXT_LIMIT, BOT_TEXT_ONLY, BOT_TOO_LONG, BOT_TOKEN_LIMIT, BOT_TOPIC, BOT_UNREADABLE, botPostRow, botPublishProblem, botRecordDto, botTextPayload, botUsername, sameBot } from './web-bots'; import { CACHE_BAD_CATEGORY, CACHE_CHAT_SCAN_LIMIT, CACHE_CHAT_UNCLEANABLE, CACHE_DETAILS_LIMIT, CACHE_GIB, CACHE_STORAGE_GONE, WebCacheStore, cacheAgeSweep, cacheBreakdown, cacheBuckets, cacheChatKind, cacheQuotaSweep, cacheRetentionsTied, cacheSweepQuery, cacheUniformSweep, storageDays, storageDto, type WebCachePolicy } from './web-cache'; import { BG_ACCOUNT, BG_BAD_ID, BG_NOTHING, WebBackgroundSlotStore, backgroundRow, backgroundRows, bgAngleOf, bgFillType } from './web-backgrounds';
import { safetyDismissible, safetyNotice, safetySignals } from './web-safety'; import { postStory } from './web-stories'; import { CONTACTS_IMPORT_EMPTY, importContacts, importMatched } from './web-contacts'; import { storyAlbum } from './web-albums'; // la ronda FH baja los nueve brazos de álbumes al módulo que espeja `NativeBridge.java:434-446`
import {
  giftAvailable, giftCanSend, giftCatalog, giftMessage, giftOffset, giftPage, giftFilters, giftModels,
  giftPreview, giftReceivedId, giftReceivedIds, giftReceivedItem, giftReceivedPage, giftSymbols, giftUpgradeResult,
} from './web-gifts';
import {
  PREMIUM_FEATURES_SOURCE, paidRevenueDto, premiumFeaturesDto, premiumLimitDto, premiumLimitType,
} from './web-premium'; import { STORE_PURCHASE_UNAVAILABLE, STAR_NO_TARGET, STAR_PAY_ALREADY, STAR_PAY_BAD_FORM, STAR_PAY_BAD_PLAN, STAR_PAY_BAD_TOKEN, STAR_PAY_CARD_UNAVAILABLE, STAR_PAY_CHANGED, STAR_PAY_EXPIRED, STAR_PAY_INVOICE_FALLBACK, STAR_PAY_MAX, STAR_PAY_NO_MESSAGE, STAR_PAY_NO_PRODUCT, STAR_PAY_NO_STARS, STAR_PAY_PAID_FALLBACK, STAR_PAY_REJECTED, STAR_PAY_SWITCHED, STAR_PAY_TEXT_MAX, STAR_PAY_TTL, STAR_TITLE_MAX, premiumGiftCodeDto, premiumGiftOptionDto, starAmount, starDirection, starGiftCode, starLimit, starOffset, starOwnerInput, starPage, starPassword, starPaymentOptionDto, starPurchaseDone, starRevenueDto, starSubscriptionsPage, starSubscriptionId, starToken, starTransactionsDto, type WebPendingStarPayment } from './web-stars'; import { SECRET_NOT_HUMAN, SECRET_NOT_PERSON } from './web-secret';
import {
  BUSINESS_ADDRESS, BUSINESS_LINK, BUSINESS_TEXT, BUSINESS_TITLE, BUSINESS_ZONE, awaySchedule, botRights,
  businessBotDto, businessLinkDto, businessProfileDto, businessText, inactivityDays, openingHours,
  quickAddText, quickMessagesDto, quickName, quickRepliesDto, quickTextEditable, recipientsInput, requiredText,
} from './web-business';
import {
  CALL_LOG_CHAT_LIMIT, CALL_LOG_LIMIT, CALL_LOG_STALE_CURSOR, callLabel, callMatches, callMore, callOffset,
  callPage, callParticipants, callRow, isCall,
} from './web-calllog'; import { threadLoad } from './web-thread'; import { scopeSave, scopesRead } from './web-scopes'; import { groupStatsDto, statsExplain, STATS_BROKEN, STATS_CHANGED, STATS_NOT_A_COMMUNITY } from './web-statistics'; // la FN baja los dos brazos de alcances al módulo que espeja `ScopeSettings.java:14-242`; la FO baja las estadísticas de comunidad desde el que espeja `GroupChatStats.java:26-101` // la ronda EZ baja el hilo de comentarios al gateway y la FN los dos brazos de alcances al módulo que espeja `ScopeSettings.java:14-242`
import {
  INVITE_BAD_URL, INVITE_DEFAULT_NAME, INVITE_FOREIGN, INVITE_FOREIGN_REVOKE, INVITE_GONE, INVITE_NAME, INVITE_NO_LINK,
  INVITE_PAGE, INVITE_PERMISSION, INVITE_PRIMARY, INVITE_REVOKED, INVITE_SCOPE, INVITE_STALE, INVITE_SUBSCRIPTION,
  INVITE_URL, inviteCursor, inviteEditable, inviteExpiration, invitePage, inviteProblem, inviteRow, inviteValidUrl,
} from './web-invites';
import {
  BUTTON_GONE, INLINE_BAD_INDEX, INLINE_MOVED, INLINE_RESULTS, INLINE_STALE, INLINE_TTL, KEYBOARD_CHANGED, KEYBOARD_SIDE,
  NEEDS_NATIVE_PICKER, SELECTION_STALE, appendResults, callbackAnswer, commandRows, commandsPayload,
  copyAnswer, inlineBatchDto, inlineHasTarget, inlineResultsDto, inlineSelectionDto, inlineTargetAllowed, inlineToken,
  markupButton, menuButton, rememberInline, sameInlineTypes, type WebInlineBatch, type WebInlineSelection,
} from './web-keyboard';
import { chatPhotoMedia, profilePhotoMedia, stickerMedia, thumbnailMedia } from '@wrgram/telegram'; import { currentKindOf, mediaEditProblem, staleUpload, wantedKindOf } from './web-media-edit'; import { EMPTY_SEARCH, FILTER_EMPTY, FILTER_MENTION, MENTIONS_OUTSIDE_CHAT, SEARCH_PAGE, searchRow, searchTitles } from './web-search'; // la GG espeja globalSearch y su título de chat // la FF espeja las cuatro guardas de MessageMediaEdit antes de escribir el medio nuevo
import {
  CONTACT_NOT_ADDABLE, SAFETY_ACCOUNT, SAFETY_NOTHING_PENDING, SAFETY_NO_PASSWORD,
  SAFETY_READ_FAILED, SAFETY_SET_UNREADABLE, contactDraft, contactUnusable, ownerProblem, passwordDto,
  passwordField, passwordReadable, privateUserId, recoveryCode, recoveryEmail,
} from './web-account-safety';
import {
  ADD_ADDED, ADD_BATCH, ADD_MAX_FORWARD, ADD_REJECTED, ADD_SCOPE, ADD_UNCLEAR, ADD_UNCONFIRMED, ALREADY_INSIDE, BASIC_LIMIT, NO_DURATION, NO_PROMOTE,
  NO_RESTRICT, ROSTER_ORDER, ROSTER_TOO_LONG, ROSTER_UNSUPPORTED, UNBAN_HINT,
  addForward, addOutcome, addProblem, basicBanProblem, botDefaults, canInviteMembers,
  canPromoteMembers, canRestrictMembers, failedToBotReason, failedToAddReason, invitedName, memberDto, memberRights, namedFailure,
  ownedBotDto, permissionsDto, permissionsInput, promotableBotStatus, requestedRights, RESTRICTED_PERMISSIONS,
  grantedRight, rosterMatches, rosterNote, rosterOrder, rosterStatus, rosterUsername, rosterVisible, sanctionUntil,
  statusInside, mayRemove, membershipApplicable, statusBlocked, statusCreator, ownershipMoment, successorId,
  MEMBERSHIP_UNSUPPORTED, MEMBERSHIP_INSIDE, MEMBERSHIP_OUTSIDE, MEMBERSHIP_BLOCKED, MEMBERSHIP_UNKNOWN, MEMBERSHIP_ACCOUNT,
} from './web-members';
import type { WebMedia } from '@wrgram/telegram';
import {
  CATALOG_ACCOUNT, CATALOG_FIELDS, CATALOG_GIF_BOT, CATALOG_GIF_CHAT, CATALOG_GIF_SAVED, CATALOG_GIF_SEARCH,
  CATALOG_GIPHY, CATALOG_INLINE_ITEMS, CATALOG_ITEMS, CATALOG_PACKS, CATALOG_SELECTOR, CATALOG_SELECTIONS,
  CATALOG_STALE, CATALOG_STICKERS, catalogAnimation, catalogInlineResult, catalogPack, catalogSticker,
  chatSendsExpressions, chatSendsText, selectionProblem, stickerSource, type CatalogSelection,
} from './web-catalog';
import {
  APPS_ACCOUNT_CHANGED, APPS_BOT_CHAT, APPS_BOT_UNAVAILABLE, APPS_NO_MAIN, APPS_NO_URL,
  BUILT_IN_FIELD, BUILT_IN_UNKNOWN, MENU_BOT_UNAVAILABLE, MENU_CHANGED, MENU_NO_APP, MENU_NO_LAUNCH, MENU_NOT_PRIVATE,
  MINI_APP_BOT, MINI_APP_NO_CHAT, MINI_APP_NOT_BOT, MINI_APP_SECRET, botUsable, builtInApp, builtInAppsJson, hasMainWebApp, sideMenu, webAppParameters,
} from './web-builtapps'; import { ADMIN_EVENT_LIMIT, ADMIN_NO_CHAT, ADMIN_NO_SENDER, ADMIN_NO_USER, ADMIN_NOT_SUPER, ADMIN_SELF, adminEventFilters, adminEventRow } from './web-adminevents'; import { PHONE_SHAPE, checkPhoneCodeQuery, phoneCodeInfo, phoneField, phoneCodeField, resendPhoneCodeQuery, sendPhoneCodeQuery } from './web-phone'; import { BOOST_APPLY_FAILED, BOOST_FEATURES_FAILED, BOOST_LEVEL_FAILED, BOOST_LINK_FAILED, BOOST_SLOTS_FAILED, BOOST_STATUS_FAILED, boostChannel, boostFeatures, boostLevel, boostLevelFeatures, boostLink, boostNow, boostSlotIds, boostSlots, boostStatus, boostTarget, boostTry } from './web-boosts';

export interface WebOperationContext {
  invoke(query: TdValue): Promise<TdValue>;
  activeId(): string;
  selfId(): string;
  /** Las cinco manos del envío (`TdSession.java:63-64`, `:154-159`): la marca de «enviando», su lectura, la de dudoso y su reconocimiento. */
  markSending?(chatId: string, on: boolean): void; isSending?(chatId: string): boolean;
  markUncertain?(chatId: string): void;
  uncertainNow?(chatId: string): boolean;
  acknowledgeUncertain?(chatId: string): void;
  openChat(id: string, messageId?: number, topicId?: number): Promise<void>;
  closeChat(): Promise<void>;
  /**
   * Las cuatro manos de la sesión sobre el tema abierto: `openTopic` (`TdSession.java:963`), `closeTopic`
   * (`:980`), los avisos de la barra (`topicClosed`/`topicRenamed`/`topicDeleted`, `:993-999`) y el número del
   * tema en el que se escribe (`activeTopic`, `:78`). Sin ellas `forum.open` sería una lectura que no cambia la
   * pantalla y un mensaje enviado dentro de un tema caería en el foro general.
   */
  openTopic?(topic: TdValue): Promise<void>;
  closeTopic?(): Promise<void>;
  touchTopic?(chatId: string, topicId: number, patch: { closed?: boolean; name?: string; deleted?: boolean; owned?: boolean }): Promise<void>;
  topicOf?(): number;
  /** Revalidate current Telegram permissions immediately before a write. */
  canSendChat?(chatId: string, topicId?: number): Promise<boolean>;
  /**
   * La ubicación en directo abierta por esta sesión, que son los cuatro campos del puente (`liveChat`,
   * `liveMessage`, `livePeriod` y la respuesta pendiente de `NativeBridge.java:4833`, más `liveAnswer` de `:4830`)
   * hechos objeto. Vive en la sesión y no en Telegram: Android tampoco lo guarda, y con `expiresAt` a cero se lee el
   * «sin límite» de `LiveLocationPolicy.java:26`. El puente web no renueva la ubicación —no tiene sensor—, así que la
   * marca sirve para lo que sirve en el puente: negar la segunda compartida y saber qué fila se apaga.
   */
  live?: { chat: string; message: number; period: number; expiresAt: number; pending: boolean };
  /**
   * Las quinientas selecciones de `NativeCatalog.java:17`, colgadas del puente y no del visitante: `mint` (`:111`)
   * guarda aquí el contenido o la pareja consulta-resultados y `send.catalog` solo lee lo que ya está en el mapa, así
   * que una pantalla no puede pedirle al gateway que publique un `file_id` escrito a mano.
   */
  catalog?: Map<string, CatalogSelection>; /** `NativeBridge.java:66`: las facturas de Stars que esta sesión abrió y aún no confirma ni cancela, con sus doce plazas (`:2965`) y su plazo de dos minutos (`PendingStarsPayment`, `:117`). El visitante manda el vale opaco que el puente emitió (`:2963`) y no puede inventar ni el importe ni el formulario. */ pendingStars?: Map<string, WebPendingStarPayment>;
  refreshChat(id: string): Promise<void>;
  refreshHistory(): Promise<unknown>;
  projectMessages(items: TdValue[]): Promise<TdValue[]>;
  searches?: Map<string, { key: string; offset: number }>; secretOf?: (chat: TdValue | undefined) => TdValue | undefined; /** `TdSession.java:728` + `:733`: el brazo de envío pregunta por el estado del acuerdo de clave a la sesión, no al visitante, y solo en un chat secreto. */
  /**
   * Con qué cuenta y con qué filtro se pidió la última página del registro de llamadas. `searchCallMessages`
   * devuelve un cursor opaco que seguiría siendo un texto válido aunque la lista haya cambiado, y mezclar dos
   * registros distintos en una pantalla es peor que decir «vuelve a abrirlo».
   */
  callLog?: { owner: string; missed: boolean; offset: string };
  /**
   * Con qué cuenta, en qué chat, en qué pestaña y con qué corte se pidió la última página de enlaces de invitación
   * (`linkOwner`/`linkChat`/`linkRevoked`/`linkOffsetDate`/`linkOffsetLink` de `NativeBridge.java:61`). El cursor de
   * `getChatInviteLinks` es un texto que sigue siendo válido aunque el chat haya cambiado: sin esta marca la pantalla
   * mezclaría dos listas de enlaces distintos.
   */
  invites?: { owner: string; chat: string; revoked: boolean; date: number; link: string }; /** `NativeBridge.java:60` y `:3607`: con qué cuenta, en qué chat y con qué última fila se emitió el marcador de la cola de ingreso. El cursor de `getChatJoinRequests` es un `chatJoinRequest` cualquiera y seguiría siendo válido aunque la cola hubiera cambiado; sin la marca, la pantalla mezclaría dos listas o repetiría página. */ joinQueue?: { owner: string; chat: string; user: string; date: number };
  /**
   * Lotes de resultados inline y selecciones de chat pendientes de esta sesión, bajo un token opaco que emite
   * el puente. `getInlineQueryResults` responde una vez y olvida: sin guardarlo aquí no se puede pedir la
   * página siguiente ni enviar la tercera fila de la lista ya mostrada, y el visitante no manda resultados.
   */
  inlineBatches?: Map<string, WebInlineBatch>;
  inlineSelections?: Map<string, WebInlineSelection>;
  /**
   * Los anuncios patrocinados del chat abierto, crudos como los devolvió TDLib, y los pasos de denuncia en curso
   * bajo un token opaco. La dirección del patrocinador y los bytes de la opción los publica Telegram: la pantalla
   * manda posiciones, nunca un identificador que pueda escribirse a mano en la consola.
   */
  sponsoredAds?: Map<string, TdValue>;
  sponsoredReports?: Map<string, WebSponsoredReport>;
  /**
   * Las historias que esta sesión abrió, con la clave `chat:historia` de Android (`NativeBridge.java:365` y su
   * `openStoryViews` de `NativeBridge.java:64`). `closeStory` solo se manda sobre una historia abierta: sin la marca
   * la pantalla cerraría una fila que nunca vio, y Telegram apuntaría una visita que no hubo.
   */
  storyViews?: Set<string>;
  /** `TdSession.retrySponsoredMessages`: tira los anuncios leídos y los vuelve a pedir para el chat abierto. */
  retrySponsored?(): void;
  /**
   * La denuncia de un chat o de un mensaje, abierta bajo un token opaco. Telegram responde paso a paso («elige
   * motivo», «añade detalles», «señala mensajes») y entre paso y paso pasan minutos: el motivo en `bytes` y la
   * lista de mensajes ofertados se quedan aquí, porque `reportChat` con unos ids escritos a mano denunciaría lo
   * que la persona no vio. Es el mismo `reporting` de Android, pero en el servidor.
   */
  reportFlows?: Map<string, WebReportFlow>;
  /** Mensajes cargados del chat abierto, para ofertar los candidatos de `reportChatResultMessagesRequired`. */
  history?(): TdValue[];
  /**
   * Respuestas rápidas de Business, tal como las fue contando Telegram: el orden anunciado, la ficha de cada
   * atajo y los mensajes que ya se trajeron. `loadQuickReplyShortcuts` no devuelve lista: la empuja por avisos,
   * así que la pantalla pregunta, espera el siguiente aviso y vuelve a preguntar.
   */
  quickReplies?(): { order: number[]; shortcuts: Map<number, TdValue>; messages: Map<number, TdValue[]> };
  loadQuickReplies?(): Promise<void>;
  loadQuickReplyMessages?(shortcut: number): Promise<void>;
  /**
   * Las carpetas anunciadas por `updateChatFolders`. TDLib no tiene un método para pedir la lista, así que
   * el cache de la sesión es la única fuente: si todavía no llegó, la bandeja se queda sin pestañas.
   */
  chatFolders?(): { id: number; title: string; shareable: boolean; hasLinks: boolean }[];
  folderTags?(): boolean;
  /**
   * Orígenes de Guardados tal como los anunció `updateSavedMessagesTopic`, ya en el orden de Telegram.
   * TDLib no tiene un método que devuelva la lista: sin este cache la pantalla de orígenes no tiene de dónde leer.
   */
  savedTopics?(): TdValue[];
  /** Pide una tanda más de orígenes y espera a que lleguen; `savedTopicsEnded` dice si Telegram dio la lista por cerrada. */
  loadSavedTopics?(): Promise<void>;
  savedTopicsEnded?(): boolean;
  /** Chat crudo de la sesión, del cache o de Telegram: los títulos de los orígenes no los inventa el visitante. */
  chatOf?(chatId: string): Promise<TdValue | undefined>; chatKnown?(chatId: string): boolean; /** `session.chat(id)!=null` de `NativeBridge.java:4298`: el tope de veinte cuenta las conversaciones que faltan, no las que ya están. */
  /**
   * Persona cruda, del cache de la sesión o de Telegram. Una lista de miembros se pinta con nombres, y el
   * nombre lo escribe Telegram: ni el puente lo deduce del id ni el visitante lo manda.
   */
  userOf?(userId: string): Promise<TdValue | undefined>;
  /**
   * Bytes que la persona eligió en el navegador y aún no han salido hacia Telegram. Lo que viaja desde
   * la interfaz es un vale opaco emitido por `POST /v1/telegram/upload`: la ruta del disco la conoce
   * solo el servidor, así que un cliente no puede pedirle a TDLib que lea un archivo ajeno.
   */
  uploads?(): WebUploadStore;
  /**
   * Los filtros de búsqueda que la persona guardó en esta sesión. Es preferencia suya, no dato de Telegram:
   * viaja por el puente porque el navegador puede cambiar de dispositivo y el miniPC es lo único que lo recuerda.
   */
  searchFilters?(): WebSearchFilterStore;
  /**
   * Anuncia ids de imagen para que `/api/v1/telegram/media/:id` los sirva. Una miniatura de pack de stickers
   * no es descargable hasta que alguien la publica, igual que ocurre con las fotos de los mensajes.
   */
  publishImages?(items: (WebMedia | undefined)[]): void;
  /** Vuelve a leer `getMe` para que el avatar recién publicado o borrado llegue a la interfaz. */
  refreshSelf?(): Promise<void>; /** Los bytes y el mime que la sesión anunció de sus documentos: `media.text` y `media.archive` leen de aquí, nunca de una ruta escrita por el visitante. */ documents?: WebDocumentReader; /** `NativeBridge.java:846`: reanuda la lista de descargas fallidas de la sesión y avisa a la pantalla; devuelve cuántas volvió a pedir. */ retryMedia?(): number; /** Dueña de las cuatro cifras de la cola, de la pausa y del JSON de las reglas por red: los diez brazos de `NativeBridge.java:629-638` leen de aquí. */ downloads?: () => WebDownloadStore; /** `BotAccounts.java`: el registro cifrado del bot propio de esta sesión, con su `read`/`write`/`clear`. Los once brazos de `NativeBridge.java:812-813` y `:820-828` leen y escriben solo aquí. */ bots?: () => WebBotStore; /** Único camino hacia api.telegram.org (`BotApi.java`): la llamada que confirma un token y la que publica. */ botCall?: BotCaller; /** `TelegramCache.java:64` y `NativeBridge.java:878`: la política de caché de esta cuenta, en el directorio privado de la sesión. */ cachePolicy?: () => WebCacheStore; /** `NativeBridge.java:3069` y `:3077`: las dos lecturas de la cartera que refrescan el saldo de la sesión. Aquí se guarda (`TdSession.java:160`) y desde aquí se proyecta (`NativeSnapshot.java:47-49`): el brazo no decide qué se pinta. */ rememberStars?: (amount: TdValue | undefined) => void; /** `NativeSnapshot.java:47-49`: el pago preparado muestra el saldo con el que Telegram va a cobrar, y ese saldo lo cachea la sesión (`TdSession.java:90`); el brazo lo lee, nunca lo pregunta. */ wallet?: () => WebWallet; /** `PushNotifications.java:21-25`: las ventanas de navegador registradas para avisar a esta sesión, con su marca y su identidad VAPID. Los tres brazos de `NativeBridge.java:520-522` leen y escriben solo aquí; ningún número de Telegram se toca. */ push?: () => WebPushManager; /** `NativeBridge.java:5437-5439` y `AccountBackgrounds.java:113-157`: la tienda de los dos huecos —claro y oscuro— con la dueña dentro, en el directorio privado de la sesión. */ backgrounds?: () => WebBackgroundSlotStore;
}

function invalid(message = 'Los parámetros de la operación no son válidos.'): never { throw new TelegramGatewayError(400, message); }
function id(value: unknown): string {
  if (typeof value !== 'string' || !/^-?(?:0|[1-9]\d{0,19})$/.test(value) || value === '0') invalid('Identificador no válido.');
  return value;
}
function integer(value: unknown, minimum: number, maximum: number, fallback?: number): number {
  if (value === undefined && fallback !== undefined) return fallback;
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < minimum || value > maximum) invalid();
  return value;
}
function messageId(value: unknown): number {
  const raw = id(value);
  return integer(Number(raw), 1, Number.MAX_SAFE_INTEGER);
}
function boolean(value: unknown, fallback?: boolean): boolean {
  if (value === undefined && fallback !== undefined) return fallback;
  if (typeof value !== 'boolean') invalid();
  return value;
}
function text(value: unknown, maximum: number, empty = false): string {
  if (typeof value !== 'string' || value.length > maximum || (!empty && !value.trim())) invalid();
  return value;
}
function username(value: unknown): string {
  const name = text(value, 33, true).replace(/^@/, '');
  if (name && !/^[a-zA-Z][a-zA-Z0-9_]{3,31}$/.test(name)) invalid('Nombre de usuario no válido.');
  return name;
}
function ids(value: unknown): number[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > 100) invalid('Selecciona entre 1 y 100 mensajes.');
  return [...new Set(value.map(messageId))].sort((left, right) => left - right);
}
function chatId(context: WebOperationContext, params: TdValue): string {
  return id(params.chatId ?? context.activeId());
}
/**
 * El chat de un panel que se abre desde otra ficha. La interfaz comparte bundle con Android, donde estos
 * métodos resuelven `target(params)` sobre `id`; leer aquí la conversación abierta cerraría un panel
 * distinto del que se miraba.
 */
function panelChat(context: WebOperationContext, params: TdValue): string {
  return id(params.chatId ?? params.id ?? context.activeId());
}
const FILTERS: Record<string, string> = {
  '': 'Empty', photos: 'Photo', videos: 'Video', photoVideo: 'PhotoAndVideo',
  documents: 'Document', audio: 'Audio', voice: 'VoiceNote', videoNotes: 'VideoNote',
  animations: 'Animation', links: 'Url', polls: 'Poll', mentions: 'Mention', // `NativeBridge.java:193`; `pinned` no está en `messageFilter:180-196` y cae en su default de `:194`
};
function filter(value: unknown): TdValue {
  const key = value === undefined ? '' : text(value, 32, true);
  if (!Object.hasOwn(FILTERS, key)) invalid('Filtro de búsqueda no válido.');
  return { _: `searchMessagesFilter${FILTERS[key]}` };
}
const nameOf = (user: TdValue) => [user.first_name, user.last_name].filter(Boolean).join(' ') || 'Usuario de Telegram';
const activeUsername = (user: TdValue) => user.usernames?.editable_username ?? user.usernames?.active_usernames?.[0] ?? '';

/** Chats de una carpeta: el visitante manda ids de conversación; TDLib quiere números. */
function folderChats(value: unknown): number[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 200) invalid('La lista de chats de la carpeta no es válida.');
  return [...new Set(value.map(item => Number(id(String(item)))))];
}

/** `chatFolder$Input` a partir de la ficha que edita la interfaz. Los nombres de TDLib no los elige el visitante. */
function folderInput(params: TdValue): TdValue {
  const flag = (key: string) => boolean(params[key], true);
  return {
    _: 'chatFolder',
    name: { _: 'chatFolderName', text: { _: 'formattedText', text: text(params.title, 60), entities: [] }, animate_custom_emoji: false },
    color_id: integer(params.colorId, -1, 6, -1),
    is_shareable: boolean(params.shareable, false),
    pinned_chat_ids: folderChats(params.pinned),
    included_chat_ids: folderChats(params.included),
    excluded_chat_ids: folderChats(params.excluded),
    exclude_muted: boolean(params.excludeMuted, false),
    exclude_read: boolean(params.excludeRead, false),
    exclude_archived: boolean(params.excludeArchived, false),
    include_contacts: flag('includeContacts'),
    include_non_contacts: flag('includeNonContacts'),
    include_bots: flag('includeBots'),
    include_groups: flag('includeGroups'),
    include_channels: flag('includeChannels'),
  };
}

/** La misma ficha en el formato que lee `InboxTabs`/`SettingsPage` (listas de ids como texto). */
function folderDraft(folderId: number, folder: TdValue): TdValue {
  const list = (key: string) => (Array.isArray(folder[key]) ? folder[key] : []).map(String);
  return {
    id: folderId, title: String(folder.name?.text?.text ?? ''), shareable: folder.is_shareable === true,
    colorId: Number(folder.color_id ?? -1),
    includeContacts: folder.include_contacts === true, includeNonContacts: folder.include_non_contacts === true,
    includeBots: folder.include_bots === true, includeGroups: folder.include_groups === true, includeChannels: folder.include_channels === true,
    excludeMuted: folder.exclude_muted === true, excludeRead: folder.exclude_read === true, excludeArchived: folder.exclude_archived === true,
    included: list('included_chat_ids'), excluded: list('excluded_chat_ids'), pinned: list('pinned_chat_ids'),
  };
}

/** `t.me/addlist/…` con o sin protocolo, o el hash solo: nada más se le presenta a TDLib. */
function folderInviteLink(value: unknown): string {
  const raw = text(value, 256).trim().replace(/^https?:\/\//i, '').replace(/^www\./i, '');
  const hash = /^t\.me\/addlist\/([A-Za-z0-9_-]{1,64})$/.exec(raw)?.[1] ?? (/^[A-Za-z0-9_-]{1,64}$/.test(raw) ? raw : '');
  if (!hash) invalid('El enlace de carpeta no tiene el formato t.me/addlist/…');
  return `https://t.me/addlist/${hash}`;
}

async function peer(context: WebOperationContext, chat: TdValue): Promise<TdValue> {
  return {
    id: String(chat.id), title: chat.title ?? '', type: chat.type?._ === 'chatTypeSupergroup' && chat.type.is_channel ? 'channel' : chat.type?._ === 'chatTypeBasicGroup' || chat.type?._ === 'chatTypeSupergroup' ? 'group' : 'private',
    supported: chat.type?._ !== 'chatTypeSecret', bot: chat.type?._ === 'chatTypePrivate' && (await context.invoke({ _: 'getUser', user_id: String(chat.type.user_id) })).type?._ === 'userTypeBot',
  };
}

/** `senderDto` de Android: el nombre lo escribe Telegram y un remitente que no es persona ni canal se queda fuera. */
async function senderRow(context: WebOperationContext, item: TdValue): Promise<TdValue | null> {
  const sender = item?.sender;
  const kind = sender?._ === 'messageSenderUser' ? 'user' : sender?._ === 'messageSenderChat' ? 'chat' : '';
  const senderId = kind === 'user' ? String(sender?.user_id ?? '') : kind === 'chat' ? String(sender?.chat_id ?? '') : '';
  if (!kind || !senderId || senderId === '0') return null;
  const value = kind === 'user' ? await context.invoke({ _: 'getUser', user_id: senderId }).catch((): TdValue => ({})) : await context.invoke({ _: 'getChat', chat_id: senderId }).catch((): TdValue => ({}));
  const name = kind === 'user' ? nameOf(value) : String(value.title ?? 'Chat de Telegram');
  const photo = kind === 'user' ? profilePhotoMedia(value.profile_photo&&{...value.profile_photo,big:undefined}) : chatPhotoMedia({photo:value.photo&&{...value.photo,big:undefined}}); if(photo)context.publishImages?.([photo]);
  return { kind, id: senderId, name, premium: item.needs_premium === true, ...(photo?{photo}:{}) };
}

/** Dos identidades son la misma cuando son del mismo tipo y llevan el mismo id. */
function sameSender(left: TdValue | null | undefined, right: TdValue | null | undefined): boolean {
  if (!left || !right || typeof left._ !== 'string' || left._ !== right._) return false;
  const value = (item: TdValue) => String(item._ === 'messageSenderUser' ? item.user_id ?? '' : item.chat_id ?? '');
  return value(left) === value(right) && value(left) !== '';
}

/** La misma comprobación, pero contra la fila ya proyectada para la interfaz. */
const sameRow = (row: TdValue, sender: TdValue | null | undefined): boolean =>
  !!sender && row.kind === (sender._ === 'messageSenderUser' ? 'user' : 'chat')
  && String(row.id) === String(sender._ === 'messageSenderUser' ? sender.user_id ?? '' : sender.chat_id ?? '');

async function profile(context: WebOperationContext, chat: TdValue): Promise<TdValue> {
  const base = { id: String(chat.id), title: chat.title ?? '', username: '', bio: '' };
  if (chat.type?._ === 'chatTypePrivate') {
    const userId = String(chat.type.user_id);
    const [user, full] = await Promise.all([context.invoke({ _: 'getUser', user_id: userId }), context.invoke({ _: 'getUserFullInfo', user_id: userId })]);
    return { ...base, username: activeUsername(user), usernames: user.usernames?.active_usernames ?? [], bio: full.bio?.text ?? '', bioEntities: fromTdEntities(full.bio), bot: user.type?._ === 'userTypeBot', phone: user.phone_number ?? '', premium: user.is_premium === true, blocked: full.block_list?._ === 'blockListMain' };
  }
  const supergroup = chat.type?._ === 'chatTypeSupergroup';
  const full = await context.invoke(supergroup ? { _: 'getSupergroupFullInfo', supergroup_id: String(chat.type.supergroup_id) } : { _: 'getBasicGroupFullInfo', basic_group_id: String(chat.type.basic_group_id) });
  const group = supergroup ? await context.invoke({ _: 'getSupergroup', supergroup_id: String(chat.type.supergroup_id) }) : null;
  return { ...base, username: activeUsername(group ?? {}), bio: full.description ?? '', memberCount: full.member_count ?? full.members?.length ?? 0, administratorCount: full.administrator_count, canViewMembers: full.can_get_members === true, isForum: group?.is_forum === true };
}

function sendOptions(params: TdValue): TdValue {
  const silent = boolean(params.silent, false);
  let scheduling_state: TdValue | null = null;
  if (params.schedule !== undefined && params.schedule !== '' && params.schedule !== 0) {
    if (params.schedule === 'online') scheduling_state = { _: 'messageSchedulingStateSendWhenOnline' };
    else scheduling_state = { _: 'messageSchedulingStateSendAtDate', send_date: integer(params.schedule, 1, 2147483647) };
  }
  return { _: 'messageSendOptions', disable_notification: silent, scheduling_state };
}

const UPLOAD_TOKEN = /^[A-Za-z0-9_-]{8,32}$/;
/** `ShareInbox.java:16`: las piezas máximas de un `ACTION_SEND_MULTIPLE`, que `shareImport` vuelve a exigir. */
const SHARE_IMPORT_MAX = 10;
/** El vale se resuelve contra el cache de la sesión; la ruta nunca viene del visitante. */
export function uploadOf(context: WebOperationContext, value: unknown): WebUpload {
  const token = typeof value === 'string' && UPLOAD_TOKEN.test(value) ? value : '';
  const upload = token ? context.uploads?.().get(token) : undefined;
  if (!upload) throw new TelegramGatewayError(400, 'El archivo ya no está disponible en el servidor. Vuelve a elegirlo.');
  return upload;
}
/** TDLib pide medias dentro de un margen y admite cero cuando no se saben: aquí se acota, no se inventa. */
const clamp = (value: number, minimum: number, maximum: number) => Math.max(minimum, Math.min(maximum, Math.round(value) || minimum));

/** La foto de una opción de encuesta o el cover de un vídeo de pago usan la misma forma que un mensaje con foto. */
const photoInput = (upload: WebUpload): TdValue => ({
  _: 'inputPhoto', photo: { _: 'inputFileLocal', path: upload.path }, thumbnail: null, video: null,
  added_sticker_file_ids: [], width: upload.width, height: upload.height,
});
/** TDLib solo acepta estos tres tipos como imagen de una opción; otros llegarían rotos al canal. */
const POLL_IMAGE = new Set(['image/jpeg', 'image/png', 'image/webp']);

/** La clase la decidió el servidor al recibir las bytes; el pie va vacío cuando no se escribe. */
function mediaContent(upload: WebUpload, caption: TdValue, spoiler: boolean): TdValue {
  const file = { _: 'inputFileLocal', path: upload.path };
  const { width, height, duration } = upload;
  switch (upload.kind) {
    case 'photo':
      return { _: 'inputMessagePhoto', photo: photoInput(upload), caption, show_caption_above_media: false, self_destruct_type: null, has_spoiler: spoiler };
    case 'video':
      return { _: 'inputMessageVideo', video: { _: 'inputVideo', video: file, thumbnail: null, cover: null, start_timestamp: 0, added_sticker_file_ids: [], duration, width, height, supports_streaming: false }, caption, show_caption_above_media: false, self_destruct_type: null, has_spoiler: spoiler };
    case 'videoNote':
      // TDLib exige duración 0-60 y un lado entre 1 y 640: el recorte circular lo hace Telegram.
      return { _: 'inputMessageVideoNote', video_note: { _: 'inputVideoNote', video_note: file, thumbnail: null, duration: clamp(duration, 0, 60), length: clamp(Math.min(width || 640, height || 640), 1, 640) }, self_destruct_type: null };
    case 'animation':
      return { _: 'inputMessageAnimation', animation: { _: 'inputAnimation', animation: file, thumbnail: null, added_sticker_file_ids: [], duration, width, height }, caption, show_caption_above_media: false, has_spoiler: spoiler };
    case 'audio': return { _: 'inputMessageAudio', audio: { _: 'inputAudio', audio: file, album_cover_thumbnail: null, duration, title: '', performer: '' }, caption };
    case 'voiceNote': return { _: 'inputMessageVoiceNote', voice_note: { _: 'inputVoiceNote', voice_note: file, duration: clamp(duration, 1, 60), waveform: upload.waveform || VOICE_SILENT_WAVEFORM }, caption, self_destruct_type: null }; // `:5069` rellena la nota con su duración y su forma de 5 bits; el pie va vacío porque la interfaz no lo pide para voz.
    default:
      return { _: 'inputMessageDocument', document: { _: 'inputDocument', document: file, thumbnail: null, disable_content_type_detection: false }, caption };
  }
}
function captionOf(params: TdValue): TdValue {
  const value = params.text === undefined || params.text === null ? '' : params.text;
  return toTdText(value, params.entities ?? [], 1024);
}
const replyTo = (value: unknown): TdValue | null => {
  const reply = value === undefined || value === '0' || value === '' || value === 0 ? 0 : messageId(value);
  return reply ? { _: 'inputMessageReplyToMessage', message_id: reply } : null;
};
/**
 * `TdSession.java:1123`, `:1156`, `:1177` y `:1200`: los cuatro envíos se escriben dentro del tema que la
 * sesión tiene abierto. Fuera de un foro el número es 0 y el campo queda en `null`, igual que en Android.
 */
/** El tema solo cuenta en el chat abierto: mandar a otro destino con el número puesto escribiría en un hilo ajeno. */
const topicFor = (context: WebOperationContext, target: string): TdValue | null => {
  // `TdSession.java:1123`, `:1156`, `:1177` y `:1200`: los cuatro envíos llevan `activeTopic`, y fuera de un
  // foro el número es 0, que en TDLib significa `null`.
  const topic = context.activeId() === target ? context.topicOf?.() ?? 0 : 0;
  return topic ? { _: 'messageTopicForum', forum_topic_id: topic } : null;
};
/**
 * `unpin` (`NativeBridge.java:3876-3882`): con un tema abierto, Android no quita el mensaje que la pantalla
 * enseña —vuelve a buscar el fijado *dentro del tema*, comprueba después de la lectura que el chat y el tema
 * siguen siendo los mismos, y despeja el tema con `unpinAllForumTopicMessages`. Fuera de un foro va directo a
 * `unpinChatMessage`, que es lo que hace el puente en `:3880`. Sin el recorte por tema, desfijar dentro de un
 * foro limpiaría el fijado del chat entero.
 */
async function unpinMessage(context: WebOperationContext, target: string, message_id: number): Promise<void> {
  const topic = context.activeId() === target ? context.topicOf?.() ?? 0 : 0;
  if (!topic) { await context.invoke({ _: 'unpinChatMessage', chat_id: target, message_id }); return; }
  const result = await context.invoke({ _: 'searchChatMessages', chat_id: target, query: '', from_message_id: 0, offset: 0, limit: 1, filter: { _: 'searchMessagesFilterPinned' }, topic_id: { _: 'messageTopicForum', forum_topic_id: topic } });
  if (context.activeId() !== target || (context.topicOf?.() ?? 0) !== topic) invalid('La conversación cambió.');
  const current = (result.messages ?? []).filter(Boolean)[0];
  if (!current || Number(current.id) !== message_id) invalid('Ese mensaje ya no está fijado.');
  await context.invoke({ _: 'unpinAllForumTopicMessages', chat_id: target, forum_topic_id: topic });
}
/** El álbum solo agrupa un tipo: Telegram rechaza el lote entero si se mezcla, y el error llega confuso. */
function albumContent(uploads: WebUpload[], params: TdValue): TdValue[] {
  if (uploads.length < 2 || uploads.length > 10) throw new TelegramGatewayError(400, 'Un álbum necesita entre 2 y 10 archivos.');
  if (new Set(uploads.map(item => item.kind)).size > 1) throw new TelegramGatewayError(400, 'Telegram no agrupa archivos de tipos distintos en un álbum.');
  const caption = captionOf(params);
  return uploads.map((upload, index) => mediaContent(upload, index === 0 ? caption : toTdText('', [], 1024), boolean(params.spoiler, false)));
}

/** Coordenada leída por el navegador: finita y dentro del rango, con los decimos que Telegram conserva. */
function coordinate(value: unknown, span: number): number {
  const n = typeof value === 'number' ? value : Number.NaN;
  if (!Number.isFinite(n) || Math.abs(n) > span) {
    invalid('El navegador no pudo leer una ubicación válida. Permite el acceso a la ubicación y vuelve a intentarlo.');
  }
  return Math.round(n * 1e6) / 1e6;
}
/** La precisión que anuncia el navegador: si no la sabe, cero, que es lo que TDLib espera. */
const soft = (value: unknown, maximum: number) => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.min(Math.round(value), maximum) : 0);
/** Telegram manda el tope de Stars por opción; sin opción, el mismo techo con el que trabaja Android. */
const starCeiling = (value: number) => (Number.isSafeInteger(value) && value > 0 ? Math.min(value, 100000) : 2500);
function starCount(value: unknown, maximum: number): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) invalid('Importe de Stars no válido.');
  if (value < 1 || value > maximum) invalid(`El importe debe estar entre 1 y ${maximum} Stars.`);
  return value;
}
/**
 * `ChatEditing.canChange` de Android, con los campos de TDLib: el creador mientras sigue dentro, el
 * administrador por sus derechos y el miembro ordinario solo donde la lista por defecto sí manda, que es
 * el grupo básico. En un supergrupo esa misma lista describe lo que pueden los que escriben.
 */
function canChangeInfo(chat: TdValue, status: TdValue | undefined): boolean {
  if (!status) return false;
  if (status._ === 'chatMemberStatusCreator') return status.is_member === true;
  if (status._ === 'chatMemberStatusAdministrator') return status.rights?.can_change_info === true;
  if (status._ === 'chatMemberStatusRestricted') {
    if (status.is_member !== true || chat.permissions?.can_change_info === false) return false;
    if (chat.type?._ === 'chatTypeSupergroup') return false;
    return status.permissions?.can_change_info === true;
  }
  if (status._ === 'chatMemberStatusMember') {
    if (chat.type?._ === 'chatTypeSupergroup') return false;
    return chat.permissions?.can_change_info === true;
  }
  return false;
}
/** Grupos, supergrupos y canales: `setChatPhoto` no edita la foto de un privado ni la de Guardados. */
function communityChat(chat: TdValue): boolean {
  return chat.type?._ === 'chatTypeBasicGroup' || chat.type?._ === 'chatTypeSupergroup';
}
async function chatAdmin(context: WebOperationContext, target: string): Promise<boolean> {
  const chat = await context.invoke({ _: 'getChat', chat_id: target });
  const member = await context.invoke({ _: 'getChatMember', chat_id: target, member_id: { _: 'messageSenderUser', user_id: context.selfId() } });
  return canChangeInfo(chat, member.status);
}
/**
 * `withScheduledMessage` (`NativeBridge.java:227-239`): las tres escrituras de la bandeja vuelven a leer la lista
 * antes de tocar nada y solo obran sobre una fila que sigue programada. Las dos guardas de la conversación son las
 * de `:228` y `:230` —la segunda, después de la lectura, es la que Android pone porque el chat puede haber cambiado
 * mientras `GetChatScheduledMessages` viajaba—, y la ausencia de la fila se dice con su frase de `:237`. La negativa
 * de los recurrentes (`:212-215`) es la que `noRecurring` corta, porque el borrado sí se hace sin leer el estado.
 */
async function scheduledRow(context: WebOperationContext, target: string, wanted: number, noRecurring = false): Promise<TdValue> {
  if (context.activeId() !== target) invalid('La conversación cambió.');
  const result = await context.invoke({ _: 'getChatScheduledMessages', chat_id: target });
  if (context.activeId() !== target) invalid('La conversación cambió.');
  const row = (result.messages ?? []).filter(Boolean).find((message: TdValue) => String(message.chat_id) === target && Number(message.id) === wanted && message.scheduling_state);
  if (!row) invalid('Ese mensaje ya no está programado. Actualiza la lista de envíos.');
  if (noRecurring && row.scheduling_state?._ === 'messageSchedulingStateSendAtDate' && Number(row.scheduling_state.repeat_period) > 0) {
    invalid('Gestiona la fecha o el envío inmediato de los mensajes recurrentes en Telegram.');
  }
  return row;
}

/** `p.optInt("offset",0)` de Android: la interfaz también manda el cero como texto. */
function offsetOf(value: unknown): number {
  if (value === undefined || value === '') return 0;
  return integer(typeof value === 'string' ? Number(value) : value, 0, 10_000, 0);
}

/** `collectionCursor` de la interfaz: '' es la primera página y un id, el último elemento ya enseñado. */
function pageCursor(value: unknown): number {
  if (value === undefined || value === null || value === '') return 0;
  return messageId(String(value));
}

const SOURCES_PAGE = 30;

/** El cursor señala el origen por el que se reanuda: si dejó de existir, la lista cambió y hay que volver a abrirla. */
function savedSourceStart(topics: TdValue[], after: number): number {
  if (!after) return 0;
  const index = topics.findIndex(topic => Number(topic.id) === after);
  return index < 0 ? -1 : index + 1;
}

/** El título lo pone Telegram: «Mis notas», «Autor oculto» o la conversación que envió lo guardado. */
async function savedSourceTitle(context: WebOperationContext, topic: TdValue): Promise<string> {
  const type = topic.type ?? {};
  if (type._ === 'savedMessagesTopicTypeMyNotes') return 'Mis notas';
  if (type._ === 'savedMessagesTopicTypeAuthorHidden') return 'Autor oculto';
  if (type._ === 'savedMessagesTopicTypeSavedFromChat') {
    const chat = await context.chatOf?.(id(String(type.chat_id)));
    return String(chat?.title ?? '') || 'Conversación de Telegram';
  }
  return 'Conversación de Telegram';
}

const savedPreview = (message: TdValue | null | undefined): string =>
  message ? recorta(extractContent(message.content).text, 180) : ''; // `NativeBridge.java:3298` escribe el `preview` con el punto de `NativeSnapshot.limit`

/** Android sólo enseña orígenes que la sesión ya conoce; un id inventado no puede abrir una historia ajena. */
function requireSavedTopic(context: WebOperationContext, topic: number): void {
  if (!(context.savedTopics?.() ?? []).some(item => Number(item.id) === topic)) invalid('Este origen ya no está disponible.');
}

/** Historia y búsqueda por etiqueta comparten hoja de ruta: el mensaje ya enseñado no se repite. */
async function collectionPage(context: WebOperationContext, result: TdValue, from: number): Promise<TdValue> {
  const raw = (result.messages ?? []).filter((message: TdValue) => message && Number(message.id) !== from);
  const items = await context.projectMessages(raw);
  const last = raw.length ? String(raw.at(-1).id) : '';
  return { items, next: last && last !== String(from) ? last : '' };
}

/** La página tal y como la recorre `usePages`: elementos y el cursor de la siguiente, vacío cuando se acabó. */
async function savedSourcesPage(context: WebOperationContext, topics: TdValue[], start: number): Promise<TdValue> {
  const end = Math.min(start + SOURCES_PAGE, topics.length);
  const items: TdValue[] = [];
  for (const topic of topics.slice(start, end)) {
    items.push({
      id: String(topic.id), title: await savedSourceTitle(context, topic), preview: savedPreview(topic.last_message),
      date: Number(topic.last_message?.date ?? 0), pinned: topic.is_pinned === true,
    });
  }
  const more = end > start && (end < topics.length || context.savedTopicsEnded?.() !== true);
  return { items, next: more ? String(topics[end - 1].id) : '' };
}

/** `savedMessagesTag` llega como `reactionType`; la pantalla trabaja con el formato corto del contrato. */
function savedTag(tag: TdValue): TdValue | null {
  if (tag?._ === 'reactionTypeEmoji') return { kind: 'emoji', emoji: String(tag.emoji ?? '') };
  if (tag?._ === 'reactionTypeCustomEmoji') return { kind: 'custom', customEmojiId: String(tag.custom_emoji_id ?? '') };
  return null;
}

/** La marca inversa: el visitante describe la etiqueta, el servidor la traduce al tipo que acepta TDLib. */
function tagInput(value: unknown): TdValue {
  if (!value || typeof value !== 'object') invalid('Etiqueta no válida.');
  const tag = value as TdValue;
  if (tag.kind === 'custom') return { _: 'reactionTypeCustomEmoji', custom_emoji_id: id(tag.customEmojiId) };
  return { _: 'reactionTypeEmoji', emoji: text(tag.emoji ?? '', 32) };
}

const GALLERY_FILTERS = ['photoVideo', 'photos', 'videos', 'documents', 'links', 'audio', 'voice'];

function galleryFilter(value: unknown): TdValue {
  const key = text(value, 16);
  if (!GALLERY_FILTERS.includes(key)) invalid('El filtro de multimedia no es válido.');
  return filter(key);
}

/** Recorte por caracteres UTF-16, como `NativeSnapshot.limit`: Telegram mide los títulos así. */
const limitText = (value: string, size: number) => (value.length > size ? value.slice(0, size) : value);

/**
 * Los packs de stickers y de emojis personalizados se proyectan igual que en Android (`stickerInfo`,
 * `emojiPackList`, `emojiPack`): `id` en texto porque viaja por JSON y miniatura solo cuando es una
 * imagen que la ruta `/media/:id` puede servir. Un `tgs` o un `webm` se presentan con su miniatura fija.
 */
function stickerInfo(set: TdValue): TdValue {
  const cover = thumbnailMedia(set.thumbnail, 'Miniatura del pack');
  return {
    id: String(set.id ?? ''), title: recorta(String(set.title ?? ''), 128), name: String(set.name ?? ''), // `NativeBridge.java:4990` recorta el título del set con punto; `limitText` se queda con lo que se escribe
    size: Number(set.size) || (Array.isArray(set.stickers) ? set.stickers.length : 0),
    installed: set.is_installed === true, archived: set.is_archived === true, official: set.is_official === true,
    ...(cover ? { thumbnail: cover } : {}),
  };
}
/** El id de un emoji personalizado vive en `full_type`, no en el sticker: fuera de ahí no hay nada. */
const customEmojiOf = (sticker: TdValue): string =>
  String(sticker.full_type?._ === 'stickerFullTypeCustomEmoji' ? sticker.full_type.custom_emoji_id ?? '' : '');

/** Página de packs tal y como la recorre `EmojiStatusSettings`: items con miniatura y el cursor siguiente. */
function emojiPackPage(sets: TdValue[], nextOffset: number): TdValue {
  const items = sets.map(set => {
    const pack = stickerInfo(set);
    if (pack.thumbnail === undefined && Array.isArray(set.covers) && set.covers[0]) {
      const cover = stickerMedia(set.covers[0]);
      if (cover) pack.thumbnail = cover;
      pack.emoji = String(set.covers[0].emoji ?? '');
    }
    return pack;
  });
  return { items, nextOffset };
}

/** `ChecklistPolicy.java` en el servidor: los mismos techos y las mismas frases que ya lee la interfaz. */
const CHECKLIST_TITLE = 2000;
const CHECKLIST_TASK = 2000;
const CHECKLIST_TASKS = 100;

function checklistTitle(value: unknown): string {
  if (value !== undefined && value !== null && typeof value !== 'string') invalid();
  const title = String(value ?? '').trim();
  if (!title) invalid('Escribe un título para la lista.');
  if (title.length > CHECKLIST_TITLE) invalid(`El título de la lista no puede superar ${CHECKLIST_TITLE} caracteres.`);
  return title;
}

function checklistTaskText(value: unknown): string {
  const clean = (typeof value === 'string' ? value : '').replace(/\n/g, ' ').trim();
  if (!clean) invalid('Cada tarea necesita texto.');
  if (clean.length > CHECKLIST_TASK) invalid(`El texto de la tarea no puede superar ${CHECKLIST_TASK} caracteres.`);
  return clean;
}

/**
 * Las ids las puso Telegram la primera vez: lo que no trae id se numera desde `firstId` y una repetida se
 * desplaza, exactamente en el orden en que lo hace el puente de Android para no romper tareas ya hechas.
 */
function checklistTasks(value: unknown, firstId: number): TdValue[] {
  const rows = Array.isArray(value) ? value : [];
  if (rows.length < 1 || rows.length > CHECKLIST_TASKS) invalid(`Una lista lleva entre 1 y ${CHECKLIST_TASKS} tareas.`);
  const seen = new Set<number>();
  let next = firstId;
  const tasks = rows.map(row => {
    if (!row || typeof row !== 'object') invalid('Tarea no válida.');
    const raw = Number((row as TdValue).id);
    let task = Number.isSafeInteger(raw) && raw > 0 ? raw : next++;
    while (seen.has(task)) task = next++;
    seen.add(task);
    return { _: 'inputChecklistTask', id: task, text: toTdText(checklistTaskText((row as TdValue).text), [], CHECKLIST_TASK) };
  });
  return tasks;
}

function checklistTaskIds(value: unknown): number[] {
  const rows = Array.isArray(value) ? value : [];
  const seen = new Set<number>();
  for (const item of rows) {
    const task = Number(item);
    if (!Number.isSafeInteger(task) || task <= 0 || seen.has(task)) invalid('Tarea no válida.');
    seen.add(task);
  }
  return [...seen];
}

/** `checklistOf` de Android: si el mensaje ya no lleva una lista encima, no hay nada que editar ni marcar. */
function requireChecklist(message: TdValue): TdValue {
  const list = message.content?._ === 'messageChecklist' ? message.content.list : undefined;
  if (!list) invalid('Este mensaje ya no es una lista de tareas.');
  return list;
}

const lastChecklistTaskId = (list: TdValue): number =>
  (Array.isArray(list.tasks) ? list.tasks : []).reduce((best: number, task: TdValue) => Math.max(best, Number(task.id) || 0), 0);

/** `message(p) instanceof MessagePoll` de Android: votar, cerrar o pedir votantes de otro mensaje no tiene sentido. */
function requirePoll(message: TdValue): TdValue {
  const poll = message.content?._ === 'messagePoll' ? message.content.poll : undefined;
  if (!poll) invalid('Este mensaje no contiene una encuesta.');
  return poll;
}

/** `answerPoll` de Android: entre 1 y 12 opciones, ninguna negativa y ninguna repetida. */
function pollOptionIds(value: unknown): number[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 12) invalid('Elige entre 1 y 12 opciones de la encuesta.');
  const chosen: number[] = [];
  for (const item of value) {
    if (!Number.isSafeInteger(item) || Number(item) < 0) invalid('Esa opción de la encuesta no existe.');
    if (!chosen.includes(Number(item))) chosen.push(Number(item));
  }
  return chosen;
}

/** `giftOwner` de Android: sin chat indicado los regalos son de la propia cuenta; con él, solo de un canal. */
async function giftOwner(context: WebOperationContext, params: TdValue): Promise<TdValue> {
  if (params.id === undefined || params.id === '') return { _: 'messageSenderUser', user_id: Number(id(context.selfId())) };
  const chat = await context.invoke({ _: 'getChat', chat_id: id(params.id) });
  if (chat.type?._ !== 'chatTypeSupergroup' || chat.type.is_channel !== true) invalid('Solo tu cuenta y tus canales guardan regalos.');
  return { _: 'messageSenderChat', chat_id: Number(id(String(chat.id))) };
}

/** `giftRecipient` de Android: persona por su chat privado, canal por su supergrupo; lo demás no recibe regalos. */
async function giftRecipient(context: WebOperationContext, value: unknown): Promise<TdValue> {
  const chat = await context.invoke({ _: 'getChat', chat_id: id(value) });
  if (chat.type?._ === 'chatTypePrivate') return { _: 'messageSenderUser', user_id: Number(id(String(chat.type.user_id))) };
  if (chat.type?._ === 'chatTypeSupergroup' && chat.type.is_channel === true) return { _: 'messageSenderChat', chat_id: Number(id(String(chat.id))) };
  invalid('Los regalos se envían a una persona o a un canal.');
}

/**
 * Las dos mitades de una orden de historia: `BridgePolicy.id(p,"id")` es el chat del autor y `storyId` la historia
 * dentro de ese chat (`NativeBridge.java:430-433`). La pantalla manda las dos (`App.tsx:270-305`); leer el `id` como
 * número de historia hacía que `getStory` preguntara por un chat inexistente y la tarjeta respondiera con la negativa
 * de siempre, que es peor que un error: parece que la historia se acabó.
 */
function storyPair(context: WebOperationContext, params: TdValue): { chat: string; story: number } {
  return { chat: id(params.id ?? context.activeId()), story: integer(params.storyId, 1, Number.MAX_SAFE_INTEGER) };
}

/** `NativeBridge.java:431-433`: las tres escrituras piden el `story` antes de tocar nada, y de ahí sale el chat del autor. */
async function fetchedStory(context: WebOperationContext, pair: { chat: string; story: number }): Promise<TdValue> {
  return context.invoke({ _: 'getStory', story_poster_chat_id: Number(pair.chat), story_id: pair.story, only_local: false });
}

/**
 * `NativeBridge.java:429`, entera: leer, comprobar que hay con qué pintarla, marcarla vista y devolver el cuerpo
 * en camelCase. La marca de vista es lo que luego autoriza el `story.close` (`NativeBridge.java:430`), y sin ella la
 * segunda llamada cerraría una historia que esta sesión nunca abrió.
 */
async function openStoryValue(context: WebOperationContext, chat: string, storyId: number): Promise<TdValue> {
  const story = await context.invoke({ _: 'getStory', story_poster_chat_id: Number(chat), story_id: storyId, only_local: false });
  const media = storyMedia(story);
  if (!media) invalid(STORY_FORMAT);
  await context.invoke({ _: 'openStory', story_poster_chat_id: Number(chat), story_id: storyId });
  context.storyViews?.add(storyKey(chat, storyId));
  context.publishImages?.([media]);
  return storyOpenDto(story, chat, storyId, media);
}

/**
 * `TdSession.java:1311-1313`, el nombre de la persona: primero el nombre con el apellido y, si no los hay, el
 * usuario público con arroba; las dos lecturas recortadas a los noventa de `NativeSnapshot.limit`. El
 * `editable_username` manda porque es el que la propia cuenta eligió (`PersonName.java:22-27`).
 */
function storyUserName(user: TdValue): string {
  const full = recorta([user.first_name, user.last_name].filter(Boolean).join(' '), 90); // `PersonName.java:21`, con su punto
  const handle = activeUsername(user);
  return full || (handle ? recorta(`@${handle}`, 90) : ''); // `PersonName.java:24`: el arroba también pasa por `NativeSnapshot.limit`
}

/**
 * `TdSession.java:1310-1317` entero: la cuenta propia se reconoce antes de preguntar, una persona que no llegó se
 * llama como la llama Android, un chat que no llegó tiene su propia palabra y un remitente que no es ninguna de las
 * dos se queda con «Telegram». Ninguna fila de interacciones sale sin nombre, y por eso la proyección no rellena.
 */
async function storyActorName(context: WebOperationContext, actor: TdValue | undefined): Promise<string> {
  if (actor?._ === 'messageSenderUser') {
    const userId = String(actor.user_id ?? '');
    if (userId !== '' && userId === String(context.selfId())) return STORY_ACTOR.self;
    const user = await context.invoke({ _: 'getUser', user_id: userId }).catch(() => undefined);
    return (user ? storyUserName(user) : '') || STORY_ACTOR.missingUser;
  }
  if (actor?._ === 'messageSenderChat') {
    const chat = await context.invoke({ _: 'getChat', chat_id: String(actor.chat_id ?? '') }).catch(() => undefined);
    return chat ? String(chat.title ?? '') : STORY_ACTOR.missingChat;
  }
  return STORY_ACTOR.other;
}

/** El nombre lo escribe Telegram: `session.senderName` de Android, leído de la persona o del canal. */
async function senderName(context: WebOperationContext, sender: TdValue | undefined): Promise<string> {
  if (sender?._ === 'messageSenderUser') {
    const user = await context.invoke({ _: 'getUser', user_id: String(sender.user_id) }).catch(() => undefined);
    return user ? nameOf(user) : '';
  }
  if (sender?._ === 'messageSenderChat') {
    const chat = await context.invoke({ _: 'getChat', chat_id: String(sender.chat_id) }).catch(() => undefined);
    return String(chat?.title ?? '');
  }
  return '';
}

/** `session.user(...)` de Android: el nombre lo escribe Telegram; si la persona no llegó, se queda vacío. */
async function userTitle(context: WebOperationContext, userId: unknown): Promise<string> {
  const user = await context.invoke({ _: 'getUser', user_id: String(userId) }).catch(() => undefined);
  return user ? nameOf(user) : '';
}

/** La misma fecha larga que Android muestra en el diálogo de transferencia, en español. */
const giftDate = (at: number): string =>
  new Date(at * 1000).toLocaleDateString('es', { dateStyle: 'medium' });

/**
 * Los seis filtros que la hoja de miembros entiende, en las dos formas que pide TDLib: `GetSupergroupMembers`
 * para la lista y `SearchChatMembers` para la búsqueda. `mention` se quedó fuera a propósito: el filtro de
 * supergrupo necesita `forum_topic_id`, y la pantalla no elige tema cuando lista miembros.
 */
const MEMBER_FILTERS: Record<string, [string, string]> = {
  recent: ['supergroupMembersFilterRecent', 'chatMembersFilterMembers'],
  administrators: ['supergroupMembersFilterAdministrators', 'chatMembersFilterAdministrators'],
  restricted: ['supergroupMembersFilterRestricted', 'chatMembersFilterRestricted'],
  banned: ['supergroupMembersFilterBanned', 'chatMembersFilterBanned'],
  bots: ['supergroupMembersFilterBots', 'chatMembersFilterBots'],
  contacts: ['supergroupMembersFilterContacts', 'chatMembersFilterContacts'],
};

/** `session.user` de Android: primero lo que la sesión ya sabe y si no, Telegram; el nombre nunca se inventa. */
async function userOf(context: WebOperationContext, userId: unknown): Promise<TdValue | undefined> {
  const key = String(userId ?? '');
  if (!/^[1-9][0-9]{0,18}$/.test(key)) return undefined;
  if (context.userOf) return context.userOf(key);
  return context.invoke({ _: 'getUser', user_id: key }).catch(() => undefined);
}

const personName = (user: TdValue | undefined): string => (user ? nameOf(user) : 'Usuario de Telegram');
const isBot = (user: TdValue | undefined): boolean => user?.type?._ === 'userTypeBot';

/** Qué es esta cuenta dentro del chat: lo dice `getChatMember`, no lo que pintaba la lista hace un minuto. */
function memberQuery(target: string, userId: number): TdValue {
  return { _: 'getChatMember', chat_id: target, member_id: { _: 'messageSenderUser', user_id: userId } };
}

/**
 * `MemberAdditions.addContext`: los tres datos que deciden una invitación. En un básico los da el propio
 * `BasicGroup` —incluido el estado de la cuenta, que la schema sí trae ahí—; en un supergrupo el tamaño viene
 * del `Supergroup` y el estado hay que preguntarlo. Fuera de los dos, nada es añadible.
 */
async function addContext(context: WebOperationContext, chat: TdValue, target: string) {
  if (chat.type?._ === 'chatTypeBasicGroup') {
    const group = await context.invoke({ _: 'getBasicGroup', basic_group_id: chat.type.basic_group_id });
    return { migratedTo: Number(group.upgraded_to_supergroup_id) || 0, memberCount: Number(group.member_count), self: group.status };
  }
  if (chat.type?._ !== 'chatTypeSupergroup') return { migratedTo: 0, memberCount: -1, self: { _: 'chatMemberStatusLeft' } };
  const group = await context.invoke({ _: 'getSupergroup', supergroup_id: chat.type.supergroup_id });
  const member = await context.invoke(memberQuery(target, Number(context.selfId())));
  return { migratedTo: 0, memberCount: Number(group.member_count), self: member.status };
}

/** `groupMembers(params,answer,page)`: la misma lista con o sin envoltorio de paginación. */
async function groupMembers(context: WebOperationContext, params: TdValue, page: boolean): Promise<TdValue> {
  const target = panelChat(context, params);
  const chat = await context.invoke({ _: 'getChat', chat_id: target });
  if (chat.type?._ !== 'chatTypeSupergroup') invalid('La administración solo está disponible en supergrupos y canales.');
  const supergroupId = chat.type.supergroup_id;
  const channel = chat.type.is_channel === true;
  const supergroup = await context.invoke({ _: 'getSupergroup', supergroup_id: supergroupId }).catch(() => undefined);
  const forum = supergroup?.is_forum === true;
  // El techo de 80 se avisa con la frase de la hoja, no con el rechazo genérico de un parámetro.
  const query = params.query === undefined ? '' : text(params.query, 512, true);
  if (query.length > 80) invalid(ROSTER_TOO_LONG);
  const key = text(params.filter ?? 'recent', 16, true);
  const pair = MEMBER_FILTERS[key];
  if (!pair) invalid('Filtro de miembros no válido.');
  const offset = integer(params.offset, 0, 5000, 0);
  const limit = integer(params.limit, 1, 50, 50);
  const actor = await context.invoke(memberQuery(target, Number(context.selfId())));
  const canRestrict = canRestrictMembers(actor), canPromote = canPromoteMembers(actor);
  if (!canRestrict && !canPromote) invalid('Telegram no concede a esta cuenta permisos para administrar miembros.');
  const search = query.trim();
  const result = await context.invoke(search
    ? { _: 'searchChatMembers', chat_id: target, query: search, limit, filter: { _: pair[1] } }
    : { _: 'getSupergroupMembers', supergroup_id: supergroupId, offset, limit, filter: { _: pair[0], ...(key === 'contacts' ? { query: '' } : {}) } });
  const rows = (result.members ?? []).filter((member: TdValue) => rosterVisible(member) && Number(member.member_id.user_id) !== Number(context.selfId()));
  const named = await Promise.all(rows.map(async (member: TdValue) => ({ member, user: await userOf(context, member.member_id.user_id) })));
  const members = named.map(entry => memberDto({
    member: entry.member, actor, channel, forum, canRestrict, canPromote,
    name: personName(entry.user), bot: isBot(entry.user),
  }));
  if (!page) return members;
  const next = search ? 0 : offset + (result.members?.length ?? 0);
  return { members, nextOffset: next, hasMore: !search && next < (Number(result.total_count) || 0) };
}

/** `basicRoster` + `writeRoster`: la lista entera de un grupo básico, ordenada y con sus cifras. */
async function basicRoster(context: WebOperationContext, params: TdValue): Promise<TdValue> {
  const target = panelChat(context, params);
  const chat = await context.invoke({ _: 'getChat', chat_id: target });
  if (chat.type?._ !== 'chatTypeBasicGroup') invalid(ROSTER_UNSUPPORTED);
  const query = params.query === undefined ? '' : text(params.query, 512, true);
  if (query.trim().length > 80) invalid(ROSTER_TOO_LONG);
  const [actor, info] = await Promise.all([
    context.invoke(memberQuery(target, Number(context.selfId()))),
    context.invoke({ _: 'getBasicGroupFullInfo', basic_group_id: chat.type.basic_group_id }),
  ]);
  const all = (info.members ?? []).filter(rosterVisible);
  const inside = all.filter((member: TdValue) => statusInside(member.status)).length;
  const ordered = rosterOrder(all);
  const selfId = Number(context.selfId());
  const looked = await Promise.all(ordered.map(async member => ({
    member,
    user: await userOf(context, member.member_id.user_id),
    inviter: await userOf(context, member.inviter_user_id),
  })));
  const rows: TdValue[] = [];
  let listed = 0;
  for (const entry of looked) {
    if (!rosterVisible(entry.member)) continue;
    listed += 1;
    const name = personName(entry.user);
    const handle = entry.user ? rosterUsername(entry.user) : '';
    if (!rosterMatches(query, name, handle)) continue;
    rows.push({
      id: String(entry.member.member_id.user_id), name, username: handle ? `@${handle}` : '',
      status: rosterStatus(entry.member.status), inside: statusInside(entry.member.status),
      self: Number(entry.member.member_id.user_id) === selfId, bot: isBot(entry.user),
      since: Number(entry.member.joined_chat_date) || 0,
      invitedBy: String(entry.member.inviter_user_id ?? '0'),
      invitedByName: invitedName(Number(entry.member.inviter_user_id) || 0, personName(entry.inviter)),
      tag: String(entry.member.tag ?? '').slice(0, 16),
    });
  }
  const creatorId = Number(info.creator_user_id) || 0;
  return {
    members: rows, shown: rows.length, listed, inside,
    creator: String(info.creator_user_id ?? '0'),
    note: rosterNote(creatorId, listed, inside),
    remaining: Math.max(0, BASIC_LIMIT - inside),
    order: ROSTER_ORDER, manage: mayRemove(actor.status), scope: ADD_SCOPE,
  };
}

/**
 * `banGroupMember` / `unbanGroupMember` / `promoteGroupMember` / `demoteGroupMember`. El diálogo nativo de
 * Android no existe en el navegador: la confirmación la hace la interfaz antes de llamar, así que aquí se
 * aplican las reglas y se escribe Telegram una vez confirmadas.
 */
async function sanction(context: WebOperationContext, params: TdValue, restrict: boolean): Promise<boolean> {
  const target = panelChat(context, params);
  const chat = await context.invoke({ _: 'getChat', chat_id: target });
  const userId = Number(id(params.userId));
  const selfId = Number(context.selfId());
  if (chat.type?._ === 'chatTypeBasicGroup') {
    if (restrict) invalid(NO_RESTRICT);
    if (params.duration !== undefined && Number(params.duration) !== 0) invalid(NO_DURATION);
    const [actor, member] = await Promise.all([context.invoke(memberQuery(target, selfId)), context.invoke(memberQuery(target, userId))]);
    const problem = basicBanProblem(actor, member, String(selfId), String(userId));
    if (problem) invalid(problem);
    await context.invoke({ _: 'banChatMember', chat_id: target, member_id: { _: 'messageSenderUser', user_id: userId }, banned_until_date: 0, revoke_messages: boolean(params.deleteMessages, false) });
    await context.refreshChat(target);
    return true;
  }
  if (chat.type?._ !== 'chatTypeSupergroup') invalid('Esta acción requiere un supergrupo o canal.');
  if (userId === selfId) invalid(restrict ? 'No puedes cambiarte el estado a ti mismo desde este menú.' : 'No puedes cambiar tu propio estado desde este menú.');
  const duration = integer(params.duration, 0, 31_622_400, 3600);
  const channel = chat.type.is_channel === true;
  if (restrict && channel) invalid('Los canales no admiten restricciones de miembros; usa Banear para expulsar del canal.');
  const actor = await context.invoke(memberQuery(target, selfId));
  if (!canRestrictMembers(actor)) invalid('Telegram no concede permiso para restringir miembros.');
  if (boolean(params.deleteMessages, false) && (!grantedRight(actor, 'canDeleteMessages') || channel)) {
    invalid('Telegram no permite borrar mensajes de un miembro desde este tipo de chat o tu cuenta no tiene ese permiso.');
  }
  const member = await context.invoke(memberQuery(target, userId));
  const normal = member.status?._ === 'chatMemberStatusMember', wasRestricted = member.status?._ === 'chatMemberStatusRestricted';
  if (!normal && !wasRestricted) invalid('Telegram solo permite aplicar esta acción a un miembro normal o ya restringido. Los administradores deben perder su rol primero.');
  const until = sanctionUntil(duration);
  await context.invoke({
    _: 'setChatMemberStatus', chat_id: target, member_id: { _: 'messageSenderUser', user_id: userId },
    status: restrict
      ? { _: 'chatMemberStatusRestricted', is_member: true, restricted_until_date: until, permissions: RESTRICTED_PERMISSIONS }
      : { _: 'chatMemberStatusBanned', banned_until_date: until },
  });
  if (!boolean(params.deleteMessages, false)) { await context.refreshChat(target); return true; }
  try {
    await context.invoke({ _: 'deleteChatMessagesBySender', chat_id: target, sender_id: { _: 'messageSenderUser', user_id: userId } });
  } catch (reason) {
    await context.refreshChat(target);
    throw new TelegramGatewayError(502, `La restricción se aplicó, pero Telegram no permitió borrar los mensajes: ${reason instanceof Error ? reason.message : 'motivo desconocido'}`);
  }
  await context.refreshChat(target);
  return true;
}

/** `unbanGroupMember`: devolver a alguien es restaurar el estado, y en un básico no hay nada que devolver. */
async function liftSanction(context: WebOperationContext, params: TdValue): Promise<boolean> {
  const target = panelChat(context, params);
  const chat = await context.invoke({ _: 'getChat', chat_id: target });
  if (chat.type?._ === 'chatTypeBasicGroup') invalid(UNBAN_HINT);
  if (chat.type?._ !== 'chatTypeSupergroup') invalid('Esta acción requiere un supergrupo o canal.');
  const userId = Number(id(params.userId)), selfId = Number(context.selfId());
  if (userId === selfId) invalid('No puedes cambiar tu propio estado desde esta lista.');
  const actor = await context.invoke(memberQuery(target, selfId));
  if (!canRestrictMembers(actor)) invalid('Telegram no concede permiso para quitar restricciones.');
  const member = await context.invoke(memberQuery(target, userId));
  const banned = member.status?._ === 'chatMemberStatusBanned', restricted = member.status?._ === 'chatMemberStatusRestricted';
  if (!banned && !restricted) invalid('Este usuario ya no figura como baneado o restringido.');
  // Fuera del chat por una restricción no es un baneo: se le quita la restricción pero no se le reinvita.
  const restored = restricted && member.status.is_member !== true ? { _: 'chatMemberStatusLeft' } : { _: 'chatMemberStatusMember', member_until_date: 0 };
  await context.invoke({ _: 'setChatMemberStatus', chat_id: target, member_id: { _: 'messageSenderUser', user_id: userId }, status: restored });
  await context.refreshChat(target);
  return true;
}

/** `promoteGroupMember`: los 16 permisos los valida `requestedRights` contra lo que la propia cuenta tiene. */
async function setAdminRole(context: WebOperationContext, params: TdValue, promote: boolean): Promise<boolean> {
  const target = panelChat(context, params);
  const chat = await context.invoke({ _: 'getChat', chat_id: target });
  if (chat.type?._ === 'chatTypeBasicGroup') invalid(NO_PROMOTE);
  if (chat.type?._ !== 'chatTypeSupergroup') invalid('Esta acción requiere un supergrupo o canal.');
  const userId = Number(id(params.userId)), selfId = Number(context.selfId());
  if (userId === selfId) invalid('No puedes cambiar tu propio rol desde aquí.');
  const channel = chat.type.is_channel === true;
  const supergroup = await context.invoke({ _: 'getSupergroup', supergroup_id: chat.type.supergroup_id }).catch(() => undefined);
  const forum = !channel && supergroup?.is_forum === true;
  const actor = await context.invoke(memberQuery(target, selfId));
  if (promote && !canPromoteMembers(actor)) invalid('Telegram no concede a esta cuenta permiso para administrar roles.');
  if (!promote && !canPromoteMembers(actor)) invalid('Telegram no concede a esta cuenta permiso para quitar roles de administrador.');
  const member = await context.invoke(memberQuery(target, userId));
  const normal = member.status?._ === 'chatMemberStatusMember';
  const editable = member.status?._ === 'chatMemberStatusAdministrator' && member.status.can_be_edited === true;
  if (promote) {
    if (!normal && !editable) invalid('Telegram solo permite promover a un miembro normal o editar un administrador que puedas modificar.');
    const rights = requestedRights(params, actor, channel, forum, editable ? memberRights(member) : undefined);
    await context.invoke({ _: 'setChatMemberStatus', chat_id: target, member_id: { _: 'messageSenderUser', user_id: userId }, status: { _: 'chatMemberStatusAdministrator', can_be_edited: editable, rights } });
  } else {
    if (!editable) invalid('Telegram no permite editar este rol de administrador.');
    await context.invoke({ _: 'setChatMemberStatus', chat_id: target, member_id: { _: 'messageSenderUser', user_id: userId }, status: { _: 'chatMemberStatusMember', member_until_date: 0 } });
  }
  await context.refreshChat(target);
  return true;
}

/** `MemberAdditions.positive`: id de usuario escrito como texto, dígitos sueltos y mayor que cero. */
function addIds(context: WebOperationContext, value: unknown): number[] {
  if (!Array.isArray(value) || value.length === 0) invalid('Elige al menos una persona para añadir.');
  const selfId = Number(context.selfId());
  const wanted: number[] = [];
  for (const item of value) {
    const raw = typeof item === 'string' ? item : '';
    if (!/^[0-9]{1,19}$/.test(raw) || Number(raw) <= 0) invalid('Alguna de las personas elegidas no tiene un identificador de Telegram válido.');
    const userId = Number(raw);
    if (userId !== selfId && !wanted.includes(userId)) wanted.push(userId);
  }
  if (wanted.length > ADD_BATCH) invalid('Telegram añade de una en una: selecciona hasta 20 personas por vez.');
  return wanted;
}

/** `MemberAdditions.forwardLimit`: la interfaz manda texto, y sólo valen de uno a tres dígitos. */
function addForwardLimit(value: unknown): number {
  const raw = value === undefined || value === null ? '' : String(value);
  if (raw === '') return 0;
  if (!/^[0-9]{1,3}$/.test(raw) || Number(raw) > ADD_MAX_FORWARD) invalid('Los mensajes que ve al entrar tienen que ser entre 0 y 100.');
  return Number(raw);
}

/**
 * `addMembers`: `AddChatMember` es de uno en una y su respuesta buena sólo nombra a las que NO entraron,
 * así que cada alta se confirma con `getChatMember`. Un error de fondo corta la cola y se dice dónde quedó.
 */
async function addMembers(context: WebOperationContext, params: TdValue): Promise<TdValue> {
  const target = panelChat(context, params);
  const wanted = addIds(context, params.userIds);
  const requested = addForwardLimit(params.forwardLimit);
  const chat = await context.invoke({ _: 'getChat', chat_id: target });
  const state = await addContext(context, chat, target);
  const problem = addProblem(chat, state.migratedTo, state.memberCount, state.self);
  if (problem) invalid(problem);
  const forward = addForward(chat.type?._ === 'chatTypeBasicGroup', requested);
  const results: TdValue[] = [];
  let stopped = '';
  for (const userId of wanted) {
    const name = (await userOf(context, userId));
    const label = personName(name).slice(0, 60);
    const row = (state: string, reason: string) => results.push({ id: String(userId), name: label, state, reason });
    let answer: TdValue | undefined;
    let failure = '';
    try {
      answer = await context.invoke({ _: 'addChatMember', chat_id: target, user_id: userId, forward_limit: forward });
    } catch (reason) {
      failure = reason instanceof Error ? reason.message : 'Telegram rechazó la invitación.';
    }
    if (failure) {
      row(ADD_UNCLEAR, failure);
      stopped = failure;
      break;
    }
    const named = namedFailure(answer, userId);
    if (named) { row(ADD_REJECTED, failedToAddReason(named)); continue; }
    let after: TdValue | undefined;
    try {
      after = (await context.invoke(memberQuery(target, userId))).status;
    } catch {
      row(ADD_UNCLEAR, ADD_UNCONFIRMED);
      continue;
    }
    const outcome = addOutcome(after);
    row(outcome, outcome === ADD_ADDED ? '' : ADD_UNCONFIRMED);
  }
  await context.refreshChat(target).catch(() => undefined);
  await context.refreshHistory().catch(() => undefined);
  return { results, stopped };
}

/** `ownedBots`: `GetOwnedBots` sólo da ids, y sólo cuentan los que resulten ser bots. */
async function ownedBots(context: WebOperationContext): Promise<TdValue[]> {
  const result = await context.invoke({ _: 'getOwnedBots' });
  const ids: number[] = (result.user_ids ?? []).map((value: unknown) => Number(value)).filter((value: number) => Number.isSafeInteger(value) && value > 0).slice(0, 20);
  const found = await Promise.all(ids.map(async (userId: number) => await userOf(context, userId)));
  const bots: TdValue[] = [];
  for (const user of found) if (user && isBot(user)) bots.push(ownedBotDto(user));
  return bots;
}

/** `addBotToChat`: invitar, comprobar que entró y dar los permisos en una sola escritura de rol. */
async function manageBot(context: WebOperationContext, params: TdValue, add: boolean): Promise<boolean> {
  const target = panelChat(context, params);
  const chat = await context.invoke({ _: 'getChat', chat_id: target });
  if (chat.type?._ !== 'chatTypeSupergroup') invalid(add ? 'Un bot solo puede administrar supergrupos y canales.' : 'Un bot solo puede administrarse en supergrupos y canales.');
  const rawBot = params.botUserId;
  if (typeof rawBot !== 'string' || !/^[0-9]{1,19}$/.test(rawBot) || Number(rawBot) <= 0) invalid('Elige un bot de la lista.');
  const botId = Number(rawBot), selfId = Number(context.selfId());
  if (botId === selfId) invalid(add ? 'Elige un bot, no tu propia cuenta.' : 'No puedes quitarte el rol desde aquí.');
  const channel = chat.type.is_channel === true;
  const supergroup = await context.invoke({ _: 'getSupergroup', supergroup_id: chat.type.supergroup_id }).catch(() => undefined);
  const forum = !channel && supergroup?.is_forum === true;
  const actor = await context.invoke(memberQuery(target, selfId));
  if (!add && !canRestrictMembers(actor)) invalid('Telegram no concede a esta cuenta permiso para quitar miembros de este chat.');
  const member = await context.invoke(memberQuery(target, botId));
  const status = member.status;
  if (!add) {
    if (status?._ === 'chatMemberStatusCreator') invalid('El propietario del chat no se quita con esta acción.');
    if (status?._ === 'chatMemberStatusLeft') invalid('El bot ya no es miembro de este chat.');
    if (status?._ === 'chatMemberStatusBanned') invalid('El bot ya está baneado de este chat.');
    if (status?._ === 'chatMemberStatusAdministrator' && (status.can_be_edited !== true || !canPromoteMembers(actor))) invalid('Telegram no permite quitarle el rol a este bot desde esta cuenta.');
    await context.invoke({ _: 'setChatMemberStatus', chat_id: target, member_id: { _: 'messageSenderUser', user_id: botId }, status: { _: 'chatMemberStatusLeft' } });
    await context.refreshChat(target);
    return true;
  }
  if (!canInviteMembers(actor)) invalid('Telegram no concede a esta cuenta permiso para añadir miembros a este chat.');
  if (!canPromoteMembers(actor)) invalid('Telegram no concede a esta cuenta permiso para promover administradores.');
  const bot = await userOf(context, botId);
  if (!isBot(bot)) invalid('Ese usuario no es un bot de Telegram.');
  if (bot?.type?.can_join_groups !== true) invalid('El bot tiene bloqueada la entrada en grupos y canales. Actívala con @BotFather y vuelve a intentarlo.');
  if (status?._ === 'chatMemberStatusAdministrator') invalid('El bot ya es administrador. Edita sus permisos desde Miembros.');
  if (status?._ === 'chatMemberStatusCreator') invalid('Ese usuario es el propietario del chat.');
  if (status?._ === 'chatMemberStatusBanned') invalid('El bot está baneado en este chat. Quítale el baneo antes de añadirlo.');
  const rights = requestedRights(params, actor, channel, forum, undefined);
  // Miembro o restringido ya está dentro; un `left` hay que cubrirlo con una invitación antes del rol.
  if (!ALREADY_INSIDE.includes(String(status?._ ?? ''))) {
    const failed = await context.invoke({ _: 'addChatMember', chat_id: target, user_id: botId, forward_limit: 0 });
    const rejected = namedFailure(failed, botId);
    if (rejected) invalid(failedToBotReason(rejected));
    const added = await context.invoke(memberQuery(target, botId));
    if (!promotableBotStatus(added.status)) invalid('Telegram añadió al bot pero no confirmó su membresía. Revisa el chat antes de repetir.');
  }
  await context.invoke({ _: 'setChatMemberStatus', chat_id: target, member_id: { _: 'messageSenderUser', user_id: botId }, status: { _: 'chatMemberStatusAdministrator', can_be_edited: false, rights } });
  await context.refreshChat(target);
  return true;
}

/** `StarsPolicy.paymentOption`: la tarifa de Telegram en la forma que la interfaz ya pinta. */
const paymentOption = (option: TdValue): TdValue => ({
  currency: String(option?.currency ?? ''), amount: Number(option?.amount) || 0,
  starCount: Number(option?.star_count) || 0, additional: option?.is_additional === true,
});

/**
 * `NativeBridge.java:3641`: los enlaces viven donde hay grupo o canal. Se lee el chat por su cuenta porque la
 * fila de la lista no trae el tipo, y el tipo es lo que decide si la orden tiene sentido antes de escribir.
 */
async function inviteChat(context: WebOperationContext, target: string): Promise<void> {
  const chat = await context.invoke({ _: 'getChat', chat_id: target });
  const kind = chat?.type?._;
  if (kind !== 'chatTypeBasicGroup' && kind !== 'chatTypeSupergroup') invalid(INVITE_SCOPE);
}

/** `NativeBridge.java:3644`: el permiso lo dice Telegram leyendo al miembro de esta cuenta, no lo declara quien llama. */
async function invitePermission(context: WebOperationContext, target: string, frase: string): Promise<void> {
  const actor = await context.invoke({ _: 'getChatMember', chat_id: target, member_id: { _: 'messageSenderUser', user_id: Number(context.selfId()) } });
  if (!canInviteMembers(actor)) invalid(frase);
}

/** `NativeBridge.java:3679` y `:3738`: si la cuenta cambió con el panel abierto, la orden se descarta sin escribir. */
function inviteStaleAccount(context: WebOperationContext, params: TdValue): boolean {
  return params.accountId !== undefined && id(String(params.accountId)) !== context.selfId();
}

/** `p.optLong("expiresIn",0)`: lo que no es número cuenta como cero y lo juzga `InviteLinks.problem`, no el despacho. */
function inviteNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.trunc(value) : 0;
}

/** `NativeBridge.java:61` con su `clearLinkCursor()`: la marca se quita dejando el hueco, no tirando el objeto. */
function inviteClear(context: WebOperationContext): void {
  if (context.invites) Object.assign(context.invites, { owner: '', chat: '', revoked: false, date: 0, link: '' });
}

/**
 * `NativeBridge.java:3648-3649`: el marcador solo vale si es de esta cuenta, este chat y esta pestaña, con la misma
 * fecha y el mismo enlace con los que se cortó la página anterior. `getChatInviteLinks` aceptaría un marcador escrito
 * a mano y repetiría o saltaría filas, que es peor que decir «vuelve a abrirlos».
 */
function inviteCursorHeld(context: WebOperationContext, target: string, revoked: boolean, marker: { date: number; link: string }): void {
  const held = context.invites;
  if (!held?.owner || held.owner !== context.selfId() || held.chat !== target || held.revoked !== revoked || held.date !== marker.date || held.link !== marker.link) invalid(INVITE_STALE);
}

/**
 * `AccountSafetyPolicy.java:10-12`: los cuatro verbos del correo de recuperación llevan la cuenta en la que se abrió
 * el panel. Un `accountId` que no es id es un formulario mal formado; uno válido que ya no es la cuenta activa es una
 * pantalla vieja, y Android la descarta sin escribir.
 */
function ownerGuard(context: WebOperationContext, params: TdValue): void {
  const problem = ownerProblem(params.accountId, context.selfId());
  if (problem === 'bad-id') invalid('Identificador no válido.');
  if (problem === 'changed') invalid(SAFETY_ACCOUNT);
}

/** `NativeBridge.java:240-244`, con las dos negativas de `:1347` y `:1358` cuando la respuesta no es un estado legible. */
function safePassword(state: TdValue, frase: string): TdValue {
  if (!passwordReadable(state)) invalid(frase);
  return passwordDto(state);
}

/** `NativeBridge.java:3659-3665`: la página, con el creador fijado en esta cuenta y las filas que Telegram confirmó. */
async function inviteLoad(context: WebOperationContext, target: string, revoked: boolean, marker?: { date: number; link: string } | null): Promise<TdValue> {
  const result = await context.invoke({
    _: 'getChatInviteLinks', chat_id: target, creator_user_id: Number(context.selfId()), is_revoked: revoked,
    offset_date: marker?.date ?? 0, offset_invite_link: marker?.link ?? '', limit: INVITE_PAGE,
  });
  const rows = (result.invite_links ?? []).map(inviteRow).filter(Boolean) as TdValue[];
  const page = invitePage(rows, Number(result.total_count) || 0, revoked);
  const last = rows[rows.length - 1];
  inviteClear(context);
  // `NativeBridge.java:3668-3671`: la marca de la siguiente página es lo último de lo que Telegram dio, no lo que
  // la pantalla recuerda; si la lista se acabó, el marcador viejo queda retirado.
  if (page.next && last) Object.assign(context.invites ?? {}, { owner: context.selfId(), chat: target, revoked, date: last.created, link: last.link });
  return page;
}

/** El dispatcher está cerrado: los nombres y los argumentos TDLib los decide el servidor, nunca el visitante. */
/**
 * Las cinco órdenes que escriben en el historial, con las tres frases que Android tiene para cada una: la negativa
 * mientras el chat está dudoso —`NativeBridge.java:751`, `:5068`, `:5075`, `:5083` y `NativeCatalog.java:117`, y el
 * puente de `NativeBridge.java:840` no ofrece reconocimiento por ningún lado—, la de ya hay un envío en vuelo
 * (`TdSession.java:1106`, `:1153`, `:1168`) y la del vencimiento (`TdSession.java:1135`, `:1163`, `:1190`).
 */
const SEND_ORDERS: Record<string, { dudoso: string | null; enVuelo: string; vencido: string }> = {
  'send.text': {
    dudoso: 'Comprueba el envío anterior antes de repetirlo.',
    enVuelo: 'Revisa el texto, los permisos y el estado del envío.',
    vencido: 'El envío no se confirmó a tiempo. Puede llegar todavía: revisa el historial antes de reenviar. No se reintentó automáticamente.',
  },
  'send.attachment': {
    dudoso: 'Revisa el envío anterior en el historial antes de enviar otro archivo.',
    enVuelo: 'Comprueba la conexión y los permisos de envío.',
    vencido: 'Envío sin confirmar. Puede llegar todavía; comprueba el historial antes de repetirlo.',
  },
  'send.album': {
    dudoso: 'Revisa el envío anterior en el historial antes de enviar un álbum.',
    enVuelo: 'Elige entre 2 y 10 fotos y revisa el estado del envío.',
    vencido: 'Envío sin confirmar. Puede llegar todavía; comprueba el historial antes de repetirlo.',
  },
  'send.paidMedia': {
    dudoso: 'Revisa el envío anterior en el historial antes de publicar multimedia de pago.',
    enVuelo: 'Comprueba la conexión y los permisos de envío.',
    vencido: 'Envío sin confirmar. Puede llegar todavía; comprueba el historial antes de repetirlo.',
  },
  // `NativeCatalog.java:132` remata en `TdSession.java:1144` (`sendContent`) cuando el vale trae contenido y en
  // `TdSession.java:1197` (`sendInline`) cuando trae la pareja consulta-resultado del bot de GIF: las dos marcan
  // el vuelo y dudan del vencimiento, pero solo `sendContent` lo niega con frase —`TdSession.java:1198` se calla
  // y `TdSession.java:1202` avisa con otra cadena—, así que la orden web, que responde un booleano, se queda con
  // las dos frases del contenido. La duda sí la corta `NativeCatalog.java:117`, y `NativeBridge.java:840` no da cómo.
  'send.catalog': {
    dudoso: 'Comprueba el envío anterior en el historial antes de volver a enviar.',
    enVuelo: 'Comprueba la conexión y los permisos de envío.',
    vencido: 'Envío sin confirmar. Puede llegar todavía; comprueba el historial antes de repetirlo.',
  },
};

/**
 * El Envío del puente: `sending.add(chat)` al empezar y `sending.remove(chat)` al acabar
 * (`TdSession.java:1119` y `:1132-1134`), el 408 convertido en envío sin confirmar (`:1135`, `:1162`, `:1189`)
 * y, antes de todo, las dos negativas del puente: la de `NativeBridge` mientras el chat esté dudoso y la de
 * `TdSession` mientras otro envío siga en vuelo. Aquí el tiempo de espera lo pone `invoke` —cuarenta y cinco
 * segundos, `tdlib.ts:1117`— y su vencimiento sale como `504`, que es lo que Android numera `408`: el mensaje
 * puede haber llegado, así que no se reintenta y se avisa con su frase.
 */
export async function executeWebOperation(context: WebOperationContext, method: string, params: TdValue): Promise<unknown> {
  const order = Object.hasOwn(SEND_ORDERS, method) ? SEND_ORDERS[method] : undefined;
  if (!order) return dispatchWebOperation(context, method, params);
  const chat = params.chatId === undefined ? context.activeId() : id(params.chatId);
  if (!chat) return dispatchWebOperation(context, method, params);
  // `BridgePolicy` solo deja pasar el texto con `acknowledge`: los otros cuatro se niegan hasta que un envío
  // confirmado borre la marca, igual que en `MainActivity.java:420`, donde «Enviar de todas formas» llama a
  // `acknowledgeUncertain` antes de volver a escribir.
  if (order.dudoso && context.uncertainNow?.(chat)) {
    if (method === 'send.text' && params.acknowledge === true) context.acknowledgeUncertain?.(chat);
    else throw new TelegramGatewayError(409, order.dudoso);
  }
  // `sending.contains(activeChat)` (`TdSession.java:1106`, `:1153`, `:1168`): la segunda escritura no se aparca
  // detrás de la primera, se niega, porque quien la pide no sabe si la otra llegó.
  if (context.isSending?.(chat)) throw new TelegramGatewayError(409, order.enVuelo);
  context.markSending?.(chat, true);
  try {
    return await dispatchWebOperation(context, method, params);
  } catch (error) {
    if (error instanceof TelegramGatewayError && error.statusCode === 504) {
      context.markUncertain?.(chat);
      throw new TelegramGatewayError(504, order.vencido);
    }
    throw error;
  } finally {
    context.markSending?.(chat, false);
  }
}

const SEND_QUERIES = new Set(['sendMessage','sendMessageAlbum','sendInlineQueryResultMessage','sendPaidMedia','forwardMessages','resendMessages','sendQuickReplyShortcutMessages','sendBotStartMessage','sendScheduledMessages','editMessageSchedulingState']);
function positiveNumber(value:unknown):number{const number=Number(value);return Number.isSafeInteger(number)&&number>0?number:0;}
function sendTopicId(context:WebOperationContext,query:TdValue,target:string):number{
  const topic=query.topic_id??topicFor(context,target);if(!topic)return 0;
  if(typeof topic==='number')return positiveNumber(topic);
  return topic._==='messageTopicForum'?positiveNumber(topic.forum_topic_id):0;
}
async function requireCanSend(context:WebOperationContext,query:TdValue):Promise<void>{
  if(!context.canSendChat)return;const target=id(String(query.chat_id??context.activeId()??''));
  if(!await context.canSendChat(target,sendTopicId(context,query,target)))throw new TelegramGatewayError(403,'Telegram no permite escribir en esta conversación.');
}

async function dispatchWebOperation(context: WebOperationContext, method: string, params: TdValue): Promise<unknown> {
  const invoke = async(query: TdValue)=>{if(SEND_QUERIES.has(query._??''))await requireCanSend(context,query);return context.invoke(query);};
  switch (method) {
    case 'chat.close': await context.closeChat(); return true;
    case 'chat.saved': {
      const chat = await invoke({ _: 'createPrivateChat', user_id: id(context.selfId()), force: false });
      await context.openChat(id(String(chat.id))); return true;
    }
    case 'chat.find': {
      const chat = await invoke({ _: 'searchPublicChat', username: username(params.username) });
      await context.openChat(id(String(chat.id))); return true; }
    case 'chat.secret': return createSecretChat(context, params);
    case 'chat.pin':
    case 'chat.archive':
    case 'chat.unread':
    case 'chat.defaultSilent':
    case 'chat.translatable':
    case 'chat.autotranslate':
    case 'chat.mute': {
      const target = id(params.id);
      const value = boolean(params.value);
      if (method === 'chat.pin') await invoke({ _: 'toggleChatIsPinned', chat_id: target, chat_list: { _: 'chatListMain' }, is_pinned: value });
      if (method === 'chat.archive') await invoke({ _: 'addChatToList', chat_id: target, chat_list: { _: value ? 'chatListArchive' : 'chatListMain' } });
      if (method === 'chat.unread') await invoke({ _: 'toggleChatIsMarkedAsUnread', chat_id: target, is_marked_as_unread: value });
      if (method === 'chat.defaultSilent') await invoke({ _: 'toggleChatDefaultDisableNotification', chat_id: target, default_disable_notification: value });
      if (method === 'chat.translatable') await invoke({ _: 'toggleChatIsTranslatable', chat_id: target, is_translatable: value });
      if (method === 'chat.autotranslate') {
        const chat = await invoke({ _: 'getChat', chat_id: target });
        if (chat.type?._ !== 'chatTypeSupergroup' || !chat.type.is_channel) invalid('La traducción automática solo está disponible en canales compatibles.');
        await invoke({ _: 'toggleSupergroupHasAutomaticTranslation', supergroup_id: String(chat.type.supergroup_id), has_automatic_translation: value });
      }
      if (method === 'chat.mute') {
        const duration = integer(params.muteFor, 0, 2147483647, value ? 2147483647 : 0);
        const chat = await invoke({ _: 'getChat', chat_id: target });
        await invoke({ _: 'setChatNotificationSettings', chat_id: target, notification_settings: { ...chat.notification_settings, use_default_mute_for: false, mute_for: value ? duration : 0 } });
      }
      await context.refreshChat(target); return true;
    }
    case 'chat.username':
    case 'chat.username.set': {
      const target = id(params.id);
      const next = method.endsWith('.set') ? username(params.username ?? params.value) : '';
      const chat = await invoke({ _: 'getChat', chat_id: target });
      if (chat.type?._ !== 'chatTypeSupergroup') invalid('El chat no admite un nombre público editable.');
      const supergroup_id = String(chat.type.supergroup_id);
      if (method.endsWith('.set')) { await invoke({ _: 'setSupergroupUsername', supergroup_id, username: next }); await context.refreshChat(target); return true; }
      const group = await invoke({ _: 'getSupergroup', supergroup_id });
      return { editable: group.usernames?.editable_username ?? '', active: group.usernames?.active_usernames ?? [] };
    }
    case 'chat.profile': return profile(context, await invoke({ _: 'getChat', chat_id: id(params.id ?? context.activeId()) }));
    case 'chat.info': {
      const chat = await invoke({ _: 'getChat', chat_id: id(params.id) });
      const info = await profile(context, chat);
      return { title: chat.title ?? '', description: info.bio, descriptionKnown: true, canChange: chat.permissions?.can_change_info === true, maxTitle: 128, maxDescription: 255 };
    }
    case 'chat.info.set': {
      const target = id(params.id);
      if (params.field !== 'title' && params.field !== 'description') invalid();
      const value = text(params.value, params.field === 'title' ? 128 : 255, params.field === 'description');
      await invoke(params.field === 'title' ? { _: 'setChatTitle', chat_id: target, title: value } : { _: 'setChatDescription', chat_id: target, description: value });
      await context.refreshChat(target); return true;
    }
    case 'chat.autoDelete': {
      const chat = await invoke({ _: 'getChat', chat_id: id(params.id ?? context.activeId()) });
      return { seconds: chat.message_auto_delete_time ?? 0, canChange: chat.type?._ === 'chatTypePrivate' || chat.permissions?.can_change_info === true };
    }
    case 'chat.autoDelete.set': {
      const target = id(params.id ?? context.activeId());
      await invoke({ _: 'setChatMessageAutoDeleteTime', chat_id: target, message_auto_delete_time: integer(params.seconds, 0, 2147483647) });
      await context.refreshChat(target); return true;
    }
    case 'privacy.autoDelete': {
      const result = await invoke({ _: 'getDefaultMessageAutoDeleteTime' });
      return { seconds: result.time ?? 0, canChange: true };
    }
    case 'privacy.autoDelete.set': {
      const seconds = integer(params.seconds, 0, 365 * 86400);
      if (seconds % 86400 !== 0) invalid('El plazo predeterminado debe expresarse en días completos.');
      await invoke({ _: 'setDefaultMessageAutoDeleteTime', message_auto_delete_time: { _: 'messageAutoDeleteTime', time: seconds } }); return true;
    }
    case 'contacts.list':
    case 'contacts.search': {
      const result = method === 'contacts.list' ? await invoke({ _: 'getContacts' }) : await invoke({ _: 'searchContacts', query: text(params.query ?? '', 100, true), limit: 100 });
      return Promise.all((result.user_ids ?? []).slice(0, 500).map(async (user_id: unknown) => {
        const user = await invoke({ _: 'getUser', user_id: id(String(user_id)) });
        return { id: String(user.id), name: nameOf(user), username: activeUsername(user), bot: user.type?._ === 'userTypeBot' };
      }));
    }
    case 'contacts.open': {
      const chat = await invoke({ _: 'createPrivateChat', user_id: id(params.id), force: false });
      const target = id(String(chat.id)); await context.openChat(target); return target;
    }
    case 'contacts.remove':
    case 'contacts.add': {
      // `NativeBridge.java:1883` resuelve `target(params)` —el id de la pantalla es un chat— y escribe sobre el
      // `userId` de esa conversación. Mandando el id del chat a `removeContacts` TDLib no quitaba a nadie.
      const chat = await invoke({ _: 'getChat', chat_id: id(params.id) });
      const userId = privateUserId(chat);
      const user = await invoke({ _: 'getUser', user_id: Number(userId) });
      if (contactUnusable(user, userId, context.selfId())) invalid(CONTACT_NOT_ADDABLE);
      // Al quitar, `if(!user.isContact)`; al añadir, `if(user.isContact)`: no es un error, es que la persona ya
      // estaba como la pantalla pedía, y con el `false` la ficha se queda exactamente como se veía (`App.tsx:778`).
      const already = user.is_contact === true;
      if (method === 'contacts.remove' ? !already : already) return false;
      if (method === 'contacts.remove') {
        await invoke({ _: 'removeContacts', user_ids: [Number(userId)] });
        return true;
      }
      const { first, last } = contactDraft(user);
      await invoke({
        _: 'addContact', user_id: Number(userId), share_phone_number: false,
        contact: { _: 'importedContact', phone_number: '', first_name: first, last_name: last },
      });
      return true;
    }
    case 'profile.peer': return peer(context, await invoke({ _: 'getChat', chat_id: id(params.id) }));
    case 'profile.contact': return peer(context, await invoke({ _: 'createPrivateChat', user_id: id(params.id), force: false }));
    case 'profile.sender': {
      const message = await invoke({ _: 'getMessage', chat_id: chatId(context, params), message_id: messageId(params.id) });
      const sender = message.sender_id;
      if (sender?._ === 'messageSenderUser') return peer(context, await invoke({ _: 'createPrivateChat', user_id: id(String(sender.user_id)), force: false }));
      if (sender?._ === 'messageSenderChat') return peer(context, await invoke({ _: 'getChat', chat_id: id(String(sender.chat_id)) }));
      invalid('El mensaje no tiene un remitente accesible.');
    }
    case 'profile.block': {
      const chat = await invoke({ _: 'getChat', chat_id: id(params.id) });
      const sender_id = chat.type?._ === 'chatTypePrivate' ? { _: 'messageSenderUser', user_id: String(chat.type.user_id) } : { _: 'messageSenderChat', chat_id: String(chat.id) };
      await invoke({ _: 'setMessageSenderBlockList', sender_id, block_list: boolean(params.value) ? { _: 'blockListMain' } : null }); return true;
    }
    case 'account.profile': {
      const user = await invoke({ _: 'getMe' });
      const full = await invoke({ _: 'getUserFullInfo', user_id: id(String(user.id)) });
      const profile: TdValue = { id: String(user.id), firstName: user.first_name ?? '', lastName: user.last_name ?? '', username: activeUsername(user), usernames: user.usernames?.active_usernames ?? [], editableUsername: user.usernames?.editable_username ?? '', bio: full.bio?.text ?? '', bioEntities: fromTdEntities(full.bio), phoneNumber: user.phone_number ?? '', photoId: String(user.profile_photo?.id ?? '0') };
      if (full.birthdate) profile.birthday = { day: Number(full.birthdate.day) || 0, month: Number(full.birthdate.month) || 0, year: Number(full.birthdate.year) || 0 };
      if (full.business_info) profile.business = businessProfileDto(full.business_info);
      return profile;
    }
    case 'account.name': await invoke({ _: 'setName', first_name: text(params.firstName, 64), last_name: text(params.lastName ?? '', 64, true) }); return true;
    case 'account.bio': await invoke({ _: 'setBio', bio: text(params.bio, 140, true) }); return true;
    case 'account.username': await invoke({ _: 'setUsername', username: username(params.username) }); return true;
    case 'account.sessions': {
      const result = await invoke({ _: 'getActiveSessions' });
      return (result.sessions ?? []).map((session: TdValue) => ({
        id: String(session.id), current: session.is_current === true, device: session.device_model ?? '', platform: session.platform ?? '',
        version: `${session.application_name ?? ''} ${session.application_version ?? ''}`.trim(), location: session.location ?? '', ip: session.ip_address ?? '', lastActive: session.last_active_date ?? 0,
      }));
    }
    case 'account.session.revoke': {
      const target = id(params.id);
      const current = await invoke({ _: 'getActiveSessions' });
      const session = (current.sessions ?? []).find((item: TdValue) => String(item.id) === target);
      if (!session || session.is_current) invalid('No se puede revocar la sesión actual desde esta acción.');
      await invoke({ _: 'terminateSession', session_id: target }); return true;
    }
    case 'message.copy': {
      const target = chatId(context, params), message_id = messageId(params.id);
      const properties = await invoke({ _: 'getMessageProperties', chat_id: target, message_id });
      if (!properties.can_be_saved) throw new TelegramGatewayError(403, 'Telegram no permite copiar este contenido.');
      const message = await invoke({ _: 'getMessage', chat_id: target, message_id });
      if (message.self_destruct_in > 0 || message.self_destruct_type || message.ephemeral_content) throw new TelegramGatewayError(403, 'El contenido temporal no se puede copiar.');
      return { copyText: text(message.content?.text?.text ?? message.content?.caption?.text, 4096) };
    }
    case 'message.properties': {
      const target = chatId(context, params), message_id = messageId(params.id);
      const [properties, message, available] = await Promise.all([invoke({ _: 'getMessageProperties', chat_id: target, message_id }), invoke({ _: 'getMessage', chat_id: target, message_id }), invoke({ _: 'getMessageAvailableReactions', chat_id: target, message_id, row_size: 8 })]);
      const canCopy = properties.can_be_saved === true && Boolean(message.content?.text?.text || message.content?.caption?.text);
      const reactions = [...(available.top_reactions ?? []), ...(available.recent_reactions ?? []), ...(available.popular_reactions ?? [])].flatMap((item: TdValue): { kind: 'emoji' | 'custom'; emoji?: string; customEmojiId?: string; needsPremium?: boolean }[] => item.type?._ === 'reactionTypeEmoji' ? [{ kind: 'emoji', emoji: item.type.emoji }] : item.type?._ === 'reactionTypeCustomEmoji' ? [{ kind: 'custom', customEmojiId: String(item.type.custom_emoji_id), needsPremium: item.needs_premium === true }] : []);
      const paidReaction = [...(available.top_reactions ?? []), ...(available.recent_reactions ?? []), ...(available.popular_reactions ?? [])].some((item: TdValue) => item.type?._ === 'reactionTypePaid');
      // Los cinco medios que `editMessageMedia` admite de verdad: con cualquier otro contenido no hay nada que sustituir.
      const editableMedia = new Set(['messagePhoto', 'messageVideo', 'messageAnimation', 'messageAudio', 'messageDocument']);
      return { reply: properties.can_be_replied === true, copy: canCopy, copyContent: properties.can_be_copied === true, edit: properties.can_be_edited === true && message.content?._ === 'messageText', editChecklist: properties.can_be_edited === true && message.content?._ === 'messageChecklist', deleteSelf: properties.can_be_deleted_only_for_self === true || properties.can_be_deleted_for_all_users === true, deleteAll: properties.can_be_deleted_for_all_users === true, forward: properties.can_be_forwarded === true, pin: properties.can_be_pinned === true, editCaption: properties.can_be_edited === true && Boolean(message.content?.caption), editMedia: properties.can_edit_media === true && editableMedia.has(message.content?._), caption: message.content?.caption?.text ?? '', reactions, paid: paidReaction, report: properties.can_report_chat === true, canBePaid: properties.can_be_paid === true, allowCustom: available.allow_custom_emoji === true };
    }
    case 'message.edit':
    case 'message.edit.caption': {
      const target = chatId(context, params), message_id = messageId(params.id);
      const formatted = toTdText(params.text ?? params.caption, params.entities ?? [], method === 'message.edit' ? 4096 : 1024);
      if (method === 'message.edit' && !formatted.text.trim()) invalid('El mensaje no puede estar vacío.');
      const properties = await invoke({ _: 'getMessageProperties', chat_id: target, message_id });
      if (!properties.can_be_edited) throw new TelegramGatewayError(403, 'Telegram no permite editar este mensaje.');
      await invoke(method === 'message.edit' ? { _: 'editMessageText', chat_id: target, message_id, input_message_content: { _: 'inputMessageText', text: formatted, clear_draft: false } } : { _: 'editMessageCaption', chat_id: target, message_id, caption: formatted });
      await context.refreshHistory(); return true;
    }
    case 'message.delete':
    case 'messages.delete': {
      const target = chatId(context, params), message_ids = method === 'message.delete' ? [messageId(params.id)] : ids(params.ids);
      const revoke = boolean(params.revoke, false);
      for (const message_id of message_ids) {
        const properties = await invoke({ _: 'getMessageProperties', chat_id: target, message_id });
        if (revoke ? !properties.can_be_deleted_for_all_users : !properties.can_be_deleted_only_for_self && !properties.can_be_deleted_for_all_users) throw new TelegramGatewayError(403, 'Telegram no permite eliminar los mensajes con ese alcance.');
      }
      await invoke({ _: 'deleteMessages', chat_id: target, message_ids, revoke });
      await context.refreshHistory(); return true;
    }
    case 'message.pin': {
      const target = chatId(context, params), message_id = messageId(params.id), value = boolean(params.value, true);
      // `NativeBridge.java:4690-4695`: el puente Android pide las propiedades antes de fijar y solo fija `if (props.canBePinned)`;
      // aflojar no lo pregunta (`:3880` lo manda directo). La regla está documentada en el esquema: «A message can be pinned
      // only if messageProperties.can_be_pinned». Sin esta guarda la orden llegaba a TDLib y el error venía crudo.
      if (!value) { await unpinMessage(context, target, message_id); await context.refreshHistory(); return true; }
      const properties = await invoke({ _: 'getMessageProperties', chat_id: target, message_id });
      if (properties.can_be_pinned !== true) throw new TelegramGatewayError(403, 'Telegram no permite esta acción sobre el mensaje.');
      await invoke({ _: 'pinChatMessage', chat_id: target, message_id, disable_notification: true, only_for_self: true });
      await context.refreshHistory(); return true;
    }
    case 'message.forward':
    case 'messages.forward': {
      const from_chat_id = chatId(context, params), target = id(params.to);
      const message_ids = method === 'message.forward' ? [messageId(params.id)] : ids(params.ids);
      const send_copy = boolean(params.sendCopy, false), remove_caption = boolean(params.removeCaption, false);
      if (!send_copy && remove_caption) invalid('Quitar el pie de foto requiere enviar una copia.');
      const options = sendOptions(params);
      for (const message_id of message_ids) {
        const properties = await invoke({ _: 'getMessageProperties', chat_id: from_chat_id, message_id });
        if (send_copy ? !properties.can_be_copied : !properties.can_be_forwarded) throw new TelegramGatewayError(403, 'Telegram no permite reenviar o copiar este contenido.');
      }
      const result = await invoke({ _: 'forwardMessages', chat_id: target, from_chat_id, message_ids, options, send_copy, remove_caption });
      if (!Array.isArray(result.messages) || result.messages.length !== message_ids.length || result.messages.some((item: unknown) => !item)) throw new TelegramGatewayError(502, 'No se confirmó el reenvío completo. Comprueba el destino antes de repetirlo.');
      await context.refreshChat(target); return true;
    }
    case 'message.react':
    case 'message.react.custom': {
      const target = chatId(context, params), message_id = messageId(params.id), remove = boolean(params.remove, false);
      const reaction_type = method === 'message.react.custom' ? { _: 'reactionTypeCustomEmoji', custom_emoji_id: id(params.emoji) } : { _: 'reactionTypeEmoji', emoji: text(params.emoji, 32) };
      await invoke(remove ? { _: 'removeMessageReaction', chat_id: target, message_id, reaction_type } : { _: 'addMessageReaction', chat_id: target, message_id, reaction_type, is_big: false, update_recent_reactions: true });
      await context.refreshHistory(); return true;
    }
    case 'message.link': {
      const message = await invoke({ _: 'getMessage', chat_id: chatId(context, params), message_id: messageId(params.id) });
      if (message.self_destruct_in > 0 || message.self_destruct_type) invalid('Este mensaje no permite abrir su enlace.');
      const url = message.content?.link_preview?.url;
      if (typeof url !== 'string' || !/^https?:\/\//i.test(url) || url.length > 2048) invalid('El mensaje no contiene un enlace web compatible.');
      return { action: 'link', url };
    }
    case 'message.location.open': {
      // Android abre el mapa él mismo (`NativeBridge.java:425`); en la web nadie más puede abrirlo, así que el brazo
      // entrega la dirección y la pantalla la pone delante. Las guardas se vuelven a leer contra Telegram y no
      // contra la fila proyectada: el chat pudo protegerse o borrarse después de que se dibujara la tarjeta.
      const target = chatId(context, params), message_id = messageId(params.id);
      const message = await invoke({ _: 'getMessage', chat_id: target, message_id });
      const chat = await invoke({ _: 'getChat', chat_id: target });
      // `can_be_saved` se mudó a `getMessageProperties`, la misma fuente que consulta el brazo de copiar: leerlo solo
      // en el mensaje dejaría el chat cerrado como abierto cuando Telegram dice lo contrario.
      const properties = await invoke({ _: 'getMessageProperties', chat_id: target, message_id });
      const opened = locationOpenLink({ ...message, can_be_saved: properties.can_be_saved ?? message.can_be_saved }, chat);
      if ('error' in opened) throw new TelegramGatewayError(opened.error === LOCATION_PROTECTED ? 403 : 400, opened.error);
      return { action: 'link', url: opened.url };
    }
    case 'location.live.stop': {
      const target = chatId(context, params), message_id = messageId(params.id);
      const message = await invoke({ _: 'getMessage', chat_id: target, message_id });
      // `session.activeChat` de Android es aquí la conversación abierta: apagar una ubicación de otro chat no es lo
      // que la tarjeta promete, y su botón solo se pinta en la fila del chat que se está mirando.
      const refusal = liveStopError(message, target === context.activeId());
      if (refusal) invalid(refusal);
      await invoke({ _: 'editMessageLiveLocation', chat_id: target, message_id, location: null, reply_markup: null });
      // `NativeBridge.java:4921`: se suelta el seguimiento solo si la fila que se apaga es la compartida abierta por
      // la sesión —apagar una ubicación vieja mientras hay otra viva no deja el puente sin su marca—.
      if (context.live && context.live.message === message_id) Object.assign(context.live, { chat: '', message: 0, period: 0, expiresAt: 0 });
      await context.refreshHistory();
      return true;
    }
    case 'message.translate': {
      const language = text(params.language, 16);
      if (!/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(language)) invalid('Idioma no válido.');
      const result = await invoke({ _: 'translateMessageText', chat_id: chatId(context, params), message_id: messageId(params.id), to_language_code: language });
      return { text: result.text ?? '', entities: fromTdEntities(result) };
    }
    case 'chat.pinned':
    case 'pinned.list': {
      // `NativeBridge.java:3878-3880`: la búsqueda de fijados se hace dentro del tema abierto
      // (`search.topicId = new TdApi.MessageTopicForum(topic)`). Con `topic_id: null` fijo, la barra de un foro
      // enseñaba el fijado de otro hilo y el desfijado caía sobre un mensaje que la pantalla no estaba viendo.
      const target = chatId(context, params);
      const result = await invoke({ _: 'searchChatMessages', chat_id: target, query: '', from_message_id: 0, offset: 0, limit: method === 'chat.pinned' ? 1 : 100, filter: { _: 'searchMessagesFilterPinned' }, topic_id: topicFor(context, target) });
      const messages = await context.projectMessages((result.messages ?? []).filter(Boolean));
      return method === 'chat.pinned' ? messages[0] ?? null : messages;
    }
    case 'messages.search':
    case 'messages.search.more': {
      const query = text(params.query ?? '', 100, true), kind = filter(params.filter);
      const min_date = integer(params.from, 0, 2147483647, 0), max_date = integer(params.until, 0, 2147483647, 0);
      if (min_date && max_date && min_date > max_date) invalid('El intervalo de fechas no es válido.');
      if (params.global === true) { if (kind._ === FILTER_MENTION) invalid(MENTIONS_OUTSIDE_CHAT); // `NativeBridge.java:4290`: fuera de un chat, la mención no tiene qué filtrar
        if (!query.trim() && kind._ === FILTER_EMPTY) return EMPTY_SEARCH; const result = await invoke({ _: 'searchMessages', query, offset: text(params.offset ?? '', 1024, true), limit: SEARCH_PAGE, filter: kind, min_date, max_date }); // `:4291`: sin texto y sin filtro no se pregunta a Telegram
        const found = (result.messages ?? []).filter(Boolean); const titles = await searchTitles(found, { known: chat => context.chatKnown?.(chat) === true, of: chat => context.chatOf?.(chat) ?? Promise.resolve(undefined) }); return { messages: (await context.projectMessages(found)).map(row => searchRow(row, titles)), nextOffset: result.next_offset ?? '', total: result.total_count ?? 0 }; // `:4298` con su `:4305`, y el título de `NativeSnapshot.java:129` en cada fila
      }
      const target = chatId(context, params), sender = text(params.sender ?? '', 30, true);
      const sender_id = sender ? sender === 'chat' ? { _: 'messageSenderChat', chat_id: target } : { _: 'messageSenderUser', user_id: id(sender) } : null;
      const key = JSON.stringify([target, query, kind, min_date, max_date, sender]);
      const prior = context.searches?.get(target);
      if (method === 'messages.search.more' && (!prior || prior.key !== key)) invalid('La búsqueda cambió; vuelve a iniciarla.');
      const from_message_id = method === 'messages.search.more' ? prior!.offset : 0;
      if (method === 'messages.search.more' && from_message_id === 0) return { messages: [], next: false };
      const result = await invoke({ _: 'searchChatMessages', chat_id: target, query, sender_id, from_message_id, offset: 0, limit: 50, filter: kind, topic_id: null });
      const raw = (result.messages ?? []).filter((item: TdValue | null) => item && (!min_date || item.date >= min_date) && (!max_date || item.date <= max_date));
      const remote = (result.messages ?? []).filter(Boolean);
      const last = remote.length ? Number(remote.at(-1).id) : 0;
      const next = last > 0 && last !== from_message_id;
      context.searches?.set(target, { key, offset: next ? last : 0 });
      const messages = await context.projectMessages(raw);
      return method === 'messages.search.more' || params.page === true ? { messages, next } : messages;
    }
    case 'draft.set': {
      const target = chatId(context, params), topic = integer(params.topicId, 0, 2147483647, 0);
      const formatted = toTdText(params.text, params.entities ?? []);
      let reply = !formatted.text.trim() || params.reply === undefined || params.reply === '0' || params.reply === '' ? 0 : messageId(params.reply);
      const topic_id = topic ? { _: 'messageTopicForum', forum_topic_id: topic } : null;
      const draft = () => !formatted.text.trim() && !reply ? null : { _: 'draftMessage', reply_to: reply ? { _: 'inputMessageReplyToMessage', message_id: reply } : null, content: { _: 'draftMessageContentText', text: formatted } };
      let note: string | undefined;
      try { await invoke({ _: 'setChatDraftMessage', chat_id: target, topic_id, draft_message: draft() }); }
      catch (error) {
        if (!reply || !/^(?:MESSAGE_ID_INVALID|REPLY_MESSAGE_ID_INVALID|MESSAGE_NOT_FOUND)(?::|$)/.test((error as { message?: string })?.message ?? '')) throw error;
        reply = 0;
        await invoke({ _: 'setChatDraftMessage', chat_id: target, topic_id, draft_message: draft() });
        note = 'Telegram no aceptó la respuesta citada. El borrador se guardó sin ella.';
      }
      await context.refreshChat(target); return { chatId: target, topicId: topic, reply: reply ? String(reply) : undefined, ...(note ? { note } : {}) };
    }
    case 'history.byDate': {
      const target = id(params.id ?? context.activeId()), at = integer(params.at, 1, 2147483647);
      const message = await invoke({ _: 'getChatMessageByDate', chat_id: target, date: at });
      if (!message?.id) return null;
      await context.openChat(target, messageId(String(message.id))); return String(message.id);
    }
    case 'send.text': {
      const target = chatId(context, params), formatted = toTdText(params.text, params.entities ?? []);
      if (!formatted.text.trim()) invalid('El mensaje no puede estar vacío.');
      const reply = params.reply === undefined || params.reply === '0' || params.reply === '' ? 0 : messageId(params.reply);
      // `NativeBridge.java:751`: la selección se comprueba contra el original que TDLib tiene en su caché, y las
      // negativas son las tres frases de `ReplyQuote.java:17-19` —el puente falla con `invalid.getMessage()`, no con
      // un texto suyo—. `TdSession.java:1130`: en un chat secreto TDLib exige la cita nula, así que ahí se
      // responde al mensaje sin arrastrar el trozo seleccionado.
      const quote = params.quote === undefined ? null : toTdQuote(reply ? await invoke({ _: 'getMessage', chat_id: target, message_id: reply }) : undefined, params.quote);
      const replyBag = reply ? { _: 'inputMessageReplyToMessage', message_id: reply, ...(quote && (await context.chatOf?.(target))?.type?._ !== 'chatTypeSecret' ? { quote } : {}) } : null;
      const result = await invoke({ _: 'sendMessage', chat_id: target, topic_id: topicFor(context, target), options: sendOptions(params), reply_to: replyBag, input_message_content: { _: 'inputMessageText', text: formatted, clear_draft: true } });
      if (result._ !== 'message') throw new TelegramGatewayError(502, 'Telegram no confirmó el envío. Comprueba el chat antes de repetirlo.');
      await context.refreshHistory(); await context.refreshChat(target); return true;
    }
    case 'attachment.discard': {
      // Android responde true aunque el vale ya no estuviera: la pantalla llama esto al cerrar un panel
      // cuyo archivo ya se envió, y un error ahí se leería como si el archivo siguiera ocupando sitio.
      const token = typeof params.token === 'string' && UPLOAD_TOKEN.test(params.token) ? params.token : '';
      if (token) await context.uploads?.().drop(token);
      return true;
    }
    case 'share.import': {
      // `NativeBridge.java:887` y su `shareImport` (`:4774`), la segunda mitad de la ronda CO. Android no acepta
      // rutas del visitante: `ShellActivity` copia lo compartido a `share-inbox` y el brazo solo mueve lo que ya
      // está dentro. El almacén del compartir en la web es el caché de subidas (`web-uploads.ts`), que tampoco
      // escribe el visitante, así que por aquí viajan vales. Se copian las normas del brazo, en su orden:
      // conversación viva, entre 1 y 10 piezas, y por pieza archivo disponible y tipo declarado y acotado.
      // El tope de `UploadPolicy` no se repite: en la web lo impone el almacén antes de que el vale exista.
      const target = id(params.chat);
      if (!(await context.chatOf?.(target))) invalid('La conversación ya no está disponible.');
      const values = Array.isArray(params.items) ? params.items : [];
      if (values.length < 1 || values.length > SHARE_IMPORT_MAX) invalid('Comparte entre 1 y 10 archivos.');
      const moved: WebUpload[] = [];
      try {
        return values.map(raw => {
          const entry = (raw && typeof raw === 'object' ? raw : {}) as TdValue;
          const token = typeof entry.token === 'string' && UPLOAD_TOKEN.test(entry.token) ? entry.token : '';
          const upload = token ? context.uploads?.().get(token) : undefined;
          if (!upload) invalid('El archivo compartido ya no está disponible.');
          // Android mira el `mime` que trae el intent; aquí el tipo ya lo decidió el servidor al recibir las bytes,
          // y lo que el visitante dice solo tiene que caber: un mime imposible no llega a ninguna parte.
          const announced = typeof entry.mime === 'string' ? entry.mime : 'application/octet-stream';
          if (!announced || announced.length > 100) invalid('El tipo del archivo compartido no es válido.');
          upload.chat = target;
          moved.push(upload);
          return { token: upload.token, name: upload.name, size: upload.size, mime: upload.mime };
        });
      } catch (error) {
        // `shareImport` deshace la copia si una pieza falla: aquí se sueltan los vales ya pegados al chat, que es
        // lo equivalente —ninguna pieza queda vinculada a una conversación que no terminó de importarse—.
        for (const upload of moved) await context.uploads?.().drop(upload.token);
        throw error;
      }
    }
    case 'send.attachment': {
      const target = chatId(context, params), upload = uploadOf(context, params.token);
      // `NativeBridge.java:4774` pega el vale al chat elegido y `sendAttachment` lo comprueba (`item.chat!=session.activeChat`).
      // Solo estorba cuando el vale vino de un compartir; el adjunto del panel no lleva sello y sigue igual.
      if (upload.chat && upload.chat !== target) invalid('La conversación cambió. Vuelve a compartir los archivos.');
      await noteGuard(context, target, upload);
      const result = await invoke({
        _: 'sendMessage', chat_id: target, topic_id: topicFor(context, target), options: sendOptions(params), reply_to: replyTo(params.reply),
        input_message_content: mediaContent(upload, captionOf(params), boolean(params.spoiler, false)),
      });
      if (result._ !== 'message') throw new TelegramGatewayError(502, 'Telegram no confirmó el envío. Comprueba el chat antes de repetirlo.');
      await (context.uploads?.().sent?.(upload.token, result) ?? context.uploads?.().drop(upload.token));
      await context.refreshHistory(); await context.refreshChat(target); return true;
    }
    case 'send.album': {
      const target = chatId(context, params);
      const tokens = Array.isArray(params.tokens) ? params.tokens.map(token => uploadOf(context, token)) : [];
      const contents = albumContent(tokens, params);
      const result = await invoke({
        _: 'sendMessageAlbum', chat_id: target, topic_id: topicFor(context, target), options: sendOptions(params), reply_to: replyTo(params.reply),
        input_message_contents: contents,
      });
      const sent = Array.isArray(result.messages) ? result.messages : [];
      if (sent.length !== contents.length || sent.some((item: TdValue) => item?._ !== 'message')) {
        throw new TelegramGatewayError(502, 'Telegram no confirmó el álbum. Comprueba el chat antes de repetirlo.');
      }
      for (const [index, upload] of tokens.entries()) await (context.uploads?.().sent?.(upload.token, sent[index]) ?? context.uploads?.().drop(upload.token));
      await context.refreshHistory(); await context.refreshChat(target); return true;
    }
    case 'poll.send': {
      const target = chatId(context, params);
      const chat = await invoke({ _: 'getChat', chat_id: target });
      if (chat.type?._ === 'chatTypeSecret') invalid('Telegram no permite encuestas en chats secretos.');
      if (chat.type?._ === 'chatTypePrivate') {
        const user_id = String(chat.type.user_id ?? '');
        const other = user_id !== context.selfId() ? await invoke({ _: 'getUser', user_id }) : null;
        if (user_id !== context.selfId() && other?.type?._ !== 'userTypeBot') {
          invalid('Las encuestas solo pueden enviarse a bots o a Mensajes guardados en chats privados.');
        }
      }
      if (chat.permissions && chat.permissions.can_send_polls !== true) invalid('Este chat no permite encuestas.');
      const question = text(params.question, 255).trim();
      if (!Array.isArray(params.options) || params.options.length < 2 || params.options.length > 12) invalid('Escribe entre 2 y 12 opciones.');
      const values = params.options.map(option => {
        const value = text(option, 100).trim();
        if (!value) invalid('Cada opción debe tener entre 1 y 100 caracteres.');
        return value;
      });
      if (new Set(values.map(option => option.toLocaleLowerCase())).size !== values.length) invalid('Las opciones no pueden repetirse.');
      const media = (Array.isArray(params.media) ? params.media : []).filter(token => typeof token === 'string' && token);
      const photos = media.map(token => uploadOf(context, token));
      if (photos.length && photos.length !== values.length) invalid('Una encuesta con imágenes lleva una imagen en cada opción.');
      if (photos.some(photo => !POLL_IMAGE.has(photo.mime))) invalid('Cada opción admite una foto JPG, PNG o WebP.');
      const quiz = boolean(params.quiz, false);
      const explanation = text(params.explanation ?? '', 200, true).trim();
      const answer = integer(params.correct, 0, Number.MAX_SAFE_INTEGER, -1);
      if (quiz && (answer < 0 || answer >= values.length)) invalid('Elige una respuesta correcta.');
      const open_period = integer(params.duration ?? 0, 0, 2_628_000);
      if (open_period > 0 && open_period < 5) invalid('La encuesta debe cerrarse entre 5 segundos y 30 días y 1 hora después de enviarse.');
      const description = text(params.description ?? '', 1024, true).trim();
      const result = await invoke({
        _: 'sendMessage', chat_id: target, topic_id: topicFor(context, target), options: sendOptions(params), reply_to: replyTo(params.reply),
        input_message_content: {
          _: 'inputMessagePoll',
          question: toTdText(question, [], 255),
          options: values.map((option, index) => ({
            _: 'inputPollOption', text: toTdText(option, [], 100),
            media: photos[index] ? { _: 'inputPollMediaPhoto', photo: photoInput(photos[index]) } : null,
          })),
          description: description ? toTdText(description, [], 1024) : null,
          media: null,
          is_anonymous: boolean(params.anonymous, true),
          allows_multiple_answers: quiz ? false : boolean(params.multiple, false),
          allows_revoting: boolean(params.revoting, false),
          members_only: false,
          country_codes: [],
          shuffle_options: boolean(params.shuffle, false),
          hide_results_until_closes: boolean(params.hide, false),
          type: quiz
            ? { _: 'inputPollTypeQuiz', correct_option_ids: [answer], explanation: explanation ? toTdText(explanation, [], 200) : null, explanation_media: null }
            : { _: 'inputPollTypeRegular', allow_adding_options: false },
          open_period, close_date: 0, is_closed: false,
        },
      });
      if (result._ !== 'message') throw new TelegramGatewayError(502, 'Telegram no confirmó el envío. Comprueba el chat antes de repetirlo.');
      for (const photo of photos) await context.uploads?.().drop(photo.token);
      await context.refreshHistory(); await context.refreshChat(target); return true;
    }
    case 'share.contact': {
      const target = chatId(context, params);
      const chat = await invoke({ _: 'getChat', chat_id: target });
      if (chat.permissions && chat.permissions.can_send_other_messages !== true) invalid('Este chat no permite compartir contactos.');
      const user = await invoke({ _: 'getUser', user_id: id(params.id) });
      const phone = typeof user.phone_number === 'string' ? user.phone_number.trim().slice(0, 32) : '';
      if (!phone) {
        throw new TelegramGatewayError(400, 'Telegram no comparte el número de teléfono de este usuario. Solo puedes compartir contactos cuyo número ya está visible.');
      }
      const first = typeof user.first_name === 'string' ? user.first_name.trim().slice(0, 64) : '';
      const last = typeof user.last_name === 'string' ? user.last_name.trim().slice(0, 64) : '';
      const result = await invoke({
        _: 'sendMessage', chat_id: target, topic_id: topicFor(context, target), options: sendOptions(params), reply_to: replyTo(params.reply),
        input_message_content: {
          _: 'inputMessageContact',
          contact: { _: 'contact', phone_number: phone, first_name: first || (last ? '' : 'Contacto'), last_name: last, vcard: '', user_id: Number(id(params.id)) },
        },
      });
      if (result._ !== 'message') throw new TelegramGatewayError(502, 'Telegram no confirmó el envío. Comprueba el chat antes de repetirlo.');
      await context.refreshHistory(); await context.refreshChat(target); return true;
    }
    case 'share.location': {
      const target = chatId(context, params);
      const chat = await invoke({ _: 'getChat', chat_id: target });
      if (chat.permissions && chat.permissions.can_send_other_messages !== true) invalid('Este chat no permite compartir ubicaciones.');
      const latitude = coordinate(params.latitude, 90), longitude = coordinate(params.longitude, 180);
      const accuracy = soft(params.accuracy, 500);
      const result = await invoke({
        _: 'sendMessage', chat_id: target, topic_id: topicFor(context, target), options: sendOptions(params), reply_to: replyTo(params.reply),
        input_message_content: {
          _: 'inputMessageLocation',
          location: { _: 'location', latitude, longitude, horizontal_accuracy: accuracy },
        },
      });
      if (result._ !== 'message') throw new TelegramGatewayError(502, 'Telegram no confirmó el envío. Comprueba el chat antes de repetirlo.');
      await context.refreshHistory(); await context.refreshChat(target); return true;
    }
    case 'location.live.start': {
      const target = chatId(context, params);
      const chat = await invoke({ _: 'getChat', chat_id: target });
      if (chat.permissions && chat.permissions.can_send_other_messages !== true) invalid('Este chat no permite compartir ubicaciones.');
      const ahora = Math.floor(Date.now() / 1000);
      const abierta = context.live;
      // El orden es el del puente: `NativeBridge.java:4829` niega la compartida que sigue viva antes de que `:4831`
      // mire el periodo, así que quien pide dos cosas mal a la vez oye «Ya estás compartiendo…» y no la cota. La
      // cuenta atrás vencida libera el hueco porque es lo que hace el reloj de `:4911-4913` al apagarse `remainingMs`.
      if (abierta?.message && (abierta.expiresAt === 0 || abierta.expiresAt > ahora)) invalid(LIVE_ALREADY);
      if (abierta?.pending) invalid(LIVE_IN_FLIGHT);
      const period = livePeriod(params.period);
      if (typeof period === 'string') invalid(period);
      // Las coordenadas las leyó el navegador (`web-location.ts`), nunca este proceso: aquí solo se mide que sean
      // una latitud y una longitud de verdad —`MessageExtras.validLocation:129-131`— y que el rumbo y la precisión
      // entren en su cota, igual que el flujo fijo de `share.location`.
      const latitude = coordinate(params.latitude, 90), longitude = coordinate(params.longitude, 180);
      const accuracy = soft(params.accuracy, 500);
      if (abierta) abierta.pending = true;
      let result: TdValue;
      try {
        result = await invoke({
          _: 'sendMessage', chat_id: target, topic_id: topicFor(context, target), options: sendOptions(params), reply_to: replyTo(params.reply),
          // `NativeBridge.java:4862-4864`: el punto con su precisión, el rumbo con la regla de `:76-81` —cero es
          // «no se sabe», no «hacia el norte»—, el periodo de la librería y el radio de aviso a cero, que es como
          // lo manda Android. El hilo lo pone la sesión, como en cualquier otra escritura (`TdSession.java:1123`).
          input_message_content: {
            _: 'inputMessageLiveLocation',
            location: { _: 'liveLocation', location: { _: 'location', latitude, longitude, horizontal_accuracy: accuracy },
              heading: liveHeading(params.heading), live_period: period, proximity_alert_radius: 0 },
          },
        });
      } finally { if (abierta) abierta.pending = false; }
      if (result._ !== 'message') throw new TelegramGatewayError(502, 'Telegram no confirmó el envío. Comprueba el chat antes de repetirlo.');
      // `NativeBridge.java:4867`: la fila escrita y el instante en que deja de renovarse, y `:4871-4873` abren el
      // seguimiento con la misma pareja chat-mensaje que la tarjeta necesitará para apagarse.
      const message_id = Number(result.id ?? 0);
      const expiresAt = liveExpiresAt(Number(result.date ?? ahora), period);
      if (abierta) Object.assign(abierta, { chat: target, message: message_id, period, expiresAt });
      await context.refreshHistory(); await context.refreshChat(target);
      return { id: String(message_id), chatId: target, expiresAt };
    }
    case 'send.paidMedia': {
      const target = chatId(context, params);
      const chat = await invoke({ _: 'getChat', chat_id: target });
      if (chat.type?._ !== 'chatTypeSupergroup' || chat.type.is_channel !== true) invalid('La multimedia de pago solo se puede publicar en un canal.');
      const tokens = Array.isArray(params.tokens) ? params.tokens : [];
      if (tokens.length < 1 || tokens.length > 10) invalid('Publica entre 1 y 10 fotos o vídeos de pago.');
      const uploads = tokens.map(token => uploadOf(context, token));
      const pieces = uploads.map(upload => {
        const video = upload.kind === 'video';
        if (!video && !POLL_IMAGE.has(upload.mime)) invalid('La multimedia de pago solo admite fotos JPEG, PNG o WebP y vídeos.');
        return {
          _: 'inputPaidMedia',
          type: video
            ? { _: 'inputPaidMediaTypeVideo', cover: null, start_timestamp: 0, duration: 0, supports_streaming: true }
            : { _: 'inputPaidMediaTypePhoto', video: null },
          media: { _: 'inputFileLocal', path: upload.path },
          thumbnail: null, added_sticker_file_ids: [], width: upload.width, height: upload.height,
        };
      });
      const full = await invoke({ _: 'getSupergroupFullInfo', supergroup_id: String(chat.type.supergroup_id) });
      if (full.has_paid_media_allowed !== true) {
        throw new TelegramGatewayError(400, 'Este canal no tiene activada la función de contenido de pago en Telegram.');
      }
      const option = await invoke({ _: 'getOption', name: 'paid_media_message_star_count_max' });
      const maximum = starCeiling(option?._ === 'optionValueInteger' ? Number(option.value) : 0);
      const price = starCount(params.starCount, maximum);
      const result = await invoke({
        _: 'sendMessage', chat_id: target, topic_id: topicFor(context, target), options: sendOptions(params), reply_to: replyTo(params.reply),
        input_message_content: {
          _: 'inputMessagePaidMedia', star_count: price, paid_media: pieces,
          caption: captionOf(params), show_caption_above_media: false, payload: '',
        },
      });
      if (result._ !== 'message') throw new TelegramGatewayError(502, 'Telegram no confirmó el envío. Comprueba el canal antes de repetirlo.');
      for (const upload of uploads) await (context.uploads?.().sent?.(upload.token, result) ?? context.uploads?.().drop(upload.token));
      await context.refreshHistory(); await context.refreshChat(target); return true;
    }
    case 'account.photo.delete': {
      const me = await invoke({ _: 'getMe' });
      const photoId = me.profile_photo?.id;
      if (!photoId || Number(photoId) <= 0) return false;
      await invoke({ _: 'deleteProfilePhoto', profile_photo_id: String(photoId) });
      await context.refreshSelf?.();
      return true;
    }
    case 'chat.photo.delete': {
      const target = id(params.id);
      const chat = await invoke({ _: 'getChat', chat_id: target });
      if (!communityChat(chat)) invalid('La foto solo se edita en grupos, supergrupos y canales.');
      // Sin foto no hay nada que borrar: Android responde `false` y la pantalla lo lee como «no cambió nada».
      if (!chat.photo) return false;
      if (!await chatAdmin(context, target)) {
        throw new TelegramGatewayError(403, 'Telegram no concede a esta cuenta permiso para cambiar la información de la comunidad.');
      }
      await invoke({ _: 'setChatPhoto', chat_id: target, photo: null });
      await context.refreshChat(target); return true;
    }
    case 'account.photo.pick': {
      // El selector y el recorte los hace el navegador; aquí llega un vale y sale la foto publicada.
      const upload = uploadOf(context, params.token);
      if (!POLL_IMAGE.has(upload.mime)) invalid('La foto de perfil admite JPEG, PNG o WebP.');
      await invoke({ _: 'setProfilePhoto', photo: { _: 'inputChatPhotoStatic', photo: { _: 'inputFileLocal', path: upload.path } }, is_public: false });
      await context.uploads?.().drop(upload.token);
      await context.refreshSelf?.();
      return true;
    }
    case 'chat.photo.pick': {
      const target = id(params.id);
      const chat = await invoke({ _: 'getChat', chat_id: target });
      if (!communityChat(chat)) invalid('La foto solo se edita en grupos, supergrupos y canales.');
      if (!await chatAdmin(context, target)) {
        throw new TelegramGatewayError(403, 'Telegram no concede a esta cuenta permiso para cambiar la información de la comunidad.');
      }
      const upload = uploadOf(context, params.token);
      if (!POLL_IMAGE.has(upload.mime)) invalid('La foto de la comunidad admite JPEG, PNG o WebP.');
      await invoke({ _: 'setChatPhoto', chat_id: target, photo: { _: 'inputChatPhotoStatic', photo: { _: 'inputFileLocal', path: upload.path } } });
      await context.uploads?.().drop(upload.token);
      await context.refreshChat(target);
      return true;
    }
    case 'password.state': return safePassword(await invoke({ _: 'getPasswordState' }), 'No se pudo leer la contraseña de dos pasos.');
    case 'password.set': {
      const current = text(params.current ?? '', 256, true), next = text(params.next ?? '', 256, true), hint = text(params.hint ?? '', 64, true);
      if (!next && !boolean(params.confirmRemove, false)) invalid('Confirma que quieres quitar la contraseña de dos pasos.');
      const state = await invoke({ _: 'setPassword', old_password: current, new_password: next, new_hint: hint, set_recovery_email_address: false, new_recovery_email_address: '' });
      return safePassword(state, 'Telegram cambió la contraseña, pero no se pudo leer el nuevo estado.');
    }
    case 'password.email.set': {
      // `NativeBridge.java:1339-1350`, con sus cuatro guardas en el orden del puente.
      ownerGuard(context, params);
      const password = passwordField(params.password);
      const email = recoveryEmail(params.email);
      const current = await invoke({ _: 'getPasswordState' });
      if (current.has_password !== true) invalid(SAFETY_NO_PASSWORD);
      const next = await invoke({ _: 'setRecoveryEmailAddress', password, new_recovery_email_address: email });
      return safePassword(next, SAFETY_SET_UNREADABLE);
    }
    case 'password.email.check':
    case 'password.email.resend':
    case 'password.email.cancel': {
      // `NativeBridge.java:1351-1360`: las tres acciones son el mismo cuerpo con tres funciones de TDLib, y el
      // código solo se lee y se exige en «check» —en reenviar y cancelar `code` vale cadena vacía—.
      ownerGuard(context, params);
      const code = method === 'password.email.check' ? recoveryCode(params.code) : '';
      const current = await invoke({ _: 'getPasswordState' });
      if (!current.recovery_email_address_code_info) invalid(SAFETY_NOTHING_PENDING);
      const next = await invoke(method === 'password.email.check' ? { _: 'checkRecoveryEmailAddressCode', code }
        : method === 'password.email.resend' ? { _: 'resendRecoveryEmailAddressCode' } : { _: 'cancelRecoveryEmailAddressVerification' });
      return safePassword(next, SAFETY_READ_FAILED);
    }
    case 'scheduled.list': {
      const target = panelChat(context, params);
      const result = await invoke({ _: 'getChatScheduledMessages', chat_id: target });
      const messages = await context.projectMessages((result.messages ?? []).filter(Boolean));
      return messages;
    }
    case 'scheduled.delete': {
      const target = panelChat(context, params);
      const row = await scheduledRow(context, target, messageId(params.messageId));
      // `NativeBridge.java:225`: `DeleteMessages` con `revoke=true` sobre el identificador que la pantalla pidió.
      await invoke({ _: 'deleteMessages', chat_id: target, message_ids: [Number(row.id)], revoke: true });
      await context.refreshHistory(); await context.refreshChat(target); return true;
    }
    case 'scheduled.reschedule': {
      const target = panelChat(context, params), id = messageId(params.messageId);
      // `NativeBridge.java:206-210`: la hora se corta antes de leer nada. «Cuando se conecte» no lleva fecha, y la
      // ventana de 367 días es la misma que Android corta en `sendOptions` (`NativeBridge.java:170-179`).
      const online = boolean(params.online, false);
      let state: TdValue | null = null;
      if (online) state = { _: 'messageSchedulingStateSendWhenOnline' };
      else {
        const at = integer(params.at, -2147483648, 2147483647, 0);
        const now = Math.floor(Date.now() / 1000);
        if (at < now + 5 || at > now + 367 * 86400) invalid('Elige una hora entre ahora y los próximos 367 días.');
        state = { _: 'messageSchedulingStateSendAtDate', send_date: at };
      }
      const row = await scheduledRow(context, target, id, true);
      // `NativeBridge.java:219`: una sola escritura sobre la fila que ya está programada. El mensaje sigue siendo el
      // mismo, con su id de la bandeja; borrarlo y reenviarlo era dejarlo sin copia si el reenvío fallaba.
      await invoke({ _: 'editMessageSchedulingState', chat_id: target, message_id: Number(row.id), scheduling_state: state });
      await context.refreshHistory(); await context.refreshChat(target); return true;
    }
    case 'scheduled.sendNow': {
      const target = panelChat(context, params);
      const row = await scheduledRow(context, target, messageId(params.messageId), true);
      // `NativeBridge.java:217-219` con `now`: el estado nulo es la orden de enviar ya, no un contenido nuevo.
      await invoke({ _: 'editMessageSchedulingState', chat_id: target, message_id: Number(row.id), scheduling_state: null });
      await context.refreshHistory(); await context.refreshChat(target); return true;
    }
    case 'notes.read': {
      const target = chatId(context, params);
      const result = await invoke({ _: 'getChat', chat_id: target });
      return { text: result.draft_message?.content?.text?.text ?? '', entities: fromTdDraft(result.draft_message?.content?.text) };
    }
    case 'notes.write': {
      const target = chatId(context, params), formatted = toTdText(params.text, params.entities ?? []);
      await invoke({ _: 'setChatDraftMessage', chat_id: target, topic_id: null, draft_message: !formatted.text.trim() ? null : { _: 'draftMessage', reply_to: null, content: { _: 'draftMessageContentText', text: formatted } } });
      await context.refreshChat(target); return true;
    }
    case 'notes.clear': {
      const target = chatId(context, params);
      await invoke({ _: 'setChatDraftMessage', chat_id: target, topic_id: null, draft_message: null });
      await context.refreshChat(target); return true;
    }
    case 'privacy.get': {
      const keys = ['status','profilePhoto','phone','bio','birthdate','forwards','calls','voiceMessages','invites','findPhone','p2p','noPaidMessages','savedMusic','starGiftsAutoSave'];
      const settingFor = (key: string) => ({ status:{_:'userPrivacySettingShowStatus'}, profilePhoto:{_:'userPrivacySettingShowProfilePhoto'}, phone:{_:'userPrivacySettingShowPhoneNumber'}, bio:{_:'userPrivacySettingShowBio'}, birthdate:{_:'userPrivacySettingShowBirthdate'}, forwards:{_:'userPrivacySettingShowLinkInForwardedMessages'}, calls:{_:'userPrivacySettingAllowCalls'}, voiceMessages:{_:'userPrivacySettingAllowPrivateVoiceAndVideoNoteMessages'}, invites:{_:'userPrivacySettingAllowChatInvites'}, findPhone:{_:'userPrivacySettingAllowFindingByPhoneNumber'}, p2p:{_:'userPrivacySettingAllowPeerToPeerCalls'}, noPaidMessages:{_:'userPrivacySettingAllowUnpaidMessages'}, savedMusic:{_:'userPrivacySettingShowProfileAudio'}, starGiftsAutoSave:{_:'userPrivacySettingAutosaveGifts'} }[key]);
      const project = (rules: any[]) => {
        const allow: string[] = [], restrict: string[] = [], preserved: string[] = [], bases: string[] = [];
        for (const rule of rules ?? []) {
          if (rule?._ === 'userPrivacySettingRuleAllowAll') bases.push('everyone');
          else if (rule?._ === 'userPrivacySettingRuleRestrictAll') bases.push('nobody');
          else if (rule?._ === 'userPrivacySettingRuleAllowContacts') bases.push('contacts');
          else if (rule?._ === 'userPrivacySettingRuleAllowUsers') for (const u of rule.user_ids ?? []) allow.push(String(u));
          else if (rule?._ === 'userPrivacySettingRuleRestrictUsers') for (const u of rule.user_ids ?? []) restrict.push(String(u));
          else preserved.push('otras reglas de Telegram');
        }
        const value = bases.length === 1 ? bases[0] : 'custom';
        return { value, allowUsers: allow, restrictUsers: restrict, preserved: [...new Set(preserved)] };
      };
      const result = [];
      for (const key of keys) {
        const rules = await invoke({ _: 'getUserPrivacySettingRules', setting: settingFor(key) });
        result.push({ key, ...project(rules?.rules ?? []) });
      }
      return result;
    }
    case 'privacy.set': {
      const key = text(params.key, 20), value = text(params.value, 12);
      if (!['everyone','contacts','nobody'].includes(value)) invalid('Valor de privacidad no válido.');
      const allow = (Array.isArray(params.allowUsers) ? params.allowUsers : []).map((x: unknown) => Number(id(String(x))));
      const restrict = (Array.isArray(params.restrictUsers) ? params.restrictUsers : []).map((x: unknown) => Number(id(String(x))));
      if (allow.length + restrict.length > 200) invalid('Máximo 200 excepciones por ajuste.');
      const seen = new Set<number>();
      for (const x of [...allow, ...restrict]) { if (seen.has(x)) invalid('Hay usuarios duplicados en las excepciones.'); seen.add(x); }
      for (const x of allow) if (restrict.includes(x)) invalid('Un usuario no puede estar permitido y restringido a la vez.');
      const settingFor = (k: string) => ({ status:{_:'userPrivacySettingShowStatus'}, profilePhoto:{_:'userPrivacySettingShowProfilePhoto'}, phone:{_:'userPrivacySettingShowPhoneNumber'}, bio:{_:'userPrivacySettingShowBio'}, birthdate:{_:'userPrivacySettingShowBirthdate'}, forwards:{_:'userPrivacySettingShowLinkInForwardedMessages'}, calls:{_:'userPrivacySettingAllowCalls'}, voiceMessages:{_:'userPrivacySettingAllowPrivateVoiceAndVideoNoteMessages'}, invites:{_:'userPrivacySettingAllowChatInvites'}, findPhone:{_:'userPrivacySettingAllowFindingByPhoneNumber'}, p2p:{_:'userPrivacySettingAllowPeerToPeerCalls'}, noPaidMessages:{_:'userPrivacySettingAllowUnpaidMessages'}, savedMusic:{_:'userPrivacySettingShowProfileAudio'}, starGiftsAutoSave:{_:'userPrivacySettingAutosaveGifts'} }[k]);
      const current = await invoke({ _: 'getUserPrivacySettingRules', setting: settingFor(key) });
      const previous = current?.rules ?? [];
      const base: any[] = [];
      if (value === 'everyone') { base.push({ _: 'userPrivacySettingRuleAllowAll' }); if (restrict.length) base.push({ _: 'userPrivacySettingRuleRestrictUsers', user_ids: restrict }); }
      else if (value === 'contacts') { base.push({ _: 'userPrivacySettingRuleAllowContacts' }); if (allow.length) base.push({ _: 'userPrivacySettingRuleAllowUsers', user_ids: allow }); if (restrict.length) base.push({ _: 'userPrivacySettingRuleRestrictUsers', user_ids: restrict }); }
      else { base.push({ _: 'userPrivacySettingRuleRestrictAll' }); if (allow.length) base.push({ _: 'userPrivacySettingRuleAllowUsers', user_ids: allow }); }
      const before: any[] = [], after: any[] = [];
      let inBlock = false;
      const modeled = (r: any) => ['userPrivacySettingRuleAllowAll','userPrivacySettingRuleAllowContacts','userPrivacySettingRuleRestrictAll','userPrivacySettingRuleAllowUsers','userPrivacySettingRuleRestrictUsers'].includes(r?._);
      for (const rule of previous) { if (modeled(rule)) { inBlock = true; continue; } if (inBlock) after.push(rule); else before.push(rule); }
      const next = [...before, ...base, ...after];
      await invoke({ _: 'setUserPrivacySettingRules', setting: settingFor(key), rules: { _: 'userPrivacySettingRules', rules: next } });
      return true;
    }
    case 'privacy.blocked': {
      const offset = integer(params.offset, 0, 2147483647, 0);
      const result = await invoke({ _: 'getBlockedMessageSenders', block_list: { _: 'blockListMain' }, offset, limit: 50 });
      const items = (result.senders ?? []).map((s: any) => ({ kind: s._ === 'messageSenderUser' ? 'user' : 'chat', id: String(s._ === 'messageSenderUser' ? s.user_id : s.chat_id), name: '' }));
      return { items, total: result.total_count ?? 0, nextOffset: offset + items.length, hasMore: items.length > 0 && (items.length >= 50 || offset + items.length < (result.total_count ?? 0)) };
    }
    case 'privacy.unblock': {
      const kind = text(params.kind, 8), targetId = id(params.id);
      const sender = kind === 'user' ? { _: 'messageSenderUser', user_id: Number(targetId) } : { _: 'messageSenderChat', chat_id: Number(targetId) };
      await invoke({ _: 'setMessageSenderBlockList', sender_id: sender, block_list: null });
      return true;
    }
    // `NativeBridge.java:4974`: el resumen rápido proyectado con las seis claves de `storageDto` (`:4979`) y la
    // política de la cuenta (`TelegramCache.java:74`), que es lo que `BatchPanels.tsx:257` espera para dibujar el
    // campo de limpieza automática. El brazo devolvía el objeto crudo —en snake_case, con `files_size` y sin
    // `policy`— y el panel se quedaba sin resumen, sin detalle y sin controles.
    case 'storage.status': return cacheStatus(context, invoke);
    // `NativeBridge.java:4980-4989` con `TelegramCache.java:165-190`: el panel manda `days`, `category` y `chatId`,
    // el candado de `busy` responde antes de tocar TDLib y la salida son las tres claves que lee `BatchPanels.tsx:292`.
    // Antes leía `size`, `ttl` y `count` —ninguna pantalla los manda— y devolvía el `StorageStatistics` crudo.
    case 'storage.optimize': return cacheClear(context, invoke, params);
    case 'customEmoji.get': {
      const emojiId = id(params.id); if (!/^[1-9]\d*$/.test(emojiId)) invalid('Emoji personalizado no válido.');
      const customEmojiIds = [emojiId];
      const result = await invoke({ _: 'getCustomEmojiStickers', custom_emoji_ids: customEmojiIds });
      const sticker = (result.stickers ?? [])[0], media = stickerMedia(sticker); if (!media) invalid('Ese emoji personalizado no está disponible.'); context.publishImages?.([media]); return { id: emojiId, media, emoji: String(sticker.emoji ?? '') };
    }
    case 'emojiStatus.options': {
      // `NativeBridge.java:318-346`: tres lecturas encadenadas que siguen adelante aunque falle una, y la media al final.
      return await emojiStatusOptionsDto(context);
    }
    case 'emojiStatus.set': {
      const emoji = text(params.emoji ?? '', 32, true);
      await invoke({ _: 'setEmojiStatus', emoji_status: emoji ? { _: 'emojiStatusTypeCustomEmoji', custom_emoji_id: id(emoji) } : null });
      return true;
    }
    case 'stickers.installed': {
      const result = await invoke({ _: 'getInstalledStickerSets', sticker_type: { _: 'stickerTypeRegular' } });
      const packs = (result.sets ?? []).map((set: TdValue) => stickerInfo(set));
      context.publishImages?.(packs.map((pack: TdValue) => pack.thumbnail as WebMedia | undefined));
      return packs;
    }
    case 'emojiPacks.list': {
      const kind = text(params.kind ?? '', 10);
      const customEmoji = { _: 'stickerTypeCustomEmoji' };
      if (kind === 'installed') {
        const result = await invoke({ _: 'getInstalledStickerSets', sticker_type: customEmoji });
        const page = emojiPackPage(result.sets ?? [], 0);
        context.publishImages?.([...page.items.map((item: TdValue) => item.thumbnail as WebMedia | undefined)]);
        return page;
      }
      if (kind === 'search') {
        const query = text(params.query ?? '', 64, true).trim();
        if (!query) invalid('Escribe el nombre de un pack.');
        const result = await invoke({ _: 'searchStickerSets', sticker_type: customEmoji, query });
        const page = emojiPackPage(result.sets ?? [], 0);
        context.publishImages?.(page.items.map((item: TdValue) => item.thumbnail as WebMedia | undefined));
        return page;
      }
      if (kind === 'featured') {
        const offset = offsetOf(params.offset);
        const result = await invoke({ _: 'getTrendingStickerSets', sticker_type: customEmoji, offset, limit: 24 });
        const sets = result.sets ?? [];
        const next = offset + sets.length;
        const page = emojiPackPage(sets, sets.length > 0 && next < Number(result.total_count ?? 0) && next <= 10_000 ? next : 0);
        context.publishImages?.(page.items.map((item: TdValue) => item.thumbnail as WebMedia | undefined));
        return page;
      }
      invalid('Sección de emojis no válida.');
    }
    case 'stickers.get': {
      const result = await invoke({ _: 'getStickerSet', set_id: id(params.id) });
      const pack = stickerInfo(result);
      const stickers = (result.stickers ?? []).slice(0, 24).map((sticker: TdValue) => stickerMedia(sticker));
      pack.stickers = stickers.filter(Boolean);
      context.publishImages?.([...pack.stickers, pack.thumbnail]);
      return pack;
    }
    case 'emojiPacks.get': {
      const result = await invoke({ _: 'getStickerSet', set_id: id(params.id) });
      if (result.sticker_type?._ !== 'stickerTypeCustomEmoji') invalid('Este pack no contiene emojis personalizados.');
      const items = (result.stickers ?? []).flatMap((sticker: TdValue) => {
        const emojiId = customEmojiOf(sticker);
        if (!emojiId || emojiId === '0') return [];
        const media = stickerMedia(sticker);
        return [{ id: emojiId, emoji: String(sticker.emoji ?? ''), ...(media ? { media } : {}) }];
      });
      const pack = stickerInfo(result);
      pack.items = items;
      context.publishImages?.(items.map((item: TdValue) => item.media as WebMedia | undefined));
      return pack;
    }
    case 'stickers.search': {
      const raw = text(params.name, 80).trim();
      const name = raw.includes('/') ? raw.slice(raw.lastIndexOf('/') + 1) : raw;
      if (!/^[A-Za-z0-9_]{1,64}$/.test(name)) invalid('Escribe el nombre corto del pack (por ejemplo, Animals).');
      const result = await invoke({ _: 'searchStickerSet', name, ignore_cache: false });
      const pack = stickerInfo(result);
      context.publishImages?.([pack.thumbnail]);
      return pack;
    }
    case 'stickers.install': {
      const installed = boolean(params.installed);
      await invoke({ _: 'changeStickerSet', set_id: id(params.id), is_installed: installed, is_archived: false });
      return true;
    }
    case 'proxy.list': {
      const result = await invoke({ _: 'getProxies' });
      return (result.proxies ?? []).map((p: any) => ({ id: p.id, server: p.proxy?.server, port: p.proxy?.port, type: p.proxy?._, enabled: p.is_enabled === true, comment: p.comment ?? '' }));
    }
    case 'proxy.add': {
      const server = text(params.server, 255), port = integer(params.port, 1, 65535);
      const type = params.type === 'mtproto' ? { _: 'proxyTypeMtproto', secret: text(params.secret ?? '', 512, true) } : params.type === 'http' ? { _: 'proxyTypeHttp', username: text(params.username ?? '', 64, true), password: text(params.password ?? '', 64, true), http_only: boolean(params.httpOnly, false) } : { _: 'proxyTypeSocks5', username: text(params.username ?? '', 64, true), password: text(params.password ?? '', 64, true) };
      const result = await invoke({ _: 'addProxy', proxy: { _: 'proxy', server, port, type }, enable: boolean(params.enable, false), comment: text(params.comment ?? '', 64, true) });
      return { id: result.id };
    }
    case 'proxy.ping': {
      const result = await invoke({ _: 'pingProxy', proxy: params.proxy ?? null });
      return { seconds: result.seconds ?? 0 };
    }
    case 'proxy.enable': {
      await invoke({ _: 'enableProxy', proxy_id: integer(params.id, 1, 2147483647) });
      return true;
    }
    case 'proxy.disable': {
      await invoke({ _: 'disableProxy' });
      return true;
    }
    case 'proxy.remove': {
      await invoke({ _: 'removeProxy', proxy_id: integer(params.id, 1, 2147483647) });
      return true;
    }
    case 'backgrounds.list': {
      // `NativeBridge.java:5471-5480` sobre `AccountBackgrounds.java:99-104`: la lista sale proyectada, con `selected` de la tienda.
      return await backgroundsListDto(context, params);
    }
    case 'background.set': {
      // `NativeBridge.java:5491-5513`: el verbo es `setDefaultBackground` —el de la cuenta, no `setChatBackground`, el de una
      // conversación— y la fila que devuelve Telegram se guarda en el hueco del modo pedido antes de contestar.
      return await backgroundSetDto(context, params);
    }
    case 'message.readDate': {
      const result = await invoke({ _: 'getMessageReadDate', chat_id: chatId(context, params), message_id: messageId(params.id) });
      return { readDate: result.read_date ?? 0 };
    }
    case 'message.viewers': {
      const result = await invoke({ _: 'getMessageViewers', chat_id: chatId(context, params), message_id: messageId(params.id) });
      return (result.viewers ?? []).map((v: any) => ({ userId: String(v.user_id ?? v.chat_id ?? ''), viewed: v.view_date ?? 0 }));
    }
    case 'thread.load': {
      // `NativeBridge.threadLoad:3530` lee `id`/`messageId`/`before` (`BridgePolicy.id(p,"id")`), así que el chat sale del panel
      // que se abrió y no de la conversación activa: `CommentThread.tsx:34` manda los tres. Antes de la ronda EZ este brazo
      // pedía `thread` y `from` y devolvía `{messages, next:número}`, así que `:36` rechazaba la página: nunca se abrían.
      return await threadLoad(context, params, panelChat(context, params));
    }
    case 'chat.invite': {
      const target = panelChat(context, params);
      const result = await invoke({ _: 'createChatInviteLink', chat_id: target, name: text(params.name ?? '', 32, true), expiration_date: integer(params.expires, 0, 2147483647, 0), member_limit: integer(params.limit, 0, 99999, 0), creates_join_request: boolean(params.request, false) });
      return { link: result.invite_link, name: result.name, memberLimit: result.member_limit, createsJoinRequest: result.creates_join_request === true, expireDate: result.expiration_date ?? 0 };
    }
    case 'chat.invitelinks': {
      const target = panelChat(context, params);
      await inviteChat(context, target);
      const revoked = boolean(params.revoked, false);
      const marker = inviteCursor(params.cursor);
      if (marker) {
        inviteCursorHeld(context, target, revoked, marker);
        return inviteLoad(context, target, revoked, marker);
      }
      // `NativeBridge.java:3652`: empezar de nuevo tira el marcador guardado, para que una página vieja no
      // sobreviva a la pestaña en la que ya no está.
      inviteClear(context);
      await invitePermission(context, target, INVITE_PERMISSION.list);
      return inviteLoad(context, target, revoked);
    }
    case 'chat.invitelink.create': {
      const target = panelChat(context, params);
      await inviteChat(context, target);
      if (inviteStaleAccount(context, params)) return false;
      const name = text(params.name ?? '', INVITE_NAME, true).trim();
      const expiresIn = inviteNumber(params.expiresIn);
      const memberLimit = inviteNumber(params.memberLimit);
      const approval = boolean(params.approval);
      const problem = inviteProblem(name, expiresIn, memberLimit, approval);
      if (problem) invalid(problem);
      // `NativeBridge.java:3687`: un enlace sin nombre se guarda con el nombre de la app, que es lo que Android manda.
      await invitePermission(context, target, INVITE_PERMISSION.create);
      await context.invoke({ _: 'createChatInviteLink', chat_id: target, name: name || INVITE_DEFAULT_NAME, expiration_date: inviteExpiration(Date.now() / 1000, expiresIn), member_limit: memberLimit, creates_join_request: approval });
      inviteClear(context);
      await context.refreshChat(target);
      return true;
    }
    case 'chat.invitelink.edit': {
      const target = panelChat(context, params);
      await inviteChat(context, target);
      if (inviteStaleAccount(context, params)) return false;
      const link = text(params.link ?? '', INVITE_URL, true).trim();
      if (!inviteValidUrl(link)) invalid(INVITE_BAD_URL);
      const name = text(params.name ?? '', INVITE_NAME, true).trim();
      const expiresIn = inviteNumber(params.expiresIn);
      const memberLimit = inviteNumber(params.memberLimit);
      const approval = boolean(params.approval);
      const problem = inviteProblem(name, expiresIn, memberLimit, approval);
      if (problem) invalid(problem);
      const expiration = inviteExpiration(Date.now() / 1000, expiresIn);
      // `NativeBridge.java:3707`: Telegram manda; se lee el enlace antes de tocarlo, porque un enlace principal
      // o de suscripción no admite estos cambios y la fila que ve la pantalla puede ser de hace media hora.
      const current = await context.invoke({ _: 'getChatInviteLink', chat_id: target, invite_link: link });
      if (current?.invite_link !== link) invalid(INVITE_GONE);
      if (!inviteEditable(current)) {
        if (current.subscription_pricing != null) invalid(INVITE_SUBSCRIPTION);
        if (current.is_primary === true) invalid(INVITE_PRIMARY);
        invalid(INVITE_REVOKED);
      }
      await invitePermission(context, target, INVITE_PERMISSION.edit);
      const creator = String(Math.max(0, Number(current.creator_user_id) || 0));
      if (creator !== '0' && creator !== context.selfId()) invalid(INVITE_FOREIGN);
      await context.invoke({ _: 'editChatInviteLink', chat_id: target, invite_link: link, name, expiration_date: expiration, member_limit: memberLimit, creates_join_request: approval });
      inviteClear(context);
      await context.refreshChat(target);
      return true;
    }
    case 'chat.invitelink.revoke': {
      const target = panelChat(context, params);
      await inviteChat(context, target);
      if (inviteStaleAccount(context, params)) return false;
      const link = text(params.link ?? '', INVITE_URL, true).trim();
      if (!link) invalid(INVITE_NO_LINK);
      const current = await context.invoke({ _: 'getChatInviteLink', chat_id: target, invite_link: link });
      if (current?.invite_link !== link) invalid(INVITE_GONE);
      // `NativeBridge.java:3745`: revocar lo ya revocado no es un error, es un botón que alguien pulsó dos veces.
      if (current.is_revoked === true) return false;
      await invitePermission(context, target, INVITE_PERMISSION.revoke);
      const creator = String(Math.max(0, Number(current.creator_user_id) || 0));
      if (creator !== '0' && creator !== context.selfId()) invalid(INVITE_FOREIGN_REVOKE);
      await context.invoke({ _: 'revokeChatInviteLink', chat_id: target, invite_link: link });
      inviteClear(context);
      await context.refreshChat(target);
      return true;
    }
    case 'chat.requests': {
      // `NativeBridge.java:3561-3576` y `JoinRequests.java` enteros: el tipo de chat, el marcador de esta sesión,
      // el permiso y la página de veinte. Sale la forma que la pantalla espera, no el arreglo crudo de antes.
      return await joinRequestsRead(context, params);
    }
    case 'chat.request.answer': {
      // `NativeBridge.java:3611-3637`: grupo, cuenta, identidad, permiso y marcador borrado. La confirmación la
      // pone la pantalla con las dos frases del diálogo nativo, y `false` sigue queriendo decir «la persona canceló».
      return await joinRequestAnswer(context, params);
    }
    case 'chat.folderCount': {
      const folder = await invoke({ _: 'getChatFolder', chat_folder_id: integer(params.id, 1, 2147483647) });
      const result = await invoke({ _: 'getChatFolderChatCount', folder });
      return { count: result.count ?? 0, limit: result.limit ?? 0 };
    }
    case 'chat.senders.get': {
      const target = panelChat(context, params);
      const chat = await invoke({ _: 'getChat', chat_id: target });
      // `message_sender_id` vacío es Telegram diciendo que aquí no se elige identidad: la pantalla lo pinta cerrado.
      if (!chat.message_sender_id) return { canChoose: false, senders: [] };
      const result = await invoke({ _: 'getChatAvailableMessageSenders', chat_id: target });
      const senders: TdValue[] = [];
      let current: TdValue | undefined;
      for (const item of result.senders ?? []) {
        const row = await senderRow(context, item);
        if (!row) continue;
        senders.push(row);
        if (!current && sameRow(row, chat.message_sender_id)) current = row;
      }
      return { canChoose: true, senders, ...(current ? { current } : {}) };
    }
    case 'chat.senders.set': {
      const target = panelChat(context, params), kind = text(params.kind, 8), senderId = id(params.senderId);
      const chat = await invoke({ _: 'getChat', chat_id: target });
      if (!chat.message_sender_id) invalid('Telegram no permite cambiar el remitente en este chat.');
      const available = await invoke({ _: 'getChatAvailableMessageSenders', chat_id: target });
      // La identidad tiene que estar entre las que Telegram ofrece: el visitante no puede ponerse un canal encima.
      const chosen = (available.senders ?? []).find((item: TdValue) =>
        kind === 'user' ? String(item.sender?.user_id ?? '') === senderId : String(item.sender?.chat_id ?? '') === senderId);
      if (!chosen || (kind !== 'user' && kind !== 'chat')) invalid('Telegram no ofrece esa identidad para escribir en este chat.');
      if (kind === 'user' && senderId !== context.selfId()) invalid('Telegram no ofrece esa identidad para escribir en este chat.');
      if (chosen.needs_premium === true) invalid('Telegram requiere Premium para escribir con ese canal.');
      if (sameSender(chosen.sender, chat.message_sender_id)) return true;
      await invoke({ _: 'setChatMessageSender', chat_id: target, message_sender_id: chosen.sender });
      await context.refreshChat(target);
      return true;
    }
    case 'chat.join': {
      // `NativeBridge.chatJoin` (`NativeBridge.java:2039-2047`) menos el `Dialogs`: en la web el cuadro lo levanta
      // la pantalla antes de llamar (`App.tsx:987`), así que el brazo hace las tres lecturas, escribe y responde lo
      // que dijo Telegram. La pertenencia se mira antes de escribir, que es lo que la ronda AA reclamó del puente.
      const owner = context.selfId();
      if (!owner) invalid(MEMBERSHIP_ACCOUNT);
      const target = id(params.id);
      const chat = await invoke({ _: 'getChat', chat_id: target });
      if (!membershipApplicable(chat)) invalid(MEMBERSHIP_UNSUPPORTED);
      const member = await invoke(memberQuery(target, Number(owner)));
      if (statusBlocked(member.status)) invalid(MEMBERSHIP_BLOCKED);
      if (statusInside(member.status)) invalid(MEMBERSHIP_INSIDE);
      if (context.selfId() !== owner) invalid(MEMBERSHIP_ACCOUNT);
      const outcome = linkJoinOutcome(await invoke({ _: 'joinChat', chat_id: target }));
      if (outcome.kind === 'unknown') invalid(MEMBERSHIP_UNKNOWN);
      // `finishJoin` (`NativeBridge.java:2119-2126`) refresca la lista antes de contestar: la fila cambió de
      // estado en Telegram y la bandeja es lo que la persona va a volver a mirar.
      await context.refreshChat(target);
      if (outcome.kind !== 'guard') return { state: outcome.kind, opened: false };
      const bot = Number(outcome.bot);
      if (bot <= 0) return { state: 'guard', opened: false };
      // `openGuardBot` (`NativeBridge.java:2128-2136`): la aprobación vive en el chat del bot, así que se abre; si
      // TDLib lo niega o la cuenta cambió, `opened:false` lo dice en lugar de callarse.
      const opened = await invoke({ _: 'createPrivateChat', user_id: String(bot), force: false })
        .then(async guard => {
          if (context.selfId() !== owner) return false;
          await context.openChat(id(String(guard.id)));
          await context.refreshChat(target);
          return true;
        })
        .catch(() => false);
      return { state: 'guard', opened };
    }
    case 'chat.leave': {
      // `NativeBridge.chatLeave` (`NativeBridge.java:2049-2065`). El heredero se lee antes de escribir, igual que
      // en Android (`readSuccessor`, `:2068`): `GetChatOwnerAfterLeaving` nombra a quién queda el chat, y en un
      // grupo básico la propiedad cambia en cuanto se sale, así que después ya no habría nombre que dar.
      const owner = context.selfId();
      const target = id(params.id);
      const chat = await invoke({ _: 'getChat', chat_id: target });
      if (!membershipApplicable(chat)) invalid(MEMBERSHIP_UNSUPPORTED);
      const member = await invoke(memberQuery(target, Number(owner)));
      if (!statusInside(member.status)) invalid(MEMBERSHIP_OUTSIDE);
      const owned = statusCreator(member.status);
      const heir = owned ? await invoke({ _: 'getChatOwnerAfterLeaving', chat_id: target }).catch(() => undefined) : undefined;
      if (context.selfId() !== owner) invalid(MEMBERSHIP_ACCOUNT);
      await invoke({ _: 'leaveChat', chat_id: target });
      // `if (session.activeChat == chat.id) session.closeChat(); session.refreshChats();` (`:2059-2060`): la fila
      // tiene que irse de la bandeja, y si era la conversación abierta se cierra en lugar de refrescarla.
      if (target === context.activeId()) await context.closeChat();
      else await context.refreshChat(target);
      if (!owned) return { state: 'left', opened: false };
      const successor = successorId(heir) > 0 ? personName(heir) : '';
      return { state: 'left', opened: false, owner: true, when: ownershipMoment(chat), successor };
    }
    case 'message.retry':
    case 'message.unsent.delete': {
      // `retryUnsent` (`NativeBridge.java:4654-4669`) y `deleteUnsent` (`:4670-4684`) sobre el mensaje que saca
      // `unsentMessage` (`:4643-4653`). La pantalla manda solo el identificador (`UnsentActions.tsx:29`), así que la
      // conversación es la abierta igual que en Android; la cuenta la mira ya el despacho (`rpc.ts:99`) antes de
      // llegar aquí, y la guarda de enmedio sigue haciendo falta: entre leer el estado y escribir puede cambiar.
      const target = chatId(context, params), message_id = messageId(params.id), owner = context.selfId();
      const message = await invoke({ _: 'getMessage', chat_id: target, message_id }).catch(() => invalid(UNSENT_NOT_LOADED));
      const problem = method === 'message.retry' ? retryProblem(message) : deleteProblem(message);
      if (problem) invalid(problem);
      if (context.selfId() !== owner) invalid(UNSENT_ACCOUNT);
      if (method === 'message.retry') {
        // `TdApi.ResendMessages(chatId, new long[]{messageId}, null, 0L)` (`:4659`): sin cita nueva y sin pagar
        // Stars, que es justo el caso que `retryProblem` ya no dejó pasar. TDLib tira la respuesta él solo cuando
        // el original desapareció; Android lo pregunta en su diálogo y aquí lo dice el aviso de la fila.
        await invoke({ _: 'resendMessages', chat_id: target, message_ids: [message_id] });
      } else {
        // `GetMessageProperties` antes de borrar (`:4676-4677`): el permiso lo decide Telegram, no el estado local.
        const properties = await invoke({ _: 'getMessageProperties', chat_id: target, message_id });
        if (properties.can_be_deleted_only_for_self !== true && properties.can_be_deleted_for_all_users !== true) invalid(UNSENT_NOT_ALLOWED);
        await invoke({ _: 'deleteMessages', chat_id: target, message_ids: [message_id], revoke: false });
      }
      // `schedule()` después de la escritura en las dos ramas (`:4659`, `:4680`): la fila cambió de estado y la
      // bandeja es lo que la persona va a volver a mirar.
      await context.refreshHistory();
      return true;
    }
    case 'feed.channels': {
      // `feedChannels` (`NativeBridge.java:4306-4316`): la lista principal pase lo que se esté mirando (`:4309`),
      // solo canales (`:4310`) y a lo sumo los 25 del tope (`:4312`). Android recorre la lista que ya tiene
      // cargada; aquí hay que pedírsela a Telegram, con una pasada de `loadChats` delante y un tope de lectura.
      const owner = context.selfId();
      await invoke({ _: 'loadChats', chat_list: { _: 'chatListMain' }, limit: CHAT_SCAN }).catch(() => undefined);
      const listed = await invoke({ _: 'getChats', chat_list: { _: 'chatListMain' }, limit: CHAT_SCAN });
      const ids = Array.isArray(listed.chat_ids) ? listed.chat_ids.map(String) : [];
      const channels = new Map<string, TdValue>();
      for (const chat of ids) {
        const full = await context.chatOf?.(chat);
        if (!isChannelChat(full)) continue;
        channels.set(chat, full as TdValue);
        if (channels.size >= CHANNEL_LIMIT) break;
      }
      if (channels.size === 0) return [];
      const merged: TdValue[] = [];
      for (const chat of channels.keys()) {
        // `feedChannelStep` (`:4317-4339`): la guarda de cuenta va delante de cada lectura, como en el paso recursivo.
        if (context.selfId() !== owner) invalid(FEED_ACCOUNT);
        // `:4334`: tres por canal, sin consulta y con el filtro vacío. Un canal que no responde se salta (`:4338`),
        // no se responde error: lo que falta es una fila más del feed, no la lista entera.
        const found = await invoke({
          _: 'searchChatMessages', chat_id: chat, query: '', sender_id: null, topic_id: null,
          from_message_id: 0, offset: 0, limit: PER_CHANNEL, filter: { _: 'searchMessagesFilterEmpty' },
        }).catch(() => undefined);
        for (const message of found?.messages ?? []) if (message) merged.push(message);
      }
      // `:4325-4326`: cada fila lleva el título de su canal y lo que ya no está en la lista no pinta fila.
      return mergeFeed(merged).flatMap(message => {
        const chat = channels.get(String(message.chat_id));
        return chat ? [feedRow(chat, message)] : [];
      });
    }
    // Las dos vistas de `NativeBridge.java:5214-5257`: los primeros 256 KB de un documento de texto y el índice
    // de un ZIP. Lo único que manda la interfaz es el id que ella misma recibió al proyectar el mensaje.
    case 'media.text':
    case 'media.archive': {
      const reader = context.documents, fileId = integer(params.id, 1, 2147483647);
      if (!reader) throw new TelegramGatewayError(501, 'Esta sesión todavía no tiene documentos que leer.');
      return method === 'media.archive' ? await documentArchive(reader, fileId) : await documentText(reader, fileId);
    }
    // `NativeBridge.java:846`: el puente recorre su `media.failedIds()`, reanuda cada archivo sin esperar los bytes y
    // contesta con cuántos volvió a pedir. Nada del visitante decide la lista: la escribió la propia sesión.
    case 'media.retry':
      if (!context.retryMedia) invalid('Este cliente no tiene descargas que reintentar.');
      return context.retryMedia();
    case 'chat.transfer.check': {
      const result = await invoke({ _: 'canTransferOwnership' });
      return { ok: result._ === 'canTransferOwnershipResultOk', reason: result._ };
    }
    case 'chat.transfer': {
      const target = panelChat(context, params), password = text(params.password, 256);
      await invoke({ _: 'transferChatOwnership', chat_id: target, user_id: Number(id(params.userId)), password });
      return true;
    }
    case 'chat.subscription.create': {
      const target = panelChat(context, params);
      const result = await invoke({ _: 'createChatSubscriptionInviteLink', chat_id: target, name: text(params.name ?? '', 32, true), subscription_pricing: { _: 'starSubscriptionPricing', star_count: integer(params.amount, 1, 100000), period: integer(params.period, 86400, 2592000, 2592000) } });
      return { link: result.invite_link, name: result.name };
    }
    case 'chat.paidMessages.get': {
      const target = panelChat(context, params);
      const chat = await context.invoke({ _: 'getChat', chat_id: target });
      if (chat.type?._ !== 'chatTypeSupergroup') invalid('Los mensajes de pago solo existen en supergrupos y canales.');
      const [full, recent] = await Promise.all([
        invoke({ _: 'getSupergroupFullInfo', supergroup_id: chat.type.supergroup_id }),
        invoke({ _: 'getChatHistory', chat_id: target, from_message_id: 0, offset: 0, limit: 100, only_local: false }),
      ]);
      // `paidMessagesGet`: el último cambio de precio publicado manda sobre el número que trae la ficha.
      let price = 0;
      for (const message of recent.messages ?? []) {
        if (message?.content?._ === 'messagePaidMessagePriceChanged') {
          price = Number(message.content.paid_message_star_count) || 0;
          break;
        }
      }
      if (price === 0) price = Number(full.outgoing_paid_message_star_count) || 0;
      return { starCount: price, canEnable: full.can_enable_paid_messages === true };
    }
    case 'chat.paidMessages.set': {
      const target = panelChat(context, params);
      const chat = await context.invoke({ _: 'getChat', chat_id: target });
      if (chat.type?._ !== 'chatTypeSupergroup') invalid('Los mensajes de pago solo existen en supergrupos y canales.');
      const option = await invoke({ _: 'getOption', name: 'paid_message_star_count_max' });
      const maximum = starCeiling(option?._ === 'optionValueInteger' ? Number(option.value) : 0);
      const price = params.starCount;
      if (typeof price !== 'number' || !Number.isSafeInteger(price) || price < 0 || price > maximum) {
        invalid(`El precio debe estar entre 0 (desactivado) y ${maximum} Stars.`);
      }
      await invoke({ _: 'setChatPaidMessageStarCount', chat_id: target, paid_message_star_count: price });
      return true;
    }
    case 'chat.stories': {
      // `NativeBridge.java:366-372`: el chat secreto se niega antes de preguntar, y las dos listas son órdenes
      // distintas de TDLib —las activas llevan la marca de mejores amigos y de directo, las del perfil no—.
      const target = panelChat(context, params);
      const chat = await invoke({ _: 'getChat', chat_id: target });
      if (chat.type?._ === 'chatTypeSecret') invalid(STORY_SECRET);
      if (boolean(params.posted, false)) {
        const value = await invoke({ _: 'getChatPostedToChatPageStories', chat_id: Number(target), from_story_id: 0, limit: 30 });
        return (value.stories ?? []).map((story: TdValue) => ({ id: Number(story.id ?? 0), date: Number(story.date ?? 0) }));
      }
      const value = await invoke({ _: 'getChatActiveStories', chat_id: target });
      return (value.stories ?? []).map((info: TdValue) => ({
        id: Number(info.story_id ?? 0), date: Number(info.date ?? 0),
        closeFriends: info.is_for_close_friends === true, live: info.is_live === true,
      }));
    }
    case 'chat.boost.status': {
      // `NativeBridge.java:4449`: el chat primero pasa por `boostChat` y la respuesta es `BoostsPolicy.status`, no el
      // objeto de TDLib, que viene en snake_case y no tiene ninguna de las claves que lee `BoostsPanel.tsx:20`.
      const target = await boostTarget(invoke, panelChat(context, params));
      const result = await invoke({ _: 'getChatBoostStatus', chat_id: target });
      return boostTry(BOOST_STATUS_FAILED, () => boostStatus(result));
    }
    case 'chat.boost.apply': {
      // `:4454-4457`. El diálogo de confirmación del puente no baja a la web: la pantalla ya lo resolvió con el
      // botón, así que el guarda de la cuenta que `:4457` hace al recibir el «Impulsar» no tiene hueco donde caer.
      // Lo que sí baja es `BoostsPolicy.slotIds:17-32` y el hecho de que `BoostChat` responde `ChatBoostSlots`
      // (`TdApi.java:111125`): la pestaña se refresca con los espacios que acaba de confirmar Telegram.
      const target = await boostTarget(invoke, panelChat(context, params));
      const slot_ids = boostSlotIds(params.slots);
      const result = await invoke({ _: 'boostChat', chat_id: target, slot_ids });
      return boostTry(BOOST_APPLY_FAILED, () => boostSlots(result, boostNow()));
    }
    case 'chat.boost.features': {
      // `:4451`: el canal lo decide quien abre la pestaña (`BoostsPolicy.channel:40`), no el brazo.
      const is_channel = boostChannel(params);
      const result = await invoke({ _: 'getChatBoostFeatures', is_channel });
      return boostTry(BOOST_FEATURES_FAILED, () => boostFeatures(result));
    }
    case 'chat.boost.link': {
      const target = await boostTarget(invoke, panelChat(context, params));
      const result = await invoke({ _: 'getChatBoostLink', chat_id: target });
      return boostTry(BOOST_LINK_FAILED, () => boostLink(result));
    }
    case 'chat.boost.slots': {
      // `:4450`. TDLib no dice en ninguna clave qué espacio está libre: lo calcula `BoostsPolicy.slot:42-51` con el
      // chat impulsado y la fecha de descanso. Sin ese cálculo la pestaña se quedaba sin `items` y reventaba.
      const result = await invoke({ _: 'getAvailableChatBoostSlots' });
      return boostTry(BOOST_SLOTS_FAILED, () => boostSlots(result, boostNow()));
    }
    case 'message.album': {
      // La lectura entera vive desde FC en `web-album.ts`, que es el espejo de `NativeBridge.java:4066-4071`. El
      // orden es el del puente y no el que tenía aquí: primero el mensaje, porque de él sale la chapa con la que
      // filtran las dos ventanas, y sin mensaje la negativa es «El mensaje ya no está disponible.» de `:4067`, que
      // hasta ahora se confundía con la de `:4068`. Antes se consultaban las dos tandas y después el mensaje, así
      // que un id ya borrado gastaba tres viajes para decir lo mismo mal. La junta sale ordenada por id porque el
      // puente acumula en un `java.util.TreeMap` de `:4070`; aquí se guardaba en un `Map` a secas y el orden era el
      // que TDLib devolvía, que en la pantalla se leía como «Elemento 1», «Elemento 2»… en otra fila. Y la
      // respuesta son las parejas `{id,text}` de `App.tsx:1097`, no filas proyectadas: el id que la pantalla
      // reenvía entra en `message.edit.caption` por `messageId(...)`, que no admite una clave compuesta. La lista
      // sigue exigiendo las dos piezas de `items.length()<2` de `:4070`, y su `try` despide con «No se pudo consultar el álbum.» si falla.
      const target = chatId(context, params), mid = messageId(params.id);
      return await loadAlbum(invoke, target, mid);
    }
    case 'chat.safety.dismiss': {
      // Android responde `false` (Cancelar) cuando la cuenta cambió: en la web el diálogo ya lo confirmó el visitante.
      if (params.accountId !== undefined && id(params.accountId) !== context.selfId()) return false;
      const target = panelChat(context, params);
      const chat = await invoke({ _: 'getChat', chat_id: target });
      if (!safetyDismissible(chat)) invalid('Telegram ya no muestra ningún aviso en este chat.');
      await invoke({ _: 'removeChatActionBar', chat_id: target });
      await context.refreshChat(target);
      return true;
    }
    // `NativeBridge.java:4975-4978`, que es `TelegramCache.java:192-228`: treinta chats, las cuatro categorías
    // juntadas por tipo y la fila solo de los chats que la política sabe nombrar —el de TDLib no tiene esa forma,
    // así que `BatchPanels.tsx:259-262` se quedaba sin barras y sin lista de chats que limpiar.
    case 'storage.details': return cacheDetails(context, invoke);
    case 'chat.folderTags': {
      // Ajustes abre preguntando el estado (`chat.folderTags` vacío): conmutar aquí encendería las
      // etiquetas de la cuenta sin que nadie las pidiera.
      if (params.enabled === undefined) return { enabled: context.folderTags?.() === true };
      const enabled = boolean(params.enabled);
      await invoke({ _: 'toggleChatFolderTags', are_tags_enabled: enabled });
      return { enabled };
    }
    case 'chat.boost.level': {
      // `:4452`: `BoostsPolicy.level:34-38` mide el nivel de 1 a 12 y la respuesta es la proyección de `:94-106`.
      const is_channel = boostChannel(params);
      const level = boostLevel(params.level);
      const result = await invoke({ _: 'getChatBoostLevelFeatures', is_channel, level });
      return boostTry(BOOST_LEVEL_FAILED, () => boostLevelFeatures(result));
    }
    case 'contacts.import': { // `NativeBridge.java:1812-1829`: en la web la agenda llega de un `.vcf` del navegador.
      const contacts = importContacts((Array.isArray(params.contacts) ? params.contacts : []) as TdValue[]);
      if (!contacts.length) invalid(CONTACTS_IMPORT_EMPTY); // `showPhonebookSelection:1829`: sin número que valga no hay envío.
      const result = await invoke({ _: 'importContacts', contacts });
      return { selected: contacts.length, matched: importMatched(result.user_ids ?? []) };
    }
    case 'forum.topics': {
      const target = await forumChat(context, params); // `NativeBridge.java:2350`: la lista va detrás de la guarda del foro.
      const result = await invoke({ _: 'getForumTopics', chat_id: target, query: text(params.query ?? '', 100, true), offset_date: integer(params.offsetDate, 0, 2147483647, 0), offset_message_id: integer(params.offsetMessage, 0, Number.MAX_SAFE_INTEGER, 0), offset_forum_topic_id: integer(params.offsetTopic, 0, Number.MAX_SAFE_INTEGER, 0), limit: integer(params.limit, 1, 100, 50) });
      const rows = await forumTopicsDto(context, result); return params.page === true ? await forumPage(context, target, result, rows, integer(params.limit, 1, 100, 50)) : rows; // sale la lista del puente, no el `forumTopics` de TDLib: ver `forumTopicsDto` al final del archivo.
    }
    case 'poll.voters': {
      const target = chatId(context, params), at = messageId(params.id);
      requirePoll(await invoke({ _: 'getMessage', chat_id: target, message_id: at }));
      const result = await invoke({ _: 'getPollVoters', chat_id: target, message_id: at, option_id: integer(params.option, 0, 100), offset: integer(params.offset, 0, 10_000, 0), limit: integer(params.limit, 1, 50, 50) });
      // `pollVoters` sólo trae al autor del voto; la lista que pinta la interfaz lleva nombre y fecha.
      const items = await Promise.all((result.voters ?? []).map(async (voter: TdValue) => ({
        name: (await senderName(context, voter?.voter_id)) || 'Usuario de Telegram', date: Number(voter?.date) || 0,
      })));
      return { total: Number(result.total_count) || 0, items };
    }
    case 'premium.features': return premiumFeaturesDto(await invoke({ _: 'getPremiumFeatures', source: PREMIUM_FEATURES_SOURCE }));
    case 'premium.limit': {
      const type = premiumLimitType(text(params.key, 64, true));
      return premiumLimitDto(await invoke({ _: 'getPremiumLimit', limit_type: type }));
    }
    case 'premium.state': {
      // `NativeBridge.java:4432`: la marca es del usuario propio y el estado puede faltar sin que la orden falle.
      return await premiumStateDto(context);
    }
    case 'story.interactions': {
      // `NativeBridge.java:290-293`: la historia se nombra con `storyId`, el `id` del mensaje no entra en la orden,
      // y el tope de cincuenta lo pone Android, no la pantalla.
      const story = integer(params.storyId, 1, Number.MAX_SAFE_INTEGER);
      const query = params.query === undefined ? '' : text(params.query, 80, true);
      const offset = params.offset === undefined ? '' : text(params.offset, 200, true);
      const result = await invoke({ _: 'getStoryInteractions', story_id: story, query, only_contacts: boolean(params.contacts, false), prefer_forwards: false, prefer_with_reaction: boolean(params.reactions, false), offset, limit: 50 });
      // `session.senderName` de Android lee de su caché de chats; aquí cada nombre es una petición, así que se
      // resuelve uno por autor y la fila lo pide ya resuelto. El tope de cincuenta lo pone la orden de arriba.
      const names = new Map<string, string>();
      for (const item of (Array.isArray(result.interactions) ? result.interactions : [])) {
        const key = storyActorKey(item?.actor_id);
        if (!names.has(key)) names.set(key, await storyActorName(context, item?.actor_id));
      }
      return storyInteractionsDto(result, actor => names.get(storyActorKey(actor))!);
    }
    case 'premium.gift.check': {
      // `NativeBridge.java:4437-4441`: el código se criba antes de preguntar y el creador se resuelve, no se inventa.
      return await premiumGiftCheckDto(context, params);
    }
    case 'premium.gift.apply': {
      // `NativeBridge.java:4442-4443`: el cuadro que Android muestra lo resuelve la pantalla antes de llamar; lo que baja
      return await premiumGiftApplyDto(context, params); // del brazo es la comparación de `a.owner` y el `a.ok(true)` de después, que es lo que la ficha lee.
    }
    case 'premium.gift.options': {
      // `NativeBridge.java:4436`: `{options,notice}` con las cinco claves de `StarsPolicy.java:428`, como en `:2788`.
      return await premiumGiftOptionsDto(context);
    }
    case 'premium.stickers': {
      // `NativeBridge.java:4435`: el tope de veinticuatro lo pone el puente en la orden, y la pantalla un `{stickers}`.
      return await premiumStickersDto(context);
    }
    case 'gifts.canSend': {
      const result = await invoke({ _: 'canSendGift', gift_id: id(params.gift) });
      return giftCanSend(result);
    }
    case 'gifts.catalog': {
      const result = await invoke({ _: 'getAvailableGifts' });
      const items = (result.gifts ?? []).map((gift: TdValue) => giftAvailable(gift, stickerMedia(gift.gift?.sticker)));
      context.publishImages?.(items.map((item: TdValue) => item.sticker as WebMedia | undefined));
      return giftCatalog(items);
    }
    case 'gifts.options': {
      // Android pasa el id del chat privado, que en TDLib coincide con el de la persona; aquí se lee el usuario.
      const chat = params.id === undefined || params.id === '' ? null : await invoke({ _: 'getChat', chat_id: id(params.id) });
      const userId = chat?.type?._ === 'chatTypePrivate' ? Number(id(String(chat.type.user_id))) : 0;
      const result = await invoke({ _: 'getStarGiftPaymentOptions', user_id: userId });
      return { options: (result.options ?? []).map(paymentOption), notice: '' };
    }
    case 'gifts.received': {
      // El dueño lo decide `giftOwner` como en Android: la cuenta propia sin chat, y solo canales con él.
      const result = await invoke(giftFilters(params, await giftOwner(context, params), giftPage(params.limit), giftOffset(params.offset)));
      const items: TdValue[] = [];
      for (const gift of result.gifts ?? []) {
        const model = gift.gift?._ === 'sentGiftUpgraded' ? gift.gift.gift?.model : undefined;
        const sticker = stickerMedia(model?.sticker ?? gift.gift?.gift?.sticker);
        items.push(giftReceivedItem(gift, await senderName(context, gift.sender_id), sticker));
      }
      context.publishImages?.(items.map((item: TdValue) => (item.sticker ?? item.unique?.sticker) as WebMedia | undefined));
      return giftReceivedPage(result, items);
    }
    case 'gifts.pin': {
      await invoke({ _: 'setPinnedGifts', owner_id: await giftOwner(context, params), received_gift_ids: giftReceivedIds(params.ids) });
      return true;
    }
    case 'gifts.save': {
      await invoke({ _: 'toggleGiftIsSaved', received_gift_id: giftReceivedId(params.id), is_saved: boolean(params.value, false) });
      return true;
    }
    case 'gifts.send': {
      const giftId = id(params.gift), recipient = await giftRecipient(context, params.id);
      // El catálogo manda el precio: enviar un regalo que Telegram ya no ofrece dejaría un cargo sin destinatario.
      const catalog = await invoke({ _: 'getAvailableGifts' });
      const chosen = (catalog.gifts ?? []).find((item: TdValue) => String(item.gift?.id ?? '') === giftId);
      if (!chosen) invalid('Telegram ya no ofrece ese regalo.');
      await invoke({
        _: 'sendGift', gift_id: Number(giftId), owner_id: recipient, text: { _: 'formattedText', text: giftMessage(params.text), entities: [] },
        is_private: boolean(params.private, false), pay_for_upgrade: boolean(params.upgrade, false),
      });
      await context.refreshHistory();
      return true;
    }
    case 'gifts.sell': {
      const received = giftReceivedId(params.id);
      const gift = await invoke({ _: 'getReceivedGift', received_gift_id: received });
      if (Number(gift?.sell_star_count) <= 0) invalid('Este regalo no puede cambiarse por Stars.');
      await invoke({ _: 'sellGift', business_connection_id: '', received_gift_id: received });
      return true;
    }
    case 'gifts.delete': {
      await invoke({ _: 'deleteGift', business_connection_id: '', received_gift_id: giftReceivedId(params.id) });
      return true;
    }
    case 'gifts.upgrade': {
      const received = giftReceivedId(params.id), keep = boolean(params.keepOriginal, false);
      const gift = await invoke({ _: 'getReceivedGift', received_gift_id: received });
      if (gift?.gift?._ !== 'sentGiftRegular' || !gift.gift.gift) invalid('Este regalo ya está mejorado y no puede volver a mejorarse.');
      if (gift.can_be_upgraded !== true) invalid('Telegram no permite mejorar este regalo.');
      const prepaid = Number(gift.prepaid_upgrade_star_count) > 0;
      const cost = prepaid ? 0 : Number(gift.gift.gift.upgrade_star_count) || 0;
      const result = await invoke({ _: 'upgradeGift', business_connection_id: '', received_gift_id: received, keep_original_details: keep, star_count: cost });
      const sticker = stickerMedia(result?.gift?.model?.sticker);
      if (sticker) context.publishImages?.([sticker]);
      return giftUpgradeResult(result, sticker);
    }
    case 'gifts.transfer': {
      const received = giftReceivedId(params.id), recipient = await giftRecipient(context, params.to);
      const gift = await invoke({ _: 'getReceivedGift', received_gift_id: received });
      if (gift.can_be_transferred !== true) invalid('Este regalo no se puede transferir; solo las versiones mejoradas cambian de dueño.');
      const now = Math.floor(Date.now() / 1000);
      if (Number(gift.next_transfer_date) > now) invalid(`Telegram permitirá transferir este regalo el ${giftDate(Number(gift.next_transfer_date))}.`);
      await invoke({ _: 'transferGift', business_connection_id: '', received_gift_id: received, new_owner_id: recipient, star_count: Number(gift.transfer_star_count) || 0 });
      return true;
    }
    case 'gifts.upgrade.preview': {
      const result = await invoke({ _: 'getGiftUpgradePreview', regular_gift_id: id(params.gift) });
      const stickerOf = (value: TdValue) => stickerMedia(value?.sticker);
      const models = giftModels(result.models, stickerOf), symbols = giftSymbols(result.symbols, stickerOf);
      context.publishImages?.([...models, ...symbols].map((item: TdValue) => item.sticker as WebMedia | undefined));
      return giftPreview(result, models, symbols);
    }
    case 'stars.options': {
      // `NativeBridge.java:3107-3112`: las opciones una por una y el aviso de `StarsPolicy.java:14` pegado, que es
      // lo único que la pantalla puede decir de por qué desde aquí no se compra saldo con dinero real.
      const result = await invoke({ _: 'getStarPaymentOptions' });
      return { options: (Array.isArray(result.options) ? result.options : []).filter(Boolean).map(starPaymentOptionDto), notice: STORE_PURCHASE_UNAVAILABLE };
    }
    case 'stars.revenue': {
      const result = await invoke({ _: 'getStarRevenueStatistics', owner_id: await starOwner(context, params), is_dark: false });
      return starRevenueDto(result);
    }
    case 'stars.subscriptions': {
      const result = await invoke({ _: 'getStarSubscriptions', only_expiring: boolean(params.expiring, false), offset: starOffset(params.offset) }); context.rememberStars?.(result.star_amount); // `NativeBridge.java:3077`: la bandeja de suscripciones siempre refresca el saldo, que es lo único que `getStarSubscriptions` dice de la cartera.
      return await starSubscriptionsPage(result, async (chat: string) => String((await context.chatOf?.(chat))?.title ?? ''));
    }
    case 'stars.transactions': {
      // `:3064-3072`: el `catch` de `:3071` envuelve el armado del `JSONObject`, que aquí no tiene rama, así que
      // viaja el error de TDLib (`answer.fail(error)` del `perform`) y la frase queda en `StarsPanels.tsx:37`.
      const ownerId = await starOwner(context, params);
      const direction = starDirection(params.direction);
      const query: TdValue = { _: 'getStarTransactions', owner_id: ownerId, offset: starOffset(params.offset), limit: starPage(params.limit) };
      if (params.subscriptionId !== undefined) query.subscription_id = starSubscriptionId(params.subscriptionId);
      if (direction) query.direction = direction;
      const result = await invoke(query); if (ownerId._ === 'messageSenderUser' && String(ownerId.user_id) === String(context.selfId())) context.rememberStars?.(result.star_amount); return starTransactionsDto(result); // `NativeBridge.java:3069`: `sameSender(owner, MessageSenderUser(selfId))`. La cartera de un canal no toca el saldo de la cuenta.
    }
    case 'stars.withdraw': {
      // `:3122-3135`: importe, contraseña de dos pasos y enlace de Fragment. El `Dialogs` que en Android recoge la
      // contraseña lo levanta la pantalla (`StarsPanels.tsx:162`), y como desde el miniPC no se abre nada, el brazo
      // devuelve la URL para que la abra el navegador con `link.open`.
      const ownerId = await starOwner(context, params);
      const result = await invoke({ _: 'getStarWithdrawalUrl', owner_id: ownerId, star_count: starAmount(params.amount), password: starPassword(params.password) });
      return String(result.url ?? '');
    }
    case 'stars.subscription.cancel': return await starSubscriptionEdit(invoke, params, true);
    case 'stars.subscription.resume': return await starSubscriptionEdit(invoke, params, false);
    case 'stars.subscription.reuse': {
      // `:3103-3106`: `ReuseStarSubscription` vuelve a meter al canal con el periodo ya pagado. Android refresca la
      // bandeja después (`session.refreshChats()`); aquí el brazo no sabe a qué chat entró —el identificador de la
      // suscripción no lo devuelve TDLib— y la pantalla recarga su propia lista (`StarsPanels.tsx:79`).
      await invoke({ _: 'reuseStarSubscription', subscription_id: starSubscriptionId(params.id) });
      return true;
    }
    case 'stars.ads.url': {
      // `:3118-3121`: la cuenta de anuncios de Fragment sale como texto y la abre el navegador; Android no le
      // pone frase, así que lo que falla lo dice TDLib y `openLinkOrTelegram` (`:3120`) queda en el `link.open`.
      const result = await invoke({ _: 'getStarAdAccountUrl', owner_id: await starOwner(context, params) });
      return String(result.url ?? '');
    }
    case 'stars.paidMessageRevenue': {
      const userId = Number(id(params.userId));
      if (!Number.isSafeInteger(userId) || userId <= 0) invalid('Usuario no válido.');
      return paidRevenueDto(await invoke({ _: 'getPaidMessageRevenue', user_id: userId }));
    }
    case 'payments.stars.prepare': {
      return await prepareStarsPayment(context, params); // `NativeBridge.java:2934-2967`, portado al pie de este archivo.
    }
    case 'payments.stars.confirm': {
      return await confirmStarsPayment(context, params); // `:2980-3022`: el cobro se manda a TDLib, y solo entonces vale `true`.
    }
    case 'payments.stars.cancel': {
      return cancelStarsPayment(context, params); // `:3023`: retirar el vale, con su `false` si el texto no pasa la medida.
    }
    case 'business.location': {
      // Android manda la dirección sola y deja la coordenada en null: la latitud la fija Telegram oficial.
      await invoke({ _: 'setBusinessLocation', location: { _: 'businessLocation', address: businessText(params.address, BUSINESS_ADDRESS, 'La dirección') } });
      return true;
    }
    case 'forum.create': {
      const target = await forumChat(context, params);
      const name = text(params.name, 128);
      const result = await invoke({ _: 'createForumTopic', chat_id: target, name, icon: { _: 'forumTopicIcon', color: forumColor(params.iconColor), custom_emoji_id: '0' } });
      return { id: result.forum_topic_id, name: result.name };
    }
    case 'forum.rename': {
      const target = await forumChat(context, params), topicId = integer(params.topicId, 1, 2147483647);
      const name = text(params.name, 128);
      await invoke({ _: 'editForumTopic', chat_id: target, forum_topic_id: topicId, name });
      // `NativeBridge.java:2366` → `topicRenamed` (`TdSession.java:994`): la barra del tema abierto se renombra
      // en el mismo giro; si no, la pantalla seguiría llamando al hilo por el nombre viejo.
      await context.touchTopic?.(target, topicId, { name });
      await context.refreshChat(target); return true;
    }
    case 'forum.closed': {
      const target = await forumChat(context, params), topicId = integer(params.topicId, 1, 2147483647);
      const closed = boolean(params.value, true);
      await invoke({ _: 'toggleForumTopicIsClosed', chat_id: target, forum_topic_id: topicId, is_closed: closed });
      await context.touchTopic?.(target, topicId, { closed });
      await context.refreshChat(target); return true;
    }
    case 'forum.delete': {
      const target = await forumChat(context, params), topicId = integer(params.topicId, 1, 2147483647);
      await invoke({ _: 'deleteForumTopic', chat_id: target, forum_topic_id: topicId });
      // `NativeBridge.java:2374` → `topicDeleted` (`TdSession.java:995-999`): borrar el tema abierto devuelve la
      // pantalla al foro; dejarla dentro sería un hilo que Telegram ya no tiene.
      await context.touchTopic?.(target, topicId, { deleted: true });
      await context.refreshChat(target); return true;
    }
    case 'forum.pin': {
      const target = await forumChat(context, params), topicId = integer(params.topicId, 1, 2147483647);
      await invoke({ _: 'toggleForumTopicIsPinned', chat_id: target, forum_topic_id: topicId, is_pinned: boolean(params.value, true) });
      await context.refreshChat(target); return true;
    }
    case 'forum.order': {
      const target = await forumChat(context, params);
      const ids = Array.isArray(params.topicIds) ? params.topicIds.map((x: unknown) => integer(x, 1, 2147483647)) : [];
      await invoke({ _: 'setPinnedForumTopics', chat_id: target, forum_topic_ids: ids });
      await context.refreshChat(target); return true;
    }
    case 'forum.open': {
      // `NativeBridge.java:2355-2359`: primero el tema, y solo si Telegram lo devuelve y la conversación sigue
      // siendo la abierta se cambia la ventana. Android abre antes el chat (`:2357`); aquí el panel no se abre de otro.
      const target = await forumChat(context, params), topicId = integer(params.topicId, 1, 2147483647);
      const result = await invoke({ _: 'getForumTopic', chat_id: target, forum_topic_id: topicId });
      if (!result.info?.forum_topic_id) invalid('Telegram no devolvió este tema.');
      if (context.activeId() !== target) invalid('La conversación cambió.');
      await context.openTopic?.(result);
      return { id: result.info.forum_topic_id, name: result.info.name, closed: result.info.is_closed };
    }
    case 'poll.answer': {
      const target = chatId(context, params), at = messageId(params.id);
      requirePoll(await invoke({ _: 'getMessage', chat_id: target, message_id: at }));
      await invoke({ _: 'setPollAnswer', chat_id: target, message_id: at, option_ids: pollOptionIds(params.options) });
      await context.refreshHistory(); return true;
    }
    case 'poll.stop': {
      const target = chatId(context, params), at = messageId(params.id);
      requirePoll(await invoke({ _: 'getMessage', chat_id: target, message_id: at }));
      const props = await invoke({ _: 'getMessageProperties', chat_id: target, message_id: at });
      if (props?.can_be_edited !== true) invalid('Telegram no permite cerrar esta encuesta.');
      await invoke({ _: 'stopPoll', chat_id: target, message_id: at, reply_markup: null });
      await context.refreshHistory(); return true;
    }
    case 'story.open': {
      // `NativeBridge.java:377-378`: el chat se mira antes de pedir la historia, y un secreto se niega sin consultar.
      const pair = storyPair(context, params);
      const chat = await invoke({ _: 'getChat', chat_id: pair.chat });
      if (chat.type?._ === 'chatTypeSecret') invalid(STORY_SECRET);
      return openStoryValue(context, pair.chat, pair.story);
    }
    case 'message.story.open': {
      const message = await invoke({ _: 'getMessage', chat_id: chatId(context, params), message_id: messageId(params.id) });
      const shared = sharedStoryTarget(message);
      if ('error' in shared) invalid(shared.error);
      return openStoryValue(context, shared.chat, shared.story);
    }
    case 'story.delete': {
      const pair = storyPair(context, params);
      const story = await fetchedStory(context, pair);
      if (story.can_be_deleted !== true) invalid(STORY_DELETE);
      await invoke({ _: 'deleteStory', story_poster_chat_id: Number(story.poster_chat_id ?? pair.chat), story_id: pair.story });
      context.storyViews?.delete(storyKey(pair.chat, pair.story));
      await context.refreshChat(String(story.poster_chat_id ?? pair.chat));
      return true;
    }
    case 'story.close': {
      // Android solo cierra la historia que abrió antes (`NativeBridge.java:430`): sin la marca en la lista de la
      // sesión, `closeStory` cerraría una fila que esta pantalla nunca vio y Telegram la contaría como visita tardía.
      const pair = storyPair(context, params);
      if (!context.storyViews?.delete(storyKey(pair.chat, pair.story))) return false;
      await invoke({ _: 'closeStory', story_poster_chat_id: Number(pair.chat), story_id: pair.story });
      return true;
    }
    case 'story.react': {
      const pair = storyPair(context, params);
      const reaction = storyReactionType(params);
      if ('error' in reaction) invalid(reaction.error);
      const story = await fetchedStory(context, pair);
      await invoke({ _: 'setStoryReaction', story_poster_chat_id: Number(story.poster_chat_id ?? pair.chat), story_id: pair.story, reaction_type: reaction.type, update_recent_reactions: true });
      await context.refreshChat(String(story.poster_chat_id ?? pair.chat));
      return true;
    }
    case 'story.reactions': {
      // Veinte por fila, el número que manda Android; la lista entera la escribe Telegram.
      const available = await invoke({ _: 'getStoryAvailableReactions', row_size: 20 });
      return storyReactionsDto(available);
    }
    case 'groups.create': {
      const title = text(params.title, 128);
      const userIds = Array.isArray(params.userIds) ? params.userIds.map((x: unknown) => Number(id(String(x)))) : [];
      if (userIds.length < 1 || userIds.length > 199) invalid('Selecciona entre 1 y 199 contactos.');
      const result = await invoke({ _: 'createNewBasicGroupChat', user_ids: userIds, title, message_auto_delete_time: 0 });
      if (result._ !== 'chat') throw new TelegramGatewayError(502, 'No se pudo crear el grupo.');
      await context.refreshChat(String(result.id)); return { id: String(result.id), failedMembers: result.failed_to_add_members?.failed_to_add_members?.length ?? 0 };
    }
    case 'groups.createSuper': {
      const title = text(params.title, 128), description = text(params.description ?? '', 255, true);
      const kind = text(params.kind ?? 'supergroup', 16, true);
      const isChannel = kind === 'channel', isForum = kind === 'forum';
      const result = await invoke({ _: 'createNewSupergroupChat', title, is_channel: isChannel, is_forum: isForum, description });
      if (result._ !== 'chat') throw new TelegramGatewayError(502, 'No se pudo crear el supergrupo.');
      await context.refreshChat(String(result.id)); return { id: String(result.id), type: isChannel ? 'channel' : isForum ? 'forum' : 'supergroup' };
    }
    case 'groups.members': return groupMembers(context, params, false);
    case 'groups.members.page': return groupMembers(context, params, true);
    case 'groups.members.basic': return basicRoster(context, params);
    case 'groups.member.add': return addMembers(context, params);
    case 'groups.member.ban': return sanction(context, params, false);
    case 'groups.member.restrict': return sanction(context, params, true);
    case 'groups.member.promote': return setAdminRole(context, params, true);
    case 'groups.member.demote': return setAdminRole(context, params, false);
    case 'groups.member.unban': return liftSanction(context, params);
    case 'groups.permissions.get': {
      const target = panelChat(context, params);
      const chat = await context.invoke({ _: 'getChat', chat_id: target });
      if (chat.type?._ !== 'chatTypeSupergroup') invalid('La edición de permisos solo está disponible en supergrupos y canales.');
      const actor = await context.invoke(memberQuery(target, Number(context.selfId())));
      if (!canRestrictMembers(actor)) invalid('Telegram no concede a esta cuenta el permiso para cambiar permisos del grupo.');
      if (!chat.permissions) invalid('Telegram aún no cargó los permisos predeterminados.');
      return permissionsDto(chat.permissions);
    }
    case 'groups.permissions.set': {
      const target = panelChat(context, params);
      const chat = await context.invoke({ _: 'getChat', chat_id: target });
      if (chat.type?._ !== 'chatTypeSupergroup') invalid('Se requiere un supergrupo o canal.');
      // Las banderas se leen todas: media respuesta sería prometer un permiso que nadie pidió.
      const permissions = permissionsInput(params.permissions);
      const actor = await context.invoke(memberQuery(target, Number(context.selfId())));
      if (!canRestrictMembers(actor)) invalid('Telegram no concede a esta cuenta el permiso para cambiar permisos del grupo.');
      await context.invoke({ _: 'setChatPermissions', chat_id: target, permissions });
      await context.refreshChat(target);
      return true;
    }
    case 'groups.add.info': {
      const target = panelChat(context, params);
      const chat = await context.invoke({ _: 'getChat', chat_id: target });
      const state = await addContext(context, chat, target);
      const problem = addProblem(chat, state.migratedTo, state.memberCount, state.self);
      return {
        allowed: problem === null, reason: problem ?? '',
        forward: problem === null && chat.type?._ === 'chatTypeBasicGroup',
        remaining: chat.type?._ === 'chatTypeBasicGroup' && state.memberCount >= 0 ? BASIC_LIMIT - state.memberCount : -1,
      };
    }
    case 'groups.events': {
      // `NativeBridge.java:2301`: el blanco lo pone la ventana (`target(params)`), el chat tiene que ser un
      // supergrupo y la petición viaja con la consulta vacía, el cero de arranque, las cincuenta filas y las quince
      // casillas de `allEventFilters:1913`. Ningún parámetro del visitante decide qué se lee.
      const target = panelChat(context, params);
      const chat = await invoke({ _: 'getChat', chat_id: target });
      if (chat.type?._ !== 'chatTypeSupergroup') invalid(ADMIN_NOT_SUPER);
      const result = await invoke({
        _: 'getChatEventLog', chat_id: target, query: '', from_event_id: 0, limit: ADMIN_EVENT_LIMIT,
        filters: adminEventFilters(), user_ids: [],
      });
      // Cada autor es una lectura: Android lo resuelve contra su caché de chats y personas (`senderName:1310-1316`),
      // así que aquí se junta por identificador para no repetir el `getUser` de quien aparece en varias filas.
      const actors = new Map<string, string>();
      const rows: TdValue[] = [];
      for (const event of Array.isArray(result.events) ? result.events : []) {
        const sender = event.member_id as TdValue | undefined;
        const key = `${sender?._ === 'messageSenderChat' ? 'c' : 'u'}${String(sender?.user_id ?? sender?.chat_id ?? '')}`;
        let actor = actors.get(key);
        if (actor === undefined) { actor = await adminActor(context, sender); actors.set(key, actor); }
        rows.push(adminEventRow(event, actor));
      }
      return rows;
    }
    case 'groups.stats': {
      // `NativeBridge.java:887`: el chat se mira antes de preguntar, la cuenta se compara a la vuelta y el `is_dark` del puente está fijado a `false`.
      const target = panelChat(context, params);
      return await communityStatsDto(context, target);
    }
    case 'business.links.list': {
      const result = await invoke({ _: 'getBusinessChatLinks' });
      return { links: (result.links ?? []).map(businessLinkDto) };
    }
    case 'business.links.save': {
      // `businessLinkSave`: sin enlace se crea, con él se edita; el título y el texto los limita el puente.
      const link = requiredText(params.link, BUSINESS_LINK);
      const link_info = { _: 'inputBusinessChatLink', text: { _: 'formattedText', text: requiredText(params.text, BUSINESS_TEXT), entities: [] }, title: limitText(requiredText(params.title, BUSINESS_TITLE), BUSINESS_TITLE) };
      const result = await invoke(link ? { _: 'editBusinessChatLink', link, link_info } : { _: 'createBusinessChatLink', link_info });
      return businessLinkDto(result);
    }
    case 'business.links.delete': {
      await invoke({ _: 'deleteBusinessChatLink', link: requiredText(params.link, BUSINESS_LINK) });
      return true;
    }
    case 'business.bot.get': {
      const info = await invoke({ _: 'getBusinessConnectedBot' });
      return businessBotDto(info, info.bot ? await userTitle(context, info.bot.bot_user_id) : '');
    }
    case 'business.bot.set': {
      await invoke({ _: 'setBusinessConnectedBot', bot: { _: 'businessConnectedBot', bot_user_id: Number(id(params.botUserId)), recipients: recipientsInput(params.recipients), rights: botRights(params.rights) } });
      const info = await invoke({ _: 'getBusinessConnectedBot' });
      return businessBotDto(info, info.bot ? await userTitle(context, info.bot.bot_user_id) : '');
    }
    case 'business.bot.delete': {
      await invoke({ _: 'deleteBusinessConnectedBot', bot_user_id: Number(id(params.botUserId)) });
      return true;
    }
    case 'business.bot.pause': {
      // `NativeBridge.java:657`: el `chatId` lo criba `BridgePolicy.id:59` y el booleano baja con la clave `value`.
      await invoke({ _: 'toggleBusinessConnectedBotChatIsPaused', chat_id: id(params.chatId), is_paused: boolean(params.value) });
      return true; // `a.ok(true)` de `:657`: la orden se contesta sola, sin volver a leer el bot.
    }
    case 'business.bot.remove': {
      // `NativeBridge.java:658`: quitar el bot del chat es meter el chat en `businessRecipients.excluded_chat_ids`.
      await invoke({ _: 'removeBusinessConnectedBotFromChat', chat_id: id(params.chatId) });
      return true;
    }
    case 'business.greeting': {
      await invoke({ _: 'setBusinessGreetingMessageSettings', greeting_message_settings: { _: 'businessGreetingMessageSettings', shortcut_id: Number(id(params.shortcutId)), inactivity_days: inactivityDays(params.inactivityDays), recipients: recipientsInput(params.recipients) } });
      return true;
    }
    case 'business.away': {
      await invoke({ _: 'setBusinessAwayMessageSettings', away_message_settings: { _: 'businessAwayMessageSettings', shortcut_id: Number(id(params.shortcutId)), recipients: recipientsInput(params.recipients), schedule: awaySchedule(params), offline_only: boolean(params.offlineOnly, false) } });
      return true;
    }
    case 'business.hours': {
      await invoke({ _: 'setBusinessOpeningHours', opening_hours: { _: 'businessOpeningHours', time_zone_id: businessText(params.timeZoneId, BUSINESS_ZONE, 'La zona horaria'), opening_hours: openingHours(params.intervals) } });
      return true;
    }
    case 'business.start': {
      await invoke({ _: 'setBusinessStartPage', start_page: { _: 'inputBusinessStartPage', title: businessText(params.title, BUSINESS_TITLE, 'El título'), message: businessText(params.message, BUSINESS_TEXT, 'El mensaje') } });
      return true;
    }
    case 'business.quick.list': {
      await context.loadQuickReplies?.();
      const cache = context.quickReplies?.();
      return cache ? quickRepliesDto(cache.order, cache.shortcuts, cache.messages) : { shortcuts: [], messages: {} };
    }
    case 'business.quick.messages': {
      const shortcut = integer(params.id, 1, 2_147_483_647);
      await context.loadQuickReplyMessages?.(shortcut);
      return quickMessagesDto(context.quickReplies?.().messages.get(shortcut));
    }
    case 'business.quick.add': {
      const message = { _: 'inputMessageText', text: { _: 'formattedText', text: quickAddText(params.text), entities: [] }, link_preview_options: null, clear_draft: false };
      await invoke({ _: 'addQuickReplyShortcutMessage', shortcut_name: quickName(params.name), reply_to_message_id: 0, input_message_content: message });
      return true;
    }
    case 'business.quick.edit': {
      const shortcut = integer(params.id, 1, 2_147_483_647), target = messageId(params.messageId);
      const cached = context.quickReplies?.().messages.get(shortcut) ?? [];
      const row = cached.find((message: TdValue) => Number(message.id) === target && quickTextEditable(message));
      if (!row) invalid('Este mensaje de la respuesta rápida no se puede editar aquí.');
      await invoke({ _: 'editQuickReplyMessage', shortcut_id: shortcut, message_id: target, input_message_content: { _: 'inputMessageText', text: { _: 'formattedText', text: requiredText(params.text, BUSINESS_TEXT), entities: [] }, link_preview_options: null, clear_draft: false } });
      return true;
    }
    case 'business.quick.name': {
      await invoke({ _: 'setQuickReplyShortcutName', shortcut_id: integer(params.id, 1, 2_147_483_647), name: quickName(params.name) });
      return true;
    }
    case 'business.quick.delete': {
      await invoke({ _: 'deleteQuickReplyShortcut', shortcut_id: integer(params.id, 1, 2_147_483_647) });
      return true;
    }
    case 'business.quick.send': {
      // `session.activeChat` de Android: la respuesta se manda a la conversación que se está mirando.
      await invoke({ _: 'sendQuickReplyShortcutMessages', chat_id: Number(id(context.activeId())), shortcut_id: integer(params.id, 1, 2_147_483_647), sending_id: 0 });
      return true;
    }
    case 'story.edit.caption': {
      const pair = storyPair(context, params);
      // `BridgePolicy.text(params,"caption",1024)`: el pie vacío es legal —quitar el texto también es editar—.
      const caption = text(params.caption, 1024, true);
      const story = await fetchedStory(context, pair);
      if (story.can_be_edited !== true) invalid(STORY_EDIT);
      await invoke({ _: 'editStory', story_poster_chat_id: Number(story.poster_chat_id ?? pair.chat), story_id: pair.story, caption: { _: 'formattedText', text: caption, entities: [] } });
      await context.refreshChat(String(story.poster_chat_id ?? pair.chat));
      return true;
    }
    case 'story.profile.toggle': {
      const pair = storyPair(context, params);
      const keep = boolean(params.keep);
      const story = await fetchedStory(context, pair);
      if (story.can_toggle_is_posted_to_chat_page !== true) invalid(STORY_VISIBILITY);
      await invoke({ _: 'toggleStoryIsPostedToChatPage', story_poster_chat_id: Number(story.poster_chat_id ?? pair.chat), story_id: pair.story, is_posted_to_chat_page: keep });
      await context.refreshChat(String(story.poster_chat_id ?? pair.chat));
      return true;
    }
    case 'story.albums.create': {
      // `NativeBridge.java:439`: `CreatePrivateChat(selfId,false)` y `CreateStoryAlbum(saved.id,name,new int[0])`.
      // El nombre lo corta `storyAlbumName:435` a doce y el álbum nace sin historias; antes se leía `ids` y el chat abierto.
      return storyAlbum(context, method, params);
    }
    case 'story.albums.delete': {
      // `NativeBridge.java:441`: `DeleteStoryAlbum(saved.id,albumId)` y `true`; las historias siguen en la cuenta.
      // La clave es `albumId`, no `id`: con `id` el brazo rechazaba el pedido antes de preguntar a Telegram.
      return storyAlbum(context, method, params);
    }
    case 'story.albums.list': {
      // `NativeBridge.java:438`: los álbumes son de «Mensajes guardados», no de la conversación abierta.
      // Vuelve la lista de dtos `{id,name}` que espera `App.tsx:238`, no el `storyAlbums` crudo de TDLib.
      return storyAlbum(context, method, params);
    }
    case 'story.albums.stories': {
      // `NativeBridge.java:443`: página de cincuenta con el `offset` devuelto a cero fuera de cinco mil.
      // `{stories,nextOffset,hasMore}` con el `chatId` del chat guardado, que es como Android vuelve a abrirlas.
      return storyAlbum(context, method, params);
    }
    case 'story.albums.add': {
      // `NativeBridge.java:444`: `albumId`, el chat del autor en `id` y `storyId`, con las dos guardas de la historia.
      // Antes `id` se leía como el álbum, así que el alta salía con el identificador de historia equivocado.
      return storyAlbum(context, method, params);
    }
    case 'story.albums.remove': {
      // `NativeBridge.java:445`: `RemoveStoryAlbumStories(saved.id,albumId,new int[]{storyId})` y el álbum cambiado.
      // La pareja `albumId`-`storyId` sustituye a `id`-`ids`, que es lo que manda la pantalla compartida.
      return storyAlbum(context, method, params);
    }
    case 'story.albums.order': {
      // `NativeBridge.java:442`: `albumIds` de uno a cincuenta, únicos y positivos, y al menos dos para ordenar.
      // El brazo leía `ids`, así que el nuevo orden que manda `App.tsx:243` nunca llegaba a Telegram.
      return storyAlbum(context, method, params);
    }
    case 'story.albums.story.order': {
      // `NativeBridge.java:446`: `storyIds(params,"storyIds",200)` y `ReorderStoryAlbumStories` sobre el chat guardado.
      // Mover al inicio es la escritura de `App.tsx:254`; con `id`-`ids` el pedido se rechazaba entero.
      return storyAlbum(context, method, params);
    }
    case 'story.albums.rename': {
      // `NativeBridge.java:440`: `SetStoryAlbumName(saved.id,albumId,name)` devuelve el álbum con su nombre nuevo.
      // El nombre se valida a doce antes de escribir (`:435`) y se recorta a veinticuatro al proyectar (`:437`).
      return storyAlbum(context, method, params);
    }
    case 'message.edit.media': {
      const target = chatId(context, params), upload = uploadOf(context, params.token), at = messageId(params.id); const stale = staleUpload(upload.chat, target); if (stale) throw new TelegramGatewayError(400, stale); // `NativeBridge.java:4711`, el vale de otra conversación antes de mirar el mensaje
      // El pie se lee del mensaje antes de sustituirlo: la pantalla avisa de que el texto se conserva,
      // y `editMessageMedia` escribe el contenido entero —si llegara vacío desde el cliente, se perdería.
      const current = await invoke({ _: 'getMessage', chat_id: target, message_id: at }); const props = await invoke({ _: 'getMessageProperties', chat_id: target, message_id: at }); const blocked = mediaEditProblem(props?.can_edit_media === true, currentKindOf(current?.content), wantedKindOf(upload.mime), Number(current?.media_album_id) || 0); if (blocked) throw new TelegramGatewayError(400, blocked); // `MessageMediaEdit.java:81-86` con sus tres ramas, leídas antes de `EditMessageMedia`
      const caption = toTdText(current?.content?.caption?.text ?? '', current?.content?.caption?.entities ?? [], 1024);
      const result = await invoke({
        _: 'editMessageMedia', chat_id: target, message_id: at, reply_markup: null,
        input_message_content: mediaContent(upload, caption, current?.content?.has_spoiler === true),
      });
      if (result._ !== 'message') throw new TelegramGatewayError(502, 'Telegram no confirmó la edición.');
      await (context.uploads?.().sent?.(upload.token, result) ?? context.uploads?.().drop(upload.token));
      await context.refreshHistory(); await context.refreshChat(target); return true;
    }
    // ── Colecciones: los orígenes de Guardados y la galería compartida de una conversación ──────
    case 'saved.sources': {
      const after = pageCursor(params.cursor);
      let topics = context.savedTopics?.() ?? [];
      let start = savedSourceStart(topics, after);
      if (start < 0) invalid('La lista cambió. Vuelve a abrir Mensajes guardados.');
      // TDLib responde a `loadSavedMessagesTopics` antes de anunciar los orígenes por update: sin esperar la
      // tanda, la primera página llegaría vacía y la pantalla daría la lista por terminada.
      if (topics.length - start < SOURCES_PAGE && context.savedTopicsEnded?.() !== true && context.loadSavedTopics) {
        await context.loadSavedTopics();
        topics = context.savedTopics?.() ?? [];
        start = savedSourceStart(topics, after);
        if (start < 0) invalid('La lista cambió. Vuelve a abrir Mensajes guardados.');
      }
      return await savedSourcesPage(context, topics, start);
    }
    case 'saved.history': {
      const topic = messageId(String(params.id)), from = pageCursor(params.cursor);
      requireSavedTopic(context, topic);
      const result = await invoke({ _: 'getSavedMessagesTopicHistory', saved_messages_topic_id: topic, from_message_id: from, offset: 0, limit: 31 });
      return await collectionPage(context, result, from);
    }
    case 'saved.search': {
      const topic = messageId(String(params.topic)), from = pageCursor(params.cursor);
      const result = await invoke({
        _: 'searchSavedMessages', saved_messages_topic_id: topic, tag: tagInput(params.tag),
        query: text(params.query ?? '', 128, true), from_message_id: from, offset: 0, limit: 31,
      });
      return await collectionPage(context, result, from);
    }
    case 'saved.tags': {
      const result = await invoke({ _: 'getSavedMessagesTags', saved_messages_topic_id: messageId(String(params.topic)) });
      return (result.tags ?? []).flatMap((entry: TdValue) => {
        const kind = entry.tag ? savedTag(entry.tag) : null;
        return kind ? [{ ...kind, label: String(entry.label ?? ''), count: Number(entry.count ?? 0) }] : [];
      });
    }
    case 'saved.tag.label': {
      // Vacío está permitido: es la forma de restaurar el nombre que Telegram pone por defecto.
      await invoke({ _: 'setSavedMessagesTagLabel', tag: tagInput(params.tag), label: text(params.label ?? '', 12, true) });
      return true;
    }
    case 'saved.topics.pin': {
      const topic = messageId(String(params.id));
      requireSavedTopic(context, topic);
      await invoke({ _: 'toggleSavedMessagesTopicIsPinned', saved_messages_topic_id: topic, is_pinned: boolean(params.pin) });
      return true;
    }
    case 'gallery.list': {
      const target = id(params.id);
      const chat = await context.chatOf?.(target);
      if (!chat || chat.type?._ === 'chatTypeSecret') invalid('No se puede abrir la galería de esta conversación.');
      const kind = galleryFilter(params.filter);
      const from = integer(params.from, 0, 2147483647, 0), until = integer(params.until, 0, 2147483647, 0);
      if ((from || until) && (until <= from || until - from > 172800)) invalid('La fecha no es válida.');
      let cursor = pageCursor(params.cursor);
      // Con fecha pedida hay que entrar por el mensaje de ese día: `searchChatMessages` sólo sabe retroceder.
      if (!cursor && until) {
        const anchor = await invoke({ _: 'getChatMessageByDate', chat_id: target, date: until - 1 });
        if (!anchor?.id || Number(anchor.date) < from) return { items: [], next: '' };
        cursor = Number(anchor.id);
      }
      const result = await invoke({ _: 'searchChatMessages', chat_id: target, query: '', sender_id: null, from_message_id: cursor, offset: 0, limit: 30, filter: kind, topic_id: null });
      const raw = (result.messages ?? []).filter(Boolean);
      let next = Number(result.next_from_message_id ?? 0);
      const kept: TdValue[] = [];
      for (const message of raw) {
        // Un mensaje más antiguo que el día pedido cierra la ventana: lo que sigue está fuera de la fecha.
        if (Number(message.date) < from) { next = 0; break; }
        if ((!until || Number(message.date) < until) && !message.self_destruct_type && !message.ephemeral_content) kept.push(message);
      }
      const items = await context.projectMessages(kept);
      return { items, next: next && next !== cursor ? String(next) : '' };
    }
    // Los cuatro de la puerta de edad (`NativeBridge.java:499-506`) no pasan por aquí: Android los atiende en el
    // puente, antes de que la cuenta esté lista, y aquí `webOperation` exige sesión preparada (`requireReady`).
    case 'notify.scopes': {
      // `NativeBridge.java:1462-1489`: los tres alcances se leen uno tras otro —no hay caché que se adelante— y la lista de sonidos solo aporta nombres.
      ownerGuard(context, params); return await scopesRead(invoke);
    }
    case 'notify.scope.save': {
      // `:1490-1528`: se parte de lo que Telegram dice en ese instante porque `setScopeNotificationSettings` sustituye el objeto entero.
      return await scopeSave(invoke, params, context.selfId());
    }
    // Los tres de `NativeBridge.java:520-522` (ronda EH). Ninguno habla con TDLib: `PushNotifications` trata con el
    // proveedor de avisos del aparato, que en la web es el servicio de push del navegador. Lo que se lee y se escribe
    // es el registro de esta sesión (`web-push.ts`), y las frases de rechazo también salen de ahí, con el orden de las
    // guardas de `:24` (sin identidad del servidor no hay marca, sin permiso del navegador tampoco).
    case 'notifications.status':
      if (!context.push) invalid('Este cliente no tiene registro de avisos.');
      return context.push().status(params);
    case 'notifications.enable':
      if (!context.push) invalid('Este cliente no tiene registro de avisos.');
      return context.push().enable(params);
    case 'notifications.disable':
      if (!context.push) invalid('Este cliente no tiene registro de avisos.');
      return context.push().disable(params);
    case 'customEmoji.search': {
      // `NativeBridge.java:4431`: sesenta y cuatro de búsqueda, cuarenta y ocho de respuesta y el id sale del `fullType`.
      const result = await invoke({ _: 'searchStickers', sticker_type: { _: 'stickerTypeCustomEmoji' }, emojis: '', query: text(params.query, 64, true).trim(), input_language_codes: [], offset: 0, limit: 48 });
      return customEmojiSearchDto(context, result);
    }
    case 'calls.list': {
      /*
       * `SearchCallMessages` no tiene `query`: el cursor, el tamaño de página y `only_missed` son lo único que
       * Telegram filtra, así que el nombre se corta aquí, sobre lo ya bajado. El cursor que devuelve es opaco y
       * vale mientras nadie cambie de cuenta ni de filtro: por eso la sesión recuerda con qué se pidió.
       */
      const offset = callOffset(params.offset);
      const query = text(params.query ?? '', 100, true).trim();
      const onlyMissed = boolean(params.onlyMissed, false);
      const owner = context.selfId();
      const prior = context.callLog;
      if (offset && (!prior || prior.owner !== owner || prior.missed !== onlyMissed || prior.offset !== offset)) invalid(CALL_LOG_STALE_CURSOR);
      const result = await invoke({ _: 'searchCallMessages', offset, limit: CALL_LOG_LIMIT, only_missed: onlyMissed });
      const found = ((result.messages ?? []) as TdValue[]).filter(message => message && isCall(message.content));
      const titles = await searchTitles(found, { known: chat => context.chatKnown?.(chat) === true, of: chat => context.chatOf?.(chat) ?? Promise.resolve(undefined) }, CALL_LOG_CHAT_LIMIT); // `:5419-5421`, el mismo `loadSearchChats` de la búsqueda global
      // GG cambia el camino, no el tope: veinte son las conversaciones **que a la sesión le faltan**, contadas como las
      // cuenta `missing.size()<20` del puente, y las que ya están se leen de su cache. Antes se pedían las veinte
      // primeras de la página con un `getChat` cada una, así que un registro con chats conocidos por la sesión gastaba
      // viajes y dejaba sin nombre filas que el teléfono sí nombra. `callRow(:3294)` recibe la misma coma vacía.
      const rows: TdValue[] = [];
      for (const message of found) {
        const title = titles.get(String(message.chat_id)) ?? '';
        if (!callMatches(title, query)) continue;
        let others = '';
        if (message.content?._ === 'messageGroupCall') {
          const names: string[] = [];
          for (const sender of (message.content.other_participant_ids ?? []).slice(0, 6)) names.push(await senderName(context, sender));
          others = callParticipants(names);
        }
        rows.push(callRow(message, title, callLabel(message, others)));
      }
      const next = callMore(result.next_offset) ? String(result.next_offset) : '';
      if (prior) {
        prior.owner = owner;
        prior.missed = onlyMissed;
        prior.offset = next;
      }
      return callPage(rows, found.length, result.total_count, next);
    }
    case 'call.open': {
      // Signaling alone would ring the peer without a media engine, hangup lifecycle or usable call UI.
      // Do not advertise invented protocol versions or create a call that this client cannot complete.
      invalid('Las llamadas de voz y vídeo aún no están disponibles en el cliente web. Falta integrar el motor de medios de Telegram.');
    }
    case 'chat.safety': {
      if (params.accountId !== undefined && id(params.accountId) !== context.selfId()) invalid('La cuenta cambió. Vuelve a abrir la conversación.');
      const target = panelChat(context, params);
      const chat = await invoke({ _: 'getChat', chat_id: target });
      if (chat.type?._ === 'chatTypeSecret') invalid('Los chats secretos ya cifran de extremo a extremo: Telegram no añade señales adicionales.');
      const notice = safetyNotice(chat);
      const respond = (user?: TdValue, full?: TdValue | null, group?: TdValue | null): TdValue => ({
        id: String(chat.id ?? target), signals: safetySignals(chat, user, full, group),
        canReport: chat.can_be_reported === true, dismissible: safetyDismissible(chat),
        ...(notice ? { notice } : {}),
      });
      if (chat.type?._ === 'chatTypePrivate') {
        const user_id = String(chat.type.user_id ?? '');
        const user = await invoke({ _: 'getUser', user_id });
        // El perfil completo solo matiza: si Telegram falla, se responden las señales que ya se conocen.
        const full = await invoke({ _: 'getUserFullInfo', user_id }).catch(() => null);
        return respond(user, full, null);
      }
      if (chat.type?._ === 'chatTypeSupergroup') {
        const group = await invoke({ _: 'getSupergroup', supergroup_id: String(chat.type.supergroup_id ?? '') });
        return respond(undefined, null, group);
      }
      return respond();
    }
    case 'message.transcribe': {
      const target = chatId(context, params), at = messageId(params.id);
      const message = await invoke({ _: 'getMessage', chat_id: target, message_id: at });
      // `transcribe`: la schema solo reconoce nota de voz y vídeo circular, y nunca dentro de un efímero.
      if (!['messageVoiceNote', 'messageVideoNote'].includes(String(message.content?._ ?? ''))
        || message.self_destruct_type !== undefined || message.ephemeral_content !== undefined) invalid('La transcripción no está disponible para este mensaje.');
      const properties = await invoke({ _: 'getMessageProperties', chat_id: target, message_id: at });
      if (properties.can_recognize_speech !== true) invalid('Telegram no permite transcribir este mensaje con tu cuenta.');
      await invoke({ _: 'recognizeSpeech', chat_id: target, message_id: at });
      return true;
    }
    case 'message.transcribe.rate': {
      const target = chatId(context, params);
      await invoke({ _: 'rateSpeechRecognition', chat_id: target, message_id: messageId(params.id), is_good: boolean(params.good, false) });
      return true;
    }
    case 'message.react.paid': {
      const target = chatId(context, params), message_id = messageId(params.id);
      const count = Number(id(params.count));
      if (!Number.isSafeInteger(count) || count < 1 || count > 100_000) invalid('Cantidad de Stars no válida.');
      const option = await invoke({ _: 'getOption', name: 'paid_reaction_star_count_max' });
      const ceiling = Number(option?._ === 'optionValueInteger' ? option.value : 0);
      const max = Number.isSafeInteger(ceiling) && ceiling > 0 ? ceiling : 100;
      if (count > max) invalid(`Telegram permite hasta ${max} Stars por reacción.`);
      await invoke({ _: 'addPendingPaidMessageReaction', chat_id: target, message_id, star_count: count, type: null });
      await invoke({ _: 'commitPendingPaidMessageReactions', chat_id: target, message_id });
      await context.refreshHistory();
      return true;
    }
    case 'profile.related': {
      const target = panelChat(context, params);
      const chat = await invoke({ _: 'getChat', chat_id: target });
      const offset = integer(params.offset, 0, 5000, 0);
      const peerRow = (value: TdValue): TdValue => {
        const photo = chatPhotoMedia(value);
        return { id: String(value.id ?? ''), title: String(value.title ?? ''), ...(photo ? { photo } : {}) };
      };
      if (chat.type?._ === 'chatTypePrivate') {
        const cursor = params.cursor === undefined ? 0 : Number(id(params.cursor));
        const common = await invoke({ _: 'getGroupsInCommon', user_id: String(chat.type.user_id ?? ''), offset_chat_id: cursor, limit: 30 });
        const found = (common.chat_ids ?? []).map((value: unknown) => String(value));
        const chats: TdValue[] = [];
        for (const value of found) {
          const peer = await context.chatOf?.(value);
          if (peer) chats.push(peerRow(peer));
        }
        context.publishImages?.(chats.map((row: TdValue) => row.photo as WebMedia | undefined));
        return { chats, nextCursor: found.length === 30 ? String(found.at(-1)) : '0' };
      }
      const memberRow = async (member: TdValue): Promise<TdValue | null> => {
        if (member.member_id?._ !== 'messageSenderUser') return null;
        const userId = String(member.member_id.user_id ?? '');
        const user = await invoke({ _: 'getUser', user_id: userId }).catch(() => undefined);
        const status = String(member.status?._ ?? '');
        const photo = profilePhotoMedia(user?.profile_photo);
        return {
          id: userId, name: user ? nameOf(user) : 'Usuario de Telegram',
          role: status === 'chatMemberStatusCreator' ? 'Creador' : status === 'chatMemberStatusAdministrator' ? 'Administrador' : '',
          ...(photo ? { photo } : {}),
        };
      };
      const membersOf = async (rows: TdValue[], start: number, end: number): Promise<TdValue[]> => {
        const listed: TdValue[] = [];
        for (const member of rows.slice(start, end)) {
          const row = await memberRow(member);
          if (row) listed.push(row);
        }
        context.publishImages?.(listed.map((row: TdValue) => row.photo as WebMedia | undefined));
        return listed;
      };
      if (chat.type?._ === 'chatTypeBasicGroup') {
        const full = await invoke({ _: 'getBasicGroupFullInfo', basic_group_id: String(chat.type.basic_group_id ?? '') });
        const rows = full.members ?? [];
        const start = Math.min(offset, rows.length), end = Math.min(start + 30, rows.length);
        return { members: await membersOf(rows, start, end), nextOffset: end, hasMore: end < rows.length };
      }
      if (chat.type?._ === 'chatTypeSupergroup') {
        const result = await invoke({
          _: 'getSupergroupMembers', supergroup_id: String(chat.type.supergroup_id ?? ''),
          filter: { _: 'supergroupMembersFilterRecent' }, offset, limit: 30,
        });
        const rows = result.members ?? [];
        return { members: await membersOf(rows, 0, rows.length), nextOffset: offset + rows.length, hasMore: rows.length === 30 };
      }
      invalid('No hay una lista de participantes para este chat.');
    }
    case 'search.filters.list': {
      const store = context.searchFilters?.();
      return store ? await store.list() : [];
    }
    case 'search.filters.delete': {
      const store = context.searchFilters?.();
      if (!store) invalid('Este cliente no puede guardar búsquedas.');
      const wanted = text(params.id, 24);
      const remaining = (await store.list()).filter(item => String(item.id ?? '') !== wanted);
      await store.replace(remaining);
      return remaining;
    }
    case 'search.filters.save': {
      const store = context.searchFilters?.();
      if (!store) invalid('Este cliente no puede guardar búsquedas.');
      const list = await store.list();
      if (list.length >= 20) invalid('Puedes guardar hasta 20 filtros de búsqueda.');
      const name = text(params.name ?? '', 32, true).trim();
      if (!name) invalid('Escribe un nombre para el filtro.');
      const query = text(params.query ?? '', 100, true).trim();
      const key = text(params.filter ?? '', 16, true);
      if (key !== '' && !Object.hasOwn(FILTERS, key)) invalid('Filtro de búsqueda no válido.');
      const mode = text(params.mode ?? '', 8);
      if (mode !== 'chat' && mode !== 'global') invalid('El modo del filtro no es válido.');
      if (query.length < 2 && key === '') invalid('La búsqueda necesita texto o un filtro.');
      const scope = params.chatId === undefined || params.chatId === '' ? '' : id(String(params.chatId));
      const highest = list.reduce((best: number, item: TdValue) => {
        const value = String(item.id ?? '');
        return /^f[0-9]{1,6}$/.test(value) ? Math.max(best, Number(value.slice(1))) : best;
      }, 0);
      const next = [...list, { id: `f${highest + 1}`, name, query, filter: key, mode, ...(scope ? { chatId: scope } : {}) }];
      await store.replace(next);
      return next;
    }
    case 'checklist.send': {
      const target = chatId(context, params);
      const chat = await invoke({ _: 'getChat', chat_id: target });
      if (chat.type?._ === 'chatTypeSecret') invalid('Los chats secretos no admiten listas de tareas.');
      if (chat.type?._ === 'chatTypeSupergroup' && chat.type.is_channel === true) invalid('Los canales no admiten listas de tareas.');
      const result = await invoke({
        _: 'sendMessage', chat_id: target, topic_id: topicFor(context, target), options: sendOptions(params), reply_to: replyTo(params.reply),
        input_message_content: {
          _: 'inputMessageChecklist',
          checklist: {
            _: 'inputChecklist',
            title: toTdText(checklistTitle(params.title), [], CHECKLIST_TITLE),
            tasks: checklistTasks(params.tasks, 1),
            others_can_add_tasks: boolean(params.othersCanAdd, false),
            others_can_mark_tasks_as_done: boolean(params.othersCanDone, false),
          },
        },
      });
      if (result._ !== 'message') throw new TelegramGatewayError(502, 'Telegram no confirmó el envío. Comprueba el chat antes de repetirlo.');
      await context.refreshHistory(); await context.refreshChat(target);
      return true;
    }
    case 'checklist.add': {
      const target = chatId(context, params), message_id = messageId(params.id);
      const message = await invoke({ _: 'getMessage', chat_id: target, message_id });
      const list = requireChecklist(message);
      await invoke({ _: 'addChecklistTasks', chat_id: target, message_id, tasks: checklistTasks(params.tasks, lastChecklistTaskId(list) + 1) });
      await context.refreshHistory();
      return true;
    }
    case 'checklist.edit': {
      const target = chatId(context, params), message_id = messageId(params.id);
      const message = await invoke({ _: 'getMessage', chat_id: target, message_id });
      const list = requireChecklist(message);
      await invoke({
        _: 'editMessageChecklist', chat_id: target, message_id, reply_markup: null,
        checklist: {
          _: 'inputChecklist',
          title: toTdText(checklistTitle(params.title), [], CHECKLIST_TITLE),
          tasks: checklistTasks(params.tasks, lastChecklistTaskId(list) + 1),
          others_can_add_tasks: boolean(params.othersCanAdd, false),
          others_can_mark_tasks_as_done: boolean(params.othersCanDone, false),
        },
      });
      await context.refreshHistory();
      return true;
    }
    case 'checklist.toggle': {
      const target = chatId(context, params), message_id = messageId(params.id);
      const message = await invoke({ _: 'getMessage', chat_id: target, message_id });
      requireChecklist(message);
      const done = checklistTaskIds(params.done), notDone = checklistTaskIds(params.notDone);
      if (!done.length && !notDone.length) return true;
      await invoke({ _: 'markChecklistTasksAsDone', chat_id: target, message_id, marked_as_done_task_ids: done, marked_as_not_done_task_ids: notDone });
      await context.refreshHistory();
      return true;
    }
    case 'chat.bot.add': return manageBot(context, params, true);
    case 'chat.bot.defaults': return botDefaults(await context.invoke({ _: 'getUserFullInfo', user_id: Number(id(params.botUserId)) }));
    case 'chat.bot.owned': return ownedBots(context);
    case 'chat.bot.remove': return manageBot(context, params, false);
    case 'folders.list': return (context.chatFolders?.() ?? []).map(folder => ({ id: folder.id, title: folder.title, shareable: folder.shareable, hasLinks: folder.hasLinks }));
    case 'folders.get': {
      const folderId = integer(params.id, 1, 2147483647);
      return folderDraft(folderId, await invoke({ _: 'getChatFolder', chat_folder_id: folderId }));
    }
    case 'folders.save': {
      const folder = folderInput(params);
      const folderId = integer(params.id, 0, 2147483647, 0);
      await invoke(folderId ? { _: 'editChatFolder', chat_folder_id: folderId, folder } : { _: 'createChatFolder', folder });
      return true;
    }
    case 'folders.delete': {
      await invoke({ _: 'deleteChatFolder', chat_folder_id: integer(params.id, 1, 2147483647), leave_chat_ids: [] });
      return true;
    }
    case 'folders.link': {
      const folderId = integer(params.id, 1, 2147483647);
      const name = text(params.name, 32, true);
      // Un enlace sólo puede cubrir los chats publicados de la carpeta: TDLib es quien decide cuáles.
      const suitable = await invoke({ _: 'getChatsForChatFolderInviteLink', chat_folder_id: folderId });
      const created = await invoke({ _: 'createChatFolderInviteLink', chat_folder_id: folderId, name, chat_ids: suitable.chat_ids ?? [] });
      return typeof created.invite_link === 'string' ? { link: created.invite_link, name: String(created.name ?? name) } : false;
    }
    case 'folders.join': {
      const link = folderInviteLink(params.link);
      const info = await invoke({ _: 'checkChatFolderInviteLink', invite_link: link });
      const chatIds = [...new Set([...(info.added_chat_ids ?? []), ...(info.missing_chat_ids ?? [])].map(Number))];
      await invoke({ _: 'addChatFolderByInviteLink', invite_link: link, chat_ids: chatIds });
      return true;
    }
    case 'folders.links.list': {
      const result = await invoke({ _: 'getChatFolderInviteLinks', chat_folder_id: integer(params.id, 1, 2147483647) });
      return (result.invite_links ?? []).map((link: TdValue) => ({ link: String(link.invite_link ?? ''), name: String(link.name ?? ''), chatIds: (link.chat_ids ?? []).map(String) }));
    }
    case 'folders.links.edit': {
      const folderId = integer(params.id, 1, 2147483647);
      const link = folderInviteLink(params.link);
      if (boolean(params.chooseChats, false)) invalid('Cambiar los chats de un enlace de carpeta no está disponible en la web: borra el enlace y vuelve a crearlo.');
      const links = await invoke({ _: 'getChatFolderInviteLinks', chat_folder_id: folderId });
      const existing = (links.invite_links ?? []).find((item: TdValue) => item.invite_link === link);
      if (!existing) throw new TelegramGatewayError(404, 'El enlace de la carpeta ya no existe.');
      await invoke({ _: 'editChatFolderInviteLink', chat_folder_id: folderId, invite_link: link, name: text(params.name, 32, true), chat_ids: existing.chat_ids ?? [] });
      return true;
    }
    case 'folders.links.delete': {
      await invoke({ _: 'deleteChatFolderInviteLink', chat_folder_id: integer(params.id, 1, 2147483647), invite_link: folderInviteLink(params.link) });
      return true;
    }
    case 'bot.commands': {
      const target = panelChat(context, params);
      const chat = await invoke({ _: 'getChat', chat_id: target });
      const type = chat.type;
      if (type?._ === 'chatTypePrivate') {
        const userId = id(String(type.user_id));
        const bot = await invoke({ _: 'getUser', user_id: userId });
        // Un contacto que no es bot no tiene comandos que ofrecer: lista vacía, no un error.
        if (bot.type?._ !== 'userTypeBot') return commandsPayload(target, [], null);
        const full = await invoke({ _: 'getUserFullInfo', user_id: userId });
        return commandsPayload(target, commandRows(bot, nameOf(bot), full.bot_info?.commands), menuButton(bot, full.bot_info));
      }
      const commands: TdValue[] = [];
      // En un grupo mandan varios bots: `NativeBotCommands` lee la lista de los bots del grupo, no de uno solo.
      const roster = type?._ === 'chatTypeBasicGroup'
        ? await invoke({ _: 'getBasicGroupFullInfo', basic_group_id: id(String(type.basic_group_id)) })
        : type?._ === 'chatTypeSupergroup' && type.is_channel !== true
          ? await invoke({ _: 'getSupergroupFullInfo', supergroup_id: id(String(type.supergroup_id)) })
          : undefined;
      for (const entry of Array.isArray(roster?.bot_commands) ? roster.bot_commands : []) {
        // Android comprueba la conversación antes de cada bot: la lista se teje mirando este chat.
        if (context.activeId() !== target) invalid('La conversación cambió.');
        if (!entry?.bot_user_id) continue;
        const bot = await invoke({ _: 'getUser', user_id: id(String(entry.bot_user_id)) });
        if (bot.type?._ === 'userTypeBot') commands.push(...commandRows(bot, nameOf(bot), entry.commands));
      }
      return commandsPayload(target, commands, null);
    }
    case 'bot.button': {
      const target = chatId(context, params);
      const message = messageId(params.message);
      const row = integer(params.row, 0, KEYBOARD_SIDE - 1);
      const column = integer(params.column, 0, KEYBOARD_SIDE - 1);
      const keyboard = boolean(params.keyboard, false);
      // El botón se lee del mensaje recién traído: la proyección puede ir detrás de una edición del bot.
      const read = await invoke({ _: 'getMessage', chat_id: target, message_id: message });
      const source = read._ === 'message' ? read : undefined;
      if (!source || String(source.chat_id ?? '') !== target || Number(source.self_destruct_in) > 0 || source.self_destruct_type || source.ephemeral_content) invalid(BUTTON_GONE);
      if (keyboard) {
        const chat = await invoke({ _: 'getChat', chat_id: target });
        if (String(chat.reply_markup_message_id ?? '0') !== String(message)) invalid(KEYBOARD_CHANGED);
        const button = markupButton(source, true, row, column);
        if (button.type?._ === 'keyboardButtonTypeText') {
          await invoke({
            _: 'sendMessage', chat_id: target, options: null, reply_to: null,
            input_message_content: {
              _: 'inputMessageText', clear_draft: false, link_preview_options: null,
              text: { _: 'formattedText', text: String(button.text ?? ''), entities: [] },
            },
          });
          await context.refreshHistory(); await context.refreshChat(target);
          return true;
        }
        // `NativeBridge.java:1185` desvía la Mini App del teclado a su brazo antes de negar lo que sigue.
        if (button.type?._ === 'keyboardButtonTypeWebApp') return await keyboardMiniApp(context, invoke, source, button.type, target);
        invalid(NEEDS_NATIVE_PICKER); // El resto abre un selector nativo: contacto, ubicación, encuesta, usuarios, canal, bot gestionado.
      }
      const button = markupButton(source, false, row, column);
      const type = button.type;
      switch (type?._) {
        case 'inlineKeyboardButtonTypeUrl': return { url: String(type.url ?? '') };
        case 'inlineKeyboardButtonTypeCallback':
          return callbackAnswer(await invoke({
            _: 'getCallbackQueryAnswer', chat_id: target, message_id: message,
            payload: { _: 'callbackQueryPayloadData', data: type.data },
          }));
        case 'inlineKeyboardButtonTypeCallbackWithPassword': {
          // La contraseña la escribe la interfaz y se entrega a Telegram/TDLib: el puente no la guarda ni la repite.
          const secret = params.password === undefined ? '' : text(params.password, 128, true);
          if (!secret) invalid('Escribe la contraseña que pide el bot, o cancela.');
          return callbackAnswer(await invoke({
            _: 'getCallbackQueryAnswer', chat_id: target, message_id: message,
            payload: { _: 'callbackQueryPayloadDataWithPassword', data: type.data, password: secret },
          }));
        }
        case 'inlineKeyboardButtonTypeCallbackGame': {
          const short = String(source.content?._ === 'messageGame' ? source.content.game?.short_name ?? '' : '');
          if (!short) invalid('Este botón de juego no está unido a un juego compatible.');
          return callbackAnswer(await invoke({
            _: 'getCallbackQueryAnswer', chat_id: target, message_id: message,
            payload: { _: 'callbackQueryPayloadGame', game_short_name: short },
          }));
        }
        case 'inlineKeyboardButtonTypeCopyText': return copyAnswer(type.text);
        case 'inlineKeyboardButtonTypeUser': {
          const chat = await invoke({ _: 'createPrivateChat', user_id: id(String(type.user_id)), force: false });
          await context.openChat(id(String(chat.id)));
          return true;
        }
        case 'inlineKeyboardButtonTypeLoginUrl': {
          const info = await invoke({ _: 'getLoginUrlInfo', chat_id: target, message_id: message, button_id: Number(type.id) || 0 });
          if (info._ === 'loginUrlInfoOpen') return { url: String(info.url ?? '') };
          if (info._ === 'loginUrlInfoRequestConfirmation') {
            // Android confirma con un cuadro suyo; en la web lo hace la interfaz y vuelve a llamar con la respuesta.
            if (params.writeAccess === undefined) {
              return { loginConfirm: { domain: String(info.domain ?? ''), requestWriteAccess: info.request_write_access === true } };
            }
            const link = await invoke({
              _: 'getLoginUrl', chat_id: target, message_id: message, button_id: Number(type.id) || 0,
              allow_write_access: boolean(params.writeAccess, false),
            });
            // TDLib responde el enlace dentro de un objeto de texto; se acepta también la forma plana.
            return { url: String(link.text ?? link.url ?? '') };
          }
          invalid('Telegram devolvió una confirmación de inicio no compatible.');
        }
        case 'inlineKeyboardButtonTypeWebApp': return await inlineMiniApp(context, invoke, source, type, target); // `NativeBridge.java:1189-1193`, con la Mini App abierta por el navegador.
        case 'inlineKeyboardButtonTypeSwitchInline': return await startInline(context, source, type, row, column);
        default: invalid('Este tipo de botón aún no está disponible.');
      }
    }
    case 'bot.inline.query': {
      const target = chatId(context, params);
      const handle = username(params.bot);
      if (!handle) invalid('Escribe un bot válido, por ejemplo @gif.');
      const query = text(params.query ?? '', 256, true);
      const found = await invoke({ _: 'searchPublicChat', username: handle });
      if (found.type?._ !== 'chatTypePrivate') invalid('Ese usuario no es un bot inline.');
      const botId = id(String(found.type.user_id));
      const bot = await invoke({ _: 'getUser', user_id: botId });
      if (bot.type?._ !== 'userTypeBot') invalid('Ese usuario no es un bot inline.');
      if (String(bot.restriction_info?.restriction_reason ?? '').trim()) invalid('Ese bot no está disponible para esta cuenta o región.');
      // La cabecera de la lista dice el nombre del bot, no la dirección que se tecleó.
      return await requestInline(context, target, target, botId, String(found.title ?? '') || handle, String(found.title ?? ''), query);
    }
    case 'bot.inline.more': {
      const token = inlineToken(params.token);
      const batch = batchOf(context, token);
      if (!batch.next) invalid('No hay más resultados inline.');
      const values = await invoke({
        _: 'getInlineQueryResults', bot_user_id: batch.bot, chat_id: batch.target, query: batch.query, offset: batch.next,
      });
      if (context.inlineBatches?.get(token) !== batch || batch.origin !== context.activeId() || batch.owner !== context.selfId()) {
        invalid(INLINE_MOVED);
      }
      appendResults(batch, values);
      return inlinePage(context, token, batch);
    }
    case 'bot.inline.choose': {
      const token = inlineToken(params.token);
      const selection = selectionOf(context, token);
      const target = id(params.chat);
      const chat = await invoke({ _: 'getChat', chat_id: target });
      if (chat.type?._ === 'chatTypeSecret' || !inlineTargetAllowed(chat.type, await chatIsBot(context, chat), selection.types)) {
        invalid('El bot no permite enviar resultados a este tipo de chat.');
      }
      // El botón que abrió el selector sigue siendo el mismo, con la misma consulta y los mismos tipos.
      const read = await invoke({ _: 'getMessage', chat_id: selection.origin, message_id: messageId(selection.message) });
      const source = read._ === 'message' ? read : undefined;
      if (!source || String(source.chat_id ?? '') !== selection.origin) {
        context.inlineSelections?.delete(token);
        invalid(SELECTION_STALE);
      }
      const button = markupButton(source, false, selection.row, selection.column);
      const targetChat = button.type?._ === 'inlineKeyboardButtonTypeSwitchInline' ? button.type.target_chat : undefined;
      if (targetChat?._ !== 'targetChatChosen' || !sameInlineTypes(targetChat.types, selection.types)
        || String(button.type.query ?? '').slice(0, 256) !== selection.query) {
        context.inlineSelections?.delete(token);
        invalid('El botón del bot cambió. Vuelve a pulsarlo.');
      }
      context.inlineSelections?.delete(token);
      return await requestInline(context, selection.origin, target, selection.bot, selection.botName, String(chat.title ?? ''), selection.query, selection.types);
    }
    case 'bot.inline.cancel': {
      // Cancelar no puede fallar: la pantalla ya cerró el selector y lo único pendiente es soltar el lote.
      const token = inlineToken(params.token);
      const selection = context.inlineSelections?.get(token);
      if (selection && selection.owner === context.selfId()) context.inlineSelections?.delete(token);
      return true;
    }
    case 'bot.inline.send': {
      const token = inlineToken(params.token);
      const batch = batchOf(context, token);
      const index = integer(params.index, 0, INLINE_RESULTS - 1);
      const result = batch.results[index];
      const resultId = String(result?.id ?? '');
      if (!resultId) invalid(INLINE_BAD_INDEX);
      const chat = await invoke({ _: 'getChat', chat_id: batch.target });
      if (chat.type?._ === 'chatTypeSecret' || (batch.types && !inlineTargetAllowed(chat.type, await chatIsBot(context, chat), batch.types))) {
        invalid('El chat de destino ya no está disponible.');
      }
      // El lote se suelta antes de enviar: un segundo clic no puede mandar el mismo resultado dos veces.
      context.inlineBatches?.delete(token);
      await invoke({
        // `TdSession.java:1200`: el resultado va al tema abierto cuando el destino es la conversación que se
        // está mirando; si se eligió otro chat, `topicFor` lo deja en `null` porque ese foro no está abierto.
        _: 'sendInlineQueryResultMessage', chat_id: batch.target, topic_id: topicFor(context, batch.target), reply_to: null, options: null,
        query_id: batch.queryId, result_id: resultId, hide_via_bot: false,
      });
      if (batch.target !== batch.origin) await context.openChat(batch.target);
      await context.refreshHistory();
      return true;
    }
    case 'bot.status': {
      // `NativeBridge.java:2432-2434`: el registro se lee del almacén cifrado de la sesión y se proyecta sin token,
      // que es la única forma en que un bot puede salir por el puente (`:2436`).
      const owner = context.selfId();
      let record: TdValue | null = null;
      try {
        record = await botStore(context).read(owner);
      } catch {
        invalid(BOT_READ_FAILED);
      }
      if (context.selfId() !== owner) invalid(BOT_MOVED);
      return record ? botRecordDto(record) : { configured: false };
    }
    case 'bot.forget':
      // `:2561-2562`: se borra el blob y su temporal. Telegram no se entera: el token sigue vivo en @BotFather.
      await botStore(context).clear();
      return true;
    case 'bot.father': return openBotFather(context);
    case 'bot.save': return botSave(context, params);
    case 'bot.publish.available': return botPublishAvailable(context, params);
    case 'bot.posts': return botPosts(context, params);
    case 'bot.publish': return botPublish(context, params);
    case 'bot.edit': return botMessageAction(context, params, 'editar');
    case 'bot.delete': return botMessageAction(context, params, 'borrar');
    case 'bot.pin': return botMessageAction(context, params, 'fijar');
    case 'bot.unpin': return botMessageAction(context, params, 'desfijar');
    case 'sponsored.view': {
      const { chat, message } = sponsoredAd(context, params);
      await invoke({ _: 'viewMessages', chat_id: chat, message_ids: [message], source: { _: 'messageSourceChatHistory' } });
      return true;
    }
    case 'sponsored.open': {
      const { chat, message, ad } = sponsoredAd(context, params);
      const url = sponsorLink(ad);
      if (!url) invalid(SPONSORED_NO_LINK);
      // `NativeBridge.sponsored`: se avisa a Telegram de todos modos; el navegador ya tiene la dirección.
      void invoke({ _: 'clickChatSponsoredMessage', chat_id: chat, message_id: message, is_media_click: false, from_fullscreen: false }).catch(() => undefined);
      return { url };
    }
    case 'sponsored.retry':
      context.retrySponsored?.();
      return true;
    case 'sponsored.settings': {
      accountOwner(context, params);
      const me = await invoke({ _: 'getMe' });
      const info = await invoke({ _: 'getUserFullInfo', user_id: id(String(me.id ?? context.selfId())) });
      return sponsoredSettingsDto(me.is_premium === true, info.has_sponsored_messages_enabled === true);
    }
    case 'sponsored.settings.set': {
      accountOwner(context, params);
      if (typeof params.enabled !== 'boolean') invalid('Ajuste de publicidad no válido.');
      const me = await invoke({ _: 'getMe' });
      if (me.is_premium !== true) invalid(SPONSORED_PREMIUM_SETTING);
      await invoke({ _: 'toggleHasSponsoredMessagesEnabled', has_sponsored_messages_enabled: params.enabled });
      // Al cambiar el ajuste Android tira los anuncios leídos y los vuelve a pedir: la lista vieja ya no vale.
      context.retrySponsored?.();
      const info = await invoke({ _: 'getUserFullInfo', user_id: id(String(me.id ?? context.selfId())) });
      return sponsoredSettingsDto(true, info.has_sponsored_messages_enabled === true);
    }
    case 'sponsored.report': {
      accountOwner(context, params);
      const chat = id(params.chatId);
      const message = id(params.id);
      if (chat !== context.activeId()) invalid(SPONSORED_NOT_ACTIVE);
      const ad = context.sponsoredAds?.get(message);
      if (!ad || ad.can_be_reported !== true) invalid('El anuncio no admite esta operación o ya no está disponible.');
      let option = '';
      if (params.token !== undefined) {
        const token = inlineToken(params.token);
        const flow = context.sponsoredReports?.get(token);
        if (!flow || !sameReport(flow, context.selfId(), chat, message)) invalid(SPONSORED_OPTION_STALE);
        // `SponsoredReportFlow`: cancelar cierra el paso sin denunciar nada.
        if (boolean(params.cancel, false)) {
          context.sponsoredReports?.delete(token);
          return { reported: false, hidden: false };
        }
        if (typeof params.option !== 'number' || !Number.isSafeInteger(params.option) || params.option < 0 || params.option >= flow.ids.length) invalid(SPONSORED_BAD_OPTION);
        option = flow.ids[params.option];
        // El paso se consume con el voto: repetir el mismo token no puede denunciar dos veces.
        context.sponsoredReports?.delete(token);
      }
      const result = await invoke({ _: 'reportChatSponsoredMessage', chat_id: chat, message_id: message, option_id: option });
      switch (sponsoredStep(result)) {
        case 'premium': invalid(SPONSORED_PREMIUM_HIDE); break;
        case 'failed': invalid(SPONSORED_FAILED); break;
        case 'hidden': context.retrySponsored?.(); return { reported: true, hidden: true };
        case 'reported': return { reported: true, hidden: false };
        case 'options': {
          const step = sponsoredOptions(result);
          const flows = context.sponsoredReports;
          if (!step.options.length) invalid(SPONSORED_STEP);
          // Sin donde guardar el paso no hay continuación posible: se dice antes de prometer una lista.
          if (!flows) invalid(SPONSORED_OPTION_STALE);
          const token = randomUUID();
          rememberReport(flows, token, {
            owner: context.selfId(), chat, id: message, ids: step.ids, expiresAt: Date.now() + REPORT_TTL,
          });
          // Los bytes del paso se quedan aquí: la pantalla solo ve posiciones, como veía el diálogo nativo.
          return { title: step.title, options: step.options, token };
        }
      }
    }
    case 'chat.report': return await reportStepFlow(context, params, false);
    case 'message.report': return await reportStepFlow(context, params, true);
    case 'telegram.link': return await telegramLink(context, params);
    // Las diez órdenes de la cola (`NativeBridge.java:629-638`): la lista la escribe Telegram con
    // `searchFileDownloads`, el nivel lo define Telegram con sus presets y solo las reglas por red se guardan en
    // la sesión. Del cuerpo vienen el filtro de la búsqueda, el id del archivo y la red; nada de rutas ni de
    // consultas del visitante.
    case 'downloads.status':
      if (!context.downloads) invalid('Este cliente no tiene cola de descargas.');
      return context.downloads().status();
    case 'downloads.pause':
      if (!context.downloads) invalid('Este cliente no tiene cola de descargas.');
      await context.downloads().pause(boolean(params.value));
      return true;
    case 'downloads.queue': {
      if (!context.downloads) invalid('Este cliente no tiene cola de descargas.');
      // `NativeBridge.java:4172-4177`: los cinco campos del `SearchFileDownloads`, con la página que fija el
      // puente y no la pantalla.
      const found = await invoke({
        _: 'searchFileDownloads', query: downloadQuery(params), only_active: onlyActive(params),
        only_completed: onlyCompleted(params), offset: downloadOffset(params), limit: DOWNLOAD_PAGE,
      });
      return await context.downloads().queue(found);
    }
    case 'downloads.item.pause': {
      const fileId = downloadFileId(params);
      // `NativeBridge.java:4187-4190`: la pausa por archivo es la única escritura, sin leer el chat ni el mensaje.
      await invoke({ _: 'toggleDownloadIsPaused', file_id: fileId, is_paused: boolean(params.value) });
      return true;
    }
    case 'downloads.item.cancel': {
      // `:633`: `cancelDownloadFile` con el segundo argumento apagado. En el TDLib instalado esa clave se llama
      // `only_if_pending`; Android le pasa el mismo `false`, que es lo que la pantalla pide: cancelar también lo
      // que ya está en vuelo.
      await invoke({ _: 'cancelDownloadFile', file_id: downloadFileId(params), only_if_pending: false });
      return true;
    }
    case 'downloads.item.remove': {
      // `:634`: `removeFileFromDownloads` con `delete_from_cache` apagado: saca el archivo de la lista sin borrar
      // la copia que ya está en el disco del miniPC, que es lo que dice la nota de la tarjeta.
      await invoke({ _: 'removeFileFromDownloads', file_id: downloadFileId(params), delete_from_cache: false });
      return true;
    }
    case 'downloads.item.add': {
      const fileId = downloadFileId(params);
      const source = downloadSource(params);
      // `:4192-4196`: el identificador de prioridad cero es el del puente, y los dos ids de la fila viajan como
      // texto porque un chat de Telegram no cabe en un número de JavaScript sin redondearse.
      await invoke({ _: 'addFileToDownloads', file_id: fileId, chat_id: source.chatId, message_id: source.messageId, priority: 0 });
      return true;
    }
    case 'downloads.presets':
      // `:636`: los tres niveles con sus etiquetas, tal cual los devuelve Telegram.
      return downloadPresets(await invoke({ _: 'getAutoDownloadSettingsPresets' }));
    case 'downloads.rules':
      if (!context.downloads) invalid('Este cliente no tiene cola de descargas.');
      return context.downloads().rules();
    case 'downloads.rules.set':
      if (!context.downloads) invalid('Este cliente no tiene cola de descargas.');
      return await context.downloads().setRule(params);
    case 'catalog': {
      // `NativeBridge.java:839` lee los cuatro parámetros con `BridgePolicy.text` —diez para la pestaña, cien para
      // la búsqueda, cuarenta para el pack, veinte para la fuente— y `NativeCatalog.java:21` abre la puerta: sin
      // cuenta lista no hay catálogo real. El destino lo toma la sesión (`:22-23`), nunca la pantalla, que es lo que
      // permite negar más tarde una baldosa listada mientras se miraba otro chat o otro tema.
      const tab = text(params.tab ?? '', CATALOG_FIELDS.tab, true);
      const query = text(params.query ?? '', CATALOG_FIELDS.query, true).trim();
      const set = text(params.setId ?? '', CATALOG_FIELDS.setId, true);
      const source = text(params.source ?? '', CATALOG_FIELDS.source, true);
      const account = context.selfId();
      if (!account) invalid(CATALOG_ACCOUNT);
      const chat = context.activeId();
      const topic = context.topicOf?.() ?? 0;
      // `mint:111`: la clave la pone el puente con un identificador aleatorio, la selección se queda en la sesión y
      // el mapa no pasa de quinientas entradas. Un `Map` de JavaScript conserva el orden de inserción, así que la
      // que cae es la más antigua, igual que el `LinkedHashMap` del puente de Android.
      const mint = (selection: CatalogSelection): string => {
        const map = context.catalog ?? (context.catalog = new Map<string, CatalogSelection>());
        const key = randomUUID();
        map.set(key, { ...selection, chat, topic });
        while (map.size > CATALOG_SELECTIONS) map.delete(map.keys().next().value as string);
        return key;
      };
      // `hasPremium():134`: la marca la dice el usuario propio que TDLib tiene en caché, no lo que afirme la
      // pantalla; sin usuario leído se está sin Premium, que es lo que devuelve el puente cuando `user()` es nulo.
      const premium = (await invoke({ _: 'getUser', user_id: account }).catch(() => undefined))?.is_premium === true;
      const row = (item: { label: string; media?: WebMedia; selection: CatalogSelection }, extra: TdValue = {}): TdValue => {
        const key = mint(item.selection);
        context.publishImages?.([item.media]);
        return { key, label: item.label, ...extra, ...(item.media ? { media: item.media } : {}) };
      };
      if (tab === 'sticker') {
        // `:25-41`: primero los packs instalados, porque son la hilera de arriba de la pestaña. Si esa lectura
        // falla, Android sigue adelante con el conjunto vacío (`:41`): la lista de stickers no depende de ella, y un
        // pack pedido por identificador cae entonces con «El pack debe estar instalado en tu cuenta.».
        let packs: TdValue[] = [];
        const installed = new Set<string>();
        let listed: TdValue[] | undefined;
        try { listed = ((await invoke({ _: 'getInstalledStickerSets', sticker_type: { _: 'stickerTypeRegular' } })).sets ?? []) as TdValue[]; }
        catch { listed = undefined; }
        if (listed) {
          // `:39`: si la hilera de packs no se puede proyectar, la pestaña entera se cae con su frase; `:41`, si lo
          // que falló fue la lectura, se sigue adelante con los packs vacíos y el conjunto instalado vacío.
          try { for (const info of listed) { installed.add(String(info.id ?? '')); packs.push(catalogPack(info)); } }
          catch { invalid(CATALOG_PACKS); }
        }
        const chosen = stickerSource(query, set, installed, premium);
        if ('error' in chosen) invalid(chosen.error);
        const stock = await invoke(chosen.request);
        let items: TdValue[];
        try {
          // `stickerResults:60-73`, con el techo de cien baldosas de `:61` y `{items,sets}` de `:74`.
          items = ((stock.stickers ?? []) as TdValue[]).slice(0, CATALOG_ITEMS)
            .map(sticker => { const one = catalogSticker(sticker); return row(one, { emoji: one.emoji, premium: one.premium }); });
        } catch { invalid(CATALOG_STICKERS); }
        return { items, sets: packs };
      }
      if (tab === 'gif') {
        // `:43`: la tercera fuente es la única que el puente no puede imitar. `GiphySource` baja el archivo al caché
        // del teléfono (`:19`), lo guarda (`:119`) y lo sube como `InputFileLocal` (`:122`); el gateway no escribe
        // rutas del miniPC por encargo de un visitante, así que la fuente se niega por su nombre.
        if (source === 'giphy') invalid(CATALOG_GIPHY);
        if (!query) {
          const saved = await invoke({ _: 'getSavedAnimations' });
          let items: TdValue[];
          try { items = ((saved.animations ?? []) as TdValue[]).slice(0, CATALOG_ITEMS).map(animation => row(catalogAnimation(animation))); }
          catch { invalid(CATALOG_GIF_SAVED); }
          return { items };
        }
        const option = await invoke({ _: 'getOption', name: 'animation_search_bot_username' });
        const handle = String(option?.value ?? '');
        if (option?._ !== 'optionValueString' || !handle) invalid(CATALOG_GIF_BOT);
        const bot = await invoke({ _: 'searchPublicChat', username: handle });
        if (bot.type?._ !== 'chatTypePrivate') invalid(CATALOG_GIF_CHAT);
        // `:50`: el bot se busca con el chat abierto como destino y el desplazamiento vacío, que es como Android
        // abre la primera página. El identificador de la consulta se guarda con cada resultado (`:51`).
        const found = await invoke({ _: 'getInlineQueryResults', bot_user_id: String(bot.type.user_id), chat_id: chat, query, offset: '' });
        let items: TdValue[];
        try {
          items = ((found.results ?? []) as TdValue[]).filter(entry => entry?._ === 'inlineQueryResultAnimation').slice(0, CATALOG_INLINE_ITEMS)
            .map(entry => row(catalogInlineResult(String(found.inline_query_id ?? ''), String(entry.id ?? ''), entry.animation)));
        } catch { invalid(CATALOG_GIF_SEARCH); }
        return { items };
      }
      invalid(CATALOG_SELECTOR);
    }
    case 'send.catalog': {
      // `NativeBridge.java:840`: la clave con `BridgePolicy.text(p,"key",80)` y la respuesta con `BridgePolicy.id`.
      // La mira la pone la sesión (`NativeCatalog.java:114`), y la lista de razones de `:115` cabe en una frase.
      const key = text(params.key, CATALOG_FIELDS.key);
      const selection = context.catalog?.get(key);
      const target = context.activeId();
      const raw = target ? await invoke({ _: 'getChat', chat_id: target }).catch(() => undefined) : undefined;
      const group = raw?.type?._ === 'chatTypeSupergroup'
        ? await invoke({ _: 'getSupergroup', supergroup_id: String(raw.type.supergroup_id) }).catch(() => undefined)
        : undefined;
      const account = context.selfId();
      const premium = account ? (await invoke({ _: 'getUser', user_id: account }).catch(() => undefined))?.is_premium === true : false;
      const problem = selectionProblem(selection, {
        // `TdSession.java:732`: `canSend()` empieza por `!ready() || selfId <= 0`, así que sin cuenta leída no hay
        // envío posible aunque el chat tenga todos sus permisos escritos.
        chat: target, topic: context.topicOf?.() ?? 0,
        canSend: !!account && chatSendsText(raw, group, context.secretOf?.(raw)), expressions: chatSendsExpressions(raw, group), premium,
      });
      if (problem || !selection) invalid(problem || CATALOG_STALE);
      // `:132`: `sendContent` si el catálogo produjo un contenido (`:1152-1158`) o `sendInline` si produjo una
      // pareja consulta-resultado (`:1197-1202`). El tema lo pone la sesión y el hilo solo cuenta en el chat
      // abierto, como en cualquier otra escritura (`TdSession.java:1156`, `:1200`).
      const reply = replyTo(params.reply);
      if (selection.query) {
        await invoke({ _: 'sendInlineQueryResultMessage', chat_id: target, topic_id: topicFor(context, target), reply_to: reply, options: null,
          query_id: selection.query, result_id: selection.result, hide_via_bot: false });
      } else {
        await invoke({ _: 'sendMessage', chat_id: target, topic_id: topicFor(context, target), reply_to: reply, options: sendOptions(params),
          input_message_content: selection.content });
      }
      // La selección no se borra al enviar: Android la deja viva hasta que la desplaza el tope de `mint:111`, así
      // que repetir la misma baldosa es volver a pedirla, no una segunda oportunidad de un vale caducado.
      await context.refreshHistory();
      await context.refreshChat(target);
      return true;
    }
    // ── Ronda DP · la familia de Mini Apps, leída en `NativeBridge.java:512-515` y `:5587` ──
    case 'apps.list': return builtInAppsJson();
    case 'apps.profile': {
      // `:513`: el identificador con `BridgePolicy.text(p,"app",20)`, la lista estática de `BuiltInApps.require` y
      // `findPublic` sobre el usuario escrito en ella. La tarjeta que se responde es la del chat que Telegram dio, y
      // del `dto.chat` entero el panel solo mira `photo` (`BetaPanels.tsx:21`); lo demás viaja por su nombre.
      const account = context.selfId();
      const app = builtInApp(text(params.app, BUILT_IN_FIELD, true));
      if (!app) invalid(BUILT_IN_UNKNOWN);
      const chat = await invoke({ _: 'searchPublicChat', username: app.username });
      if (context.selfId() !== account) invalid(APPS_ACCOUNT_CHANGED);
      const photo = chatPhotoMedia(chat);
      return { id: id(String(chat.id)), title: String(chat.title ?? ''), ...(photo ? { photo } : {}) };
    }
    case 'apps.chat':
    case 'apps.open': {
      // Las dos entran por `openApp` (`:514-515`) y comparten las tres guardas: la búsqueda pública, que el chat sea
      // privado (`:1212`) y que el bot esté disponible para esta cuenta o región (`:1215`). Lo que las separa es el
      // booleano `miniApp` del puente: `:1216` abre la conversación y `:1217-1219` lanza la Mini App.
      const account = context.selfId();
      const app = builtInApp(text(params.app, BUILT_IN_FIELD, true));
      if (!app) invalid(BUILT_IN_UNKNOWN);
      const chat = await invoke({ _: 'searchPublicChat', username: app.username });
      if (chat.type?._ !== 'chatTypePrivate') invalid(APPS_BOT_CHAT);
      const bot = id(String(chat.type.user_id));
      const user = await invoke({ _: 'getUser', user_id: bot });
      if (!botUsable(user)) invalid(APPS_BOT_UNAVAILABLE);
      if (context.selfId() !== account) invalid(APPS_ACCOUNT_CHANGED);
      if (method === 'apps.chat') { await context.openChat(id(String(chat.id))); return true; }
      // `:1217`: la aplicación principal se pide con la conversación a cero —no es del chat, es del bot— y sin
      // parámetro de arranque. `launchMiniApp` de Android mete el lanzamiento en `MiniAppLaunch`; aquí la dirección
      // sale hacia la pantalla, que la abre con el navegador (`App.tsx:446`, el mismo camino de `link.open`).
      const parameters = webAppParameters();
      if (hasMainWebApp(user)) {
        const main = await invoke({ _: 'getMainWebApp', chat_id: 0, bot_user_id: bot, start_parameter: '', parameters });
        const mainUrl = String(main.url?.url ?? '');
        if (!mainUrl) invalid(APPS_NO_URL);
        return { action: 'link', url: mainUrl };
      }
      // `:1219`: sin aplicación principal el botón del menú se lee del perfil público del bot, y la dirección del
      // botón se entrega a `openWebApp` con el chat encontrado, que es como Android la pasa (`:1219`).
      const menu = sideMenu(await invoke({ _: 'getUserFullInfo', user_id: bot }));
      if (!menu) invalid(APPS_NO_MAIN);
      const opened = await invoke({ _: 'openWebApp', chat_id: id(String(chat.id)), bot_user_id: bot, url: menu.url, parameters });
      const url = String(opened.url?.url ?? '');
      if (!url) invalid(APPS_NO_URL);
      return { action: 'link', url };
    }
    case 'bot.menu.open': {
      // `:5587` → `openBotMenu:5525-5563`. El chat lo pone la ventana abierta y tiene que seguir siendo el chat
      // privado del bot al volver de Telegram: Android lo comprueba antes de llamar (`:5527`) y otra vez dentro
      // (`:5546`), y aquí se repite igual porque entre las dos lecturas el usuario pudo cambiar de conversación.
      const account = context.selfId();
      const target = panelChat(context, params);
      const chat = await invoke({ _: 'getChat', chat_id: target });
      if (target !== context.activeId() || chat.type?._ !== 'chatTypePrivate') invalid(MENU_NOT_PRIVATE);
      const bot = id(String(chat.type.user_id));
      const user = await invoke({ _: 'getUser', user_id: bot });
      if (!botUsable(user)) invalid(MENU_BOT_UNAVAILABLE);
      const full = await invoke({ _: 'getUserFullInfo', user_id: bot });
      const menu = sideMenu(full);
      if (!menu && !hasMainWebApp(user)) invalid(MENU_NO_APP);
      if (context.selfId() !== account || context.activeId() !== target) invalid(MENU_CHANGED);
      // `:5551` deriva a `openLinkOrTelegram` lo que `TelegramLinks.normalize` reconoce —`tg://` o https en t.me,
      // telegram.me, telegram.dog (`TelegramLinks.java:11-29`)— y lanza como Mini App lo demás. En la web los dos
      // casos terminan en una pestaña, así que la dirección viaja igual; lo que no puede viajar es el aislamiento
      // del origen, que en Android lo pone el script de arranque del WebView (`:5530`).
      const parameters = webAppParameters();
      const opened = menu
        ? await invoke({ _: 'openWebApp', chat_id: target, bot_user_id: bot, url: menu.url, parameters })
        : await invoke({ _: 'getMainWebApp', chat_id: target, bot_user_id: bot, start_parameter: '', parameters });
      const url = String(opened.url?.url ?? '');
      if (!url || context.activeId() !== target) invalid(MENU_NO_LAUNCH);
      return { action: 'link', url };
    }
    // Las tres del cambio de número (`NativeBridge.java:1361-1377`, ronda DT), después de las de Mini Apps para no
    // mover ninguna línea afirmada por las rondas anteriores. Van por `webOperation` y no por el puente de sesión
    // como las cuatro de `auth.*`: aquí la cuenta ya está dentro y el paso no cambia —lo que cambia es el número—.
    case 'account.phone.change': {
      // `:1362-1366`: la cuenta del panel primero, la forma del campo después y el número, si puede serlo, al final.
      ownerGuard(context, params);
      const phone = phoneField(params.phone);
      if (!phone) invalid(PHONE_SHAPE);
      return phoneCodeInfo(await invoke(sendPhoneCodeQuery(phone)));
    }
    case 'account.phone.check': {
      // `:1368-1372`: `CheckPhoneNumberCode` contesta `Ok` y el puente fabrica `{verified:true}` sin mirar la
      // respuesta —lo que falla, falla por excepción—, así que el `verified` nunca sale `false`.
      ownerGuard(context, params);
      await invoke(checkPhoneCodeQuery(phoneCodeField(params.code)));
      return { verified: true };
    }
    case 'account.phone.resend': {
      // `:1373-1376`: el reenvío no lleva número ni código, solo el motivo, y `optBoolean` lee `false` cuando el
      // campo falta. Si Telegram no prometió un medio siguiente, el error lo dice TDLib y la pantalla lo repite.
      ownerGuard(context, params);
      return phoneCodeInfo(await invoke(resendPhoneCodeQuery(params.verificationFailed === true)));
    }
    // El emoji animado (`NativeBridge.java:396-408`, ronda DU): la fila y su chat se vuelven a leer contra Telegram
    // antes de tocar, y el clic se contesta en silencio. Android responde `ok(null)` a todo lo que salga mal —el 404
    // de `:408`, la cuenta que cambió, el chat que dejó de estar abierto—, así que la pantalla se queda con la
    // animación que ya tenía en vez de recibir un error que nadie le pidió mostrar.
    case 'message.emoji.play': {
      const target = chatId(context, params), message_id = messageId(params.id);
      const message = await invoke({ _: 'getMessage', chat_id: target, message_id });
      const properties = await invoke({ _: 'getMessageProperties', chat_id: target, message_id });
      const chat = await invoke({ _: 'getChat', chat_id: target });
      if (emojiPlayBlocked({ ...message, can_be_saved: properties.can_be_saved ?? message.can_be_saved }, chat)) invalid(EMOJI_NO_EFFECT);
      // `:405`: el sticker solo vale mientras la persona sigue mirando el chat del que tocó la carta.
      try {
        const sticker = await invoke(clickEmojiQuery(target, message_id));
        return context.activeId() !== target ? null : stickerMedia(sticker) ?? null;
      } catch { return null; }
    }
    // `NativeBridge.java:878`: `requireAccount()` y `session.cache.save(p)`. El candado de cuenta lo lleva el
    // propio puente (`ownerGuard`), así que aquí quedan la normalización de `TelegramCache.java:34-45`, el JSON
    // escrito en el directorio de la sesión y la forma ya guardada de vuelta —más el barrido que `:81` lanza.
    case 'storage.settings': return await cacheSave(context, invoke, params); case 'story.create.photo': case 'story.create.video': return await postStory(context, method, params, uploadOf);
    default: throw new TelegramGatewayError(400, `«${method}» no tiene integración web.`);
  }
}

/** `NativeBridge.reportChat`: un asistente abierto por vez, con el paso que Telegram pida guardado en el servidor. */
async function reportStepFlow(context: WebOperationContext, params: TdValue, messageMode: boolean): Promise<unknown> {
  accountOwner(context, params);
  const flows = context.reportFlows;
  if (!flows) invalid(REPORT_CLOSED);
  const owner = context.selfId();
  const token = params.token === undefined ? '' : inlineToken(params.token);
  if (!token) {
    if (reportFlowBusy(flows, owner)) invalid(REPORT_OPEN);
    const target = messageMode ? id(params.chatId) : id(params.id ?? context.activeId());
    if (messageMode && target !== context.activeId()) invalid(REPORT_CHAT_CHANGED);
    const ids = messageMode ? [messageId(params.id)] : [];
    const chat = await context.invoke({ _: 'getChat', chat_id: target });
    if (chat.type?._ === 'chatTypeSecret') invalid(REPORT_SECRET);
    if (ids.length) await reportChecked(context, target, ids);
    else if (chat.can_be_reported !== true) invalid(REPORT_NO_CHAT);
    const fresh = randomUUID();
    const flow = newReportFlow(owner, target, messageMode, ids);
    flows.set(fresh, flow);
    if (flows.size > REPORT_FLOWS) flows.delete(flows.keys().next().value as string);
    return reportConfirm(flow, fresh, String(chat.title ?? ''));
  }
  const flow = flows.get(token);
  if (!reportFlowLive(flow, owner)) invalid(REPORT_STALE);
  if (boolean(params.cancel, false)) {
    flows.delete(token);
    return false;
  }
  if (params.option !== undefined) {
    if (flow.pending !== 'options') invalid(REPORT_BAD_STEP);
    flow.option = flow.options[integer(params.option, 0, flow.options.length - 1)];
    flow.options = [];
  } else if (params.text !== undefined) {
    if (flow.pending !== 'text') invalid(REPORT_BAD_STEP);
    const details = text(params.text, REPORT_TEXT, true).trim();
    if (!details && !flow.optional) invalid(REPORT_NEED_TEXT);
    flow.details = details;
  } else if (params.messages !== undefined) {
    if (flow.pending !== 'messages') invalid(REPORT_BAD_STEP);
    // `ChatReportFlow.chooseMessages`: la lista se ofertó con lo cargado, y al aceptarla sigue teniendo que ser actual.
    if (context.activeId() !== flow.chat) {
      flows.delete(token);
      invalid(REPORT_HISTORY_MOVED);
    }
    const picked = reportPicked(flow.candidates, params.messages);
    await reportChecked(context, flow.chat, picked);
    flow.ids = picked;
    flow.candidates = [];
  } else if (params.confirm !== undefined) boolean(params.confirm);
  else invalid(REPORT_BAD_STEP);
  flow.pending = '';
  return await reportSend(context, flows, token, flow);
}

/** `ChatReportFlow.validateMessages`: cada mensaje, tal como lo ve Telegram en este instante. */
async function reportChecked(context: WebOperationContext, chat: string, ids: number[]): Promise<void> {
  for (const one of ids) {
    const properties = await context.invoke({ _: 'getMessageProperties', chat_id: chat, message_id: one });
    if (properties.can_report_chat !== true) invalid(REPORT_NO_MESSAGE);
  }
}

async function reportSend(context: WebOperationContext, flows: Map<string, WebReportFlow>, token: string, flow: WebReportFlow): Promise<unknown> {
  flow.steps += 1;
  if (flow.steps > REPORT_STEPS) {
    flows.delete(token);
    invalid(REPORT_MANY_STEPS);
  }
  const result = await context.invoke({ _: 'reportChat', chat_id: flow.chat, option_id: flow.option, message_ids: flow.ids, text: flow.details });
  flow.expiresAt = Date.now() + REPORT_FLOW_TTL;
  switch (reportKind(result)) {
    case 'done':
      flows.delete(token);
      return true;
    case 'options': {
      const step = sponsoredOptions(result);
      if (!step.options.length) invalid(REPORT_BAD_STEP);
      flow.options = step.ids;
      flow.pending = 'options';
      return reportOptionsStep(step, token);
    }
    case 'text': {
      const step = takeReportText(result);
      flow.option = step.option;
      flow.optional = step.optional;
      flow.pending = 'text';
      return reportTextStep(step.optional, token);
    }
    default: {
      if (context.activeId() !== flow.chat) {
        flows.delete(token);
        invalid(REPORT_HISTORY_MOVED);
      }
      const candidates = reportCandidates(context.history?.() ?? []);
      if (!candidates.length) {
        flows.delete(token);
        invalid(REPORT_NO_CANDIDATES);
      }
      flow.candidates = candidates;
      flow.pending = 'messages';
      return reportMessagesStep(candidates, token);
    }
  }
}

/** `session.bot(chat)` de Android: si el chat privado es un bot lo dice Telegram, no el visitante. */
async function chatIsBot(context: WebOperationContext, chat: TdValue): Promise<boolean> {
  if (chat.type?._ !== 'chatTypePrivate') return false;
  const user = await context.invoke({ _: 'getUser', user_id: id(String(chat.type.user_id)) }).catch(() => undefined);
  return user?.type?._ === 'userTypeBot';
}

/**
 * `NativeBridge.openTelegramLink` y `handleTelegramLink` (`NativeBridge.java:891-908`) llevados al puente. La
 * normalización, la forma del enlace y los techos los decide TDLib desde el servidor; la pantalla solo recibe el
 * `TelegramLinkResult` que ya sabe leer. Lo que Android resuelve con un `Dialogs` —la invitación y el `/start` de
 * un bot— se devuelve sin escribir y se vuelve a pedir con `confirmed`, el mismo camino de `DesktopInviteLinks`.
 */
async function telegramLink(context: WebOperationContext, params: TdValue): Promise<unknown> {
  const invoke = (query: TdValue) => context.invoke(query);
  const owner = context.selfId();
  if (!owner) invalid(LINK_STALE);
  // En Android la guarda va en cada callback porque el aviso llega tarde; aquí el retraso está entre `await`, pero
  // el riesgo es el mismo: un enlace empezado con una cuenta no debe escribir en la que se puso delante.
  const same = () => { if (context.selfId() !== owner) invalid(LINK_STALE); };
  const link = normalizeTelegramLink(params.url);
  if (!link) invalid(LINK_NOT_TELEGRAM);
  const confirmed = boolean(params.confirmed, false);
  const type = await invoke({ _: 'getInternalLinkType', link });
  same();
  switch (linkArm(type)) {
    case 'settings': return { action: 'settings' };
    case 'search': return { action: 'search' };
    case 'saved': {
      const chat = await invoke({ _: 'createPrivateChat', user_id: id(owner), force: false });
      same();
      const chatId = id(String(chat.id));
      await context.openChat(chatId);
      same();
      return { action: 'saved', chatId, title: String(chat.title ?? '') };
    }
    case 'chat': {
      // `handleTelegramLink:896`: un token de pago o un borrador adjunto no se tragan en silencio.
      if (String(type.unpaid_messages_token ?? '')) invalid(LINK_UNPAID);
      if (String(type.draft_text ?? '')) invalid(LINK_DRAFT);
      const handle = linkUsername(type.chat_username);
      if (!handle) invalid(LINK_BAD_USER);
      const chat = await invoke({ _: 'searchPublicChat', username: handle });
      same();
      const chatId = id(String(chat.id));
      await context.openChat(chatId);
      same();
      return { action: 'chat', chatId, title: String(chat.title ?? '') };
    }
    case 'message': {
      const url = normalizeTelegramLink(type.url);
      if (!url) invalid(LINK_BAD_MESSAGE);
      const info = await invoke({ _: 'getMessageLinkInfo', url });
      same();
      if (!info.chat_id) invalid(LINK_NO_MESSAGE);
      const chatId = id(String(info.chat_id));
      const row = await invoke({ _: 'getChat', chat_id: chatId });
      same();
      const target = info.message ? messageId(String(info.message.id)) : 0;
      await context.openChat(chatId, target || undefined);
      same();
      const title = String(row.title ?? '');
      // Android elige «message» cuando la fila llegó y «chat» cuando solo pudo resolver la conversación.
      return target ? { action: 'message', chatId, title, messageId: String(target) } : { action: 'chat', chatId, title };
    }
    case 'story': {
      const handle = linkUsername(type.story_poster_username);
      if (!handle) invalid(LINK_BAD_STORY);
      const storyId = integer(type.story_id, 1, Number.MAX_SAFE_INTEGER);
      const chat = await invoke({ _: 'searchPublicChat', username: handle });
      same();
      const chatId = id(String(chat.id));
      // `openStoryLink`: si Telegram no tiene esa historia, el error de TDLib es la respuesta; no se finge un abrir.
      await invoke({ _: 'getStory', story_poster_chat_id: chatId, story_id: storyId, only_local: false });
      same();
      await context.openChat(chatId);
      same();
      return { action: 'story', chatId, title: String(chat.title ?? ''), storyId };
    }
    case 'sticker': {
      const name = linkStickerName(type.sticker_set_name);
      if (!name) invalid(LINK_BAD_STICKER);
      const set = await invoke({ _: 'searchStickerSet', name, ignore_cache: false });
      same();
      // Android añade el pack tras un `Dialogs`; sin esa confirmación la web se queda en lo que ya es verdad.
      return { action: 'sticker', title: String(set.title ?? '') || name, installed: set.is_installed === true };
    }
    case 'boost': {
      const url = linkBoostUrl(type.url);
      if (!url) invalid(LINK_BAD_BOOST);
      const info = await invoke({ _: 'getChatBoostLinkInfo', url });
      same();
      if (!info.chat_id) invalid(LINK_NO_BOOST);
      const chatId = id(String(info.chat_id));
      const row = await invoke({ _: 'getChat', chat_id: chatId });
      same();
      if (row.type?._ !== 'chatTypeSupergroup') invalid(LINK_NOT_SUPER);
      await context.openChat(chatId);
      same();
      return { action: 'boost', chatId, title: linkLimit(row.title, LINK_BOOST_TITLE), channel: row.type.is_channel === true };
    }
    case 'bot': {
      const handle = linkUsername(type.bot_username);
      if (!handle) invalid(LINK_BAD_BOT);
      const chat = await invoke({ _: 'searchPublicChat', username: handle });
      same();
      if (chat.type?._ !== 'chatTypePrivate') invalid(LINK_NOT_BOT);
      const botId = id(String(chat.type.user_id));
      const user = await invoke({ _: 'getUser', user_id: botId });
      same();
      if (user.type?._ !== 'userTypeBot') invalid(LINK_NOT_BOT);
      const chatId = id(String(chat.id));
      const title = `${String(user.first_name ?? '')} ${String(user.last_name ?? '')}`.trim() || String(chat.title ?? '');
      const parameter = String(type.start_parameter ?? '');
      // `sendBotStartMessage` escribe en el chat: el cuadro de Android se convierte en el paso `confirmed`.
      if (!confirmed) return { action: 'bot_preview', title, parameter: parameter !== '' };
      await invoke({ _: 'sendBotStartMessage', bot_user_id: botId, chat_id: chatId, parameter });
      same();
      await context.openChat(chatId);
      same();
      return { action: 'bot', chatId, title };
    }
    case 'invite': {
      const invite = linkInvite(type.invite_link);
      if (!invite) invalid(LINK_UNSUPPORTED);
      const info = await invoke({ _: 'checkChatInviteLink', invite_link: invite });
      same();
      if (linkPaid(info)) invalid(LINK_PAID);
      if (!confirmed) return linkInvitePreview(info);
      const result = await invoke({ _: 'joinChatByInviteLink', invite_link: invite });
      same();
      const title = linkTitle(info.title, LINK_TITLE);
      const outcome = linkJoinOutcome(result);
      if (outcome.kind === 'joined') {
        const chatId = id(outcome.chat);
        const row = await invoke({ _: 'getChat', chat_id: chatId });
        same();
        await context.openChat(chatId);
        same();
        return { action: 'invite', chatId, title: String(row.title ?? '') || title };
      }
      if (outcome.kind === 'request') return { action: 'request_sent', title };
      if (outcome.kind === 'declined') return { action: 'join_declined', title };
      if (outcome.kind === 'guard') {
        // `openGuardBot`: si Telegram no deja abrir el chat del bot de seguridad, la respuesta dice que no se abrió.
        if (outcome.bot === '0') return { action: 'join_guard', title, opened: false };
        const opened = await invoke({ _: 'createPrivateChat', user_id: outcome.bot, force: false }).then(async chat => {
          if (context.selfId() !== owner) return false;
          await context.openChat(id(String(chat.id)));
          return true;
        }).catch(() => false);
        return { action: 'join_guard', title, opened };
      }
      invalid(LINK_UNKNOWN);
    }
    default: invalid(LINK_UNSUPPORTED);
  }
}

/** `AccountSafetyPolicy.owner`: el ajuste y la denuncia se leen de la cuenta que está delante, no de la anterior. */function accountOwner(context: WebOperationContext, params: TdValue): void {
  if (!context.selfId() || params.accountId === undefined || id(params.accountId) !== context.selfId()) invalid(SPONSORED_ACCOUNT);
}

/** `NativeBridge.sponsored`: el anuncio tiene que ser del chat abierto y seguir en la lista que dio TDLib. */
function sponsoredAd(context: WebOperationContext, params: TdValue): { chat: string; message: string; ad: TdValue } {
  const chat = id(params.chat ?? params.chatId);
  if (chat !== context.activeId()) invalid(SPONSORED_NOT_ACTIVE);
  const message = id(params.id);
  const ad = context.sponsoredAds?.get(message);
  if (!ad) invalid(SPONSORED_GONE);
  return { chat, message, ad };
}

/** `inlineBatch`: un lote sólo vale mientras la cuenta y el chat de la pantalla sigan siendo los mismos. */
function batchOf(context: WebOperationContext, token: string): WebInlineBatch {
  const batch = context.inlineBatches?.get(token);
  if (!batch || batch.owner !== context.selfId() || batch.origin !== context.activeId() || batch.expiresAt < Date.now()) {
    context.inlineBatches?.delete(token);
    invalid(INLINE_STALE);
  }
  return batch;
}

function selectionOf(context: WebOperationContext, token: string): WebInlineSelection {
  const selection = context.inlineSelections?.get(token);
  if (!selection || selection.owner !== context.selfId() || selection.origin !== context.activeId() || selection.expiresAt < Date.now()) {
    context.inlineSelections?.delete(token);
    invalid(SELECTION_STALE);
  }
  return selection;
}

/** La lista ya recortada, con las miniaturas anunciadas para que la ruta de medios las pueda servir. */
function inlinePage(context: WebOperationContext, token: string, batch: WebInlineBatch): TdValue {
  const { rows, media } = inlineResultsDto(batch.results);
  context.publishImages?.(media);
  return inlineBatchDto(token, batch, rows);
}

/**
 * `requestInlineResults` de Android: se consulta al bot por el chat de destino y la respuesta se guarda bajo un
 * token nuevo. TDLib no deja seguir una búsqueda que no se pidió desde aquí, así que el visitante no puede ni
 * inventarse los resultados ni elegir el identificador de la consulta.
 */
async function requestInline(
  context: WebOperationContext, origin: string, target: string, bot: string, botName: string,
  targetTitle: string, query: string, types?: TdValue,
): Promise<TdValue> {
  const chat = await context.invoke({ _: 'getChat', chat_id: target });
  if (chat.type?._ === 'chatTypeSecret') invalid('El chat de destino ya no está disponible para este botón.');
  if (types && !inlineTargetAllowed(chat.type, await chatIsBot(context, chat), types)) invalid('El bot no permite enviar resultados a este tipo de chat.');
  const values = await context.invoke({ _: 'getInlineQueryResults', bot_user_id: bot, chat_id: target, query, offset: '' });
  if (context.activeId() !== origin) invalid(INLINE_MOVED);
  const batch: WebInlineBatch = {
    owner: context.selfId(), origin, target, bot, types, botName, targetTitle: String(chat.title ?? targetTitle),
    query, queryId: '', next: '', expiresAt: 0, results: [],
  };
  appendResults(batch, values);
  const token = randomUUID();
  rememberInline(context.inlineBatches ??= new Map(), token, batch);
  return inlinePage(context, token, batch);
}

/**
 * `NativeBridge.startInlineQuery`: el bot que responde es el del mensaje, nunca el que nombre quien llama, y el
 * destino sólo puede ser el chat actual o uno elegido de la lista. Un enlace interno abre otro chat, y eso
 * requiere en Android un cuadro de confirmación que la web todavía no tiene: se niega con nombre.
 */
async function startInline(context: WebOperationContext, source: TdValue, type: TdValue, row: number, column: number): Promise<TdValue> {
  const origin = String(source.chat_id ?? '');
  const chat = await context.invoke({ _: 'getChat', chat_id: origin });
  if (chat.type?._ === 'chatTypeSecret') invalid('Inline mode no está disponible en chats secretos.');
  const via = Number(source.via_bot_user_id) || 0;
  const sender = source.sender_id?._ === 'messageSenderUser' ? Number(source.sender_id.user_id) || 0 : 0;
  const bot = via > 0 ? via : sender;
  if (!bot) invalid('Telegram no identificó el bot inline.');
  const botId = id(String(bot));
  const user = await context.invoke({ _: 'getUser', user_id: botId });
  if (user.type?._ !== 'userTypeBot' || String(user.restriction_info?.restriction_reason ?? '').trim()) {
    invalid('El bot inline no está disponible para esta cuenta o región.');
  }
  const query = String(type.query ?? '').slice(0, 256);
  const botName = await senderName(context, source.sender_id);
  const target = type.target_chat;
  if (target?._ === 'targetChatChosen') {
    if (!inlineHasTarget(target.types)) invalid('El bot no permite ningún tipo de chat compatible.');
    const selection: WebInlineSelection = {
      owner: context.selfId(), origin, message: String(source.id ?? ''), row, column, bot: botId,
      query, botName, types: target.types, expiresAt: Date.now() + INLINE_TTL,
    };
    const token = randomUUID();
    rememberInline(context.inlineSelections ??= new Map(), token, selection);
    return inlineSelectionDto(token, selection);
  }
  if (target?._ === 'targetChatInternalLink') invalid('Ese botón inline abre otro chat y la web todavía no puede confirmar ese destino.');
  if (target && target._ !== 'targetChatCurrent') invalid('Este destino interno no está disponible en la web.');
  return await requestInline(context, origin, origin, botId, botName, String(chat.title ?? ''), query);
}

/** `NativeBridge.java:2432` y `:2564`, con el almacén cifrado de `BotAccounts.java` detrás. */
function botStore(context: WebOperationContext): WebBotStore {
  if (!context.bots) invalid(BOT_NO_STORE);
  return context.bots();
}

/**
 * `NativeBridge.java:2620-2629`: el registro se lee, se comprueban cuenta, bot y conversación, y solo después
 * se sigue. En Android la cuenta puede cambiar mientras el hilo de almacenamiento trabaja; aquí la sesión es la
 * de la cookie y no cambia sola, pero la comprobación se queda, porque un brazo que va a escribir en la Bot API
 * tiene que saber que sigue hablando con quien empezó.
 */
async function storedBot(context: WebOperationContext, chat: string): Promise<TdValue> {
  const owner = context.selfId();
  const store = botStore(context);
  let record: TdValue | null = null;
  let readError = '';
  try {
    record = await store.read(owner);
  } catch {
    readError = BOT_UNREADABLE;
  }
  if (context.selfId() !== owner) invalid(BOT_ACCOUNT_CALL);
  if (!record) invalid(readError || BOT_NO_CONFIG);
  if (Number(record.botUserId) <= 0) invalid(BOT_STALE);
  if (context.activeId() !== chat) invalid(BOT_CHAT_MOVED);
  return record;
}

/** `:2542` y `:2553`: el miembro se pregunta con `getChatMember`, y no estar es un dato, no un error. */
async function botMember(context: WebOperationContext, chat: string, sender: string): Promise<TdValue | undefined> {
  return context.invoke({ _: 'getChatMember', chat_id: chat, member_id: { _: 'messageSenderUser', user_id: sender } }).catch(() => undefined);
}

/** `:2631-2636`: el viaje a api.telegram.org, con la cuenta comprobada al volver y el rechazo de Telegram entregado tal cual. */
async function botApi(context: WebOperationContext, token: string, method: string, payload: TdValue | null): Promise<TdValue | undefined> {
  if (!context.botCall) invalid(BOT_NO_NETWORK);
  const owner = context.selfId();
  const reply = await context.botCall(token, method, payload);
  if (context.selfId() !== owner) invalid(BOT_ACCOUNT_RETRY);
  if (reply.error) invalid(reply.error);
  return reply.result;
}

/**
 * `:2586`, `:2772` y `:2782`: el `target(params)` de `:363` juzgado por su tipo. Android lee su caché de chats y
 * contesta «Unknown chat» si no lo tiene; aquí el chat lo da la sesión —cache o Telegram— y un chat que no
 * aparece se responde con la misma negativa de la familia, que es la frase que la pantalla sabe mostrar.
 */
async function botSupergroup(context: WebOperationContext, target: string, negativa: string): Promise<TdValue> {
  const chat = await context.chatOf?.(target);
  if (chat?.type?._ !== 'chatTypeSupergroup') invalid(negativa);
  return chat;
}

/** `:2588` y `:2786`: `BridgePolicy.text(params,"text",4096)` (`BridgePolicy.java:61`) con la frase del puente. */
function botBody(value: unknown): string {
  if (typeof value !== 'string' || value.length > BOT_TEXT_LIMIT) invalid(BOT_TOO_LONG);
  return value;
}

/** `:1060-1078`: buscar a @BotFather, exigir que Telegram lo marque verificado y abrir su chat. */
async function openBotFather(context: WebOperationContext): Promise<string> {
  const chat = await context.invoke({ _: 'searchPublicChat', username: 'BotFather' });
  if (chat.type?._ !== 'chatTypePrivate') invalid(BOT_FATHER_NOT);
  const bot = String(chat.type.user_id ?? '');
  const user = await context.invoke({ _: 'getUser', user_id: bot });
  if (user.type?._ !== 'userTypeBot' || user.verification_status?.is_verified !== true) invalid(BOT_FATHER_VERIFY);
  await context.openChat(id(String(chat.id)));
  return 'chat';
}

/**
 * `:2564-2580`: forma del token, usuario de Telegram, nombre publicado, `getMe` de confirmación y escritura
 * cifrada, en ese orden y con su frase en cada paso. El token no vuelve a salir: lo que se responde es
 * `botRecordDto` de `:2437`, y si Telegram dice que el token es de otro bot no se guarda nada.
 */
async function botSave(context: WebOperationContext, params: TdValue): Promise<TdValue> {
  const owner = context.selfId();
  const botUserId = id(params.botUserId);
  const token = text(params.token, BOT_TOKEN_LIMIT, true).trim();
  if (!validToken(token)) invalid(BOT_BAD_FORMAT);
  const user = await context.invoke({ _: 'getUser', user_id: botUserId });
  if (user.type?._ !== 'userTypeBot') invalid(BOT_NOT_A_BOT);
  const handle = botUsername(user);
  if (!handle) invalid(BOT_NO_USERNAME);
  const name = `${user.first_name ?? ''} ${user.last_name ?? ''}`.trim().slice(0, BOT_NAME_LIMIT);
  const record: TdValue = { botUserId, username: handle, name: name || handle, token };
  if (!context.botCall) invalid(BOT_NO_NETWORK);
  const me = await context.botCall(token, 'getMe', null);
  if (context.selfId() !== owner) invalid(BOT_ACCOUNT_SAVED);
  if (me.error) invalid(me.error);
  if (!sameBot(me.result, botUserId, handle)) invalid(BOT_OTHER_TOKEN);
  try {
    await botStore(context).write(owner, record);
  } catch {
    invalid(BOT_CIPHER_FAILED);
  }
  if (context.selfId() !== owner) invalid(BOT_ACCOUNT_STORED);
  return botRecordDto(record);
}

/**
 * `:2522-2557`: las tres claves que la pantalla lee. `publish` exige token con forma, bot miembro con permiso
 * y el `getMe` que lo confirma; `configure` e `invite` salen de los derechos de la propia cuenta, y `invite`
 * solo se ofrece en canales (`:2540`). Android exige además que el chat siga siendo la conversación abierta y
 * que no haya un tema de foro activo (`:2524`, re-medido en `:2536` y en `canCheckBotInChat` `:2558-2559`): la cuenta
 * y la conversación las mide este puente, el tema llega en `topicId` y el `getMe` viaja con cuerpo vacío (`:2547`).
 */
async function botPublishAvailable(context: WebOperationContext, params: TdValue): Promise<TdValue> {
  const target = panelChat(context, params);
  const chat = await context.chatOf?.(target);
  const none = { publish: false, configure: false, invite: false };
  if (chat?.type?._ !== 'chatTypeSupergroup' || context.activeId() !== target || integer(params.topicId, 0, 2147483647, 0)) return none;
  const owner = context.selfId();
  const channel = chat.type.is_channel === true;
  const live = () => context.selfId() === owner && context.activeId() === target;
  let record: TdValue | null = null;
  try {
    record = await botStore(context).read(owner);
  } catch {
    record = null;
  }
  const token = typeof record?.token === 'string' ? record.token : '';
  const bot = validToken(token) ? Number(record?.botUserId) || 0 : 0;
  const mine = await botMember(context, target, owner);
  const configure = canRestrictMembers(mine) || canPromoteMembers(mine);
  const invite = channel && canInviteMembers(mine);
  if (bot <= 0 || !live()) return { publish: false, configure, invite };
  const member = await botMember(context, target, String(bot));
  if (!live() || botPublishProblem(member?.status, channel)) return { publish: false, configure, invite };
  if (!context.botCall) return { publish: false, configure, invite };
  const me = await context.botCall(token, 'getMe', {});
  const valid = !!me && !me.error && !!me.result && Number(me.result.id) === bot;
  return { publish: valid && live(), configure, invite };
}

/** `:2771-2778`: las veinte últimas filas de texto del bot, leídas con `searchChatMessages` y su remitente. */
async function botPosts(context: WebOperationContext, params: TdValue): Promise<TdValue[]> {
  const target = panelChat(context, params);
  await botSupergroup(context, target, BOT_POSTS_SUPER);
  const stored = await storedBot(context, target);
  const bot = String(stored.botUserId);
  const found = await context.invoke({
    _: 'searchChatMessages', chat_id: target, query: '', sender_id: { _: 'messageSenderUser', user_id: bot },
    from_message_id: 0, offset: 0, limit: BOT_POSTS_PAGE, filter: { _: 'searchMessagesFilterEmpty' }, topic_id: null,
  });
  return (found.messages ?? []).filter((item: TdValue) => item)
    .map((item: TdValue) => botPostRow(item, bot, fromTdEntities(item.content?.text)))
    .filter((row: TdValue | null): row is TdValue => !!row);
}

/** `:2585-2598`: la publicación firma con el bot, no con la cuenta, y Telegram la sirve como mensaje normal suyo. El tema de foro se rechaza con la frase de `:2587`, antes de leer el texto. */
async function botPublish(context: WebOperationContext, params: TdValue): Promise<TdValue> {
  const target = panelChat(context, params);
  const chat = await botSupergroup(context, target, BOT_NOT_SUPER);
  const channel = chat.type.is_channel === true; if (integer(params.topicId, 0, 2147483647, 0)) invalid(BOT_TOPIC);
  const body = botBody(params.text);
  if (!body.trim()) invalid(BOT_EMPTY);
  const silent = boolean(params.silent, false), preview = boolean(params.preview, true);
  let payload: TdValue;
  try {
    payload = botTextPayload(target, 0, body, params.entities, silent, preview, false);
  } catch (error) {
    invalid(error instanceof TelegramGatewayError && error.message ? error.message : BOT_PUBLISH_PREP);
  }
  const stored = await storedBot(context, target);
  const bot = String(stored.botUserId);
  const member = await botMember(context, target, bot);
  if (!liveBot(context, target)) invalid(BOT_PUBLISH_MOVED);
  const problem = botPublishProblem(member?.status, channel);
  if (problem) invalid(problem);
  const sent = await botApi(context, String(stored.token ?? ''), 'sendMessage', payload);
  return { messageId: String(sent?.message_id ?? 0), username: String(stored.username ?? '') };
}

/** `:2558-2559`: cuenta viva y misma conversación abierta. El tema de foro lo juzga ya la línea de arriba, y el `params` no se mueve dentro de una llamada. */
function liveBot(context: WebOperationContext, chat: string): boolean {
  return !!context.selfId() && context.activeId() === chat;
}

/**
 * `:2781-2807`: las cuatro acciones sobre una publicación del bot, con la autoría decidida por Telegram
 * (`GetMessage`, `:2798`) y el permiso de administrador vuelto a comprobar (`:2803`). El borrado, que en
 * Android se pregunta en un `Dialogs` (`:2805`), aquí se confirma en la tarjeta antes de llamar: por eso el
 * brazo devuelve `true` y no los dos estados que el nativo puede devolver.
 */
async function botMessageAction(context: WebOperationContext, params: TdValue, kind: string): Promise<boolean> {
  const target = panelChat(context, params);
  const chat = await botSupergroup(context, target, BOT_ACTION_SUPER);
  const channel = chat.type.is_channel === true;
  const messageRow = (() => {
    try {
      return id(params.messageId);
    } catch {
      invalid(BOT_PICK);
    }
  })();
  if (Number(messageRow) <= 0) invalid(BOT_PICK);
  let body = '', preview = true, silent = false;
  if (kind === 'editar') {
    body = botBody(params.text);
    preview = boolean(params.preview, true);
    if (!body.trim()) invalid(BOT_EDIT_EMPTY);
  }
  if (kind === 'fijar') silent = boolean(params.silent, false);
  let method = '', payload: TdValue;
  try {
    if (kind === 'editar') {
      method = 'editMessageText';
      payload = botTextPayload(target, Number(messageRow), body, params.entities, false, preview, true);
    } else if (kind === 'borrar') {
      method = 'deleteMessage';
      payload = { chat_id: target, message_id: Number(messageRow) };
    } else if (kind === 'fijar') {
      method = 'pinChatMessage';
      payload = { chat_id: target, message_id: Number(messageRow) };
      if (silent) payload.disable_notification = true;
    } else {
      method = 'unpinChatMessage';
      payload = { chat_id: target, message_id: Number(messageRow) };
    }
  } catch (error) {
    invalid(error instanceof TelegramGatewayError && error.message ? error.message : BOT_ACTION_PREP);
  }
  const stored = await storedBot(context, target);
  const bot = String(stored.botUserId);
  const message = await context.invoke({ _: 'getMessage', chat_id: target, message_id: Number(messageRow) });
  if (message.sender_id?._ !== 'messageSenderUser' || String(message.sender_id.user_id) !== bot || message.is_outgoing) {
    invalid(BOT_AUTHOR);
  }
  if (message.self_destruct_type || message.ephemeral_content) invalid(BOT_SELF_DESTRUCT);
  if (kind === 'editar' && message.content?._ !== 'messageText') invalid(BOT_TEXT_ONLY);
  const member = await botMember(context, target, bot);
  const problem = botPublishProblem(member?.status, channel);
  if (problem) invalid(problem);
  if (kind === 'borrar' && (context.activeId() !== target || !context.selfId())) invalid(BOT_DELETE_MOVED);
  await botApi(context, String(stored.token ?? ''), method, payload);
  return true;
}

/**
 * Las guardas que Android mira antes de construir el contenido (`NativeBridge.java:5068-5072`): la nota de voz
 * y el videomensaje tienen su frase, el GIF pide «otros mensajes» y la foto o el documento se quedan con el
 * error de TDLib, porque allí Android lanza su excepción sin texto. Los permisos se leen del chat de la sesión,
 * nunca de lo que el navegador declara, y `permissions == null` significa «Telegram aún no los trajo», que es
 * exactamente el caso en el que Java deja pasar el envío.
 */
async function noteGuard(context: WebOperationContext, target: string, upload: WebUpload): Promise<void> {
  const denied = upload.kind === 'voiceNote' ? VOICE_DENIED : upload.kind === 'videoNote' ? VIDEO_NOTE_DENIED : upload.kind === 'animation' ? GIF_DENIED : '';
  if (!denied) return;
  const field = upload.kind === 'voiceNote' ? 'can_send_voice_notes' : upload.kind === 'videoNote' ? 'can_send_video_notes' : 'can_send_other_messages';
  const permissions = (await context.chatOf?.(target))?.permissions as TdValue | undefined;
  if (permissions && permissions[field] !== true) invalid(denied);
}

/**
 * `session.senderName` de `TdSession.java:1310-1316`, con sus cuatro salidas. No es `senderName` de arriba, que
 * devuelve cadena vacía cuando la persona no llegó: el registro de actividad de Android nombra al autor siempre, y
 * lo nombra por lo que falta («Usuario de Telegram», «Conversación») antes que dejar la fila sin título.
 */
async function adminActor(context: WebOperationContext, sender: TdValue | undefined): Promise<string> {
  if (sender?._ === 'messageSenderUser') {
    if (String(sender.user_id) === context.selfId()) return ADMIN_SELF;
    const user = await context.invoke({ _: 'getUser', user_id: String(sender.user_id) }).catch(() => undefined);
    return user ? nameOf(user) : ADMIN_NO_USER;
  }
  if (sender?._ === 'messageSenderChat') {
    const chat = await context.invoke({ _: 'getChat', chat_id: String(sender.chat_id) }).catch(() => undefined);
    return String(chat?.title ?? '') || ADMIN_NO_CHAT;
  }
  return ADMIN_NO_SENDER;
}


/** `TelegramCache.java:64`: la política vive junto a la sesión; sin archivo de sesión no hay nada que guardar. */
const CACHE_NO_STORE = 'Este cliente no puede guardar la configuración de caché.';
function cacheOf(context: WebOperationContext): WebCacheStore {
  const store = context.cachePolicy?.();
  if (!store) invalid(CACHE_NO_STORE);
  return store;
}

/**
 * `NativeBridge.java:4974`: `getStorageStatisticsFast` proyectado con las seis claves de `storageDto` (`:4979`)
 * y la política de la cuenta pegada (`TelegramCache.java:74`). La frase del `catch` de `:4974` es la única salida
 * del puente y cubre allí un `JSONObject.put` que aquí no existe: se queda afirmada y la prueba la ejercita por el
 * camino de TDLib, que es el de verdad.
 */
async function cacheStatus(context: WebOperationContext, invoke: (query: TdValue) => Promise<TdValue>): Promise<TdValue> {
  const fast = await invoke({ _: 'getStorageStatisticsFast' }).catch(() => invalid(CACHE_STORAGE_GONE));
  return { ...storageDto(fast), policy: await cacheOf(context).settings() };
}

/**
 * `TelegramCache.java:192-228`, con el candado de `:193` delante de todo. Android pide treinta chats
 * (`:196`) y saca la fila solo si el chat está en su caché y su tipo tiene retención (`:222`); aquí la lista de
 * títulos la trae el puente chat a chat por `chatOf`, que es lo equivalente a aquel `session.chat`. La negativa
 * de `:200` —«No se pudo preparar el detalle de almacenamiento.»— envuelve una construcción de `JSONObject`
 * que en JavaScript no tiene rama: queda afirmada como constante y sin uso.
 */
async function cacheDetails(context: WebOperationContext, invoke: (query: TdValue) => Promise<TdValue>): Promise<TdValue> {
  const store = cacheOf(context);
  const refusal = store.refuse(false);
  if (refusal) invalid(refusal);
  const stats = await store.run(() => invoke({ _: 'getStorageStatistics', chat_limit: CACHE_DETAILS_LIMIT }));
  const pesos = new Map<string, string>();
  for (const item of Array.isArray(stats?.by_chat) ? stats.by_chat : []) {
    const chatId = String(item?.chat_id ?? '0');
    if (chatId === '0' || pesos.has(chatId)) continue;
    const chat = await context.chatOf?.(chatId);
    if (chat && cacheChatKind(chat.type)) pesos.set(chatId, String(chat.title ?? ''));
  }
  return cacheBreakdown(stats, pesos);
}

/**
 * `NativeBridge.java:4980-4989` sobre `TelegramCache.java:165-190`: tres parámetros leídos como los lee el
 * puente —el plazo solo si viene, la categoría con su techo de diez y el chat con la forma de un
 * identificador—, la conversación desconocida o sin retención negada con la frase de `:170`, y la consulta
 * armada por `CachePolicy.optimize:43-55` con los dos brazos de `:175-177`: por edad si hay plazo, por
 * tamaño cero si la limpieza es de todo. `:4987` es la frase de su construcción de objeto, sin rama aquí.
 */
async function cacheClear(context: WebOperationContext, invoke: (query: TdValue) => Promise<TdValue>, params: TdValue): Promise<TdValue> {
  const store = cacheOf(context);
  const refusal = store.refuse(true);
  if (refusal) invalid(refusal);
  const days = params.days === undefined ? 0 : storageDays(params.days);
  const category = params.category === undefined ? 'all' : text(params.category, 10);
  const chatId = params.chatId === undefined ? 0 : Number(id(params.chatId));
  if (chatId) {
    const chat = await context.chatOf?.(String(chatId));
    if (!chat || !cacheChatKind(chat.type)) invalid(CACHE_CHAT_UNCLEANABLE);
  }
  // Los dos brazos de `:175-177`, con la categoría ya filtrada por `CachePolicy.optimize:49-53`: sin plazo se
  // barre todo lo de la selección, con él solo lo más viejo de ese número de días.
  const query = cacheSweepQuery(days, category, chatId);
  if (!query) invalid(CACHE_BAD_CATEGORY);
  const result = await store.run(() => invoke(query));
  return { size: Number(result?.size ?? 0), count: Number(result?.count ?? 0), days };
}

/**
 * `NativeBridge.java:878` sobre `TelegramCache.java:76-83`: la política llega como la escribió la pantalla, se
 * normaliza campo por campo y se devuelve la forma ya guardada —que es la que `BatchPanels.tsx:279` vuelve a
 * meter en su estado. El `schedule(3500)` de `:81` lanza el mantenimiento de `:98-138`; aquí arranca con la
 * respuesta ya fuera, porque el puente responde en cuanto escribe el archivo y el barrido puede tardar.
 */
async function cacheSave(context: WebOperationContext, invoke: (query: TdValue) => Promise<TdValue>, params: TdValue): Promise<WebCachePolicy> {
  const policy = await cacheOf(context).save(params);
  void cacheMaintain(context, invoke, policy).catch(() => undefined);
  return policy;
}

/**
 * `TelegramCache.java:98-155` sin su reloj: los barridos que siguen a un cambio de política. Si los tres plazos
 * son el mismo, una sola pasada sin lista de chats (`:121-123`); si no, el recuento de `:125` se parte por
 * retención (`:127-134`) y cada cubo vale su propia pasada. Después, el techo de la lista (`:146-153`) se
 * comprueba contra `getStorageStatisticsFast` y solo se barre cuando lo bajado pesa más que él. El `INTERVAL`
 * de `:19` no viaja —la sesión web no tiene planificador en segundo plano— y el registro de cuándo se barrió
 * por última vez (`:102` y `:114`) tampoco: sin reloj no hay nada que anotar.
 */
async function cacheMaintain(context: WebOperationContext, invoke: (query: TdValue) => Promise<TdValue>, policy: WebCachePolicy): Promise<void> {
  const store = cacheOf(context), active = context.activeId();
  await store.run(async () => {
    const retained = new Set([...policy.keepChats, ...(active ? [active] : [])]);
    const operations: TdValue[] = [];
    if (cacheRetentionsTied(policy)) { const sweep = cacheUniformSweep(policy, active); if (sweep) operations.push(sweep); } else {
      const stats = await invoke({ _: 'getStorageStatistics', chat_limit: CACHE_CHAT_SCAN_LIMIT });
      const kinds = new Map<string, string | undefined>();
      for (const item of Array.isArray(stats?.by_chat) ? stats.by_chat : []) {
        const chatId = String(item?.chat_id ?? '0');
        if (chatId === '0' || retained.has(chatId) || kinds.has(chatId)) continue;
        kinds.set(chatId, cacheChatKind((await context.chatOf?.(chatId))?.type));
      }
      for (const [days, chats] of cacheBuckets(stats, policy, kinds, retained)) {
        const sweep = cacheAgeSweep(days, chats.map(Number), []);
        if (sweep) operations.push(sweep);
      }
    }
    for (const operation of operations) await invoke(operation).catch(() => undefined);
    if (!policy.maxGiB) return;
    const fast = await invoke({ _: 'getStorageStatisticsFast' }).catch(() => undefined);
    if (Number(fast?.files_size ?? 0) <= policy.maxGiB * CACHE_GIB) return;
    const quota = cacheQuotaSweep(policy.maxGiB, Number(active || 0));
    if (quota) await invoke(quota).catch(() => undefined);
  });
}

/**
 * `NativeBridge.java:3058-3062` sobre el `target(params)` de `:363`: sin `id` la cartera es la de la cuenta, con
 * `id` tiene que ser un canal y el chat lo presta la sesión. Android lee su caché y dice «Unknown chat» si no
 * está; aquí `chatOf` también pregunta a Telegram, así que la negativa solo cae sobre un chat que no existe.
 */
async function starOwner(context: WebOperationContext, params: TdValue): Promise<TdValue> {
  const asked = params.id === undefined ? '' : id(params.id);
  const chat = asked ? await context.chatOf?.(asked) : undefined;
  if (asked && !chat) invalid(STAR_NO_TARGET);
  return starOwnerInput(context.selfId(), asked, chat);
}

/**
 * `NativeBridge.java:3095-3102`: `EditStarSubscription` con el valor nuevo de `is_canceled`. El `Dialogs` de
 * Android —título, mensaje y «La cuenta cambió. No se canceló la suscripción.» de `:3097`— vive en la pantalla
 * (`StarsPanels.tsx:84`) porque en la web no hay ventana nativa que abrir entre la orden y la escritura, y por el
 * mismo motivo sobra la guarda de identidad: entre recibir la orden y mandar el `editStarSubscription` no hay
 * ninguna espera en la que el puente pueda haber cambiado de cuenta.
 */
async function starSubscriptionEdit(invoke: (query: TdValue) => Promise<TdValue>, params: TdValue, canceled: boolean): Promise<boolean> {
  await invoke({ _: 'editStarSubscription', subscription_id: starSubscriptionId(params.id), is_canceled: canceled });
  return true;
}

/**
 * `prepareStarsPayment` (`NativeBridge.java:2934-2967`). El mensaje se lee del chat abierto porque eso es
 * `message(params)` de su `:364`: la factura que se compra es la que la persona está mirando, y el id suelto que
 * manda la pantalla (`App.tsx:413`) no significa nada sin su conversación. Android lo saca de su cache de mensajes;
 * aquí lo da TDLib dentro de la misma orden, y si el id no vive en el chat abierto cae en el mismo «Unknown
 * message» de `:364`. El vale sale hacia `pendingStars` con el dueño, el plazo de dos minutos de `:117` y las cadenas
 * ya recortadas por `NativeSnapshot.limit`, igual que `:2964`.
 */
async function prepareStarsPayment(context: WebOperationContext, params: TdValue): Promise<TdValue> {
  const chat = context.activeId();
  const at = messageId(params.id);
  const source = chat ? await context.invoke({ _: 'getMessage', chat_id: chat, message_id: at }).catch(() => undefined) : undefined;
  if (!source || String(source.chat_id ?? '') !== chat) invalid(STAR_PAY_NO_MESSAGE);
  const content = source.content as TdValue | undefined;
  const paid = content?._ === 'messagePaidMedia' ? content : undefined;
  const invoice = !paid && content?._ === 'messageInvoice' ? content : undefined;
  if (!paid && !invoice) invalid(STAR_PAY_NO_PRODUCT);
  // `:2939`, entero: la tarjeta exige tokenizar con el proveedor, y `STORE_PURCHASE_UNAVAILABLE` (`StarsPolicy.java:14`)
  // es la otra mitad de la misma negativa. Ninguna de las dos se recorta en el camino hacia la pantalla.
  if (invoice && (invoice.currency !== 'XTR' || invoice.need_shipping_address === true || Number(invoice.receipt_message_id) !== 0)) invalid(STAR_PAY_CARD_UNAVAILABLE);
  if (paid && starPurchaseDone(content)) invalid(STAR_PAY_ALREADY);
  const form = await context.invoke({ _: 'getPaymentForm', input_invoice: { _: 'inputInvoiceMessage', chat_id: chat, message_id: at } });
  const type = (form.type ?? {}) as TdValue;
  let amount = 0; let subscription = false; let period = 0;
  if (type._ === 'paymentFormTypeStars') amount = Number(type.star_count) || 0;
  else if (type._ === 'paymentFormTypeStarSubscription') {
    const pricing = type.pricing as TdValue | undefined;
    if (!pricing || Number(pricing.star_count) <= 0) invalid(STAR_PAY_BAD_PLAN);
    amount = Number(pricing?.star_count); subscription = true; period = Number(pricing?.period) || 0;
  } else invalid(STAR_PAY_NO_STARS);
  if (amount <= 0) invalid(STAR_PAY_BAD_FORM);
  // `:2954-2962`: el contenido de pago toma el título del formulario o el suyo de relleno y la descripción del
  // propio mensaje; la factura toma el título del formulario, si no el de la factura y si no «Producto de Telegram».
  const product = form.product_info as TdValue | undefined;
  const title = starLimit((paid ? String(product?.title ?? '') : String(product?.title ?? '') || String((invoice?.product_info as TdValue | undefined)?.title ?? '')) || (paid ? STAR_PAY_PAID_FALLBACK : STAR_PAY_INVOICE_FALLBACK), STAR_TITLE_MAX);
  const description = starLimit(paid ? String((paid.caption as TdValue | undefined)?.text ?? '') : String((product?.description as TdValue | undefined)?.text ?? ''), STAR_PAY_TEXT_MAX);
  const seller = starLimit(await senderName(context, source.sender_id), 80);
  const test = paid ? false : invoice?.is_test === true;
  const token = randomUUID(); /** `UUID.randomUUID()` de `:2963`: un vale opaco, no un identificador de Telegram. */
  const pending = context.pendingStars ?? new Map<string, WebPendingStarPayment>();
  context.pendingStars = pending;
  pending.set(token, { owner: context.selfId(), chatId: chat, messageId: String(source.id ?? at), formId: String(form.id ?? ''), amount, expiresAt: Date.now() + STAR_PAY_TTL, title, description, seller, test, subscription, period });
  while (pending.size > STAR_PAY_MAX) pending.delete(pending.keys().next().value as string); /** `:2965`: doce facturas y la decimotercera desaloja la más antigua. */
  // El saldo es el que la sesión oyó (`StarsPolicy.java:42` a través de `wallet()`), no una consulta nueva, y por eso
  // la pantalla puede avisar de «supera tu saldo» sin haber tocado Telegram.
  return { token, title, description, amount, seller, test, subscription, period, balance: context.wallet?.().stars ?? 0 };
}

/**
 * `confirmStarsPayment` (`NativeBridge.java:2980-3022`). En Android el método abre la ventana y el cobro sale del
 * clic de su botón positivo (`:3013`); aquí la ventana la monta la pantalla (`App.tsx:413`, que ya pinta título,
 * vendedor, importe, saldo y plazo) y esta orden es exactamente ese clic. Viajan las dos revalidaciones con las que
 * Android protege la escritura —la del vale en `:2987-2992` y la del momento del pulsado en `:3004-3009`—, y no
 * viaja la bandera `confirmingStarsPayment` de `:2979` ni su frase de `:2985`: sin ventana nativa no hay dos
 * diálogos apilados, y lo que impide el doble cargo es que el vale se consume al leerse (`:2986`). La segunda revalidación de su clic, la de `:3004`, tampoco trae su cadena —«La cuenta, conversación o compra cambió. No se envió el pago.»— porque en la web no hay espera entre las dos: el `confirm` es a la vez la lectura y el pulsado, así que las seis condiciones se comprueban de una y la frase que se muestra es la de `:2992`.
 */
async function confirmStarsPayment(context: WebOperationContext, params: TdValue): Promise<boolean> {
  const token = starToken(params.token);
  if (token === null) invalid(STAR_PAY_BAD_TOKEN);
  const payment = context.pendingStars?.get(token);
  context.pendingStars?.delete(token); /** `:2986`: `remove`, sea cual sea el resultado de lo que sigue. */
  if (!payment || payment.owner !== context.selfId() || payment.expiresAt < Date.now()) invalid(STAR_PAY_EXPIRED);
  const at = Number(payment.messageId);
  const current = await context.invoke({ _: 'getMessage', chat_id: payment.chatId, message_id: at }).catch(() => undefined);
  if (context.activeId() !== payment.chatId || !current || starPurchaseDone(current.content)) invalid(STAR_PAY_CHANGED);
  const result = await context.invoke({
    _: 'sendPaymentForm', input_invoice: { _: 'inputInvoiceMessage', chat_id: payment.chatId, message_id: at },
    payment_form_id: Number(payment.formId), order_info_id: '', shipping_option_id: '', credentials: null, tip_amount: 0,
  });
  // `:3015`, otra vez con la respuesta en la mano: si la cuenta cambió mientras Telegram cobraba, nadie puede dar el
  // pago por bueno sin mirar la factura. El `schedule()` de `:3016` no viaja porque aquí la conversación la refresca
  // el aviso de TDLib (`updateMessage`) y el saldo otro aviso (`TdSession.java:499-500`), no un pedido del puente.
  if (payment.owner !== context.selfId()) invalid(STAR_PAY_SWITCHED);
  if (result.success !== true) invalid(STAR_PAY_REJECTED);
  return true;
}

/**
 * `cancelStarsPayment` (`NativeBridge.java:3023`): retira el vale y responde `true` incluso si el token no estaba en
 * el mapa, porque Android ignora lo que devolvió `remove`; el `false` es solo para el texto que no pasa la medida de
 * `BridgePolicy.java:61` y cae en su `catch`.
 */
function cancelStarsPayment(context: WebOperationContext, params: TdValue): boolean {
  const token = starToken(params.token);
  if (token === null) return false;
  context.pendingStars?.delete(token);
  return true;
}

/**
 * Ronda DZ: `NativeBridge.java:511`, la puerta del chat secreto, que delega entera en `TdSession.createSecret:729`.
 * Son dos lecturas y una escritura: `findPublic` —la misma `searchPublicChat` de `chat.find`, con su `username()` de
 * treinta y tres, para que un `@usuario` mal formado se rechace igual se pida por chat o por clave—, `GetUser` y
 * `CreateNewSecretChat`. Las dos negativas del camino son literales de `:729` y caen antes de escribir nada, y el
 * `session.open(chat.id)` de `:511` es `openChat`: el `chats.put` del `createSecret` lo hace la sesión al proyectar
 * la fila, así que el brazo no toca el cache ni devuelve un identificador que la pantalla pudiera reutilizar.
 */
async function createSecretChat(context: WebOperationContext, params: TdValue): Promise<boolean> {
  const found = await context.invoke({ _: 'searchPublicChat', username: username(params.username) });
  if (found?.type?._ !== 'chatTypePrivate' || String(found.type.user_id) === String(context.selfId())) invalid(SECRET_NOT_PERSON);
  const userId = String(found.type.user_id);
  const user = await context.invoke({ _: 'getUser', user_id: userId });
  if (user?.type?._ !== 'userTypeRegular') invalid(SECRET_NOT_HUMAN);
  const chat = await context.invoke({ _: 'createNewSecretChat', user_id: userId });
  await context.openChat(id(String(chat.id)));
  return true;
}

/**
 * Ronda EN: las dos Mini Apps del teclado de un bot, `NativeBridge.java:1189-1196`. Android las monta en su
 * `MiniAppActivity` (`:1223-1225`), un `WebView` con `WebAppInterface` para que el bot devuelva datos a la
 * conversación, y la web no puede hospedar la página de otro origen dentro de la suya: la CSP de `index.html`
 * cierra `frame-src`. Lo que hace con la dirección es lo que ya hace con la de `apps.open` y con el botón de URL
 * de este teclado —`BotKeyboard.tsx:23` la entrega a `link.open`, que es quien la abre—, así que el navegador la
 * muestra aparte. Se queda en Android el puente `webAppSendData`: el bot recibe sus parámetros de arranque, que
 * son los de `webAppParameters()`, pero no el botón pulsado dentro de la app. Las guardas son las del puente y
 * caen todas antes de escribir nada en la conversación.
 */
async function inlineMiniApp(context: WebOperationContext, invoke: (query: TdValue) => Promise<TdValue>, source: TdValue, button: TdValue, target: string): Promise<{ url: string }> {
  // `:1190`: sin chat cargado, o en chat secreto, la Mini App no se abre.
  const chat = await context.chatOf?.(target);
  if (!chat || chat.type?._ === 'chatTypeSecret') invalid(MINI_APP_SECRET);
  const opened = await invoke({
    _: 'openWebApp', chat_id: target, bot_user_id: await miniAppBot(invoke, source, MINI_APP_BOT), url: String(button.url ?? ''),
    topic_id: source.topic_id?._ === 'messageTopicForum' ? source.topic_id : null, parameters: webAppParameters(),
  });
  return { url: miniAppUrl(opened) };
}

/** `:1195-1196`: el botón de respuestas usa `getWebAppUrl`, que no lleva chat ni tema y niega con su propia frase. */
async function keyboardMiniApp(context: WebOperationContext, invoke: (query: TdValue) => Promise<TdValue>, source: TdValue, button: TdValue, target: string): Promise<{ url: string }> {
  const chat = await context.chatOf?.(target);
  if (!chat || chat.type?._ === 'chatTypeSecret') invalid(MINI_APP_NO_CHAT);
  const opened = await invoke({ _: 'getWebAppUrl', bot_user_id: await miniAppBot(invoke, source, MINI_APP_NO_CHAT), url: String(button.url ?? ''), parameters: webAppParameters() });
  return { url: miniAppUrl(opened) };
}

/** `:1192-1193` y `:1196`: el autor del botón tiene que seguir siendo un usuario, y ese usuario tiene que ser un bot. */
async function miniAppBot(invoke: (query: TdValue) => Promise<TdValue>, source: TdValue, problem: string): Promise<string> {
  const bot = String(source.sender_id?._ === 'messageSenderUser' ? source.sender_id.user_id ?? '' : '');
  if (!bot || bot === '0') invalid(problem);
  if ((await invoke({ _: 'getUser', user_id: bot }))?.type?._ !== 'userTypeBot') invalid(MINI_APP_NOT_BOT);
  return bot;
}

/** Las dos formas de la respuesta de TDLib: el `WebAppInfo{url}` del lanzamiento y el `WebAppUrl{url}` de la lectura. */
function miniAppUrl(info: TdValue): string {
  const url = typeof info?.url === 'string' ? info.url : String(info?.url?.url ?? '');
  if (!url) invalid(APPS_NO_URL);
  return url;
}

/**
 * `joinRequests` (`NativeBridge.java:3561-3576`) con sus tres pasos de proyección (`:3577-3610`). El orden es el
 * del puente: el tipo de chat, después el marcador —que solo vale si esta sesión lo emitió para este chat y con
 * esta cuenta (`:3567`)— y solo entonces el permiso, que es la pregunta cara y la que Android no repite al pasar
 * de página. `getChatJoinRequests` solo da identificadores, así que cada fila se pregunta por su nombre una vez y
 * en orden, igual que la recursión de `joinResolve` (`:3593-3597`); Android salta los que ya tiene en su caché
 * (`:3586`) y aquí no hace falta fingir ese ahorro porque `getUser` es de los métodos gratuitos de TDLib y lee su
 * base local. Si la persona no llegó, la fila se queda sin nombre y la pantalla dice «Usuario de Telegram», que es
 * lo que hace el teléfono con la misma fila vacía.
 */
async function joinRequestsRead(context: WebOperationContext, params: TdValue): Promise<TdValue> {
  const target = panelChat(context, params);
  const chat = await context.invoke({ _: 'getChat', chat_id: target });
  if (chat?.type?._ !== 'chatTypeBasicGroup' && chat?.type?._ !== 'chatTypeSupergroup') invalid(JOIN_NOT_GROUP);
  const offset = joinOffset(params.cursor);
  if (offset) {
    const held = context.joinQueue;
    if (!held || held.owner !== context.selfId() || held.chat !== target || held.user !== offset.userId || held.date !== offset.date) invalid(JOIN_CURSOR_STALE);
  } else {
    context.joinQueue = undefined;
    await invitePermission(context, target, JOIN_NO_READ);
  }
  const result = await context.invoke({ _: 'getChatJoinRequests', chat_id: target, invite_link: text(params.link ?? '', 512, true), query: text(params.query ?? '', 100, true), offset_request: offset ? joinCursor(offset) : null, limit: JOIN_PAGE });
  const rows: { userId: string; date: number; bio: string; name: string }[] = [];
  for (const request of result.requests ?? []) {
    const row = joinRow(request);
    if (!row) continue;
    rows.push({ ...row, name: recorta(await userTitle(context, row.userId), JOIN_NAME) });
  }
  const page = joinPage(rows, result.total_count ?? 0);
  const issued = joinOffset(page.cursor);
  context.joinQueue = issued ? { owner: context.selfId(), chat: target, user: issued.userId, date: issued.date } : undefined;
  return page;
}

/**
 * `answerJoinRequest` (`NativeBridge.java:3611-3637`). Están las cuatro guardas del puente: el tipo de chat
 * (`:3613`), la cuenta que cambió con el panel abierto (`:3616`, que es un `ok(false)` y no un error), la
 * identidad que no se responde a sí misma (`:3620`, y `BridgePolicy.id` admite el cero) y el permiso, pedido antes
 * de escribir (`:3624`). Lo que no viaja al gateway es el `AlertDialog` de `:3625-3636`: confirmar es cosa del
 * aparato que pregunta, y en la web lo hace la pantalla con las mismas dos frases. Borrar el marcador (`:3632`) y
 * refrescar la fila (`:3633`) sí viajan: la insignia de `NativeSnapshot.java:94` cambia con cada respuesta.
 */
async function joinRequestAnswer(context: WebOperationContext, params: TdValue): Promise<boolean> {
  const target = panelChat(context, params);
  const chat = await context.invoke({ _: 'getChat', chat_id: target });
  if (chat?.type?._ !== 'chatTypeBasicGroup' && chat?.type?._ !== 'chatTypeSupergroup') invalid(JOIN_NOT_GROUP);
  if (inviteStaleAccount(context, params)) return false;
  const asked = params.userId === '0' ? '' : id(params.userId);
  const approve = boolean(params.approve);
  if (!asked || asked === context.selfId()) invalid(JOIN_SELF);
  await invitePermission(context, target, JOIN_NO_WRITE);
  await context.invoke({ _: 'processChatJoinRequest', chat_id: target, user_id: Number(asked), approve });
  context.joinQueue = undefined;
  await context.refreshChat(target);
  return true;
}

/**
 * `forumTopics` de `NativeBridge.java:2349-2354`: lo que el puente contesta es la lista de temas ya nombrada, no el
 * `forumTopics` de TDLib. La rama web devolvía el objeto pelado y `<ForumTopics>` (`ForumTopics.tsx:29`) itera y
 * ordena esa lista, así que el `sort` reventaba contra un objeto y la pestaña entera se quedaba en negro: sin borde
 * de error en la interfaz compartida, lo que lanza durante el pintado desmonta el árbol: eso lo cubre la ronda FK
 * con `ErrorBoundary.tsx`. La guarda de `:2342-2348` («Los temas solo existen en foros de supergrupos.», «Este chat
 * no es un foro.») la trae la misma FK: vive en `forumChat`, al final del archivo, y la llaman los ocho brazos.
 *
 * Lo que se copia de `:2352` es el contenido de la fila, llave por llave: caen los temas sin `info` y los
 * `isHidden`; un nombre en blanco se llama «Tema general»; `iconColor` va siempre que hay icono y `iconEmoji` solo
 * cuando el identificador no es cero; `readInbox` es cadena, como el `Long.toString` del puente. Bajo el último
 * mensaje, `lastText` es `NativeSnapshot.caption:481-494` pasado por `limit:552` a ciento veinte —en el gateway ese
 * cuerpo lo hace `extractContent`, el mismo que ya escribe el `preview` de la lista de chats en `:543`—, `date` el
 * `date` del mensaje y `lastSender` «Tú» si es saliente, si no lo que dice `senderName`, que es el espejo de
 * `session.senderName`. Dos temas del mismo autor comparten su `getUser`: la clave es el remitente, no el tema.
 */
async function forumTopicsDto(context: WebOperationContext, result: TdValue): Promise<TdValue[]> {
  const topics = (Array.isArray(result.topics) ? result.topics : []).filter((topic: TdValue) => topic?.info && topic.info.is_hidden !== true);
  const nombres = new Map<string, Promise<string>>();
  const nombre = (sender: TdValue | undefined): Promise<string> => {
    const clave = `${sender?._ ?? ''}:${sender?.user_id ?? sender?.chat_id ?? ''}`;
    if (!nombres.has(clave)) nombres.set(clave, senderName(context, sender));
    return nombres.get(clave) as Promise<string>;
  };
  return Promise.all(topics.map(async (topic: TdValue): Promise<TdValue> => {
    const info = topic.info, icon = info.icon, last = topic.last_message, titulo = String(info.name ?? '');
    const fila: TdValue = {
      id: Number(info.forum_topic_id) || 0,
      name: titulo.trim() === '' ? 'Tema general' : titulo,
      closed: info.is_closed === true,
      general: info.is_general === true,
      pinned: topic.is_pinned === true,
      unread: Number(topic.unread_count) || 0,
      readInbox: String(topic.last_read_inbox_message_id ?? 0),
    };
    if (icon) {
      fila.iconColor = Number(icon.color) || 0;
      const emoji = String(icon.custom_emoji_id ?? '0');
      if (emoji !== '0') fila.iconEmoji = emoji;
    }
    if (last) {
      fila.lastText = recorta(extractContent(last.content).text, 120);
      fila.date = Number(last.date) || 0;
      fila.lastSender = last.is_outgoing === true ? 'Tú' : await nombre(last.sender_id);
    }
    return fila;
  }));
}

/**
 * `forumChat` de `NativeBridge.java:2342-2348`, la guarda que la ronda FJ dejó escrita. Los ocho brazos de `forum.*`
 * del puente pasan por ella antes de tocar Telegram y la rama web no pasaba por ninguno: un chat privado, un canal
 * o un supergrupo sin modo foro llegaban igual a `getForumTopics`, TDLib devolvía su error y el panel se quedaba
 * esperando. El chat se lee de la sesión con `chatOf` —el `session.chat(id)` del puente, el mismo de `:536` y
 * `:3253`—; el `is_forum` no viene en el chat, así que se pide el `supergroup` que ya piden `:861`, `:1017` y
 * `:4046`. Las dos frases son literales de `:2344` y `:2346`, y el error sale como 400 por `invalid`.
 */
async function forumChat(context: WebOperationContext, params: TdValue): Promise<string> {
  const target = panelChat(context, params);
  const chat = (await context.chatOf?.(target)) ?? {};
  if (chat.type?._ !== 'chatTypeSupergroup') invalid('Los temas solo existen en foros de supergrupos.');
  const group = await context.invoke({ _: 'getSupergroup', supergroup_id: String(chat.type.supergroup_id) }).catch(() => undefined);
  if (!group || group.is_forum !== true) invalid('Este chat no es un foro.');
  return target;
}

/**
 * `premiumState` de `NativeBridge.java:4432`. La marca de Premium no viene en `getPremiumState`: es
 * `user.isPremium` del usuario propio, y el puente lo pide antes —aquí por `userOf`, la misma lectura de sesión que
 * el `session.user(selfId)` de Android, con su `getUser` de reserva—. El estado puede fallar y el puente responde
 * igual el esqueleto (`state` vacío y sin planes, `a.ok(result)` en la rama de `failure`), y el aviso es la frase de
 * `StarsPolicy.java:14` que ya llevan los brazos de Stars. El texto va recortado a seiscientos
 * (`NativeSnapshot.limit:552`) y cada plan es la fila de `StarsPolicy.premiumPaymentOption:434-439`: seis claves, con
 * `is_current` e `is_upgrade` renombradas a `current` y `upgrade`.
 */
async function premiumStateDto(context: WebOperationContext): Promise<TdValue> {
  const me = await userOf(context, context.selfId());
  const base: TdValue = { premium: me?.is_premium === true, state: '', notice: STORE_PURCHASE_UNAVAILABLE, paymentOptions: [] };
  const state = await context.invoke({ _: 'getPremiumState' }).catch(() => undefined);
  if (!state) return base;
  base.state = recorta(String(state.state?.text ?? ''), 600);
  base.paymentOptions = (Array.isArray(state.payment_options) ? state.payment_options : [])
    .filter((option: TdValue) => option)
    .map((option: TdValue) => {
      const plan = option.payment_option;
      return {
        currency: plan ? String(plan.currency ?? '') : '',
        amount: Number(plan?.amount) || 0,
        monthCount: Number(plan?.month_count) || 0,
        discountPercentage: Number(plan?.discount_percentage) || 0,
        current: option.is_current === true,
        upgrade: option.is_upgrade === true,
      };
    });
  return base;
}

/**
 * `premiumStickers` de `NativeBridge.java:4435`: la orden lleva el tope de veinticuatro dentro, no lo corta la
 * pantalla, y lo que vuelve es `{stickers}` con la media del puente (`dto.sticker`), no los `Sticker` de TDLib. El
 * filtro de nulos es el `if(sticker==null)continue` y el `if(media!=null)` de la misma línea, y la media se registra
 * en el borde porque en la web `MediaView` solo puede pedir lo que la sesión recuerda.
 */
async function premiumStickersDto(context: WebOperationContext): Promise<TdValue> {
  const result = await context.invoke({ _: 'getPremiumStickers', limit: 24 });
  const items = (Array.isArray(result.stickers) ? result.stickers : []).flatMap((sticker: TdValue) => {
    const media = stickerMedia(sticker);
    return media ? [media] : [];
  });
  context.publishImages?.(items);
  return { stickers: items };
}

/**
 * `NativeBridge.java:4431`: la búsqueda de emojis personalizados devuelve filas de pantalla, no `Sticker` de TDLib.
 * El identificador sale del `fullType` (`customEmojiId:4992-4995`) y sin él la fila no existe, que es el
 * `if(id<=0)continue` del puente; lo demás es `emoji` pelado y la media de `dto.sticker`. Aquí la media se registra
 * en el borde —`context.publishImages`— porque `/media/:id` solo sirve lo que la sesión recuerda, igual que en
 * `premiumStickersDto`. Los sesenta y cuatro de búsqueda, los cuarenta y ocho de respuesta y el recorte del `query`
 * van en el brazo, que es donde el puente los pone.
 */
function customEmojiSearchDto(context: WebOperationContext, result: TdValue): TdValue[] {
  const items = (Array.isArray(result.stickers) ? result.stickers : []).flatMap((sticker: TdValue) => {
    const full = sticker?.full_type;
    const id = full?._ === 'stickerFullTypeCustomEmoji' ? String(full.custom_emoji_id ?? '0') : '0';
    if (id === '0') return [];
    const row: TdValue = { id, emoji: String(sticker.emoji ?? '') };
    const media = stickerMedia(sticker);
    if (media) row.media = media;
    return [row];
  });
  context.publishImages?.(items.map((row: TdValue) => row.media as WebMedia | undefined));
  return items;
}

/**
 * `NativeBridge.java:4436`: el plan de regalo es `{options,notice}`, nunca el `premiumGiftPaymentOptions` de TDLib.
 * Las filas nulas se saltan —`if(option!=null)`— y la fila es la de cinco claves de `StarsPolicy.java:428-431`; el
 * aviso es el mismo de siempre (`STORE_PURCHASE_UNAVAILABLE`, `StarsPolicy.java:14`), el que ya usan los brazos de
 * Stars en `:2788` y la proyección del estado. Con la lista vacía el puente responde igual, así que aquí también.
 */
async function premiumGiftOptionsDto(context: WebOperationContext): Promise<TdValue> {
  const result = await context.invoke({ _: 'getPremiumGiftPaymentOptions' });
  const items = (Array.isArray(result.options) ? result.options : []).filter((option: TdValue) => option).map(premiumGiftOptionDto);
  return { options: items, notice: STORE_PURCHASE_UNAVAILABLE };
}

/**
 * `NativeBridge.java:4437-4441`: primero la criba del código, después el creador, y solo entonces la forma. El
 * puente pide el usuario (`:4438`) y usa nombre y apellido pegados; si `GetUser` falla responde sin creador —el
 * `answerGiftCode(value,"",…)` de `:4438`—, para un canal lee el título que guarda la sesión
 * (`TdSession.senderName:1315`, con su «Conversación» de reserva) y para cualquier otro remitente escribe
 * «Telegram» (`:4439`). Lo que vuelve es `StarsPolicy.giftCodeInfo:442-449`, con el `creator` de `:446` y el
 * `giveawayMessageId` de `:447` solo cuando tocan.
 */
async function premiumGiftCheckDto(context: WebOperationContext, params: TdValue): Promise<TdValue> {
  const result = await context.invoke({ _: 'checkPremiumGiftCode', code: starGiftCode(text(params.code, 2048, true)) });
  return premiumGiftCodeDto(result, await giftCodeCreator(context, result.creator_id));
}

async function giftCodeCreator(context: WebOperationContext, sender: TdValue): Promise<string> {
  if (sender?._ === 'messageSenderUser') {
    const user = await userOf(context, String(sender.user_id ?? '')).catch(() => undefined);
    return user ? `${String(user.first_name ?? '')} ${String(user.last_name ?? '')}`.trim() : '';
  }
  if (sender?._ === 'messageSenderChat') return String((await context.chatOf?.(String(sender.chat_id ?? '')))?.title ?? 'Conversación');
  return 'Telegram';
}

/**
 * `NativeBridge.java:328-330`: la criba de los dos primeros pasos —distinto de cero, menos de doscientas plazas
 * y ninguna repetida—. El paso de los recientes no pasa por aquí: `:325` escribe `ids.put(...)` sin comprobar
 * nada, así que un reciente puede traer el cero y puede ocupar la plaza doscientas uno. Se copia tal cual, con
 * la diferencia de que la web compara el identificador en texto (`userOf:825` hace lo mismo) y ahí un cero largo
 * solo puede ser `0`.
 */
function emojiStatusAdd(ids: Map<string, number>, list: unknown, expira: number): void {
  for (const raw of (Array.isArray(list) ? list : [])) {
    const key = String(raw ?? '');
    if (!/^[1-9][0-9]{0,18}$/.test(key) || ids.size >= 200 || ids.has(key)) continue;
    ids.set(key, expira);
  }
}

/** `NativeBridge.java:338-346`: `{id,expiration}` siempre, y `media` y `emoji` solo si la sticker llegó. */
function emojiStatusDtos(context: WebOperationContext, ids: Map<string, number>, medias: Map<string, TdValue>): TdValue[] {
  const rows: TdValue[] = [];
  for (const [id, expira] of ids) {
    const row: TdValue = { id, expiration: Number.isFinite(expira) ? expira : 0 };
    const sticker = medias.get(id);
    if (sticker) {
      const media = stickerMedia(sticker);
      if (media) row.media = media;
      if (typeof sticker.emoji === 'string') row.emoji = sticker.emoji;
    }
    rows.push(row);
  }
  // La media de `dto.sticker` (`:342`) vive en `/media/:id`, que solo sirve lo que la sesión recuerda: el
  // registro es lo que Android no necesita hacer porque baja el archivo él mismo.
  context.publishImages?.(rows.map((row: TdValue) => row.media as WebMedia | undefined));
  return rows;
}

/**
 * `NativeBridge.java:318-337`: tres lecturas encadenadas y una cuarta de medios. Las tres primeras fallan hacia
 * adelante —cada `error->loadEmojiStatuses(...)` de `:323-325`—, así que una cuenta sin temas o sin recientes
 * contesta igual; la cuarta tampoco rompe la respuesta (`:336`), solo deja las filas sin `media`. El orden es el
 * del `LinkedHashMap` del puente: primero los por defecto, luego los de tema, y los recientes actualizan la
 * caducidad de una fila que ya estaba sin moverla de sitio.
 */
async function emojiStatusOptionsDto(context: WebOperationContext): Promise<TdValue[]> {
  const ids = new Map<string, number>();
  try { emojiStatusAdd(ids, (await context.invoke({ _: 'getDefaultEmojiStatuses' })).custom_emoji_ids, 0); } catch { /* `:323` */ }
  try { emojiStatusAdd(ids, (await context.invoke({ _: 'getThemedEmojiStatuses' })).custom_emoji_ids, 0); } catch { /* `:324` */ }
  try {
    const recientes = await context.invoke({ _: 'getRecentEmojiStatuses' });
    for (const status of (Array.isArray(recientes?.emoji_statuses) ? recientes.emoji_statuses : []) as TdValue[]) {
      if (status?.type?._ === 'emojiStatusTypeCustomEmoji') ids.set(String(status.type.custom_emoji_id ?? '0'), Math.trunc(Number(status.expiration_date ?? 0)) || 0); // `:325`
    }
  } catch { /* `:325` */ }
  if (!ids.size) return []; // `:332`
  const medias = new Map<string, TdValue>();
  try {
    const stickers = await context.invoke({ _: 'getCustomEmojiStickers', custom_emoji_ids: [...ids.keys()].slice(0, 200) }); // `:333-334`
    for (const sticker of (Array.isArray(stickers?.stickers) ? stickers.stickers : []) as TdValue[]) {
      const full = sticker?.full_type;
      const id = full?._ === 'stickerFullTypeCustomEmoji' ? String(full.custom_emoji_id ?? '0') : '0'; // `customEmojiId:4992-4995`
      if (id !== '0') medias.set(id, sticker); // `:335`
    }
  } catch { /* `:336`: sin medios se contesta igual */ }
  return emojiStatusDtos(context, ids, medias);
}

/**
 * `NativeBridge.java:887` sobre `GroupChatStats.java:46-81`: primero el chat, que `target:363` no admite
 * cualquiera y el puente exige supergrupo antes de preguntarle nada a Telegram; después la respuesta, con la
 * cuenta comparada a la vuelta (`statsOwner!=session.selfId`); al final la forma, y una `undefined` del `dto`
 * —el `return null` de `:77`— es el `a.fail(GroupChatStats.BROKEN)` de `:887`, no una pantalla vacía. El nombre
 * de los que más escriben sale de `userOf`, la caché de la sesión con su `getUser` de reserva.
 */
async function communityStatsDto(context: WebOperationContext, target: string): Promise<TdValue> {
  const owner = context.selfId();
  const chat = await context.chatOf?.(target);
  if (chat?.type?._ !== 'chatTypeSupergroup') invalid(STATS_NOT_A_COMMUNITY);
  const crudo = await context.invoke({ _: 'getChatStatistics', chat_id: target, is_dark: false }).catch((error: unknown) => invalid(statsExplain(error)));
  if (context.selfId() !== owner) invalid(STATS_CHANGED);
  const plano = await groupStatsDto(crudo, async (userId: string) => personName(await userOf(context, userId)));
  if (!plano) invalid(STATS_BROKEN);
  return plano;
}

/**
 * `NativeBridge.java:5471-5480`: el modo pedido es el que está pintado, y `forDarkTheme` solo cambia el orden de
 * la respuesta —la documentación dice «Pass true to order returned backgrounds for a dark theme», no un filtro—, así
 * que se pide una sola vez y la oscuridad de cada fila sale de su propio `isDark`. El identificador elegido se lee
 * **antes** de preguntar, como `chosenBackground(dark)` de `:5477`, y la cuenta se compara a la vuelta (`:5476`).
 * El `message->a.fail(message)` de `:5479` ya lo hace el gateway: el error de Telegram sube con su texto.
 */
async function backgroundsListDto(context: WebOperationContext, params: TdValue): Promise<TdValue> {
  const owner = context.selfId();
  const dark = params.dark === true; // `p.optBoolean("dark")` de `:5473`: lo que no es `true` vale `false`
  const store = context.backgrounds?.();
  const elegido = store ? await store.chosenId(owner, dark) : '';
  const result = await context.invoke({ _: 'getInstalledBackgrounds', for_dark_theme: dark });
  if (context.selfId() !== owner) invalid(BG_ACCOUNT); // `:5476`
  return { rows: backgroundRows(result?.backgrounds, elegido) };
}

/**
 * `NativeBridge.java:5491-5513`: las dos ramas del puente. Con `id` se elige un fondo ya instalado con
 * `InputBackgroundRemote` (`:5497`) y el `type` se deja nulo —el documento dice «pass null to use the default type
 * of the remote background»—; con `top`, y opcionalmente `bottom`, se crea un relleno nuevo (`:5501`), que es lo
 * único que no sube archivo. Sin las dos cosas el puente se niega con su palabra (`:5503`). La fila que devuelve
 * Telegram se marca como elegida con su propio identificador (`AccountBackgrounds.java:89`, que pasa
 * `String.valueOf(result.id)` como `chosen`) y se escribe en el hueco del modo pedido (`:5507-5508`). Lo que no
 * viaja es el `schedule()` de `:5509`: en Android republish del `appearance` del puente publica los dos huecos
 * (`NativeSnapshot.java:545`) y en la web el bloque `appearance` lo guarda el aparato (`web-appearance.ts:6-12`),
 * que no tiene canal para recibirlos; la pantalla se refresca leyendo otra vez, como ya hace `CloudBackgrounds.tsx:65`.
 */
async function backgroundSetDto(context: WebOperationContext, params: TdValue): Promise<TdValue> {
  const owner = context.selfId();
  const dark = params.dark === true; // `:5493`, el mismo `optBoolean` de la lectura
  const elegido = typeof params.id === 'string' ? params.id.trim() : ''; // `p.optString("id","").trim()` de `:5494`
  const arriba = typeof params.top === 'string' ? params.top.trim() : ''; // `:5494`
  let crudo: TdValue | undefined; // Las dos ramas arman su orden escrita literal, no un objeto que se rellena: así el cotejo ve el verbo.
  if (elegido) {
    if (!/^-?(?:0|[1-9]\d{0,18})$/.test(elegido)) invalid(BG_BAD_ID); // `BridgePolicy.id:59` a través de `:5497`
    crudo = await context.invoke({ _: 'setDefaultBackground', for_dark_theme: dark, background: { _: 'inputBackgroundRemote', background_id: elegido } }); // `:5496-5497`
  } else if (arriba) {
    crudo = await context.invoke({ _: 'setDefaultBackground', for_dark_theme: dark, type: bgFillType(arriba, typeof params.bottom === 'string' ? params.bottom.trim() : '', bgAngleOf(params.angle)) }); // `:5501`
  } else invalid(BG_NOTHING); // `:5503`
  const row = backgroundRow(crudo ?? {}, String(crudo?.id ?? '')); // `:5505-5506` y `AccountBackgrounds.java:89`
  const store = context.backgrounds?.();
  if (store) await store.put(owner, dark, row); // `:5507-5508`
  return row;
}

/**
 * `NativeBridge.java:4442-4443`: el brazo del canje, que es escritura. La criba es la del `check` —`BridgePolicy.text`
 * con el techo de `:4442` y `StarsPolicy.giftCode:461`— y la orden viaja escrita igual: `applyPremiumGiftCode` con su
 * `code`. El `requireAccount()` de `:4442` no se repite aquí: lo hace el borde (`rpc.ts:109`), que exige sesión
 * activa con su 401, mira el muro de edad, y el `accountId` no lo criba nadie más —`rpc.ts:505` lo deja en manos
 * del brazo—, así que la comparación con la cuenta activa es lo que sí baja de `:4443`: negarse con su palabra exacta sin
 * escribir nada, y contestar `true` solo después de que Telegram responda, que es lo que la ficha declara
 * (`PremiumPanels.tsx:100`, `request<boolean>`), no el objeto `Ok` pelado. Lo que no viaja: el `schedule()` de `:4443`,
 * que en Android republish del snapshot y aquí no tiene canal —la pestaña vuelve a preguntar `premium.state`—, y el
 * «Cancelar» de `:4443`, porque la web pregunta dentro de la ficha y, si se niega, ni llama: su brazo nunca devuelve `false`.
 */
async function premiumGiftApplyDto(context: WebOperationContext, params: TdValue): Promise<boolean> {
  const code = starGiftCode(text(params.code, 2048, true)); // `BridgePolicy.text:61` con el techo de `:4442`
  if (params.accountId !== undefined && id(String(params.accountId)) !== context.selfId()) invalid('La cuenta cambió. No se canjeó el código.'); // `session.selfId!=a.owner` de `:4443`
  await context.invoke({ _: 'applyPremiumGiftCode', code });
  return true; // `ignored->{schedule();a.ok(true);}` de `:4443`
}

/** Page metadata is opt-in so older clients keep receiving their array DTO. */
function forumColor(value: unknown): number {
  const colors = [0x6fb9f0,0xffd67e,0xcb86db,0x8eee98,0xff93b2,0xfb6f5f];
  if(value === undefined)return colors[0];
  if(!colors.includes(Number(value)))invalid('El color del tema no es válido.');
  return Number(value);
}
async function forumPage(context: WebOperationContext, target: string, result: TdValue, topics: TdValue[], limit: number): Promise<TdValue> {
  const raw = Array.isArray(result.topics) ? result.topics : [], last = raw.at(-1);
  const chat = await context.chatOf?.(target), group = chat?.type?.supergroup_id ? await context.invoke({_: 'getSupergroup',supergroup_id: String(chat.type.supergroup_id)}) : undefined;
  const status = group?.status, owner = status?._ === 'chatMemberStatusCreator' && status.is_member !== false;
  const rights = status?._ === 'chatMemberStatusAdministrator' ? status.rights ?? {} : {};
  return { topics, total: Number(result.total_count) || 0, owned: raw.filter((t:TdValue)=>t.info?.is_outgoing === true).map((t:TdValue)=>t.info.forum_topic_id),
    rights: {create: owner || rights.can_manage_topics === true || chat?.permissions?.can_create_topics === true, manage: owner || rights.can_manage_topics === true, pin: owner || rights.can_manage_topics === true, delete: owner || rights.can_delete_messages === true},
    ...(raw.length >= limit && last?.info?.forum_topic_id ? { next: { offsetDate: Number(last.last_message?.date ?? last.info.creation_date) || 0, offsetMessage: Number(last.last_message?.id) || 0, offsetTopic: Number(last.info.forum_topic_id) } } : {}) };
}
