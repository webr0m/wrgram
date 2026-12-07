import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { indice as indiceDe } from './agujas';

/**
 * Ronda CZ: los cuatro pasos de acceso que Android ya atendía tienen su brazo en el puente http.
 *
 * **Qué faltaba.** `TdSession.java:552-582` registra la cuenta, pide el correo de recuperación, escribe la contraseña
 * nueva y reenvía el código; `NativeBridge.java:529-532` los expone con esos cuatro nombres y `NativeSnapshot.java:22-23`
 * publica la pista, la máscara del correo, los términos y la edad mínima. El puente web declaraba el paso de registro
 * como no admitido, no tenía brazo para ninguno de los cuatro verbos y su estado no llevaba los campos, así que un alta
 * nueva o una contraseña de dos pasos perdida se quedaban en «Preparando conexión segura…» con los formularios de
 * `App.tsx:1609` ya escritos y sin nada que los atendiera.
 *
 * **Qué se prueba aquí.** Las siete frases se leen de la línea java que las escribe y se buscan en el cuerpo del método
 * web correspondiente, en el mismo orden: si alguien cambia la palabra en Android, esto se rompe en lugar de dejar la
 * web contestando con la frase vieja. Se comprueba además que las cuatro funciones existen en el esquema de TDLib con
 * los campos que la web les escribe, que ningún nombre crudo de TDLib sale al navegador, que los campos viajan con el
 * paso y que el borde sigue contando los mismos métodos que el despacho.
 */

const text = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const rows = (path: string) => text(path).split(/\r?\n/);
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const puente = rows(`${javaDir}NativeBridge.java`);
const sesion = rows(`${javaDir}TdSession.java`);
const ficha = rows(`${javaDir}NativeSnapshot.java`);
const mapa = text('../../api/src/telegram/tdlib.ts');
const despacho = text('../../api/src/telegram/rpc.ts');
const caja = text('../../api/src/telegram/web-store.ts');
const protocolo = text('../../../packages/telegram/src/web-protocol.ts');
const estado = text('../../../packages/telegram/src/web-state.ts');
const pantalla = text('./App.tsx');
const contrato = text('./contract.ts');
const navegador = text('./web-browser.ts');
const borde = text('../../edge/src/index.ts');
const esquema = text('../../api/node_modules/@prebuilt-tdlib/types/tdlib-types.d.ts');

/** La aguja tiene que aparecer justo una vez: dos brazos para el mismo nombre es un nombre que no se puede invocar. */
const una = (aguja: string, fuente: string, etiqueta = aguja) => {
  expect(fuente.split(aguja).length - 1, etiqueta).toBe(1);
};

/** La primera frase con punto escrita entre comillas en la línea java citada. */
const frase = (filas: string[], numero: number): string => {
  const cita = /"([^"]*\.)"/.exec(filas[numero - 1] ?? '');
  if (!cita) throw new Error(`la línea ${numero} del puente no dice ninguna frase`);
  return cita[1];
};

/** El cuerpo de uno de los cuatro métodos web, entre su firma y su llave de cierre. */
const cuerpo = (metodo: string): string => {
  const inicio = mapa.indexOf(`async ${metodo}(`);
  if (inicio < 0) throw new Error(`el mapa web no tiene el método ${metodo}`);
  return mapa.slice(inicio, mapa.indexOf('\n  }', inicio));
};

const ORDENES: [string, string, number][] = [
  ['auth.register', 'loginRegister', 529],
  ['auth.recover.request', 'loginRecoveryRequest', 530],
  ['auth.recover.reset', 'loginRecoveryReset', 531],
  ['auth.resend', 'loginResend', 532],
];

const NEGATIVAS: [string, number, string][] = [
  ['loginRegister', 554, 'AuthorizationStateWaitRegistration'],
  ['loginRegister', 556, 'first.isEmpty()'],
  ['loginRecoveryRequest', 563, 'AuthorizationStateWaitPassword'],
  ['loginRecoveryReset', 570, 'AuthorizationStateWaitPassword'],
  ['loginRecoveryReset', 571, 'code.trim().isEmpty()'],
  ['loginRecoveryReset', 572, 'password.isEmpty()'],
  ['loginResend', 579, 'AuthorizationStateWaitCode'],
];

