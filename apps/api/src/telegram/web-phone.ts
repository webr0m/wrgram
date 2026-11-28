import { TelegramGatewayError } from './tdlib';
import type { TdValue } from './web-text';

/**
 * Cambiar el número de teléfono con la sesión abierta, portado de `NativeBridge.java:1361-1377` (ronda DT).
 *
 * No es un paso de inicio de sesión. `SendPhoneNumberCode` con `phoneNumberCodeTypeChange`
 * (`NativeBridge.java:1366`, sobre `TdApi.java:148644` y `:63859`) contesta un `AuthenticationCodeInfo`
 * (`TdApi.java:3380`) teniendo la cuenta ya dentro, `CheckPhoneNumberCode` (`:1371`, `TdApi.java:112596`)
 * contesta `Ok` y `ResendPhoneNumberCode` (`:1376`, `TdApi.java:144644`) solo vale si el `nextType` recibido no era
 * nulo y pasó el plazo del servidor. La pantalla compartida (`PhoneChangeSettings.tsx`) ya estaba escrita desde la
 * ronda A02; lo que faltaba eran los tres brazos, que hasta la ronda DT devolvían «no está disponible en el cliente
 * web» mientras Android cambiaba el número.
 *
 * **Qué se copia y en qué orden.** Las tres familias abren por la misma guarda: `requireAccount()` —en la web es el
 * `requireReady()` de `tdlib.ts:1190`, anterior a cualquier brazo— y `AccountSafetyPolicy.owner(params, selfId)`
 * (`AccountSafetyPolicy.java:10-12`), que es el `ownerGuard` de las cuatro del correo de recuperación. Después, la
 * forma del campo (`BridgePolicy.java:61`: cadena, y de 32 como mucho) y solo entonces su regla: `PhoneChange.number`
 * (`PhoneChange.java:22-26`) para el número y `AccountSafetyPolicy.phoneCode` (`:30-33`) para el código. Cambiar el
 * orden cambia la frase que lee la persona, así que va igual.
 *
 * **Lo que no se guarda.** Ni el número ni el código: el código se lee, viaja a TDLib y se olvida, sin pasar por el
 * almacén de la sesión ni por el registro. `PhoneChange.java` lo dice en su cabecera (`:11-13`) y aquí se respeta igual.
 *
 * **Lo que no viaja.** El `catch` de `codeInfoAnswer` (`NativeBridge.java:1379`, «No se pudo leer el estado del
 * código.») envuelve allí un `JSONObject.put` que solo falla con un nombre nulo; la proyección de abajo arma objetos
 * de JavaScript y no tiene construcción que romper, así que la frase queda escrita pero sin rama que la lance. Y
 * `PhoneChange.project(null)` (`:76`) devuelve el objeto vacío, no un error: la pantalla decide con `sent`
 * (`PhoneChangeSettings.tsx:40`), que es lo que hace también aquí.
 */

/** `PhoneChange.java:17`, la misma regla que `TdSession.authenticate` usa para el número del inicio de sesión. */
export const PHONE_INTERNATIONAL = /^\+[1-9][0-9]{6,14}$/;

/** `NativeBridge.java:1365`: el número no admite el formato nacional. */
export const PHONE_SHAPE = 'Escribe el número nuevo en formato internacional, con el signo + al principio.';
/** `AccountSafetyPolicy.java:32`: el código del teléfono no puede ir vacío ni hecho espacios. */
export const PHONE_CODE = 'Escribe el código que llegó a tu teléfono.';
/** `NativeBridge.java:1379`: la negativa del `catch` de `codeInfoAnswer`, que aquí no tiene de qué salir. */
export const PHONE_INFO_UNREADABLE = 'No se pudo leer el estado del código.';
/** `NativeBridge.java:1364` y `:1371`: los dos topes de `BridgePolicy.text(...,32)`. */
export const PHONE_MAX = 32;
export const PHONE_CODE_MAX = 32;

/** Las nueve variantes de `PhoneChange.describe` (`PhoneChange.java:29-40`), en el orden en que el puente las prueba. */
export const CODE_TYPE_PHRASES: [string, string][] = [
  ['authenticationCodeTypeTelegramMessage', 'un mensaje dentro de Telegram'],
  ['authenticationCodeTypeSms', 'un SMS'],
  ['authenticationCodeTypeCall', 'una llamada que tienes que descolgar'],
  ['authenticationCodeTypeFlashCall', 'una llamada automática que no hace falta descolgar'],
  ['authenticationCodeTypeMissedCall', 'una llamada perdida cuyo prefijo marca el código'],
  ['authenticationCodeTypeFragment', 'un mensaje del servicio Fragment'],
  ['authenticationCodeTypeFirebaseAndroid', 'una recepción automática del SMS por Google Play'],
  ['authenticationCodeTypeSmsPhrase', 'un SMS que empieza por una frase'],
  ['authenticationCodeTypeSmsWord', 'un SMS que empieza por una palabra'],
];
/** `PhoneChange.java:39`: lo que dice el puente de un medio que no nombró, como `authenticationCodeTypeEmailCode`. */
export const CODE_TYPE_FALLBACK = 'otro medio';

/** `PhoneChange.java:43-51`: los seis medios que dicen cuántos caracteres tiene el código. */
export const CODE_LENGTH_TYPES = [
  'authenticationCodeTypeSms', 'authenticationCodeTypeCall', 'authenticationCodeTypeMissedCall',
  'authenticationCodeTypeFragment', 'authenticationCodeTypeTelegramMessage', 'authenticationCodeTypeFirebaseAndroid',
] as const;

