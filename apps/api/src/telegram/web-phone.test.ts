import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import {
  CODE_HINT_FIELDS, CODE_LENGTH_TYPES, CODE_TYPE_FALLBACK, CODE_TYPE_PHRASES, PHONE_CODE, PHONE_CODE_MAX,
  PHONE_INFO_UNREADABLE, PHONE_INTERNATIONAL, PHONE_MAX, PHONE_SHAPE, canResendCode, checkPhoneCodeQuery,
  codeHint, codeLength, describeCodeType, internationalPhone, phoneCodeInfo, phoneCodeField, phoneField,
  resendPhoneCodeQuery, resendReason, sendPhoneCodeQuery,
} from './web-phone';
import { executeWebOperation, type WebOperationContext } from './web-operations';

/**
 * La ronda DT porta el cambio de número con la sesión abierta: las tres familias de `NativeBridge.java:1361-1377`
 * y la proyección de `PhoneChange.java`.
 *
 * **Qué faltaba.** El panel (`PhoneChangeSettings.tsx`) existe desde la ronda A02 y sus tres llamadas están escritas
 * (`:38`, `:57`, `:74`), el andamio las modela (`preview.ts:1884-1886`) y Windows las niega por su nombre
 * (`desktopScope.ts:100`); en el navegador las tres caían en ««account.phone.change» no está disponible en el
 * cliente web». Android, en cambio, cambia el número con la cuenta dentro.
 *
 * **Qué se prueba aquí.** Que las nueve frases del medio son las nueve filas de `describe` en su orden, y que lo que
 * el puente no nombra —el `AuthenticationCodeTypeFirebaseIos` de `TdApi.java:3832`, que sí trae `length`— cae en la
 * frase genérica igual que cae allí; que los seis medios que dicen cuántos caracteres tiene el código y los cinco
 * que traen pista son los suyos, y que el campo de la pista existe en la schema con el nombre snake_case que viaja
 * en JSON; que el número se limpia y se ancla como en `number` (`PhoneChange.java:22-26`) y que la forma del campo
 * se juzga antes que la regla, que es el orden de las tres filas del puente; y que los tres brazos llaman a TDLib
 * con el objeto exacto de sus tres `perform`, con la cuenta por delante y sin guardar el código en ninguna parte.
 *
 * **Lo que no viaja.** `PhoneChange.java` no tiene estado y `codeInfoAnswer` (`NativeBridge.java:1378-1380`) no
 * proyecta nada que aquí pueda romperse: la negativa de su `catch` se afirma como constante y se prueba citada, no
 * como rama.
 */

const javaDir = '../../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const filas = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const puente = filas(`${javaDir}NativeBridge.java`);
const cambio = filas(`${javaDir}PhoneChange.java`);
const politica = filas(`${javaDir}AccountSafetyPolicy.java`);
const envoltura = filas(`${javaDir}BridgePolicy.java`);
const schema = filas('../../../mobile/android/tdlib/vendor/java/org/drinkless/tdlib/TdApi.java');

function linea(filas: string[], n: number, aguja: string) {
  expect((filas[n - 1] ?? ''), `fila ${n}: ${aguja}`).toContain(aguja);
}

const pascal = (nombre: string) => nombre[0].toUpperCase() + nombre.slice(1);
const snake = (nombre: string) => nombre.replace(/[A-Z]/g, letra => `_${letra.toLowerCase()}`);

