import { projectState } from '@wrgram/telegram';
import type { LiveChat, LiveConnectionState, LiveMessage, WebAuthExtras, WebEmojiStatus, WebMedia, WebSponsored, WebState, WebTopic, WebWallet } from '@wrgram/telegram';

/** Carpeta tal y la proyecta `updateChatFolders`: la interfaz sólo necesita id, título y dos banderas. */
export interface WebFolder {
  id: number; title: string; shareable: boolean; hasLinks: boolean;
}

/** `topicWindows.size()>6` (`TdSession.java:940`): seis hilos con su ventana es lo que Android conserva. */
const TOPIC_WINDOWS = 6;
/** `HistoryWindow.LIMIT` (`HistoryWindow.java:12`): trescientas filas por ventana, ni una más. */
const WINDOW_LIMIT = 300;
/** `now - refreshedAt <= 20_000` (`HistoryWindow.java:78`): veinte segundos es lo que tarda Android en fiarse de su copia. */
const REUSE_MS = 20_000;

interface TdChatList {
  _: string;
  chat_folder_id?: number;
}

/** El store no toca la red: guarda lo que la sesión ya sabe y lo proyecta. Por eso se prueba sin TDLib. */
export class WebChatStore {
  private readonly chatsById = new Map<string, LiveChat>();
  private ids: string[] = [];
  private readonly history = new Map<string, LiveMessage[]>();
  private readonly historyEnd = new Map<string, boolean>();
  private readonly olderCursor = new Map<string, string | null>();
  /**
   * Las tres marcas que `HistoryWindow` lleva junto a sus filas (`:17-25`): `latest` dice si la ventana llega al
   * último mensaje que Telegram conoce, `anchor` es el divisor de no leídos que la pantalla pinta y
   * `refreshedAt` es la hora de la última página. Viven por ventana porque el foro y cada tema son ventanas
   * distintas del mismo chat, y cambiar de conversación no borra lo que aquella sabía.
   */
  private readonly latest = new Map<string, boolean>();
  private readonly anchor = new Map<string, string>();
  private readonly refreshedAt = new Map<string, number>();
  private active = '';
  private topic: WebTopic | null = null;
  /** `activeTopicNewest` (`TdSession.java:82`): el último id del tema, para saber si la lectura lo alcanzó. */
  private topicNewest = 0;
  private cursor: string | null = null;
  private selfId = '';
  private name = '';
  private auth = 'starting';
  private authReason = '';
  private authExtras: WebAuthExtras = {};
  private connection: LiveConnectionState = 'offline';
  private error = '';
  private notice = '';
  private typing = '';
  /**
   * Los dos conjuntos de `TdSession.java:63-64`: `sending`, el chat con un `sendMessage` en vuelo, y
   * `uncertainSends`, el chat cuyo envío venció sin que Telegram lo confirmara. Van por chat y no por pantalla
   * porque el fotograma (`NativeSnapshot.java:20`) pregunta por el de delante, igual que Android.
   */
  private readonly sending = new Set<string>();
  private readonly uncertainSends = new Set<string>();
  private list: 'main' | 'archive' = 'main';
  private folderId = 0;
  private folders: WebFolder[] = [];
  private folderTagsEnabled = false;
  private loading = false;
  private historyError = '';
  private selfPhoto?: WebMedia | null;
  /** `contract.ts:6`: el estado emoji de la cuenta propia, con el mismo `null` («Premium sin estado») que el avatar. */
  private selfStatus?: WebEmojiStatus | null;
  private sponsored: WebSponsored[] = [];
  private sponsoredError = ''; /** `TdSession.java:120`: la sesión aporta el recibo; sin lector la web no finge haber comprobado nada. */ access?: () => { checked: true; allowed: boolean; blocked: boolean; expiresAt: number }; /** `TdSession.java:90`: el saldo lo cachea la sesión, no la bandeja; sin lector la proyección cae a los ceros de `NativeSnapshot.java:49`. */ wallet?: () => WebWallet;

