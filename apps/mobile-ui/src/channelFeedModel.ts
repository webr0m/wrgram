import type { Chat, FeedEntry } from './contract';

/**
 * El espejo del feed de canales (ronda DE), del lado del andamio.
 *
 * `feed.channels` ya tiene brazo en las dos capas que preguntan a Telegram: Android lo recorre en
 * `NativeBridge.java:4306-4316` y `:4317-4339`, y el puente web lo arma en `apps/api/src/telegram/web-feed.ts`
 * desde la ronda DE. Lo que no tenía era modelo en la vista de diseño: `preview.ts` caía en su negativa
 * genética y la tarjeta `ChannelFeed.tsx` no se podía ver nunca llena.
 *
 * Este módulo copia las reglas del puente, no sus datos. Los cuatro números (`:4312`, `:4334`, `:4321` y
 * `:4328`), el orden antes que el corte (`:4320-4321`) y la publicación huérfana que se tira (`:4325-4326`)
 * están escritos una sola vez aquí, y `rondaDE.test.ts` los cruza con las líneas java: si el puente cambia
 * una cifra, el andamio se queda rojo con él.
 *
 * Lo que **no** modela es el recorrido. Android encadena hasta 25 búsquedas reales; aquí no hay a quién
 * preguntar, así que los canales salen de la bandeja de la pantalla y las publicaciones de una tabla. Por eso
 * `feed.channels` está declarado pendiente en escritorio (`desktopScope.ts`): la tarjeta que se ve debajo es
 * la forma del puente, no una promesa del host de Windows.
 */

/** Una publicación tal como la devuelve la búsqueda por canal: el identificador va en texto, como en la fila. */
export type FeedPost = { messageId: string; text: string; date: number };

/** `NativeBridge.java:4312`: hasta 25 canales. */
export const FEED_CHANNELS = 25;
/** `:4334`: tres publicaciones por canal. */
export const FEED_PER_CHANNEL = 3;
/** `:4321`: ochenta filas en total. Es defensivo: con el tope de arriba el recorrido no pasa de 75. */
export const FEED_ROWS = 80;
/** `:4328`: el texto recortado a 300 caracteres, con puntos suspensivos. */
export const FEED_TEXT = 300;

/** `:4310`: canal es el supergrupo marcado como canal; en la fila de la pantalla eso llega como `type === 'channel'`. */
export const isFeedChannel = (chat: Chat): boolean => chat.type === 'channel';

/** Los canales de la bandeja, en su orden y con el tope de `:4312` puesto al recorrer, no después. */
export function feedChats(chats: Chat[]): Chat[] {
  const canales: Chat[] = [];
  for (const chat of chats) {
    if (!isFeedChannel(chat)) continue;
    canales.push(chat);
    if (canales.length >= FEED_CHANNELS) break;
  }
  return canales;
}

/**
 * La junta del andamio, con las cinco claves de `:4327-4328`: el título sale del chat de la lista —una
 * publicación de un chat que ya no está no pinta fila—, el texto se recorta con puntos y los dos
 * identificadores viajan en texto.
 */
export function feedRows(chats: Chat[], posts: Record<string, FeedPost[]>): FeedEntry[] {
  const filas: FeedEntry[] = [];
  for (const chat of feedChats(chats)) {
    for (const post of (posts[chat.id] ?? []).slice(0, FEED_PER_CHANNEL)) {
      filas.push({
        chatId: chat.id, messageId: post.messageId, title: chat.title,
        text: post.text.length > FEED_TEXT ? `${post.text.slice(0, FEED_TEXT)}…` : post.text, date: post.date,
      });
    }
  }
  // `:4320` ordena y `:4321` recorta, en ese orden: lo que cae son las publicaciones viejas, no las de un canal.
  return filas.sort((left, right) => right.date - left.date).slice(0, FEED_ROWS);
}