describe('el despacho y las tres guardas, sobre sus filas del puente', () => {
  it('los tres nombres salen del mismo `switch`', () => {
    linea(puente, 566, 'case "account.phone.change":phoneNumberChange(p,a);break;');
    linea(puente, 567, 'case "account.phone.check":phoneNumberCheck(p,a);break;');
    linea(puente, 568, 'case "account.phone.resend":phoneNumberResend(p,a);break;');
    linea(envoltura, 57, 'METHODS.addAll(Arrays.asList("account.phone.change","account.phone.check","account.phone.resend"));');
  });
  it('las tres abren por cuenta y por forma, en ese orden', () => {
    for (const [nombre, base] of [['phoneNumberChange', 1361], ['phoneNumberCheck', 1368], ['phoneNumberResend', 1373]] as [string, number][]) {
      linea(puente, base, `private void ${nombre}(JSONObject params,Answer answer) {`);
      linea(puente, base + 1, 'requireAccount();');
      linea(puente, base + 2, 'AccountSafetyPolicy.owner(params,session.selfId);');
    }
    linea(politica, 10, 'static void owner(JSONObject params,long selfId) {');
    linea(politica, 11, `throw new IllegalArgumentException("${'La cuenta cambió. Vuelve a abrir este ajuste.'}")`);
  });
  it('el número se pide con su tope y su frase, antes de tocar TDLib', () => {
    linea(puente, 1364, `String phone=PhoneChange.number(BridgePolicy.text(params,"phone",${PHONE_MAX}));`);
    linea(puente, 1365, `if(phone==null){answer.fail("${PHONE_SHAPE}");return;}`);
    linea(puente, 1366, 'perform(new TdApi.SendPhoneNumberCode(phone,null,new TdApi.PhoneNumberCodeTypeChange()),answer,info->codeInfoAnswer(info,answer));');
    linea(envoltura, 61, 'static String text(JSONObject params,String key,int maximum){Object value=params.opt(key);if(!(value instanceof String)||((String)value).length()>maximum)throw new IllegalArgumentException("Invalid text");return (String)value;}');
  });
  it('el código se pide con el suyo y la confirmación no mira la respuesta', () => {
    linea(puente, 1371, `perform(new TdApi.CheckPhoneNumberCode(AccountSafetyPolicy.phoneCode(params)),answer,ok->answer.ok(object("verified",true)));`);
    linea(politica, 30, 'static String phoneCode(JSONObject params) {');
    linea(politica, 31, `String code=BridgePolicy.text(params,"code",${PHONE_CODE_MAX}).trim();`);
    linea(politica, 32, `if(code.isEmpty())throw new IllegalArgumentException("${PHONE_CODE}");`);
  });
  it('el reenvío lleva el motivo y nada más', () => {
    linea(puente, 1376, 'perform(new TdApi.ResendPhoneNumberCode(PhoneChange.resendReason(params.optBoolean("verificationFailed"))),answer,info->codeInfoAnswer(info,answer));');
  });
  it('la negativa de lectura es la del `catch`, dicha como constante', () => {
    linea(puente, 1379, `try{answer.ok(PhoneChange.project(info));}catch(Exception ignored){answer.fail("${PHONE_INFO_UNREADABLE}");}`);
  });
});

