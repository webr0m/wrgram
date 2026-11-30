import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { AUTO_DELETE_REFUSALS } from './autoDelete';

/**
 * Ronda DB: la agenda escribible y el correo de recuperación, del brazo http al panel ya escrito.
 *
 * **Qué faltaba.** `NativeBridge.java:579` atiende `contacts.add` y `contacts.remove` en un solo método
 * (`contactAction`, línea 1883) y `:558-561` despachan los cuatro verbos del correo (`recoveryEmailSet`, línea 1339, y
 * `recoveryEmailAction`, línea 1351), con las reglas de entrada fuera del puente (`AccountSafetyPolicy.java:10-29`) y
 * una sola proyección del estado (`passwordDto`, `NativeBridge.java:240-244`). En la web no existían esos cinco
 * nombres, y el que sí existía estaba mal: `contacts.remove` mandaba a `removeContacts` el id del chat que le pasó la
 * pantalla (`App.tsx:781`), de modo que la baja no quitaba a nadie. Con `RecoveryEmailSettings.tsx` y el botón de la
 * ficha escritos desde hace rondas, el panel y la acción se quedaban sin nada que los atendiera.
 *
 * **Qué se prueba aquí.** Las nueve frases se leen de la línea java que las escribe y se buscan en el brazo
 * correspondiente; los cinco topes, de la llamada `BridgePolicy.text(...)` que los fija. Se comprueba el orden de las
 * guardas —la cuenta antes que el correo, el correo antes de preguntar a Telegram—, que el id escrito en
 * `removeContacts` sea el de la persona y no el del chat, que los seis brazos proyecten con un solo `passwordDto`, que
 * ningún nombre crudo de TDLib asome al navegador y que el borde siga contando los mismos métodos que el despacho.
 */

const text = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const rows = (path: string) => text(path).split(/\r?\n/);
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const puente = rows(`${javaDir}NativeBridge.java`);
const seguridad = rows(`${javaDir}AccountSafetyPolicy.java`);
const criba = rows(`${javaDir}BridgePolicy.java`);
const modulo = text('../../api/src/telegram/web-account-safety.ts');
const brazos = text('../../api/src/telegram/web-operations.ts');
const despacho = text('../../api/src/telegram/rpc.ts');
const pantalla = text('./App.tsx');
const panel = text('./RecoveryEmailSettings.tsx');
const contrato = text('./contract.ts');
const transporte = text('./bridge.ts');
const ambito = text('./desktopScope.ts');
const andamio = text('./preview.ts');
const navegador = text('./web-browser.ts');
const borde = text('../../edge/src/index.ts');
const esquema = text('../../api/node_modules/@prebuilt-tdlib/types/tdlib-types.d.ts');

/** La aguja tiene que aparecer justo una vez: dos brazos para el mismo nombre es un nombre que no se puede invocar. */
const una = (aguja: string, fuente: string, etiqueta = aguja) => {
  expect(fuente.split(aguja).length - 1, etiqueta).toBe(1);
};

/** La primera frase con punto escrita entre comillas en la línea java citada. */
const frase = (filas: string[], numero: number, marcador = ''): string => {
  const linea = filas[numero - 1] ?? '';
  const desde = marcador ? linea.indexOf(marcador) : 0;
  expect(desde, `la línea ${numero} del puente ya no menciona «${marcador}»`).toBeGreaterThanOrEqual(0);
  const cita = /"([^"]*\.)"/.exec(linea.slice(desde));
  if (!cita) throw new Error(`la línea ${numero} del puente no dice ninguna frase`);
  return cita[1];
};

/** El cuerpo de uno de los brazos web, entre su firma y su llave de cierre. */
const cuerpo = (firma: string, fuente = brazos): string => {
  const inicio = fuente.indexOf(firma);
  if (inicio < 0) throw new Error(`el puente web no tiene el brazo ${firma}`);
  const fin = fuente.indexOf('\n    }', inicio);
  return fuente.slice(inicio, fin < 0 ? fuente.length : fin);
};

