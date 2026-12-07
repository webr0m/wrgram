import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Ronda DM: la ventana se abre donde están los no leídos y, desde ahí, baja.
 *
 * **Qué faltaba.** La web entraba siempre por la última página de la conversación. El puente abre de otra manera
 * (`TdSession.java:782-785`): si el chat declara no leídos, la ventana se planta en el primero de ellos
 * (`:795-831`), guarda el divisor (`HistoryWindow.java:69-70`) y deja debajo un hueco que `history.newer`
 * (`:1063-1083`) va cerrando tramo a tramo. En la web `history.newer` además estaba delegado al despacho con un
 * contrato que no era el del puente (`NativeBridge.java:748` no lee parámetros), así que el botón
 * «Cargar mensajes siguientes» de `App.tsx:1287` nunca pidió nada. Y las dos claves con las que la pantalla
 * decide —`latest` y `anchor` de `NativeSnapshot.java:38`— no salían en el fotograma.
 *
 * **Qué se prueba aquí.** Que las tres órdenes de la ventana salen de su línea del puente y siguen la agenda sin
 * parámetros; que el snapshot proyecta `latest`, `anchor` y `readInbox` y que el contrato de la interfaz los
 * declara; que los cuatro números del divisor (`unreadOffset`, `firstAfter`, `firstUnreadFromEnd`, `newestId`)
 * están medidos sobre las mismas líneas de Android; que abrir prueba el no leído antes de mirar la copia; que las
 * tres marcas viven por ventana, con su techo de trescientas; que el tramo siguiente pide `-40/40` desde el techo
 * de la suya; y que la pantalla ya hacía su parte. Las divergencias —el reintento esperado dentro de la llamada,
 * `waitingRetry` sin espejo y la comprobación más floja al cerrar un hilo— están citadas donde se producen.
 */

const rows = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const text = (path: string) => rows(path).join('\n');
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const puente = rows(`${javaDir}NativeBridge.java`);
const sesion = rows(`${javaDir}TdSession.java`);
const ficha = rows(`${javaDir}NativeSnapshot.java`);
const ventana = rows(`${javaDir}HistoryWindow.java`);
const politica = rows(`${javaDir}BridgePolicy.java`);
const agenda = rows('../../api/src/telegram/rpc.ts');
const mapa = rows('../../api/src/telegram/tdlib.ts');
const almacn = rows('../../api/src/telegram/web-store.ts');
const despacho = text('../../api/src/telegram/web-operations.ts');
const estado = rows('../../../packages/telegram/src/web-state.ts');
const contrato = rows('./contract.ts');
const aplicacion = rows('./App.tsx');
const andamio = rows('./preview.ts');
const borde = rows('../../edge/src/index.ts');