describe('la proyección del `AuthenticationCodeInfo`, campo por campo', () => {
  it('las nueve frases caen sobre sus nueve filas de `describe`, en el orden del puente', () => {
    CODE_TYPE_PHRASES.forEach(([nombre, frase], index) => {
      linea(cambio, 30 + index, `if (type instanceof TdApi.${pascal(nombre)}) return "${frase}"`);
    });
    expect(CODE_TYPE_PHRASES).toHaveLength(9);
    linea(cambio, 39, `return "${CODE_TYPE_FALLBACK}"`);
  });
  it('los medios que la schema conoce y el puente no nombra, todos a la frase genérica', () => {
    linea(schema, 3832, 'public static class AuthenticationCodeTypeFirebaseIos extends AuthenticationCodeType {');
    expect(describeCodeType({ _: 'authenticationCodeTypeFirebaseIos', length: 6 })).toBe(CODE_TYPE_FALLBACK);
    expect(describeCodeType({ _: 'authenticationCodeTypeEmailCode' })).toBe(CODE_TYPE_FALLBACK);
    expect(describeCodeType(undefined)).toBe(CODE_TYPE_FALLBACK);
    expect(describeCodeType({})).toBe(CODE_TYPE_FALLBACK);
  });
  it('los seis medios que dicen cuánto mide el código', () => {
    CODE_LENGTH_TYPES.forEach((nombre, index) => {
      linea(cambio, 44 + index, `if (type instanceof TdApi.${pascal(nombre)}) return ((TdApi.${pascal(nombre)}) type).length;`);
    });
    expect(CODE_LENGTH_TYPES).toHaveLength(6);
    expect(codeLength({ _: 'authenticationCodeTypeSms', length: 5 })).toBe(5);
    // El iOS trae largo, pero el puente no lo prueba: cero, como en Android.
    expect(codeLength({ _: 'authenticationCodeTypeFirebaseIos', length: 6 })).toBe(0);
    expect(codeLength({ _: 'authenticationCodeTypeFlashCall', pattern: '12345' })).toBe(0);
    expect(codeLength(undefined)).toBe(0);
  });
  it('los cinco medios que traen pista, con su campo de la schema', () => {
    const camel = (campo: string) => campo.replace(/_([a-z])/g, (_, letra) => letra.toUpperCase());
    CODE_HINT_FIELDS.forEach(([nombre, campo], index) => {
      linea(cambio, 55 + index, `if (type instanceof TdApi.${pascal(nombre)}) return text(((TdApi.${pascal(nombre)}) type).${camel(campo)});`);
    });
    expect(CODE_HINT_FIELDS).toHaveLength(5);
    const clases: Record<string, [number, string]> = {
      pattern: [3666, 'public String pattern;'],
      phone_number_prefix: [3704, 'public String phoneNumberPrefix;'],
      url: [3748, 'public String url;'],
      first_word: [3590, 'public String firstWord;'],
      first_letter: [3552, 'public String firstLetter;'],
    };
    for (const [, campo] of CODE_HINT_FIELDS) {
      const [fila, texto] = clases[campo];
      linea(schema, fila, texto);
      expect(snake(texto.match(/String (\w+);/)![1])).toBe(campo);
    }
    expect(codeHint({ _: 'authenticationCodeTypeMissedCall', phone_number_prefix: '+34600', length: 5 })).toBe('+34600');
    expect(codeHint({ _: 'authenticationCodeTypeTelegramMessage', length: 5 })).toBe('');
    expect(codeHint(undefined)).toBe('');
  });
  it('el objeto sale con las seis claves de la pantalla y ni una más', () => {
    for (const [fila, aguja] of [
      [78, '.put("phone", text(info.phoneNumber))'], [79, '.put("sent", describe(info.type))'],
      [80, '.put("next", info.nextType == null ? "" : describe(info.nextType))'], [81, '.put("length", length(info.type))'],
      [82, '.put("hint", hint(info.type))'], [83, '.put("timeout", Math.max(0, info.timeout));'],
    ] as [number, string][]) linea(cambio, fila, aguja);
    expect(Object.keys(phoneCodeInfo({
      _: 'authenticationCodeInfo', phone_number: '+34600123456', type: { _: 'authenticationCodeTypeSms', length: 5 },
      next_type: { _: 'authenticationCodeTypeCall', length: 5 }, timeout: 60,
    }))).toEqual(['phone', 'sent', 'next', 'length', 'hint', 'timeout']);
  });
  it('el `next` solo promete un medio cuando la schema lo trae', () => {
    linea(cambio, 65, 'return info != null && info.nextType != null;');
    expect(canResendCode({ next_type: { _: 'authenticationCodeTypeCall' } })).toBe(true);
    expect(canResendCode({ next_type: null })).toBe(false);
    expect(canResendCode({})).toBe(false);
    expect(canResendCode(undefined)).toBe(false);
    expect(phoneCodeInfo({ phone_number: '+34600123456', type: { _: 'authenticationCodeTypeSms', length: 5 }, timeout: 30 }).next).toBe('');
  });
  it('el plazo nunca cuenta hacia atrás y el número ausente no es `undefined`', () => {
    expect(phoneCodeInfo({ timeout: -5 })).toEqual({ phone: '', sent: CODE_TYPE_FALLBACK, next: '', length: 0, hint: '', timeout: 0 });
  });
  it('sin objeto, la proyección es el objeto vacío de Java y no una negativa', () => {
    linea(cambio, 76, 'if (info == null) return value;');
    expect(phoneCodeInfo(undefined)).toEqual({});
    expect(phoneCodeInfo(null as unknown as Record<string, unknown>)).toEqual({});
  });
  it('el motivo del reenvío es el que distingue Telegram', () => {
    linea(cambio, 70, 'return verificationFailed ? new TdApi.ResendCodeReasonVerificationFailed() : new TdApi.ResendCodeReasonUserRequest();');
    linea(schema, 73284, 'public static class ResendCodeReasonUserRequest extends ResendCodeReason {');
    linea(schema, 73309, 'public static class ResendCodeReasonVerificationFailed extends ResendCodeReason {');
    expect(resendReason(true)).toEqual({ _: 'resendCodeReasonVerificationFailed' });
    expect(resendReason(false)).toEqual({ _: 'resendCodeReasonUserRequest' });
  });
});

