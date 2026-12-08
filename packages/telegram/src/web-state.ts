import type { LiveChat, LiveMessage } from './live'; import type { WebMedia } from './web-media';

export interface WebChat {
  id: string; title: string; preview: string; date: number; unread: number; marked: boolean;
  bot: boolean; type: string; pinned: boolean; muted: boolean; archived: boolean; /** `NativeSnapshot.java:105`: `if(group.isForum)data.put("isForum",true)`, solo cuando es foro. La fila es lo que abre el panel de temas (`App.tsx:175`). */ isForum?: boolean;
  supported: boolean; inList: boolean; photo?: WebMedia; draft?: string; draftEntities?: Record<string, any>[]; draftReply?: string; defaultSilent?: boolean; translatable?: boolean; automaticTranslation?: boolean;
  /** La barra que Telegram pidió mostrar en el chat, proyectada de `chat.action_bar`. */
  notice?: WebSafetyNotice; canReport?: boolean;
  /** `NativeSnapshot.java:91`: `data.put("readInbox",String.valueOf(chat.lastReadInboxMessageId))`. La marca es */
  readInbox?: string;
  /**
   * `NativeSnapshot.java:119`: la identidad con la que Telegram deja escribir en este chat. Android la saca del
   * `messageSenderId` que guarda su fila, y aquí sale del mismo `chat.message_sender_id` que lee `chat.senders.get`
   * (`web-operations.ts:2278`): sin estas tres claves el chip del remitente (`App.tsx:1281`) no se pinta nunca en
   * la web, aunque el foro sea anónimo. `senderName` es lo único que no viaja en el aviso de TDLib —hay que
   * resolverlo contra el usuario o el canal—, así que es opcional igual que en el contrato.
   */
  senderKind?: 'user' | 'chat'; senderId?: string; senderName?: string;
  /** `NativeSnapshot.botKeyboard`: el teclado de respuestas que Telegram fijó como vigente en el chat. */
  keyboard?: WebBotKeyboard; secretState?: 'pending'|'ready'|'closed'; fingerprint?: string; /** `NativeSnapshot.java:120`: el estado del acuerdo de clave y los 32 bytes de la huella, solo en un chat secreto. */ requests?: number; activeStories?: number; /** `NativeSnapshot.java:94` escribe `requests` solo `if(requests>0)`, y `:91` escribe `activeStories` siempre, con cero cuando el chat no tiene historias: la insignia del menú y el anillo del avatar dependen de esa diferencia. */
  /**
   * `NativeSnapshot.java:104` y `:113`: la marca de la persona con la que se habla, que la cabecera del chat pinta
   * junto al título (`App.tsx:1270` → `<PremiumMark premium={active.premium} status={active.emojiStatus}/>`).
   * `addPremiumMark:123-126` solo escribe cuando el usuario es Premium, así que la clave ausente vale tanto para
   * «no es Premium» como para «la sesión aún no tiene su perfil cacheado»: lo que no se puede distinguir no se finge.
   */
  premium?: boolean; emojiStatus?: WebEmojiStatus; /** `NativeSnapshot.java:104` escribe `isContact` siempre en un `chatTypePrivate`, con `false` cuando el perfil no está cacheado: a diferencia de la chapa Premium, que se apaga sin dato, `PeerProfile.tsx:99` lee las dos caras —el `true` ofrece el quite y lo demás ofrece el alta—, así que aquí la ausencia no puede ser silencio. */ isContact?: boolean;
}

/**
 * `NativeSnapshot.emojiStatus:51-60`: el emoji que la cuenta lleva junto al nombre. Solo existe si la persona es
 * Premium, si el estado no caducó y si es de las dos clases que la interfaz sabe dibujar —el emoji propio
 * (`emojiStatusTypeCustomEmoji`) y el del regalo mejorado (`emojiStatusTypeUpgradedGift`, por su `modelCustomEmojiId`)—.
 * `customEmojiId` viaja en texto porque es un id de 64 bits, e `expiration` en segundos, como `NativeSnapshot.java:59`.
 */
export interface WebEmojiStatus { customEmojiId: string; expiration: number }

/**
 * Un botón de bot, ya sea del teclado de respuestas o de los botones inline de un mensaje. `kind` es el
 * nombre con el que la interfaz sabe qué hacer: los tipos que el navegador no puede resolver salen con
 * `enabled: false` en vez de prometer una acción que fallaría al pulsarse.
 */
