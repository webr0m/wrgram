import { stickerMedia, storyPhotoMedia, storyVideoMedia, type WebExtra, type WebExtraAnimatedEmoji, type WebExtraLocation, type WebMedia } from '@wrgram/telegram';
import { recorta, type TdValue } from './web-text'; // `recorta` es `NativeSnapshot.limit`, el recorte con punto del puente

/**
 * Las tarjetas de contenido que Android lee del mensaje (`MessageExtras.java:37-88`) y que la pantalla ya sabe
 * pintar (`MessageExtraCard.tsx:89-106`). En el puente web faltaba el paso: `mapTdMessage` proyectaba el texto y las
 * reacciones, pero nunca las coordenadas, el contacto ni la historia compartida, así que la tarjeta no se dibujaba y
 * `message.location.open` no tenía de dónde salir.
 *
 * Solo se proyectan los contenidos que TDLib trae escritos dentro del mensaje —ubicación, lugar, contacto e
 * historia— y, desde la ronda DU, el emoji animado (`emojiCard`), cuyo medio sale de `stickerMedia` con la misma
 * decisión de archivo protegido que `MessageExtras.asset` hace contra `NativeSnapshot`. Lo que sigue sin
 * proyectarse es `dice` y `game`: piden su propia tanda de medio y no se inventan con un `media` vacío.
 *
 * `protect` es la señal con la que Android cierra la salida del chat: `has_protected_content`, el `can_be_saved`
 * del mensaje o una conversación secreta (`MessageExtras.card:37` lo recibe ya resumido desde el llamador).
 */

/** `NativeBridge.java:416`, la misma frase de `DesktopLocation.Protected`. */
export const LOCATION_PROTECTED = 'Esta ubicación solo se puede ver dentro de este chat.';

/** `NativeBridge.java:421`, la frase de coordenadas ausentes o fuera de rango. */
export const LOCATION_GONE = 'La ubicación ya no está disponible.';

/** `NativeBridge.java:385` y `NativeBridge.java:390`: la historia que el mensaje compartió ya no está. */
export const STORY_GONE = 'Esta historia ya no está disponible.';

/** `NativeBridge.java:366`: la única negativa de chat que la familia de historias escribe con palabras propias. */
export const STORY_SECRET = 'Los chats secretos no tienen historias compartidas en esta versión.';

/** `NativeBridge.java:429`: la historia existe pero el puente no tiene con qué pintarla —un vídeo, por ejemplo—. */
export const STORY_FORMAT = 'Este formato de historia todavía no está disponible.';

/** Las tres negativas de permisos: `NativeBridge.java:431`, `NativeBridge.java:432` y `NativeBridge.java:433`. */
export const STORY_EDIT = 'Telegram no permite editar esta historia.';
export const STORY_DELETE = 'Telegram no permite eliminar esta historia.';
export const STORY_VISIBILITY = 'Telegram no permite cambiar la visibilidad de esta historia después de caducar.';

/** `NativeBridge.java:284`: pulsar «Reaccionar» sin haber elegido ninguna. */
export const STORY_REACTION_NONE = 'Elige una reacción.';

/**
 * `NativeBridge.java:282`: un `customEmojiId` que pasa de veinte caracteres o que no son hasta diecinueve cifras no
 * es un identificador, y Android lo tira como `IllegalArgumentException` sin frase propia. La web lo dice con la
 * misma cadena con la que `id` rechaza un identificador escrito a mano.
 */
export const STORY_BAD_EMOJI_ID = 'Identificador no válido.';

/** `NativeBridge.java:259`: los cuatro motivos con que Telegram explica que no se puede reaccionar. */
export const STORY_RESTRICTIONS = {
  anonymous: 'Los administradores anónimos no pueden reaccionar.',
  guest: 'Los invitados no pueden reaccionar.',
  restricted: 'Telegram restringió las reacciones en esta historia.',
  other: 'No se puede reaccionar a esta historia.',
};

/** `LiveLocationPolicy.java:50`, es decir `LiveLocationPolicy.NOT_SHARING`: apagar lo que no se encendió. */
export const LIVE_NOT_SHARING = 'No estás compartiendo ninguna ubicación en directo en este chat.';

