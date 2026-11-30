import { TelegramGatewayError } from './tdlib';
import type { WebOperationContext } from './web-operations';
import { recorta, type TdValue } from './web-text';

/**
 * Los álbumes de historias de la web: `NativeBridge.java:434-446`, los nueve brazos que el despacho reparte en
 * `:709-717`. Hasta esta ronda los nueve nombres existían en `web-operations.ts` pero leían otras claves y
 * devolvían el objeto crudo de TDLib, así que la pantalla —que comparte bundle con Android y manda `albumId`,
 * `storyId`, `storyIds` y `albumIds`— recibía un rechazo de parámetros y pintaba «Telegram no devolvió la
 * información solicitada». Aquí se copia el puente entero: las claves, el orden de las comprobaciones, los topes,
 * las frases y la forma de la respuesta.
 *
 * **De quién son los álbumes.** `:438` no usa la conversación abierta: abre `CreatePrivateChat(session.selfId,false)`
 * y trabaja sobre ese chat, que es «Mensajes guardados». Los álbumes personales viven ahí, y pedirlos en el chat
 * activo devuelve los de otra cuenta —o una lista vacía— aunque la pantalla diga «tus álbumes». Los nueve brazos
 * pasan por `savedChat`, y el `chatId` que viaja en cada fila de historia es el de ese chat (`:443`), no el del
 * autor de la historia, porque es el identificador con el que Android vuelve a abrirla desde el álbum.
 *
 * **Qué no viaja.** Ninguna escritura fuera de los álbumes: crear, renombrar, borrar y ordenar álbumes, añadir y
 * quitar historias y ordenar las del álbum son las siete escrituras del puente; las dos guardas de `:444` se copian —la
 * historia tiene que ser de esta cuenta y Telegram tiene que permitir guardarla—. El `schedule()` que Android
 * llama tras cada escritura es aquí `refreshChat` sobre el chat guardado, que es lo que vuelve a leer el estado
 * para la pantalla; `list` y `stories` son lecturas y no refrescan nada.
 */

/** `NativeBridge.java:435`: `BridgePolicy.text(params,"name",12)`, el nombre del álbum. */
export const ALBUM_NAME_MAX = 12;
/** `:437`: `NativeSnapshot.limit(album.name,24)`, el nombre tal y como se pinta. */
export const ALBUM_DTO_NAME = 24;
/** `:442`: de uno a cincuenta identificadores en el nuevo orden de álbumes. */
export const ALBUM_ORDER_MAX = 50;
/** `:446` con `storyIds(params,"storyIds",200)`: el tope de historias que se mueven al inicio. */
export const ALBUM_STORY_ORDER_MAX = 200;
/** `:443`: `GetStoryAlbumStories(saved.id,albumId,offset,50)`, cincuenta por página. */
export const ALBUM_PAGE = 50;
/** `:443`: `requested<0||requested>5000?0:requested`, el desplazamiento se devuelve a cero fuera de ese margen. */
export const ALBUM_OFFSET_MAX = 5000;
/** `:443`: `NativeSnapshot.limit(story.caption.text,1000)`. */
export const ALBUM_CAPTION_MAX = 1000;

/** `NativeBridge.java:434`, `storyAlbumId`: un `albumId` que no es un entero positivo. */
export const ALBUM_BAD = 'Álbum no válido.';
/** `:435`, `storyAlbumName`: falta el nombre, sobra longitud o queda vacío tras el recorte. */
export const ALBUM_NAME = 'El álbum necesita un nombre de 1 a 12 caracteres.';
/** `:436`, `storyIds`: lista vacía, demasiado larga o sin un solo identificador positivo. */
export const ALBUM_STORIES = 'Selección de historias no válida.';
/** `:442`: el nuevo orden de álbumes no es una lista de uno a cincuenta. */
export const ALBUM_ORDER = 'Orden de álbumes no válido.';
/** `:442`: tras quitar duplicados y no positivos quedan menos de dos álbumes que ordenar. */
export const ALBUM_ORDER_TWO = 'Selecciona al menos dos álbumes.';
/** `:444` y `:445`: un `storyId` que no es un entero positivo. */
export const ALBUM_STORY = 'Historia no válida.';
/** `:444`: `story.posterChatId!=session.selfId`. */
export const ALBUM_FOREIGN = 'Solo puedes organizar historias publicadas por esta cuenta.';
/** `:444`: `!story.canBeAddedToAlbum`. */
export const ALBUM_NOT_ALLOWED = 'Telegram no permite guardar esta historia en un álbum.';
/** `:438`: los álbumes llegaron pero no se pudieron proyectar. */
export const ALBUM_LIST_FAILED = 'No se pudieron preparar los álbumes de historias.';
/** `:443`: la página de historias llegó pero no se pudo proyectar. */
export const ALBUM_PAGE_FAILED = 'No se pudieron preparar las historias del álbum.';
/** El `requireAccount()` de `:169` que abre los nueve brazos; sin cuenta lista no hay álbumes que organizar. */
export const ALBUM_ACCOUNT = 'Espera a que tu cuenta termine de conectar para organizar tus historias.';
/** `web-stories.ts:142` con la misma frase para el mismo chat: sin «Mensajes guardados» no hay álbumes. */
export const ALBUM_SAVED = 'Telegram no devolvió «Mensajes guardados», que es donde viven los álbumes de historias.';