export interface WebBotButton {
  text: string; kind: string; enabled: boolean; style?: 'primary' | 'success' | 'danger' | 'link';
}
/** El teclado de respuestas vigente de un chat, leído del mensaje que Telegram nombró. */
export interface WebBotKeyboard { messageId: string; rows: WebBotButton[][] }

/**
 * Un anuncio de Telegram leído de `getChatSponsoredMessages`. `label` es la palabra que la tarjeta
 * escribe encima («Recomendado» o «Patrocinado») y `media` solo trae foto cuando el navegador puede
 * pintarla; un vídeo o una animación patrocinada se lista sin medio, no como imagen falsa.
 */
export interface WebSponsored {
  id: string; chatId: string; title: string; text: string; label: string; button: string; info: string;
  sponsor?: string; canReport: boolean; media?: WebMedia;
}

/** Tareas de una `checklist` de Telegram: `done` es que alguien la marcó, no que lo hicieras tú. */
export interface WebChecklistTask { id: number; text: string; done: boolean }
export interface WebChecklist {
  title: string; tasks: WebChecklistTask[];
  othersCanAdd: boolean; othersCanMark: boolean; canAdd: boolean; canMark: boolean;
}
/** `chatActionBar` reducido a lo que la interfaz ya sabe traducir. */
export interface WebSafetyNotice {
  kind: 'spam' | 'unknown' | 'invite' | 'contact' | 'phone' | 'join'; tone: 'warn' | 'info';
  canUnarchive?: boolean; registered?: string; title?: string; channel?: boolean; date?: number;
}

/**
 * Opción de una encuesta. `index` es el hueco que Telegram usa como id de opción cuando llega el voto,
 * que no coincide con la posición en la lista cuando la encuesta tiene `option_order`.
 */
export interface WebPollOption { index: number; text: string; votes: number; percentage: number; chosen: boolean; choosing: boolean; media?: WebMedia }
export interface WebPoll {
  question: string; description: string; totalVoters: number; anonymous: boolean; multiple: boolean;
  revoting: boolean; closed: boolean; canSeeResults: boolean; canGetVoters: boolean; canStop: boolean; quiz: boolean;
  closesAt?: number; explanation?: string; restriction?: string; options: WebPollOption[];
}

/**
 * La tarjeta de contenido que Android proyecta en `MessageExtras.card` y que la pantalla pinta en
 * `MessageExtraCard.tsx`. Viajan los contenidos que TDLib trae escritos dentro del mensaje: la ubicación —con la
 * variante en directo y el lugar—, el contacto, la historia compartida y el emoji animado, cuyo medio sale de la
 * misma `stickerMedia` (`NativeSnapshot.sticker`) con la que se pintan los packs. Lo que sigue fuera —`dice` y
 * `game`— necesita el estado del lanzamiento y la proyección del juego, no solo un archivo.
 */
export interface WebExtraLocation { kind: 'location'; title: string; address: string; latitude?: number; longitude?: number; live?: boolean; expiresAt?: number; canOpen: boolean; canStop?: boolean }
export interface WebExtraContact { kind: 'contact'; name: string; phone: string; userId: string; canCopy: boolean }
export interface WebExtraStory { kind: 'story'; mention: boolean }
export type WebExtra = WebExtraLocation | WebExtraContact | WebExtraStory | WebExtraAnimatedEmoji;

/**
 * `UnsentInfo` (`apps/mobile-ui/src/contract.ts:176`): lo que Telegram dijo de un envío propio que todavía no
 * tiene por bueno. Las Stars viajan en texto porque una suscripción cara pasa de 2^53, igual que los ids.
 */
export interface WebUnsentInfo { pending: boolean; code: number; telegram: string; canRetry: boolean; anotherSender: boolean; otherQuote: boolean; dropsReply: boolean; stars: string; wait: number }

