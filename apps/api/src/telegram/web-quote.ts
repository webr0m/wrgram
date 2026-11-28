import { extractContent, TelegramGatewayError } from './tdlib';
import { fromTdEntities, recorta, type TdValue } from './web-text';

/**
 * La cita de texto al responder. Android la tiene repartida en tres sitios: `ReplyQuote.java` valida y recorta
 * lo que el usuario seleccionó antes de mandárselo a TDLib, `NativeBridge.java:751` lo comprueba contra el
 * mensaje original que saca de su caché y `NativeSnapshot.java:229` proyecta la chapa que la burbuja pinta.
 * Aquí vive las tres cosas, porque la web no tiene puente nativo que las haga: sin este módulo el compositor
 * no puede citar (el brazo `send.text` reventaba la selección) y la chapa salía con un número de mensaje en
 * lugar del texto citado.
 */

/** `ReplyQuote.java:17-19`: las mismas tres negativas que dan Android y Windows. */
export const QUOTE_NOT_TEXT = 'Solo se puede citar el texto de un mensaje.';
export const QUOTE_EMPTY = 'La cita no puede estar vacía.';
export const QUOTE_MISMATCH = 'La cita no coincide con el texto del mensaje.';

/** `NativeSnapshot.java:229`: lo que la chapa dice cuando el original no está en la caché del cliente. */
export const REPLY_UNLOADED = 'Respuesta a otro mensaje';

/** `NativeSnapshot.caption` (`:482`): un original que se autodestruye se cita sin descubrir su contenido. */
export const REPLY_TEMPORAL = 'Contenido temporal · ábrelo en Telegram oficial';

/** `ReplyQuote.java:51-55`: los siete tipos que Telegram deja dentro de una cita. */
const PERMITIDAS = new Set(['textEntityTypeBold', 'textEntityTypeItalic', 'textEntityTypeUnderline', 'textEntityTypeStrikethrough', 'textEntityTypeSpoiler', 'textEntityTypeCustomEmoji', 'textEntityTypeDateTime']);

/**
 * `NativeSnapshot.formatted` (`:503-513`): los nueve contenidos cuyo texto se puede citar. Lo que no está aquí
 * no tiene cadena que recortar, así que respondérsele con selección no es una cita: es responder al mensaje.
 */
function formatted(content: TdValue | undefined): TdValue | undefined {
  if (content?._ === 'messageText') return content.text;
  if (content?._ === 'messagePhoto' || content?._ === 'messageVideo' || content?._ === 'messageAnimation' || content?._ === 'messageDocument' || content?._ === 'messageAudio' || content?._ === 'messagePaidMedia') return content.caption;
  if (content?._ === 'messageGame') return content.game?.text;
  return undefined;
}

/** `ReplyQuote.source` (`:58-61`): sin auto-destrucción y con texto formateado; lo demás no es citable. */
function source(message: TdValue | undefined): TdValue | undefined {
  if (!message || message._ !== 'message' || message.self_destruct_type) return undefined;
  return formatted(message.content);
}

/** `ReplyQuote.problem` (`:33-37`). */
export function quoteProblem(original: string, quote: string, position: number): string | undefined {
  if (!quote) return QUOTE_EMPTY;
  if (position < 0 || position + quote.length > original.length || original.slice(position, position + quote.length) !== quote) return QUOTE_MISMATCH;
  return undefined;
}

/** `ReplyQuote.clip` (`:39-49`): las siete admitidas, recortadas al trozo y desplazadas a su origen. */
export function clip(entities: readonly TdValue[] | undefined, position: number, length: number): TdValue[] {
  const kept: TdValue[] = [];
  for (const entity of entities ?? []) {
    if (!PERMITIDAS.has(entity?.type?._)) continue;
    const from = Math.max(entity.offset ?? 0, position), to = Math.min((entity.offset ?? 0) + (entity.length ?? 0), position + length);
    if (to <= from) continue;
    kept.push({ ...entity, offset: from - position, length: to - from });
  }
  return kept;
}

/**
 * `ReplyQuote.of` (`ReplyQuote.java:23-31`) en el punto donde lo llama `NativeBridge.java:751`: entra el mensaje
 * que TDLib devolvió por `getMessage` y el objeto `{text, position}` que el dispositivo seleccionó. Sale el
 * `inputTextQuote` de TDLib, armado en `ReplyQuote.java:31` con las entidades recortadas; las negativas son las
 * tres frases del puente, que el brazo reenvía tal cual porque Android hace `a.fail(invalid.getMessage())` en
 * `NativeBridge.java:751`.
 */
