import type { TdValue } from './web-text';

/**
 * El registro de actividad de una comunidad, portado de `NativeBridge.java:2301-2341` (ronda DQ).
 *
 * Android pide `GetChatEventLog(chat.id,"",0,50,allEventFilters(),new long[0])` —el blanco lo pone `target(params)`,
 * la conversación que tiene delante— y proyecta cada fila en `{id, date, title, description}`: el `title` es el nombre
 * de quien actuó (`session.senderName`, `TdSession.java:1310-1316`) cortado a ochenta por `NativeSnapshot.limit:552`, y
 * el `description` es la frase de `adminEventDescription` (`:2302-2341`). Hasta la ronda DQ el brazo web devolvía el
 * `chatEventLog` crudo de TDLib, y la pantalla —`App.tsx:393`, tipada `AdminEvent[]`— no encontraba ni `length` ni
 * `map`: el panel de actividad se quedaba vacío en el navegador mientras en Android pintaba filas.
 *
 * La petición no se negocia con quien llama: Android no lee ningún parámetro salvo el chat, y aquí se escribe igual
 * —consulta vacía, cero de arranque, cincuenta filas y las quince casillas de `:1913` encendidas—. Con `filters` a
 * `null` TDLib no devuelve nada, que es lo que pasaba.
 *
 * La tabla de frases son las treinta y siete ramas de `:2303-2339` y su alternativa de `:2340`, en el orden en que el
 * puente las prueba. La schema de TDLib conoce cincuenta y una acciones `chatEvent*`; las catorce que Android no
 * nombra caen aquí en la misma frase genérica, porque inventar una etiqueta propia sería prometer una lectura que el
 * archivo de Android no hace. Los cuatro nombres del actor (`Tú`, `Usuario de Telegram`, `Conversación`, `Telegram`)
 * son los de `senderName:1312-1316`: el identificador propio se nombra así mismo, y una fila cuyo autor no llegó al
 * caché se nombra por lo que falta, no por lo que se supone.
 *
 * Lo que no viaja: la segunda negativa del puente —«No se pudo preparar el registro de actividad.»— es el `catch` que
 * envuelve su `JSONArray`. Aquí la fila se arma con objetos de JavaScript, no hay construcción que falle, y un registro
 * sin eventos responde una lista vacía, que es exactamente lo que Android fabrica cuando `result.events` viene `null`.
 */

/** `NativeBridge.java:2301`: el `50` del `GetChatEventLog`. */
export const ADMIN_EVENT_LIMIT = 50;

/** `NativeSnapshot.limit(actor, 80)`, en la misma línea del `object(...)`. */
export const ADMIN_TITLE_LIMIT = 80;

/** La negativa de la forma del chat, en `:2301`. */
export const ADMIN_NOT_SUPER = 'El registro de actividad solo está disponible en supergrupos y canales.';

/** Las cuatro formas de `senderName:1312-1316`. */
export const ADMIN_SELF = 'Tú';
export const ADMIN_NO_USER = 'Usuario de Telegram';
export const ADMIN_NO_CHAT = 'Conversación';
export const ADMIN_NO_SENDER = 'Telegram';

/** Las quince casillas de `allEventFilters:1913`, en el orden de los quince `true` del constructor de `TdApi.java:15257`. */
export const ADMIN_FILTER_FIELDS = [
  'message_edits', 'message_deletions', 'message_pins', 'member_joins', 'member_leaves', 'member_invites',
  'member_promotions', 'member_restrictions', 'member_tag_changes', 'info_changes', 'setting_changes',
  'invite_link_changes', 'video_chat_changes', 'forum_changes', 'subscription_extensions',
] as const;

