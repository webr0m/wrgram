import type { LiveChat, LiveConnectionState, LiveMessage } from './live';
import type { WebState } from './web-state';
export interface WebCallSummary { id:number; peer:string; name:string; outgoing:boolean; video:boolean; state:string; received:boolean; emojis:string[] }
export type WebCallEvent = {type:'call';call:WebCallSummary|null} | {type:'callSignal';callId:number;data:string};

/** Estado de autenticación que el backend TDLib comparte con el navegador. */
export type TelegramWebStep =
  | 'starting'
  | 'phone'
  | 'code'
  | 'email'
  | 'emailCode'
  | 'registration'
  | 'password'
  | 'ready'
  | 'closed'
  | 'unsupported'
  | 'qr';

export interface TelegramWebAuth {
  enabled: boolean;
  active: boolean;
  step: TelegramWebStep;
  displayName?: string;
  accountId?: string;
  codeLength?: number;
  codeType?: string;
  codeTimeout?: number;
  passwordHint?: string;
  /** `AuthorizationStateWaitPassword.hasRecoveryEmailAddress`: si el formulario puede ofrecer «Recuperar contraseña». */
  recoveryAvailable?: boolean;
  /** `AuthorizationStateWaitPassword.recoveryEmailAddressPattern`, vacío hasta que Telegram manda el correo. */
  recoveryPattern?: string;
  /** `AuthorizationStateWaitEmailCode.codeInfo.emailAddressPattern` (`NativeSnapshot.java:21`): la máscara del correo que recibe el código. */
  emailPattern?: string;
  /** `AuthorizationStateWaitRegistration.terms_of_service`: el texto que el registro tiene que poder leer. */
  terms?: string;
  minAge?: number;
  unsupportedReason?: string; /** `NativeSnapshot.java:24`: el PNG del QR de acceso, ya en base sesenta y cuatro; el enlace `tg://login?` crudo nunca sale del gateway. */ qrImage?: string;
}

export interface TelegramWebStatus {
  enabled: boolean;
  reason?: string;
}

export interface TelegramWebSessionResponse {
  enabled: boolean;
  active: boolean;
  auth?: TelegramWebAuth; /** `NativeBridge.java:120`: las cuatro rutas de sesión no pasan por el muro, así que el cliente web lee aquí el recibo para saber si tiene que pedirlo antes de escribir el número. */ access?: { checked: true; allowed: boolean; blocked: boolean; expiresAt: number };
}

/** Eventos que el gateway envía por SSE; nunca incluyen credenciales ni secretos. */
export type TelegramWebEvent =
  | WebCallEvent
  | { type: 'auth'; auth: TelegramWebAuth }
  | { type: 'state'; state: WebState }
  | { type: 'connection'; state: LiveConnectionState }
  /** `TdSession.java:473-475`: cuando el envío se confirma, la fila provisional sale de la ventana y entra la definitiva. */
  | { type: 'message'; message: LiveMessage; chat: LiveChat; edited: boolean; replaces?: number }
  | { type: 'deleted'; accountId: string; chatId: string | null; messageIds: number[] }
  | { type: 'read'; chatId: string; outbox: boolean; maxId: number; unread: number }
  | { type: 'error'; message: string };
