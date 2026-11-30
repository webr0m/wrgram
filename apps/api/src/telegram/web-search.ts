import { type TdValue } from './web-text';

/**
 * La ronda GG sube al gateway las reglas con las que Android prepara una búsqueda de mensajes: las dos de la entrada
 * (`NativeBridge.java:4290` y `:4291`), el tope con que rellena las conversaciones que le faltan (`:4298` y `:4305`) y
 * la marca que eso compra, el título de chat que `NativeSnapshot.searchMessage:127-131` pone en cada fila. El brazo que
 * las consume es `messages.search` con `global:true` (`web-operations.ts:1578`) y el del registro de llamadas
 * (`:3265`); la pantalla que las espera es la lista de resultados de `App.tsx:1288`, que lee `message.chatTitle`.
 *
 * **El orden de las dos guardas de entrada.** `:4290` corta el filtro de menciones antes de armar nada —«solo está
 * disponible dentro de un chat», porque `SearchMessages` con `chatList=null` no sabe qué es una mención— y `:4291`
 * responde la página vacía sin preguntar a Telegram cuando no hay texto ni filtro. Son dos cosas distintas: la primera
 * es una negativa, la segunda un atajo. La pantalla ya no ofrece la primera en modo global: `App.tsx:593` manda el
 * filtro que la persona eligió y `App.tsx:1287` quita el chip de «Menciones» mientras el modo es global, así que las
 * dos guardas existen para quien llama al método a mano, que es justo lo que una puerta del gateway tiene que cubrir.
 *
 * **El tope, que no es un adorno de rendimiento.** `:4298` cuenta los chats **que la sesión aún no tiene**, sin repetir
 * y hasta veinte, y `:4305` los carga de uno en uno siguiendo aunque uno caiga. Lo que no entra en esa lista se queda
 * sin nombre: `searchMessage:129` escribe `chat==null?"":chat.title`, así que la fila número veintiuno de una página
 * con veinte conversaciones nuevas sale con el título vacío y no con un «Conversación» inventado. Aquí `known` es el
 * cache de la sesión y `of` su lectura con red —los dos caminos del puente, no uno—, y por eso la cuenta cuadra igual.
 *
 * **Lo que la web no copia.** `:4295` y `:4299` fallan con «La cuenta cambió.» porque el hilo del puente sigue vivo
 * después de que otra cuenta entre: la sesión web muere con su cuenta, así que no hay nada que comprobar, y no se
 * finge la frase devolviéndola nunca. `:4291` acaba en `answer.fail("No se pudo preparar la búsqueda.")` si armar el
 * JSON falla; construir un objeto no falla en TypeScript. Y `messageFilter:182` pasa `null` cuando no hay filtro,
 * mientras TDLib acepta `searchMessagesFilterEmpty` por su nombre —la misma respuesta, dos formas de pedirla—.
 */

/** `NativeBridge.java:4292`: la página del puente son cincuenta filas, con `chatList=null`. */
export const SEARCH_PAGE = 50;

/** `:4298` y `:5419`: veinte conversaciones por página es el techo de `loadSearchChats`. */
export const SEARCH_CHAT_LIMIT = 20;

/** `NativeBridge.java:4290`, letra por letra. */
export const MENTIONS_OUTSIDE_CHAT = 'El filtro de menciones solo está disponible dentro de un chat.';

/** `:4291`: sin texto y sin filtro no hay viaje; la página sale vacía y cerrada. */
export const EMPTY_SEARCH: { messages: TdValue[]; nextOffset: string; total: number } = { messages: [], nextOffset: '', total: 0 };

/** `messageFilter:182` y `:193`: los dos nombres de TDLib con los que las guardas deciden sin repetir la tabla. */
export const FILTER_EMPTY = 'searchMessagesFilterEmpty';
export const FILTER_MENTION = 'searchMessagesFilterMention';

/** La conversación, del cache si está y de Telegram si falta; `session.chat` y `loadChat` del puente en una sola coma. */
export type SearchChats = { known(chatId: string): boolean; of(chatId: string): Promise<TdValue | undefined> };

/** `:4298`: los chats de la página que la sesión aún no conoce, sin repetir y hasta `SEARCH_CHAT_LIMIT`. */
export function missingChats(messages: TdValue[], known: (chatId: string) => boolean, limit = SEARCH_CHAT_LIMIT): string[] {
  const ids: string[] = [];
  for (const message of messages) {
    const chat = String(message?.chat_id ?? '');
    if (!chat || known(chat) || ids.includes(chat) || ids.length >= limit) continue;
    ids.push(chat);
  }
  return ids;
}

/**
 * `:4299` con su `:4305`: los títulos de la página. Los que ya estaban en el cache se leen gratis, los que faltan se
 * piden de uno en uno hasta el tope, y una caída deja la fila sin nombre en lugar de cortar la respuesta.
 */
export async function searchTitles(messages: TdValue[], chats: SearchChats, limit = SEARCH_CHAT_LIMIT): Promise<Map<string, string>> {
  const loaded = missingChats(messages, chats.known, limit);
  const titles = new Map<string, string>();
  for (const message of messages) {
    const chat = String(message?.chat_id ?? '');
    if (!chat || titles.has(chat) || !chats.known(chat) && !loaded.includes(chat)) continue;
    titles.set(chat, String((await chats.of(chat))?.title ?? ''));
  }
  return titles;
}

/** `NativeSnapshot.java:127-131`: la fila del resultado, con el título de su chat o con la cadena vacía del puente. */
export function searchRow(row: TdValue, titles: Map<string, string>): TdValue {
  return { ...row, chatTitle: titles.get(String(row?.chatId ?? '')) ?? '' };
}