export function toTdQuote(original: TdValue | undefined, quote: unknown): TdValue {
  const cited = source(original) ?? {};
  const text = typeof cited?.text === 'string' ? cited.text : '';
  if (!text) throw new TelegramGatewayError(400, QUOTE_NOT_TEXT);
  const chosen = (quote && typeof quote === 'object' ? quote : {}) as TdValue;
  const piece = typeof chosen.text === 'string' ? chosen.text : '';
  const position = Number.isInteger(chosen.position) ? chosen.position : -1;
  const problem = quoteProblem(text, piece, position);
  if (problem) throw new TelegramGatewayError(400, problem);
  return { _: 'inputTextQuote', text: { text: piece, entities: clip(cited.entities, position, piece.length) }, rich_texts: [], position };
}

/** Lo que la chapa necesita del original: el texto que se cita y quién lo escribió. */
export type CitedOriginal = { text: string; author: string };

/** La fila ya proyectada, que es la segunda mitad de la caché web: tiene el texto y el nombre resueltos. */
type Fila = { chatId: string; messageId: number; text: string; sender: string; web?: { text?: string } };

/** `NativeSnapshot.caption` + `session.senderName` sobre un mensaje crudo de TDLib, con los cortes de `:229`. */
export function citedCaption(message: TdValue, name: (sender: TdValue | undefined) => string): CitedOriginal {
  const author = recorta(name(message.sender_id), 80);
  if (message.self_destruct_type || message.ephemeral_content) return { text: REPLY_TEMPORAL, author };
  const cited = formatted(message.content);
  return { text: recorta(cited?.text || extractContent(message.content).text, 120), author };
}

/**
 * Las dos mitades de la caché con la que la web responde a `session.message()`: el lote crudo que se está
 * proyectando —la página de historial que aún no llegó al almacén— y las filas ya guardadas de la ventana.
 * `name` es el `senderName` de la sesión, y solo hace falta para el crudo: la fila ya trae el nombre puesto.
 */
export function citedSource(batch: readonly TdValue[], filas: readonly Fila[], name: (sender: TdValue | undefined) => string) {
  return (chatId: string, messageId: string): CitedOriginal | undefined => {
    const raw = batch.find(item => String(item.id ?? 0) === messageId && String(item.chat_id ?? '') === chatId);
    if (raw) return citedCaption(raw, name);
    const fila = filas.find(item => item.chatId === chatId && String(item.messageId) === messageId);
    return fila ? { text: fila.web?.text || fila.text, author: fila.sender } : undefined;
  };
}

/**
 * `NativeSnapshot.java:229`: las cuatro claves de la chapa. El `original` lo resuelve la sesión con su caché
 * —el lote crudo que se está proyectando y la ventana ya guardada del chat—, igual que Android pregunta a
 * `session.message()` solo por el chat de delante: una respuesta desde otro chat o tema se proyecta sin
 * texto citado, y `citation` lo dice con la frase del puente en lugar de dejar la chapa vacía.
 */
export function citation(message: TdValue, cited?: (chatId: string, messageId: string) => CitedOriginal | undefined): TdValue {
  const reply = message.reply_to?._ === 'messageReplyToMessage' ? message.reply_to : undefined;
  if (!reply) return {};
  const chatId = String(reply.chat_id ?? 0) !== '0' ? String(reply.chat_id) : String(message.chat_id ?? 0);
  const messageId = String(reply.message_id ?? 0);
  const quote = reply.quote?.text?.text ? { text: String(reply.quote.text.text), position: Number(reply.quote.position ?? 0), entities: fromTdEntities(reply.quote.text) } : undefined;
  const original = chatId === String(message.chat_id ?? 0) ? cited?.(chatId, messageId) : undefined;
  return {
    reply: original ? original.text : REPLY_UNLOADED,
    ...(original ? { replyAuthor: original.author } : {}),
    ...(Number(chatId) !== 0 && Number(messageId) !== 0 ? { replyTo: { chatId, messageId } } : {}),
    ...(quote ? { replyQuote: quote } : {}),
  };
}