export interface WebMessage {
  id: string; chatId: string; sender: string; text: string; date: number;
  outgoing: boolean; status: '' | 'pending' | 'failed' | 'read' | 'sent'; edited: boolean;
  reactions: { emoji: string; count: number; chosen: boolean; kind?: 'custom'; customEmojiId?: string }[]; entities?: Record<string, any>[]; reply?: string; replyTo?: { chatId: string; messageId: string }; replyAuthor?: string; replyQuote?: { text: string; position: number; entities?: Record<string, any>[] }; authorKind?: 'user' | 'chat'; authorId?: string; media?: WebMedia;
  checklist?: WebChecklist;
  poll?: WebPoll;
  transcribable?: boolean;
  /** `NativeSnapshot.inlineKeyboard`: los botones que el mensaje publicó debajo del texto. */
  inlineKeyboard?: WebBotButton[][];
  /** `MessageExtras.card`: la tarjeta de ubicación, contacto o historia que Android pinta bajo el texto. */
  extra?: WebExtra;
  /**
   * `NativeSnapshot.java:156`: la fila se marca con el tema del que sale, y la pantalla lo usa para saltar al
   * tema correcto desde un resultado de búsqueda (`App.tsx:665` → `chat.open` con `topicId`). Sin el número el
   * salto caería en el foro general, que es otro hilo.
   */
  forumTopicId?: number;
  speech?: { state: 'pending' | 'text' | 'error'; partial?: string; text?: string; error?: string };
  /** `UnsentMessages.reason` (`NativeSnapshot.java:147`): ausente significa que el mensaje ya está en Telegram. */
  unsent?: WebUnsentInfo;
  /**
   * `NativeSnapshot.java:148-151` y `:226`: quién escribió la fila, en lo que la pantalla pinta. `App.tsx:1276`
   * saca de aquí el avatar redondo (`message.senderPhoto`) junto al nombre, y la chapa de Premium con su estado
   * emoji (`<PremiumMark premium={message.senderPremium} status={message.senderEmojiStatus}/>`). La foto no es solo
   * del usuario: `TdSession.senderPhoto:1318` también devuelve el `chat.photo.small` cuando el remitente es un
   * canal, y ninguna de las tres claves existe en una fila temporal —Android las escribe `if(!temporary)`—.
   */
  senderPremium?: boolean; senderEmojiStatus?: WebEmojiStatus; senderPhoto?: WebMedia;
  /** `NativeSnapshot.java:159-164`: la fecha, la recurrencia y el «cuando se conecte» de la fila programada. */
  scheduledAt?: number; scheduledRepeat?: boolean; repeatPeriod?: number; scheduledOnline?: boolean; rich?: WebRichMessage; /** `NativeSnapshot.java:219`: la ficha del mensaje con formato, solo cuando el puente saca bloques. */ service?: WebServiceInfo; /** `NativeSnapshot.java:165`: la pastilla de servicio, que la pantalla pinta en lugar de la burbuja (`App.tsx:1276`). */ /** `NativeSnapshot.java:230` con `MessageThread.badge:18-26`: el contador que `App.tsx:1162` y `:1276` vuelven pastilla y menú. */ thread?: { comments: number; canOpen?: boolean }; /** `NativeSnapshot.java:228` con `ForwardOrigin.project:18-45`: la chapa de procedencia que `App.tsx:102` pinta sobre la burbuja y `messageProvenance.ts:9` vuelve navegación. */ forward?: { kind: 'user' | 'hidden' | 'chat' | 'channel'; name: string; signature?: string; date?: number; userId?: string; chatId?: string; messageId?: string }; /** `NativeSnapshot.java:227` con `linkThumbnail:462-467`: la tarjeta del eslabón que `MessageContent.tsx:152` pinta bajo el texto —título en 240, resumen en 700, sitio sin recortar y su foto de 640 píxeles—. */ preview?: { title: string; site: string; description: string; photo?: WebMedia }; /** `NativeSnapshot.java:157`: la chapa del álbum, en texto porque es un `long` de TDLib (`TdApi.java:48003`). `App.tsx:1148` y `:1169` sacan de ella el menú «Editar textos del álbum» y `App.tsx:1239-1242` cuenta cuántas piezas tiene cada álbum. */ albumId?: string; /** `NativeSnapshot.java:172-181` con `paidMediaPiece:376-395`: la ficha de la multimedia de pago, que `MessageContent.tsx:139-146` pinta como panel de desbloqueo mientras solo haya anticipos y como lista de piezas cuando ya se pagó. La miniatura viaja en la pieza, que es donde la mira la franja del panel cerrado. */ paidMedia?: { starCount: number; locked: boolean; media: { kind: 'photo' | 'video' | 'preview' | 'unsupported'; media?: WebMedia; width?: number; height?: number; duration?: number; minithumbnail?: string }[] }; /** `NativeSnapshot.java:182`: la ficha del regalo de Telegram que `MessageContent.tsx:152` pinta como tarjeta —cinta, título, precio y etiquetas—, con las nueve marcas fijas y las dos condicionales del puente. */ gift?: { stars: number; premium: boolean; unique: boolean; saved: boolean; private: boolean; upgraded: boolean; converted: boolean; refunded: boolean; canUpgrade: boolean; number?: number; text?: string }; /** `NativeSnapshot.java:171`: la factura, que la misma línea de la pantalla pinta con su rótulo de prueba, su precio y su botón de pago con Stars. */ invoice?: { title: string; description: string; currency: string; amount: number; eligible: boolean; paid: boolean; test: boolean };
}

