import { TelegramGatewayError } from './tdlib';
import { type TdValue } from './web-text';

/**
 * La ronda FC baja al gateway la chapa del álbum: la clave `albumId` que `NativeSnapshot.java:157` escribe con
 * `if(message.mediaAlbumId!=0)data.put("albumId",String.valueOf(message.mediaAlbumId));` y la lista de elementos que
 * `NativeBridge.java:4066-4071` responde en `message.album`. La chapa es un `long` de TDLib —`TdApi.java:48003`, y su
 * comentario de `:48001` dice que solo audios, documentos, fotos y vídeos se agrupan—, así que viaja en texto
 * por la misma razón que el `authorId` de `:155`: un identificador de 64 bits no sobrevive a un `double` de JSON.
 *
 * **Para qué sirve la chapa.** `App.tsx:1148` y `:1169` solo ofrecen «Editar textos del álbum» si la fila la trae,
 * `App.tsx:1239-1242` cuenta las piezas de cada álbum y `App.tsx:1086` pide la lista con el id del mensaje.
 * `contract.ts:159` declaraba la clave y `preview.ts:1040-1052` la modelaba en el índice simulado desde la ronda AM:
 * con el andamio se veía el menú y la pantalla de textos; con una sesión real la fila no traía nada y el menú no salía.
 *
 * **Las cuatro negativas, en el orden del puente.** `:4067` «El mensaje ya no está disponible.», `:4068` «Este mensaje
 * no pertenece a un álbum.», y ya dentro del `try` de `:4070` «No se encontraron los elementos del álbum.» cuando la
 * junta sale de menos de dos piezas y «No se pudo consultar el álbum.» si armar la lista falla. El gateway tenía las
 * dos del medio y ninguna de los dos extremos: sin mensaje no había chapa que leer, y la chapa sin mensaje sonaba a
 * mensaje sin chapa.
 *
 * **El orden, que es un `TreeMap`.** `:4070` mete las dos ventanas en un `java.util.TreeMap<Long,…>` antes de
 * recorrerlo, así que los elementos salen ordenados por id de mensaje, no en el orden en que TDLib los devolvió.
 * `addAlbum:4072` filtra por la chapa, descarta los huecos y deja una sola pieza por id: la misma junta, en el mismo orden.
 */

/** `NativeBridge.java:4067`: la pantalla pidió el álbum de un mensaje que ya no está. */
export const ALBUM_GONE = 'El mensaje ya no está disponible.';
/** `NativeBridge.java:4068`: `message.mediaAlbumId==0`. */
export const ALBUM_NO_ALBUM = 'Este mensaje no pertenece a un álbum.';
/** `NativeBridge.java:4070`, la rama `items.length()<2`. */
export const ALBUM_MISSING = 'No se encontraron los elementos del álbum.';
/** `NativeBridge.java:4070`, la rama `catch`. */
export const ALBUM_FAILED = 'No se pudo consultar el álbum.';

/** `NativeBridge.java:4070`: dos ventanas de **10**, la primera retrocediendo **9** desde el mensaje pedido. */
export const ALBUM_BACK = -9;
export const ALBUM_PAGE = 10;
/** `items.length()<2` de `:4070`, la misma orilla de `DesktopAlbum.cs` que copia `preview.ts:966`. */
export const ALBUM_MIN = 2;
/** `NativeSnapshot.caption:482`: un miembro ya en cuenta atrás no presta su pie, presta la reserva del puente. */
export const ALBUM_TEMPORAL = 'Contenido temporal · ábrelo en Telegram oficial';

/** Un id largo viaja en texto: el `String.valueOf` del puente, con las dos formas que trae la sesión web. */
const idText = (value: unknown): string => typeof value === 'string' && /^\d{1,20}$/.test(value.trim()) ? value.trim()
  : typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? String(value) : '';

/** `NativeSnapshot.java:157`: la chapa existe mientras el identificador no sea cero, y sale siempre en texto. */
export function albumIdOf(message: TdValue | undefined): string | undefined {
  const album = idText(message?.media_album_id);
  return album === '' || album === '0' ? undefined : album;
}

/**
 * `NativeBridge.addAlbum:4072` sobre las dos ventanas, con el `TreeMap` de `:4070` por delante: una pieza por id, las
 * dos tandas mezcladas y el resultado de más antiguo a más nuevo. Un mensaje sin chapa, o con otra chapa distinta, no
 * entra, y los huecos que TDLib deja en la respuesta se descartan igual que los descarta el `if(item!=null…)` del puente.
 */
export function albumMembers(newer: TdValue[] | undefined, older: TdValue[] | undefined, album: string): TdValue[] {
  const found = new Map<string, TdValue>();
  for (const batch of [Array.isArray(newer) ? newer : [], Array.isArray(older) ? older : []]) {
    for (const item of batch) if (item && albumIdOf(item) === album) found.set(idText(item.id), item);
  }
  return [...found.entries()].sort((a, b) => Number(a[0]) - Number(b[0])).map(([, item]) => item);
}

/**
 * `object("id",String.valueOf(item.id),"text",dto.caption(item))` de `NativeBridge.java:4070`. El texto es el de
 * `NativeSnapshot.caption:481-494` en lo que le cabe a un miembro: el pie del contenido —`formatted:505-509` lee el
 * `caption` de la foto, el vídeo, la animación, el documento y el audio— o la reserva de contenido temporal de `:482`.
 * La rama del mensaje de servicio de `:483` no aplica, porque un álbum no tiene servicios entre sus piezas.
 */
export function albumItems(rows: TdValue[]): { id: string; text: string }[] {
  return rows.map(item => ({ id: idText(item.id), text: item.self_destruct_type != null || item.ephemeral_content != null
    ? ALBUM_TEMPORAL : String(item.content?.caption?.text ?? '') }));
}

/**
 * `NativeBridge.album:4066-4071` entero. El puente ya tiene el mensaje en memoria y lo mira de ahí; la sesión web no lo
 * guarda, así que lo pide primero, que es de donde sale la chapa con la que filtran las dos ventanas. La respuesta son
 * las parejas `{id,text}` que recorre `App.tsx:1086`, no filas proyectadas: la pantalla solo lee el id y el pie, y ese
 * id vuelve a `messageId(...)` en `message.edit.caption` de `App.tsx:1087`, que no admite una clave compuesta.
 */
export async function loadAlbum(invoke: (query: TdValue) => Promise<TdValue>, target: string, mid: number): Promise<{ id: string; text: string }[]> {
  const message = await invoke({ _: 'getMessage', chat_id: target, message_id: mid });
  if (!message || message._ !== 'message') throw new TelegramGatewayError(404, ALBUM_GONE);
  const album = albumIdOf(message);
  if (!album) throw new TelegramGatewayError(400, ALBUM_NO_ALBUM);
  const [newer, older] = await Promise.all([
    invoke({ _: 'getChatHistory', chat_id: target, from_message_id: mid, offset: ALBUM_BACK, limit: ALBUM_PAGE, only_local: false }),
    invoke({ _: 'getChatHistory', chat_id: target, from_message_id: mid, offset: 0, limit: ALBUM_PAGE, only_local: false }),
  ]);
  let items: { id: string; text: string }[];
  try { items = albumItems(albumMembers(newer?.messages, older?.messages, album)); } catch { throw new TelegramGatewayError(502, ALBUM_FAILED); }
  if (items.length < ALBUM_MIN) throw new TelegramGatewayError(404, ALBUM_MISSING);
  return items;
}