/** El enlace de Google Maps que `openMessageLocation` (`NativeBridge.java:425`) le pasa al navegador. */
export const MAPS_BASE = 'https://www.google.com/maps/search/?api=1&query=';

/**
 * `NativeSnapshot.text`: la cadena con su palabra de respaldo, recortada a 2048. No se limpia por fuera —Android
 * mira el vacío con `isBlank()` pero enseña lo que escribió Telegram, espacios incluidos—; lo que se recorta es el
 * largo, que es lo que hace `NativeSnapshot.limit`.
 */
function capped(value: unknown, fallback: string): string {
  const text = typeof value === 'string' ? value : '';
  return recorta(text.trim() ? text : fallback, 2048); // `MessageExtras.java:136` cierra con `NativeSnapshot.limit`, y desde HH también aquí
}

/** `MessageExtras.temporary:10-12`: autodestrucción o contenido efímero. */
export function extrasTemporary(message: TdValue | undefined): boolean {
  return Boolean(message?.self_destruct_type) || Boolean(message?.ephemeral_content);
}

/** Las dos coordenadas que TDLib escribe dentro de `Location`. */
export type LocationPoint = { latitude: number; longitude: number };

/** `MessageExtras.coordinates:116-126`: las coordenadas del contenido, venga por venga. */
export function messageCoordinates(content: TdValue | undefined): LocationPoint | null {
  const kind = String(content?._ ?? '');
  if (kind === 'messageLocation') return (content?.location ?? null) as LocationPoint | null;
  if (kind === 'messageVenue') return (content?.venue?.location ?? null) as LocationPoint | null;
  if (kind === 'messageLiveLocation') return (content?.location?.location ?? null) as LocationPoint | null;
  return null;
}

/** `MessageExtras.validLocation:129-131`: el rango que Telegram admite, todo lo demás es basura. */
export function validLocation(point: unknown): boolean {
  const source = (point ?? {}) as LocationPoint;
  const latitude = Number(source.latitude), longitude = Number(source.longitude);
  return Number.isFinite(latitude) && Number.isFinite(longitude) && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;
}

/** La dirección del mapa, con el mismo orden latitud,longitud que escribe Android. */
export function mapsUrl(point: { latitude: number; longitude: number }): string {
  return `${MAPS_BASE}${Number(point.latitude)},${Number(point.longitude)}`;
}

/**
 * `NativeBridge.openMessageLocation:411-425` entero menos el navegador: la fila, su chat, las dos negativas en su
 * orden y la dirección que la pantalla abrirá. Devuelve el enlace para que la persona lo vea, no un `true` que
 * prometa que alguien más lo abrió —y en la web nadie más puede abrirlo: lo hace el navegador con esta dirección.
 */
export function locationOpenLink(message: TdValue | undefined, chat: TdValue | undefined): { url: string } | { error: string } {
  if (extrasTemporary(message) || message?.can_be_saved === false || !chat
    || chat.has_protected_content === true || chat.type?._ === 'chatTypeSecret') {
    return { error: LOCATION_PROTECTED };
  }
  const point = messageCoordinates(message?.content);
  if (!validLocation(point)) return { error: LOCATION_GONE };
  return { url: mapsUrl(point!) };
}

/**
 * `NativeBridge.stopLiveLocation:4920-4923`. Cuatro situaciones se cierran con la misma frase de
 * `LiveLocationPolicy.NOT_SHARING` —fila que no está, contenido que ya no es una ubicación, mensaje recibido y
 * chat distinto del abierto— y la quinta, el tiempo agotado, se niega aparte. Cadena vacía es «se puede apagar».
 */
export function liveStopError(message: TdValue | undefined, active: boolean): string {
  if (!message || String(message.content?._ ?? '') !== 'messageLiveLocation' || message.is_outgoing !== true || !active) return LIVE_NOT_SHARING;
  return Number(message.content.expires_in ?? 0) > 0 ? '' : LOCATION_GONE;
}