const ORDENES: [string, number, string][] = [
  ['contacts.add', 579, 'contactAction(method,p,a)'],
  ['contacts.remove', 579, 'contactAction(method,p,a)'],
  ['password.email.set', 558, 'recoveryEmailSet(p,a)'],
  ['password.email.check', 559, 'recoveryEmailAction("check",p,a)'],
  ['password.email.resend', 560, 'recoveryEmailAction("resend",p,a)'],
  ['password.email.cancel', 561, 'recoveryEmailAction("cancel",p,a)'],
];

describe('ronda DB · las negativas son las del puente', () => {
  it.each([
    ['SAFETY_ACCOUNT', seguridad, 11, 'if(selfId<=0'],
    ['SAFETY_EMAIL', seguridad, 22, 'if(!email.matches('],
    ['SAFETY_CODE', seguridad, 27, 'if(code.isEmpty())'],
    ['SAFETY_NO_PASSWORD', puente, 1345, 'if(!state.hasPassword)'],
    ['SAFETY_SET_UNREADABLE', puente, 1347, 'answer.ok(passwordDto(next))'],
    ['SAFETY_NOTHING_PENDING', puente, 1356, 'if(state.recoveryEmailAddressCodeInfo==null)'],
    ['SAFETY_READ_FAILED', puente, 1358, 'perform(request,answer'],
    ['CONTACT_NOT_PRIVATE', puente, 1883, 'if(!(chat.type instanceof TdApi.ChatTypePrivate))'],
    ['CONTACT_NOT_ADDABLE', puente, 1883, 'user.type instanceof TdApi.UserTypeBot'],
  ] as [string, string[], number, string][])('«%s» está escrito en la línea %d con la frase del puente', (nombre, filas, numero, marcador) => {
    const esperada = new RegExp(`export const ${nombre} = '([^']+)'`).exec(modulo)?.[1];
    expect(esperada, `${nombre} no está en el módulo de política`).toBeTruthy();
    expect(esperada).toBe(frase(filas, numero, marcador));
  });

  it('los cinco topes salen de la llamada java que los fija', () => {
    expect(criba[60]).toContain('static String text(JSONObject params,String key,int maximum)');
    expect(seguridad[20]).toContain('BridgePolicy.text(params,"email",254)');
    expect(seguridad[25]).toContain('BridgePolicy.text(params,"code",64)');
    expect(puente[1341]).toContain('BridgePolicy.text(params,"password",256)');
    expect(puente[240]).toContain('NativeSnapshot.limit(state.passwordHint,64)');
    expect(puente[1882]).toContain('NativeSnapshot.limit(user.lastName==null?"":user.lastName,64)');
    for (const [nombre, valor] of [['EMAIL_MAX', 254], ['CODE_MAX', 64], ['PASSWORD_MAX', 256], ['HINT_MAX', 64], ['NAME_MAX', 64]] as [string, number][]) {
      expect(modulo, nombre).toContain(`export const ${nombre} = ${valor};`);
    }
  });

  it('el relleno del nombre y los dos «ya estaba igual» son los del puente', () => {
    expect(puente[1882]).toContain('user.firstName==null||user.firstName.isBlank()?"Contacto"');
    expect(puente[1882]).toContain('if(!user.isContact){answer.ok(false);return;}');
    expect(puente[1882]).toContain('if(user.isContact){answer.ok(false);return;}');
    expect(modulo).toContain("export const CONTACT_FALLBACK_NAME = 'Contacto';");
  });
});