/**
 * `TdSession.topicState()` (`TdSession.java:950`), que `NativeSnapshot.java:38` mete entero en el fotograma
 * bajo la clave `topic`. El tema abierto es una ventana distinta del mismo chat: su nombre, si está cerrado y
 * hasta qué mensaje lo leyó Telegram van aquí, porque el historial que se pinta es el del tema.
 */
export interface WebTopic {
  id: number; name: string; closed: boolean; readInbox?: string; unread?: number;
  draft?: string; draftEntities?: Record<string, any>[]; draftReply?: string;
}

/**
 * `NativeSnapshot.java:46-49`: el saldo de Stars y la bandera de Premium que la pantalla lee para todo, desde la
 * cabecera de la cartera hasta el límite de subida de un archivo. Android lo anuncia en su propio comentario de
 * `:46` —«Saldo y Premium llegan por UpdateOwnedStarCount/UpdateUser; aquí solo se reflejan, nunca se consultan»—
 * y aquí llegan igual: el número lo guarda la sesión cuando TDLib lo avisa (`TdSession.java:499-500`) o cuando una
 * lectura de la cartera lo trae (`NativeBridge.java:3069` y `:3077`), y el Premium se lee del usuario propio
 * cacheado (`NativeSnapshot.java:49`), no de una consulta. Los ceros no son «sin saldo»: son la respuesta de
 * `wallet()` cuando la sesión aún no oyó nada (`amount==null?0`, `:49`), y por eso la cabecera pisa `0`.
 */
export interface WebWallet { stars: number; nanostars: number; premium: boolean }

