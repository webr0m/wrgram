import { describe, expect, it } from 'vitest';
import {
  ADD_FAILED, ADD_PREMIUM_REQUIRED, ADD_PREMIUM_WOULD_ALLOW, ADD_SCOPE, ALREADY_INSIDE, BASIC_LIMIT, BOT_ADD_PREMIUM_REQUIRED, BOT_ADD_REJECTED,
  NO_CREATOR_BAN, NO_DURATION, NO_PROMOTE, NO_REMOVE_RIGHT, NO_RESTRICT, NO_SELF_BAN, NOTHING_TO_REMOVE, PERMISSION_FIELDS, RIGHT_FIELDS,
  RESTRICTED_PERMISSIONS, ROSTER_ORDER, ROSTER_TOO_LONG, UNBAN_HINT, addForward, addOutcome, addProblem, availableRights, basicBanProblem,
  botDefaults, botUsername, canInviteMembers, canPromoteMembers, canRestrictMembers, failedToBotReason, failedToAddReason, grantedRight,
  invitedName, isBasic, mayInvite, mayRemove, memberDto, memberRights, memberStatus, namedFailure, ownedBotDto, permissionsDto, permissionsInput,
  promotableBotStatus, requestedRights, rightsDto, rosterMatches, rosterNote, rosterOrder, rosterRank, rosterStatus, rosterUsername, rosterVisible,
  sanctionUntil, statusBlocked, statusInside,
} from './web-members';

