import { TelegramGatewayError } from './tdlib';
import { type TdValue } from './web-text';

/**
 * El hilo de comentarios de un post de canal. En Android vive en `MessageThread.java`, y la web no tenía ninguna
 * de sus tres piezas: `badge:18-26` —el contador que `NativeSnapshot.java:230` baja a la fila y que `App.tsx:1173`
 * y `:1276` convierten en la pastilla «N comentarios»—, `summary:30-38` —la cabecera que `NativeBridge.java:3540`
 * responde en `thread.load`— y `cursor:45-51` —el pie de la paginación—. Sin la primera la pantalla no ofrece el
 * hilo; sin la segunda `thread.load` contestaba `{messages, next:número}` y `CommentThread.tsx:36` rechazaba la
 * página por no traer `chatId`, así que el modal se quedaba en su frase de reserva aunque Telegram sí los tuviera.
 */

/** `NativeBridge.java:3533`: sin mensaje raíz no hay hilo que abrir, y el id de 64 bits no se adivina. */
export const THREAD_NO_ROOT = 'El mensaje no tiene comentarios que abrir.';
/** `NativeBridge.java:3543`: `GetMessageThread` respondió sin cabecera, así que no hay dónde navegar. */
export const THREAD_NO_HEAD = 'Telegram no devolvió la conversación de estos comentarios.';
/** `NativeBridge.java:3553`: cualquier fallo del par de consultas se despide con la misma frase. */
export const THREAD_FAILED = 'No se pudieron preparar los comentarios.';

/** `NativeBridge.java:3550`: la página que el puente pide, fija en 40 como en Android. */
export const THREAD_PAGE = 40;

/** Un id largo viaja en texto: `MessageThread.java:29` lo dice porque un chat de canal pasa de 2^53. */
const idText = (value: unknown): string => typeof value === 'string' && /^-?\d{1,20}$/.test(value) ? value
  : typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : '';

/** `optLong(...,0)` de `NativeBridge.java:3532`: la pantalla manda los ides en texto y el cursor puede faltar. */
const longValue = (value: unknown): number => {
  const numero = typeof value === 'string' && /^-?\d{1,20}$/.test(value.trim()) ? Number(value.trim()) : Number(value);
  return Number.isFinite(numero) && numero > 0 ? Math.trunc(numero) : 0;
};

/** `MessageThread.badge:19-25`: sin `interactionInfo` no hay contador que leer, y «0 comentarios» no se puede abrir. */
export function threadBadge(message: TdValue | undefined): { comments: number; canOpen?: boolean } | undefined {
  const replies = message?.interaction_info?.reply_info;
  if (!replies || typeof replies !== 'object') return undefined;
  const count = Math.max(0, longValue(replies.reply_count));
  return count > 0 ? { comments: count, canOpen: true } : { comments: count };
}

/** `MessageThread.summary:30-37`: la cabecera del hilo; un chat o un id de hilo en cero significa que no existe. */
export function threadSummary(info: TdValue | undefined): TdValue | undefined {
  const chat = idText(info?.chat_id), root = idText(info?.message_thread_id);
  if (chat === '' || chat === '0' || root === '' || root === '0') return undefined;
  return { chatId: chat, threadId: root, comments: Math.max(0, longValue(info?.reply_info?.reply_count)), unread: Math.max(0, longValue(info?.unread_message_count)) };
}

/** `MessageThread.cursor:45-51`: el identificador más antiguo de la página, y 0 cuando la página dejó de retroceder. */
export function threadCursor(messages: TdValue[] | undefined, previous: number): number {
  let oldest = 0;
  for (const row of messages ?? []) { const id = longValue(row?.id); if (id > 0 && (oldest === 0 || id < oldest)) oldest = id; }
  return oldest > 0 && (previous === 0 || oldest < previous) ? oldest : 0;
}

/**
 * `NativeBridge.threadLoad:3530-3538` y `threadHistory:3550-3556` juntos. El puente guarda en campos de sesión el
 * hilo que tiene abierto (`threadOwner`/`threadRootChat`/`threadRootId`/`threadNext`) porque Android solo puede
 * tener uno, y corta la página siguiente si cambió algo —la frase «Vuelve a abrir los comentarios para continuar.»
 * de `:3535`—. El gateway no tiene esa ventana única: dos pestañas pueden leer hilos distintos a la vez, así que la
 * cabecera se vuelve a pedir en cada página y lo único que se respeta es el cursor que trae la pantalla. La
 * respuesta es la misma forma que arma `head.put("messages",…).put("next",…)` de `:3556`.
 */
export async function threadLoad(context: { invoke(query: TdValue): Promise<TdValue>; projectMessages(items: TdValue[]): Promise<TdValue[]> }, params: TdValue, target: string): Promise<TdValue> {
  const root = longValue(params.messageId);
  if (root === 0) throw new TelegramGatewayError(400, THREAD_NO_ROOT);
  const before = longValue(params.before);
  const head = threadSummary(await context.invoke({ _: 'getMessageThread', chat_id: target, message_id: root }));
  if (!head) throw new TelegramGatewayError(502, THREAD_NO_HEAD);
  const page = await context.invoke({ _: 'getMessageThreadHistory', chat_id: target, message_id: root, from_message_id: before, offset: 0, limit: THREAD_PAGE });
  const rows = (Array.isArray(page.messages) ? page.messages : []).filter(Boolean);
  let messages: TdValue[];
  try { messages = await context.projectMessages(rows); } catch { throw new TelegramGatewayError(502, THREAD_FAILED); } // el `try` de `:3552-3557`, que envuelve la proyección de cada fila, no la llamada
  return { ...head, messages, next: threadCursor(rows, before) !== 0 };
}
