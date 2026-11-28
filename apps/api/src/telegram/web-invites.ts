import { TelegramGatewayError } from './tdlib';
import type { TdValue } from './web-text'; // la cota del nombre sigue siendo muda, como la del puente

/**
 * La política de los enlaces de invitación del puente web, medida en `InviteLinks.java`.
 *
 * **Por qué va en su archivo.** En Android esa política vive fuera de la sesión (`InviteLinks.java:9-103`: «Sin sesión,
 * sin TDLib en runtime más allá de los DTOs: todo lo decide Telegram, aquí solo se traduce y se rechaza lo imposible»),
 * y en la web ocurre lo mismo: las tres órdenes de escritura y la paginación comparten las mismas siete negativas, los
 * mismos cinco topes y la misma forma de fila. Dejarlas repartidas por el despacho es lo que hace que un brazo prometa
 * `total` y otro devuelva un array pelado.
 *
 * **Lo que no se copia.** Los `Dialogs` de confirmación de `NativeBridge.java:3690` y `:3726`: en la web la pantalla ya
 * muestra el formulario con sus propios avisos (`InviteLinksPanel.tsx:105-129`), así que el puente escribe cuando el
 * formulario está correcto y Telegram decide el resto. Lo que sí se copia es el orden de las guardas, porque cambiar de
 * orden cambia la frase que lee la persona.
 */

/** `InviteLinks.java:12-16`: la página, los dos topes de texto y los dos numéricos. */
export const INVITE_PAGE = 20;
export const INVITE_URL = 512;
export const INVITE_NAME = 32;
export const INVITE_MEMBERS = 99_999;
export const INVITE_SPAN = 31_536_000;

/** `NativeBridge.java:3641`, `:3678`, `:3736`: las tres órdenes y la lista comparten esta negativa. */
export const INVITE_SCOPE = 'Los enlaces de invitación solo existen en grupos y canales.';
/** `NativeBridge.java:3646`: un marcador de otra cuenta, de otro chat o de otra pestaña no se sigue leyendo. */
export const INVITE_STALE = 'Vuelve a abrir los enlaces para continuar.';
/** `InviteLinks.java:31-36`: las cuatro formas que el marcador no admite. */
export const INVITE_BAD_CURSOR = 'El marcador de enlaces no es válido.';
/** `NativeBridge.java:3673`: `validUrl` falla antes de prometer una edición. */
export const INVITE_BAD_URL = 'El enlace no es válido.';
/** `NativeBridge.java:3709`, `:3743`: `getChatInviteLink` no devolvió ese enlace para este chat. */
export const INVITE_GONE = 'Telegram ya no reconoce ese enlace en este chat.';
/** `NativeBridge.java:3711-3713`: las tres razones por las que Telegram no deja tocar un enlace. */
export const INVITE_SUBSCRIPTION = 'Los enlaces de suscripción se administran desde Stars.';
export const INVITE_PRIMARY = 'El enlace principal no admite nombre, caducidad ni límite: revócalo y Telegram creará uno nuevo.';
export const INVITE_REVOKED = 'Ese enlace ya está revocado y no se puede editar.';
/** `NativeBridge.java:3717` y `:3748`: crear es de administradores, cambiar y revocar son de quien lo creó. */
export const INVITE_FOREIGN = 'Solo el propietario puede cambiar un enlace creado por otra persona.';
export const INVITE_FOREIGN_REVOKE = 'Solo el propietario puede revocar un enlace creado por otra persona.';
/** `NativeBridge.java:3740`: revocar sin enlace no es una orden, es un botón pulsado por error. */
export const INVITE_NO_LINK = 'Indica qué enlace quieres revocar.';
/** `NativeBridge.java:3663` y `:3670`: la proyección de Telegram no dio una fila usable. */
export const INVITE_FAILED = 'No se pudieron preparar los enlaces de invitación.';
/** `NativeBridge.java:3645`, `:3689`, `:3716`, `:3746`: cuatro permisos pedidos, cuatro frases distintas. */
export const INVITE_PERMISSION = {
  list: 'Telegram no concede a esta cuenta permiso para revisar sus enlaces de invitación.',
  create: 'Telegram no concede a esta cuenta permiso para crear enlaces de invitación.',
  edit: 'Telegram no concede a esta cuenta permiso para editar sus enlaces de invitación.',
  revoke: 'Telegram no concede a esta cuenta permiso para revocar sus enlaces de invitación.',
};
/** `InviteLinks.java:75-84`: los seis motivos por los que el formulario no se puede enviar. */
export const INVITE_PROBLEM = {
  name: 'El nombre del enlace no es válido.',
  long: 'El nombre del enlace no puede superar 32 caracteres.',
  span: 'La caducidad del enlace no es válida.',
  year: 'Telegram no permite enlaces que caduquen más allá de un año.',
  members: 'El límite de miembros debe estar entre 0 y 99.999.',
  both: 'Un enlace que exige aprobación no puede limitar además el número de miembros.',
};
/** `NativeBridge.java:3690` y `:3724`: el nombre con el que Telegram guarda un enlace sin título. */
export const INVITE_DEFAULT_NAME = 'WRGram';
export const INVITE_UNNAMED = 'sin nombre';