function rechazo(message: string): never { throw new TelegramGatewayError(400, message); }

/** `NativeBridge.java:434`: `params.getInt("albumId")` y la negativa si no es positivo. */
function albumId(params: TdValue): number {
  const value = params.albumId;
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) rechazo(ALBUM_BAD);
  return value;
}

/** `:435`: `BridgePolicy.text(params,"name",12).trim()`; el nombre se recorta y entonces se mira si quedó vacío. */
function albumName(params: TdValue): string {
  const raw = params.name;
  if (typeof raw !== 'string' || raw.length > ALBUM_NAME_MAX) rechazo(ALBUM_NAME);
  const name = raw.trim();
  if (!name) rechazo(ALBUM_NAME);
  return name;
}

/**
 * `:436`: `params.getJSONArray(key)`, de uno a `maximum` entradas, y un `LinkedHashSet` que conserva el orden de
 * llegada y descarta los no positivos. Un elemento que no es un entero se lleva la lista entera por delante, que
 * es lo que hace `raw.getInt(i)` al lanzar; un entero negativo o cero se salta en silencio.
 */
function storyIds(params: TdValue, key: string, maximum: number): number[] {
  const raw = params[key];
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > maximum) rechazo(ALBUM_STORIES);
  const unique = new Set<number>();
  for (const value of raw) {
    if (typeof value !== 'number' || !Number.isSafeInteger(value)) rechazo(ALBUM_STORIES);
    if (value > 0) unique.add(value);
  }
  if (!unique.size) rechazo(ALBUM_STORIES);
  return [...unique];
}

/** `:443` y `:444`: el `storyId` suelto de añadir y quitar, con su propia frase. */
function storyId(params: TdValue): number {
  const value = params.storyId;
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) rechazo(ALBUM_STORY);
  return value;
}

/** `BridgePolicy.id:59` para el chat del autor en `:444`; la misma criba que el `id` de `web-operations.ts:201`. */
function chatId(value: unknown): string {
  if (typeof value !== 'string' || !/^-?(?:0|[1-9]\d{0,19})$/.test(value) || value === '0') rechazo('Identificador no válido.');
  return value;
}

/** `:437`: `object("id",album.id,"name",NativeSnapshot.limit(album.name==null?"":album.name,24))`. */
export function albumDto(album: TdValue): TdValue {
  return { id: Number(album?.id) || 0, name: recorta(String(album?.name ?? ''), ALBUM_DTO_NAME) };
}

/**
 * `:438` y las ocho repeticiones del mismo `CreatePrivateChat(session.selfId,false)`: el chat guardado de la
 * cuenta, nunca el que la pantalla tenga abierto. `force:false` es el segundo argumento del puente, y el
 * identificador viaja en texto como en `web-stories.ts:140`. El `requireAccount()` ya lo comprobó el brazo.
 */
async function savedChat(context: WebOperationContext): Promise<number> {
  const saved = await context.invoke({ _: 'createPrivateChat', user_id: context.selfId(), force: false });
  const chat = Number(saved?.id ?? 0);
  if (!Number.isSafeInteger(chat) || chat <= 0) rechazo(ALBUM_SAVED);
  return chat;
}

/** El `schedule()` que Android llama tras cada escritura: aquí se vuelve a leer el chat donde viven los álbumes. */
async function scheduled(context: WebOperationContext, chat: number): Promise<void> {
  await context.refreshChat(String(chat));
}

/**
 * Los nueve brazos de `NativeBridge.java:709-717`, en el orden del despacho. El `requireAccount()` de `:169` abre
 * los nueve —en el puente va antes de leer un solo parámetro—, cada uno valida lo suyo antes de abrir el chat
 * guardado, y devuelve exactamente lo que la pantalla compartida espera: la lista de álbumes, una página de
 * historias con su cursor, el álbum cambiado o `true`.
 */
