import { messagePhotoMedia, messageVideoMedia, miniPhoto, type WebMedia } from '@wrgram/telegram';
import { type TdValue } from './web-text';

/**
 * La ronda FD baja al gateway la ficha de la multimedia de pago, la clave `paidMedia` que
 * `NativeSnapshot.java:172-181` escribe dentro del `if(!temporary)` de `:170` con el precio, el candado y las piezas.
 * La pantalla que la consume es `MessageContent.tsx:139-146`: el panel de «Desbloquear por N ⭐» con su franja de
 * miniaturas y, ya pagado, el `MediaView` de cada pieza. `contract.ts:87-89` declaraba las dos interfaces y
 * `preview.ts:455` dejaba la clave vacía en el índice simulado: con andamio se veía el panel, con sesión real la fila
 * no traía nada —salía la etiqueta «Multimedia de pago» de `tdlib.ts:191` y nada más, sin tarjeta y sin compra—.
 *
 * **El candado se quita cuando hay algo que ver, no cuando Telegram describe lo que habrá.** `:174` arranca en `true`
 * cuando la lista viene vacía o no viene, y `:178` lo quita una foto o un vídeo. El anticipo (`TdApi.java:60928`) es lo
 * único que llega antes de pagar, y con la aritmética del puente una lista de puros anticipios saldría abierta: la
 * tarjeta cerrada no se pintaría, el botón de «Desbloquear por N ⭐» de `App.tsx:1183` tampoco, y no habría forma de
 * comprar. Aquí el candado se sostiene mientras todas las piezas sean anticipo, que es exactamente el criterio con el
 * que el propio puente decide si una compra ya se hizo (`NativeBridge.java:2973`). Una pieza no compatible sí abre,
 * como abre en el puente: lo que se ve entonces es la nota de `MessageContent.tsx:145`, no un cobro repetido. Un hueco
 * del array no: `:174` lo contaría por medir la longitud del array, y aquí solo abre una pieza que exista.
 *
 * **La foto y el vídeo piden prestada la proyección del mensaje normal.** `paidMediaPiece:377-384` monta un contenido
 * de foto o de vídeo con la pieza dentro y un pie vacío para poder pasarla por `contentMedia:396`; aquí hacen el mismo
 * préstamo las dos proyecciones de la fila, así que una pieza pagada baja con la misma escalera de tallas, las mismas
 * variantes y el mismo `downloadLimit` que una foto suelta. TDLib anuncia en la foto un vídeo opcional
 * (`TdApi.java:60992`) y en el vídeo una portada y un arranque (`:61036` y `:61040`): el puente los ignora, y la web
 * también, porque las medidas salen del propio archivo.
 *
 * **Dónde se separa la web del teléfono.** El puente devuelve el objeto plano de `contentMedia`, cuyo tipo es `image`
 * o `video`, mientras que la carta de la pantalla pide `photo` o `video` con la multimedia dentro de `media`
 * (`MessageContent.tsx:145`) y la miniatura en la propia pieza (`:143`). La fila web escribe la forma que la carta
 * lee, y por eso la miniatura viaja dos veces: dentro de `media`, como la registra el puente, y en la pieza, para que
 * la franja del panel cerrado tenga qué pintar antes de desbloquear. Ninguna de las dos es un dato nuevo: es el mismo
 * `data:image/jpeg;base64` de `Photo.minithumbnail` en los dos sitios donde la interfaz lo busca.
 *
 * **Las tres suertes de una pieza inservible, que no son la misma.** `:177` mete en la lista una pieza «no compatible»
 * cuando el puente revienta —una foto sin su objeto `photo`—, y el `return null` de `contentMedia:405` deja caer la
 * entrada cuando el objeto existe pero no tiene ninguna talla ni miniatura. Una pieza nula (`:175`) no entra. Las tres
 * salidas están espejadas, y las dos primeras abren la tarjeta: `:178` se mueve antes de mirar cómo salió la proyección.
 */

/** Una pieza de la lista, en la forma que `MessageContent.tsx:145` recorre. */
export type WebPaidPiece = {
  kind: 'photo' | 'video' | 'preview' | 'unsupported';
  media?: WebMedia;
  width?: number;
  height?: number;
  duration?: number;
  minithumbnail?: string;
};

/** La ficha entera, con las tres claves que `NativeSnapshot.java:180` escribe. */
export interface WebPaidMedia { starCount: number; locked: boolean; media: WebPaidPiece[] }

/** `NativeSnapshot.java:376-395`: la pieza suelta, o nada si el archivo no da para pintar. */
function paidPiece(piece: TdValue): WebPaidPiece | undefined {
  if (piece._ === 'paidMediaPhoto' || piece._ === 'paidMediaVideo') {
    const photo = piece._ === 'paidMediaPhoto';
    if (photo ? !piece.photo : !piece.video) return { kind: 'unsupported' };
    const media = photo
      ? messagePhotoMedia({ content: { _: 'messagePhoto', photo: piece.photo } })
      : messageVideoMedia({ content: { _: 'messageVideo', video: piece.video } });
    if (!media) return undefined;
    return { kind: photo ? 'photo' : 'video', media, ...(media.minithumbnail ? { minithumbnail: media.minithumbnail } : {}) };
  }
  if (piece._ === 'paidMediaPreview') {
    const mini = miniPhoto(piece.minithumbnail?.data);
    return {
      kind: 'preview',
      ...(Number(piece.width) > 0 ? { width: Number(piece.width) } : {}),
      ...(Number(piece.height) > 0 ? { height: Number(piece.height) } : {}),
      ...(Number(piece.duration) > 0 ? { duration: Number(piece.duration) } : {}),
      ...(mini ? { minithumbnail: mini } : {}),
    };
  }
  return { kind: 'unsupported' };
}

/**
 * `NativeSnapshot.java:172-181` entero, incluido su `if(!temporary)` de `:170`: fuera de ese bloque el puente no
 * escribe la clave, así que aquí tampoco existe. Lo que no es multimedia de pago devuelve `undefined` y la fila se
 * queda sin la clave, como la fila de Android sin su `data.put`.
 */
export function paidMediaInfo(content: TdValue | undefined): WebPaidMedia | undefined {
  if (content?._ !== 'messagePaidMedia') return undefined;
  const list: TdValue[] | undefined = Array.isArray(content.media) ? content.media : undefined;
  const media: WebPaidPiece[] = [];
  // `NativeSnapshot.java:174` con su bucle de `:178`, medidos con el criterio con que el propio puente llama
  // «compra hecha» a lo mismo (`NativeBridge.java:2973`): solo se abre la tarjeta cuando alguna pieza pasa del anticipo.
  const locked = !list?.some(piece => piece && piece._ !== 'paidMediaPreview');
  for (const piece of list ?? []) {
    if (!piece) continue;
    try {
      const fila = paidPiece(piece);
      if (fila) media.push(fila);
    } catch {
      media.push({ kind: 'unsupported' });
    }
  }
  return { starCount: Number(content.star_count) || 0, locked, media };
}