describe('el número y el código, medidos sobre su clase', () => {
  it('la regla internacional es la del patrón java, anclada a los dos cabos', () => {
    linea(cambio, 17, 'private static final String INTERNATIONAL = "\\\\+[1-9][0-9]{6,14}";');
    // Java ancla `matches` él solo; aquí lo hacen los dos símbolos, como en `EMAIL_SHAPE` de `web-account-safety.ts:61`.
    expect(PHONE_INTERNATIONAL.source).toBe('^\\+[1-9][0-9]{6,14}$');
    linea(cambio, 24, 'String value = raw.replaceAll("[\\\\s()-]", "");');
    expect(internationalPhone('+34 600-12 (34) 56')).toBe('+34600123456');
    expect(internationalPhone('+34600123456')).toBe('+34600123456');
  });
  it('lo que no puede ser internacional no lo es', () => {
    expect(internationalPhone('600123456')).toBeNull();
    expect(internationalPhone('+034600123456')).toBeNull();
    expect(internationalPhone('+34600')).toBeNull();
    expect(internationalPhone('+3460012345678901')).toBeNull();
    expect(internationalPhone('')).toBeNull();
  });
  it('la forma del campo va antes que la regla del número', () => {
    expect(() => phoneField(undefined)).toThrow('Los parámetros de la operación no son válidos.');
    expect(() => phoneField(34600123456)).toThrow('Los parámetros de la operación no son válidos.');
    expect(() => phoneField('x'.repeat(PHONE_MAX + 1))).toThrow('Los parámetros de la operación no son válidos.');
    // La regla no negativa: `null` es «no puede ser internacional» y el brazo lo dice con la frase del puente.
    expect(phoneField('+1234')).toBeNull();
    expect(phoneField('+34600123456')).toBe('+34600123456');
  });
  it('el código se recorta, y vacío o hecho espacios no es código', () => {
    expect(phoneCodeField('  12345  ')).toBe('12345');
    expect(() => phoneCodeField('   ')).toThrow(PHONE_CODE);
    expect(() => phoneCodeField('')).toThrow(PHONE_CODE);
    expect(() => phoneCodeField(undefined)).toThrow(PHONE_CODE);
    expect(() => phoneCodeField('x'.repeat(PHONE_CODE_MAX + 1))).toThrow(PHONE_CODE);
  });
});