describe('ronda CZ · las negativas del acceso son las del puente', () => {
  it.each(NEGATIVAS)('la %s niega con la frase de su línea %d', (metodo, linea, marcador) => {
    expect(sesion[linea - 1], `TdSession.java:${linea} cambió de sitio`).toContain(marcador);
    expect(cuerpo(metodo), `la frase de ${linea} no está en ${metodo}`).toContain(frase(sesion, linea));
  });

  it('dentro de cada método las negativas caen en el orden del puente', () => {
    for (const [metodo, filas] of [['loginRegister', [554, 556]], ['loginRecoveryReset', [570, 571, 572]]] as [string, number[]][]) {
      const texto = cuerpo(metodo);
      let anterior = -1;
      for (const linea of filas) {
        const posicion = texto.indexOf(frase(sesion, linea));
        expect(posicion, `${metodo} se adelanta a la negativa de ${linea}`).toBeGreaterThan(anterior);
        anterior = posicion;
      }
    }
  });

  it('el nombre y el apellido se cortan donde los corta el puente', () => {
    expect(sesion[555]).toContain('first.length() > 64 || last.length() > 64');
    expect(despacho).toContain("authText(params, 'firstName', 64)");
    expect(despacho).toContain("authText(params, 'lastName', 64)");
    expect(despacho).toContain("authText(params, 'code', 64)");
    expect(despacho).toContain("authText(params, 'password', 256)");
    expect(despacho).toContain("authText(params, 'hint', 64)");
  });

  it('el aviso del reenvío es la nota que el puente deja en pantalla', () => {
    expect(sesion[580]).toContain('notice = "Código reenviado."');
    expect(mapa).toContain(`this.store.setNotice('${frase(sesion, 581)}')`);
  });
});

describe('ronda CZ · las cuatro órdenes existen y salen por el rpc', () => {
  it.each(ORDENES)('«%s» tiene un brazo en el despacho y llama a %s', (nombre, metodo, linea) => {
    expect(puente[linea - 1], `NativeBridge.java:${linea} cambió de sitio`).toContain(`case "${nombre}":`);
    una(`case '${nombre}':`, despacho, nombre);
    expect(despacho).toContain(`case '${nombre}': await session.${metodo}(`);
    expect(despacho).toContain('return session.stateSnapshot();');
  });

  it('los cuatro nombres están declarados en la lista del transporte y en ningún otro', () => {
    const lista = despacho.slice(indiceDe(despacho, 'export const WEB_METHODS'), indiceDe(despacho, '] as const', 0, 'cierre'));
    for (const [nombre] of ORDENES) {
      expect(lista, `${nombre} no está en WEB_METHODS`).toContain(`'${nombre}'`);
      expect(despacho.slice(indiceDe(despacho, 'export const HOST_ONLY_METHODS')).split('\n')[0], `${nombre} no es de host`)
        .not.toContain(`'${nombre}'`);
      expect(navegador, `${nombre} no es de navegador`).not.toContain(`'${nombre}'`);
    }
  });

  it('ningún nombre crudo de TDLib asoma al navegador', () => {
    for (const funcion of ['registerUser', 'requestAuthenticationPasswordRecovery', 'recoverAuthenticationPassword', 'resendAuthenticationCode']) {
      expect(despacho, `el despacho conoce ${funcion}`).not.toContain(funcion);
      expect(mapa, `la web no escribe ${funcion}`).toContain(`_: '${funcion}'`);
    }
  });

  it('el esquema de TDLib tiene la función con los campos que la web le escribe', () => {
    const escrita: [string, string[]][] = [
      ['registerUser', ['first_name', 'last_name', 'disable_notification']],
      ['requestAuthenticationPasswordRecovery', []],
      ['recoverAuthenticationPassword', ['recovery_code', 'new_password', 'new_hint']],
      ['resendAuthenticationCode', []],
    ];
    for (const [funcion, campos] of escrita) {
      const bloque = new RegExp(`export type ${funcion} = \\{([\\s\\S]*?)\\n  \\}`).exec(esquema)?.[1] ?? '';
      expect(bloque, `${funcion} no está en el esquema`).not.toBe('');
      expect(bloque).toContain(`readonly _: '${funcion}',`);
      for (const campo of campos) {
        expect(bloque, `${funcion}.${campo}`).toContain(`readonly ${campo}?:`);
        expect(mapa, `la web no escribe ${campo}`).toContain(`${campo}:`);
      }
    }
  });

  it('el reenvío no manda motivo, porque el puente manda null', () => {
    expect(sesion[580]).toContain('new TdApi.ResendAuthenticationCode(null)');
    expect(cuerpo('loginResend')).toContain("{ _: 'resendAuthenticationCode' }");
  });
});