/**
 * `LiveLocationPolicy.java:22-32`, las tres cotas con las que el puente mide la duración y el rumbo. Lo que no
 * viaja es el reloj del refresco (`TICK_MS`, `PUSH_MIN_MS`, `PUSH_MIN_METERS` y `FIX_MAX_AGE_MS` de `:39-45`): esas
 * cuatro cifras gobiernan un sensor que solo existe en el teléfono, y el gateway no tiene con qué mirar el suyo —ver
 * la divergencia escrita en el brazo `location.live.start` de `web-operations.ts`.
 */
export const LIVE_MIN_PERIOD = 60;
export const LIVE_MAX_PERIOD = 86_400;
/** El `Integer.MAX_VALUE` con el que la librería entiende «sin límite» (`:26`), y con el que la pantalla pinta 0. */
export const LIVE_PERMANENT = 2147483647;
/** `:32`, medido sobre `TdApi.java:46978`: «1-360; 0 if unknown». */
export const LIVE_MAX_HEADING = 360;

/** `LiveLocationPolicy.java:48`: la compartida que ya está abierta, dicha antes de mirar el periodo (`NativeBridge.java:4830`). */
export const LIVE_ALREADY = 'Ya estás compartiendo una ubicación en directo. Detenla antes de empezar otra.';
/** `LiveLocationPolicy.java:52`: el periodo fuera de la cota de la librería. */
export const LIVE_BAD_PERIOD = 'Elige una duración entre 1 minuto y 24 horas.';
/** `NativeBridge.java:4831`: dos solicitudes de ubicación abiertas a la vez en el mismo puente. */
export const LIVE_IN_FLIGHT = 'Ya hay una solicitud de ubicación en curso.';

/**
 * `LiveLocationPolicy.period:66-70` sobre `validPeriod:61-63`: entre el minuto y el día, o el valor de «sin límite».
 * La pantalla ofrece cuatro botes (`DURATIONS` de `:29`) y `liveLocation.ts` son los mismos, pero la regla del
 * puente es la cota, y el brazo web responde a la cota: un `period` de 120 se acepta aquí como se acepta en Android.
 */
export function livePeriod(value: unknown): number | string {
  const period = Number(value ?? 0);
  if (!Number.isSafeInteger(period)) return LIVE_BAD_PERIOD;
  return period === LIVE_PERMANENT || (period >= LIVE_MIN_PERIOD && period <= LIVE_MAX_PERIOD)
    ? period : LIVE_BAD_PERIOD;
}

/**
 * `LiveLocationPolicy.heading:76-81`: el rumbo que no se conoce es 0, y 0 no es «hacia el norte». `web-location.ts`
 * manda el `heading` del `GeolocationCoordinates`, que ya vale `null` cuando el sensor no lo sabe.
 */
export function liveHeading(value: unknown): number {
  const degrees = Math.round(Number(value ?? 0));
  if (!Number.isFinite(degrees) || degrees <= 0) return 0;
  return Math.min(degrees, LIVE_MAX_HEADING);
}

/** `LiveLocationPolicy.expiresAt:87-90`: con permanente no hay cuenta atrás, así que el fotograma dice 0. */
export function liveExpiresAt(sentAt: number, period: number): number {
  return period === LIVE_PERMANENT || period <= 0 ? 0 : sentAt + period;
}

/** `MessageExtras.location:110-114`, con las coordenadas solo cuando son de verdad. */
function locationCard(point: TdValue | null, title: string, address: string, canOpen: boolean): WebExtraLocation {
  const card: WebExtraLocation = { kind: 'location', title, address, canOpen };
  if (point && validLocation(point)) {
    card.latitude = Number(point.latitude);
    card.longitude = Number(point.longitude);
  }
  return card;
}

/** `MessageExtras.contactName:137-140`. */
function contactName(contact: TdValue | null | undefined): string {
  if (!contact) return 'Contacto';
  return capped(`${capped(contact.first_name, '')} ${capped(contact.last_name, '')}`.trim(), 'Contacto');
}

/**
 * La tarjeta del mensaje, o nada cuando el contenido no es de los que se proyectan. `date` es el `date` del mensaje,
 * que Android suma al periodo vivo para calcular cuándo deja de actualizarse (`MessageExtras.card:42-44`).
 */