/** Leo la línea citada, para que un número suelto no valga como prueba. */
function linea(filas: string[], at: number, aguja: string): string {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  if (fila === undefined) throw new Error(`Falta la línea ${at}`);
  expect(fila, `línea ${at}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}

describe('las tres órdenes de la ventana salen del puente, cada una de su línea', () => {
  it('la del tramo siguiente no lee parámetros y contesta cierto', () => {
    linea(puente, 747, 'case "history.older":session.loadHistory();a.ok(true);break;');
    linea(puente, 748, 'case "history.newer":session.loadNewer();a.ok(true);break;');
    linea(puente, 749, 'case "history.refresh":session.refreshHistory();a.ok(true);break;');
    linea(politica, 30, '"history.newer"');
    const arm = linea(agenda, 302, "case 'history.newer': await session.loadNewer(); return true;");
    expect(arm).not.toContain('params');
  });
  it('el brazo delegado del despacho se borró con su contrato', () => {
    // Con la orden resuelta en la sesión, un segundo brazo en `web-operations.ts` sería código muerto.
    expect(despacho).not.toContain("case 'history.newer'");
    expect(despacho).not.toContain('history.newer');
  });
});

describe('el fotograma lleva las dos marcas que la pantalla pinta', () => {
  it('la ventana del puente escribe latest, anchor y readInbox', () => {
    linea(ficha, 38, '.put("latest",history==null||history.latest).put("anchor",String.valueOf(history==null?0:history.anchor))');
    linea(ficha, 91, 'put("readInbox",String.valueOf(chat.lastReadInboxMessageId))');
  });
  it('la proyección web las declara y las saca del almacén', () => {
    linea(estado, 163, 'history: { loading: boolean; error: string; end: boolean; latest: boolean; anchor: string };');
    linea(estado, 250, 'historyLatest?: boolean; historyAnchor?: string;');
    linea(estado, 269, "anchor: input.historyAnchor ?? '0' },");
    linea(estado, 10, 'readInbox?: string;');
    linea(almacn, 466, "historyLatest: this.active === '' ? true : this.historyLatestOf(this.active),");
    linea(almacn, 467, "historyAnchor: this.active === '' ? '0' : this.anchorOf(this.active),");
    linea(mapa, 465, 'readInbox: String(positiveNumber(chat.last_read_inbox_message_id)),');
  });
  it('el contrato de la interfaz ya las pedía', () => {
    linea(contrato, 30, 'readInbox?:string;');
    linea(contrato, 210, 'latest: boolean; anchor?:string }');
    // La web no finge `initialRetry`: es el `waitingRetry` del puente (`HistoryWindow.java:23`) y aquí no existe.
    expect(estado.join('\n')).not.toContain('initialRetry');
  });
});

describe('los cuatro números del divisor, medidos sobre el puente', () => {
  it('Android los tiene `static` para poder medirlos solos', () => {
    linea(sesion, 867, 'static int unreadOffset(int unread, boolean hasBoundary) {');
    linea(sesion, 869, 'return -Math.min(Math.max(unread, 0) + 1, 99);');
    linea(sesion, 871, 'private static long firstAfter(TdApi.Message[] page, long boundary) {');
    linea(sesion, 877, 'static long firstUnreadFromEnd(TdApi.Message[] page, int unread) {');
    linea(sesion, 889, 'while (skip-- > 0 && incoming.size() > 1) incoming.pollLast();');
    linea(sesion, 892, 'private static long newestId(TdApi.Message[] page) {');
  });
  it('la web exporta los dos que se prueban sin sesión', () => {
    linea(mapa, 2349, 'export function unreadOffset(unread: number, hasBoundary: boolean): number {');
    linea(mapa, 2373, 'export function firstUnreadFromEnd(page: TdObject[], unread: number): number {');
    expect(text('../../api/src/telegram/web-unread.test.ts')).toContain("expect(unreadOffset(3, true)).toBe(-4)");
    expect(text('../../api/src/telegram/web-unread.test.ts')).toContain("expect(firstUnreadFromEnd([td(10), td(11), td(12)], 2)).toBe(11)");
  });
});

describe('abrir entra por el primer no leído, antes de mirar la copia', () => {
  it('el ternario del puente prueba el ancla, luego la copia, luego la página', () => {
    for (const [at, aguja] of [[772, 'if (openAtUnread(existing)) loadUnread(id, existing);'], [773, 'else if (loaded == null || !loaded.canReuseLatest(SystemClock.elapsedRealtime())) fetchHistory(false);'], [774, 'else { loaded.resetAnchor(); emit("history-state"); }'],
      [783, 'else if (openAtUnread(chat)) loadUnread(id, chat);'], [784, 'else if (!window.canReuseLatest(SystemClock.elapsedRealtime())) fetchHistory(false);'], [785, 'else window.resetAnchor();']] as [number, string][]) {
      linea(sesion, at, aguja);
    }
    linea(sesion, 791, 'return chat != null && chat.unreadCount > 0 && chat.lastMessage != null');
  });
  it('la web reproduce el orden, no el de la ronda anterior', () => {
    linea(mapa, 739, 'else if (this.openAtUnread(live)) await this.loadUnread(chatId, live);');
    linea(mapa, 740, 'else if (this.store.canReuseLatest(chatId)) { this.store.resetAnchor(chatId); this.pushState(); }');
    linea(mapa, 741, 'else await this.loadWindow(chatId, null);');
    expect(mapa.findIndex(row => row.includes('this.openAtUnread(live)) await this.loadUnread')))
      .toBeLessThan(mapa.findIndex(row => row.includes('this.store.canReuseLatest(chatId)) { this.store.resetAnchor')));
  });
  it('la página se pide con el offset negativo de `unreadOffset`', () => {
    linea(sesion, 810, 'final int offset = unreadOffset(unread, hasBoundary);');
    linea(sesion, 812, 'historyQuery(chatId, boundary, offset, 100)');
    linea(sesion, 826, 'boolean reached = !hasBoundary || (newest > 0 && newestId(result.messages) >= newest);');
    linea(sesion, 828, 'firstAfter(messages, boundary)');
    linea(mapa, 984, 'const offset = unreadOffset(unread, boundary > 0);');
    linea(mapa, 999, 'this.store.jumpWindow(chatId, rows, firstAfter(raw, boundary), !boundary || (newest > 0 && newestId(raw) >= newest));');
  });
  it('la página corta se reintenta dos veces, con los dos plazos', () => {
    linea(sesion, 817, 'if (messages.length <= 1 && unread > 1 && attempt < 2) {');
    linea(sesion, 819, 'attempt == 0 ? 300 : 800);');
    // La web espera dentro de su propio `await`: no tiene la cola diferida del hilo principal de Android.
    linea(mapa, 990, 'await new Promise<void>(resolve => setTimeout(resolve, attempt === 0 ? 300 : 800));');
  });
  it('sin frontera el divisor se busca hacia atrás, con los no leídos descontados', () => {
    linea(sesion, 822, 'if (!hasBoundary && messages.length > 0) {');
    linea(sesion, 842, 'if (incoming >= remaining || oldest == Long.MAX_VALUE) {');
    linea(sesion, 851, 'final int left = remaining - incoming;');
    linea(sesion, 856, 'if (olderPage.length > 0) locateUnreadFromEnd(chatId, topic, window, read, olderPage, left, false);');
    linea(mapa, 995, 'if (!boundary && raw.length > 0) { await this.locateUnreadFromEnd(chatId, topic, raw, unread, true); return; }');
    linea(mapa, 1027, 'this.store.jumpWindow(chatId, rows, firstUnreadFromEnd(current, left), latest);');
  });
  it('el destino no cambia mientras se espera', () => {
    linea(sesion, 806, 'if (!window.current(read) || activeChat != chatId || activeTopic != topic) return;');
    linea(mapa, 950, 'return this.store.activeId() === chatId && this.store.topicId() === topic;');
  });
});

describe('las tres marcas viven por ventana, HistoryWindow a HistoryWindow', () => {
  it('el puente las declara junto a sus filas', () => {
    linea(ventana, 12, 'static final int LIMIT = 300;');
    linea(ventana, 18, 'boolean latest = true, newerEnd = true;');
    linea(ventana, 25, 'long anchor;');
    linea(ventana, 69, 'loading = false; loaded = true; end = false; stale = !connected; latest = atLatest;');
    linea(ventana, 70, 'anchor = anchorId > 0 && items.containsKey(anchorId) ? anchorId : 0;');
    linea(ventana, 74, 'if (anchor > 0 && readBoundary >= anchor) anchor = 0;');
    linea(ventana, 76, 'void resetAnchor() { anchor = 0; }');
    linea(ventana, 78, 'return loaded && !loading && !waitingRetry && latest && !stale && now - refreshedAt <= 20_000;');
  });
  it('el almacén web tiene las mismas, con su techo', () => {
    linea(almacn, 12, 'const WINDOW_LIMIT = 300;');
    linea(almacn, 14, 'const REUSE_MS = 20_000;');
    linea(almacn, 246, 'jumpWindow(chatId: string, items: LiveMessage[], anchor: number, atLatest: boolean): void {');
    linea(almacn, 254, "this.anchor.set(window, anchor > 0 && rows.some(message => message.messageId === anchor) ? String(anchor) : '0');");
    linea(almacn, 290, 'anchorOf(chatId: string): string');
    linea(almacn, 292, 'resetAnchor(chatId: string): void');
    linea(almacn, 294, 'clearAnchor(chatId: string, readBoundary: number): void {');
    linea(almacn, 306, 'canReuseLatest(chatId: string, now = Date.now()): boolean {');
    linea(almacn, 410, 'this.clearAnchor(chatId, maxId);');
    // `merge` (`:99`) paga hacia atrás con `pollLastEntry`: el techo, no el suelo.
    linea(ventana, 99, 'if (read.older) { items.pollLastEntry(); latest = false; } else items.pollFirstEntry();');
    linea(almacn, 230, 'rows.length = WINDOW_LIMIT;');
  });
  it('lo que llega vivo por encima del hueco no rellena el hueco', () => {
    linea(ventana, 104, 'if (!latest && !items.isEmpty() && message.id > items.lastKey()) { stale = true; return; }');
    linea(almacn, 342, 'if (this.latest.get(window) === false && current.length && message.messageId > current[current.length - 1].messageId) return;');
  });
  it('cerrar el hilo no tira el divisor del foro', () => {
    // `:985` es más floja que `canReuseLatest`: no mira `latest` ni los veinte segundos, y esa es la marca que
    // conserva la raya de «Mensajes nuevos» al salir de un tema.
    linea(sesion, 985, 'if(window==null||!window.loaded||window.stale||window.waitingRetry)fetchHistory(false);else emit("history-jump");');
    linea(mapa, 792, 'if (!this.store.reusableOnClose(chatId)) await this.loadWindow(chatId, null);');
    linea(almacn, 317, 'reusableOnClose(chatId: string): boolean {');
  });
});

describe('el tramo siguiente baja desde el techo de la ventana', () => {
  it('Android aborta con la ventana cargando o ya al día', () => {
    linea(sesion, 1067, 'if (window == null || window.loading || window.latest || window.newerEnd) return;');
    linea(sesion, 1071, 'final long newest = topic != 0 ? activeTopicNewest : chat != null && chat.lastMessage != null ? chat.lastMessage.id : 0;');
    linea(sesion, 1074, 'historyQuery(id, read.cursor, -40, 40)');
    linea(sesion, 1078, 'boolean reached = newest > 0 && newestId(result.messages) >= newest;');
    linea(ventana, 84, 'if (message != null && message.chatId == chatId && message.id > read.cursor');
    linea(ventana, 86, 'if (connected && (reachedLatest || (added == 0 && !knownNewer))) { latest = true; newerEnd = true; }');
    linea(ventana, 87, 'Telegram aún no devolvió los mensajes siguientes. Puedes reintentar.');
  });
  it('la web pide los mismos cuarenta y escribe la misma frase', () => {
    linea(mapa, 1035, 'async loadNewer(): Promise<void> {');
    linea(mapa, 1050, 'raw = tdPage(await this.invoke(this.historyQuery(chatId, cursor, -40, 40)));');
    linea(mapa, 1060, 'this.store.appendNewer(chatId, projected, newest > 0 && newestId(raw) >= newest, newest > cursor);');
    linea(almacn, 265, 'appendNewer(chatId: string, items: LiveMessage[], reachedLatest: boolean, knownNewer: boolean): void {');
    expect(almacn.join('\n')).toContain("'Telegram aún no devolvió los mensajes siguientes. Puedes reintentar.'");
    // `newerEnd` no tiene espejo propio: en el puente se escribe siempre junto a `latest` (`:69`, `:86`, `:96`).
    expect(almacn.join('\n')).not.toContain('newerEnd');
  });
});

describe('la pantalla ya hacía su parte, y el andamio también', () => {
  it('el botón existe sobre `latest` y pide la orden sin parámetros', () => {
    linea(aplicacion, 1292, "!search&&!state.history.latest&&<div className=\"history-top\">");
    expect(aplicacion[1290 - 1]).toContain("run('history.newer')");
    linea(aplicacion, 1295, '{(jump||!state.history.latest)&&<button className="jump-button"');
  });
  it('la raya se deriva del ancla que ahora llega', () => {
    linea(aplicacion, 525, 'anchor:state.history.anchor,readInbox:readFloor,unread:unreadCount');
    linea(aplicacion, 1248, 'anchor:state.history.anchor,readInbox:readFloor,unread:unreadCount');
  });
  it('el andamio sintético cierra su hueco tramo a tramo', () => {
    linea(andamio, 2142, "if(method==='history.newer'&&state.active==='21'){");
    linea(andamio, 2129, "history:{loading:false,error:'',end:from===0,latest:end===base.length,anchor:'0'}");
  });
});

describe('la cuenta del portón no se movió', () => {
  it('la orden ya estaba en la lista y en el contador', () => {
    linea(agenda, 14, "'history.newer'");
    linea(borde, 117, 'const TG_METODOS = 363;');
    expect(text('../../../scripts/check-web-parity.mjs')).toContain('TG_METODOS');
  });
});