describe('ronda DB · los cinco nombres existen y salen por el rpc', () => {
  it.each(ORDENES)('«%s» está en el despacho java de la línea %d', (nombre, numero, marcador) => {
    expect(puente[numero - 1], `NativeBridge.java:${numero} cambió de sitio`).toContain(nombre);
    expect(puente[numero - 1]).toContain(marcador);
  });

  it.each(ORDENES)('«%s» tiene un brazo en el despacho web y pasa entero al puente', (nombre) => {
    una(`case '${nombre}':`, despacho, nombre);
    expect(despacho).toContain(`case '${nombre}': return session.webOperation(method, params);`);
  });

  it('los cinco están en la lista del transporte y en ningún otro', () => {
    const lista = despacho.slice(despacho.indexOf('export const WEB_METHODS'), despacho.indexOf('] as const'));
    for (const [nombre] of ORDENES) {
      expect(lista, `${nombre} no está en WEB_METHODS`).toContain(`'${nombre}'`);
      expect(despacho.slice(despacho.indexOf('export const HOST_ONLY_METHODS')).split('\n')[0], `${nombre} no es de host`)
        .not.toContain(`'${nombre}'`);
      expect(navegador, `${nombre} no es de navegador`).not.toContain(`'${nombre}'`);
    }
  });

  it('ningún nombre crudo de TDLib asoma al navegador', () => {
    for (const funcion of ['addContact', 'removeContacts', 'setRecoveryEmailAddress', 'checkRecoveryEmailAddressCode', 'resendRecoveryEmailAddressCode', 'cancelRecoveryEmailAddressVerification', 'getPasswordState']) {
      for (const [etiqueta, fuente] of [['App.tsx', pantalla], ['contract.ts', contrato], ['RecoveryEmailSettings.tsx', panel], ['bridge.ts', transporte], ['preview.ts', andamio]] as [string, string][]) {
        expect(fuente, `${etiqueta} conoce ${funcion}`).not.toContain(funcion);
      }
      expect(despacho, `el despacho conoce ${funcion}`).not.toContain(funcion);
    }
  });

  it('el esquema de TDLib tiene la función con los campos que la web le escribe', () => {
    const escrita: [string, string[]][] = [
      ['addContact', ['user_id', 'contact', 'share_phone_number']],
      ['removeContacts', ['user_ids']],
      ['importedContact', ['phone_number', 'first_name', 'last_name', 'note']],
      ['setRecoveryEmailAddress', ['password', 'new_recovery_email_address']],
      ['checkRecoveryEmailAddressCode', ['code']],
      ['resendRecoveryEmailAddressCode', []],
      ['cancelRecoveryEmailAddressVerification', []],
      ['getPasswordState', []],
      ['passwordState', ['has_password', 'password_hint', 'has_recovery_email_address', 'has_passport_data', 'recovery_email_address_code_info', 'pending_reset_date']],
    ];
    for (const [funcion, campos] of escrita) {
      const bloque = new RegExp(`export type ${funcion}(\\$Input)? = \\{([\\s\\S]*?)\\n  \\}`).exec(esquema)?.[2] ?? '';
      expect(bloque, `${funcion} no está en el esquema`).not.toBe('');
      expect(bloque, `${funcion} no se nombra a sí misma`).toContain(`_: '${funcion}',`);
      for (const campo of campos) expect(new RegExp(`\\b${campo}\\??:`).test(bloque), `${funcion}.${campo}`).toBe(true);
    }
  });
});

