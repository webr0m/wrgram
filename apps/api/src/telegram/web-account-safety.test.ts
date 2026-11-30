import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { executeWebOperation, type WebOperationContext } from './web-operations';
import { TelegramGatewayError } from './tdlib';
import {
  CODE_MAX, CONTACT_FALLBACK_NAME, CONTACT_NOT_ADDABLE, CONTACT_NOT_PRIVATE, EMAIL_MAX, EMAIL_SHAPE, HINT_MAX, NAME_MAX,
  PASSWORD_MAX, SAFETY_ACCOUNT, SAFETY_CODE, SAFETY_EMAIL, SAFETY_NOTHING_PENDING, SAFETY_NO_PASSWORD, SAFETY_READ_FAILED,
  SAFETY_SET_UNREADABLE, contactDraft, contactUnusable, ownerProblem, passwordDto, passwordField, passwordReadable,
  privateUserId, recoveryCode, recoveryEmail,
} from './web-account-safety';

/**
 * Ronda DB: la agenda de contactos y el correo de recuperación de la contraseña de dos pasos.
 *
 * **Qué faltaba.** `NativeBridge.java:579` despacha `contacts.add` y `contacts.remove` juntos y `NativeBridge.java:1883`
 * los resuelve sobre la conversación privada de `target(params)`; `:558-561` despachan los cuatro verbos del correo y
 * `:1339-1360` los escriben en Telegram. En la web solo existía `contacts.remove`, y mal: mandaba a `removeContacts` el
 * id de chat que le pasó la pantalla (`App.tsx:778`), cuando TDLib pide el id de la persona, así que quitar un contacto
 * no quitaba a nadie. Los cuatro verbos del correo no tenían brazo, con el panel ya escrito
 * (`RecoveryEmailSettings.tsx:21`) y sin nada que lo atendiera.
 *
 * **Qué se prueba aquí.** Las nueve frases se leen de la línea java que las escribe, no de una copia; los cinco topes
 * se leen de la llamada `BridgePolicy.text(...)` que los fija. Con las órdenes ya en el puente se comprueba el orden de
 * las guardas, que el `passwordDto` de `NativeBridge.java:240-244` sea uno solo para los seis brazos y que la agenda
 * escriba el id de la persona y no el del chat.
 */

const java = (nombre: string) => readFileSync(new URL(`../../../mobile/android/app/src/main/java/cc/webrom/wrgram/${nombre}`, import.meta.url), 'utf8');
const bridge = java('NativeBridge.java');
const policy = java('AccountSafetyPolicy.java');
const fila = (fuente: string, numero: number) => fuente.split(/\r?\n/)[numero - 1] ?? '';

/** La primera frase con punto escrita entre comillas a partir del marcador, dentro de la línea citada. */
function fraseDe(fuente: string, numero: number, marcador: string): string {
  const linea = fila(fuente, numero);
  const desde = linea.indexOf(marcador);
  if (desde < 0) throw new Error(`la línea ${numero} ya no menciona «${marcador}»`);
  const cita = /"([^"]*\.)"/.exec(linea.slice(desde));
  if (!cita) throw new Error(`«${marcador}» no va seguido de ninguna frase en la línea ${numero}`);
  return cita[1];
}

/** El patrón de correo tal como lo evalúa Java: `String.matches` ancla los dos extremos. */
function patronJava(): RegExp {
  const cita = /matches\("((?:[^"\\]|\\.)*)"\)/.exec(fila(policy, 22));
  if (!cita) throw new Error('el patrón del correo ya no está en AccountSafetyPolicy.java:22');
  const cuerpo = cita[1].replace(/\\\\/g, '\\').replace(/\\s/g, ' \\t\\n\\x0b\\f\\r').replace(/\\p\{Cntrl\}/g, '\\x00-\\x1f\\x7f');
  return new RegExp(`^${cuerpo}$`);
}