describe('los tres brazos', () => {
  const info = (over: Record<string, unknown> = {}) => ({
    _: 'authenticationCodeInfo', phone_number: '+34600123456',
    type: { _: 'authenticationCodeTypeSms', length: 5 }, next_type: { _: 'authenticationCodeTypeCall', length: 5 }, timeout: 60, ...over,
  });
  function contexto(trama: Record<string, unknown> = {}, self = '9', ventana = { active: '100' }) {
    const invoke = vi.fn(async (query: Record<string, any>): Promise<Record<string, any>> => {
      const clave = String(query._);
      if (Object.hasOwn(trama, clave)) return trama[clave] as Record<string, any>;
      return { _: 'ok' };
    });
    const context = { invoke, activeId: () => ventana.active, selfId: () => self } as unknown as WebOperationContext;
    return { context, invoke };
  }
  const llamadas = (invoke: ReturnType<typeof vi.fn>, nombre: string) =>
    (invoke.mock.calls as [Record<string, any>][]).filter(([query]) => query._ === nombre).map(([query]) => query);
  const dueno = { accountId: '9' };

  it('los tres query son los tres `perform` del puente', () => {
    linea(schema, 148644, 'public static class SendPhoneNumberCode extends Function<AuthenticationCodeInfo> {');
    linea(schema, 148652, 'public PhoneNumberAuthenticationSettings settings;');
    linea(schema, 148656, 'public PhoneNumberCodeType type;');
    linea(schema, 63859, 'public static class PhoneNumberCodeTypeChange extends PhoneNumberCodeType {');
    linea(schema, 112596, 'public static class CheckPhoneNumberCode extends Function<Ok> {');
    linea(schema, 144644, 'public static class ResendPhoneNumberCode extends Function<AuthenticationCodeInfo> {');
    linea(schema, 3380, 'public static class AuthenticationCodeInfo extends Object {');
    expect(sendPhoneCodeQuery('+34600123456')).toEqual({ _: 'sendPhoneNumberCode', phone_number: '+34600123456', type: { _: 'phoneNumberCodeTypeChange' } });
    expect(checkPhoneCodeQuery('12345')).toEqual({ _: 'checkPhoneNumberCode', code: '12345' });
    expect(resendPhoneCodeQuery(true)).toEqual({ _: 'resendPhoneNumberCode', reason: { _: 'resendCodeReasonVerificationFailed' } });
  });
  it('el cambio pide el código al número limpio y proyecta lo que Telegram contesta', async () => {
    const { context, invoke } = contexto({ sendPhoneNumberCode: info() });
    await expect(executeWebOperation(context, 'account.phone.change', { phone: '+34 600 12 34 56', ...dueno })).resolves.toEqual({
      phone: '+34600123456', sent: 'un SMS', next: 'una llamada que tienes que descolgar', length: 5, hint: '', timeout: 60,
    });
    expect(llamadas(invoke, 'sendPhoneNumberCode')).toEqual([{ _: 'sendPhoneNumberCode', phone_number: '+34600123456', type: { _: 'phoneNumberCodeTypeChange' } }]);
  });
  it('un número que no puede serlo se niega sin escribir nada', async () => {
    const { context, invoke } = contexto();
    await expect(executeWebOperation(context, 'account.phone.change', { phone: '600123456', ...dueno })).rejects.toThrow(PHONE_SHAPE);
    expect(llamadas(invoke, 'sendPhoneNumberCode')).toHaveLength(0);
  });
  it('la cuenta del panel manda: si cambió, ninguna de las tres escribe', async () => {
    for (const [method, params] of [
      ['account.phone.change', { phone: '+34600123456' }],
      ['account.phone.check', { code: '12345' }],
      ['account.phone.resend', {}],
    ] as [string, Record<string, unknown>][]) {
      const { context, invoke } = contexto({}, '9');
      await expect(executeWebOperation(context, method, { ...params, accountId: '10' })).rejects.toThrow('La cuenta cambió. Vuelve a abrir este ajuste.');
      expect(invoke).not.toHaveBeenCalled();
    }
  });
  it('confirmar el código responde `verified` sin mirar lo que devolvió TDLib', async () => {
    const { context, invoke } = contexto({ checkPhoneNumberCode: { _: 'ok' } });
    await expect(executeWebOperation(context, 'account.phone.check', { code: ' 12345 ', ...dueno })).resolves.toEqual({ verified: true });
    expect(llamadas(invoke, 'checkPhoneNumberCode')).toEqual([{ _: 'checkPhoneNumberCode', code: '12345' }]);
  });
  it('un código vacío se niega antes de gastar el viaje', async () => {
    const { context, invoke } = contexto();
    await expect(executeWebOperation(context, 'account.phone.check', { code: '', ...dueno })).rejects.toThrow(PHONE_CODE);
    expect(llamadas(invoke, 'checkPhoneNumberCode')).toHaveLength(0);
  });
  it('el reenvío pide el motivo que la pantalla declaró', async () => {
    const { context, invoke } = contexto({ resendPhoneNumberCode: info({ type: { _: 'authenticationCodeTypeCall', length: 5 } }) });
    await expect(executeWebOperation(context, 'account.phone.resend', { verificationFailed: true, ...dueno })).resolves.toEqual({
      phone: '+34600123456', sent: 'una llamada que tienes que descolgar', next: 'una llamada que tienes que descolgar', length: 5, hint: '', timeout: 60,
    });
    expect(llamadas(invoke, 'resendPhoneNumberCode')).toEqual([{ _: 'resendPhoneNumberCode', reason: { _: 'resendCodeReasonVerificationFailed' } }]);
  });
  it('sin el aviso de fallo, el reenvío se pide como pedido por la persona', async () => {
    const { context, invoke } = contexto();
    await executeWebOperation(context, 'account.phone.resend', { ...dueno });
    expect(llamadas(invoke, 'resendPhoneNumberCode')).toEqual([{ _: 'resendPhoneNumberCode', reason: { _: 'resendCodeReasonUserRequest' } }]);
  });
  it('una respuesta que no es un `authenticationCodeInfo` no inventa un medio', async () => {
    const { context } = contexto({ resendPhoneNumberCode: { _: 'ok' } });
    await expect(executeWebOperation(context, 'account.phone.resend', { ...dueno })).resolves.toEqual({
      phone: '', sent: CODE_TYPE_FALLBACK, next: '', length: 0, hint: '', timeout: 0,
    });
  });
  it('el código viaja una sola vez y no se queda en ningún otro sitio', async () => {
    const { context, invoke } = contexto();
    await executeWebOperation(context, 'account.phone.check', { code: '12345', ...dueno });
    const viajes = (invoke.mock.calls as [Record<string, any>][]).map(([query]) => JSON.stringify(query));
    expect(viajes.filter(viaje => viaje.includes('12345'))).toHaveLength(1);
    expect(Object.keys(llamadas(invoke, 'checkPhoneNumberCode')[0])).toEqual(['_', 'code']);
  });
});