describe('ronda DB · la agenda escribe sobre la persona', () => {
  const brazo = cuerpo("case 'contacts.remove':");

  it('resuelve el chat antes de escribir y lo resuelve como el puente', () => {
    expect(brazo).toContain("await invoke({ _: 'getChat', chat_id: id(params.id) })");
    expect(brazo).toContain('privateUserId(chat)');
    expect(brazo).toContain('const user = await invoke({ _: \'getUser\', user_id: Number(userId) })');
    expect(puente[1882]).toContain('TdApi.Chat chat=target(params)');
    expect(puente[362]).toContain('session.chat(BridgePolicy.id(p,"id"))');
  });

  it('el id que viaja a `removeContacts` es el de la persona, no el del chat', () => {
    expect(brazo).toContain("_: 'removeContacts', user_ids: [Number(userId)]");
    expect(brazos).not.toContain("removeContacts', user_ids: [id(params.id)]");
    expect(puente[1882]).toContain('new TdApi.RemoveContacts(new long[]{userId})');
  });

  it('el alta lleva el nombre recortado y ningún número', () => {
    expect(brazo).toContain("_: 'addContact', user_id: Number(userId), share_phone_number: false");
    expect(brazo).toContain("contact: { _: 'importedContact', phone_number: '', first_name: first, last_name: last }");
    expect(brazo).toContain('contactDraft(user)');
    expect(puente[1882]).toContain('new TdApi.AddContact(userId,new TdApi.ImportedContact("",first,last,null),false)');
  });

  it('dentro del brazo las guardas caen en el orden del puente', () => {
    for (const [antes, despues] of [["_: 'getChat'", 'privateUserId(chat)'], ['privateUserId(chat)', 'contactUnusable(user'], ['contactUnusable(user', 'user.is_contact === true'], ['user.is_contact === true', "_: 'removeContacts'"], ["_: 'removeContacts'", "contactDraft(user)"]]) {
      expect(brazo.indexOf(despues), `${despues} se adelanta a ${antes}`).toBeGreaterThan(brazo.indexOf(antes));
    }
    expect(puente[1882].indexOf('ChatTypePrivate')).toBeLessThan(puente[1882].indexOf('UserTypeBot'));
    expect(puente[1882].indexOf('UserTypeBot')).toBeLessThan(puente[1882].indexOf('if(method.equals("contacts.remove"))'));
  });

  it('los dos caminos devuelven el booleano que la ficha lee', () => {
    expect(brazo).toContain('if (method === \'contacts.remove\' ? !already : already) return false;');
    expect(pantalla).toContain("run<boolean>(remove?'contacts.remove':'contacts.add',{id:peer.id})");
    expect(pantalla).toContain('if(done)showPeerProfile({...peer,isContact:!remove}');
  });
});