const op = (method: string, params: Record<string, any> = {}, over: Record<string, any> = {}) => {
  const llamadas: Record<string, any>[] = [];
  const chat = over.chat ?? { _: 'chat', id: '100', title: 'Ana Pérez', type: { _: 'chatTypePrivate', user_id: '9' } };
  const user = over.user ?? { _: 'user', id: '9', first_name: 'Ana', last_name: 'Pérez', type: { _: 'userTypeRegular' }, is_contact: false };
  const estado = over.estado ?? { _: 'passwordState', has_password: true, password_hint: 'El gato', has_recovery_email_address: false, has_passport_data: false, pending_reset_date: 0, recovery_email_address_code_info: { _: 'emailAddressCodeTypeCode', email_address_pattern: 'a*@d***.com', length: 6 } };
  const devolucion = over.devolucion ?? { _: 'passwordState', has_password: true, password_hint: 'g'.repeat(90), has_recovery_email_address: true, has_passport_data: false, pending_reset_date: 0, recovery_email_address_code_info: { _: 'emailAddressCodeTypeCode', email_address_pattern: 'a*@d***.com', length: 6 } };
  const invoke = vi.fn(async (query: Record<string, any>) => {
    llamadas.push(query);
    if (query._ === 'getChat') return chat;
    if (query._ === 'getUser') return user;
    if (query._ === 'getPasswordState') return estado;
    if (['setPassword', 'setRecoveryEmailAddress', 'checkRecoveryEmailAddressCode', 'resendRecoveryEmailAddressCode', 'cancelRecoveryEmailAddressVerification'].includes(query._)) return devolucion;
    return { _: 'ok' };
  });
  const context = {
    invoke, activeId: () => '100', selfId: () => over.selfId ?? '1',
    openChat: async () => {}, closeChat: async () => {}, refreshChat: async () => {}, refreshHistory: async () => ({}),
    projectMessages: async (items: Record<string, any>[]) => items,
  } as unknown as WebOperationContext;
  return { llamadas, run: () => executeWebOperation(context, method, params) };
};

describe('ronda DB · las negativas son las del puente', () => {
  it.each([
    ['SAFETY_ACCOUNT', policy, 11, 'if(selfId<=0||BridgePolicy.id(params,"accountId")!=selfId)'],
    ['SAFETY_EMAIL', policy, 22, 'if(!email.matches('],
    ['SAFETY_CODE', policy, 27, 'if(code.isEmpty())'],
    ['SAFETY_NO_PASSWORD', bridge, 1345, 'if(!state.hasPassword)'],
    ['SAFETY_SET_UNREADABLE', bridge, 1347, 'answer.ok(passwordDto(next))'],
    ['SAFETY_NOTHING_PENDING', bridge, 1356, 'if(state.recoveryEmailAddressCodeInfo==null)'],
    ['SAFETY_READ_FAILED', bridge, 1358, 'perform(request,answer'],
    ['CONTACT_NOT_PRIVATE', bridge, 1883, 'if(!(chat.type instanceof TdApi.ChatTypePrivate))'],
    ['CONTACT_NOT_ADDABLE', bridge, 1883, 'user.type instanceof TdApi.UserTypeBot'],
  ])('%s es la frase de su línea', (nombre, fuente, numero, marcador) => {
    expect(fila(fuente as string, numero as number), `${(fuente as string) === policy ? 'AccountSafetyPolicy' : 'NativeBridge'}.java:${numero} cambió de sitio`)
      .toContain(marcador);
    const esperada = {
      SAFETY_ACCOUNT, SAFETY_EMAIL, SAFETY_CODE, SAFETY_NO_PASSWORD, SAFETY_SET_UNREADABLE,
      SAFETY_NOTHING_PENDING, SAFETY_READ_FAILED, CONTACT_NOT_PRIVATE, CONTACT_NOT_ADDABLE,
    }[nombre as string];
    expect(esperada).toBe(fraseDe(fuente as string, numero as number, marcador as string));
  });

  it('los cinco topes son los de la llamada java', () => {
    expect(fila(policy, 21)).toContain('BridgePolicy.text(params,"email",254)');
    expect(fila(policy, 26)).toContain('BridgePolicy.text(params,"code",64)');
    expect(fila(bridge, 1342)).toContain('BridgePolicy.text(params,"password",256)');
    expect(fila(bridge, 241)).toContain('NativeSnapshot.limit(state.passwordHint,64)');
    expect(fila(bridge, 1883)).toContain('NativeSnapshot.limit(user.firstName,64)');
    expect([EMAIL_MAX, CODE_MAX, PASSWORD_MAX, HINT_MAX, NAME_MAX]).toEqual([254, 64, 256, 64, 64]);
  });

  it('las cuatro órdenes del correo y las dos de la agenda salen del despacho java', () => {
    for (const [numero, nombre] of [[558, 'password.email.set'], [559, 'password.email.check'], [560, 'password.email.resend'], [561, 'password.email.cancel'], [579, 'contacts.add']] as [number, string][]) {
      expect(fila(bridge, numero), `NativeBridge.java:${numero} cambió de sitio`).toContain(`"${nombre}"`);
    }
    expect(fila(bridge, 579)).toContain('case "contacts.add":case "contacts.remove":contactAction(method,p,a);break;');
  });
});

