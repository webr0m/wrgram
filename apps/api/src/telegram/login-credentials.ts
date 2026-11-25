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
    throw new TelegramGatewayError(400, 'Usa el formato internacional, por ejemplo +34 seguido de tu número.');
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