  setSelf(id: string, name: string): void { this.selfId = id; this.name = name; }
  /** Avatar leído de `getMe`. Se guarda `null` cuando la cuenta no tiene foto, no cuando Telegram aún no la trajo. */
  setSelfPhoto(photo: WebMedia | null): void { this.selfPhoto = photo; }
  /** Lo mismo para el estado emoji: se guarda `null` cuando `getMe` dijo Premium sin estado, no cuando aún no llegó. */
  setSelfStatus(status: WebEmojiStatus | null): void { this.selfStatus = status; }
  // El motivo se guarda tal cual: es la proyección la que decide en qué paso llega a la pantalla.
  // Con el paso nuevo se reemplazan también los campos de `NativeSnapshot.java:22-23`: Android reconstruye el
  // estado entero en cada update, así que una pista o unos términos que ya no aplican no pueden quedar colgando.
  setAuth(step: string, reason = '', extras: WebAuthExtras = {}): void { this.auth = step; this.authReason = reason; this.authExtras = extras; if (step !== 'ready') { this.sending.clear(); this.uncertainSends.clear(); } }
  setConnection(state: LiveConnectionState): void { this.connection = state; }
  /**
   * La lista activa. `TDLib` manda las carpetas por `updateChatFolders` y son ellas las que deciden qué
   * chats contiene cada `chatListFolder`, así que aquí sólo se guarda la elección de la interfaz.
   */
  setList(list: string): void {
    const folder = /^folder:(\d+)$/.exec(list);
    if (folder) { this.list = 'main'; this.folderId = Number(folder[1]); return; }
    this.folderId = 0;
    this.list = list === 'archive' ? 'archive' : 'main';
  }
  setFolders(folders: WebFolder[]): void { this.folders = folders; }
  folderList(): WebFolder[] { return this.folders; }
  setFolderTags(enabled: boolean): void { this.folderTagsEnabled = enabled; }
  folderTags(): boolean { return this.folderTagsEnabled; }
  /** Objeto `chatList` de TDLib para la lista activa; el visitante nunca nombra un tipo del esquema. */
  chatListTd(): TdChatList {
    if (this.folderId) return { _: 'chatListFolder', chat_folder_id: this.folderId };
    return { _: this.list === 'archive' ? 'chatListArchive' : 'chatListMain' };
  }
  setError(text: string): void { this.error = text; }
  setNotice(text: string): void { this.notice = text; }
  setTyping(text: string): void { this.typing = text; }

  /** `sending.add(chat)` / `sending.remove(chat)` (`TdSession.java:1119` y `:1132-1134`). */
  markSending(chatId: string, on: boolean): void { if (on) this.sending.add(chatId); else this.sending.delete(chatId); }
  /** `session.sending(session.activeChat)` (`NativeSnapshot.java:20`). */
  isSending(chatId: string): boolean { return this.sending.has(chatId); }
  /** `uncertainSends.put(chat, attempt)` tras el 408 de `TdSession.java:1135`, `:1162` y `:1189`. */
  markUncertainSend(chatId: string): void { this.uncertainSends.add(chatId); }
  uncertainSend(chatId: string): boolean { return this.uncertainSends.has(chatId); }
  /** `acknowledgeUncertain` (`TdSession.java:159`), la mano que llama «Enviar de todas formas» (`MainActivity.java:420`). */
  acknowledgeUncertainSend(chatId: string): void { this.uncertainSends.delete(chatId); }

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

  setActive(id: string): void { this.active = id; this.topic = null; this.typing = ''; this.clearSponsored(); }
  activeId(): string { return this.active; }
  hasChat(id: string): boolean { return this.chatsById.has(id); }