/** `PhoneChange.java:54-61`: los cinco medios que traen qué buscar antes de escribir, con su campo de la schema. */
export const CODE_HINT_FIELDS: [string, string][] = [
  ['authenticationCodeTypeFlashCall', 'pattern'],
  ['authenticationCodeTypeMissedCall', 'phone_number_prefix'],
  ['authenticationCodeTypeFragment', 'url'],
  ['authenticationCodeTypeSmsPhrase', 'first_word'],
  ['authenticationCodeTypeSmsWord', 'first_letter'],
];

const FRASES = new Map<string, string>(CODE_TYPE_PHRASES);
const PISTAS = new Map<string, string>(CODE_HINT_FIELDS);
const MIDEN = new Set<string>(CODE_LENGTH_TYPES);

function refuse(message = 'Los parámetros de la operación no son válidos.'): never {
  throw new TelegramGatewayError(400, message);
}

const text = (value: unknown) => (value == null ? '' : String(value));

/** `PhoneChange.java:22-26`: fuera espacios, guiones y paréntesis, y el patrón internacional anclado a los dos cabos. */
export function internationalPhone(raw: string): string | null {
  const value = raw.replace(/[\s()-]/g, '');
  return PHONE_INTERNATIONAL.test(value) ? value : null;
}

/**
 * `BridgePolicy.text(params,"phone",32`) primero (`BridgePolicy.java:61`) y `PhoneChange.number` después: un `phone`
 * que no es cadena o pasa de 32 es un formulario mal formado, y un `+34` bien formado pero corto es un número que
 * Telegram no puede marcar. Android las separa —la primera no tiene frase suya— y aquí se separan igual.
 */
export function phoneField(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > PHONE_MAX) refuse();
  return internationalPhone(value);
}

/**
 * `AccountSafetyPolicy.java:30-33`: `text(params,"code",32).trim()` y su negativa de vacío. La forma del campo no
 * tiene frase propia en Android («Invalid text»), así que comparte la del código vacío, que es lo que ya hace
 * `recoveryCode` con el del correo (`web-account-safety.ts:72-77`).
 */
export function phoneCodeField(value: unknown): string {
  if (typeof value !== 'string' || value.length > PHONE_CODE_MAX) refuse(PHONE_CODE);
  const code = value.trim();
  if (!code) refuse(PHONE_CODE);
  return code;
}

/** `PhoneChange.java:29-40`. */
export function describeCodeType(type: TdValue | undefined): string {
  return FRASES.get(String(type?._ ?? '')) ?? CODE_TYPE_FALLBACK;
}

/** `PhoneChange.java:43-51`: cero cuando el medio no lo dice. */
export function codeLength(type: TdValue | undefined): number {
  return type && MIDEN.has(type._) ? Number(type.length) || 0 : 0;
}

/** `PhoneChange.java:54-61`: el patrón de la flash call, el prefijo de la perdida, el enlace de Fragment, la frase o la palabra del SMS. */
export function codeHint(type: TdValue | undefined): string {
  const field = PISTAS.get(String(type?._ ?? ''));
  return field ? text(type?.[field]) : '';
}

/** `PhoneChange.java:64-66`: `ResendPhoneNumberCode` solo vale si el servidor prometió un medio siguiente. */
export function canResendCode(info: TdValue | undefined): boolean {
  return !!info && info.next_type !== undefined && info.next_type !== null;
}

/** `PhoneChange.java:69-70`: Telegram distingue el reenvío pedido de brazo del que sigue a un código rechazado. */
export function resendReason(verificationFailed: boolean): TdValue {
  return { _: verificationFailed ? 'resendCodeReasonVerificationFailed' : 'resendCodeReasonUserRequest' };
}

/**
 * `PhoneChange.project` (`PhoneChange.java:74-83`), campo por campo y con los seis nombres que la pantalla tipa en
 * `contract.ts:221`. Con el objeto ausente sale el objeto vacío de `:76`, no una negativa: la pantalla ya dice
 * «Telegram no envió ningún código» (`PhoneChangeSettings.tsx:40`) y ese es el mensaje que Android muestra.
 */
export function phoneCodeInfo(info: TdValue | undefined): TdValue {
  if (!info || typeof info !== 'object') return {};
  return {
    phone: text(info.phone_number),
    sent: describeCodeType(info.type),
    next: canResendCode(info) ? describeCodeType(info.next_type) : '',
    length: codeLength(info.type),
    hint: codeHint(info.type),
    timeout: Math.max(0, Number(info.timeout) || 0),
  };
}

/**
 * `NativeBridge.java:1366`: el segundo argumento del constructor java es `PhoneNumberAuthenticationSettings`
 * (`TdApi.java:148652`) y llega `null`, así que en JSON simplemente no viaja; lo que sí viaja es el `type`, que en la
 * schema (`TdApi.java:148656`) se llama `type` y no `phone_number_code_type`.
 */
export function sendPhoneCodeQuery(phone: string): TdValue {
  return { _: 'sendPhoneNumberCode', phone_number: phone, type: { _: 'phoneNumberCodeTypeChange' } };
}

/** `NativeBridge.java:1371`. */
export function checkPhoneCodeQuery(code: string): TdValue {
  return { _: 'checkPhoneNumberCode', code };
}

/** `NativeBridge.java:1376`. */
export function resendPhoneCodeQuery(verificationFailed: boolean): TdValue {
  return { _: 'resendPhoneNumberCode', reason: resendReason(verificationFailed) };
}
