import { extractContent } from './tdlib';
import { limited } from './web-unsent';
import type { TdValue } from './web-text';

/**
 * Ronda DE: las últimas publicaciones de los canales que se siguen, juntas en una sola lista.
 *
 * Android arma el feed en `feedChannels` (`NativeBridge.java:4306-4316`) y su recorrido escalonado en
 * `feedChannelStep` (`:4317-4339`). Del lado de la pantalla no faltaba nada: `ChannelFeed.tsx` pide
 * `feed.channels` desde la ronda E, el menú lo sigue ofreciendo (`App.tsx:1267`) y `contract.ts:203` declara la
 * fila. Lo que faltaba era el brazo, así que la tarjeta respondía siempre «No se pudo cargar el feed de
 * canales.» —un `metodo_no_implementado` convertido en aviso—.
 *
 * **Por qué el orden va antes que el corte.** `:4320` ordena por fecha y `:4321` recorta a ochenta: lo que se
 * pierde son las publicaciones viejas, no las de un canal concreto. Un canal con mucho historial no desbanca a
 * otro por tener más mensajes, solo por tenerlos más recientes. Java ordena con `List.sort` y JavaScript con
 * `Array.prototype.sort`, estables los dos, así que el empate a fecha se resuelve por el orden en que la lista de
 * chats puso los canales y la web pinta lo mismo que Android.
 *
 * **Por qué la lista es la principal y no la pestaña abierta.** `:4309` recorre `session.chatList("")`, que es la
 * lista principal pase lo que esté mirando la persona: el feed no cambia de contenido por tener un filtro o una
 * carpeta elegida.
 */

/** `NativeBridge.java:4312`, `:4334`, `:4321` y `:4328`: los cuatro topes que fija el puente. */
export const CHANNEL_LIMIT = 25;
export const PER_CHANNEL = 3;
/** Defensivo, como en Java: con 25 canales y 3 publicaciones el recorrido no pasa de 75, y el corte está en 80. */
export const ROW_LIMIT = 80;
export const ROW_TEXT = 300;

/** Lo que el puente lee de la lista principal antes de rendirse: Android recorre su lista ya cargada (`:4309`), aquí hay que pedírsela a Telegram. */
export const CHAT_SCAN = 200;

/**
 * `NativeBridge.java:4318`: la cuenta que cambia a mitad de las lecturas. La frase de `:4331` («No se pudo
 * preparar el feed.») no está copiada: en Java el `catch` cubre el `JSONArray.put`, que lanza con un número no
 * finito, y aquí armar la fila no puede fallar; lo que falla son las lecturas, y ésas ya tienen su error propio.
 */
export const FEED_ACCOUNT = 'La cuenta cambió.';

/** `NativeBridge.java:4310`: canal es un supergrupo marcado como canal; grupo básico, privado y bot no entran. */
export function isChannelChat(chat: TdValue | undefined): boolean {
  return chat?.type?._ === 'chatTypeSupergroup' && chat.type.is_channel === true;
}

/** Las cinco claves de `:4327-4328`, que son exactamente las que mira `FeedEntry` de la pantalla. */
export interface FeedRow {
  chatId: string; messageId: string; title: string; text: string; date: number;
}

/**
 * `:4320-4321` juntos y en ese orden: primero la fecha, después el corte. Se devuelve una lista nueva porque
 * `merged` es el acumulador del recorrido escalonado y ordenarlo en sitio perdería el orden de canales que
 * resuelve los empates.
 */
export function mergeFeed(messages: TdValue[]): TdValue[] {
  return [...messages].sort((left, right) => Number(right.date) - Number(left.date)).slice(0, ROW_LIMIT);
}

/**
 * `:4325-4328`: la fila. Los dos identificadores salen en texto —Telegram los devuelve enteros y 2^53 ya no es un
 * entero seguro en JSON, la misma razón por la que las Stars viajan así (`UnsentMessages.java:65`)— y el texto se
 * recorta con puntos suspensivos, que es `NativeSnapshot.limit` y no un corte a secas.
 */
export function feedRow(chat: TdValue, message: TdValue): FeedRow {
  return {
    chatId: String(message.chat_id ?? chat.id), messageId: String(message.id ?? ''),
    title: String(chat.title ?? ''), text: limited(extractContent(message.content).text, ROW_TEXT),
    date: Number(message.date ?? 0),
  };
}
