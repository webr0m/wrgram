import type { Chat, Message } from '@wrgram/core'; import type { WebChat, WebMessage } from './web-state';

export type LiveConnectionState = 'offline' | 'connecting' | 'updating' | 'connected';

export interface LiveChat extends Chat {
  accountId: string;
  /** Identificador de la foto vigente; permite detectar cambios sin descargarla. */
  photoKey?: string;
  messageScope: 'global' | 'channel';
  lastMessageAt: number;
  lastMessageId: number;
  isSelf: boolean;
  canSendText: boolean;
  /** `TdSession.canSendExpressions:745-752`, la marca con la que `NativeSnapshot.java:103` abre o cierra el selector. */
  canSendExpressions?: boolean;
  readOnlyReason?: string;
  readOutgoingId: number;
  /** TDLib los sabe y la lista los pinta; el adaptador mtcute no los rellena, así que son opcionales. */
  muted?: boolean;
  archived?: boolean; web?: Partial<WebChat>;
}

export interface LiveMessage extends Message {
  accountId: string;
  messageId: number;
  sentAt: number;
  editedAt: number;
  kind: 'text' | 'unsupported' | 'service' | 'temporary'; web?: Partial<WebMessage>;
  /**
   * `messageTopicForum.forum_topic_id` (`TdSession.java:937`, `messageTopic`): el foro guarda cada mensaje
   * dentro de un tema, y la ventana que se pinta es la del tema abierto. Sin el número la fila solo sabría
   * de qué chat viene y un tema nuevo dejaría de aparecer en su hilo.
   */
  topicId?: number;
}

export interface Page<T> { items: T[]; nextCursor: string | null }

export type TelegramEvent =
  | { type: 'connection'; state: LiveConnectionState }
  | { type: 'message'; message: LiveMessage; chat: LiveChat; edited: boolean; replaces?: number }
  | { type: 'deleted'; accountId: string; chatId: string | null; messageIds: number[] }
  | { type: 'chat'; chat: LiveChat }
  | { type: 'read'; chatId: string; outbox: boolean; maxId: number; unread: number }
  | { type: 'error'; message: string };

/** Contrato de datos de una cuenta YA autenticada. La sesión pertenece a su propietario. */
export interface TelegramAdapter {
  readonly engine: 'mtcute' | 'tdlib';
  readonly accountId: string;
  getConnectionState(): LiveConnectionState;
  getChats(cursor?: string, signal?: AbortSignal): Promise<Page<LiveChat>>;
  getMessages(chatId: string, cursor?: string, signal?: AbortSignal): Promise<Page<LiveMessage>>;
  sendMessage(chatId: string, text: string): Promise<LiveMessage>;
  markRead(chatId: string, maxId: number): Promise<void>;
  setTyping(chatId: string, active: boolean): Promise<void>;
  subscribe(listener: (event: TelegramEvent) => void): () => void;
  dispose(): void;
}
