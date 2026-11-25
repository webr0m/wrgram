import { TelegramGatewayError } from './tdlib';
import type { TdlibSession } from './tdlib';
import { normalizePhone, requireCode, requirePassword } from './login-credentials';

export type RpcErrorName = 'metodo_no_implementado' | 'sin_sesion' | 'parametro_invalido';

export class RpcError extends Error {
  constructor(readonly name: RpcErrorName, message: string, readonly statusCode = 400) { super(message); }
}

export const WEB_METHODS = [
  'state', 'chats.list', 'chats.more', 'chats.search', 'chat.open',
  'history.older', 'history.refresh', 'chat.read', 'send.text', 'typing', 'authenticate',
] as const;

// La interfaz dispara estos siete en cuanto `native` es verdadero, sin preguntar la plataforma: son el
// almacenamiento de preferencias del sistema Android y en la web no hay nada que leer. Rechazarlos sí
// llegaría al usuario: `run` captura y llama a `report` (App.tsx:228 → :175), que pinta un toast con el
// texto del error, y Ajustes los lanza cuatro del tirón al abrir (SettingsPage.tsx:169). Con `null` los
// tragan las guardas que la propia interfaz ya tiene —`value&&setAccounts(value)` (App.tsx:1575,
// SettingsPage.tsx:168, ShareInboxPanel.tsx:27), `tabs??[]` (App.tsx:202), `if(!saved) return false`
// (App.tsx:798)— y `composer.focus` ni se comprueba (RichComposer.tsx:228).
export const HOST_ONLY_METHODS = ['accounts.list', 'composer.focus', 'contacts.sync.status', 'downloads.status', 'inbox.tabs', 'inbox.tabs.set', 'notifications.status'] as const;

const IMPLEMENTED = new Set<string>(WEB_METHODS);
const HOST_ONLY = new Set<string>(HOST_ONLY_METHODS);

function text(params: Record<string, unknown>, key: string, max: number): string {
  const value = typeof params[key] === 'string' ? (params[key] as string).trim() : '';
  if (!value) throw new RpcError('parametro_invalido', `Falta «${key}».`, 400);
  if (value.length > max) throw new RpcError('parametro_invalido', `«${key}» supera los ${max} caracteres.`, 400);
  return value;
}

function rawChatId(params: Record<string, unknown>): string {
  return typeof params.chatId === 'string' ? params.chatId : typeof params.id === 'string' ? params.id : '';
}

function chatId(params: Record<string, unknown>): string {
  const value = rawChatId(params);
  if (!/^-?\d{1,20}$/.test(value)) throw new RpcError('parametro_invalido', 'Conversación no válida.', 400);
  return value;
}

/**
 * Las llamadas que salen de la interfaz sin chat explícito (el botón de bajar llama `chat.read` vacío,
 * App.tsx:494) no son un error de parámetros: la sesión usa su propia ventana activa. Rechazarlas por
 * nombre sería un toast.
 */
function optionalChatId(params: Record<string, unknown>): string {
  const value = rawChatId(params);
  return /^-?\d{1,20}$/.test(value) ? value : '';
}

function messageId(params: Record<string, unknown>): number {
  const value = Number(params.messageId ?? params.maxId ?? 0);
  return Number.isSafeInteger(value) && value > 0 ? value : 0;
}

/**
 * `authenticate` es el único nombre que la interfaz lanza sin saber qué está pidiendo Telegram: el
 * formulario de acceso manda siempre `{value}` (App.tsx:1580). El paso autoritativo lo tiene la sesión,
 * así que aquí se elige el brazo y aquí se exige la misma forma que `/v1/telegram/login/*`.
 */
async function authenticate(session: TdlibSession, value: unknown): Promise<unknown> {
  const step = session.authSnapshot().step;
  let credential: string;
  try {
    credential = step === 'phone' ? normalizePhone(value) : step === 'code' ? requireCode(value) : step === 'password' ? requirePassword(value) : '';
  } catch (error) {
    throw new RpcError('parametro_invalido', error instanceof TelegramGatewayError ? error.message : 'La credencial no tiene un formato válido.', 400);
  }
  if (!credential) throw new RpcError('parametro_invalido', 'Telegram no está pidiendo ninguna credencial en este momento.', 400);
  if (step === 'phone') await session.loginPhone(credential);
  else if (step === 'code') await session.loginCode(credential);
  else await session.loginPassword(credential);
  return session.stateSnapshot();
}

export async function handleRpc(session: TdlibSession | null, method: string, params: Record<string, unknown>): Promise<unknown> {
  if (HOST_ONLY.has(method)) return null;
  if (!IMPLEMENTED.has(method)) {
    throw new RpcError('metodo_no_implementado', `«${method}» no está disponible en el cliente web.`, 400);
  }
  if (!session) throw new RpcError('sin_sesion', 'No hay una sesión web activa.', 401);
  switch (method) {
    case 'state': return session.stateSnapshot();
    case 'chats.list': await session.selectChatList(typeof params.list === 'string' ? params.list : 'main'); return true;
    case 'chats.more': await session.moreChats(); return true;
    case 'chats.search': {
      const query = typeof params.query === 'string' ? params.query.trim() : '';
      return query ? session.searchChats(query) : [];
    }
    case 'chat.open': await session.openChat(chatId(params)); return true;
    case 'history.older': return session.loadOlder();
    case 'history.refresh': await session.refreshHistory(); return true;
    case 'chat.read': await session.readActive(optionalChatId(params), messageId(params)); return true;
    case 'send.text': await session.sendText(text(params, 'text', 4096), optionalChatId(params)); return true;
    case 'typing': await session.setActiveTyping(params.active !== false); return true;
    case 'authenticate': return authenticate(session, params.value);
  }
}

export function rpcBody(id: string, result: unknown): string { return JSON.stringify({ id, result }); }

export function rpcErrorBody(id: string, error: unknown): string {
  if (error instanceof RpcError) return JSON.stringify({ id, error: error.message, name: error.name });
  const message = error instanceof TelegramGatewayError ? error.message : 'No se pudo completar la operación.';
  return JSON.stringify({ id, error: message });
}
