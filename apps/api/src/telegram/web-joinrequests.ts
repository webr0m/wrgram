import { TelegramGatewayError } from './tdlib';
import { recorta, type TdValue } from './web-text';

/**
 * La cola de solicitudes de ingreso de un grupo.
 *
 * Android la tiene repartida en dos archivos: `JoinRequests.java` es proyección pura —la fila, la página con su
 * marcador y las dos guardas de forma— y `NativeBridge.java:3561-3637` es lo que necesita sesión: el tipo de chat,
 * el permiso, los nombres y la memoria del marcador último. Aquí viven las dos mitades, porque la web no tiene un
 * puente nativo que las haga, y coinciden con las reglas que el andamio de diseño (`preview.ts:1936-1976`) ya
 * prometía a la pantalla: `{total, requests, next, cursor}` con veinte filas por página.
 */

/** `JoinRequests.java:12`: veinte por página, y el tamaño no lo decide quien llama. */
export const JOIN_PAGE = 20;
/** `JoinRequests.java:27` recorta la bio a 140 y `NativeBridge.java:3602` el nombre a 80 con `NativeSnapshot.limit`. */
export const JOIN_BIO = 140, JOIN_NAME = 80;
/** `JoinRequests.java:51`, `:59` y `:61`: las tres formas de marcador roto se niegan con la misma frase. */
export const JOIN_CURSOR_BAD = 'El marcador de solicitudes no es válido.';
/** `NativeBridge.java:3563` y `:3613`: la cola no existe fuera de un grupo o un canal. */
export const JOIN_NOT_GROUP = 'Las solicitudes de ingreso solo existen en grupos y canales.';
/** `NativeBridge.java:3567`: un marcador de otra cuenta, de otro chat o de otra página ya no vale. */
export const JOIN_CURSOR_STALE = 'Vuelve a abrir las solicitudes para continuar.';
/** `NativeBridge.java:3573` y `:3624`: las dos negativas de permiso, la de mirar y la de decidir. */
export const JOIN_NO_READ = 'Telegram no concede a esta cuenta permiso para revisar solicitudes de ingreso.';
export const JOIN_NO_WRITE = 'Telegram no concede a esta cuenta permiso para decidir solicitudes de ingreso.';
/** `NativeBridge.java:3620`. */
export const JOIN_SELF = 'Esa solicitud no se puede responder desde aquí.';

/** Los dos techos de `JoinRequests.offset` (`:56-57`): `long.parseLong` para la persona, `int.parseInt` para la fecha. */
const USER_MAX = BigInt('9223372036854775807'), DATE_MAX = 2_147_483_647;

const bad = (message: string): never => { throw new TelegramGatewayError(400, message); };

/**
 * `JoinRequests.row` (`:23-28`): la fila sin nombre. El identificador viaja como texto —un `int53` no cabe en un
 * número de JavaScript sin perder dígitos— y una solicitud sin persona no es fila: `:24` la descarta.
 */
export function joinRow(request: TdValue | undefined): { userId: string; date: number; bio: string } | undefined {
  const userId = String(request?.user_id ?? 0);
  if (!request || userId === '0') return undefined;
  return { userId, date: Math.max(0, Number(request.date) || 0), bio: recorta(String(request.bio ?? ''), JOIN_BIO) };
}

/** `JoinRequests.token` (`:44`): el marcador opaco es la última fila de la página, identificador y fecha. */
export const joinToken = (userId: string, date: number): string => `${userId}:${date}`;

/**
 * `JoinRequests.offset` (`:47-63`) hecho forma de TDLib. Vacío es «desde el principio»; lo demás tiene que ser
 * `id:fecha` con las dos partes mayores que cero y dentro de sus techos. Un marcador roto se niega, no se ignora:
 * ignorarlo volvería a traer la primera página y la pantalla la añadiría al final como si fuera nueva.
 */
export function joinOffset(value: unknown): { userId: string; date: number } | undefined {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (!raw) return undefined;
  const parts = raw.split(':');
  if (parts.length !== 2 || !/^\d+$/.test(parts[0]) || !/^\d+$/.test(parts[1])) bad(JOIN_CURSOR_BAD);
  const userId = BigInt(parts[0]);
  const date = Number(parts[1]);
  if (userId === 0n || userId > USER_MAX || date < 1 || date > DATE_MAX) bad(JOIN_CURSOR_BAD);
  return { userId: parts[0], date };
}

/** La misma posición, convertida en el `chatJoinRequest` que pide `getChatJoinRequests.offset_request`. */
export const joinCursor = (offset: { userId: string; date: number }): TdValue =>
  ({ _: 'chatJoinRequest', user_id: Number(offset.userId), date: offset.date, bio: '' });

/**
 * `JoinRequests.page` (`:31-42`): «hay más» es la página llena, no el cálculo de lo que queda —ninguna de las dos
 * capas sabe cuántas solicitudes hay detrás de la última fila que trajo—, y el marcador solo se emite con ella.
 */
export function joinPage(rows: { userId: string; date: number }[] | undefined, total: number):
  { total: number; requests: { userId: string; date: number }[]; next: boolean; cursor: string } {
  const values = Array.isArray(rows) ? rows : [];
  const full = values.length >= JOIN_PAGE;
  const last = values[values.length - 1];
  return { total: Math.max(0, Math.floor(Number(total) || 0)), requests: values, next: full, cursor: full && last ? joinToken(last.userId, last.date) : '' };
}
