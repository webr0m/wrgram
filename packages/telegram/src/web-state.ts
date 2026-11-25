import type { LiveChat, LiveMessage } from './live';

export interface WebChat {
  id: string; title: string; preview: string; date: number; unread: number; marked: boolean;
  bot: boolean; type: string; pinned: boolean; muted: boolean; archived: boolean;
  supported: boolean; inList: boolean;
}

export interface WebMessage {
  id: string; chatId: string; sender: string; text: string; date: number;
  outgoing: boolean; status: '' | 'pending' | 'failed' | 'read' | 'sent'; edited: boolean;
  reactions: { emoji: string; count: number; chosen: boolean }[];
}

export interface WebState {
  ready: boolean; auth: string; consent: boolean; busy: boolean; connection: string; online: boolean;
  error: string; notice: string; selfId: string; name: string; active: string; canSend: boolean;
  sending: boolean; uncertain: boolean; chatsBusy: boolean; chatsEnd: boolean; chats: WebChat[]; messages: WebMessage[];
  folders: { id: number; title: string }[];
  history: { loading: boolean; error: string; end: boolean; latest: boolean };
  typing: string;
  access: { checked: boolean; allowed: boolean; blocked: boolean; expiresAt: number };
}

const CONNECTION_LABELS: Record<string, string> = {
  offline: 'Sin conexión', connecting: 'Conectando', updating: 'Actualizando', connected: 'Conectado',
};

export function chatRow(chat: LiveChat): WebChat {
  return {
    id: chat.id, title: chat.title, preview: chat.preview, date: chat.lastMessageAt,
    unread: chat.unread, marked: false, bot: chat.kind === 'bot', type: chat.kind,
    pinned: chat.pinned === true, muted: chat.muted === true, archived: chat.archived === true,
    supported: true, inList: true,
  };
}

export function messageRow(message: LiveMessage): WebMessage {
  return {
    id: message.id, chatId: message.chatId, sender: message.sender, text: message.text,
    date: message.sentAt, outgoing: message.outgoing,
    status: message.kind === 'temporary' ? 'pending' : message.editedAt > 0 || message.kind === 'text' ? 'sent' : 'read',
    edited: message.editedAt > 0, reactions: [],
  };
}

export function projectState(input: {
  chats: LiveChat[]; messages: LiveMessage[]; selfId: string; name: string; active: string;
  connection: string; auth: string; ready: boolean; busy: boolean; chatsBusy: boolean;
  chatsEnd: boolean; typing: string; error: string; notice: string;
  historyLoading?: boolean; historyError?: string; historyEnd?: boolean; authReason?: string;
}): WebState {
  const active = input.chats.find(chat => chat.id === input.active);
  return {
    ready: input.ready, auth: input.auth, consent: true, busy: input.busy,
    connection: CONNECTION_LABELS[input.connection] ?? input.connection, online: input.connection === 'connected',
    error: input.auth === 'unsupported' ? (input.authReason || input.error) : input.error, notice: input.notice, selfId: input.selfId, name: input.name,
    active: input.active, canSend: active?.canSendText === true, sending: false, uncertain: false,
    chatsBusy: input.chatsBusy, chatsEnd: input.chatsEnd, chats: input.chats.map(chatRow), messages: input.messages.map(messageRow),
    folders: [],
    history: { loading: input.historyLoading === true, error: input.historyError ?? '', end: input.historyEnd === true, latest: true },
    typing: input.typing,
    access: { checked: true, allowed: true, blocked: false, expiresAt: 0 },
  };
}