export function messageExtra(message: TdValue | undefined, chat: TdValue | undefined): WebExtra | undefined {
  if (!message || extrasTemporary(message)) return undefined;
  const content = message.content;
  const protect = chat?.has_protected_content === true || message.can_be_saved === false || chat?.type?._ === 'chatTypeSecret';
  const kind = String(content?._ ?? '');
  if (kind === 'messageLiveLocation') {
    const live = content.location ?? null;
    const expiresIn = Number(content.expires_in ?? 0);
    const expiresAt = expiresIn <= 0 || !live ? 0 : Math.floor(Number(message.date ?? 0)) + Number(live.live_period ?? 0);
    return { ...locationCard(live?.location ?? null, 'Ubicación en vivo', '', !protect), live: true, expiresAt,
      canStop: message.is_outgoing === true && expiresIn > 0 };
  }
  if (kind === 'messageLocation') return locationCard(content.location, 'Ubicación', '', !protect);
  if (kind === 'messageVenue') {
    const venue = content.venue ?? null;
    if (!venue) return locationCard(null, 'Lugar', '', false);
    return locationCard(venue.location, capped(venue.title, 'Lugar'), capped(venue.address, ''), !protect);
  }
  if (kind === 'messageContact') {
    const contact = content.contact ?? null;
    const userId = Number(contact?.user_id ?? 0);
    return { kind: 'contact', name: contactName(contact), phone: capped(contact?.phone_number, ''),
      userId: userId > 0 ? String(userId) : '', canCopy: !protect };
  }
  if (kind === 'messageStory') return { kind: 'story', mention: content.via_mention === true };
  return emojiCard(message, protect);
}

/**
 * `NativeBridge.java:385` y `NativeBridge.java:390`: la historia que el mensaje compartió ya no está. Vale para la
 * fila efímera, para la que no es una historia y para la que no dejó a dónde ir.
 */
export function sharedStoryTarget(message: TdValue | undefined): { chat: string; story: number } | { error: string } {
  if (extrasTemporary(message) || String(message?.content?._ ?? '') !== 'messageStory') return { error: STORY_GONE };
  const content = message!.content;
  const chat = Number(content.story_poster_chat_id ?? 0);
  const story = Number(content.story_id ?? 0);
  if (!Number.isSafeInteger(chat) || chat <= 0 || !Number.isSafeInteger(story) || story <= 0) return { error: STORY_GONE };
  return { chat: String(chat), story };
}

/**
 * Las dos ramas de `NativeSnapshot.storyMedia`: la foto de `:425`, con la talla que cabe en 1280, y el vídeo de `:426`,
 * anunciado como documento para que lo baje `/media/:id` por su camino de archivo (`tdlib.ts:2163`), que es el único
 * que no le pide a los bytes la firma de una imagen. La tercera forma de TDLib, `storyContentUnsupported`, no tiene con
 * qué pintarse y sigue negándose con la frase de `NativeBridge.java:429`, igual que el puente cuando `storyMedia` sale nulo.
 */
export function storyMedia(story: TdValue | undefined): WebMedia | undefined {
  const content = story?.content, kind = String(content?._ ?? '');
  if (kind === 'storyContentVideo') return storyVideoMedia(content.video); // `NativeSnapshot.java:426`, con su carátula y su pie
  return kind === 'storyContentPhoto' ? storyPhotoMedia(content.photo, 'Historia') : undefined;
}

/** `NativeBridge.java:429`: el pie de la historia, recortado a los 1000 que enseña el puente de Android. */
export function storyCaption(story: TdValue | undefined): string {
  return recorta(String(story?.caption?.text ?? ''), 1000); // `NativeBridge.java:429` y `:443` lo recortan con punto, no en seco
}

/** La pareja con la que Android recuerda qué historias abrió esta sesión (`NativeBridge.java:365`). */
export function storyKey(chatId: string, storyId: number): string { return `${chatId}:${storyId}`; }