export interface WebState {
  ready: boolean; auth: string; consent: boolean; busy: boolean; connection: string; online: boolean;
  error: string; notice: string; selfId: string; name: string; active: string; canSend: boolean;
  sending: boolean; uncertain: boolean; chatsBusy: boolean; chatsEnd: boolean; chats: WebChat[]; messages: WebMessage[];
  folders: { id: number; title: string }[];
  /**
   * `NativeSnapshot.java:38`: además de si carga y si se acabó, la ventana dice si llega al último mensaje
   * (`latest`) y dónde está su divisor de no leídos (`anchor`). Sin el ancla la pantalla tendría que adivinarlo
   * contando entrantes de la página que tiene delante, que es justo lo que `unread.ts` hace cuando falta.
   */
  history: { loading: boolean; error: string; end: boolean; latest: boolean; anchor: string };
  /**
   * El tema del foro abierto (`NativeSnapshot.java:38`). Viaja siempre, también con `id: 0`, igual que
   * `topicState()`: el puente fusiona los fotogramas sobre el estado anterior, así que una clave ausente dejaría
   * la barra del tema pegada después de volver a «Todos los temas».
   */
  topic?: WebTopic;
  typing: string;
  /** `NativeSnapshot.botKeyboard` del chat abierto; `null` significa que Telegram no fijó ningún teclado. */
  botKeyboard: WebBotKeyboard | null;
  /** Los anuncios que Telegram devolvió para el chat abierto, en su orden, y el aviso si falló. */
  sponsored: WebSponsored[]; sponsoredError: string;
  /** Avatar de la cuenta, leído de `getMe`. `null` es «sin foto»; ausente es «Telegram aún no lo dijo». */
  profilePhoto?: WebMedia | null;
  /**
   * `contract.ts:6` (`State.emojiStatus`) y el mismo `NativeSnapshot.emojiStatus:51-60` aplicado a la cuenta propia:
   * `AccountAvatarStatus` (`PremiumMark.tsx:35-38`) lo pinta sobre el avatar de la cuenta. Aquí también `null` es
   * «Premium sin estado» y ausente «`getMe` aún no llegó», porque el puente del navegador fusiona fotogramas.
   */
  emojiStatus?: WebEmojiStatus | null;
  /**
   * `NativeSnapshot.java:22-23`: lo que el formulario de acceso necesita para no adivinar. La pista y la
   * disponibilidad de la recuperación van con el paso «password»; los términos y la edad mínima, con
   * «registration». Ausentes significa que Telegram no está en ese paso, igual que en el puente nativo.
   */
  authHint?: string; authRecoveryAvailable?: boolean; authRecoveryPattern?: string;
  /** `NativeSnapshot.java:21`: la máscara del correo y el largo del código, y solo mientras el paso es «emailCode». */
  authEmailPattern?: string; authCodeLength?: number;
  authTerms?: string; authMinAge?: number; qrImage?: string; /** `NativeSnapshot.java:24`: el PNG del QR viaja con el paso que lo necesita y el puente lo pinta; el enlace crudo se queda en el gateway. */
  /** El saldo que la sesión oyó, en el mismo orden del fotograma nativo (`NativeSnapshot.java:44`). */ wallet?: WebWallet;
  access: { checked: boolean; allowed: boolean; blocked: boolean; expiresAt: number };
  /**
   * `NativeMediaStore.java:90-92`: los tres contadores que el puente nativo empuja con cada snapshot —`refreshReady`,
   * `loadingIds`, `failedIds`— para que la tarjeta sepa si la miniatura ya está, sigue bajando o hay que reintentarla.
   * Van con la fila, no con la petición: el aviso de TDLib (`updateFile`) es lo que los mueve, igual que en Android.
   */
  mediaReady?: number[]; mediaLoading?: number[]; mediaFailed?: number[]; mediaProgress?:{id:number;downloaded:number;total:number}[];
  /**
   * `NativeSnapshot.java:44` mete `session.notificationStatus()` en el fotograma, y `TdSession.java:117` lo delega
   * entero en `PushNotifications.status()` —el JSON de `:23`— sin consultar la red. Aquí viaja igual: el retrato lo
   * arma la sesión desde su propio archivo `push.json` y lo re-emite cuando algo lo mueve. La web añade dos cosas
   * que Android no necesita porque las sabe por el sistema: `configured`/`missing` (si el gateway tiene identidad
   * VAPID) y `publicKey` (la clave que el navegador pone en la suscripción). Lo que el navegador contesta —si el
   * usuario dio permiso y si su servicio de push existe— no lo puede mirar el gateway, así que la pantalla lo
   * sobrepone desde `Notification.permission`; por eso `permission` aquí es lo que el servidor *registró*, no lo que
   * el sistema operó.
   */
  notifications?: WebNotifications; /** `NativeSnapshot.java:545`: el bloque `appearance` de Android lleva los dos huecos de la cuenta dentro, y aquí viajan con el fotograma para que el lienzo los pinte sin abrir el panel de fondos. */ accountBackgrounds?: { light?: Record<string, unknown>; dark?: Record<string, unknown> };
}

/** El retrato de `PushNotifications.status()` (`PushNotifications.java:23`) tal como lo arma `web-push.ts`. */
export interface WebNotifications {
  configured: boolean; missing: string; enabled: boolean; permission: boolean; provider: string;
  registered: boolean; status: string; publicKey: string;
}

/** Los campos que sólo existen dentro de su paso de acceso; fuera de él se retiran, no se dejan a medio borrar. */
export type WebAuthExtras = Pick<WebState, 'authHint' | 'authRecoveryAvailable' | 'authRecoveryPattern' | 'authEmailPattern' | 'authCodeLength' | 'authTerms' | 'authMinAge' | 'qrImage'>;

const CONNECTION_LABELS: Record<string, string> = {
  offline: 'Sin conexión', connecting: 'Conectando', updating: 'Actualizando', connected: 'Conectado',
};