describe('ronda CZ · el paso trae lo que la pantalla necesita', () => {
  it('el paso de registro existe en el protocolo y el mapa lo nombra igual que la ficha', () => {
    expect(ficha[17]).toContain('AuthorizationStateWaitRegistration?"registration"');
    expect(protocolo).toContain("| 'registration'");
    expect(mapa).toContain("case 'authorizationStateWaitRegistration'");
    expect(mapa).toContain("step: 'registration'");
  });

  it.each([
    ['authHint', 'password.passwordHint'],
    ['authRecoveryAvailable', '.put("authRecoveryAvailable",password.hasRecoveryEmailAddress)'],
    ['authRecoveryPattern', 'password.recoveryEmailAddressPattern'],
    ['authTerms', 'data.put("authTerms",limit(terms.text.text,4000))'],
    ['authMinAge', 'data.put("authMinAge",terms.minUserAge)'],
  ])('«%s» sale del java, pasa por la caja y llega al estado', (campo, aguja) => {
    const linea = campo === 'authTerms' || campo === 'authMinAge' ? ficha[22] : ficha[21];
    expect(linea, `${campo} cambió de línea en la ficha`).toContain(aguja);
    expect(estado, `el estado no publica ${campo}`).toContain(`${campo}?:`);
    expect(contrato, `el contrato no declara ${campo}`).toContain(`${campo}?:`);
    expect(pantalla, `la pantalla no lee ${campo}`).toContain(`state.${campo}`);
  });

  it('la caja guarda el bloque entero, no campo a campo', () => {
    expect(caja).toContain('this.authExtras = extras');
    expect(estado).toContain('...(input.authExtras ?? {})');
    expect(estado).toContain("Pick<WebState, 'authHint'");
    for (const [del, al] of [['passwordHint', 'authHint'], ['recoveryAvailable', 'authRecoveryAvailable'], ['recoveryPattern', 'authRecoveryPattern'], ['terms', 'authTerms'], ['minAge', 'authMinAge']]) {
      expect(mapa, `${del} no viaja hacia ${al}`).toContain(`event.auth.${del} === undefined ? {} : { ${al}:`);
    }
    una('this.authExtras =', caja, 'el depósito de los campos del paso');
  });

  it('los dos topes de la ficha son los del mapa', () => {
    expect(ficha[22]).toContain('limit(terms.text.text,4000)');
    expect(mapa).toContain('raw.length > 4000');
    expect(mapa).toContain("Math.max(0, Math.trunc(Number(terms.min_user_age)))");
  });

  it('la pantalla invoca cada orden por su nombre web y solo una vez', () => {
    for (const [nombre] of ORDENES) una(`run('${nombre}'`, pantalla, nombre);
    expect(pantalla).toContain("{!desktop&&(state.auth==='code'||state.auth==='emailCode')&&<button");
  });

  it('el correo sigue sin brazo, el QR lo trajo la ronda EF y la compra de Premium sigue sin él', () => {
    expect(mapa).toContain("case 'authorizationStateWaitEmailAddress'");
    expect(mapa).toContain("case 'authorizationStateWaitEmailCode'");
    expect(despacho).toContain("case 'authenticate.qr': await session.loginQr(); return session.stateSnapshot();");
    expect(pantalla).toContain('{canQr&&!desktop&&<button');
    for (const [nombre] of ORDENES) expect(despacho).toContain(`case '${nombre}':`);
  });
});