/**
 * El cuerpo de `OpenStory` (`NativeBridge.java:429`), en el camelCase que lee `contract.ts:59`. `chatId` es el chat
 * por el que se pidió, no el del autor: con esa clave se vuelve a entrar para cerrarla y con esa clave cuenta Android
 * su lista de vistas.
 */
export function storyOpenDto(story: TdValue, chatId: string, storyId: number, media: WebMedia) {
  return {
    id: storyId, chatId, posterChatId: String(story.poster_chat_id ?? chatId), caption: storyCaption(story), media,
    canEdit: story.can_be_edited === true, canDelete: story.can_be_deleted === true,
    canToggleProfile: story.can_toggle_is_posted_to_chat_page === true,
    isPostedToChatPage: story.is_posted_to_chat_page === true, canArchive: story.can_be_added_to_album === true,
  };
}

/**
 * `NativeBridge.java:279-285`: borrar reacción es mandar nulo, un emoji personalizado son hasta veinte caracteres
 * de los que valen diecinueve cifras, y sin ninguna de las dos el puente se niega con su frase.
 */
export function storyReactionType(params: TdValue): { type: TdValue | null } | { error: string } {
  if (params.remove === true) return { type: null };
  const custom = String(params.customEmojiId ?? '');
  if (custom) {
    if (custom.length > 20 || !/^[0-9]{1,19}$/.test(custom)) return { error: STORY_BAD_EMOJI_ID };
    return { type: { _: 'reactionTypeCustomEmoji', custom_emoji_id: custom } };
  }
  const emoji = String(params.emoji ?? '');
  if (!emoji) return { error: STORY_REACTION_NONE };
  return { type: { _: 'reactionTypeEmoji', emoji: emoji.slice(0, 32) } };
}

/** `NativeBridge.java:272-275`: la única forma de reacción que el puente sabe reenviar. */
function reactionWire(type: TdValue | undefined): TdValue | undefined {
  const kind = String(type?._ ?? '');
  if (kind === 'reactionTypeEmoji') return { kind: 'emoji', emoji: String(type!.emoji ?? '') };
  if (kind === 'reactionTypeCustomEmoji') return { kind: 'custom', customEmojiId: String(type!.custom_emoji_id ?? '') };
  return undefined;
}

/** `NativeBridge.java:265-270`: se cae la reacción sin tipo reconocible, y `needsPremium` viaja siempre. */
function reactionList(items: TdValue[] | undefined): TdValue[] {
  return (items ?? []).flatMap((item: TdValue) => {
    const type = reactionWire(item?.type);
    return type ? [{ ...type, needsPremium: item.needs_premium === true }] : [];
  });
}

/**
 * `NativeBridge.java:255-264`. La lista la publica Telegram (`getStoryAvailableReactions` con veinte
 * opciones); lo único que traduce el puente es el motivo por el que no se puede reaccionar.
 */
export function storyReactionsDto(available: TdValue): TdValue {
  const reason = String(available?.unavailability_reason?._ ?? '');
  const restriction = available?.unavailability_reason
    ? reason === 'reactionUnavailabilityReasonAnonymousAdministrator' ? STORY_RESTRICTIONS.anonymous
      : reason === 'reactionUnavailabilityReasonGuest' ? STORY_RESTRICTIONS.guest
        : reason === 'reactionUnavailabilityReasonRestricted' ? STORY_RESTRICTIONS.restricted
          : STORY_RESTRICTIONS.other
    : '';
  return {
    top: reactionList(available?.top_reactions), recent: reactionList(available?.recent_reactions),
    allowCustom: available?.allow_custom_emoji === true, ...(restriction ? { restriction } : {}),
  };
}

/** `NativeBridge.java:296`, el `actor_id` de TDLib: una pareja tipo e identificador, no un número suelto. */
export function storyActorKey(actor: TdValue | undefined): string {
  return `${String(actor?._ ?? '')}:${String(actor?.user_id ?? actor?.chat_id ?? '')}`;
}

/**
 * `TdSession.java:1316-1323`: las cuatro palabras con las que el puente nombra al autor de una interacción. No hay
 * nombre vacío en Android, y aquí tampoco: quien resuelve el autor decide la de relleno, la pantalla sólo pinta.
 */