/** Las treinta y siete ramas de `adminEventDescription:2303-2339`, en el orden en que el puente las prueba. */
export const ADMIN_EVENT_ACTIONS: [string, string][] = [
  ['chatEventMessageEdited', 'Editó un mensaje'],
  ['chatEventMessageDeleted', 'Eliminó un mensaje'],
  ['chatEventMessagePinned', 'Fijó un mensaje'],
  ['chatEventMessageUnpinned', 'Desfijó un mensaje'],
  ['chatEventPollStopped', 'Detuvo una encuesta'],
  ['chatEventMemberJoined', 'Se unió al chat'],
  ['chatEventMemberJoinedByInviteLink', 'Se unió mediante un enlace de invitación'],
  ['chatEventMemberJoinedByRequest', 'Se unió tras aprobar su solicitud'],
  ['chatEventMemberInvited', 'Invitó a un miembro'],
  ['chatEventMemberLeft', 'Salió del chat'],
  ['chatEventMemberPromoted', 'Cambió el rol de administrador de un miembro'],
  ['chatEventMemberRestricted', 'Restringió o readmitió a un miembro'],
  ['chatEventMemberTagChanged', 'Cambió la etiqueta de un miembro'],
  ['chatEventMemberSubscriptionExtended', 'Extendió una suscripción'],
  ['chatEventTitleChanged', 'Cambió el nombre del chat'],
  ['chatEventDescriptionChanged', 'Cambió la descripción'],
  ['chatEventPhotoChanged', 'Cambió la foto del chat'],
  ['chatEventUsernameChanged', 'Cambió el nombre público'],
  ['chatEventActiveUsernamesChanged', 'Cambió los nombres públicos activos'],
  ['chatEventPermissionsChanged', 'Cambió los permisos predeterminados'],
  ['chatEventSlowModeDelayChanged', 'Cambió el modo lento'],
  ['chatEventMessageAutoDeleteTimeChanged', 'Cambió el borrado automático'],
  ['chatEventInvitesToggled', 'Cambió la opción de invitaciones'],
  ['chatEventHasProtectedContentToggled', 'Cambió la protección de contenido'],
  ['chatEventLinkedChatChanged', 'Cambió el chat vinculado'],
  ['chatEventLocationChanged', 'Cambió la ubicación del chat'],
  ['chatEventStickerSetChanged', 'Cambió el set de stickers'],
  ['chatEventInviteLinkEdited', 'Editó un enlace de invitación'],
  ['chatEventInviteLinkRevoked', 'Revocó un enlace de invitación'],
  ['chatEventInviteLinkDeleted', 'Eliminó un enlace de invitación'],
  ['chatEventVideoChatCreated', 'Inició una videollamada'],
  ['chatEventVideoChatEnded', 'Finalizó una videollamada'],
  ['chatEventIsForumToggled', 'Cambió el modo foro'],
  ['chatEventForumTopicCreated', 'Creó un tema'],
  ['chatEventForumTopicEdited', 'Editó un tema'],
  ['chatEventForumTopicDeleted', 'Eliminó un tema'],
  ['chatEventForumTopicPinned', 'Fijó un tema'],
];

/** `:2340`: lo que dice el puente de una acción que no nombró. */
export const ADMIN_EVENT_FALLBACK = 'Acción administrativa';

const DESCRIPCIONES = new Map<string, string>(ADMIN_EVENT_ACTIONS);

/** El objeto de `:1913`: las quince casillas encendidas y ninguna más. */
export function adminEventFilters(): TdValue {
  return Object.fromEntries(ADMIN_FILTER_FIELDS.map(field => [field, true]));
}

/** `adminEventDescription:2302-2341`, con la alternativa de `:2340`. */
export function adminEventDescription(action: TdValue | undefined): string {
  return DESCRIPCIONES.get(String(action?._ ?? '')) ?? ADMIN_EVENT_FALLBACK;
}

/** `NativeSnapshot.limit:552`: el corte largo lleva su elipsis, como en el puente. */
export function adminLimit(value: string, size = ADMIN_TITLE_LIMIT): string {
  return value.length > size ? `${value.slice(0, size)}…` : value;
}

/** La fila de `:2301`: `id` como cadena, la fecha cruda, el actor cortado y la frase de la acción. */
export function adminEventRow(event: TdValue, actor: string): TdValue {
  return { id: String(event.id ?? ''), date: Number(event.date) || 0, title: adminLimit(actor), description: adminEventDescription(event.action) };
}
