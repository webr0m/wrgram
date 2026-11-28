import type { TdValue } from './web-text';

/**
 * Ronda DD: los mensajes propios que Telegram todavía no tiene por buenos.
 *
 * `UnsentMessages.java` fija las reglas en Android y `NativeSnapshot.java:552` el recorte del aviso; la interfaz
 * compartida (`apps/mobile-ui/src/unsentMessages.ts` y `UnsentActions.tsx`) recorre estas mismas salidas desde la
 * ronda Q. Lo que faltaba era el puente web: el `messageDto` de `tdlib.ts` no proyectaba `unsent` —así que ninguna
 * fila salía como pendiente ni fallida en `/app/`— y `message.retry` y `message.unsent.delete` no tenían brazo.
 *
 * **Por qué viaja en texto el coste en Stars.** `UnsentMessages.java:65` lo saca con `Long.toString`, y el propio
 * comentario de la clase (`:54`) lo dice: una suscripción cara puede superar 2^53, que en JSON de JavaScript ya no
 * es un entero seguro. Aquí se hace igual: el número de TDLib se convierte a texto y no se opera con él.
 */

/** `UnsentMessages.java:15` y `:17`: el tope del aviso y el código cuyo texto prohíbe TDLib mostrar. */
export const MAX_ERROR = 180;
export const UNDISPLAYABLE_CODE = 406;

/**
 * Las negativas de `retryProblem` (`UnsentMessages.java:88-101`), `deleteProblem` (`:126-131`) y la búsqueda del
 * mensaje (`NativeBridge.java:4649`), más la guarda de cuenta que `perform` pone delante de la escritura
 * (`NativeBridge.java:488`). La prueba las compara carácter a carácter con la línea java que las escribe. El id
 * mal formado no está: la web ya lo despide con «Identificador no válido.» en `messageId`, como en el resto de las
 * órdenes de mensaje, en vez de la frase de Android (`:4645`).
 */
export const UNSENT_NOT_LOADED = 'El mensaje ya no está cargado. Vuelve a abrir la conversación.';
export const UNSENT_INCOMING = 'Solo puedes reintentar mensajes que enviaste tú.';
export const UNSENT_PENDING = 'Telegram sigue intentando enviar este mensaje. Espera a que termine antes de repetirlo.';
export const UNSENT_ALREADY_SENT = 'Este mensaje ya está en Telegram.';
export const UNSENT_NO_RETRY = 'Telegram no admite reintentar este mensaje.';
export const UNSENT_SENDER = 'Telegram solo permite enviarlo otra vez a nombre de otro remitente del chat.';
export const UNSENT_QUOTE = 'Telegram solo permite enviarlo otra vez con una cita distinta, y la cita todavía no se edita desde WRGram.';
export const UNSENT_DELETE_INCOMING = 'Solo puedes quitar mensajes que enviaste tú.';
export const UNSENT_DELETE_SENT = 'Este mensaje ya está en Telegram; usa sus opciones para borrarlo.';
export const UNSENT_NOT_ALLOWED = 'Telegram no permite quitar este mensaje.';
export const UNSENT_ACCOUNT = 'La cuenta cambió. Vuelve a abrir la conversación.';

/** `NativeSnapshot.java:552`: lo que pasa del tope sale recortado y con puntos suspensivos. */
export function limited(value: string, size: number): string {
  return value.length > size ? `${value.slice(0, size)}…` : value;
}

/** `UnsentMessages.failed` (`UnsentMessages.java:25-27`): el estado de fallo, o nada si el envío no está roto. */
export function failureOf(message: TdValue | undefined): TdValue | undefined {
  return message?.is_outgoing === true && message.sending_state?._ === 'messageSendingStateFailed' ? message.sending_state : undefined;
}

/** `UnsentMessages.pending` (`UnsentMessages.java:21-23`). */
export function pendingSend(message: TdValue | undefined): boolean {
  return message?.is_outgoing === true && message.sending_state?._ === 'messageSendingStatePending';
}

/** `UnsentMessages.waiting` (`UnsentMessages.java:30-32`): cualquier envío propio que todavía no está en Telegram. */
export function waiting(message: TdValue | undefined): boolean {
  return message?.is_outgoing === true && message.sending_state !== undefined && message.sending_state !== null;
}

/**
 * `UnsentMessages.telegramText` (`UnsentMessages.java:71-78`): las palabras de Telegram sobre el fallo, en una
 * línea limpia y sin nada del código 406, que TDLib prohíbe mostrar.
 */
export function telegramText(message: TdValue | undefined): string {
  const error = failureOf(message)?.error;
  if (!error?.message || error.code === UNDISPLAYABLE_CODE) return '';
  const said = String(error.message).replace(/[\n\r]/g, ' ').replace(/ {2,}/g, ' ').trim();
  return said === '' ? '' : limited(said, MAX_ERROR);
}

/**
 * `UnsentMessages.waitSeconds` (`UnsentMessages.java:81-85`): lo que Telegram pidió esperar, redondeado hacia
 * arriba. `retry_after` no emite actualización, así que sirve para avisar y nunca para negar el reintento.
 */