describe('ronda DB · el correo y su estado', () => {
  it('los cuatro verbos pasan por la guarda de cuenta y por un solo molde', () => {
    const set = cuerpo("case 'password.email.set':");
    const acciones = cuerpo("case 'password.email.check':");
    expect(set).toContain('ownerGuard(context, params)');
    expect(acciones).toContain('ownerGuard(context, params)');
    expect(set.indexOf('ownerGuard')).toBeLessThan(set.indexOf('recoveryEmail('));
    expect(set.indexOf('passwordField')).toBeLessThan(set.indexOf('recoveryEmail('));
    expect(set.indexOf('recoveryEmail(')).toBeLessThan(set.indexOf("_: 'getPasswordState'"));
    expect(set).toContain('if (current.has_password !== true) invalid(SAFETY_NO_PASSWORD)');
    expect(set).toContain("_: 'setRecoveryEmailAddress', password, new_recovery_email_address: email");
    expect(set).toContain('safePassword(next, SAFETY_SET_UNREADABLE)');
    expect(acciones).toContain("if (!current.recovery_email_address_code_info) invalid(SAFETY_NOTHING_PENDING)");
    expect(acciones).toContain('safePassword(next, SAFETY_READ_FAILED)');
    expect(puente[1343]).toContain('perform(new TdApi.GetPasswordState(),answer,state->{');
    expect(puente[1340]).toContain('AccountSafetyPolicy.owner(params,session.selfId);');
  });

  it('el código solo se pide al comprobar, igual que en el puente', () => {
    expect(brazos).toContain("const code = method === 'password.email.check' ? recoveryCode(params.code) : '';");
    expect(puente[1352]).toContain('AccountSafetyPolicy.owner(params,session.selfId);');
    expect(puente[1353]).toContain('action.equals("check")?AccountSafetyPolicy.code(params):""');
    expect(brazos).toContain("_: 'checkRecoveryEmailAddressCode', code");
    expect(brazos).toContain("_: 'resendRecoveryEmailAddressCode' }");
    expect(brazos).toContain("_: 'cancelRecoveryEmailAddressVerification' }");
    expect(puente[1356]).toContain('new TdApi.CheckRecoveryEmailAddressCode(code):action.equals("resend")?new TdApi.ResendRecoveryEmailAddressCode():new TdApi.CancelRecoveryEmailAddressVerification()');
  });

  it('un solo passwordDto proyecta los seis brazos', () => {
    expect(brazos.split('safePassword(').length - 1).toBe(5);
    expect(brazos).not.toContain('hasRecoveryEmail');
    expect(brazos).not.toContain('recovery_email_address_code_info.email_address_pattern');
    expect(modulo).toContain('recoveryEmailPattern');
    expect(modulo).toContain('recoveryCodeLength');
    expect(puente[240]).toContain('object("hasPassword",state.hasPassword,"hint"');
    expect(puente[240]).toContain('"hasRecoveryEmail",state.hasRecoveryEmailAddress,"hasPassport",state.hasPassportData,"pendingReset",state.pendingResetDate');
  });

  it('la guarda de cuenta distingue el formulario mal hecho de la pantalla vieja', () => {
    expect(brazos).toContain("if (problem === 'bad-id') invalid('Identificador no válido.');");
    expect(brazos).toContain("if (problem === 'changed') invalid(SAFETY_ACCOUNT);");
    expect(modulo).toContain("if (typeof accountId !== 'string' || !NUMERIC_ID.test(accountId)) return 'bad-id';");
    expect(criba[58]).toContain('value instanceof String');
    expect(seguridad[10]).toContain('selfId<=0');
  });

  it('el panel ya estaba escrito y manda la cuenta con la que se abrió', () => {
    expect(panel).toContain("run<PasswordState>(action==='state'?'password.state':'password.email.'+action,{...params,accountId:owner.current})");
    expect(panel).toContain("action==='set'?{password,email:email.trim()}:action==='check'?{code:code.trim()}:{}");
    expect(panel).toContain('const result=await run<PasswordState>');
    expect(panel).toContain('value?.recoveryEmailPattern');
    expect(panel).toContain('recoveryCodeLength');
    expect(contrato).toContain('export interface PasswordState { hasPassword: boolean; hint: string; hasRecoveryEmail: boolean; hasPassport: boolean; pendingReset: number; recoveryEmailPattern?:string; recoveryCodeLength?:number }');
    expect(ambito).toContain("'password.email.set', 'password.email.check', 'password.email.resend', 'password.email.cancel'");
  });

  it('los dos campos del código solo viajan cuando hay código', () => {
    expect(modulo).toContain('...(pending ? { recoveryEmailPattern:');
    expect(puente[240]).toContain('"hasRecoveryEmail",state.hasRecoveryEmailAddress');
    const sinCodigo = /const pending = state\.recovery_email_address_code_info;\n[\s\S]*?\n\}/.exec(modulo)?.[0] ?? '';
    expect(sinCodigo).not.toBe('');
  });
});

describe('ronda DB · el andamio y el transporte', () => {
  it('el andamio modela la agenda con las dos negativas del puente', () => {
    expect(andamio).toContain('notPrivate: ');
    expect(andamio).toContain('if (chat.type !== \'private\') throw new Error(CONTACT_WRITE_REFUSALS.notPrivate);');
    expect(andamio).toContain('const adding = method === \'contacts.add\';');
    expect(andamio).toContain('if (method === \'contacts.add\' || method === \'contacts.remove\') return designContactWrite(method, params, state);');
    expect(andamio).toContain('no repinta la ficha con un `false`');
  });

  it('la agenda escribible sigue en el alcance del host y en la lista de plazos largos', () => {
    expect(transporte).toContain("'contacts.add', 'contacts.sync.set', 'contacts.sync.now',");
    expect(ambito).toContain("methods: ['contacts.add', 'contacts.remove']");
  });
});