  /**
   * `TdSession.openTopic` (`TdSession.java:962-979`) y `closeTopic` (`:980-986`) sobre el mismo chat: el foro
   * y cada tema son ventanas distintas, así que la fila del tema abierto se guarda con su propia clave
   * (`topicKey` de `TdSession.java:936`) y `topicState()` (`:950`) viaja con ella. `null` es el foro entero.
   */
  setTopic(topic: WebTopic | null, newest = 0): void {
    this.topic = topic && topic.id ? topic : null;
    this.topicNewest = this.topic ? newest : 0;
    if (this.topic) this.openTopicWindow(this.active, this.topic.id);
  }
  /**
   * `topicWindow` (`TdSession.java:938-942`): la ventana del hilo nace vacía, porque `putMessage` (`:1090-1091`)
   * tira la fila de un tema que no tiene ventana y entre el `getForumTopic` y su respuesta ya pueden llegar
   * mensajes. La lista no guarda más de seis hilos y se desborda por el más antiguo, igual que Android.
   */
  private openTopicWindow(chatId: string, topicId: number): void {
    const key = this.threadKey(chatId, topicId);
    if (!this.history.has(key)) this.history.set(key, []);
    const hilos = [...this.history.keys()].filter(name => name.includes(':t'));
    while (hilos.length > TOPIC_WINDOWS) {
      const dead = hilos.shift();
      if (dead === undefined) break;
      this.history.delete(dead); this.historyEnd.delete(dead); this.olderCursor.delete(dead);
      this.latest.delete(dead); this.anchor.delete(dead); this.refreshedAt.delete(dead);
    }
  }
  private threadKey(chatId: string, topicId: number): string { return `${chatId}:t${topicId}`; }
  topicState(): WebTopic | null { return this.topic; }
  topicId(): number { return this.topic?.id ?? 0; }
  /** Clave de la ventana activa de un chat: el tema abierto tiene la suya, el foro la del chat. */
  windowOf(chatId: string): string { return this.topic && this.active === chatId ? this.threadKey(chatId, this.topic.id) : chatId; }

  /**
   * `TdSession.java:406-410`, la mitad del aviso que no toca la fila del chat. Si el hilo mencionado es el abierto,
   * la frontera sube —nunca baja: otro dispositivo pudo leer hace rato y TDLib manda el aviso viejo después— y el
   * contador se queda en cero en cuanto alcanza el mensaje más nuevo del tema. La ventana del hilo, abierta o no,
   * pierde el divisor cuando la lectura lo cruzó, como `clearAnchor` con el foro. Devuelve si algo cambió, que es lo
   * que decide si hay que mandar un fotograma.
   */
  topicRead(chatId: string, topicId: number, lastReadInbox: number): boolean {
    let touched = false;
    if (this.topic && this.active === chatId && this.topic.id === topicId) {
      const before = Number(this.topic.readInbox ?? '0') || 0;
      const read = Math.max(before, lastReadInbox);
      const unread = read >= this.topicNewest ? 0 : this.topic.unread ?? 0;
      if (read !== before || unread !== (this.topic.unread ?? 0)) {
        this.topic = { ...this.topic, readInbox: String(read), unread };
        touched = true;
      }
    }
    const window = this.threadKey(chatId, topicId);
    const anchor = Number(this.anchor.get(window) ?? '0');
    if (anchor > 0 && lastReadInbox >= anchor) { this.anchor.set(window, '0'); touched = true; }
    return touched;
  }

  /**
   * Los anuncios pertenecen al chat abierto: TDLib los pide por chat, así que cambiar de conversación los
   * retira antes de que llegue la respuesta nueva. El aviso de fallo viaja con la lista por el mismo motivo.
   */
  setSponsored(ads: WebSponsored[], error = ''): void { this.sponsored = ads; this.sponsoredError = error; }
  sponsoredList(): WebSponsored[] { return this.sponsored; }
  sponsoredFailure(): string { return this.sponsoredError; }
  clearSponsored(): void { this.sponsored = []; this.sponsoredError = ''; }

  replaceMessages(chatId: string, items: LiveMessage[], nextCursor: string | null = null): void {
    const window = this.windowOf(chatId);
    this.history.set(window, [...items].sort(byMessageId));
    this.historyEnd.set(window, nextCursor === null);
    this.olderCursor.set(window, nextCursor);
    // `merge` (`HistoryWindow.java:93-97`): una página que no es de «más atrás» es la última que Telegram conoce,
    // así que el ancla deja de estar colgada de un hueco y la ventana vuelve a estar al día.
    this.latest.set(window, true);
    this.refreshedAt.set(window, Date.now());
  }