describe('ronda CZ · la cuenta de la ronda', () => {
  it('el borde anuncia tantos métodos como brazos hay', () => {
    const declara = Number(/const TG_METODOS = (\d+);/.exec(borde)?.[1]);
    const lista = despacho.slice(indiceDe(despacho, 'export const WEB_METHODS'), indiceDe(despacho, '] as const', 0, 'cierre'));
    expect(declara).toBe([...lista.matchAll(/'([^']+)'/g)].length);
    expect(declara).toBeGreaterThanOrEqual(282);
  });

  it('cada número citado señala hoy la línea que afirma', () => {
    const anclas: Record<string, string> = {
      'TdSession.java:552': 'void register(String firstName, String lastName) {',
      'TdSession.java:554': 'if (!(authorization instanceof TdApi.AuthorizationStateWaitRegistration))',
      'TdSession.java:556': 'if (first.isEmpty() || first.length() > 64 || last.length() > 64)',
      'TdSession.java:558': 'new TdApi.RegisterUser(first, last, false)',
      'TdSession.java:561': 'void requestPasswordRecovery() {',
      'TdSession.java:563': 'instanceof TdApi.AuthorizationStateWaitPassword',
      'TdSession.java:565': 'new TdApi.RequestAuthenticationPasswordRecovery()',
      'TdSession.java:568': 'void resetPassword(String code, String password, String hint) {',
      'TdSession.java:571': 'if (code == null || code.trim().isEmpty())',
      'TdSession.java:572': 'if (password == null || password.isEmpty())',
      'TdSession.java:574': 'new TdApi.RecoverAuthenticationPassword(',
      'TdSession.java:577': 'void resendAuthenticationCode() {',
      'TdSession.java:579': 'TdApi.AuthorizationStateWaitCode',
      'TdSession.java:581': 'notice = "Código reenviado."',
      'NativeSnapshot.java:22': '.put("authRecoveryAvailable",password.hasRecoveryEmailAddress)',
      'NativeSnapshot.java:23': 'data.put("authMinAge",terms.minUserAge)',
      'NativeBridge.java:529': 'case "auth.register":',
      'NativeBridge.java:530': 'case "auth.recover.request":',
      'NativeBridge.java:531': 'case "auth.recover.reset":',
      'NativeBridge.java:532': 'case "auth.resend":',
      // Las cuatro agujas de `auth` cuelgan de la línea en que empiezan, y esa línea se corre cada vez que
      // `WEB_METHODS` gana una fila (ronda CZ: 115 · DA: 116 · DB: 117; DI creció dentro de la misma fila y no corrió
      // nada; DL añadió `retry` y `error.clear`, dos más, y el bloque bajó a 133). Si una ronda nueva parte la lista,
      // no es un fallo de portón: hay que volver a contar y traer el bloque.
      'rpc.ts:147': "case 'auth.register':",
      'rpc.ts:148': "case 'auth.recover.request':",
      'rpc.ts:149': "case 'auth.recover.reset':",
      'rpc.ts:150': "case 'auth.resend':",
      'tdlib.ts:1973': "_: 'registerUser'",
      'tdlib.ts:1982': "_: 'requestAuthenticationPasswordRecovery'",
      'tdlib.ts:1990': "_: 'recoverAuthenticationPassword'",
      'tdlib.ts:1999': "_: 'resendAuthenticationCode'",
      'App.tsx:1609': "void run('auth.recover.request')",
      'App.tsx:1610': "run('auth.recover.reset',{code:recoverCode,password:newPassword,hint})",
      'App.tsx:1611': "state.auth==='registration'?<form",
    };
    const lineaDe = (file: string, at: number): string => {
      const fuente = file === 'TdSession.java' || file === 'NativeSnapshot.java' || file === 'NativeBridge.java'
        ? file === 'TdSession.java' ? sesion : file === 'NativeSnapshot.java' ? ficha : puente
        : file === 'rpc.ts' ? rows('../../api/src/telegram/rpc.ts')
          : file === 'tdlib.ts' ? rows('../../api/src/telegram/tdlib.ts')
            : rows('./App.tsx');
      const fila = fuente[at - 1];
      if (fila === undefined) throw new Error(`Falta la línea ${at} de ${file}`);
      return fila;
    };
    for (const [cita, aguja] of Object.entries(anclas)) {
      const [file, at] = cita.split(':');
      expect(lineaDe(file, Number(at)), cita).toContain(aguja);
    }
    expect(Object.keys(anclas).length).toBeGreaterThanOrEqual(30);
  });

  it('el mapa web cita el puente en los cuatro sitios nuevos', () => {
    for (const cita of ['TdSession.java:552-559', 'TdSession.java:561-566', 'TdSession.java:568-575', 'TdSession.java:577-582', 'NativeSnapshot.java:22', 'NativeSnapshot.java:23'])
      expect(mapa, `${cita} dejó de citarse`).toContain(cita);
  });
});
