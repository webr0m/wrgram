import { TelegramGatewayError } from './tdlib';
import { recorta, type TdValue } from './web-text'; // HH: los nombres que se leen salen con el punto de `NativeSnapshot.limit`

/**
 * La administración de un chat es la parte del puente donde menos margen hay para improvisar: Telegram sólo
 * deja delegar los permisos que la propia cuenta tiene, y la lista de miembros se pinta con dieciséis banderas.
 * Este módulo es la copia de `NativeBridge.memberDto`/`requestedAdminRights`/`groupPermissions`, de
 * `BasicGroupRoster`, de `MemberAdditions` y de `BasicGroupMemberAction` sobre los nombres de campo de TDLib.
 */
const fail: (message: string) => never = (message) => { throw new TelegramGatewayError(400, message); };

/** Los 16 permisos de `ChatAdministratorRights` que la hoja de administración enseña, en el orden de Android. */
export const RIGHT_FIELDS: string[] = [
  'canChangeInfo', 'canPostMessages', 'canEditMessages', 'canDeleteMessages', 'canInviteUsers',
  'canRestrictMembers', 'canPinMessages', 'canManageTopics', 'canPromoteMembers', 'canManageVideoChats',
  'canPostStories', 'canEditStories', 'canDeleteStories', 'canManageDirectMessages', 'canManageTags',
  'canSendWelcomeMessages',
];

/** Las 16 banderas de `ChatPermissions`: son las mismas que la schema de TDLib y que el contrato web. */
export const PERMISSION_FIELDS: string[] = [
  'canSendBasicMessages', 'canSendAudios', 'canSendDocuments', 'canSendPhotos', 'canSendVideos',
  'canSendVideoNotes', 'canSendVoiceNotes', 'canSendPolls', 'canSendOtherMessages', 'canAddLinkPreviews',
  'canReactToMessages', 'canEditTag', 'canChangeInfo', 'canInviteUsers', 'canPinMessages', 'canCreateTopics',
];