  /**
   * `merge` (`HistoryWindow.java:92-100`): la página vieja se pega delante de lo ya cargado y la ventana no pasa
   * de sus trescientas filas —por eso el `pollLastEntry` de `:99`, que es lo último que se entra por arriba
   * cuando se sube—. Al empujar el techo hacia abajo la ventana deja de ser la última, que es lo que
   * `latest = false` de la misma línea le dice a la flecha de la pantalla.
   */
  prependMessages(chatId: string, items: LiveMessage[], nextCursor: string | null): void {
    const window = this.windowOf(chatId);
    const current = this.history.get(window) ?? [];
    const merged = new Map<string, LiveMessage>();
    for (const message of [...items, ...current]) merged.set(message.id, message);
    const rows = [...merged.values()].sort(byMessageId);
    if (rows.length > WINDOW_LIMIT) {
      // `:99`: en una página de «más atrás» se paga por arriba (`pollLastEntry`), que es lo último que se entra
      // al subir —soltar el techo es justamente lo que hace que la ventana deje de ser la última.
      rows.length = WINDOW_LIMIT;
      this.latest.set(window, false);
    }
    this.history.set(window, rows);
    this.historyEnd.set(window, nextCursor === null);
    this.olderCursor.set(window, nextCursor);
    this.refreshedAt.set(window, Date.now());
  }

  /**
   * `jump` (`HistoryWindow.java:65-72`): la ventana se tira entera y se rellena con la página del salto, que
   * además la deja de cargar (`loading = false` de `:69`). `end` pasa a `false` (`:69`) porque lo que había
   * debajo ya no está, `latest` es lo que quien salta declaró y el
   * ancla solo se queda si su fila está dentro de lo nuevo —`items.containsKey(anchorId)` de `:70`—, porque un
   * divisor sin mensaje al que ir sería una raya en el aire.
   */
  jumpWindow(chatId: string, items: LiveMessage[], anchor: number, atLatest: boolean): void {
    const window = this.windowOf(chatId);
    const rows = [...items].sort(byMessageId);
    this.history.set(window, rows);
    this.loading = false;
    this.historyEnd.set(window, false);
    this.olderCursor.set(window, rows.length ? String(rows[0].messageId) : null);
    this.latest.set(window, atLatest);
    this.anchor.set(window, anchor > 0 && rows.some(message => message.messageId === anchor) ? String(anchor) : '0');
    this.refreshedAt.set(window, Date.now());
  }

  /**
   * `newer` (`HistoryWindow.java:80-90`): la página nueva se pega por encima del cursor y la ventana sigue
   * teniendo su techo de trescientas, que aquí se recorta por arriba (`pollFirstEntry`, `:85`). Las tres
   * salidas de `:86-88` están bajo el mismo `connected` de Android: sin conexión la ventana no se declara al
   * día ni se da por esperada, solo se guarda lo que Telegram trajo. `loading = false` de `:82` recae dentro de
   * este método porque la web hace el `beginNewer` y el `newer` en la misma llamada.
   */
  appendNewer(chatId: string, items: LiveMessage[], reachedLatest: boolean, knownNewer: boolean): void {
    const window = this.windowOf(chatId);
    this.loading = false;
    const current = this.history.get(window) ?? [];
    const cursor = current.length ? current[current.length - 1].messageId : 0;
    const merged = new Map<string, LiveMessage>();
    for (const message of current) merged.set(message.id, message);
    let added = 0;
    for (const message of items) if (message.messageId > cursor) { merged.set(message.id, message); added++; }
    const rows = [...merged.values()].sort(byMessageId);
    if (rows.length > WINDOW_LIMIT) rows.splice(0, rows.length - WINDOW_LIMIT);
    this.history.set(window, rows);
    if (this.connection !== 'connected') {
      // `:88`: sin conexión una página vacía no es prueba de final, es la espera que Android nombra.
      if (!items.length) this.historyError = 'Esperando red o sincronización. Puedes reintentar.';
    } else if (reachedLatest || (added === 0 && !knownNewer)) {
      this.latest.set(window, true);
    } else if (added === 0) {
      // Con el hueco sabido y la página vacía, lo que escribe Android es su frase de reintento (`:87`).
      this.historyError = 'Telegram aún no devolvió los mensajes siguientes. Puedes reintentar.';
    }
    this.refreshedAt.set(window, Date.now());
  }