/** `chatAdministratorRights` con las banderas que la prueba nombre y el resto apagadas. */
const rights = (on: string[] = [], over: Record<string, unknown> = {}) => ({
  _: 'chatAdministratorRights',
  ...Object.fromEntries(RIGHT_FIELDS.map(field => [field.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`), on.includes(field)])),
  can_manage_chat: true, is_anonymous: false, ...over,
});

/** Un miembro de la lista en el estado que se pida, con su identificador. */
const row = (id: string, status: Record<string, unknown>, over: Record<string, unknown> = {}) => ({
  _: 'chatMember', member_id: { _: 'messageSenderUser', user_id: Number(id) }, status, ...over,
});

const actorIn = (status: Record<string, unknown>) => ({ status });

/** Las dieciséis casillas de la hoja de permisos, apagadas salvo las que la prueba nombre. */
const permissionsForm = (over: Record<string, unknown> = {}) =>
  Object.fromEntries(PERMISSION_FIELDS.map(field => [field, over[field] ?? false]));

describe('las banderas de administración, dichas una vez', () => {
  it('las dieciséis casillas de la hoja son las mismas en los dos sentidos', () => {
    expect(RIGHT_FIELDS).toHaveLength(16);
    expect(PERMISSION_FIELDS).toHaveLength(16);
    const dto = rightsDto(rights(['canChangeInfo', 'canManageVideoChats']));
    expect(Object.keys(dto)).toEqual(RIGHT_FIELDS);
    expect(dto).toMatchObject({ canChangeInfo: true, canManageVideoChats: true, canInviteUsers: false });
  });

  it('los permisos de membreía salen en claves de contrato y entran en claves de schema', () => {
    const dto = permissionsDto({ _: 'chatPermissions', can_send_basic_messages: true, can_create_topics: true });
    expect(Object.keys(dto)).toEqual(PERMISSION_FIELDS);
    expect(dto.canSendBasicMessages).toBe(true);
    expect(dto.canSendAudios).toBe(false);
    const input = permissionsInput(permissionsForm({ canSendBasicMessages: true, canReactToMessages: true }));
    expect(input).toMatchObject({ _: 'chatPermissions', can_send_basic_messages: true, can_invite_users: false, can_react_to_messages: true });
    expect(Object.keys(input)).toHaveLength(17);
  });

  it('una hoja incompleta se rechaza antes de escribir nada', () => {
    expect(() => permissionsInput(undefined)).toThrow(/Falta la lista de permisos del grupo/);
    expect(() => permissionsInput(permissionsForm({ canSendBasicMessages: 'sí' }))).toThrow(/Falta el permiso canSendBasicMessages/);
  });

  it('solo una administración tiene derechos que copiar', () => {
    expect(memberRights(row('1', { _: 'chatMemberStatusAdministrator', rights: rights(['canInviteUsers']) })))?.toMatchObject({ can_invite_users: true });
    expect(memberRights(row('1', { _: 'chatMemberStatusMember' }))).toBeUndefined();
    expect(memberRights(undefined)).toBeUndefined();
  });
});

describe('quién manda según lo que Telegram devuelve', () => {
  it('la creadora puede todo y la administración solo delega lo que tiene', () => {
    expect(grantedRight(actorIn({ _: 'chatMemberStatusCreator', is_member: true }), 'canPostStories')).toBe(true);
    const admin = actorIn({ _: 'chatMemberStatusAdministrator', rights: rights(['canInviteUsers', 'canRestrictMembers']) });
    expect(grantedRight(admin, 'canInviteUsers')).toBe(true);
    expect(grantedRight(admin, 'canPromoteMembers')).toBe(false);
    expect(grantedRight(undefined, 'canInviteUsers')).toBe(false);
  });

  it('invitar, promover y restringir siguen el mismo criterio de tres estados', () => {
    const creator = { status: { _: 'chatMemberStatusCreator', is_member: true } };
    const full = { status: { _: 'chatMemberStatusAdministrator', rights: rights(['canInviteUsers', 'canPromoteMembers', 'canRestrictMembers']) } };
    const silent = { status: { _: 'chatMemberStatusAdministrator', rights: rights() } };
    const normal = { status: { _: 'chatMemberStatusMember' } };
    expect([canInviteMembers(creator), canPromoteMembers(creator), canRestrictMembers(creator)]).toEqual([true, true, true]);
    expect([canInviteMembers(full), canPromoteMembers(full), canRestrictMembers(full)]).toEqual([true, true, true]);
    expect([canInviteMembers(silent), canPromoteMembers(silent), canRestrictMembers(silent)]).toEqual([false, false, false]);
    expect([canInviteMembers(normal), canPromoteMembers(normal), canRestrictMembers(normal)]).toEqual([false, false, false]);
  });

  it('dentro y fuera se decide con el estado, no con las ganas', () => {
    expect(statusInside({ _: 'chatMemberStatusMember' })).toBe(true);
    expect(statusInside({ _: 'chatMemberStatusCreator', is_member: true })).toBe(true);
    expect(statusInside({ _: 'chatMemberStatusCreator', is_member: false })).toBe(false);
    expect(statusInside({ _: 'chatMemberStatusRestricted', is_member: true })).toBe(true);
    expect(statusInside({ _: 'chatMemberStatusRestricted', is_member: false })).toBe(false);
    expect(statusInside({ _: 'chatMemberStatusLeft' })).toBe(false);
    expect(statusInside(undefined)).toBe(false);
    expect(statusBlocked({ _: 'chatMemberStatusBanned', banned_until_date: 0 })).toBe(true);
    expect(statusBlocked({ _: 'chatMemberStatusRestricted', is_member: false })).toBe(false);
  });
});

describe('la hoja de permisos que se puede ofrecer y la que se puede escribir', () => {
  it('un canal apaga lo de grupo y un foro enciende lo de temas', () => {
    const actor = actorIn({ _: 'chatMemberStatusAdministrator', rights: rights(RIGHT_FIELDS.slice()) });
    const grupo = availableRights(actor, false, false);
    expect(grupo).toMatchObject({ canPostMessages: false, canEditMessages: false, canManageDirectMessages: false, canPinMessages: true, canManageTags: true, canManageTopics: false });
    const canal = availableRights(actor, true, false);
    expect(canal).toMatchObject({ canPostMessages: true, canEditMessages: true, canManageDirectMessages: true, canPinMessages: false, canManageTags: false });
    expect(availableRights(actor, false, true).canManageTopics).toBe(true);
    expect(availableRights(undefined, false, false).canChangeInfo).toBe(false);
  });

  it('lo que la cuenta tiene se pide o se apaga, y lo que no tiene no se inventa', () => {
    const actor = actorIn({ _: 'chatMemberStatusAdministrator', rights: rights(['canChangeInfo', 'canInviteUsers', 'canRestrictMembers', 'canPromoteMembers', 'canDeleteMessages']) });
    const form = Object.fromEntries(RIGHT_FIELDS.map(field => [field, false]));
    const written = requestedRights({ ...form, canChangeInfo: true, canInviteUsers: true }, actor, false, false, undefined);
    expect(written).toMatchObject({ _: 'chatAdministratorRights', can_manage_chat: true, can_change_info: true, can_invite_users: true, can_delete_messages: false });
    expect(Object.keys(written)).toHaveLength(19);
    expect(written.is_anonymous).toBe(false);
  });

  it('editar un rol hereda lo que la cuenta propia no puede decidir', () => {
    const actor = actorIn({ _: 'chatMemberStatusAdministrator', rights: rights(['canChangeInfo']) });
    const current = rights(['canInviteUsers', 'canPinMessages'], { is_anonymous: true });
    const form = Object.fromEntries(RIGHT_FIELDS.map(field => [field, false]));
    const written = requestedRights({ ...form, canChangeInfo: true }, actor, false, false, current);
    expect(written).toMatchObject({ can_invite_users: true, can_pin_messages: true, can_change_info: true, is_anonymous: true });
  });

  it('un canal no guarda el anonimato aunque el rol lo tuviera', () => {
    const actor = actorIn({ _: 'chatMemberStatusCreator', is_member: true });
    const form = Object.fromEntries(RIGHT_FIELDS.map(field => [field, false]));
    const written = requestedRights({ ...form, canPostMessages: true }, actor, true, false, rights([], { is_anonymous: true }));
    expect(written.is_anonymous).toBe(false);
  });

  it('pedir un permiso que no se posee se rechaza en voz alta', () => {
    const actor = actorIn({ _: 'chatMemberStatusAdministrator', rights: rights(['canChangeInfo']) });
    const form = Object.fromEntries(RIGHT_FIELDS.map(field => [field, false]));
    expect(() => requestedRights({ ...form, canPromoteMembers: true }, actor, false, false, undefined)).toThrow('No puedes delegar un permiso que no tienes en Telegram.');
  });

  it('los permisos que no corresponden al tipo de chat se rechazan antes de escribir', () => {
    const actor = actorIn({ _: 'chatMemberStatusCreator', is_member: true });
    const form = Object.fromEntries(RIGHT_FIELDS.map(field => [field, false]));
    expect(() => requestedRights({ ...form, canPostMessages: true }, actor, false, false, undefined)).toThrow('Uno de los permisos no es compatible con este tipo de chat.');
    expect(() => requestedRights({ ...form, canPinMessages: true }, actor, true, false, undefined)).toThrow('Uno de los permisos no es compatible con este tipo de chat.');
    expect(() => requestedRights({ ...form, canManageTopics: true }, actor, false, false, undefined)).toThrow('Uno de los permisos no es compatible con este tipo de chat.');
  });

  it('una hoja vacía no promote a nadie', () => {
    const actor = actorIn({ _: 'chatMemberStatusCreator', is_member: true });
    const form = Object.fromEntries(RIGHT_FIELDS.map(field => [field, false]));
    expect(() => requestedRights(form, actor, false, false, undefined)).toThrow('Selecciona al menos un permiso administrativo.');
  });
});

describe('la lista de un grupo básico', () => {
  it('el orden pone delante a quien creó y a la administración', () => {
    expect(rosterRank({ _: 'chatMemberStatusCreator', is_member: true })).toBe(0);
    expect(rosterRank({ _: 'chatMemberStatusAdministrator' })).toBe(1);
    expect(rosterRank({ _: 'chatMemberStatusMember' })).toBe(2);
    expect(rosterRank({ _: 'chatMemberStatusCreator', is_member: false })).toBe(3);
    expect(rosterRank({ _: 'chatMemberStatusLeft' })).toBe(3);
    expect(rosterRank(undefined)).toBe(4);
    const ordered = rosterOrder([
      row('30', { _: 'chatMemberStatusMember' }),
      row('9', { _: 'chatMemberStatusCreator', is_member: true }),
      row('12', { _: 'chatMemberStatusMember' }),
      row('5', { _: 'chatMemberStatusAdministrator' }),
      row('2', { _: 'chatMemberStatusLeft' }),
    ]);
    expect(ordered.map(member => member.member_id.user_id)).toEqual([9, 5, 12, 30, 2]);
  });

  it('un estado nuevo se dice como lo que es, sin disfrazarlo', () => {
    expect(rosterStatus({ _: 'chatMemberStatusCreator', is_member: true })).toBe('Propietario');
    expect(rosterStatus({ _: 'chatMemberStatusAdministrator' })).toBe('Administrador');
    expect(rosterStatus({ _: 'chatMemberStatusRestricted' })).toBe('Restringido');
    expect(rosterStatus({ _: 'chatMemberStatusMember' })).toBe('Miembro');
    expect(rosterStatus({ _: 'chatMemberStatusLeft' })).toBe('Salió');
    expect(rosterStatus({ _: 'chatMemberStatusBanned' })).toBe('Baneado');
    expect(rosterStatus({ _: 'chatMemberStatusSomethingNew' })).toBe('Sin estado');
  });

  it('la lista de un chat solo pinta personas', () => {
    expect(rosterVisible(row('7', { _: 'chatMemberStatusMember' }))).toBe(true);
    expect(rosterVisible({ member_id: { _: 'messageSenderChat', chat_id: 7 } })).toBe(false);
    expect(rosterVisible(undefined)).toBe(false);
  });

  it('la nota dice cuántas siguen dentro y si falta la creadora', () => {
    expect(rosterNote(9, 4, 3)).toBe('Telegram devolvió 4 personas de la lista completa del grupo; 3 siguen dentro y 1 se fue o fue expulsada.');
    expect(rosterNote(9, 3, 3)).toBe('Telegram devolvió 3 personas de la lista completa del grupo; todas siguen dentro.');
    expect(rosterNote(9, 1, 1)).toBe('Telegram devolvió 1 persona de la lista completa del grupo; sigue dentro.');
    expect(rosterNote(9, 2, 0)).toContain('ninguna sigue dentro');
    expect(rosterNote(0, 2, 2)).toContain('Telegram no dice quién creó este grupo.');
    expect(rosterNote(9, 0, 0)).toBe('Telegram no devolvió ninguna persona en la lista de este grupo básico.');
  });

  it('la búsqueda es literal, en minúsculas y sobre nombre o usuario', () => {
    expect(rosterMatches('  ', 'Bruno', 'brunox')).toBe(true);
    expect(rosterMatches('BRU', 'Bruno', '')).toBe(true);
    expect(rosterMatches('nox', 'Bruno', 'brunox')).toBe(true);
    expect(rosterMatches('@bruno', 'Bruno', 'brunox')).toBe(false);
  });

  it('el usuario que se pinta es el editable, y si no el primero activo', () => {
    expect(rosterUsername({ usernames: { editable_username: 'nuevo', active_usernames: ['viejo'] } })).toBe('nuevo');
    expect(rosterUsername({ usernames: { editable_username: '', active_usernames: ['viejo', 'otro'] } })).toBe('viejo');
    expect(rosterUsername({ usernames: { editable_username: '', active_usernames: [] } })).toBe('');
    expect(rosterUsername({})).toBe('');
  });

  it('sin invitador no hay línea que pintar, ni siquiera con nombre', () => {
    expect(invitedName(0, 'Bruno')).toBe('');
    expect(invitedName(21, 'Bruno')).toBe('Bruno');
  });

  it('las tres frases que acotan la lista son las mismas que la pantalla repite', () => {
    expect(ROSTER_ORDER).toContain('no por actividad reciente');
    expect(ROSTER_TOO_LONG).toContain('80 caracteres');
    expect(BASIC_LIMIT).toBe(200);
  });
});

describe('añadir gente a un grupo', () => {
  const basic = { type: { _: 'chatTypeBasicGroup', basic_group_id: 3 } };
  const supergroup = { type: { _: 'chatTypeSupergroup', supergroup_id: 3 } };
  const priv = { type: { _: 'chatTypePrivate', user_id: 8 } };

  it('solo los grupos admiten la tanda y cualquier miembro de un básico puede invitar', () => {
    expect(isBasic(basic)).toBe(true);
    expect(mayInvite({ _: 'chatMemberStatusMember' }, true)).toBe(true);
    expect(mayInvite({ _: 'chatMemberStatusMember' }, false)).toBe(false);
    expect(mayInvite({ _: 'chatMemberStatusCreator', is_member: true }, false)).toBe(true);
    expect(mayInvite({ _: 'chatMemberStatusCreator', is_member: false }, true)).toBe(false);
    expect(mayInvite({ _: 'chatMemberStatusAdministrator', rights: rights(['canInviteUsers']) }, false)).toBe(true);
    expect(mayInvite({ _: 'chatMemberStatusRestricted', is_member: true, permissions: { can_invite_users: true } }, false)).toBe(true);
    expect(mayInvite({ _: 'chatMemberStatusBanned' }, true)).toBe(false);
  });

  it('cada motivo se dice antes de mandar nada', () => {
    const inside = { _: 'chatMemberStatusMember' };
    expect(addProblem(priv, 0, 10, inside)).toContain('Solo en grupos se añade a otras personas');
    expect(addProblem(basic, 55, 10, inside)).toContain('se convirtió en supergrupo');
    expect(addProblem(basic, 0, 10, { _: 'chatMemberStatusBanned' })).toContain('Telegram tiene bloqueada esta cuenta');
    expect(addProblem(basic, 0, 10, { _: 'chatMemberStatusLeft' })).toContain('Primero tienes que estar dentro');
    expect(addProblem(supergroup, 0, 10, { _: 'chatMemberStatusAdministrator', rights: rights() })).toContain('permiso para invitar');
    expect(addProblem(basic, 0, 200, inside)).toContain('llega hasta 200 miembros');
    expect(addProblem(basic, 0, 199, inside)).toBeNull();
    // En un supergrupo ya no basta con ser miembro: la tanda exige el permiso de invitar.
    const inviter = { _: 'chatMemberStatusAdministrator', rights: rights(['canInviteUsers']) };
    expect(addProblem(supergroup, 0, 90_000, inviter)).toBeNull();
    expect(addProblem(supergroup, 0, 90_000, inside)).toContain('permiso para invitar');
  });

  it('el historial que ve quien entra solo existe en un básico', () => {
    expect(addForward(true, 40)).toBe(40);
    expect(addForward(true, 500)).toBe(100);
    expect(addForward(true, 0)).toBe(0);
    expect(addForward(false, 40)).toBe(0);
  });

  it('la respuesta solo nombra a las que no entraron', () => {
    const result = { _: 'failedToAddMembers', failed_to_add_members: [{ _: 'failedToAddMember', user_id: 22, premium_required_to_send_messages: true }] };
    expect(namedFailure(result, 22)?.user_id).toBe(22);
    expect(namedFailure(result, 21)).toBeUndefined();
    expect(namedFailure(undefined, 22)).toBeUndefined();
    expect(namedFailure({ _: 'failedToAddMembers', failed_to_add_members: [] }, 22)).toBeUndefined();
  });

  it('las dos banderas de Premium se leen por separado, en persona y en bot', () => {
    expect(failedToAddReason(undefined)).toBe(ADD_FAILED);
    expect(failedToAddReason({})).toBe(ADD_FAILED);
    expect(failedToAddReason({ premium_required_to_send_messages: true })).toBe(ADD_PREMIUM_REQUIRED);
    expect(failedToAddReason({ premium_required_to_send_messages: true, premium_would_allow_invite: true })).toBe(ADD_PREMIUM_REQUIRED);
    expect(failedToAddReason({ premium_would_allow_invite: true })).toBe(ADD_PREMIUM_WOULD_ALLOW);
    expect(failedToBotReason({ premium_required_to_send_messages: true, premium_would_allow_invite: true })).toBe('Telegram solo permite añadir a este bot con una cuenta con Telegram Premium.');
    expect(failedToBotReason({ premium_required_to_send_messages: true })).toBe(BOT_ADD_PREMIUM_REQUIRED);
    expect(failedToBotReason({ premium_would_allow_invite: true })).toBe(BOT_ADD_REJECTED);
  });

  it('ninguna entrada se da por buena sin que Telegram la confirme', () => {
    expect(addOutcome({ _: 'chatMemberStatusMember' })).toBe('added');
    expect(addOutcome({ _: 'chatMemberStatusAdministrator' })).toBe('added');
    expect(addOutcome({ _: 'chatMemberStatusLeft' })).toBe('unclear');
    expect(addOutcome(undefined)).toBe('unclear');
  });

  it('la tanda se corta en veinte y la frase de alcance se dice entera', () => {
    expect(ADD_SCOPE).toContain('no hay permisos parciales');
    expect(() => permissionsInput(null)).toThrow(/Falta la lista/);
  });
});

describe('expulsar de un grupo básico', () => {
  const member = (id: string, status: Record<string, unknown>) => row(id, status);

  it('quién puede expulsar', () => {
    expect(mayRemove({ _: 'chatMemberStatusCreator', is_member: true })).toBe(true);
    expect(mayRemove({ _: 'chatMemberStatusCreator', is_member: false })).toBe(false);
    expect(mayRemove({ _: 'chatMemberStatusAdministrator', rights: rights(['canRestrictMembers']) })).toBe(true);
    expect(mayRemove({ _: 'chatMemberStatusAdministrator', rights: rights() })).toBe(false);
    expect(mayRemove({ _: 'chatMemberStatusMember' })).toBe(false);
  });

  it('cada imposibilidad tiene su frase', () => {
    const creator = member('9', { _: 'chatMemberStatusCreator', is_member: true });
    const admin = member('5', { _: 'chatMemberStatusAdministrator', rights: rights(['canRestrictMembers']) });
    const normal = member('21', { _: 'chatMemberStatusMember' });
    const out = member('22', { _: 'chatMemberStatusLeft' });
    const banned = member('23', { _: 'chatMemberStatusBanned', banned_until_date: 0 });
    expect(basicBanProblem(creator, creator, '9', '9')).toBe(NO_SELF_BAN);
    expect(basicBanProblem(creator, admin, '9', '5')).toBeNull();
    expect(basicBanProblem(admin, creator, '5', '9')).toBe(NO_CREATOR_BAN);
    expect(basicBanProblem(admin, out, '5', '22')).toBe(NOTHING_TO_REMOVE);
    expect(basicBanProblem(admin, banned, '5', '23')).toBe(NOTHING_TO_REMOVE);
    expect(basicBanProblem(normal, normal, '21', '22')).toBe(NO_REMOVE_RIGHT);
  });

  it('lo que un básico no admite se dice con la regla, no con una preferencia', () => {
    expect(NO_RESTRICT).toContain('no admite restricciones parciales');
    expect(NO_PROMOTE).toContain('solo permite elegirlos en supergrupos y canales');
    expect(NO_DURATION).toContain('siempre es definitiva');
    expect(UNBAN_HINT).toContain('no hay baneo que levantar');
  });
});

describe('lo que la lista puede prometer fila a fila', () => {
  it('un miembro normal se puede expulsar y promover, un baneado solo levantar', () => {
    const actor = actorIn({ _: 'chatMemberStatusCreator', is_member: true });
    const normal = memberDto({ member: row('21', { _: 'chatMemberStatusMember' }), actor, channel: false, forum: false, canRestrict: true, canPromote: true, name: 'Bruno', bot: false });
    expect(normal).toMatchObject({ id: '21', name: 'Bruno', status: 'Miembro', canBan: true, canUnban: false, canRestrict: true, canPromote: true, canDemote: false, until: 0 });
    expect(normal.currentRights).toBeUndefined();
    const banned = memberDto({ member: row('23', { _: 'chatMemberStatusBanned', banned_until_date: 40 }), actor, channel: false, forum: false, canRestrict: true, canPromote: true, name: '', bot: false });
    expect(banned).toMatchObject({ name: 'Usuario de Telegram', status: 'Baneado', banned: true, canBan: false, canUnban: true, until: 40 });
    const canal = memberDto({ member: row('21', { _: 'chatMemberStatusMember' }), actor, channel: true, forum: false, canRestrict: true, canPromote: false, name: 'Bruno', bot: true });
    expect(canal).toMatchObject({ bot: true, canRestrict: false, canBan: true, canPromote: false });
    expect(canal.adminRights).toBeUndefined();
  });

  it('en la lista de un chat un `left` se pinta como miembro y el plazo manda sobre el estado', () => {
    expect(memberStatus({ _: 'chatMemberStatusLeft' })).toBe('Miembro');
    expect(memberStatus({ _: 'chatMemberStatusAdministrator' })).toBe('Administrador');
    expect(memberStatus({ _: 'chatMemberStatusBanned' })).toBe('Baneado');
    expect(memberStatus(undefined)).toBe('Miembro');
  });
});

describe('el plazo de una sanción', () => {
  it('permanente es cero y lo demás se cuenta desde ahora', () => {
    expect(sanctionUntil(0)).toBe(0);
    const now = Math.floor(Date.now() / 1000);
    expect(sanctionUntil(3600)).toBeGreaterThanOrEqual(now + 3600);
    expect(sanctionUntil(366 * 86_400)).toBeGreaterThan(now);
  });

  it('un plazo imposible se rechaza en lugar de escribirlo', () => {
    expect(() => sanctionUntil(30)).toThrow(/permanente o estar entre 1 minuto y 366 días/);
    expect(() => sanctionUntil(366 * 86_400 + 1)).toThrow(/permanente o estar entre 1 minuto y 366 días/);
    expect(() => sanctionUntil(-1)).toThrow(/permanente o estar entre 1 minuto y 366 días/);
  });

  it('una restricción manda los dieciséis permisos apagados', () => {
    expect(Object.keys(RESTRICTED_PERMISSIONS)).toHaveLength(17);
    expect(RESTRICTED_PERMISSIONS._).toBe('chatPermissions');
    expect(Object.values(RESTRICTED_PERMISSIONS).filter(value => value === true)).toEqual([]);
  });
});

describe('los bots de la cuenta', () => {
  it('solo se promociona a quien la schema deja, y la entrada ya cubierta no se repite', () => {
    expect(ALREADY_INSIDE).toEqual(['chatMemberStatusMember', 'chatMemberStatusRestricted']);
    expect(promotableBotStatus({ _: 'chatMemberStatusLeft' })).toBe(true);
    expect(promotableBotStatus({ _: 'chatMemberStatusAdministrator' })).toBe(false);
    expect(promotableBotStatus({ _: 'chatMemberStatusBanned' })).toBe(false);
    expect(promotableBotStatus(undefined)).toBe(false);
  });

  it('la fila de un bot propio lleva nombre, @ y sus dos banderas', () => {
    const user = { _: 'user', id: 41, first_name: 'Mi', last_name: 'Bot', usernames: { editable_username: '', active_usernames: ['mibot'] }, type: { _: 'userTypeBot', can_be_edited: true, can_join_groups: false } };
    expect(ownedBotDto(user)).toEqual({ id: '41', name: 'Mi Bot', username: 'mibot', owned: true, canJoinGroups: false });
    expect(ownedBotDto({ _: 'user', id: 42, first_name: '   ', last_name: '', usernames: {}, type: { _: 'userTypeBot' } })).toMatchObject({ name: undefined, username: undefined, owned: false });
    expect(botUsername({ usernames: { editable_username: 'x'.repeat(95), active_usernames: [] } })).toHaveLength(95);
  });

  it('lo que el dueño escribió en @BotFather se copia tal cual, o nada', () => {
    const full = { _: 'userFullInfo', bot_info: { _: 'botInfo', default_group_administrator_rights: rights(['canChangeInfo']), default_channel_administrator_rights: rights(['canPostMessages']) } };
    const value = botDefaults(full);
    expect(value).toMatchObject({ known: true, group: { canChangeInfo: true }, channel: { canPostMessages: true } });
    expect(Object.keys(value.group)).toHaveLength(16);
    expect(botDefaults({ _: 'userFullInfo' })).toEqual({ known: false, group: null, channel: null });
    expect(botDefaults({ _: 'userFullInfo', bot_info: { _: 'botInfo' } })).toEqual({ known: false, group: null, channel: null });
  });
});