describe('ronda DB · el correo, el código y la cuenta', () => {
  it('el correo bueno es el que pasa el patrón de Java', () => {
    const corpus = ['ana@webrom.cc', 'ana.mark@sub.webrom.cc', 'a@b', 'AN@A.B', 'ñandú@webrom.cc', 'p@p', 'a+b@c.de',
      'sin-arroba', '@sin-local.com', 'sin-dominio@', 'dos@@arrobas.com', 'espacio dentro@x.com', '', '   ',
      'tab\t@x.com', 'salto\n@x.com', 'vertical\x0b@x.com', 'borrado\x7f@x.com', 'a@b c.com', 'a@b\nc'];
    const patron = patronJava();
    for (const valor of corpus) {
      expect(EMAIL_SHAPE.test(valor.trim()), valor).toBe(patron.test(valor.trim()));
    }
    expect(recoveryEmail(' ana@webrom.cc ')).toBe('ana@webrom.cc');
  });

  it('lo que Java rechaza lo rechaza el puente, con su frase', () => {
    for (const malo of ['sin-arroba', '@x.com', 'a@', '', '   ', 'a b@c.com', 42, null, undefined, {}]) {
      expect(() => recoveryEmail(malo as never), JSON.stringify(malo)).toThrow(SAFETY_EMAIL);
    }
    expect(() => recoveryEmail('a'.repeat(EMAIL_MAX - 4) + '@b.co')).toThrow(SAFETY_EMAIL); // el techo es de `BridgePolicy.text`
    expect(recoveryEmail('a'.repeat(EMAIL_MAX - 5) + '@b.co')).toHaveLength(EMAIL_MAX);
  });

  it('el código se recorta y no puede quedar vacío', () => {
    expect(recoveryCode('  8KD-2Q  ')).toBe('8KD-2Q');
    for (const malo of ['', '   ', 'c'.repeat(CODE_MAX + 1), 81234, null, undefined]) {
      expect(() => recoveryCode(malo as never), JSON.stringify(malo)).toThrow(SAFETY_CODE);
    }
  });

  it('la contraseña admite vacío porque lo que la juzga es Telegram', () => {
    expect(passwordField('')).toBe('');
    expect(passwordField('x'.repeat(PASSWORD_MAX))).toHaveLength(PASSWORD_MAX);
    for (const malo of ['x'.repeat(PASSWORD_MAX + 1), 7, null, undefined]) {
      expect(() => passwordField(malo as never), JSON.stringify(malo)).toThrow(TelegramGatewayError);
    }
  });

  it('la cuenta del panel se comprueba antes que nada', () => {
    expect(fila(policy, 11)).toContain('BridgePolicy.id(params,"accountId")!=selfId');
    expect(ownerProblem('1', '1')).toBe('ok');
    expect(ownerProblem('2', '1')).toBe('changed');
    expect(ownerProblem(undefined, '1')).toBe('bad-id');
    expect(ownerProblem(1, '1')).toBe('bad-id'); // Java exige cadena: `BridgePolicy.java:59`
    expect(ownerProblem('no-es-id', '1')).toBe('bad-id');
    expect(ownerProblem('1', '0')).toBe('changed'); // `selfId<=0`
    expect(ownerProblem('1', '')).toBe('changed');
  });
});

