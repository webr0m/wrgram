import { TelegramGatewayError } from './tdlib';
import { recorta, type TdValue } from './web-text';

/**
 * La política de las dos escrituras de cuenta que el puente web aún no atendía: el alta y la baja en la agenda
 * (`NativeBridge.java:1883`) y el correo de recuperación de la contraseña de dos pasos (`NativeBridge.java:1339-1360`),
 * medidas ambas sobre `AccountSafetyPolicy.java`.
 *
 * **Por qué va en su archivo.** En Android las dos familias comparten las mismas tres reglas de entrada —la cuenta
 * marcada en el panel sigue siendo la activa (`:10-12`), el correo cabe en 254 caracteres y tiene forma de correo
 * (`:20-24`), el código llega recortado y no vacío (`:25-29`)— y las cuatro respuestas del estado de la contraseña
 * salen por el mismo `passwordDto` (`NativeBridge.java:240-244`). En la web ocurría lo contrario: `password.state` y
 * `password.set` proyectaban el estado cada uno a su manera, y `contacts.remove` mandaba a TDLib el id del chat que
 * le pasó la pantalla en vez del id de la persona, que es lo único que `removeContacts` acepta.
 *
 * **Lo que no se copia.** El `Dialogs` de confirmación de `NativeBridge.java:1883` y su guarda de cuenta dentro del
 * botón: en el navegador no hay diálogo nativo que mantener vivo, la pantalla ya pregunta lo que pregunta
 * (`App.tsx:777-779`) y la cuenta se comprueba antes de escribir, que es donde la web todavía puede frenar. Lo que sí
 * se copia es el orden de las guardas, porque cambiar de orden cambia la frase que lee la persona.
 */

/** `AccountSafetyPolicy.java:11`: el panel se abrió con otra cuenta y así quedó escrito en sus campos. */
export const SAFETY_ACCOUNT = 'La cuenta cambió. Vuelve a abrir este ajuste.';
/** `AccountSafetyPolicy.java:22`: `BridgePolicy.text(...,254)` recortado y sin forma de correo. */
export const SAFETY_EMAIL = 'Escribe un correo de recuperación válido.';
/** `AccountSafetyPolicy.java:27`: el código del correo no puede ir vacío ni hecho espacios. */
export const SAFETY_CODE = 'Escribe el código recibido por correo.';
/** `NativeBridge.java:1345`: sin contraseña de dos pasos no hay correo de recuperación que fijar. */
export const SAFETY_NO_PASSWORD = 'Establece primero la contraseña de dos pasos.';
/** `NativeBridge.java:1356`: verificar, reenviar o cancelar algo que Telegram ya no tiene pendiente. */
export const SAFETY_NOTHING_PENDING = 'No hay un correo pendiente de verificar. Actualiza el estado.';
/** `NativeBridge.java:1347`: Telegram cambió el correo pero el estado que devolvió no es legible. */
export const SAFETY_SET_UNREADABLE = 'Consulta el estado de verificación antes de repetir el cambio.';
/** `NativeBridge.java:1358`: lo mismo con las tres acciones sobre el código pendiente. */
export const SAFETY_READ_FAILED = 'No se pudo leer el estado del correo.';
/** `NativeBridge.java:1883`: `target(params)` resolvió un grupo o un canal, no una conversación privada. */
export const CONTACT_NOT_PRIVATE = 'Solo se pueden administrar contactos en conversaciones privadas.';
/** `NativeBridge.java:1883`: sin datos, bot, o la propia cuenta de uno. */
export const CONTACT_NOT_ADDABLE = 'Esta cuenta no se puede agregar como contacto.';
/** `NativeBridge.java:1883`: con qué nombre se apunta a quien nunca escribió el suyo. */
export const CONTACT_FALLBACK_NAME = 'Contacto';

/** `AccountSafetyPolicy.java:21`, `:26` y `NativeBridge.java:1342`, `:241`, `:1883`: los cinco topes de texto. */
export const EMAIL_MAX = 254;
export const CODE_MAX = 64;
export const PASSWORD_MAX = 256;
export const HINT_MAX = 64;
export const NAME_MAX = 64;

function refuse(message = 'Los parámetros de la operación no son válidos.'): never {
  throw new TelegramGatewayError(400, message);
}

const clip = recorta; // HH: el indicio y los dos nombres se leen, y el puente los cierra con punto (`NativeBridge.java:241`, `:1883`)

/**
 * `AccountSafetyPolicy.java:22`, escrito como lo lee la máquina de Java: `String.matches` ancla los dos extremos y
 * `\p{Cntrl}` son los controles ASCII, así que la clase prohibida es espacio, tabuladores, saltos, `@` y borrado.
 * `String#trim` se queda con el interior, que es lo que después viaja a Telegram.
 */
