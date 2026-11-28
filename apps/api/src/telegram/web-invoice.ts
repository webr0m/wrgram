import { type TdValue } from './web-text';

/**
 * La ronda FE baja al gateway la ficha de la factura, la clave `invoice` que `NativeSnapshot.java:171` escribe —en una
 * sola línea— dentro del `if(!temporary)` de `:170`. La pantalla que la consume es `MessageContent.tsx:152`: el rótulo
 * «Factura de prueba» o «Factura de Telegram», el producto, su descripción, la línea del precio y el botón «Revisar
 * pago con Stars». `contract.ts:85` declara la ficha y `:117` la cuelga del mensaje, así que la interfaz estaba hecha
 * y nada la rellenaba: con sesión real la fila no traía `invoice` y la tarjeta no salía, aunque el cobro sí estuviera
 * portado (`payments.stars.prepare` en `rpc.ts:517`, con su brazo en `web-operations.ts:2796`).
 *
 * **Los dos rellenos que el puente pone a mano.** `TdApi.java:49621` anuncia el `ProductInfo` y el puente no confía en
 * que venga: sin producto, o sin título, la factura se llama «Pago de Telegram», y sin descripción se queda en cadena
 * vacía. Importa porque la pantalla pinta el título dentro de un `<strong>` sin preguntar (`MessageContent.tsx:152`),
 * así que sin el relleno saldría una tarjeta sin nombre. La descripción sí se pregunta: vacía, no hay `<p>`.
 *
 * **`eligible` no es «esto se puede pagar con tarjeta».** `:171` la arma con las tres condiciones del puente
 * —moneda `XTR`, sin dirección de envío (`TdApi.java:49641`) y sin recibo todavía (`:49645`)—, y ese es exactamente el
 * criterio con el que el propio gateway rechaza el cobro (`web-operations.ts:4952`). `paid` es la mitad contraria de la
 * misma variable: recibo con identificador mayor que cero. Las dos no se dan a la vez, y la pantalla las lee en ese
 * orden (`Pago completado`, si no el botón, si no la nota de no disponible).
 *
 * **Una moneda que no son Stars no se inventa.** La línea del precio solo sabe contar Stars; con otra moneda sale
 * «Pago con esta moneda no disponible», y como `eligible` es falsa en ese caso la tarjeta termina en la nota de
 * `MessageContent.tsx:152` en lugar de en un botón que no podría cobrar. El `amount` viaja crudo, como lo escribe
 * `:171`: es el `totalAmount` de TDLib (`TdApi.java:49629`), que en `XTR` son estrellas y en otra moneda su unidad
 * menor.
 *
 * **Dónde se separa la web del teléfono.** El cobro no pasa por esta ficha: `prepareStarsPayment` vuelve a leer el
 * mensaje contra Telegram (`web-operations.ts:4944-4948`), así que la tarjeta abre el diálogo y el diálogo manda el
 * RPC. Y la foto del producto (`TdApi.java:67920`, que el esquema deja clara como nullable en `:67918`) no la pinta
 * el puente ni la pinta aquí: `:171` no la mira. Tampoco el `startParameter` de `TdApi.java:49633` (el
 * `start_parameter` del JSON) ni el `paidMedia` nullable de la propia factura (`:49649`).
 */

/** `NativeSnapshot.java:552`: el recorte del puente cierra con punto suspensivo, igual que `web-stars.ts:35`. */
const limit = (value: string, size: number): string => (value.length > size ? `${value.slice(0, size)}…` : value);

/** Las siete claves de `contract.ts:85`, en el orden en que las escribe `NativeSnapshot.java:171`. */
export interface WebInvoice {
  title: string; description: string; currency: string; amount: number;
  eligible: boolean; paid: boolean; test: boolean;
}

/**
 * `NativeSnapshot.java:171` entero, incluido su `if(!temporary)` de `:170`: fuera de ese bloque el puente no escribe la
 * clave, así que aquí tampoco existe. Lo que no es factura devuelve `undefined` y la fila se queda sin `invoice`.
 */
export function invoiceInfo(content: TdValue | undefined): WebInvoice | undefined {
  if (content?._ !== 'messageInvoice') return undefined;
  const product = content.product_info;
  const receipt = Number(content.receipt_message_id) || 0;
  const currency = String(content.currency ?? '');
  return {
    title: !product || product.title == null ? 'Pago de Telegram' : limit(String(product.title), 180),
    description: !product || product.description?.text == null ? '' : limit(String(product.description.text), 600),
    currency,
    amount: Number(content.total_amount) || 0,
    eligible: currency === 'XTR' && content.need_shipping_address !== true && receipt === 0,
    paid: receipt > 0,
    test: content.is_test === true,
  };
}
