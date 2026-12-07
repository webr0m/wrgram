import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Ronda DT: cambiar el número deja de ser exclusivo del teléfono.
 *
 * **Qué faltaba.** `NativeBridge.java:566-568` despacho los tres nombres y `:1361-1377` los atiende con la sesión ya
 * abierta; la pantalla existe desde la ronda A02 (`PhoneChangeSettings.tsx`, con sus cuatro reglas en `phoneChange.ts`)
 * y el andamio de diseño también (`preview.ts:1884-1886`). Lo que no existía era el brazo: en la web los tres nombres
 * caían en el «no está disponible en el cliente web» de siempre, así que el panel se abría, pedía el número y moría en
 * el primer `run`. Medido antes de la ronda: los tres estaban entre los cuarenta y un nombres declarados sin brazo.
 *
 * **Qué se prueba aquí.** Que los tres casos caen sobre sus líneas del despacho y las tres guardas sobre las suyas del
 * puente, en el orden del puente —cuenta, forma del campo, regla del dominio—, porque cambiar el orden cambia la frase
 * que lee la persona; que las cuatro negativas son literalmente las de Android, incluida la del `catch` que aquí no
 * tiene de qué salir; que las nueve frases del medio, los seis medios que dicen cuánto mide el código y los cinco que
 * traen qué buscar son los mismos en los dos lados y en el mismo orden; que el `32` de `BridgePolicy.text` es el techo
 * de los dos campos; y que la proyección tiene las seis claves que la pantalla tipa en `contract.ts:221` y ningún
 * secreto más: el código se lee, viaja a TDLib y se olvida.
 *
 * **Lo que no viaja.** El segundo argumento de `SendPhoneNumberCode` (`:1366`), que en java es
 * `PhoneNumberAuthenticationSettings` y llega `null` (`TdApi.java:148652`): en JSON no se escribe. La frase
 * «No se pudo leer el estado del código.» (`:1379`) envuelve allí un `JSONObject.put`; aquí la proyección arma objetos
 * de JavaScript, no hay construcción que romper y la constante queda sin rama. `authenticationCodeTypeFirebaseIos`,
 * que la schema conoce y `PhoneChange.describe` no nombra, sigue cayendo en «otro medio»: corregirlo aquí sería
 * prometer una lectura que el archivo de Android no hace. Y los `requireAccount()`/`schedule()` del puente, que en la
 * web son el `requireReady()` previo al despacho y el estado que ya llega por el stream.
 */

const rows = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const text = (path: string) => rows(path).join('\n');
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const puente = rows(`${javaDir}NativeBridge.java`);
const cambio = rows(`${javaDir}PhoneChange.java`);
const seguridad = rows(`${javaDir}AccountSafetyPolicy.java`);
const politica = rows(`${javaDir}BridgePolicy.java`);
const schemaFilas = rows('../../mobile/android/tdlib/vendor/java/org/drinkless/tdlib/TdApi.java');
const schema = schemaFilas.join('\n');
const agenda = rows('../../api/src/telegram/rpc.ts');
const operaciones = rows('../../api/src/telegram/web-operations.ts');
const telefono = rows('../../api/src/telegram/web-phone.ts');
const seguridadWeb = text('../../api/src/telegram/web-account-safety.ts');
const borde = rows('../../edge/src/index.ts');
const navegador = text('./web-browser.ts');
const pantalla = rows('./PhoneChangeSettings.tsx');
const modelo = rows('./phoneChange.ts');
const contrato = rows('./contract.ts');
const andamio = rows('./preview.ts');
const cables = rows('./citasNativas.test.ts');

