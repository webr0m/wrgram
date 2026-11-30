import { animationMedia, stickerMedia, thumbnailMedia, type WebMedia } from '@wrgram/telegram'; import { secretReady } from './web-secret';
import { recorta, type TdValue } from './web-text'; // HH: `recorta` es `NativeSnapshot.limit`, la poda con punto del puente

/**
 * El catálogo de expresiones de `NativeCatalog.java`: las dos pestañas que Telegram sabe llenar —stickers y GIF— y
 * la regla por la que una baldosa se puede enviar. La regla no es cosmética: `:13` del archivo lo dice con su
 * primera línea, «Only native-registered results can become a send operation», y de ahí sale todo lo demás. Quien
 * lista recibe una clave opaca (`mint`, `:111`) y quien envía devuelve esa clave; el contenido lo eligió TDLib, no
 * la pantalla, así que no hay manera de mandarle al puente un `file_id` escrito a mano ni una URL de GIF ajena.
 *
 * Lo que **no** viaja es la tercera fuente de GIF: `GiphySource` baja el archivo al caché del teléfono
 * (`NativeCatalog.java:19`), lo guarda (`:119`) y lo sube como `InputFileLocal` (`:122`). El gateway no escribe
 * rutas del miniPC en nombre de un visitante, así que la fuente se niega por su nombre y la pantalla no la ofrece
 * fuera de Android. Tampoco viaja la guarda de `:117`, que pide `TdSession.uncertainSends` (`TdSession.java:64`),
 * el registro de envíos que caducaron sin confirmación: el puente web no lo lleva —cada escritura suya responde con
 * su propio «Telegram no confirmó el envío. Comprueba el chat antes de repetirlo.» (`web-operations.ts:1519`) y
 * Android, que sí lo lleva, lo cuenta en la pantalla con `sending`/`uncertain`—. Sin registro no hay guarda que
 * simular, así que aquí no está y se dice: la divergencia es que la web puede dejar repetir un GIF cuya primera
 * entrega siga en vuelo, mientras que Android obliga a mirar el historial antes de insistir.
 */

/** Las dos pestañas que el puente atiende; `NativeCatalog.java:24`, `:42` y el «Selector no disponible» de `:54`. */
export const CATALOG_TABS = ['sticker', 'gif'];

/**
 * Los cinco cortes de `BridgePolicy.text` con los que el puente lee sus parámetros (`NativeBridge.java:839-840`):
 * `tab` en diez, `query` en cien, `setId` en cuarenta, `source` en veinte y `key` en ochenta. Un campo más largo no
 * se recorta: se rechaza, que es lo que hace `BridgePolicy.text` y lo que hace aquí `text` de `web-operations.ts`.
 */
export const CATALOG_FIELDS = { tab: 10, query: 100, setId: 40, source: 20, key: 80 };

/** Cien baldosas por lista (`NativeCatalog.java:44` y `:61`), sesenta resultados del bot de GIF (`:51`). */
export const CATALOG_ITEMS = 100;
export const CATALOG_INLINE_ITEMS = 60;
/** El `limit` de `SearchStickers` (`:79`); `GetPremiumStickers` pide los mismos sesenta (`:82`). */
export const CATALOG_SEARCH_LIMIT = 60;
/** Las quinientas selecciones vivas del `LinkedHashMap` de `:17`, recortadas desde la más vieja (`:111`). */
export const CATALOG_SELECTIONS = 500;