export async function storyAlbum(context: WebOperationContext, method: string, params: TdValue): Promise<unknown> {
  const owner = context.selfId();
  if (!owner) rechazo(ALBUM_ACCOUNT);
  switch (method) {
    case 'story.albums.list': {
      // `:438`: `GetChatStoryAlbums(saved.id)` y un JSONArray de dtos; lo que llega de TDLib es `storyAlbums`.
      const saved = await savedChat(context);
      const result = await context.invoke({ _: 'getChatStoryAlbums', chat_id: saved });
      try { return ((result?.albums ?? []) as TdValue[]).map(albumDto); } catch { return rechazo(ALBUM_LIST_FAILED); }
    }
    case 'story.albums.create': {
      // `:439`: el nombre validado y `CreateStoryAlbum(saved.id,name,new int[0])`, el álbum nace sin historias.
      const name = albumName(params);
      const saved = await savedChat(context);
      const album = await context.invoke({ _: 'createStoryAlbum', story_poster_chat_id: saved, name, story_ids: [] });
      await scheduled(context, saved);
      return albumDto(album);
    }
    case 'story.albums.rename': {
      // `:440`: `SetStoryAlbumName(saved.id,albumId,name)` devuelve el álbum cambiado.
      const album = albumId(params), name = albumName(params);
      const saved = await savedChat(context);
      const changed = await context.invoke({ _: 'setStoryAlbumName', chat_id: saved, story_album_id: album, name });
      await scheduled(context, saved);
      return albumDto(changed);
    }
    case 'story.albums.delete': {
      // `:441`: `DeleteStoryAlbum` y `true`; las historias siguen existiendo en la cuenta.
      const album = albumId(params);
      const saved = await savedChat(context);
      await context.invoke({ _: 'deleteStoryAlbum', chat_id: saved, story_album_id: album });
      await scheduled(context, saved);
      return true;
    }
    case 'story.albums.order': {
      // `:442`: `albumIds`, de uno a cincuenta, únicos y positivos, y al menos dos para que ordenar tenga sentido.
      const raw = params.albumIds;
      if (!Array.isArray(raw) || raw.length < 1 || raw.length > ALBUM_ORDER_MAX) rechazo(ALBUM_ORDER);
      const unique = new Set<number>();
      for (const value of raw) {
        if (typeof value !== 'number' || !Number.isSafeInteger(value)) rechazo(ALBUM_ORDER);
        if (value > 0) unique.add(value);
      }
      const ids = [...unique];
      if (ids.length < 2) rechazo(ALBUM_ORDER_TWO);
      const saved = await savedChat(context);
      await context.invoke({ _: 'reorderStoryAlbums', chat_id: saved, story_album_ids: ids });
      await scheduled(context, saved);
      return true;
    }
    case 'story.albums.stories': {
      // `:443`: el desplazamiento se devuelve a cero fuera de margen y la página es de cincuenta; el cursor
      // siguiente es el desplazamiento más lo que llegó, y hay más mientras no alcance el total de Telegram.
      const album = albumId(params);
      const requested = typeof params.offset === 'number' && Number.isSafeInteger(params.offset) ? params.offset : 0;
      const offset = requested < 0 || requested > ALBUM_OFFSET_MAX ? 0 : requested;
      const saved = await savedChat(context);
      const result = await context.invoke({ _: 'getStoryAlbumStories', chat_id: saved, story_album_id: album, offset, limit: ALBUM_PAGE });
      try {
        const stories = ((result?.stories ?? []) as TdValue[]).map(story => ({
          id: Number(story?.id) || 0, chatId: String(saved), date: Number(story?.date) || 0,
          caption: recorta(String(story?.caption?.text ?? ''), ALBUM_CAPTION_MAX),
        }));
        const next = offset + stories.length;
        return { stories, nextOffset: next, hasMore: next < Number(result?.total_count ?? 0) };
      } catch { return rechazo(ALBUM_PAGE_FAILED); }
    }
    case 'story.albums.add': {
      // `:444`: primero la historia y sus dos guardas, y solo entonces el chat guardado y el alta en el álbum.
      const album = albumId(params), chat = chatId(params.id), story = storyId(params);
      const found = await context.invoke({ _: 'getStory', story_poster_chat_id: Number(chat), story_id: story, only_local: false });
      if (String(found?.poster_chat_id ?? '') !== owner) rechazo(ALBUM_FOREIGN);
      if (found?.can_be_added_to_album !== true) rechazo(ALBUM_NOT_ALLOWED);
      const saved = await savedChat(context);
      const changed = await context.invoke({ _: 'addStoryAlbumStories', chat_id: saved, story_album_id: album, story_ids: [story] });
      await scheduled(context, saved);
      return albumDto(changed);
    }
    case 'story.albums.remove': {
      // `:445`: `RemoveStoryAlbumStories` con una sola historia; el original no se borra de la cuenta.
      const album = albumId(params), story = storyId(params);
      const saved = await savedChat(context);
      const changed = await context.invoke({ _: 'removeStoryAlbumStories', chat_id: saved, story_album_id: album, story_ids: [story] });
      await scheduled(context, saved);
      return albumDto(changed);
    }
    case 'story.albums.story.order': {
      // `:446`: `storyIds(params,"storyIds",200)` y `ReorderStoryAlbumStories`, que mueve esas historias al inicio.
      const album = albumId(params), ids = storyIds(params, 'storyIds', ALBUM_STORY_ORDER_MAX);
      const saved = await savedChat(context);
      const changed = await context.invoke({ _: 'reorderStoryAlbumStories', chat_id: saved, story_album_id: album, story_ids: ids });
      await scheduled(context, saved);
      return albumDto(changed);
    }
    default:
      return rechazo('Operación de álbumes no disponible.');
  }
}