describe('ronda DB · un solo passwordDto para los seis brazos', () => {
  it('las cinco claves de siempre, y las dos del código solo cuando hay código', () => {
    expect(Object.keys(passwordDto({} as never))).toEqual(['hasPassword', 'hint', 'hasRecoveryEmail', 'hasPassport', 'pendingReset']);
    expect(passwordDto({} as never)).toEqual({ hasPassword: false, hint: '', hasRecoveryEmail: false, hasPassport: false, pendingReset: 0 });
    const conCodigo = passwordDto({
      has_password: true, password_hint: null, has_recovery_email_address: true, has_passport_data: true, pending_reset_date: 1_700_000_000,
      recovery_email_address_code_info: { email_address_pattern: 'a*@d***.com', length: 6 },
    } as never);
    expect(conCodigo).toMatchObject({ recoveryEmailPattern: 'a*@d***.com', recoveryCodeLength: 6, pendingReset: 1_700_000_000, hint: '' });
    expect(conCodigo.hint).toHaveLength(0);
    expect(passwordDto({ password_hint: 'g'.repeat(HINT_MAX + 26) } as never).hint).toHaveLength(HINT_MAX + 1); // HH: `NativeBridge.java:1883` recorta la pista con punto.
    expect(fila(bridge, 242)).toContain('if(state.recoveryEmailAddressCodeInfo!=null)result.put("recoveryEmailPattern"');
  });

  it('un estado ilegible no llega a la pantalla', () => {
    expect(passwordReadable({ has_password: true } as never)).toBe(true);
    expect(passwordReadable(undefined as never)).toBe(false);
    expect(passwordReadable({} as never)).toBe(false);
    expect(passwordReadable({ has_password: 'sí' } as never)).toBe(false);
  });
});

describe('ronda DB · la agenda escribe a la persona, no al chat', () => {
  it('el id sale de la conversación privada y solo de ahí', () => {
    expect(privateUserId({ type: { _: 'chatTypePrivate', user_id: '9' } } as never)).toBe('9');
    for (const tipo of ['chatTypeBasicGroup', 'chatTypeSupergroup', 'chatTypeSecret', 'chatTypeUnknown']) {
      expect(() => privateUserId({ type: { _: tipo } } as never), tipo).toThrow(CONTACT_NOT_PRIVATE);
    }
    expect(fila(bridge, 1883)).toContain('long userId=((TdApi.ChatTypePrivate)chat.type).userId');
  });

  it('sin datos, bot o una misma: no es agregable', () => {
    expect(contactUnusable(undefined, '9', '1')).toBe(true);
    expect(contactUnusable({ type: { _: 'userTypeBot' } } as never, '9', '1')).toBe(true);
    expect(contactUnusable({ type: { _: 'userTypeRegular' } } as never, '1', '1')).toBe(true);
    expect(contactUnusable({ type: { _: 'userTypeRegular' } } as never, '9', '1')).toBe(false);
    expect(fila(bridge, 1883)).toContain('user==null||user.type instanceof TdApi.UserTypeBot||userId==session.selfId');
  });

  it('el nombre con el que se apunta a alguien, con el relleno y los dos recortes', () => {
    expect(fila(bridge, 1883)).toContain('user.firstName==null||user.firstName.isBlank()?"Contacto"');
    expect(fila(bridge, 1883)).toContain('NativeSnapshot.limit(user.lastName==null?"":user.lastName,64)');
    expect(contactDraft({ first_name: 'Ana', last_name: 'Pérez' } as never)).toEqual({ first: 'Ana', last: 'Pérez' });
    expect(contactDraft({} as never)).toEqual({ first: CONTACT_FALLBACK_NAME, last: '' });
    expect(contactDraft({ first_name: '   ', last_name: null } as never)).toEqual({ first: CONTACT_FALLBACK_NAME, last: '' });
    expect(contactDraft({ first_name: 'A'.repeat(90), last_name: 'P'.repeat(90) } as never)).toEqual({ first: `${'A'.repeat(NAME_MAX)}…`, last: `${'P'.repeat(NAME_MAX)}…` }); // HH: los dos nombres se leen (`NativeBridge.java:241`).
  });

  it.each([
    ['contacts.add', false, 'addContact'],
    ['contacts.remove', true, 'removeContacts'],
  ])('%s escribe sobre el id de la persona cuando toca', async (method, isContact, funcion) => {
    const { llamadas, run } = op(method as string, { id: '100' }, { user: { _: 'user', id: '9', first_name: 'Ana', last_name: 'Pérez', type: { _: 'userTypeRegular' }, is_contact: isContact } });
    expect(await run()).toBe(true);
    expect(llamadas.map(llamada => llamada._)).toEqual(['getChat', 'getUser', funcion]);
    expect(llamadas[0]).toEqual({ _: 'getChat', chat_id: '100' });
    const escritura = llamadas[2];
    if (funcion === 'addContact') {
      expect(escritura).toEqual({
        _: 'addContact', user_id: 9, share_phone_number: false,
        contact: { _: 'importedContact', phone_number: '', first_name: 'Ana', last_name: 'Pérez' },
      });
    } else expect(escritura).toEqual({ _: 'removeContacts', user_ids: [9] });
  });

  it.each([
    ['contacts.add', { is_contact: true }, false],
    ['contacts.remove', { is_contact: false }, false],
  ])('%s responde %s sin escribir cuando ya estaba igual', async (method, over, esperado) => {
    const { llamadas, run } = op(method as string, { id: '100' }, { user: { _: 'user', id: '9', first_name: 'Ana', type: { _: 'userTypeRegular' }, ...over } });
    expect(await run()).toBe(esperado);
    expect(llamadas.map(llamada => llamada._)).toEqual(['getChat', 'getUser']);
  });

  it('un grupo no es una agenda, y un bot tampoco', async () => {
    const grupo = op('contacts.add', { id: '100' }, { chat: { _: 'chat', id: '100', type: { _: 'chatTypeSupergroup', supergroup_id: '5' } } });
    await expect(grupo.run()).rejects.toThrow(CONTACT_NOT_PRIVATE);
    expect(grupo.llamadas.map(llamada => llamada._)).toEqual(['getChat']);
    const bot = op('contacts.remove', { id: '100' }, { user: { _: 'user', id: '9', first_name: 'Gato', type: { _: 'userTypeBot' }, is_contact: true } });
    await expect(bot.run()).rejects.toThrow(CONTACT_NOT_ADDABLE);
    expect(bot.llamadas.map(llamada => llamada._)).toEqual(['getChat', 'getUser']);
  });

  it('la propia cuenta no se agrega ni se quita', async () => {
    const { llamadas, run } = op('contacts.add', { id: '100' }, { selfId: '9', user: { _: 'user', id: '9', first_name: 'Yo', type: { _: 'userTypeRegular' }, is_contact: false } });
    await expect(run()).rejects.toThrow(CONTACT_NOT_ADDABLE);
    expect(llamadas.map(llamada => llamada._)).toEqual(['getChat', 'getUser']);
  });

  it('sin id de chat no se pregunta a Telegram por nada', async () => {
    const { llamadas, run } = op('contacts.add', {});
    await expect(run()).rejects.toThrow(/Identificador no válido/);
    expect(llamadas).toEqual([]);
  });
});