  /** `HistoryWindow.java:25`: el divisor que la pantalla pinta; `'0'` es ningún divisor. */
  anchorOf(chatId: string): string { return this.anchor.get(this.windowOf(chatId)) ?? '0'; }
  /** `resetAnchor` (`HistoryWindow.java:76`): reabrir la conversación que ya estaba delante deja el divisor donde estaba. */
  resetAnchor(chatId: string): void { this.anchor.set(this.windowOf(chatId), '0'); }
  /** `clearAnchor(readBoundary)` (`HistoryWindow.java:73-75`): la lectura alcanzó el divisor, así que ya no hay nada que separar. */
  clearAnchor(chatId: string, readBoundary: number): void {
    const window = this.windowOf(chatId);
    const anchor = Number(this.anchor.get(window) ?? '0');
    if (anchor > 0 && readBoundary >= anchor) this.anchor.set(window, '0');
  }
  /** `latest` de la ventana: sin marca Android la considera al día (`HistoryWindow.java:18`). */
  historyLatestOf(chatId: string): boolean { return this.latest.get(this.windowOf(chatId)) !== false; }
  /**
   * `canReuseLatest` (`HistoryWindow.java:77-79`): la copia sirve si está cargada, es la última, no está
   * desactualizada y no tiene veinte segundos. `!stale` es el `stale = !connected` de `:82`, y `waitingRetry` no
   * tiene espejo: la web espera sus reintentos dentro de la misma llamada, así que nunca hay uno pendiente.
   */
  canReuseLatest(chatId: string, now = Date.now()): boolean {
    const window = this.windowOf(chatId);
    if (!this.history.has(window) || this.loading) return false;
    if (this.latest.get(window) === false || this.connection !== 'connected') return false;
    return now - (this.refreshedAt.get(window) ?? 0) <= REUSE_MS;
  }
  /**
   * `TdSession.java:985`, la comprobación con la que Android sale de un hilo: le basta con que la ventana del foro
   * esté cargada y no venga de una desconexión. No mira `latest` ni los veinte segundos, así que un foro abierto en
   * su primer no leído conserva su divisor al cerrar el tema —`canReuseLatest` lo habría tirado y vuelta al final—.
   */
  reusableOnClose(chatId: string): boolean {
    const window = this.windowOf(chatId);
    return this.history.has(window) && !this.loading && this.connection === 'connected';
  }

  upsertMessage(message: LiveMessage): void {
    // `putMessage` (`TdSession.java:1084-1092`): la fila va a la ventana de SU tema, nunca a la del foro, y solo
    // si esa ventana ya se abrió. Un tema cerrado tras la última lectura no se rellena a medias: su historial
    // vuelve entero con `getForumTopicHistory` cuando la persona entra.
    const window = message.topicId ? this.threadKey(message.chatId, message.topicId) : message.chatId;
    // `message -> { putMessage(message); uncertainSends.remove(chat, attempt); }` (`TdSession.java:1138`, `:1160`,
    // `:1193`): el propio aviso de Telegram es lo que deshace la duda, antes de mirar si la fila entra en la ventana.
    if (message.outgoing) this.uncertainSends.delete(message.chatId);
    const current = this.history.get(window) ?? [];
    const known = current.some(item => item.id === message.id);
    // `:1086-1089`: el tema abierto apunta lo que llega después de su marca y cuenta lo entrante —antes de mirar
    // si la ventana existe, que es el orden de Android—. La web no suma dos veces la misma fila: Android sí, y un
    // `updateMessageEdited` del tema habría subido el contador sin que nadie escribiera.
    if (message.topicId === this.topicId() && message.chatId === this.active) {
      if (message.messageId > this.topicNewest) this.topicNewest = message.messageId;
      if (!known && !message.outgoing) this.topic = { ...this.topic!, unread: (this.topic?.unread ?? 0) + 1 };
    }
    if (message.topicId && !this.history.has(window)) return;
    // `putMessage` (`HistoryWindow.java:101-107`): en una ventana anclada lo que llega vivo por encima de su techo
    // no se inserta —rellenaría el hueco que todavía no se leyó—; se pide con `history.newer`.
    if (this.latest.get(window) === false && current.length && message.messageId > current[current.length - 1].messageId) return;
    const merged = new Map<string, LiveMessage>();
    for (const item of current) merged.set(item.id, item);
    merged.set(message.id, message);
    const rows = [...merged.values()].sort(byMessageId);
    if (rows.length > WINDOW_LIMIT) rows.splice(0, rows.length - WINDOW_LIMIT);
    this.history.set(window, rows);
  }

