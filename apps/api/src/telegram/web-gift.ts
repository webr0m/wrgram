import { type TdValue } from './web-text';

/**
 * La ronda FE baja al gateway la ficha del regalo de Telegram, la clave `gift` que
 * `NativeSnapshot.java:182` escribe dentro del `if(!temporary)` de `:170` con las diez marcas y las dos condicionales.
 * La pantalla que la consume es `MessageContent.tsx:152`: la cinta («Único», «Premium» o «Regalo»), el título, la
 * hilera de etiquetas y la nota del remitente. `contract.ts:125` declara la ficha y `:126` la cuelga del mensaje, así
 * que la interfaz estaba hecha y nada la rellenaba: con sesión real la fila no traía `gift` y la tarjeta no salía.
 *
 * **`unique` no es un campo de TDLib, es un número que llegó.** `:182` lo deduce de `uniqueGiftNumber>0` y con el
 * mismo número rellena `number`. El esquema (`TdApi.java:52418`) lo describe como el número que se asigna al regalo
 * cuando ya le toca uno entre los mejorados del mismo modelo, y vale cero mientras no se asigne: la cinta dice
 * «Único» exactamente cuando hay número que enseñar, y la etiqueta del título (`MessageContent.tsx:152`,
 * `Regalo único #7`) solo se forma si la clave existe. Por eso `number` viaja ausente y no en cero, como en el puente.
 *
 * **Un regalo sin ficha sigue siendo un regalo.** `TdApi.java:52398` anuncia el objeto `Gift` y el puente no confía:
 * `value==null?0:value.starCount` y `value!=null&&value.isPremium` dejan el precio en cero y la chapa de Premium
 * apagada. Aquí sale lo mismo, y la cinta cae a «Regalo», que es lo que cae en el teléfono.
 *
 * **La nota del remitente viaja recortada como la recorta el puente.** `:182` la escribe solo si viene, si trae
 * texto y si el texto no está vacío, y la corta con `limit(...,500)` —`NativeSnapshot.java:552`, que cierra con punto
 * suspensivo—. Las dos condiciones importan en la pantalla: `MessageContent.tsx:152` pinta el `<p>` con
 * `{message.gift.text&&…}`, así que un vacío devuelto como cadena no dibuja nada, pero una nota larga sin el punto
 * suspensivo se corta en mitad de una palabra y esa sí se ve. El recorte con `…` es el arreglo de `limit` de esta
 * misma ronda.
 *
 * **Dónde se separa la web del teléfono.** `canUpgrade` no la lee la tarjeta de la fila: la cinta, el título, el
 * precio y las cinco etiquetas salen de las otras nueve claves, y los botones de mejora viven en `GiftsPanel.tsx:128`
 * y `:129`, que se alimentan del catálogo (`web-gifts.ts`) y no del mensaje. La clave viaja porque el puente la
 * escribe y `contract.ts:125` la declara, no porque un píxel la mire. Tampoco hay aquí acción de regalar: el envío
 * vive en los brazos `premium.gift.*` y `gifts.*`, y esta ficha solo proyecta la fila que ya llegó.
 */

/** `NativeSnapshot.java:552`: el recorte del puente cierra con punto suspensivo, igual que `web-stars.ts:35`. */
const limit = (value: string, size: number): string => (value.length > size ? `${value.slice(0, size)}…` : value);

/** Las once claves de `contract.ts:125`: nueve siempre, `number` y `text` solo cuando el puente las escribe. */
export interface WebGift {
  stars: number; premium: boolean; unique: boolean; saved: boolean; private: boolean;
  upgraded: boolean; converted: boolean; refunded: boolean; canUpgrade: boolean;
  number?: number; text?: string;
}

/**
 * `NativeSnapshot.java:182` entero, incluido su `if(!temporary)` de `:170`: fuera de ese bloque el puente no escribe
 * la clave, así que aquí tampoco existe. Lo que no es regalo devuelve `undefined` y la fila se queda sin `gift`, como
 * la fila de Android sin su `data.put`.
 */
export function giftInfo(content: TdValue | undefined): WebGift | undefined {
  if (content?._ !== 'messageGift') return undefined;
  const value = content.gift;
  // `TdApi.java:52418`: el número, que vale cero mientras Telegram no lo asigne.
  const number = Number(content.unique_gift_number) || 0;
  const text = content.text?.text;
  return {
    stars: Number(value?.star_count) || 0,
    premium: value?.is_premium === true,
    unique: number > 0,
    saved: content.is_saved === true,
    private: content.is_private === true,
    upgraded: content.was_upgraded === true,
    converted: content.was_converted === true,
    refunded: content.was_refunded === true,
    canUpgrade: content.can_be_upgraded === true,
    ...(number > 0 ? { number } : {}),
    ...(typeof text === 'string' && text !== '' ? { text: limit(text, 500) } : {}),
  };
}