export const STORY_ACTOR = {
  self: 'Tú',
  missingUser: 'Usuario de Telegram',
  missingChat: 'Conversación',
  other: 'Telegram',
};

/**
 * `NativeBridge.java:289-306`. La pantalla pinta «N vistas · R reacciones · F reenvíos» y una lista de tres clases de
 * fila; el nombre lo pone `nameOf` ya resuelto —una cadena escrita por Telegram, nunca la que escribió el visitante—.
 */
export function storyInteractionsDto(result: TdValue, nameOf: (actor: TdValue) => string): TdValue {
  const items = (Array.isArray(result?.interactions) ? result.interactions : []).map((item: TdValue) => {
    const kind = String(item?.type?._ ?? '');
    const type = kind === 'storyInteractionTypeForward' ? 'forward' : kind === 'storyInteractionTypeRepost' ? 'repost' : 'view';
    const chosen = reactionWire(item?.type?.chosen_reaction_type);
    return {
      name: nameOf(item?.actor_id), date: Number(item?.interaction_date ?? 0) || 0, type,
      ...(type === 'view' && chosen ? { emoji: chosen.emoji ?? '', customEmojiId: chosen.customEmojiId ?? '' } : {}),
    };
  });
  return {
    total: Number(result?.total_count ?? 0) || 0, forwards: Number(result?.total_forward_count ?? 0) || 0,
    reactions: Number(result?.total_reaction_count ?? 0) || 0, next: String(result?.next_offset ?? ''), items,
  };
}

/**
 * `NativeBridge.java:396-408`: el emoji animado se juega igual en el teléfono y en la web. La frase de `:401` es la
 * única negativa del brazo —seis guardas, un solo mensaje— y `:405-408` no devuelve error nunca: si TDLib responde
 * 404, si la cuenta cambió o si la conversación dejó de ser la abierta, el puente calla con `ok(null)` y la pantalla
 * se queda con la animación que ya tenía.
 */
export const EMOJI_NO_EFFECT = 'Este emoji no tiene un efecto interactivo disponible.';

/**
 * `MessageExtras.card:58-62`. El glifo viene escrito dentro del mensaje —`text(emoji.emoji, "✨")` de `:60`— y el
 * medio es la calcomanía proyectada por `NativeSnapshot.sticker:446-453` a través de `asset:98-99`, que bajo
 * `restrict` marca el archivo como no exportable (`restricted:102-108`). `interactive` es `!protect` (`:62`): el
 * botón de reproducir solo se pinta donde el efecto se puede volver a pedir.
 */
export function emojiCard(message: TdValue, protect: boolean): WebExtraAnimatedEmoji | undefined {
  const content = message?.content;
  if (String(content?._ ?? '') !== 'messageAnimatedEmoji') return undefined;
  const sticker = stickerMedia(content.animated_emoji?.sticker);
  const media = protect && sticker ? { ...sticker, exportable: false } : sticker;
  return { kind: 'animatedEmoji', emoji: capped(content.emoji, '✨'), interactive: !protect, ...(media ? { media } : {}) };
}

/**
 * Las seis guardas de `NativeBridge.java:399-400`, en el orden del puente y con una sola frase: fila efímera,
 * contenido que no es un emoji animado, mensaje que no se puede guardar, chat que no está, chat protegido y chat
 * secreto. Android lee `canBeSaved` de la fila que ya tiene; aquí se vuelve a consultar Telegram, como en
 * `message.location.open`, porque el mensaje pudo protegerse después de dibujarse la tarjeta.
 */
export function emojiPlayBlocked(message: TdValue | undefined, chat: TdValue | undefined): boolean {
  return extrasTemporary(message) || String(message?.content?._ ?? '') !== 'messageAnimatedEmoji'
    || message?.can_be_saved === false || !chat || chat.has_protected_content === true || chat.type?._ === 'chatTypeSecret';
}

/** `NativeBridge.java:404`: el clic, con los dos ids que pide la schema y nada más. */
export function clickEmojiQuery(chat: string | number, message: number): TdValue {
  return { _: 'clickAnimatedEmojiMessage', chat_id: chat, message_id: message };
}