  /** `topicWindows.remove` (`TdSession.java:997`): el tema borrado deja de existir y su ventana también. */
  dropTopicWindow(chatId: string, topicId: number): void {
    const window = this.threadKey(chatId, topicId);
    this.history.delete(window);
    this.historyEnd.delete(window);
    this.olderCursor.delete(window);
    this.latest.delete(window); this.anchor.delete(window); this.refreshedAt.delete(window);
  }

  removeMessages(chatId: string, ids: string[]): void {
    const dead = new Set(ids);
    const windows = new Set([this.threadKey(chatId, this.topicId()), chatId]);
    for (const window of windows) {
      const current = this.history.get(window);
      if (!current) continue;
      this.history.set(window, current.filter(message => !dead.has(message.id)));
    }
  }

  /**
   * `TdSession.java:361-364`: con cada persona Android redibuja bandeja e historial enteros, porque la fila del
   * mensaje lleva su chapa de Premium, su estado emoji y su avatar (`NativeSnapshot.java:148-151`, `:226`). La web
   * no puede redibujar a ciegas: sus ventanas las llena una página de `getChatHistory` y no guarda las filas crudas,
   * así que se repinta lo que ya está en memoria y solo las tres claves que dependen de la persona. La llave es
   * `authorId`, que `mapTdMessage` escribe con cada fila (`tdlib.ts:308`).
   */
  paintSender(userId: string, patch: { premium?: unknown; emojiStatus?: WebEmojiStatus | null; photo?: WebMedia | null }): boolean {
    if (!userId) return false;
    let touched = false;
    for (const [window, rows] of this.history) {
      let changed = false;
      const next = rows.map(message => {
        if (message.web?.authorKind !== 'user' || String(message.web.authorId ?? '') !== userId) return message;
        const web = { ...message.web } as Record<string, unknown>;
        const set = (key: string, value: unknown) => {
          if (value === undefined) return;
          const current = web[key];
          if (value === null || value === false) { if (current === undefined) return; delete web[key]; changed = true; return; }
          const same = typeof value === 'object' && typeof current === 'object' && current !== null
            && (value as WebEmojiStatus).customEmojiId === (current as WebEmojiStatus).customEmojiId
            && (value as WebEmojiStatus).expiration === (current as WebEmojiStatus).expiration;
          if (current === value || same) return;
          web[key] = value; changed = true;
        };
        set('senderPremium', patch.premium); set('senderEmojiStatus', patch.emojiStatus); set('senderPhoto', patch.photo);
        return changed ? { ...message, web } as LiveMessage : message;
      });
      if (changed) { this.history.set(window, next); touched = true; }
    }
    return touched;
  }

  /** Sin `unread` el lector solo avanzó hacia atrás (saliente): el contador entrante no se toca. */
  markRead(chatId: string, maxId: number, unread?: number): void {
    const chat = this.chatsById.get(chatId);
    if (!chat) return;
    this.chatsById.set(chatId, { ...chat, unread: unread ?? chat.unread, readOutgoingId: maxId });
    // `updateChatReadInbox` (`TdSession.java:405`): la marca que alcanza el divisor se lo lleva, y con él la raya
    // de «Mensajes nuevos». `:410` hace lo mismo sobre la ventana del tema abierto.
    this.clearAnchor(chatId, maxId);
    // `TdSession.java:408`: la marca de lectura del tema es aparte de la del chat, y al alcanzar lo último
    // que el tema tenía el contador se queda en cero. Sin el tema abierto no hay nada que apuntar.
    if (this.topic && this.active === chatId && maxId > Number(this.topic.readInbox ?? 0)) {
      this.topic = { ...this.topic, readInbox: String(maxId), ...(this.topicNewest !== 0 && this.topicNewest <= maxId ? { unread: 0 } : {}) };
    }
  }

