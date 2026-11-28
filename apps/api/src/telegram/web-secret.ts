import type { TdValue } from './web-text';

/**
 * Ronda DZ: la política del chat secreto.
 *
 * **Qué faltaba.** La pantalla ya tenía la puerta montada —`App.tsx:814` abre el diálogo «Crear un chat secreto» y
 * manda la orden con el nombre público, y el `chat.secretState` de `App.tsx:818` pinta el estado y la huella de
 * `chat.fingerprint`, `PeerProfile.tsx:124` los resume en la ficha— y `contract.ts:30` los dos campos los tipa
 * desde hace rondas. El puente no: `chat.secret` no estaba en `WEB_METHODS`, así que la orden moría en el filtro de
 * métodos, y `tdlib.ts:344` marcaba cualquier conversación secreta como no disponible con la frase «no están
 * disponibles en este cliente web». Es decir: la interfaz ofrecía una cosa que el cliente web no hacía.
 *
 * **Qué se prueba aquí.** Que Android son tres piezas sin red —`ChatAccessPolicy.java:7` dice cuándo se escribe,
 * `NativeSnapshot.java:120` dice qué ve la pantalla y `TdSession.java:729` dice las dos negativas antes de crear
 * nada— y que la web las reproduce letra por letra. La escritura real, con sus dos lecturas (`searchPublicChat` y
 * `getUser`) y su `createNewSecretChat`, vive en `web-operations.ts`; el cache que alimenta la proyección vive en
 * `tdlib.ts`, porque Android lo llena por aviso (`TdSession.java:317`) y no por consulta.
 *
 * **Lo que no viaja.** `session.open(chat.id)` de `NativeBridge.java:511` no abre una ventana en la web: es
 * `openChat`, la misma puerta que ya usa `chat.find`. Y el `chats.put(created.id, created)` se queda en el
 * `upsertChat` de la sesión, que es donde la web ya recuerda sus filas.
 */

/** `ChatAccessPolicy.java:7`: mientras la clave no esté acordada, en un chat secreto no se escribe. */
export const secretReady = (secret: TdValue | undefined): boolean => secret?.state?._ === 'secretChatStateReady';

/** `NativeSnapshot.java:120`: los tres nombres que la pantalla sabe traducir. */
export const SECRET_STATES: Record<string, 'pending' | 'ready' | 'closed'> = {
  secretChatStatePending: 'pending', secretChatStateReady: 'ready', secretChatStateClosed: 'closed',
};

/**
 * `NativeSnapshot.java:120`: `ready`, `pending` y cualquier otra cosa es `closed`. El `else` de Android no distingue
 * estado desconocido de chat cerrado, y aquí tampoco: una fila que no dice nada útil se pinta como cerrada.
 */
export const secretStateOf = (secret: TdValue | undefined): 'pending' | 'ready' | 'closed' =>
  SECRET_STATES[String(secret?.state?._ ?? '')] ?? 'closed';

/** `NativeSnapshot.java:120`: la huella se corta en 32 bytes; con menos, la pantalla no pinta nada. */
export const SECRET_FINGERPRINT_BYTES = 32;

/**
 * `NativeSnapshot.java:120`, la rama del `keyHash`: treinta y dos números de dos dígitos hexadecimales, ocho por
 * línea. TDLib entrega `key_hash` en base64 (`secretChat` lo documenta así), así que el decode va antes del corte.
 * Un `key_hash` corto o ilegible devuelve cadena vacía, que es lo que la pantalla lee como «sin huella todavía».
 */
export function secretFingerprint(keyHash: unknown): string {
  if (typeof keyHash !== 'string' || keyHash.length === 0) return '';
  let bytes: Uint8Array;
  try {
    bytes = Uint8Array.from(Buffer.from(keyHash, 'base64'));
  } catch {
    return '';
  }
  if (bytes.length < SECRET_FINGERPRINT_BYTES) return '';
  const pairs: string[] = [];
  for (let at = 0; at < SECRET_FINGERPRINT_BYTES; at += 1) pairs.push(bytes[at].toString(16).padStart(2, '0'));
  const lines: string[] = [];
  for (let at = 0; at < pairs.length; at += 8) lines.push(pairs.slice(at, at + 8).join(' '));
  return lines.join('\n');
}

/** Las dos negativas de `TdSession.java:729`, antes de mandar `CreateNewSecretChat` a Telegram. */
export const SECRET_NOT_PERSON = 'Elige una persona, no un canal o tu propia cuenta.';   // `TdSession.java:729`
export const SECRET_NOT_HUMAN = 'Los chats secretos solo pueden crearse con personas, no con bots.';   // `:729`

/**
 * Las dos razones de lectura que la web añade y Android no tiene como cadena: en el teléfono la ventana de
 * conversación simplemente no deja escribir (`TdSession.canSend:733` responde `secretReady`), y aquí la fila
 * necesita explicar por qué, que es lo que ya hace `readOnlyReason` con los canales y los grupos cerrados.
 */
export const SECRET_WAIT_KEY = 'El cifrado extremo a extremo aún no está listo: espera a que la otra persona acepte la clave.';
export const SECRET_CLOSED = 'Este chat secreto está cerrado: Telegram ya no cifra mensajes nuevos en él.';