/** `NativeCatalog.java:21`: sin cuenta lista no hay catálogo, y aquí tampoco hay cuenta que conectar. */
export const CATALOG_ACCOUNT = 'Conecta tu cuenta para cargar el catálogo real.';
/** `NativeCatalog.java:39`, cuando los packs llegan pero no se pueden proyectar. */
export const CATALOG_PACKS = 'No se pudieron preparar los packs de stickers.';
/** `NativeCatalog.java:54`: la pestaña que el puente no implementa. */
export const CATALOG_SELECTOR = 'Selector no disponible.';
/** `NativeCatalog.java:46`: la opción `animation_search_bot_username` no llega como cadena con nombre. */
export const CATALOG_GIF_BOT = 'Telegram no ha configurado un bot de GIF.';
/** `NativeCatalog.java:49`: el usuario de esa opción no es un chat privado. */
export const CATALOG_GIF_CHAT = 'Bot de GIF no disponible.';
/** `NativeCatalog.java:51`, la búsqueda inline que no cuajó. */
export const CATALOG_GIF_SEARCH = 'No se pudo preparar la búsqueda de GIF.';
/** `NativeCatalog.java:44`, los GIF guardados que no se pudieron armar. */
export const CATALOG_GIF_SAVED = 'No se pudieron preparar tus GIF.';
/** `NativeCatalog.java:75`, la lista de stickers que no se pudo proyectar. */
export const CATALOG_STICKERS = 'No se pudo preparar el catálogo de stickers.';
/** `NativeCatalog.java:81`: la pestaña Premium sin Premium, negada antes de preguntar a Telegram. */
export const CATALOG_PREMIUM_SET = 'Este catálogo requiere Telegram Premium.';
/** `NativeCatalog.java:86`: un `setId` que no es un int64 positivo, medido en texto para no perder precisión. */
export const CATALOG_BAD_SET = 'Pack no válido.';
/** `NativeCatalog.java:87`: un pack instalado en otro teléfono no vale aquí. */
export const CATALOG_NOT_INSTALLED = 'El pack debe estar instalado en tu cuenta.';
/** `NativeCatalog.java:115`, las cinco razones de una sola frase: clave, chat, tema, conversación y permiso. */
export const CATALOG_STALE = 'Selección caducada o envío no permitido en este chat.';
/** `NativeCatalog.java:116`. */
export const CATALOG_PREMIUM_STICKER = 'Este sticker requiere Telegram Premium.';
/** La fuente que el puente no baja ni sube desde el disco (`NativeCatalog.java:43`, `:118-131`, `GiphySource.java:24`). */
export const CATALOG_GIPHY = 'El catálogo de Giphy está disponible en Android, que es donde se descarga el archivo.';

/**
 * `NativeCatalog.loadStickers:77-90`. Las cinco ramas en el orden en que el puente las prueba: la búsqueda manda
 * sobre todo, luego Premium —con su negativa por delante, antes de preguntar a Telegram (`:81`)—, luego favoritos
 * (`:83`), luego recientes (`:84`) y al final el pack por identificador, que exige estar instalado (`:87`). El
 * `searchStickers` lleva `emojis` vacío y los dos códigos de idioma con los que Android escribe la consulta (`:79`).
 */
export function stickerSource(query: string, set: string, installed: Set<string>, premium: boolean): { request: TdValue } | { error: string } {
  if (query) {
    return { request: {
      _: 'searchStickers', sticker_type: { _: 'stickerTypeRegular' }, emojis: '', query: query.slice(0, CATALOG_FIELDS.query),
      input_language_codes: ['es', 'en'], limit: CATALOG_SEARCH_LIMIT,
    } };
  }
  if (set === 'premium') return premium ? { request: { _: 'getPremiumStickers', limit: CATALOG_SEARCH_LIMIT } } : { error: CATALOG_PREMIUM_SET };
  if (set === 'favorites') return { request: { _: 'getFavoriteStickers' } };
  if (!set) return { request: { _: 'getRecentStickers', is_attached: false } };
  // `NativeCatalog.java:86` es `Long.parseLong(set)`: el id del set es un int64 que TDLib devuelve en texto, y pasarlo por `Number` lo redondea y lo declara inválido para casi todo pack real.
  if (!/^[1-9]\d{0,19}$/.test(set) || BigInt(set) > BigInt('9223372036854775807')) return { error: CATALOG_BAD_SET };
  if (!installed.has(set)) return { error: CATALOG_NOT_INSTALLED };
  return { request: { _: 'getStickerSet', set_id: set } };
}