  setHistoryLoading(loading: boolean, error = ''): void {
    this.loading = loading;
    this.historyError = error;
  }
  /** `HistoryWindow.loading` (`:17`): la ventana está pidiendo una página. */
  isLoading(): boolean { return this.loading; }
  /** `activeTopicNewest` (`TdSession.java:82`): el último id del tema abierto, 0 si no hay tema. */
  topicNewestId(): number { return this.topicNewest; }

  /**
   * En una carpeta el orden y el contenido los decide TDLib (su `chatListFolder` ya trae los archivados que
   * la carpeta admite), así que aquí no se filtra por `archived`: se devuelve lo que la lista cargó.
   */
  chatsFor(list: string): LiveChat[] {
    const wanted = list === 'archive' ? false : list === 'main' ? true : null;
    if (wanted === null) return this.ids.map(id => this.chatsById.get(id)).filter((chat): chat is LiveChat => !!chat);
    return this.ids
      .map(id => this.chatsById.get(id))
      .filter((chat): chat is LiveChat => !!chat && (chat.archived === true) !== wanted);
  }

  activeMessages(): LiveMessage[] { return this.history.get(this.windowOf(this.active)) ?? []; }
  hasMoreChats(): boolean { return this.cursor !== null; }
  chatCursor(): string | null { return this.cursor; }
  olderCursorOf(chatId: string): string | null { return this.olderCursor.get(this.windowOf(chatId)) ?? null; }

  project(): WebState {
    return projectState({
      chats: this.chatsFor(this.activeList()),
      messages: this.activeMessages(),
      selfId: this.selfId,
      name: this.name,
      active: this.active,
      connection: this.connection,
      auth: this.auth,
      authReason: this.authReason,
      ready: this.auth === 'ready',
      busy: this.loading,
      chatsBusy: this.chatsLoading,
      chatsEnd: !this.hasMoreChats(),
      typing: this.typing,
      // Las dos del envío: `NativeSnapshot.java:20` pregunta `sending(session.activeChat)` y `uncertain(session.activeChat)`.
      sending: this.sending.has(this.active), uncertain: this.uncertainSends.has(this.active),
      error: this.error,
      notice: this.notice,
      historyLoading: this.loading,
      historyError: this.historyError,
      historyEnd: this.active === '' ? false : this.historyEnd.get(this.windowOf(this.active)) === true,
      historyLatest: this.active === '' ? true : this.historyLatestOf(this.active),
      historyAnchor: this.active === '' ? '0' : this.anchorOf(this.active),
      topic: this.topic,
      folders: this.folders, profilePhoto: this.selfPhoto, selfEmojiStatus: this.selfStatus,
      authExtras: this.authExtras,
      sponsored: this.sponsored, sponsoredError: this.sponsoredError, access: this.access?.(), wallet: this.wallet?.(),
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
  /**
   * Quién escribe el techo de la ventana: la carga entera lo pone en `true`, el salto al primer no leído en lo
   * que Telegram alcanzó (`HistoryWindow.java:69`) y la búsqueda por mensaje lo deja en `false` hasta que
   * `history.newer` complete el hueco.
   */
  setHistoryLatest(chatId: string, value: boolean): void { this.latest.set(this.windowOf(chatId), value); }
  activeList(): string { return this.folderId ? `folder:${this.folderId}` : this.list; }
  private chatsLoading = false;
  setChatsLoading(value: boolean): void { this.chatsLoading = value; }
}

function byMessageId(a: LiveMessage, b: LiveMessage): number { return a.messageId - b.messageId; }
