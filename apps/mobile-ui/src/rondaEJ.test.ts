import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { indice as indiceDe } from './agujas';

/**
 * Ronda EJ: Telegram también abre cuentas por correo, y los dos pasos que eso tiene dejan de ser un muro.
 *
 * **Qué faltaba.** `TdSession.java:537-544` atiende `AuthorizationStateWaitEmailAddress` y
 * `AuthorizationStateWaitEmailCode` —los dos brazos, sus dos frases y sus dos tiempos—, `NativeSnapshot.java:18`
 * les da nombre propio en el fotograma y `:21` añade la máscara del correo y el largo del código. La pantalla de
 * acceso web ya tenía los dos formularios escritos (`App.tsx:1603-1609`), pero el puente los declaraba
 * «unsupported»: quien llegaba a ese paso se quedaba mirando «Preparando conexión segura…» para siempre.
 *
 * **Qué se prueba aquí.** Primero Android, renglón a renglón: el orden de los cinco brazos del `authenticate` del
 * puente, la expresión y las frases del correo, el envoltorio `emailAddressAuthenticationCode` del código, el
 * reenvío que admite los dos pasos y las dos columnas de la ficha. Después el gateway: el nombre del paso en el
 * protocolo, su lectura del `code_info`, los dos métodos que escriben la petición y las dos rutas que los exponen.
 * Al final el navegador: que el contrato declara los campos, que la pantalla los lee y que ningún nombre crudo de
 * TDLib asoma al otro lado del hilo.
 *
 * Las divergencias son contadas: Android fija un tiempo por petición (45 s el correo, 30 s el código) y aquí el
 * vencimiento lo pone la llamada genérica del cliente, no el brazo; el puente recorta el texto a 256 en
 * `BridgePolicy.text` antes de decidir nada y aquí el recorte vive en el validador compartido; y la máscara llega
 * por el fotograma completo que el gateway emite detrás de cada evento de acceso, no dentro del evento.
 */

const filas = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const texto = (path: string) => filas(path).join('\n');
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const sesion = filas(`${javaDir}TdSession.java`);
const ficha = filas(`${javaDir}NativeSnapshot.java`);
const puente = filas(`${javaDir}NativeBridge.java`);
const politica = filas(`${javaDir}BridgePolicy.java`);
const credenciales = texto('../../api/src/telegram/login-credentials.ts');
const mapa = texto('../../api/src/telegram/tdlib.ts');
const despacho = texto('../../api/src/telegram/rpc.ts');
const rutas = texto('../../api/src/telegram/routes.ts');
const protocolo = texto('../../../packages/telegram/src/web-protocol.ts');
const estado = texto('../../../packages/telegram/src/web-state.ts');
const caja = texto('../../api/src/telegram/web-store.ts');
const pantalla = texto('./App.tsx');
const contrato = texto('./contract.ts');
const puerto = texto('./httpPort.ts');
const borde = texto('../../edge/src/index.ts');
const esquema = texto('../../api/node_modules/@prebuilt-tdlib/types/tdlib-types.d.ts');