export function chatRow(chat: LiveChat): WebChat {
  return {
    id: chat.id, title: chat.title, preview: chat.preview, date: Math.floor(chat.lastMessageAt / 1000),
    unread: chat.unread, marked: false, bot: chat.kind === 'bot', type: chat.kind,
    pinned: chat.pinned === true, muted: chat.muted === true, archived: chat.archived === true,
    supported: true, inList: true, ...chat.web,
  };
}

export function messageRow(message: LiveMessage): WebMessage {
  return {
    id: String(message.messageId), chatId: message.chatId, sender: message.sender, text: message.text,
    date: Math.floor(message.sentAt / 1000), outgoing: message.outgoing,
    status: message.kind === 'temporary' ? 'pending' : message.editedAt > 0 || message.kind === 'text' ? 'sent' : 'read',
    edited: message.editedAt > 0, reactions: [], ...message.web,
  };
}

export function projectState(input: {
  chats: LiveChat[]; messages: LiveMessage[]; selfId: string; name: string; active: string;
  connection: string; auth: string; ready: boolean; busy: boolean; chatsBusy: boolean;
  chatsEnd: boolean; typing: string; error: string; notice: string;
  /** `NativeSnapshot.java:20`: `sending`/`uncertain` del chat que se está mirando, no de ninguno. */
  sending?: boolean; uncertain?: boolean;
  historyLoading?: boolean; historyError?: string; historyEnd?: boolean; authReason?: string; historyLatest?: boolean; historyAnchor?: string;
  topic?: WebTopic | null;
  folders?: { id: number; title: string }[]; profilePhoto?: WebMedia | null;
  /** `contract.ts:6`: el estado emoji propio viene del mismo `getMe` que el avatar, con el mismo `null` distinto de «ausente». */
  selfEmojiStatus?: WebEmojiStatus | null;
  sponsored?: WebSponsored[]; sponsoredError?: string;
  authExtras?: WebAuthExtras; /** `TdSession.java:120`: la sesión web lee su recibo de edad y lo trae aquí; sin recibo que leer se proyecta el viejo marco de diseño. */ access?: { checked: true; allowed: boolean; blocked: boolean; expiresAt: number }; /** `NativeSnapshot.java:49`: la sesión web tampoco inventa el saldo; sin nada oído todavía cae a los ceros que escribe `wallet()` cuando `starAmount` vale `null`. */ wallet?: WebWallet;
}): WebState {
  const active = input.chats.find(chat => chat.id === input.active);
  return {
    ready: input.ready, auth: input.auth, consent: true, busy: input.busy,
    connection: CONNECTION_LABELS[input.connection] ?? input.connection, online: input.connection === 'connected',
    error: input.auth === 'unsupported' ? (input.authReason || input.error) : input.error, notice: input.notice, selfId: input.selfId, name: input.name,
    active: input.active, canSend: active?.canSendText === true, sending: input.sending === true, uncertain: input.uncertain === true,
    chatsBusy: input.chatsBusy, chatsEnd: input.chatsEnd, chats: input.chats.map(chatRow), messages: input.messages.map(messageRow),
    folders: (input.folders ?? []).map(folder => ({ id: folder.id, title: folder.title })),
    ...(input.profilePhoto === undefined ? {} : { profilePhoto: input.profilePhoto }),
    ...(input.selfEmojiStatus === undefined ? {} : { emojiStatus: input.selfEmojiStatus }),
    ...(input.authExtras ?? {}),
    history: { loading: input.historyLoading === true, error: input.historyError ?? '', end: input.historyEnd === true, latest: input.historyLatest !== false, anchor: input.historyAnchor ?? '0' },
    topic: input.topic ?? { id: 0, name: '', closed: false },
    typing: input.typing,
    botKeyboard: active?.web?.keyboard ?? null,
    sponsored: input.sponsored ?? [], sponsoredError: input.sponsoredError ?? '',
    wallet: input.wallet ?? { stars: 0, nanostars: 0, premium: false }, access: input.access ?? { checked: true, allowed: true, blocked: false, expiresAt: 0 },
  };
}