export const EMAIL_SHAPE = /^[^ \x00-\x1f\x7f@]+@[^ \x00-\x1f\x7f@]+$/;

/** `AccountSafetyPolicy.java:20-24`: `text(params,"email",254).trim()` y su forma. */
export function recoveryEmail(value: unknown): string {
  if (typeof value !== 'string' || value.length > EMAIL_MAX) refuse(SAFETY_EMAIL);
  const email = value.trim();
  if (!EMAIL_SHAPE.test(email)) refuse(SAFETY_EMAIL);
  return email;
}

/** `AccountSafetyPolicy.java:25-29`: `text(params,"code",64).trim()` y su negativa de vacío. */
export function recoveryCode(value: unknown): string {
  if (typeof value !== 'string' || value.length > CODE_MAX) refuse(SAFETY_CODE);
  const code = value.trim();
  if (!code) refuse(SAFETY_CODE);
  return code;
}

/**
 * `NativeBridge.java:1342`: `BridgePolicy.text(params,"password",256)` no exige texto —un vacío lo juzga Telegram,
 * que es quien sabe si la cuenta tiene contraseña— pero lo que llegue tiene que ser cadena y caber en 256.
 */
export function passwordField(value: unknown): string {
  if (typeof value !== 'string' || value.length > PASSWORD_MAX) refuse();
  return value;
}

/** `BridgePolicy.java:59`, la forma que `AccountSafetyPolicy.owner` da por buena antes de comparar. */
const NUMERIC_ID = /^-?(?:0|[1-9]\d{0,18})$/;

/**
 * `AccountSafetyPolicy.java:10-12`: un `accountId` que no es id se rechaza como identificador, y un id válido que ya
 * no es la cuenta activa se rechaza con la frase de la cuenta cambiada. Son dos negativas distintas en Android y lo
 * siguen siendo aquí: la primera es un formulario mal formado, la segunda es una pantalla que se quedó vieja.
 */
export function ownerProblem(accountId: unknown, selfId: string): 'ok' | 'bad-id' | 'changed' {
  if (typeof accountId !== 'string' || !NUMERIC_ID.test(accountId)) return 'bad-id';
  const active = Number(selfId);
  if (!(active > 0) || Number(accountId) !== active) return 'changed';
  return 'ok';
}

/**
 * `NativeBridge.java:240-244`: la única forma en que el estado de la contraseña llega a la pantalla, con la pista
 * recortada a 64 como la recorta `NativeSnapshot.limit` y los dos campos del código pendiente solo cuando hay código
 * pendiente. La pantalla (`RecoveryEmailSettings.tsx:31`) decide con `recoveryEmailPattern` si pinta el formulario de
 * cambio o el de verificación, así que publicar la clave con valor vacío cambiaría de pantalla.
 */
export function passwordDto(state: TdValue): TdValue {
  const pending = state.recovery_email_address_code_info;
  return {
    hasPassword: state.has_password === true,
    hint: clip(String(state.password_hint ?? ''), HINT_MAX),
    hasRecoveryEmail: state.has_recovery_email_address === true,
    hasPassport: state.has_passport_data === true,
    pendingReset: Number(state.pending_reset_date) || 0,
    ...(pending ? { recoveryEmailPattern: String(pending.email_address_pattern ?? ''), recoveryCodeLength: Number(pending.length) || 0 } : {}),
  };
}

/** `NativeBridge.java:240`: lo que `passwordDto` sabe leer, dicho en una prueba que la web sí puede hacer. */
export function passwordReadable(state: TdValue): boolean {
  return !!state && typeof state === 'object' && typeof state.has_password === 'boolean';
}

/** `NativeBridge.java:1883`: el id de la persona detrás de la conversación privada, o la negativa del grupo. */
export function privateUserId(chat: TdValue): string {
  if (chat?.type?._ !== 'chatTypePrivate') refuse(CONTACT_NOT_PRIVATE);
  return String(chat.type.user_id);
}

/** `NativeBridge.java:1883`: `user==null||user.type instanceof UserTypeBot||userId==session.selfId`. */
export function contactUnusable(user: TdValue | undefined, userId: string, selfId: string): boolean {
  return !user || user.type?._ === 'userTypeBot' || Number(userId) === Number(selfId);
}

/**
 * `NativeBridge.java:1883`: el alta se escribe con el nombre que Telegram ya tiene de esa persona, recortado a 64
 * caracteres cada parte, y con `ImportedContact("",…)` porque añadir un contacto de una conversación no añade un
 * número de teléfono.
 */
export function contactDraft(user: TdValue): { first: string; last: string } {
  const firstName = String(user.first_name ?? '');
  return {
    first: !firstName.trim() ? CONTACT_FALLBACK_NAME : clip(firstName, NAME_MAX),
    last: clip(String(user.last_name ?? ''), NAME_MAX),
  };
}
