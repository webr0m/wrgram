import { projectState } from '@wrgram/telegram';
import type { LiveChat, LiveConnectionState, LiveMessage, WebState } from '@wrgram/telegram';

/** El store no toca la red: guarda lo que la sesión ya sabe y lo proyecta. Por eso se prueba sin TDLib. */
export class WebChatStore {
  private readonly chatsById = new Map<string, LiveChat>();
  private ids: string[] = [];
  private readonly history = new Map<string, LiveMessage[]>();
  private readonly historyEnd = new Map<string, boolean>();
  private readonly olderCursor = new Map<string, string | null>();
  private active = '';
  private cursor: string | null = null;
  private selfId = '';
  private name = '';
  private auth = 'starting';
  private authReason = '';
  private connection: LiveConnectionState = 'offline';
  private error = '';
  private notice = '';
  private typing = '';
  private list: 'main' | 'archive' = 'main';
  private loading = false;
  private historyError = '';

  setSelf(id: string, name: string): void { this.selfId = id; this.name = name; }
  // El motivo se guarda tal cual: es la proyección la que decide en qué paso llega a la pantalla.
  setAuth(step: string, reason = ''): void { this.auth = step; this.authReason = reason; }
  setConnection(state: LiveConnectionState): void { this.connection = state; }
  setList(list: 'main' | 'archive'): void { this.list = list; }
  setError(text: string): void { this.error = text; }
  setNotice(text: string): void { this.notice = text; }
  setTyping(text: string): void { this.typing = text; }

  replaceChats(items: LiveChat[], nextCursor: string | null): void {
    this.chatsById.clear();
    this.ids = [];
    this.cursor = nextCursor;
    this.appendChats(items, nextCursor);
  }

  appendChats(items: LiveChat[], nextCursor: string | null): void {
    for (const chat of items) {
      if (!this.chatsById.has(chat.id)) this.ids.push(chat.id);
      this.chatsById.set(chat.id, chat);
    }
    this.cursor = nextCursor;
    this.sortIds();
  }

  upsertChat(chat: LiveChat): void {
    if (!this.chatsById.has(chat.id)) this.ids.push(chat.id);
    this.chatsById.set(chat.id, chat);
    this.sortIds();
  }

  setActive(id: string): void { this.active = id; }
  activeId(): string { return this.active; }
  hasChat(id: string): boolean { return this.chatsById.has(id); }

  replaceMessages(chatId: string, items: LiveMessage[], nextCursor: string | null = null): void {
    this.history.set(chatId, [...items].sort(byMessageId));
    this.historyEnd.set(chatId, nextCursor === null);
    this.olderCursor.set(chatId, nextCursor);
  }

  prependMessages(chatId: string, items: LiveMessage[], nextCursor: string | null): void {
    const current = this.history.get(chatId) ?? [];
    const merged = new Map<string, LiveMessage>();
    for (const message of [...items, ...current]) merged.set(message.id, message);
    this.history.set(chatId, [...merged.values()].sort(byMessageId));
    this.historyEnd.set(chatId, nextCursor === null);
    this.olderCursor.set(chatId, nextCursor);
  }

  upsertMessage(message: LiveMessage): void {
    const current = this.history.get(message.chatId) ?? [];
    const merged = new Map<string, LiveMessage>();
    for (const item of current) merged.set(item.id, item);
    merged.set(message.id, message);
    this.history.set(message.chatId, [...merged.values()].sort(byMessageId));
  }

  removeMessages(chatId: string, ids: string[]): void {
    const current = this.history.get(chatId);
    if (!current) return;
    const dead = new Set(ids);
    this.history.set(chatId, current.filter(message => !dead.has(message.id)));
  }

  /** Sin `unread` el lector solo avanzó hacia atrás (saliente): el contador entrante no se toca. */
  markRead(chatId: string, maxId: number, unread?: number): void {
    const chat = this.chatsById.get(chatId);
    if (!chat) return;
    this.chatsById.set(chatId, { ...chat, unread: unread ?? chat.unread, readOutgoingId: maxId });
  }

  setHistoryLoading(loading: boolean, error = ''): void {
    this.loading = loading;
    this.historyError = error;
  }

  chatsFor(list: string): LiveChat[] {
    const wanted = list === 'archive';
    return this.ids
      .map(id => this.chatsById.get(id))
      .filter((chat): chat is LiveChat => !!chat && (chat.archived === true) === wanted);
  }

  activeMessages(): LiveMessage[] { return this.history.get(this.active) ?? []; }
  hasMoreChats(): boolean { return this.cursor !== null; }
  chatCursor(): string | null { return this.cursor; }
  olderCursorOf(chatId: string): string | null { return this.olderCursor.get(chatId) ?? null; }

  project(): WebState {
    return projectState({
      chats: this.chatsFor(this.list),
      messages: this.activeMessages(),
      selfId: this.selfId,
      name: this.name,
      active: this.active,
      connection: this.connection,
      auth: this.auth,
      authReason: this.authReason,
      ready: this.auth === 'ready',
      busy: this.loading,
      chatsBusy: false,
      chatsEnd: !this.hasMoreChats(),
      typing: this.typing,
      error: this.error,
      notice: this.notice,
      historyLoading: this.loading,
      historyError: this.historyError,
      historyEnd: this.active === '' ? false : this.historyEnd.get(this.active) === true,
    });
  }

  private sortIds(): void {
    this.ids.sort((a, b) => {
      const left = this.chatsById.get(a);
      const right = this.chatsById.get(b);
      if (!left || !right) return 0;
      const pin = Number(right.pinned === true) - Number(left.pinned === true);
      if (pin !== 0) return pin;
      return right.lastMessageAt - left.lastMessageAt;
    });
  }
}

function byMessageId(a: LiveMessage, b: LiveMessage): number { return a.messageId - b.messageId; }
