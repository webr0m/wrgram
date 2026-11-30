import type { WebMessage } from '@wrgram/telegram';
import { type TdValue } from './web-text';

/** La forma que `web-state.ts:129` declara para la fila: aquí se construye rama a rama y se entrega ya tipada. */
export type ForwardBadge = NonNullable<WebMessage['forward']>;

/**
 * La chapa de procedencia de un mensaje reenviado. En Android vive en `ForwardOrigin.java` —**58** renglones—, que
 * `NativeSnapshot.java:228` baja a la fila dentro de `if(!temporary)` y `App.tsx:104` pinta sobre la burbuja con la
 * etiqueta de `messageProvenance.ts:15`. Del lado web estaba escrito a medias: `contract.ts:174` declara la forma con
 * sus siete claves, `preview.ts:457` la modelaba en el índice simulado y `messageProvenance.ts:9` ya decidía cuándo es
 * navegable, pero `tdlib.ts` no leía `forward_info` en toda su vida: un reenvío llegaba al navegador sin decir de dónde.
 */

/** `ForwardOrigin.Names:11-14`: los dos nombres que la chapa pide, y los dos salen del cache de la sesión. */
export interface ForwardNames { user(id: string): string | undefined; chat(id: string): string | undefined }

/** Los cuatro orígenes que el puente sabe nombrar (`project:22-42`); con cualquier otro la fila sale sin chapa. */
export const FORWARD_KINDS = ['user', 'hidden', 'chat', 'channel'] as const;

/** `ForwardOrigin.text:51-53` con `limit:55-57`: el nombre se recorta en **120**, sin punto suspensivo. */
const NOMBRE = 120;
/** `ForwardOrigin.signature:47-49`: la firma del canal va detrás y se corta en **80** por la misma coma. */
const FIRMA = 80;

/** Un id largo viaja en texto (`project:25`, `:33`, `:38`, `:40`): un chat de canal pasa de 2^53 y de un `int`. */
const idText = (value: unknown): string => typeof value === 'string' && /^\d{1,20}$/.test(value.trim()) ? value.trim()
  : typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? String(value) : '';

const presente = (id: string) => id !== '' && id !== '0';

/** `ForwardOrigin.text:51-53`: la reserva cuando el nombre no está, y el recorte cuando sí. */
const texto = (value: unknown, reserva: string): string => {
  const limpio = typeof value === 'string' ? value.trim() : '';
  return limpio === '' ? reserva : limpio.slice(0, NOMBRE);
};

/** `ForwardOrigin.signature:47-49`: una firma en blanco no escribe la clave, igual que en el puente. */
const firma = (data: TdValue, value: unknown): void => {
  const limpio = typeof value === 'string' ? value.trim() : '';
  if (limpio !== '') data.signature = limpio.slice(0, FIRMA);
};

/**
 * `ForwardOrigin.project:18-45`, rama por rama. Las cuatro reservas son las suyas —«un usuario», «un usuario
 * anónimo», «una conversación», «un canal»—, y ningún nombre se pregunta a Telegram: si el cache no lo tiene,
 * la chapa sale con la reserva, y el identificador del mensaje original solo lo trae un post de canal
 * (`project:39-40`). `userId`, `chatId` y `messageId` viajan en texto porque `messageProvenance.ts:10` los compara con la cadena `'0'`.
 */
export function forwardOrigin(info: TdValue | undefined, names: ForwardNames | undefined): ForwardBadge | undefined {
  const origin = info?.origin;
  if (!info || !origin || !names) return undefined; // `project:19`: sin origen, sin resolvedor, sin chapa
  const data: TdValue = {};
  if (origin._ === 'messageOriginUser') {
    const autor = idText(origin.sender_user_id); // `:23-25`: un usuario anónimo no es un origen de este tipo
    if (!presente(autor)) return undefined;
    data.kind = 'user'; data.userId = autor; data.name = texto(names.user(autor), 'un usuario');
  } else if (origin._ === 'messageOriginHiddenUser') {
    // `:26-29`: Telegram ya ocultó a esa persona a propósito; solo se copia el nombre que dejó mostrar.
    data.kind = 'hidden'; data.name = texto(origin.sender_name, 'un usuario anónimo');
  } else if (origin._ === 'messageOriginChat') {
    const fuente = idText(origin.sender_chat_id);
    data.kind = 'chat'; data.name = texto(presente(fuente) ? names.chat(fuente) : undefined, 'una conversación'); // `:32`
    if (presente(fuente)) data.chatId = fuente; // `:33`
    firma(data, origin.author_signature); // `:34`
  } else if (origin._ === 'messageOriginChannel') {
    const fuente = idText(origin.chat_id), post = idText(origin.message_id);
    data.kind = 'channel'; data.name = texto(presente(fuente) ? names.chat(fuente) : undefined, 'un canal'); // `:37`
    if (presente(fuente)) data.chatId = fuente; // `:38`
    // `:39-40`: solo un post de canal tiene una dirección a la que navegar; un chat o un usuario, nunca.
    if (presente(fuente) && presente(post)) data.messageId = post;
    firma(data, origin.author_signature); // `:41`
  } else return undefined; // `:42`
  const date = Number(info.date) || 0;
  if (date > 0) data.date = date; // `:43`: la fecha es el `date` de `TdApi.java:54075`, no el del envío
  return data as ForwardBadge;
}

/**
 * `NativeSnapshot.forwardNames:133-142` con las dos cachés de la sesión. El puente lee `session.user(id)` y
 * `session.chat(id)` —dos mapas ya rellenados por los avisos— y devuelve nulo cuando no están o cuando el nombre
 * sale en blanco; el `first_name` y el `last_name` se sueldan y se recortan igual, y el título del chat se entrega
 * tal cual, sin recortarlo aquí, porque el recorte lo hace `text:51-53` sobre lo que el resolvedor devuelve.
 */
export function forwardNames(users: Map<string, TdValue>, chats: Map<string, TdValue>): ForwardNames {
  return {
    user: (id) => {
      const value = users.get(id);
      const nombre = `${typeof value?.first_name === 'string' ? value.first_name : ''} ${typeof value?.last_name === 'string' ? value.last_name : ''}`.trim();
      return nombre === '' ? undefined : nombre; // `:136-138`
    },
    chat: (id) => {
      const titulo = chats.get(id)?.title;
      return typeof titulo === 'string' && titulo.trim() !== '' ? titulo : undefined; // `:140`
    },
  };
}