export function waitSeconds(message: TdValue | undefined): number {
  const left = Number(failureOf(message)?.retry_after ?? 0);
  return left > 0 ? Math.min(2147483647, Math.ceil(left)) : 0;
}

/** Las nueve claves de `UnsentMessages.reason`, con los nombres de contrato que fija `contract.ts:176`. */
export interface UnsentRow {
  pending: boolean; code: number; telegram: string; canRetry: boolean; anotherSender: boolean;
  otherQuote: boolean; dropsReply: boolean; stars: string; wait: number;
}

/**
 * `UnsentMessages.reason` (`UnsentMessages.java:43-68`): la fila que ve la interfaz, con la misma forma para un
 * pendiente y para un fallido. Android lanza fuera de `waiting`; aquí devuelve `undefined`, que es lo que el
 * `messageDto` necesita para decidir si la clave viaja o no.
 */
export function unsentInfo(message: TdValue | undefined): UnsentRow | undefined {
  if (!waiting(message)) return undefined;
  const failure = failureOf(message);
  return {
    pending: failure === undefined, code: Number(failure?.error?.code ?? 0), telegram: telegramText(message),
    canRetry: failure?.can_retry === true, anotherSender: failure?.need_another_sender === true,
    otherQuote: failure?.need_another_reply_quote === true, dropsReply: failure?.need_drop_reply === true,
    stars: String(failure?.required_paid_message_star_count ?? 0), wait: waitSeconds(message),
  };
}

/**
 * `UnsentMessages.retryProblem` (`UnsentMessages.java:88-101`), en el mismo orden: primero que exista, luego que
 * sea propio, luego el pendiente —reintentarlo duplicaría un envío que quizá ya caminó—, luego lo que Telegram
 * condiciona. `undefined` es «se puede reintentar».
 */
export function retryProblem(message: TdValue | undefined): string | undefined {
  if (!message) return UNSENT_NOT_LOADED;
  if (message.is_outgoing !== true) return UNSENT_INCOMING;
  if (pendingSend(message)) return UNSENT_PENDING;
  const failure = failureOf(message);
  if (!failure) return UNSENT_ALREADY_SENT;
  if (failure.can_retry !== true) return UNSENT_NO_RETRY;
  const stars = failure.required_paid_message_star_count ?? 0;
  if (Number(stars) > 0) return `Telegram pide ${stars} Stars para enviar este mensaje otra vez; hazlo desde el propio mensaje, donde puedes revisar el coste.`;
  if (failure.need_another_sender === true) return UNSENT_SENDER;
  if (failure.need_another_reply_quote === true) return UNSENT_QUOTE;
  return undefined;
}

/**
 * `UnsentMessages.deleteProblem` (`UnsentMessages.java:126-131`): un pendiente **sí** se puede quitar, que es la
 * vía normal de cancelar un envío propio; lo que no se quita por aquí es lo que ya está en Telegram.
 */
export function deleteProblem(message: TdValue | undefined): string | undefined {
  if (!message) return UNSENT_NOT_LOADED;
  if (message.is_outgoing !== true) return UNSENT_DELETE_INCOMING;
  if (!message.sending_state) return UNSENT_DELETE_SENT;
  return undefined;
}

/** `UnsentMessages.dropsReply` (`UnsentMessages.java:104-107`): el único caso en que el reintento cambia el contenido. */
export function dropsReply(message: TdValue | undefined): boolean {
  return failureOf(message)?.need_drop_reply === true;
}

/**
 * `UnsentMessages.retryExplanation` (`UnsentMessages.java:110-119`) y `deleteExplanation` (`:134-137`): lo que
 * Android pregunta antes de escribir. En la web no hay diálogo de puente —la pantalla pide el `confirm` del
 * navegador y el botón ya dice qué va a pasar—, así que estas dos frases se proyectan con el aviso de la fila
 * (`noticeOf` de `unsentMessages.ts`) en lugar de volver en la respuesta.
 */
export function retryExplanation(message: TdValue | undefined): string {
  const parts: string[] = [];
  const said = telegramText(message);
  if (said !== '') parts.push(`Telegram dijo: «${said}».`);
  if (dropsReply(message)) parts.push('Al enviarlo otra vez Telegram quitará la respuesta al mensaje original, que ya no está en el chat.');
  const wait = waitSeconds(message);
  if (wait > 0) parts.push(`Telegram pidió esperar ${wait} s antes de reintentar; si vuelve a rechazarlo, inténtalo dentro de un momento.`);
  parts.push('El mensaje se envía tal como lo escribiste.');
  return parts.join(' ').trim();
}

export function deleteExplanation(message: TdValue | undefined): string {
  return pendingSend(message)
    ? 'El mensaje todavía está saliendo de este dispositivo. Se descartará sin enviarlo y no aparecerá en el chat.'
    : 'El mensaje nunca llegó a Telegram. Se quitará de este dispositivo y no se envía nada a la otra parte.';
}