/** Leo la línea citada, para que un número suelto no valga como prueba. */
function linea(filas: string[], at: number, aguja: string): string {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  if (fila === undefined) throw new Error(`Falta la línea ${at}`);
  expect(fila, `línea ${at}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}

const snake = (nombre: string) => nombre.replace(/[A-Z]/g, letra => `_${letra.toLowerCase()}`);

describe('las tres, sobre sus filas del puente', () => {
  it('los tres casos del despacho caen sobre su línea y están declarados', () => {
    linea(puente, 566, 'case "account.phone.change":phoneNumberChange(p,a);break;');
    linea(puente, 567, 'case "account.phone.check":phoneNumberCheck(p,a);break;');
    linea(puente, 568, 'case "account.phone.resend":phoneNumberResend(p,a);break;');
    linea(politica, 57, 'METHODS.addAll(Arrays.asList("account.phone.change","account.phone.check","account.phone.resend"));');
    linea(cables, 75, "566: ['account.phone.change'],");
    linea(cables, 76, "568: ['account.phone.resend'],");
  });

  it('el orden de guardas es el del puente: cuenta, forma del campo, regla del dominio', () => {
    linea(puente, 1362, 'requireAccount();');
    linea(puente, 1363, 'AccountSafetyPolicy.owner(params,session.selfId);');
    linea(puente, 1364, 'BridgePolicy.text(params,"phone",32)');
    linea(puente, 1369, 'requireAccount();');
    linea(puente, 1370, 'AccountSafetyPolicy.owner(params,session.selfId);');
    linea(puente, 1371, 'AccountSafetyPolicy.phoneCode(params)');
    linea(puente, 1375, 'AccountSafetyPolicy.owner(params,session.selfId);');
    linea(puente, 1376, 'PhoneChange.resendReason(params.optBoolean("verificationFailed"))');
    linea(seguridad, 10, 'static void owner(JSONObject params,long selfId) {');
    linea(telefono, 96, 'export function phoneField(value: unknown): string | null {');
    linea(operaciones, 4169, 'ownerGuard(context, params);');
    linea(operaciones, 4170, 'const phone = phoneField(params.phone);');
    linea(operaciones, 4169, 'ownerGuard(context, params);');
    linea(operaciones, 4178, 'phoneCodeField(params.code)');
    linea(operaciones, 4169, 'ownerGuard(context, params);');
  });

  it('las cuatro negativas son las de Android, palabra por palabra', () => {
    linea(puente, 1365, 'answer.fail("Escribe el número nuevo en formato internacional, con el signo + al principio.")');
    linea(telefono, 36, "export const PHONE_SHAPE = 'Escribe el número nuevo en formato internacional, con el signo + al principio.';");
    linea(seguridad, 32, 'throw new IllegalArgumentException("Escribe el código que llegó a tu teléfono.");');
    linea(telefono, 38, "export const PHONE_CODE = 'Escribe el código que llegó a tu teléfono.';");
    linea(puente, 1379, 'answer.fail("No se pudo leer el estado del código.")');
    linea(telefono, 40, "export const PHONE_INFO_UNREADABLE = 'No se pudo leer el estado del código.';");
    // La tercera es la del `owner` compartido con el correo de recuperación: la misma frase, el mismo constant.
    linea(seguridad, 11, 'throw new IllegalArgumentException("La cuenta cambió. Vuelve a abrir este ajuste.");');
    linea(rows('../../api/src/telegram/web-account-safety.ts'), 23, "export const SAFETY_ACCOUNT = 'La cuenta cambió. Vuelve a abrir este ajuste.';");
    linea(operaciones, 1220, 'invalid(SAFETY_ACCOUNT);');
  });

  it('los tres consultan TDLib con lo que construye el puente', () => {
    linea(puente, 1366, 'perform(new TdApi.SendPhoneNumberCode(phone,null,new TdApi.PhoneNumberCodeTypeChange()),answer,info->codeInfoAnswer(info,answer));');
    linea(puente, 1371, 'perform(new TdApi.CheckPhoneNumberCode(AccountSafetyPolicy.phoneCode(params)),answer,ok->answer.ok(object("verified",true)));');
    linea(puente, 1376, 'perform(new TdApi.ResendPhoneNumberCode(PhoneChange.resendReason(params.optBoolean("verificationFailed"))),answer,info->codeInfoAnswer(info,answer));');
    linea(telefono, 162, "return { _: 'sendPhoneNumberCode', phone_number: phone, type: { _: 'phoneNumberCodeTypeChange' } };");
    linea(telefono, 167, "return { _: 'checkPhoneNumberCode', code };");
    linea(telefono, 172, "return { _: 'resendPhoneNumberCode', reason: resendReason(verificationFailed) };");
    // Y las cinco clases que el puente nombra existen donde el puente dice.
    linea(schemaFilas, 3380, 'public static class AuthenticationCodeInfo extends Object {');
    linea(schemaFilas, 63859, 'public static class PhoneNumberCodeTypeChange extends PhoneNumberCodeType {');
    linea(schemaFilas, 112596, 'public static class CheckPhoneNumberCode extends Function<Ok> {');
    linea(schemaFilas, 144644, 'public static class ResendPhoneNumberCode extends Function<AuthenticationCodeInfo> {');
    linea(schemaFilas, 148644, 'public static class SendPhoneNumberCode extends Function<AuthenticationCodeInfo> {');
    // El `settings` del constructor java no viaja: la schema lo declara «pass null to use default settings».
    expect(schema).toContain('public PhoneNumberAuthenticationSettings settings;');
  });

  it('los dos motivos del reenvío son los dos de la schema', () => {
    linea(cambio, 69, 'static TdApi.ResendCodeReason resendReason(boolean verificationFailed) {');
    linea(cambio, 70, 'return verificationFailed ? new TdApi.ResendCodeReasonVerificationFailed() : new TdApi.ResendCodeReasonUserRequest();');
    linea(telefono, 136, "return { _: verificationFailed ? 'resendCodeReasonVerificationFailed' : 'resendCodeReasonUserRequest' };");
    expect(schema).toContain('public static class ResendCodeReasonUserRequest extends ResendCodeReason {');
    expect(schema).toContain('public static class ResendCodeReasonVerificationFailed extends ResendCodeReason {');
  });
});

describe('la medida de los dos campos', () => {
  it('el patrón internacional es el mismo, con los dos anclajes escritos', () => {
    linea(cambio, 17, 'private static final String INTERNATIONAL = "\\\\+[1-9][0-9]{6,14}";');
    linea(telefono, 33, 'export const PHONE_INTERNATIONAL = /^\\+[1-9][0-9]{6,14}$/;');
    // Java ancla solo con `matches`; en JavaScript hay que escribir los dos cabos, como hace `EMAIL_SHAPE`.
    expect(seguridadWeb).toContain('export const EMAIL_SHAPE');
    linea(cambio, 24, 'String value = raw.replaceAll("[\\\\s()-]", "");');
    linea(telefono, 87, 'const value = raw.replace(/[\\s()-]/g, \'\');');
    linea(andamio, 1766, 'const PHONE_INTERNATIONAL = /^\\+[1-9][0-9]{6,14}$/;');
  });

  it('los dos topes de treinta y dos salen del mismo `BridgePolicy.text`', () => {
    linea(politica, 61, 'static String text(JSONObject params,String key,int maximum){Object value=params.opt(key);if(!(value instanceof String)||((String)value).length()>maximum)throw new IllegalArgumentException("Invalid text");return (String)value;}');
    linea(puente, 1364, 'String phone=PhoneChange.number(BridgePolicy.text(params,"phone",32));');
    linea(seguridad, 30, 'static String phoneCode(JSONObject params) {');
    linea(seguridad, 31, 'String code=BridgePolicy.text(params,"code",32).trim();');
    linea(telefono, 42, 'export const PHONE_MAX = 32;');
    linea(telefono, 43, 'export const PHONE_CODE_MAX = 32;');
    linea(telefono, 97, 'if (typeof value !== \'string\' || value.length > PHONE_MAX) refuse();');
    linea(telefono, 107, 'if (typeof value !== \'string\' || value.length > PHONE_CODE_MAX) refuse(PHONE_CODE);');
  });

  it('el código vacío niega con su frase y la forma torcida, con la genérica del puente', () => {
    // `BridgePolicy.text` no tiene frase en español para la forma: «Invalid text» la traduce el `refuse()` de abajo.
    linea(telefono, 79, "function refuse(message = 'Los parámetros de la operación no son válidos.'): never {");
    linea(telefono, 109, 'if (!code) refuse(PHONE_CODE);');
    linea(operaciones, 4171, 'if (!phone) invalid(PHONE_SHAPE);');
  });
});

describe('el `AuthenticationCodeInfo`, campo por campo', () => {
  it('las nueve frases del medio, en el orden en que el puente las prueba', () => {
    for (let i = 0; i < 9; i += 1) {
      const java = cambio[29 + i] ?? '';
      const medio = java.match(/AuthenticationCodeType(\w+)\) return "(.+)";/);
      expect(medio, `PhoneChange.java:30-38, rama ${i + 1}`).not.toBeNull();
      const [, tipo, frase] = medio as RegExpMatchArray;
      linea(telefono, 47 + i, `['authenticationCodeType${tipo}', '${frase}'],`);
    }
    linea(cambio, 39, 'return "otro medio";');
    linea(telefono, 58, "export const CODE_TYPE_FALLBACK = 'otro medio';");
    // Lo que la schema conoce y el puente no nombra, a la genérica: `firebaseIos` es el caso que la web copia tal cual.
    expect(schema).toContain('public static class AuthenticationCodeTypeFirebaseIos extends AuthenticationCodeType {');
    expect(cambio.slice(28, 41).join(' ')).not.toContain('FirebaseIos');
  });

  it('los seis medios que dicen cuántos caracteres tiene el código', () => {
    for (let i = 0; i < 6; i += 1) {
      const java = cambio[43 + i] ?? '';
      const medio = java.match(/instanceof TdApi\.AuthenticationCodeType(\w+)\) return \(\(TdApi\.AuthenticationCodeType\w+\) type\)\.length;/);
      expect(medio, `PhoneChange.java:44-49`).not.toBeNull();
      const nombre = (medio as RegExpMatchArray)[1];
      expect(telefono.slice(61, 64).join(' '), `el medio ${nombre} está en CODE_LENGTH_TYPES`).toContain(`'authenticationCodeType${nombre}'`);
      expect(schema, `la schema declara length en ${nombre}`).toContain('public int length;');
    }
    linea(cambio, 50, 'return 0;');
    linea(telefono, 120, "return type && MIDEN.has(type._) ? Number(type.length) || 0 : 0;");
  });

  it('los cinco que traen qué buscar, con su campo y su nombre de JSON', () => {
    const campos = ['pattern', 'phoneNumberPrefix', 'url', 'firstWord', 'firstLetter'];
    campos.forEach((campo, i) => {
      const java = cambio[54 + i] ?? '';
      const medio = java.match(/instanceof TdApi\.AuthenticationCodeType(\w+)\) return text\(\(\(TdApi\.AuthenticationCodeType\w+\) type\)\.(\w+)\);/);
      expect(medio, `PhoneChange.java:55-59`).not.toBeNull();
      const [, tipo, nombre] = medio as RegExpMatchArray;
      expect(nombre).toBe(campo);
      linea(telefono, 68 + i, `['authenticationCodeType${tipo}', '${snake(nombre)}'],`);
      // En la schema el campo se escribe en camelCase; en JSON de TDLib llega en snake_case.
      expect(schema, `TdApi declara ${nombre}`).toContain(`public String ${nombre};`);
    });
    linea(cambio, 60, 'return "";');
    linea(telefono, 126, "return field ? text(type?.[field]) : '';");
  });

  it('el reenvío solo se promete cuando hay medio siguiente', () => {
    linea(cambio, 64, 'static boolean canResend(TdApi.AuthenticationCodeInfo info) {');
    linea(cambio, 65, 'return info != null && info.nextType != null;');
    linea(telefono, 131, 'return !!info && info.next_type !== undefined && info.next_type !== null;');
    linea(telefono, 149, "next: canResendCode(info) ? describeCodeType(info.next_type) : '',");
  });

  it('las seis claves que la pantalla tipa, ni una más', () => {
    linea(cambio, 74, 'static JSONObject project(TdApi.AuthenticationCodeInfo info) throws Exception {');
    linea(cambio, 76, 'if (info == null) return value;');
    ['"phone"', '"sent"', '"next"', '"length"', '"hint"', '"timeout"'].forEach((clave, i) => {
      linea(cambio, 78 + i, `.put(${clave},`);
      linea(telefono, 147 + i, `    ${clave.slice(1, -1)}:`);
    });
    linea(cambio, 83, 'put("timeout", Math.max(0, info.timeout))');
    linea(telefono, 152, 'timeout: Math.max(0, Number(info.timeout) || 0),');
    linea(contrato, 221, 'export interface PhoneCodeInfo { phone: string; sent: string; next: string; length: number; hint: string; timeout: number }');
    // Ausente el objeto, sale el objeto vacío y decide la pantalla: `project(null)` de `:76`, no una negativa.
    linea(telefono, 145, "if (!info || typeof info !== 'object') return {};");
  });
});

describe('el transporte', () => {
  it('los tres nombres están en la agenda y en el despacho, y en un solo transporte', () => {
    linea(agenda, 16, "'account.phone.change', 'account.phone.check', 'account.phone.resend', 'message.emoji.play', 'storage.settings', 'stars.subscription.cancel', 'stars.subscription.resume', 'stars.subscription.reuse', 'stars.ads.url', 'payments.stars.prepare', 'payments.stars.confirm', 'payments.stars.cancel', 'notifications.status', 'notifications.enable', 'notifications.disable', 'share.import', ] as const;");
    linea(agenda, 511, "case 'account.phone.change': return session.webOperation(method, params);");
    linea(agenda, 512, "case 'account.phone.check': return session.webOperation(method, params);");
    linea(agenda, 513, "case 'account.phone.resend': return session.webOperation(method, params);");
    linea(operaciones, 4167, "case 'account.phone.change': {");
    linea(operaciones, 4174, "case 'account.phone.check': {");
    linea(operaciones, 4181, "case 'account.phone.resend': {");
    // Van por RPC, no por el navegador ni por el host: aquí sí hay una llamada que hacer.
    expect(navegador).not.toContain('account.phone');
    linea(operaciones, 4171, 'if (!phone) invalid(PHONE_SHAPE);');
    linea(operaciones, 4178, 'await invoke(checkPhoneCodeQuery(phoneCodeField(params.code)));');
    linea(operaciones, 4179, 'return { verified: true };');
    linea(operaciones, 66, "} from './web-phone';");
  });

  it('el contador de la puerta y la cuenta de la agenda suben juntos', () => {
    linea(borde, 117, 'const TG_METODOS = 363;');
    expect(text('../../api/src/telegram/rpc.test.ts')).toContain('expect(WEB_METHODS).toHaveLength(363);');
  });

  it('el código no se queda en ninguna capa', () => {
    // La pantalla lo suelta del campo antes de enviarlo (`PhoneChangeSettings.tsx:55`) y el brazo lo pasa directo.
    linea(pantalla, 55, "setCode('');");
    expect(text('../../api/src/telegram/web-phone.ts')).not.toMatch(/web-store|localStorage|appendFile|writeFile/);
    // La respuesta proyectada son las seis claves de `contract.ts:221` y el código no es una de ellas.
    expect(telefono.slice(146, 152).join(' ')).not.toMatch(/^\s+code:/);
  });
});

describe('la pantalla, que ya estaba escrita', () => {
  it('las tres llamadas salen con la cuenta del panel por delante', () => {
    linea(pantalla, 38, "run<PhoneCodeInfo>('account.phone.change', {phone:phone.trim(), accountId:owner.current})");
    linea(pantalla, 57, "run<{verified:boolean}>('account.phone.check', {code:value, accountId:owner.current})");
    linea(pantalla, 74, "run<PhoneCodeInfo>('account.phone.resend', {verificationFailed:wrong, accountId:owner.current})");
  });

  it('las cuatro reglas de la pantalla leen las seis claves de la proyección', () => {
    linea(modelo, 21, 'export function countdownFrom(info: PhoneCodeInfo): number {');
    linea(modelo, 22, 'return Math.max(0, info.timeout);');
    linea(modelo, 26, 'export function canResend(info: PhoneCodeInfo, secondsLeft: number): boolean {');
    linea(modelo, 27, 'return !!info.next && secondsLeft <= 0;');
    linea(modelo, 15, 'const detail = info.length > 0 ? ` Son ${info.length} caracteres.` : info.hint ?');
    expect(pantalla.join('\n')).toContain('if (!sent || !sent.sent) throw new Error(');
    // El andamio de diseño responde los tres, con las mismas dos negativas.
    linea(andamio, 1884, "if (method === 'account.phone.change') return designPhoneChange(params);");
    linea(andamio, 1885, "if (method === 'account.phone.check') return designPhoneCheck(params);");
    linea(andamio, 1886, "if (method === 'account.phone.resend') return designPhoneResend(params);");
    linea(andamio, 1779, "throw new Error('Escribe el número nuevo en formato internacional, con el signo + al principio.');");
    linea(andamio, 1785, "throw new Error('Escribe el código que llegó a tu teléfono.');");
  });
});