/** `ChatAccessPolicy.canPost:8-14`: solo un canal donde la cuenta es creadora miembro o puede publicar. */
function canPost(group: TdValue | undefined): boolean {
  if (!group || group.is_channel !== true) return false;
  if (group.status?._ === 'chatMemberStatusCreator') return group.status.is_member === true;
  if (group.status?._ !== 'chatMemberStatusAdministrator') return false;
  return group.status.rights?.can_post_messages === true;
}

/** `ChatAccessPolicy.isAdmin:16-20`: propietario miembro o administrador, sin mirar los derechos. */
function isAdmin(group: TdValue | undefined): boolean {
  if (!group) return false;
  if (group.status?._ === 'chatMemberStatusCreator') return group.status.is_member === true;
  return group.status?._ === 'chatMemberStatusAdministrator';
}

/**
 * `TdSession.canSendExpressions:745-752`, la regla con la que Android decide si la pestaña de stickers y GIF tiene
 * sentido en este chat y con la que `NativeSnapshot.java:103` pinta la fila del chat. Un supergrupo donde la cuenta
 * es administradora —o puede publicar, si es canal— escribe aunque los permisos por defecto digan lo contrario; en
 * el resto manda `can_send_other_messages`, y un chat sin permisos escritos se deja enviar.
 */
export function chatSendsExpressions(chat: TdValue | undefined, supergroup: TdValue | undefined): boolean {
  if (!chat) return false;
  if (chat.type?._ === 'chatTypeSupergroup') {
    const channel = chat.type.is_channel === true;
    if (supergroup && (channel ? canPost(supergroup) : isAdmin(supergroup))) return true;
  }
  return chat.permissions == null || chat.permissions.can_send_other_messages === true;
}

/**
 * `TdSession.canSend:730-744`, la otra mitad de la guarda de `NativeCatalog.send:115`: que en esta conversación se
 * pueda escribir en absoluto. El canal manda por `canPost` y un grupo por `isAdmin`, con los permisos de miembro
 * como respaldo. Un chat secreto responde `ChatAccessPolicy.secretReady:7` desde la ronda DZ: en Android el
 * `TdSession.canSend:733` corta por el estado del acuerdo de clave y no por los permisos del chat, así que
 * aquí se corta igual —`pending` y `closed` no escriben, `ready` sí, y la fila lo dice con su frase.
 */
export function chatSendsText(chat: TdValue | undefined, supergroup: TdValue | undefined, secret?: TdValue): boolean {
  if (!chat) return false;
  if (chat.type?._ === 'chatTypeSecret') return secretReady(secret);
  const member = chat.permissions == null || chat.permissions.can_send_basic_messages === true;
  if (chat.type?._ === 'chatTypeSupergroup') {
    if (chat.type.is_channel === true) return supergroup ? canPost(supergroup) : member;
    if (supergroup && isAdmin(supergroup)) return true;
  }
  return member;
}

/**
 * Lo que `NativeCatalog.mint` guarda bajo la clave (`:18`): el chat y el tema para los que se listó, y una de las
 * dos cosas que se pueden enviar —el contenido ya armado (`:132`, `sendContent`) o la pareja consulta-resultado del
 * bot de GIF (`:51`, `sendInline`)—. El union no deja ver la tercera posibilidad, la de un vale sin nada que
 * mandar, que en Android sí existe como campo nulo y aquí no: las tres funciones que fabrican una selección
 * escriben contenido o escriben consulta, y ninguna deja las dos vacías.
 */
export type CatalogSelection = { chat: string; topic: number; premium?: boolean } & (
  { content: TdValue; query?: undefined; result?: undefined } | { query: string; result: string; content?: undefined }
);

/**
 * `NativeCatalog.send:113-116`, en el orden en que el puente lo lee: primero la selección y su destino, luego
 * Premium. `:117` queda fuera, y el porqué está escrito arriba, en la cabecera del archivo. Devuelve cadena vacía
 * cuando se puede enviar, como hacen `liveStopError` y `botPublishProblem`.
 */
export function selectionProblem(
  selection: CatalogSelection | undefined,
  state: { chat: string; topic: number; canSend: boolean; expressions: boolean; premium: boolean },
): string {
  if (!selection || selection.chat !== state.chat || selection.topic !== state.topic || !state.canSend || !state.expressions) return CATALOG_STALE;
  if (selection.premium && !state.premium) return CATALOG_PREMIUM_STICKER;
  return '';
}

