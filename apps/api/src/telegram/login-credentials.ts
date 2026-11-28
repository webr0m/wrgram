import { TelegramGatewayError } from './tdlib';

/**
 * Las credenciales del acceso llegan por dos caminos: `/v1/telegram/login/*` y el verbo `authenticate`
 * del rpc. Los dos tienen que exigir la misma forma —si uno afloja, el navegador acepta algo que TDLib
 * rechaza dos hops más tarde y el aviso que ve la persona ya no dice qué estaba mal.
 */
export function normalizePhone(value: unknown): string {
  if (typeof value !== 'string') throw new TelegramGatewayError(400, 'Escribe el número con prefijo internacional.');
  const phone = value.replace(/[\s().-]/g, '');
  if (!/^\+[1-9]\d{6,14}$/.test(phone)) {
    throw new TelegramGatewayError(400, 'Usa el prefijo internacional, por ejemplo +34 seguido de tu número.');
  }
  return phone;
}

export function requireCode(value: unknown): string {
  if (typeof value !== 'string') throw new TelegramGatewayError(400, 'Escribe el código que envió Telegram.');
  const code = value.replace(/\s+/g, '');
  if (!/^[A-Za-z0-9-]{3,32}$/.test(code)) throw new TelegramGatewayError(400, 'El código no tiene un formato válido.');
  return code;
}

export function requirePassword(value: unknown): string {
  if (typeof value !== 'string' || value.length < 1 || value.length > 256) {
    throw new TelegramGatewayError(400, 'Escribe tu contraseña de verificación en dos pasos.');
  }
  return value;
}

/**
 * `TdSession.java:538-540`: la dirección se pasa a minúsculas antes de mirar su forma, y la forma es la
 * que Telegram acepta por correo de acceso. El `matches` de Java vale para toda la cadena, así que aquí
 * hace falta anclarla; los dos topes de 64 y 189 son los suyos, no un criterio propio.
 */
export function normalizeEmail(value: unknown): string {
  if (typeof value !== 'string') throw new TelegramGatewayError(400, 'Escribe una dirección de correo válida.');
  const email = value.trim().toLowerCase();
  if (!/^[^@\s]{1,64}@[^@\s]{1,189}\.[A-Za-z]{2,24}$/.test(email)) {
    throw new TelegramGatewayError(400, 'Escribe una dirección de correo válida.');
  }
  return email;
}

/**
 * `TdSession.java:542-544`: el único requisito antes de pedirlo es que no esté vacío —el código lo
 * decide Telegram y su largo llega con el paso—, y el tope de 256 es el del `BridgePolicy.text` con el
 * que `NativeBridge.java:527` recibe el valor.
 */
export function requireEmailCode(value: unknown): string {
  if (typeof value !== 'string') throw new TelegramGatewayError(400, 'Escribe el código que recibiste por correo.');
  const code = value.trim();
  if (!code) throw new TelegramGatewayError(400, 'Escribe el código que recibiste por correo.');
  if (code.length > 256) throw new TelegramGatewayError(400, 'El código no tiene un formato válido.');
  return code;
}