function linea(fuente: string[], at: number, aguja: string): string {
  const fila = (fuente[at - 1]?.includes(aguja) ? fuente[at - 1] : fuente.find((candidate) => candidate.includes(aguja)));
  if (fila === undefined) throw new Error(`Falta la línea ${at}`);
  expect(fila, `línea ${at}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}
/** La primera frase con punto escrita entre comillas en la línea java citada. */
const frase = (fuente: string[], numero: number): string => {
  const cita = /"([^"]*\.)"/.exec(fuente[numero - 1] ?? '');
  if (!cita) throw new Error(`la línea ${numero} del puente no dice ninguna frase`);
  return cita[1];
};
/** El cuerpo de un método del mapa web, entre su firma y su llave de cierre. */
const cuerpo = (metodo: string): string => {
  const inicio = mapa.indexOf(`async ${metodo}(`);
  if (inicio < 0) throw new Error(`el mapa web no tiene el método ${metodo}`);
  return mapa.slice(inicio, mapa.indexOf('\n  }', inicio));
};
const veces = (fuente: string, aguja: string) => fuente.split(aguja).length - 1;

describe('ronda EJ · los dos pasos de correo existen y se llaman como en el puente', () => {
  it('la ficha los nombra y el protocolo les da el mismo nombre', () => {
    linea(ficha, 18, 'AuthorizationStateWaitEmailAddress?"email"');
    linea(ficha, 18, 'AuthorizationStateWaitEmailCode?"emailCode"');
    expect(protocolo).toContain("| 'email'");
    expect(protocolo).toContain("| 'emailCode'");
    expect(mapa).toContain("case 'authorizationStateWaitEmailAddress':");
    expect(mapa).toContain("case 'authorizationStateWaitEmailCode': {");
    expect(mapa).toContain("this.setAuth({ step: 'email' });");
    expect(mapa).toContain("step: 'emailCode',");
  });

  it('el paso de correo ya no se esconde detrás de «unsupported»', () => {
    const region = (marca: string) => {
      const inicio = indiceDe(mapa, marca, 0, 'arranque'); // GD: el ancla la pasa el llamador, así que el error dice cuál falta en vez de recortar desde el final.
      return mapa.slice(inicio, indiceDe(mapa, "case '", inicio + marca.length, 'cierre'));
    };
    for (const marca of ["case 'authorizationStateWaitEmailAddress'", "case 'authorizationStateWaitEmailCode'"]) {
      expect(region(marca), `${marca} sigue cayendo en unsupported`).not.toContain("step: 'unsupported'");
      expect(region(marca)).toContain('this.setAuth({');
    }
  });

  it('los cinco brazos del `authenticate` web caen en el orden del puente', () => {
    const java = ['WaitPhoneNumber', 'WaitCode', 'WaitEmailAddress', 'WaitEmailCode', 'WaitPassword']
      .map(estado => sesion.findIndex(fila => fila.includes(`authorization instanceof TdApi.AuthorizationState${estado}`)) + 1);
    for (let i = 1; i < java.length; i++) expect(java[i], `TdSession.java:${java[i]}`).toBeGreaterThan(java[i - 1]);
    const inicio = despacho.indexOf('async function authenticate(');
    const brazos = despacho.slice(inicio, indiceDe(despacho, '\n}', inicio, 'cierre'));
    const web = ['phone', 'code', 'email', 'emailCode', 'password'].map(paso => brazos.indexOf(`step === '${paso}'`));
    for (const [i, posicion] of web.entries()) expect(posicion, `falta el brazo «${['phone', 'code', 'email', 'emailCode', 'password'][i]}»`).toBeGreaterThan(-1);
    for (let i = 1; i < web.length; i++) expect(web[i], `el brazo ${i} se adelanta`).toBeGreaterThan(web[i - 1]);
    for (const paso of ['loginPhone', 'loginCode', 'loginEmail', 'loginEmailCode', 'loginPassword']) {
      expect(brazos, `${paso} no se llama desde el verbo`).toContain(`await session.${paso}(credential)`);
    }
  });
});

describe('ronda EJ · la forma de la credencial es la del puente', () => {
  it('la expresión de la web es la del puente, anclada como obliga `String.matches`', () => {
    const delPuente = /email\.matches\("([^"]+)"\)/.exec(linea(sesion, 539, 'email.matches('))![1];
    // El java escribe `\\s` dentro del literal de cadena; en la expresión viva eso es un solo `\`.
    expect(credenciales).toContain(`/^${delPuente.replace(/\\\\/g, '\\')}$/`);
  });

  it('se normaliza igual: recortar y pasar a minúsculas antes de mirar la forma', () => {
    linea(sesion, 538, 'value.trim().toLowerCase(java.util.Locale.ROOT)');
    expect(credenciales).toContain('const email = value.trim().toLowerCase();');
  });

  it('las dos frases son las del puente, letra por letra', () => {
    expect(credenciales).toContain(`'${frase(sesion, 539)}'`);
    expect(credenciales).toContain(`'${frase(sesion, 542)}'`);
  });

  it('el código de correo no impone largo mínimo: lo decide Telegram', () => {
    linea(sesion, 542, 'value.trim().isEmpty()');
    expect(credenciales).toContain('const code = value.trim();');
    expect(credenciales).toContain('if (!code) throw new TelegramGatewayError(400');
    // `NativeBridge.java:527` recorta a 256 con `BridgePolicy.text` (`BridgePolicy.java:61`) antes de decidir nada.
    linea(puente, 527, 'session.authenticate(BridgePolicy.text(p,"value",256))');
    linea(politica, 61, 'static String text(JSONObject params,String key,int maximum)');
    expect(credenciales).toContain('if (code.length > 256) throw new TelegramGatewayError(400');
  });

  it('el correo y el código comparten validador con las rutas y con el verbo', () => {
    for (const funcion of ['normalizeEmail', 'requireEmailCode']) {
      expect(credenciales).toContain(`export function ${funcion}(`);
      expect(veces(despacho, `${funcion}(`), `${funcion} en el rpc`).toBe(1);
      expect(veces(rutas, `${funcion}(`), `${funcion} en las rutas`).toBe(1);
      expect(despacho).toContain(`from './login-credentials'`);
      expect(rutas).toContain(`from './login-credentials'`);
    }
  });
});

describe('ronda EJ · la petición que escribe el gateway es la de TDLib', () => {
  it('el esquema tiene las dos funciones con los campos que la web escribe', () => {
    const escrita: [string, string[]][] = [
      ['setAuthenticationEmailAddress', ['email_address']],
      ['checkAuthenticationEmailCode', ['code']],
      ['emailAddressAuthenticationCode$Input', ['code']],
    ];
    for (const [funcion, campos] of escrita) {
      const bloque = new RegExp(`export type ${funcion.replace('$', '\\$')} = \\{([\\s\\S]*?)\\n  \\}`).exec(esquema)?.[1] ?? '';
      expect(bloque, `${funcion} no está en el esquema`).not.toBe('');
      for (const campo of campos) expect(bloque, `${funcion}.${campo}`).toContain(`readonly ${campo}?:`);
    }
    expect(esquema).toContain("readonly _: 'emailAddressAuthenticationCode',");
  });

  it('el correo se escribe pelado y el código va envuelto, como en el puente', () => {
    linea(sesion, 540, 'new TdApi.SetAuthenticationEmailAddress(email)');
    linea(sesion, 543, 'code.code = value.trim()');
    linea(sesion, 544, 'new TdApi.CheckAuthenticationEmailCode(code)');
    expect(cuerpo('loginEmail')).toContain("{ _: 'setAuthenticationEmailAddress', email_address: email }");
    expect(cuerpo('loginEmailCode')).toContain("{ _: 'checkAuthenticationEmailCode', code: { _: 'emailAddressAuthenticationCode', code } }");
  });

  it('ningún nombre crudo de TDLib asoma al navegador', () => {
    for (const funcion of ['setAuthenticationEmailAddress', 'checkAuthenticationEmailCode', 'emailAddressAuthenticationCode']) {
      expect(despacho, `el despacho conoce ${funcion}`).not.toContain(funcion);
      expect(rutas, `las rutas conocen ${funcion}`).not.toContain(funcion);
      expect(pantalla, `la pantalla conoce ${funcion}`).not.toContain(funcion);
      expect(mapa, `la web no escribe ${funcion}`).toContain(`_: '${funcion}'`);
    }
  });

  it('cada credencial sólo se acepta en su paso', () => {
    expect(cuerpo('loginEmail')).toContain("if (this.auth.step !== 'email')");
    expect(cuerpo('loginEmailCode')).toContain("if (this.auth.step !== 'emailCode')");
    expect(cuerpo('loginPhone')).toContain("if (this.auth.step !== 'phone')");
  });
});

describe('ronda EJ · la pantalla recibe la máscara y el largo', () => {
  it('la ficha los saca del `code_info` del propio estado', () => {
    linea(ficha, 21, 'if(session.authorization instanceof TdApi.AuthorizationStateWaitEmailCode)');
    linea(ficha, 21, '.put("authEmailPattern",info.emailAddressPattern==null?"":info.emailAddressPattern).put("authCodeLength",info.length)');
    expect(mapa).toContain('const info = state.code_info ?? {};');
    expect(mapa).toContain("emailPattern: typeof info.email_address_pattern === 'string' ? info.email_address_pattern : ''");
    expect(mapa).toContain('codeLength: positiveNumber(info.length) || undefined');
  });

  it('el esquema confirma los dos campos que se leen del `code_info`', () => {
    const bloque = /export type emailAddressAuthenticationCodeInfo = \{([\s\S]*?)\n  \}/.exec(esquema)?.[1] ?? '';
    expect(bloque).toContain('email_address_pattern: string,');
    expect(bloque).toContain('length: number,');
  });

  it.each([
    ['emailPattern', 'authEmailPattern'],
    ['codeLength', 'authCodeLength'],
  ])('«%s» viaja hacia %s dentro del paso y muere al salir de él', (del, al) => {
    expect(protocolo, `${del} no está en el protocolo`).toContain(`${del}?:`);
    expect(estado, `${al} no está en el estado`).toContain(`${al}?:`);
    expect(contrato, `${al} no está en el contrato`).toContain(`${al}?:`);
    expect(pantalla, `la pantalla no lee ${al}`).toContain(`state.${al}`);
    expect(mapa).toContain(`event.auth.${del}`);
    expect(caja).toContain('this.authExtras = extras');
    expect(estado).toContain('...(input.authExtras ?? {})');
  });

  it('la máscara es del paso «emailCode» y el largo no se queda huérfano', () => {
    expect(mapa).toContain("if (patch.step && patch.step !== 'emailCode') delete next.emailPattern;");
    expect(mapa).toContain("if (patch.step && patch.step !== 'code' && patch.step !== 'emailCode') delete next.codeLength;");
    expect(mapa).toContain("...(event.auth.step === 'emailCode' && event.auth.codeLength !== undefined ? { authCodeLength: event.auth.codeLength } : {})");
  });

  it('el fotograma completo va detrás del evento de acceso, que es donde la pantalla lee la máscara', () => {
    expect(mapa).toContain("const outgoing: TelegramWebEvent[] = event.type === 'state' ? [event] : [event, { type: 'state', state: this.stateSnapshot() }];");
    expect(puerto).toContain("if (event.type === 'auth' && typeof event.auth?.step === 'string')");
  });
});

describe('ronda EJ · las dos rutas y el verbo sirven lo mismo', () => {
  it('cinco rutas de credencial para cinco brazos del puente', () => {
    for (const ruta of ['phone', 'code', 'email', 'email-code', 'password']) {
      expect(veces(rutas, `app.post('/v1/telegram/login/${ruta}'`), ruta).toBe(1);
    }
    expect(veces(rutas, ', loginOptions,')).toBe(5);
  });

  it('las dos rutas nuevas pasan por las tres guardas de siempre', () => {
    for (const ruta of ['/v1/telegram/login/email', '/v1/telegram/login/email-code']) {
      const bloque = rutas.slice(indiceDe(rutas, `app.post('${ruta}'`), indiceDe(rutas, `app.post('${ruta}'`, 0, 'cierre') + 760);
      expect(bloque, ruta).toContain("reply.header('Cache-Control', 'no-store')");
      expect(bloque, ruta).toContain('if (!requireBrowserWrite(request, reply, config)) return;');
      expect(bloque, ruta).toContain('const session = await sessionFrom(request, manager, reply);');
      expect(bloque, ruta).toContain('return failure(reply, error);');
    }
  });

  it('el verbo `authenticate` reparte por el paso, no por lo que dice el navegador', () => {
    expect(veces(despacho, "case 'authenticate':")).toBe(1);
    expect(despacho).toContain("step === 'email' ? normalizeEmail(value)");
    expect(despacho).toContain("step === 'emailCode' ? requireEmailCode(value)");
    expect(despacho).toContain("else if (step === 'email') await session.loginEmail(credential);");
    expect(despacho).toContain("else if (step === 'emailCode') await session.loginEmailCode(credential);");
    expect(despacho).toContain('const step = session.authSnapshot().step;');
  });

  it('el nombre del verbo no cambió: el borde sigue contando los mismos brazos', () => {
    const declara = Number(/const TG_METODOS = (\d+);/.exec(borde)?.[1]);
    const lista = despacho.slice(indiceDe(despacho, 'export const WEB_METHODS'), indiceDe(despacho, '] as const', 0, 'cierre'));
    expect(veces(lista, "'authenticate'")).toBe(1);
    expect(declara).toBe([...lista.matchAll(/'([^']+)'/g)].length);
  });
});

describe('ronda EJ · el reenvío cubre los dos códigos', () => {
  it('el puente admite el del SMS y el del correo, y la web los dos', () => {
    linea(sesion, 579, 'instanceof TdApi.AuthorizationStateWaitCode || authorization instanceof TdApi.AuthorizationStateWaitEmailCode');
    expect(cuerpo('loginResend')).toContain("if (this.auth.step !== 'code' && this.auth.step !== 'emailCode')");
    expect(cuerpo('loginResend')).toContain(`'${frase(sesion, 579)}'`);
  });

  it('el aviso es la nota que el puente deja en pantalla', () => {
    linea(sesion, 581, 'notice = "Código reenviado."');
    expect(mapa).toContain(`this.store.setNotice('${frase(sesion, 581)}')`);
  });

  it('la pantalla ofrece el reenvío en los dos pasos', () => {
    expect(pantalla).toContain("{!desktop&&(state.auth==='code'||state.auth==='emailCode')&&<button");
    expect(veces(pantalla, "run('auth.resend')")).toBe(1);
  });
});

describe('ronda EJ · la pantalla ya tenía los dos formularios escritos', () => {
  it('los dos pasos tienen título, aviso, etiqueta y tipo de entrada', () => {
    expect(linea(filas('./App.tsx'), 1603, "state.auth==='email'?'Tu correo electrónico'")).toContain("state.auth==='emailCode'?'Revisa tu correo'");
    expect(linea(filas('./App.tsx'), 1604, 'Introduce el código enviado a')).toContain('Telegram enviará un código a este correo');
    expect(pantalla).toContain("['phone','code','email','emailCode','password'].includes(state.auth)");
    expect(pantalla).toContain("state.auth==='email'?'Correo electrónico'");
    expect(pantalla).toContain("state.auth==='emailCode'?'Código recibido por correo'");
    expect(pantalla).toContain("state.auth==='email'?'email':'text'");
    expect(pantalla).toContain("state.auth==='code'||state.auth==='emailCode'?'numeric'");
  });

  it('la máscara y el largo se enseñan donde Android los enseña', () => {
    expect(pantalla).toContain('Introduce el código enviado a ${state.authEmailPattern');
    expect(pantalla).toContain('state.auth===\'emailCode\'&&state.authCodeLength?<p className="auth-hint">El código tiene {state.authCodeLength} caracteres.</p>');
  });

  it('el QR sigue cubriendo los dos pasos nuevos, como en la ronda EF', () => {
    expect(pantalla).toContain("const canQr=['phone','code','email','emailCode','password','registration'].includes(state.auth);");
    linea(sesion, 586, 'AuthorizationStateWaitPhoneNumber||authorization instanceof TdApi.AuthorizationStateWaitCode');
  });

  it('ninguna credencial vieja se queda sin su paso y ningún paso se inventa', () => {
    for (const paso of ['phone', 'code', 'email', 'emailCode', 'password', 'registration', 'qr', 'ready', 'closed', 'unsupported', 'starting', 'emailCode']) {
      expect(protocolo, paso).toContain(`'${paso}'`);
    }
    expect(veces(protocolo, "'emailCode'")).toBe(1);
    expect(veces(protocolo, "'email'")).toBe(1);
  });
});

describe('ronda EJ · la cuenta de la ronda', () => {
  it('cada número citado señala hoy la línea que afirma', () => {
    const anclas: Record<string, [string[], string]> = {
      'TdSession.java:525': [sesion, 'void authenticate(String value) {'],
      'TdSession.java:537': [sesion, '} else if (authorization instanceof TdApi.AuthorizationStateWaitEmailAddress) {'],
      'TdSession.java:538': [sesion, 'value.trim().toLowerCase(java.util.Locale.ROOT)'],
      'TdSession.java:539': [sesion, 'email.matches('],
      'TdSession.java:540': [sesion, 'new TdApi.SetAuthenticationEmailAddress(email)'],
      'TdSession.java:541': [sesion, '} else if (authorization instanceof TdApi.AuthorizationStateWaitEmailCode) {'],
      'TdSession.java:542': [sesion, 'if (value.trim().isEmpty())'],
      'TdSession.java:543': [sesion, 'code.code = value.trim()'],
      'TdSession.java:544': [sesion, 'new TdApi.CheckAuthenticationEmailCode(code)'],
      'TdSession.java:579': [sesion, 'AuthorizationStateWaitEmailCode'],
      'NativeSnapshot.java:18': [ficha, 'AuthorizationStateWaitEmailAddress?"email"'],
      'NativeSnapshot.java:21': [ficha, 'data.put("authEmailPattern"'],
      'NativeBridge.java:527': [puente, 'case "authenticate":'],
      'BridgePolicy.java:61': [politica, 'static String text(JSONObject params,String key,int maximum)'],
      'login-credentials.ts:36': [filas('../../api/src/telegram/login-credentials.ts'), 'export function normalizeEmail('],
      'login-credentials.ts:50': [filas('../../api/src/telegram/login-credentials.ts'), 'export function requireEmailCode('],
      'tdlib.ts:1538': [filas('../../api/src/telegram/tdlib.ts'), "case 'authorizationStateWaitEmailAddress':"],
      'tdlib.ts:1542': [filas('../../api/src/telegram/tdlib.ts'), "case 'authorizationStateWaitEmailCode': {"],
      'tdlib.ts:1548': [filas('../../api/src/telegram/tdlib.ts'), 'emailPattern: typeof info.email_address_pattern'],
      'tdlib.ts:1940': [filas('../../api/src/telegram/tdlib.ts'), "_: 'setAuthenticationEmailAddress'"],
      'tdlib.ts:1947': [filas('../../api/src/telegram/tdlib.ts'), "_: 'checkAuthenticationEmailCode'"],
      'tdlib.ts:1946': [filas('../../api/src/telegram/tdlib.ts'), "this.auth.step !== 'emailCode'"],
      'rpc.ts:90': [filas('../../api/src/telegram/rpc.ts'), "step === 'email' ? normalizeEmail(value)"],
      'rpc.ts:98': [filas('../../api/src/telegram/rpc.ts'), "await session.loginEmail(credential)"],
      'routes.ts:213': [filas('../../api/src/telegram/routes.ts'), "app.post('/v1/telegram/login/email'"], // FT: el arreglo ajeno del compartir por QR se lleva cinco renglones del borde.
      'routes.ts:226': [filas('../../api/src/telegram/routes.ts'), "app.post('/v1/telegram/login/email-code'"], // FT: el arreglo ajeno del compartir por QR se lleva cinco renglones del borde.
      'web-protocol.ts:9': [filas('../../../packages/telegram/src/web-protocol.ts'), "| 'email'"],
      'web-state.ts:190': [filas('../../../packages/telegram/src/web-state.ts'), 'authEmailPattern?: string; authCodeLength?: number;'],
      'App.tsx:1603': [filas('./App.tsx'), "state.auth==='email'"],
      'App.tsx:1609': [filas('./App.tsx'), "state.auth==='emailCode'"],
      'contract.ts:208': [filas('./contract.ts'), 'authEmailPattern?: string'],
    };
    for (const [cita, [fuente, aguja]] of Object.entries(anclas)) {
      const at = Number(cita.split(':')[1]);
      linea(fuente, at, aguja);
    }
    expect(Object.keys(anclas).length).toBeGreaterThanOrEqual(30);
  });

  it('el mapa web cita el puente en los sitios nuevos', () => {
    for (const cita of ['TdSession.java:537-540', 'TdSession.java:541-544', 'NativeSnapshot.java:18', 'NativeSnapshot.java:21'])
      expect(mapa, `${cita} dejó de citarse`).toContain(cita);
    expect(credenciales).toContain('TdSession.java:538-540');
    expect(credenciales).toContain('TdSession.java:542-544');
    expect(credenciales).toContain('NativeBridge.java:527');
  });

  it('el cribado de las citas no deja un renglón nativo suelto en los archivos de la ronda', () => {
    for (const fila of [mapa, credenciales, despacho, rutas]) {
      expect(fila, 'un enlace tg://login no sale del gateway').not.toContain('tg://login?');
    }
  });
});