describe('ronda DB · los cuatro verbos del correo de recuperación', () => {
  const dueno = { accountId: '1' };

  it('set pide la contraseña y el correo, y devuelve el estado nuevo', async () => {
    const { llamadas, run } = op('password.email.set', { ...dueno, password: 'clave', email: '  ana@webrom.cc  ' });
    expect(await run()).toMatchObject({ hasPassword: true, hasRecoveryEmail: true, recoveryEmailPattern: 'a*@d***.com', recoveryCodeLength: 6 });
    expect(llamadas.map(llamada => llamada._)).toEqual(['getPasswordState', 'setRecoveryEmailAddress']);
    expect(llamadas[1]).toEqual({ _: 'setRecoveryEmailAddress', password: 'clave', new_recovery_email_address: 'ana@webrom.cc' });
  });

  it('set sin contraseña de dos pasos no toca el correo', async () => {
    const { llamadas, run } = op('password.email.set', { ...dueno, password: 'clave', email: 'ana@webrom.cc' },
      { estado: { _: 'passwordState', has_password: false, recovery_email_address_code_info: null } });
    await expect(run()).rejects.toThrow(SAFETY_NO_PASSWORD);
    expect(llamadas.map(llamada => llamada._)).toEqual(['getPasswordState']);
  });

  it.each([
    [{ accountId: '1', password: 'clave', email: 'sin-arroba' }, SAFETY_EMAIL],
    [{ accountId: '1', password: 'x'.repeat(PASSWORD_MAX + 1), email: 'a@b.co' }, 'Los parámetros de la operación no son válidos.'],
    [{ password: 'clave', email: 'a@b.co' }, 'Identificador no válido.'],
    [{ accountId: '2', password: 'clave', email: 'a@b.co' }, SAFETY_ACCOUNT],
  ])('las guardas del set caen antes de preguntar a Telegram (%j)', async (params, frase) => {
    const { llamadas, run } = op('password.email.set', params as Record<string, any>);
    await expect(run()).rejects.toThrow(frase as string);
    expect(llamadas).toEqual([]);
  });

  it('la cuenta manda sobre el resto: cambió la cuenta, ésa es la frase', async () => {
    const { llamadas, run } = op('password.email.set', { accountId: '2', password: 'clave', email: 'sin-arroba' });
    await expect(run()).rejects.toThrow(SAFETY_ACCOUNT);
    expect(llamadas).toEqual([]);
  });

  it.each([
    ['password.email.check', { code: ' 8KD-2Q ' }, 'checkRecoveryEmailAddressCode', { _: 'checkRecoveryEmailAddressCode', code: '8KD-2Q' }],
    ['password.email.resend', {}, 'resendRecoveryEmailAddressCode', { _: 'resendRecoveryEmailAddressCode' }],
    ['password.email.cancel', {}, 'cancelRecoveryEmailAddressVerification', { _: 'cancelRecoveryEmailAddressVerification' }],
  ])('%s actúa sobre lo que Telegram ya tiene pendiente', async (method, extra, funcion, payload) => {
    const { llamadas, run } = op(method as string, { ...dueno, ...extra });
    expect(await run()).toMatchObject({ hasPassword: true });
    expect(llamadas.map(llamada => llamada._)).toEqual(['getPasswordState', funcion]);
    expect(llamadas[1]).toEqual(payload);
  });

  it('sin nada pendiente no hay verificación que comprobar', async () => {
    const { llamadas, run } = op('password.email.check', { ...dueno, code: '8KD' }, { estado: { _: 'passwordState', has_password: true, recovery_email_address_code_info: null } });
    await expect(run()).rejects.toThrow(SAFETY_NOTHING_PENDING);
    expect(llamadas.map(llamada => llamada._)).toEqual(['getPasswordState']);
  });

  it('el código solo se exige al comprobar', async () => {
    await expect(op('password.email.check', { ...dueno, code: '   ' }).run()).rejects.toThrow(SAFETY_CODE);
    await expect(op('password.email.check', { ...dueno }).run()).rejects.toThrow(SAFETY_CODE);
    const reenvio = op('password.email.resend', dueno);
    expect(await reenvio.run()).toMatchObject({ hasPassword: true });
    expect(reenvio.llamadas[1]).toEqual({ _: 'resendRecoveryEmailAddressCode' });
  });

  it.each([['password.email.set', SAFETY_SET_UNREADABLE], ['password.email.check', SAFETY_READ_FAILED]])('%s no pinta un estado ilegible', async (method, frase) => {
    const { run } = op(method as string, { ...dueno, password: 'clave', email: 'ana@webrom.cc', code: '8KD' }, { devolucion: { _: 'ok' } });
    await expect(run()).rejects.toThrow(frase as string);
  });
});