/** `InviteLinks.java:27`: el marcador opaco es `fecha:enlace`. */
export function inviteToken(date: number, link: string): string {
  return `${Math.max(0, Math.trunc(date))}:${link ?? ''}`;
}

/** `InviteLinks.java:30-38`: vacío es «desde el principio»; lo demás tiene una sola forma válida. */
export function inviteCursor(value: unknown): { date: number; link: string } | null {
  const raw = typeof value === 'string' ? value : '';
  if (!raw) return null;
  const split = raw.indexOf(':');
  const head = split <= 0 || split === raw.length - 1 ? '' : raw.slice(0, split);
  const link = split <= 0 ? '' : raw.slice(split + 1);
  if (!head || !/^[0-9]{1,10}$/.test(head) || !link || link.length > INVITE_URL || /\s/.test(link)) {
    throw new TelegramGatewayError(400, INVITE_BAD_CURSOR);
  }
  return { date: Number(head), link };
}

/** `InviteLinks.java:40-44`: una fila sin enlace, o con un enlace más largo que la columna, no se pinta. */
export function inviteRow(link: TdValue): TdValue | null {
  const url = typeof link?.invite_link === 'string' ? link.invite_link : '';
  if (!url || url.length > INVITE_URL) return null;
  const name = typeof link.name === 'string' ? link.name.slice(0, INVITE_NAME) : ''; // `InviteLinks.java:44` poda el nombre sin punto; el `limit` de `NativeBridge.java:3750` es el del diálogo, no el de la fila
  return {
    link: url,
    name,
    creator: String(Math.max(0, Number(link.creator_user_id) || 0)),
    created: Math.max(0, Number(link.date) || 0),
    edited: Math.max(0, Number(link.edit_date) || 0),
    expires: Math.max(0, Number(link.expiration_date) || 0),
    memberLimit: Math.max(0, Number(link.member_limit) || 0),
    memberCount: Math.max(0, Number(link.member_count) || 0),
    pending: Math.max(0, Number(link.pending_join_request_count) || 0),
    approval: link.creates_join_request === true,
    primary: link.is_primary === true,
    revoked: link.is_revoked === true,
    paid: link.subscription_pricing != null,
  };
}

/** `InviteLinks.java:57-68`: la página se anuncia como aproximada y el marcador solo sale si la fila llenó la página. */
export function invitePage(rows: TdValue[], total: number, revoked: boolean): TdValue {
  const data: TdValue = { total: Math.max(0, Math.trunc(total) || 0), links: rows, revoked, next: false };
  if (!rows.length) return data;
  const full = rows.length >= INVITE_PAGE;
  data.next = full;
  if (full) data.cursor = inviteToken(rows[rows.length - 1].created, rows[rows.length - 1].link);
  return data;
}

/** `InviteLinks.java:71-74`: solo las formas que Telegram produce de verdad llegan a `edit`/`revoke`. */
export function inviteValidUrl(value: unknown): boolean {
  if (typeof value !== 'string' || !value || value.length > INVITE_URL || /\s/.test(value)) return false;
  return /(?:^https:\/\/(?:t\.me|telegram\.me|telegram\.dog)\/(?:join\?invite=\S+|joinchat\/\S+|\+\S+|[a-zA-Z][a-zA-Z0-9_]{3,31}$)|^tg:\/\/join\?invite=\S+$)/i.test(value);
}

/** `InviteLinks.java:77-84`: null significa que el formulario se puede enviar. */
export function inviteProblem(name: string, expiresIn: number, memberLimit: number, approval: boolean): string {
  if (typeof name !== 'string') return INVITE_PROBLEM.name;
  if (name.length > INVITE_NAME) return INVITE_PROBLEM.long;
  if (expiresIn < 0) return INVITE_PROBLEM.span;
  if (expiresIn > INVITE_SPAN) return INVITE_PROBLEM.year;
  if (memberLimit < 0 || memberLimit > INVITE_MEMBERS) return INVITE_PROBLEM.members;
  if (approval && memberLimit > 0) return INVITE_PROBLEM.both;
  return '';
}

/** `InviteLinks.java:87-93`: caducidad absoluta a partir de los segundos elegidos; 0 es «sin caducidad». */
export function inviteExpiration(now: number, expiresIn: number): number {
  if (expiresIn <= 0) return 0;
  if (expiresIn > INVITE_SPAN) throw new TelegramGatewayError(400, INVITE_PROBLEM.year);
  const value = Math.floor(now) + expiresIn;
  if (value > 2_147_483_647) throw new TelegramGatewayError(400, INVITE_PROBLEM.span);
  return value;
}

/** `InviteLinks.java:96-98`: principal, de suscripción o revocado no admiten estos cambios. */
export function inviteEditable(link: TdValue): boolean {
  return !!link && link.is_primary !== true && link.subscription_pricing == null && link.is_revoked !== true;
}