/**
 * El pack tal lo arma `NativeCatalog.java:30-37`: `id` en texto porque viaja por JSON, el título que escribió
 * Telegram, el emoji de la portada (`:34`) y la miniatura —`dto.thumbnail(info.thumbnail)` primero, la portada del
 * pack después (`:35-36`)—. Un pack sin ninguna de las dos sale sin `thumbnail`, y la pantalla pinta el emoji.
 */
export function catalogPack(info: TdValue): TdValue {
  const title = String(info.title ?? '');
  const cover = Array.isArray(info.covers) ? info.covers[0] : undefined;
  const pack: TdValue = { id: String(info.id ?? ''), title: recorta(title, 128) }; // `NativeBridge.java:4990` y `:4991` recortan el título del set con punto
  if (cover?.emoji) pack.emoji = String(cover.emoji);
  const media = thumbnailMedia(info.thumbnail, title) ?? stickerMedia(cover);
  if (media) pack.thumbnail = media;
  return pack;
}

/**
 * La fila de un sticker (`NativeCatalog.java:60-73`): el `premiumAnimation` de `full_type` es lo que hace que
 * Android la pinte bloqueada (`:65`), el rótulo sale del emoji con la forma de `:71` y el contenido ya queda armado
 * con las dimensiones que TDLib anunció (`:66-70`) para que al enviar no se le pida nada a la pantalla.
 */
export function catalogSticker(sticker: TdValue): { label: string; emoji: string; premium: boolean; media?: WebMedia; selection: CatalogSelection } {
  const emoji = String(sticker.emoji ?? '');
  const premium = sticker.full_type?._ === 'stickerFullTypeRegular' && sticker.full_type.premium_animation != null;
  const width = Number(sticker.width) || 0, height = Number(sticker.height) || 0;
  return {
    label: emoji ? `Sticker ${emoji}` : 'Sticker', emoji, premium, media: stickerMedia(sticker),
    selection: {
      chat: '', topic: 0, premium,
      content: { _: 'inputMessageSticker', emoji, sticker: {
        _: 'inputSticker', thumbnail: null, width, height,
        sticker: { _: 'inputFileId', id: String(sticker.sticker?.id ?? '') },
      } },
    },
  };
}

/**
 * La fila de un GIF guardado (`NativeCatalog.java:44`): «GIF» como rótulo, la proyección de `animationMedia`
 * (`NativeSnapshot.java:455-459`) y el contenido con el identificador del archivo, la duración y las dos medidas que
 * Telegram conoce (`:44`), con pie vacío y sin spoiler porque una baldosa del catálogo no lleva texto.
 */
export function catalogAnimation(animation: TdValue): { label: string; media?: WebMedia; selection: CatalogSelection } {
  return {
    label: 'GIF', media: animationMedia(animation),
    selection: {
      chat: '', topic: 0,
      content: { _: 'inputMessageAnimation', show_caption_above_media: false, has_spoiler: false,
        caption: { _: 'formattedText', text: '', entities: [] },
        animation: { _: 'inputAnimation', thumbnail: null, added_sticker_file_ids: [],
          duration: Number(animation.duration) || 0, width: Number(animation.width) || 0, height: Number(animation.height) || 0,
          animation: { _: 'inputFileId', id: String(animation.animation?.id ?? '') } } },
    },
  };
}

/**
 * La fila del bot de GIF (`NativeCatalog.java:51`): del lote inline no se guarda ningún archivo, se guarda la pareja
 * `inlineQueryId`-`id` con la que TDLib resuelve el resultado en el momento de enviar, y la multimedia que se pinta
 * es la del `Animation` que el bot devolvió.
 */
export function catalogInlineResult(queryId: string, resultId: string, animation: TdValue): { label: string; media?: WebMedia; selection: CatalogSelection } {
  return { label: 'GIF', media: animationMedia(animation), selection: { chat: '', topic: 0, query: queryId, result: resultId } };
}