/** `canManageVideoChats` → `can_manage_video_chats`: el nombre TDLib nunca lo escribe el visitante. */
const tdKey = (name: string) => name.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`);

/** `administratorRights(member)` de Android: sólo una administración tiene derechos que copiar. */
export function memberRights(member: TdValue | undefined): TdValue | undefined {
  return member?.status?._ === 'chatMemberStatusAdministrator' ? member.status.rights : undefined;
}

/** Los derechos en las claves que la interfaz lee, sin `can_manage_chat`: la pantalla no lo pinta. */
export function rightsDto(rights: TdValue): TdValue {
  const value: TdValue = {};
  for (const field of RIGHT_FIELDS) value[field] = rights[tdKey(field)] === true;
  return value;
}

/** Las banderas de `ChatPermissions` en claves de contrato. */
export function permissionsDto(permissions: TdValue): TdValue {
  const value: TdValue = {};
  for (const field of PERMISSION_FIELDS) value[field] = permissions[tdKey(field)] === true;
  return value;
}

/** `grantedAdminRight`: quien creó el grupo puede todo; una administración sólo delega lo que tiene. */
export function grantedRight(member: TdValue | undefined, field: string): boolean {
  if (!member) return false;
  if (member.status?._ === 'chatMemberStatusCreator') return true;
  const rights = memberRights(member);
  return rights ? rights[tdKey(field)] === true : false;
}

export function canInviteMembers(member: TdValue | undefined): boolean {
  if (!member) return false;
  return member.status?._ === 'chatMemberStatusCreator' || memberRights(member)?.can_invite_users === true;
}

export function canPromoteMembers(member: TdValue | undefined): boolean {
  if (!member) return false;
  return member.status?._ === 'chatMemberStatusCreator' || memberRights(member)?.can_promote_members === true;
}

/** `canRestrictMembers` de Android mira el estado, no el derecho heredado del creador. */
export function canRestrictMembers(member: TdValue | undefined): boolean {
  const status = member?.status;
  if (status?._ === 'chatMemberStatusCreator') return true;
  return status?._ === 'chatMemberStatusAdministrator' && status.rights?.can_restrict_members === true;
}

/** `requiredBool` de Android: sin la bandera no se adivina por defecto, se pide. */
function requiredFlag(params: TdValue, field: string): boolean {
  if (typeof params[field] !== 'boolean') fail(`Falta el permiso ${field}.`);
  return params[field];
}

/** `availableAdminRights`: lo que la hoja puede ofrecer según el tipo de chat. */
export function availableRights(actor: TdValue | undefined, channel: boolean, forum: boolean): TdValue {
  const granted = (field: string) => grantedRight(actor, field);
  return {
    canChangeInfo: granted('canChangeInfo'),
    canPostMessages: channel && granted('canPostMessages'),
    canEditMessages: channel && granted('canEditMessages'),
    canDeleteMessages: granted('canDeleteMessages'),
    canInviteUsers: granted('canInviteUsers'),
    canRestrictMembers: granted('canRestrictMembers'),
    canPinMessages: !channel && granted('canPinMessages'),
    canManageTopics: forum && granted('canManageTopics'),
    canPromoteMembers: granted('canPromoteMembers'),
    canManageVideoChats: granted('canManageVideoChats'),
    canPostStories: granted('canPostStories'),
    canEditStories: granted('canEditStories'),
    canDeleteStories: granted('canDeleteStories'),
    canManageDirectMessages: channel && granted('canManageDirectMessages'),
    canManageTags: !channel && granted('canManageTags'),
    canSendWelcomeMessages: granted('canSendWelcomeMessages'),
  };
}

/**
 * `requestedAdminRights` de Android. Dieciséis booleanos llegan de la interfaz; los que la cuenta no tiene
 * se heredan del rol actual (si lo hay) y, sin rol que copiar, se rechazan con causa.
 */
export function requestedRights(
  params: TdValue, actor: TdValue | undefined, channel: boolean, forum: boolean, current: TdValue | undefined,
): TdValue {
  const chosen: TdValue = {};
  for (const field of RIGHT_FIELDS) {
    const requested = requiredFlag(params, field);
    if (grantedRight(actor, field)) chosen[field] = requested;
    else if (current) chosen[field] = current[tdKey(field)] === true;
    else if (requested) fail('No puedes delegar un permiso que no tienes en Telegram.');
    else chosen[field] = false;
  }
  const on = (field: string) => chosen[field] === true;
  if (channel && (on('canPinMessages') || on('canManageTopics') || on('canManageTags'))
    || !channel && (on('canPostMessages') || on('canEditMessages') || on('canManageDirectMessages'))
    || !forum && on('canManageTopics')) fail('Uno de los permisos no es compatible con este tipo de chat.');
  if (!RIGHT_FIELDS.some(field => on(field))) fail('Selecciona al menos un permiso administrativo.');
  const rights: TdValue = { _: 'chatAdministratorRights', can_manage_chat: true };
  for (const field of RIGHT_FIELDS) rights[tdKey(field)] = on(field);
  // El anonimato no se elige en esta hoja: se conserva, y un canal no lo admite.
  rights.is_anonymous = current !== undefined && !channel && current.is_anonymous === true;
  return rights;
}

/** `chatPermissions$Input` a partir de la hoja de permisos del grupo. */
export function permissionsInput(value: unknown): TdValue {
  if (!value || typeof value !== 'object') fail('Falta la lista de permisos del grupo.');
  const params = value as TdValue;
  const permissions: TdValue = { _: 'chatPermissions' };
  for (const field of PERMISSION_FIELDS) permissions[tdKey(field)] = requiredFlag(params, field);
  return permissions;
}

/** `ChatMembership.inside`: la creadora que se fue y la restringida expulsada no están dentro. */
export function statusInside(status: TdValue | undefined): boolean {
  if (status?._ === 'chatMemberStatusCreator' || status?._ === 'chatMemberStatusRestricted') return status.is_member === true;
  return status?._ === 'chatMemberStatusMember' || status?._ === 'chatMemberStatusAdministrator';
}

export function statusBlocked(status: TdValue | undefined): boolean {
  return status?._ === 'chatMemberStatusBanned';
}

/**
 * `ChatMembership.applicable` (`ChatMembership.java:30-33`): `JoinChat` y `LeaveChat` dicen en la schema que los
 * chats privados y secretos no se unen ni se abandonan por ese método, así que ofrecer la acción ahí es prometer
 * una petición que Telegram rechaza. La forma del chat la dice TDLib, no la fila pintada.
 */
export function membershipApplicable(chat: TdValue | undefined): boolean {
  const type = chat?.type?._;
  return type === 'chatTypeBasicGroup' || type === 'chatTypeSupergroup';
}

/** `ChatOwnership.creator` (`ChatOwnership.java:51-53`): solo cuenta como propietaria quien sigue dentro. */
export function statusCreator(status: TdValue | undefined): boolean {
  return status?._ === 'chatMemberStatusCreator' && status.is_member === true;
}

/**
 * `ChatOwnership.moment` (`ChatOwnership.java:46-48`): en un básico la propiedad cambia en cuanto se sale; en
 * supergrupo o canal, Telegram deja siete días antes de entregársela al heredero.
 */
export const OWNERSHIP_IMMEDIATE = 'immediate';
export const OWNERSHIP_SEVEN_DAYS = 'seven_days';
export function ownershipMoment(chat: TdValue | undefined): string {
  return isBasic(chat) ? OWNERSHIP_IMMEDIATE : OWNERSHIP_SEVEN_DAYS;
}

/**
 * `ChatOwnership.successor` (`ChatOwnership.java:66-68`): el id del heredero lo dice el `User` que devolvió la
 * propia petición, y cero significa que Telegram no respondió —que es distinto de responder que no hay nadie.
 */
export function successorId(user: TdValue | undefined): number {
  const value = Number(user?.id ?? 0);
  return Number.isSafeInteger(value) && value > 0 ? value : 0;
}

/**
 * Las cinco negativas del ingreso y la salida, palabra por palabra como las fija el puente de Android
 * (`NativeBridge.java:2027-2031`). `rondaZ.test.ts` las compara carácter a carácter con la cadena que lee la
 * interfaz (`membership.ts`) y con `DesktopMembership`, porque las tres capas tienen que decir lo mismo.
 */
export const MEMBERSHIP_UNSUPPORTED = 'Unirse y salir solo existen para grupos, supergrupos y canales.';
export const MEMBERSHIP_INSIDE = 'Esta cuenta ya es miembro de esa comunidad en Telegram.';
export const MEMBERSHIP_OUTSIDE = 'Esta cuenta ya no es miembro de esa comunidad en Telegram.';
export const MEMBERSHIP_BLOCKED = 'Telegram bloqueó esta cuenta en esa comunidad: no puede unirse desde WRGram.';
export const MEMBERSHIP_UNKNOWN = 'Telegram devolvió un resultado que WRGram no sabe interpretar. No se dio por hecho que entraste.';
/** `NativeBridge.java:2071`: la cuenta puede cambiar entre la lectura del estado y la escritura. */
export const MEMBERSHIP_ACCOUNT = 'La cuenta cambió. No se envió nada a Telegram.';

/**
 * `ChatMembership.java:17-21`: las cinco claves que este puente puede responder. `cancelled` y `transfer`
 * (`:22`, `ChatOwnership.java:18`) no están: son las dos respuestas que en Android da el `Dialogs` del puente, y en
 * la web ese cuadro lo levanta la pantalla antes de llamar (`App.tsx:987`), así que nunca llegan al bridge.
 */
export const MEMBERSHIP_STATES: string[] = ['joined', 'request', 'guard', 'declined', 'left'];

/** `BasicGroupRoster.status` y `memberDto` comparten palabra: ningún estado nuevo se disfraza de miembro. */
const STATUS_LABEL: Record<string, string> = {
  chatMemberStatusCreator: 'Propietario', chatMemberStatusAdministrator: 'Administrador',
  chatMemberStatusRestricted: 'Restringido', chatMemberStatusMember: 'Miembro',
  chatMemberStatusLeft: 'Salió', chatMemberStatusBanned: 'Baneado',
};

export const rosterStatus = (status: TdValue | undefined): string => STATUS_LABEL[String(status?._ ?? '')] ?? 'Sin estado';

/** `BasicGroupRoster.rank`: creador dentro, administración, el resto dentro, los que se fueron, lo raro. */
export function rosterRank(status: TdValue | undefined): number {
  if (status?._ === 'chatMemberStatusCreator') return status.is_member === true ? 0 : 3;
  if (status?._ === 'chatMemberStatusAdministrator') return 1;
  if (statusInside(status)) return 2;
  return status ? 3 : 4;
}

/** `BasicGroupRoster.order`: copia ordenada sin tocar la lista que dio TDLib; empatados, por identificador. */
export function rosterOrder(members: TdValue[]): TdValue[] {
  return [...members].sort((left, right) => {
    const rank = rosterRank(left?.status) - rosterRank(right?.status);
    if (rank !== 0) return rank;
    return Number(left?.member_id?.user_id ?? 0) - Number(right?.member_id?.user_id ?? 0);
  });
}

/** `BasicGroupRoster.note`: cuántas personas devolvió Telegram y cuántas siguen dentro. */
export function rosterNote(creatorId: number, total: number, inside: number): string {
  if (total <= 0) return 'Telegram no devolvió ninguna persona en la lista de este grupo básico.';
  const head = total === 1
    ? 'Telegram devolvió 1 persona de la lista completa del grupo; '
    : `Telegram devolvió ${total} personas de la lista completa del grupo; `;
  let rest: string;
  if (inside === total) rest = inside === 1 ? 'sigue dentro.' : 'todas siguen dentro.';
  else if (inside === 0) rest = 'ninguna sigue dentro: los demás se fueron o fueron expulsados.';
  else rest = `${inside} siguen dentro y ${total - inside}${total - inside === 1 ? ' se fue o fue expulsada.' : ' se fueron o fueron expulsados.'}`;
  return head + rest + (creatorId === 0 ? ' Telegram no dice quién creó este grupo.' : '');
}

/** `BasicGroupRoster.rosterUsername`: un nombre editable vacío no tapa al primero activo. */
export const rosterUsername = (user: TdValue): string =>
  String(user.usernames?.editable_username ?? '') || String((user.usernames?.active_usernames ?? [])[0] ?? '');

/** `BasicGroupRoster.matches`: la lista ya está en el servidor, así que la búsqueda es local y en minúsculas. */
export function rosterMatches(query: string, name: string, username: string): boolean {
  const needle = query.trim().toLocaleLowerCase();
  if (!needle) return true;
  return name.toLocaleLowerCase().includes(needle) || username.toLocaleLowerCase().includes(needle);
}

/** `BasicGroupRoster.invitedName`: sin invitador no hay línea que pintar, ni siquiera con nombre conocido. */
export const invitedName = (inviterId: number, name: string): string => (inviterId === 0 ? '' : name);

/** Las tres frases con las que `BasicGroupRoster` describe la lista antes de que nadie la busque a ciegas. */
export const ROSTER_UNSUPPORTED = 'La lista entera de un chat solo la da Telegram en los grupos básicos; en supergrupos y canales se pide por páginas.';
export const ROSTER_TOO_LONG = 'La búsqueda de miembros admite hasta 80 caracteres.';
export const ROSTER_ORDER = 'Primero van quien creó el grupo y la administración; el resto se ordena por identificador, no por actividad reciente.';

/** `MemberAdditions.BASIC_LIMIT`: la schema describe el grupo básico como «0-200 users». */
export const BASIC_LIMIT = 200;
export const ADD_BATCH = 20;
export const ADD_MAX_FORWARD = 100;
const UNSUPPORTED_ADD = 'Solo en grupos se añade a otras personas; en un privado o un secreto Telegram decide quién está.';
const MIGRATED = 'Ese grupo se convirtió en supergrupo; añade a las personas desde el chat nuevo.';
const BANNED_ADD = 'Telegram tiene bloqueada esta cuenta en el grupo: no puede invitar a nadie.';
const OUTSIDE_ADD = 'Primero tienes que estar dentro del grupo para invitar a alguien.';
const NO_RIGHT = 'Telegram no concede a esta cuenta permiso para invitar en este grupo.';
const FULL = 'Un grupo básico llega hasta 200 miembros y ya está lleno; Telegram lo convierte en supergrupo antes de admitir más.';
/** `BasicGroupMemberAction`: las cuatro frases que cortan una expulsión antes de escribirla. */
export const NO_SELF_BAN = 'No te expulses a ti mismo desde la lista: para salir usa «Salir del grupo».';
export const NO_CREATOR_BAN = 'Al creador del grupo no se le expulsa: solo puede salir él.';
export const NOTHING_TO_REMOVE = 'Esta persona ya no está dentro del grupo: no hay nada que expulsar.';
export const NO_REMOVE_RIGHT = 'Telegram no concede a esta cuenta permiso para expulsar personas del grupo.';
/** `MemberAdditions` sigue queriendo el id en texto y la lista sin vacíos. */
export const ADD_EMPTY = 'Elige al menos una persona para añadir.';
export const ADD_TOO_MANY = 'Telegram añade de una en una: selecciona hasta 20 personas por vez.';
export const ADD_BAD_ID = 'Alguna de las personas elegidas no tiene un identificador de Telegram válido.';
export const ADD_BAD_FORWARD = 'Los mensajes que ve al entrar tienen que ser entre 0 y 100.';
export const ADD_UNCONFIRMED = 'Telegram respondió pero no confirmó la membresía; revisa la lista antes de repetir.';
export const ADD_FAILED = 'Telegram no añadió a esta persona.';
export const ADD_REJECTED = 'rejected';
export const ADD_ADDED = 'added';
export const ADD_UNCLEAR = 'unclear';
export const ADD_SCOPE = 'En un grupo básico Telegram solo permite expulsar o invitar: no hay permisos parciales ni administración a la carta.';
export const NO_PROMOTE = 'En un grupo básico la administración no se reparte en permisos: Telegram solo permite elegirlos en supergrupos y canales.';
export const NO_RESTRICT = 'En un grupo básico Telegram no admite restricciones parciales: o expulsa o no hace nada.';
export const NO_DURATION = 'La expulsión de un grupo básico no tiene plazo: siempre es definitiva.';
export const UNBAN_HINT = 'Para que vuelva, invítalo de nuevo desde la tanda: en un grupo básico no hay baneo que levantar.';

export const isBasic = (chat: TdValue | undefined): boolean => chat?.type?._ === 'chatTypeBasicGroup';

/** `MemberAdditions.mayInvite`: en un básico cualquier miembro de dentro puede invitar. */
export function mayInvite(status: TdValue | undefined, basic: boolean): boolean {
  if (status?._ === 'chatMemberStatusCreator') return status.is_member === true;
  if (status?._ === 'chatMemberStatusAdministrator') return status.rights?.can_invite_users === true;
  if (status?._ === 'chatMemberStatusRestricted') {
    return status.is_member === true && status.permissions?.can_invite_users === true;
  }
  return status?._ === 'chatMemberStatusMember' && basic;
}

/** `MemberAdditions.problem`: null cuando la tanda tiene sentido; si no, el motivo exacto en español. */
export function addProblem(chat: TdValue | undefined, migratedTo: number, memberCount: number, status: TdValue | undefined): string | null {
  const basic = isBasic(chat);
  if (!basic && chat?.type?._ !== 'chatTypeSupergroup') return UNSUPPORTED_ADD;
  if (migratedTo !== 0) return MIGRATED;
  if (statusBlocked(status)) return BANNED_ADD;
  if (!statusInside(status)) return OUTSIDE_ADD;
  if (!mayInvite(status, basic)) return NO_RIGHT;
  if (basic && memberCount >= BASIC_LIMIT) return FULL;
  return null;
}

/** `MemberAdditions.forward`: fuera de un básico el campo se ignora, y mandarlo lleno sería prometer historial falso. */
export const addForward = (basic: boolean, requested: number): number => (!basic || requested <= 0 ? 0 : Math.min(requested, ADD_MAX_FORWARD));

/** `BasicGroupMemberAction.banProblem`: el estado objetivo se lee de Telegram, no de lo que pintaba la lista. */
export function basicBanProblem(self: TdValue | undefined, target: TdValue | undefined, selfId: string, targetId: string): string | null {
  const status = target?.status;
  if (targetId === selfId) return NO_SELF_BAN;
  if (status?._ === 'chatMemberStatusCreator') return NO_CREATOR_BAN;
  if (status?._ !== 'chatMemberStatusMember' && status?._ !== 'chatMemberStatusAdministrator') return NOTHING_TO_REMOVE;
  if (!mayRemove(self?.status)) return NO_REMOVE_RIGHT;
  return null;
}

/** `BasicGroupMemberAction.mayRemove`: creador dentro o administración con `canRestrictMembers`. */
export function mayRemove(status: TdValue | undefined): boolean {
  if (status?._ === 'chatMemberStatusCreator') return status.is_member === true;
  if (status?._ === 'chatMemberStatusAdministrator') return status.rights?.can_restrict_members === true;
  return false;
}

/** `promotableBotStatus`: Telegram pudo no añadir al bot y eso no es un éxito. */
export const promotableBotStatus = (status: TdValue | undefined): boolean => ['chatMemberStatusMember', 'chatMemberStatusRestricted', 'chatMemberStatusLeft'].includes(String(status?._ ?? ''));

/** `addBotToChat.inside`: con estos dos estados el bot ya está en el chat y solo recibe el rol. */
export const ALREADY_INSIDE: string[] = ['chatMemberStatusMember', 'chatMemberStatusRestricted'];

/** `NativeBridge.failedToAddReason`: la misma regla de `MemberAdditions` dicha en voz de bot. */
export function failedToBotReason(failed: TdValue | undefined): string {
  if (failed?.premium_required_to_send_messages === true) return failed.premium_would_allow_invite === true ? BOT_ADD_PREMIUM_WOULD : BOT_ADD_PREMIUM_REQUIRED;
  return BOT_ADD_REJECTED;
}

/**
 * `MemberAdditions.reason`: las dos banderas de Premium se miran por separado —`premiumRequiredToSendMessages`
 * manda cuando está, y `premiumWouldAllowInvite` puede venir sola— y sólo si ninguna habla se admite el rechazo mudo.
 */
export function failedToAddReason(failed: TdValue | undefined): string {
  if (failed?.premium_required_to_send_messages === true) return ADD_PREMIUM_REQUIRED;
  if (failed?.premium_would_allow_invite === true) return ADD_PREMIUM_WOULD_ALLOW;
  return ADD_FAILED;
}

/** `MemberAdditions.premiumWouldAllowInvite` / `premiumRequiredToSendMessages`, en voz de persona y de bot. */
export const ADD_PREMIUM_WOULD_ALLOW = 'Telegram solo permite invitar a esta persona con una cuenta con Telegram Premium.';
export const ADD_PREMIUM_REQUIRED = 'Este chat exige Telegram Premium para enviar el enlace a esta persona.';
export const BOT_ADD_PREMIUM_WOULD = 'Telegram solo permite añadir a este bot con una cuenta con Telegram Premium.';
export const BOT_ADD_PREMIUM_REQUIRED = 'Este chat exige Telegram Premium para añadir a este bot.';
export const BOT_ADD_REJECTED = 'Telegram rechazó añadir al bot a este chat.';

/** `MemberAdditions.named`: `AddChatMember` sólo nombra a los que no entraron. */
export function namedFailure(result: TdValue | undefined, userId: number): TdValue | undefined {
  return (result?.failed_to_add_members ?? []).find((item: TdValue) => Number(item?.user_id) === userId);
}

/** `MemberAdditions.outcome`: añadida sólo si `GetChatMember` la muestra dentro; si no, sin confirmar. */
export const addOutcome = (after: TdValue | undefined): string => (statusInside(after) ? ADD_ADDED : ADD_UNCLEAR);

/** `ownedBotDto`: sólo cuenta el `UserTypeBot`; la pantalla pinta nombre, @ y las dos banderas del dueño. */
export function ownedBotDto(user: TdValue): TdValue {
  const type = user.type;
  const name = recorta(`${String(user.first_name ?? '')} ${String(user.last_name ?? '')}`.trim(), 90); // `PersonName.java:21`
  return {
    id: String(user.id), name: name || undefined, username: botUsername(user) || undefined,
    owned: type?.can_be_edited === true, canJoinGroups: type?.can_join_groups === true,
  };
}

/** `botUsername`: el editable manda; si no, el primero activo. */
export function botUsername(user: TdValue): string {
  const names = user.usernames;
  const primary = String(names?.editable_username ?? '');
  if (primary) return primary;
  return String((names?.active_usernames ?? [])[0] ?? '');
}

/**
 * `botDefaultRights` de Android: lo que el dueño del bot dejó en @BotFather. La pantalla sólo lo usa como
 * semilla de la hoja de permisos, así que la selección final la valida `requestedRights` al escribir.
 */
export function botDefaults(full: TdValue): TdValue {
  const info = full?.bot_info;
  const group = info?.default_group_administrator_rights;
  const channel = info?.default_channel_administrator_rights;
  return {
    known: group !== undefined || channel !== undefined,
    group: group ? rightsDto(group) : null,
    channel: channel ? rightsDto(channel) : null,
  };
}

/** `memberDto` habla distinto que la lista de un básico: aquí un `Left` se pinta como miembro, no como salida. */
export function memberStatus(status: TdValue | undefined): string {
  if (status?._ === 'chatMemberStatusAdministrator') return 'Administrador';
  if (status?._ === 'chatMemberStatusCreator') return 'Propietario';
  if (status?._ === 'chatMemberStatusRestricted') return 'Restringido';
  if (status?._ === 'chatMemberStatusBanned') return 'Baneado';
  return 'Miembro';
}

/** `BasicGroupRoster.visible`: de una lista de chat sólo se pintan personas. */
export const rosterVisible = (member: TdValue | undefined): boolean => member?.member_id?._ === 'messageSenderUser';

/** `memberDto`: la fila de la lista, con lo que esta cuenta puede hacerle y los derechos que ya tiene. */
export function memberDto(input: {
  member: TdValue; actor: TdValue | undefined; channel: boolean; forum: boolean;
  canRestrict: boolean; canPromote: boolean; name: string; bot: boolean;
}): TdValue {
  const { member, actor, channel, forum, canRestrict, canPromote, name, bot } = input;
  const status = member.status;
  const normal = status?._ === 'chatMemberStatusMember';
  const restricted = status?._ === 'chatMemberStatusRestricted';
  const banned = status?._ === 'chatMemberStatusBanned';
  const editable = status?._ === 'chatMemberStatusAdministrator' && status.can_be_edited === true;
  const until = banned ? Number(status.banned_until_date) || 0 : restricted ? Number(status.restricted_until_date) || 0 : 0;
  const current = memberRights(member);
  return {
    id: String(member.member_id?.user_id ?? ''), name: name || 'Usuario de Telegram',
    status: memberStatus(status), admin: status?._ === 'chatMemberStatusAdministrator', bot,
    canBan: canRestrict && (normal || restricted), canUnban: canRestrict && (banned || restricted),
    canRestrict: canRestrict && !channel && (normal || restricted),
    canPromote: canPromote && normal, canDemote: canPromote && editable, canEditRights: canPromote && editable,
    restricted, banned, until,
    ...(current ? { currentRights: rightsDto(current) } : {}),
    ...(canPromote ? { adminRights: availableRights(actor, channel, forum) } : {}),
  };
}

/** `restrictProblem`/`banGroupMember`: el plazo válido de una sanción, en segundos desde ahora. */
export function sanctionUntil(duration: number): number {
  if (duration !== 0 && (duration < 60 || duration > 366 * 86_400)) fail('La duración debe ser permanente o estar entre 1 minuto y 366 días.');
  if (duration === 0) return 0;
  return Math.min(2_147_483_647, Math.floor(Date.now() / 1000) + duration);
}

/** Los permisos de una restricción: todos quitados, que es lo que Android manda. */
export const RESTRICTED_PERMISSIONS: TdValue = (() => {
  const permissions: TdValue = { _: 'chatPermissions' };
  for (const field of PERMISSION_FIELDS) permissions[tdKey(field)] = false;
  return permissions;
})();