describe('ronda DB · la cuenta de la ronda', () => {
  it('el borde anuncia tantos métodos como brazos hay', () => {
    const declara = Number(/const TG_METODOS = (\d+);/.exec(borde)?.[1]);
    const lista = despacho.slice(despacho.indexOf('export const WEB_METHODS'), despacho.indexOf('] as const'));
    expect(declara).toBe([...lista.matchAll(/'([^']+)'/g)].length);
    expect(declara).toBeGreaterThanOrEqual(290);
  });

  it('cada número citado señala hoy la línea que afirma', () => {
    const anclas: Record<string, string> = {
      'NativeBridge.java:241': 'JSONObject result=object("hasPassword",state.hasPassword,"hint"',
      'NativeBridge.java:242': 'result.put("recoveryEmailPattern",state.recoveryEmailAddressCodeInfo.emailAddressPattern)',
      'NativeBridge.java:363': 'TdApi.Chat chat=session.chat(BridgePolicy.id(p,"id"))',
      'NativeBridge.java:558': 'case "password.email.set":recoveryEmailSet(p,a);break;',
      'NativeBridge.java:559': 'case "password.email.check":recoveryEmailAction("check",p,a);break;',
      'NativeBridge.java:560': 'case "password.email.resend":recoveryEmailAction("resend",p,a);break;',
      'NativeBridge.java:561': 'case "password.email.cancel":recoveryEmailAction("cancel",p,a);break;',
      'NativeBridge.java:579': 'case "contacts.add":case "contacts.remove":contactAction(method,p,a);break;',
      'NativeBridge.java:1339': 'private void recoveryEmailSet(JSONObject params,Answer answer) {',
      'NativeBridge.java:1342': 'String password=BridgePolicy.text(params,"password",256);',
      'NativeBridge.java:1343': 'String email=AccountSafetyPolicy.recoveryEmail(params);',
      'NativeBridge.java:1346': 'perform(new TdApi.SetRecoveryEmailAddress(password,email),answer,next->{',
      'NativeBridge.java:1351': 'private void recoveryEmailAction(String action,JSONObject params,Answer answer) {',
      'NativeBridge.java:1354': 'final String code=action.equals("check")?AccountSafetyPolicy.code(params):"";',
      'NativeBridge.java:1355': 'perform(new TdApi.GetPasswordState(),answer,state->{',
      'NativeBridge.java:1883': 'private void contactAction(String method,JSONObject params,Answer answer)',
      'AccountSafetyPolicy.java:10': 'static void owner(JSONObject params,long selfId) {',
      'AccountSafetyPolicy.java:20': 'static String recoveryEmail(JSONObject params) {',
      'AccountSafetyPolicy.java:25': 'static String code(JSONObject params) {',
      'BridgePolicy.java:59': 'static long id(JSONObject params,String key)',
      'BridgePolicy.java:61': 'static String text(JSONObject params,String key,int maximum)',
      // Ronda DC: el bloque `web-members` de los imports subió una línea todo lo que hay debajo. Las agujas de
      // `web-operations.ts` cuelgan de la línea que afirman, así que se vuelven a contar en cada ronda que escribe
      // en la cabecera del puente; no es un fallo de portón. DL sumó `topicFor` y veinte líneas por delante.
      'web-operations.ts:1217': 'function ownerGuard(context: WebOperationContext, params: TdValue): void {',
      'web-operations.ts:1224': 'function safePassword(state: TdValue, frase: string): TdValue {',
      'web-operations.ts:1414': "case 'contacts.remove':",
      'web-operations.ts:1419': 'const userId = privateUserId(chat);',
      'web-operations.ts:1427': "_: 'removeContacts', user_ids: [Number(userId)]",
      'web-operations.ts:1947': "case 'password.state': return safePassword(",
      'web-operations.ts:1954': "case 'password.email.set': {",
      'web-operations.ts:1964': "case 'password.email.check':",
      'App.tsx:781': "run<boolean>(remove?'contacts.remove':'contacts.add',{id:peer.id})",
      'RecoveryEmailSettings.tsx:21': "'password.email.'+action",
      'contract.ts:220': 'export interface PasswordState {',
      'bridge.ts:22': "'contacts.add', 'contacts.sync.set'",
      'desktopScope.ts:43': "methods: ['contacts.add', 'contacts.remove']",
      'desktopScope.ts:96': "'password.email.set', 'password.email.check'",
      'preview.ts:1379': "throw new Error(CONTACT_WRITE_REFUSALS.notPrivate)",
      'preview.ts:1381': "const adding = method === 'contacts.add'",
      'preview.ts:1932': "if (method === 'contacts.add' || method === 'contacts.remove')",
    };
    const lineaDe = (file: string, at: number): string => {
      const filas = file === 'NativeBridge.java' || file === 'AccountSafetyPolicy.java' || file === 'BridgePolicy.java'
        ? file === 'NativeBridge.java' ? puente : file === 'AccountSafetyPolicy.java' ? seguridad : criba
        : file === 'web-operations.ts' ? rows('../../api/src/telegram/web-operations.ts')
          : rows(`./${file}`);
      const fila = filas[at - 1];
      if (fila === undefined) throw new Error(`Falta la línea ${at} de ${file}`);
      return fila;
    };
    for (const [cita, aguja] of Object.entries(anclas)) {
      const [file, at] = cita.split(':');
      expect(lineaDe(file, Number(at)), cita).toContain(aguja);
    }
    expect(Object.keys(anclas).length).toBeGreaterThanOrEqual(35);
  });

  it('el módulo de política cita el puente en los sitios que se copian', () => {
    for (const cita of ['AccountSafetyPolicy.java:11', 'AccountSafetyPolicy.java:22', 'AccountSafetyPolicy.java:27', 'NativeBridge.java:1345', 'NativeBridge.java:1356', 'NativeBridge.java:1347', 'NativeBridge.java:1358', 'NativeBridge.java:1883', 'NativeBridge.java:240-244'])
      expect(modulo, `${cita} dejó de citarse`).toContain(cita);
  });
});

describe('ronda DB · el andamio pinta la contraseña que el panel pide', () => {
  /** Una torre nueva por prueba: el andamio guarda la contraseña y el pendiente como variables del módulo. */
  async function boot(platform: 'web' | 'desktop') {
    vi.stubGlobal('window', {});
    vi.resetModules();
    const { fixture, designRequest } = await import('./preview');
    const camino = await import('./bridge');
    camino.acceptState({ ...fixture, platform });
    return designRequest as (method: string, params?: Record<string, unknown>) => Promise<Record<string, unknown>>;
  }

  it('en escritorio la familia sigue negada por la puerta, torre nueva o no', async () => {
    const call = await boot('desktop');
    for (const nombre of ['password.state', 'password.set', 'password.email.set']) {
      await expect(call(nombre, {})).rejects.toThrow(`No disponible en escritorio (beta): ${nombre}`);
    }
  });

  it('las cinco claves del molde son las de `passwordDto`, en su orden', async () => {
    const call = await boot('web');
    expect(puente[240]).toContain('object("hasPassword",state.hasPassword,"hint"');
    const estado = await call('password.state', {});
    expect(Object.keys(estado)).toEqual(['hasPassword', 'hint', 'hasRecoveryEmail', 'hasPassport', 'pendingReset']);
    expect(estado).toEqual({ hasPassword: false, hint: '', hasRecoveryEmail: false, hasPassport: false, pendingReset: 0 });
  });

  it('el correo se pide con contraseña puesta, llega máscara de TDLib y se confirma con código', async () => {
    const call = await boot('web');
    const dueña = { accountId: '1' };
    await expect(call('password.email.set', { ...dueña, password: 'x', email: 'rodrigo@webrom.cc' }))
      .rejects.toThrow(frase(puente, 1345, 'if(!state.hasPassword)'));
    await expect(call('password.set', { next: '', confirmRemove: false }))
      .rejects.toThrow(frase(puente, 252, 'if(next.isEmpty()'));
    expect((await call('password.set', { next: 'secreta', hint: 'x'.repeat(90) })).hint).toHaveLength(64);
    await expect(call('password.email.set', { ...dueña, password: 'secreta', email: 'rodrigo arroba webrom' }))
      .rejects.toThrow(frase(seguridad, 22, 'if(!email.matches('));
    const pendiente = await call('password.email.set', { ...dueña, password: 'secreta', email: 'rodrigo@webrom.cc' });
    expect(pendiente.recoveryEmailPattern).toBe('r******@w*****.cc');
    expect(pendiente.recoveryCodeLength).toBe(6);
    expect(pendiente.hasRecoveryEmail).toBe(false);
    await expect(call('password.email.check', { ...dueña, code: '   ' })).rejects.toThrow(frase(seguridad, 27, 'if(code.isEmpty())'));
    const confirmado = await call('password.email.check', { ...dueña, code: 'ABC123' });
    expect(confirmado.hasRecoveryEmail).toBe(true);
    expect('recoveryEmailPattern' in confirmado, 'confirmada la dirección, el molde ya no publica máscara').toBe(false);
    await expect(call('password.email.resend', dueña)).rejects.toThrow(frase(puente, 1356, 'if(state.recoveryEmailAddressCodeInfo==null)'));
  });

  it('cancelar no borra el correo confirmado y la cuenta dueña manda antes que nada', async () => {
    const call = await boot('web');
    await expect(call('password.email.cancel', { accountId: '77' })).rejects.toThrow(AUTO_DELETE_REFUSALS.wrongAccount);
    expect((await call('password.state', {})).hasPassword, 'la negativa no escribió nada').toBe(false);
    await call('password.set', { next: 'secreta' });
    await call('password.email.set', { accountId: '1', password: 'secreta', email: 'ana@webrom.cc' });
    expect((await call('password.email.cancel', { accountId: '1' })).hasRecoveryEmail).toBe(false);
    await call('password.email.set', { accountId: '1', password: 'secreta', email: 'ana@webrom.cc' });
    await call('password.email.check', { accountId: '1', code: 'ABC123' });
    await call('password.email.set', { accountId: '1', password: 'secreta', email: 'otro@webrom.cc' });
    const pendiente = await call('password.email.cancel', { accountId: '1' });
    expect(pendiente.hasRecoveryEmail, 'cancelar deja el correo que ya estaba confirmado').toBe(true);
    expect('recoveryEmailPattern' in pendiente).toBe(false);
  });

  it('la máscara la fabrica el andamio porque en el puente es un dato que llega de Telegram', () => {
    expect(puente[241]).toContain('emailAddressPattern');
    expect(andamio).toContain('function designEmailPattern');
    expect(andamio, 'el andamio no recorre la máscara con reglas propias').not.toContain('recoveryEmailPattern.replace');
    for (const numero of [252, 1345, 1356]) {
      const marcadores: Record<number, string> = { 252: 'if(next.isEmpty()', 1345: 'if(!state.hasPassword)', 1356: 'if(state.recoveryEmailAddressCodeInfo==null)' };
      expect(andamio, `el andamio no dice la frase java de la línea ${numero}`).toContain(frase(puente, numero, marcadores[numero]));
    }
    // La cuenta dueña no se reescribe: el andamio toma prestada la frase que ya vive en `autoDelete.ts:35`.
    expect(andamio.match(new RegExp(AUTO_DELETE_REFUSALS.wrongAccount.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'))).toBeNull();
    expect(andamio).toContain('AUTO_DELETE_REFUSALS.wrongAccount');
  });
});