/**
 * `MessageExtras.card:58-62`: el emoji animado del mensaje. `emoji` es el glifo escrito por Telegram —la carta
 * `text(emoji.emoji, "✨")` del puente—, `media` la calcomanía proyectada con `NativeSnapshot.sticker` y
 * `interactive` el permiso de tocarlo, que Android fija en `!protect` (`MessageExtras.card:62`) y que aquí es la misma
 * `has_protected_content` / `can_be_saved` / chat secreto de `messageExtra`.
 */
export interface WebExtraAnimatedEmoji { kind: 'animatedEmoji'; emoji: string; media?: WebMedia; interactive: boolean }

/**
 * `NativeSnapshot.richText` (`NativeSnapshot.java:305`): el árbol `RichText` aplanado a cadena. Los offsets son
 * UTF-16 sobre `text`, los mismos que mide `fromTdEntities`, porque la pantalla envuelve las dos marcas con el
 * mismo `FormattedText` y una entidad fuera de rango se pintaría como texto corriente.
 */
export interface WebRichEntity { type: string; offset: number; length: number; url?: string; userId?: string; customEmojiId?: string; unixTime?: number; dateTimeType?: 'relative' | 'absolute' }
/** `NativeSnapshot.java:280` para `PageBlockList`: la fila de la lista, con su casilla y su contenido anidado. */
export interface WebRichListItem { label: string; checkbox: boolean; checked: boolean; blocks: WebRichBlock[] }
/** `NativeSnapshot.java:294` para `PageBlockTable`: la celda, que en el puente puede faltar (`JSONObject.NULL`) y ahí es un hueco de la retícula. */
export interface WebRichCell { text: string; entities: WebRichEntity[]; header: boolean; colspan: number; rowspan: number }
/** `NativeSnapshot.java:296` para `PageBlockRelatedArticles`: el artículo recomendado, con su foto proyectada como cualquier medio. */
export interface WebRichArticle { url: string; title: string; description: string; author: string; date: number; media?: WebMedia }
/** `NativeSnapshot.java:298` para `PageBlockButtonRow`: el botón, muerto cuando Telegram no le puso dirección. */
export interface WebRichButton { text: string; url?: string }
/**
 * `NativeSnapshot.richBlock` (`NativeSnapshot.java:262-299`): las veintitantas formas de bloque de página, cada
 * una con sus claves. Es un solo tipo con todo opcional —como el `RichBlock` de la pantalla— porque el puente
 * elige las claves por `instanceof` y aquí la elección la hace la misma tabla de casos.
 */
export interface WebRichBlock {
  type: string; text?: string; entities?: WebRichEntity[]; size?: number; language?: string; credit?: string; date?: number;
  caption?: string; captionEntities?: WebRichEntity[]; media?: WebMedia; spoiler?: boolean; autoplay?: boolean; looped?: boolean;
  url?: string; author?: string; blocks?: WebRichBlock[]; block?: WebRichBlock; open?: boolean; items?: WebRichListItem[];
  cells?: (WebRichCell | null)[][]; bordered?: boolean; striped?: boolean; compact?: boolean; articles?: WebRichArticle[];
  header?: string; latitude?: number; longitude?: number; buttons?: WebRichButton[]; title?: string; username?: string;
}
/** `NativeSnapshot.rich` (`NativeSnapshot.java:256-261`): el mensaje enriquecido entero. Sin bloques no hay ficha, igual que en el puente. */
export interface WebRichMessage { rtl: boolean; full: boolean; blocks: WebRichBlock[] }

/**
 * `ServiceMessages.dto` (`ServiceMessages.java:34-45`): la pastilla de servicio que pinta `ServiceMessage.tsx`.
 * `kind` elige el icono de la pantalla (`:6`) y `text` es la frase de `info()` recortada a 700 con la elipsis de
 * `NativeSnapshot.limit:552`; `messageId` es lo que habilita el salto (`:16`), y las seis cifras siguientes son
 * las únicas que Android autoriza en `:40` —`count`, `chatId` y `userId` viajan en la lista del puente aunque
 * hoy ningún brazo los escriba, igual que en el teléfono—. `photo` sale de las dos ramas que traen `ChatPhoto`
 * (`:41`) con el nombre de descarga que Android fija en `:42`.
 */
export interface WebServiceInfo {
  kind: string; text: string; photo?: WebMedia; messageId?: string; chatId?: string; userId?: string;
  currency?: string; amount?: number; date?: number; duration?: number; count?: number;
}