describe('ronda DB · el estado de la contraseña sale del mismo molde', () => {
  it('password.state proyecta con passwordDto', async () => {
    const { run } = op('password.state', {}, { estado: { _: 'passwordState', has_password: true, password_hint: 'El gato', has_recovery_email_address: false, has_passport_data: false, pending_reset_date: 0, recovery_email_address_code_info: null } });
    expect(await run()).toEqual({ hasPassword: true, hint: 'El gato', hasRecoveryEmail: false, hasPassport: false, pendingReset: 0 });
  });

  it('password.set recorta la pista igual que el puente', async () => {
    const { llamadas, run } = op('password.set', { current: 'vieja', next: 'nueva', hint: 'gato' },
      { devolucion: { _: 'passwordState', has_password: true, password_hint: 'g'.repeat(90), has_recovery_email_address: true, has_passport_data: false, pending_reset_date: 0, recovery_email_address_code_info: null } });
    expect(await run()).toMatchObject({ hint: `${'g'.repeat(64)}…`, hasRecoveryEmail: true }); // HH: la pista pintada lleva el punto del puente.
    expect(llamadas[0]).toEqual({ _: 'setPassword', old_password: 'vieja', new_password: 'nueva', new_hint: 'gato', set_recovery_email_address: false, new_recovery_email_address: '' });
  });
});
