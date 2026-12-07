import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { indice as indiceDe } from './agujas';

/**
 * Ronda DL: los dos hilos de un foro, la ventana de cada uno y los tres botones que pedían su orden.
 *
 * **Qué faltaba.** La pantalla de temas ya estaba escrita (`App.tsx:177`, `:397`, `:665` y `:1269`) y el andamio
 * sintético respondía `forum.close` (`preview.ts:2544`), pero el puente no: `chat.open` dejaba el `topicId` en el
 * aire, `web-state.ts` no proyectaba `topic` ni `forumTopicId`, el almacén tenía una ventana por chat y `mapTdChat`
 * cerraba el foro con una frase que Android no escribe. A eso se sumaban `retry` y `error.clear`
 * (`NativeBridge.java:690-691`), declarados en el puente y sin brazo.
 *
 * **Qué se prueba aquí.** Que las tres ramas caen sobre su línea del puente y las tres claves están en su lista de
 * permitidos (`BridgePolicy.java:12` y `:22`); que el número del tema lo lee la sesión y no quien llama, con el
 * mismo techo de `optInt` de `:3203`; que el almacén web tiene las dos ventanas de `TdSession.java:934-948`, su
 * desalojo de seis (`:940`) y el orden de `putMessage` (`:1084-1092`); que los ocho brazos que escriben sacan el
 * tema de la sesión (`:1123`), que el borrador lo guarda con `messageTopicForum` y que la lectura marcada viaja con
 * su origen (`:1218`); que el foro escribe —`canSend()` de Android no mira `isForum`— y que la fila lo dice como
 * `NativeSnapshot.java:105`; y que las cuatro divergencias están escritas donde se producen.
 */

const rows = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const text = (path: string) => rows(path).join('\n');
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const puente = rows(`${javaDir}NativeBridge.java`);
const sesion = rows(`${javaDir}TdSession.java`);
const ficha = rows(`${javaDir}NativeSnapshot.java`);
const permitido = text(`${javaDir}BridgePolicy.java`);
const agenda = rows('../../api/src/telegram/rpc.ts');
const mapa = rows('../../api/src/telegram/tdlib.ts');
const almacn = rows('../../api/src/telegram/web-store.ts');
const operaciones = rows('../../api/src/telegram/web-operations.ts');
const estado = text('../../../packages/telegram/src/web-state.ts');
const contrato = rows('./contract.ts');
const aplicacion = rows('./App.tsx');
const andamio = text('./preview.ts');
const ambito = text('./desktopScope.ts');
const borde = text('../../edge/src/index.ts');
const anclas = text('./citasNativas.test.ts');
const NOMBRES = ['retry', 'error.clear', 'forum.close'];

/** Leo la línea citada, para que un número suelto no valga como prueba. */
function linea(filas: string[], at: number, aguja: string): string {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  if (fila === undefined) throw new Error(`Falta la línea ${at}`);
  expect(fila, `línea ${at}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}

/** El cuerpo de un brazo, desde su `case` hasta el siguiente: lo que la ronda escribió dentro de ese brazo. */
function rama(nombre: string): string {
  const desde = operaciones.findIndex(fila => fila.trim() === `case '${nombre}': {`);
  if (desde < 0) throw new Error(`No encontré el brazo '${nombre}'.`);
  const hasta = operaciones.findIndex((fila, at) => at > desde && fila.startsWith("    case '"));
  return operaciones.slice(desde, hasta).join('\n');
}

/** La agenda del rpc, leída entre su cabecera y su `] as const;`: lo que hay debajo son otros conjuntos. */
function nombres(): string[] {
  const desde = agenda.findIndex(row => row.includes('export const WEB_METHODS = ['));
  const hasta = agenda.findIndex((row, at) => at > desde && row.includes('] as const;'));
  return agenda.slice(desde, hasta + 1).join(' ').match(/'[a-z][a-zA-Z.]*'/g) ?? [];
}

describe('las tres órdenes salen del puente android, cada una de su línea', () => {
  it('la rama 622 sale del tema y las dos del aviso atienden a la sesión', () => {
    linea(puente, 622, 'case "forum.close":requireAccount();session.closeTopic();a.ok(true);break;');
    linea(puente, 690, 'case "retry":session.retry();a.ok(true);break;');
    linea(puente, 691, 'case "error.clear":session.clearError();a.ok(true);break;');
  });
  it('las tres claves están declaradas en la lista de permitidos', () => {
    for (const nombre of NOMBRES) expect(permitido, nombre).toContain(`"${nombre}"`);
  });
  it('las tres están en la agenda del rpc, en su despacho y en el borde', () => {
    const lista = nombres();
    for (const nombre of NOMBRES) expect(lista, nombre).toContain(`'${nombre}'`);
    linea(agenda, 121, "case 'retry': session.retry(); return true;");
    linea(agenda, 122, "case 'error.clear': session.clearError(); return true;");
    linea(agenda, 313, "case 'forum.close': await session.closeTopic(); return true;");
    expect(borde).toContain('const TG_METODOS = 363;');
  });
  it('el reintento web no espera a Telegram, como el del puente', () => {
    // `NativeBridge.java:690` contesta `a.ok(true)` en la misma línea: el botón se suelta al tocarlo.
    linea(agenda, 121, 'session.retry(); return true;');
    expect(agenda[120 - 1]).not.toContain('await');
  });
  it('el brazo del hilo llama a la sesión y no a las operaciones', () => {
    linea(agenda, 313, "case 'forum.close': await session.closeTopic();");
    expect(agenda[313 - 1]).not.toContain('webOperation');
  });
});

describe('el número del tema lo lee la sesión, y solo donde Android lo lee', () => {
  it('Android lo saca de los parámetros con `optInt` y su cero', () => {
    linea(puente, 3203, 'int topicId = params.optInt("topicId", 0);');
    linea(puente, 3212, 'if (topicId>0&&(session.activeChat!=id||session.activeTopic!=topicId)) {');
  });
  it('el rpc web lo mide igual: sin número o fuera de un id de foro, es el foro entero', () => {
    linea(agenda, 63, 'function topicId(params: Record<string, unknown>): number {');
    expect(agenda[65 - 1]).toContain('Number.isSafeInteger(value) && value > 0 && value <= 2147483647');
  });
  it('los siete brazos que lo leen son los que nombra el puente', () => {
    linea(agenda, 116, "const topicAware = method === 'chat.open' || method === 'draft.set'");
    for (const nombre of ['forum.open', 'forum.rename', 'forum.closed', 'forum.pin', 'forum.delete']) {
      expect(agenda[116 - 1], nombre).toContain(`'${nombre}'`);
    }
    expect(agenda[116 - 1]).not.toContain("'send.text'");
    expect(agenda[116 - 1]).not.toContain("'forum.close'");
  });
  it('abrir el chat lleva el tema a la sesión', () => {
    linea(agenda, 138, "case 'chat.open': await session.openChat(chatId(params), messageId(params) || undefined, topicId(params) || undefined);");
    linea(mapa, 717, 'async openChat(chatId: string, messageId?: number, topicId?: number)');
    linea(mapa, 734, 'if (topicId) { await this.openTopic(chatId, topicId, messageId); return; }');
    // `NativeBridge.java:3222`: volver al foro sin mensaje cierra el hilo que estaba delante.
    linea(puente, 3222, 'if(topicId==0&&messageId!=0&&session.activeChat==id&&session.activeTopic!=0)session.closeTopic();');
    linea(mapa, 735, 'if (same && !messageId && this.store.topicId()) { await this.closeTopic(); return; }');
  });
});

describe('el almacén web tiene las dos ventanas de un foro', () => {
  it('la clave del hilo y su techo de seis son los de `TdSession`', () => {
    linea(sesion, 936, 'private static String topicKey(long chatId,int topic)');
    linea(sesion, 940, 'while(topicWindows.size()>6)');
    linea(almacn, 10, 'const TOPIC_WINDOWS = 6;');
    linea(almacn, 165, 'private threadKey(chatId: string, topicId: number): string');
  });
  it('la ventana nace vacía, porque `putMessage` tira la fila de un tema sin ventana', () => {
    linea(sesion, 1090, 'HistoryWindow window = topic==0?windows.get(message.chatId):topicWindows.get(topicKey(message.chatId,topic));');
    linea(almacn, 154, 'private openTopicWindow(chatId: string, topicId: number): void {');
    linea(almacn, 156, 'if (!this.history.has(key)) this.history.set(key, []);');
    linea(almacn, 339, 'if (message.topicId && !this.history.has(window)) return;');
  });
  it('la contabilidad del tema va antes del descarte, en el orden de `:1086-1091`', () => {
    linea(sesion, 1086, 'if(topic!=0&&message.chatId==activeChat&&topic==activeTopic&&message.id>activeTopicNewest){');
    linea(almacn, 335, 'if (message.topicId === this.topicId() && message.chatId === this.active) {');
    expect(almacn.findIndex(l => l.includes('if (message.topicId === this.topicId()')))
      .toBeLessThan(almacn.findIndex(l => l.includes('if (message.topicId && !this.history.has(window)) return;')));
  });
  it('el tema borrado deja de existir con su ventana', () => {
    linea(sesion, 997, 'HistoryWindow removed=topicWindows.remove(topicKey(activeChat,topic))');
    linea(almacn, 352, 'dropTopicWindow(chatId: string, topicId: number): void {');
    linea(mapa, 802, 'if (patch.deleted) this.store.dropTopicWindow(chatId, topicId);');
    // `:995-999` barre la ventana aunque el tema no fuese el abierto: la llamada va antes del retorno.
    expect(mapa.findIndex(l => l.includes('if (patch.deleted) this.store.dropTopicWindow')))
      .toBeLessThan(mapa.findIndex(l => l.includes('if (!current || current.id !== topicId')));
  });
  it('cambiar de chat suelta el tema y sus anuncios', () => {
    // La ronda DM sacó de aquí `historyLatest = true`: el «llego al final» ya no es una bandera de la pantalla,
    // es la marca `latest` que `HistoryWindow` lleva por ventana (`HistoryWindow.java:18`).
    linea(almacn, 135, "setActive(id: string): void { this.active = id; this.topic = null; this.typing = ''; this.clearSponsored(); }");
  });
});

describe('el envío sale del tema que se está mirando', () => {
  it('Android lo pone en el `sendMessage`, no en lo que dice la pantalla', () => {
    linea(sesion, 1123, 'if (activeTopic != 0) send.topicId = new TdApi.MessageTopicForum(activeTopic);');
  });
  it('los nueve brazos que escriben lo leen de la sesión', () => {
    linea(operaciones, 414, 'const topicFor = (context: WebOperationContext, target: string): TdValue | null => {');
    // Los ocho que contó la DL, más el de la DN (`location.live.start`) y el de la DR (`checklist.send`), que
    // escriben una fila como cualquier otro envío. Cada nombre se busca por su `case` y el tema tiene que salir
    // dentro de su rama: así la prueba sigue siendo cierta cuando otra ronda escribe líneas por encima.
    const escribe = ['send.text', 'send.attachment', 'send.album', 'poll.send', 'share.contact', 'share.location',
      'location.live.start', 'send.paidMedia', 'checklist.send'];
    for (const nombre of escribe) expect(rama(nombre), `case '${nombre}'`).toContain('topic_id: topicFor(context, target)');
    // El bot inline publica donde la sesión tiene el hilo abierto, no donde estaba el resultado buscado.
    expect(rama('bot.inline.send')).toContain('topic_id: topicFor(context, batch.target)');
  });
  it('el borrador del hilo se guarda con su tema', () => {
    linea(operaciones, 1628, "const topic_id = topic ? { _: 'messageTopicForum', forum_topic_id: topic } : null;");
    linea(operaciones, 1635, "_: 'setChatDraftMessage', chat_id: target, topic_id, draft_message: draft()");
  });
  it('el panel entrega la ventana a la sesión después de que Telegram la devuelva', () => {
    linea(puente, 2358, 'session.openTopic(topic);answer.ok(object("id",info.forumTopicId,"name",info.name,"closed",info.isClosed))');
    linea(operaciones, 2891, "case 'forum.open': {");
    linea(operaciones, 2896, "invalid('Telegram no devolvió este tema.');");
    linea(operaciones, 2897, "invalid('La conversación cambió.');");
    linea(operaciones, 2898, 'await context.openTopic?.(result);');
  });
  it('renombrar, cerrar y borrar avisan a la barra', () => {
    linea(operaciones, 2862, 'await context.touchTopic?.(target, topicId, { name });');
    linea(operaciones, 2869, 'await context.touchTopic?.(target, topicId, { closed });');
    linea(operaciones, 2877, 'await context.touchTopic?.(target, topicId, { deleted: true });');
  });
});

describe('la lectura marcada y el aviso, donde Android los pone', () => {
  it('el `viewMessages` lleva el origen del hilo', () => {
    linea(sesion, 1218, 'view.forceRead = true; view.so');
    linea(mapa, 1910, "source: { _: topic ? 'messageSourceForumTopicHistory' : 'messageSourceChatHistory' },");
  });
  it('la marca del tema es aparte de la del chat', () => {
    linea(sesion, 408, 'if (value.chatId == activeChat && value.forumTopicId == activeTopic) { activeTopicRead = Math.max(activeTopicRead');
    linea(almacn, 413, 'if (this.topic && this.active === chatId && maxId > Number(this.topic.readInbox ?? 0)) {');
  });
  it('cerrar el aviso borra el error y repite el estado de la conexión', () => {
    linea(sesion, 303, 'void clearError() { error = ""; emit("connection"); }');
    linea(mapa, 815, "clearError(): void { this.store.setError(''); this.emit({ type: 'connection', state: this.connection }); }");
  });
  it('el reintento releé bandeja y conversación, y dice que no conoce la red', () => {
    linea(sesion, 1355, 'void retry() { error = ""; queueNetworkRefresh(); refreshChats(); refreshHistory(); emit("connection"); }');
    linea(mapa, 815, "this.store.setError('');");
    linea(mapa, 828, 'const reload: Promise<unknown>[] = [this.getChats()];');
    linea(mapa, 829, 'if (chatId) reload.push(this.refreshHistory());');
    // `queueNetworkRefresh` (`:1355`) queda escrito y no fingido: el gateway no sabe por qué NIC sale el proceso.
    expect(mapa[821 - 1]).toContain('No se re-declara el tipo de red (`queueNetworkRefresh`');
    expect(mapa.join('\n')).not.toContain('networkTypeWifi");');
  });
});

describe('el foro escribe y se marca como foro', () => {
  it('`canSend()` de Android no mira el foro', () => {
    linea(mapa, 396, 'const canSendText = !unavailable && !isChannel && !special && status !== \'left\'');
    expect(mapa[355 - 1]).not.toContain('forum');
    expect(text('../../api/src/telegram/tdlib.ts')).not.toContain('El envío a temas de foro aún no está disponible.');
  });
  it('la fila lleva la marca solo cuando es foro, como el snapshot', () => {
    linea(ficha, 105, 'if(group.isForum)data.put("isForum",true)');
    linea(mapa, 465, "...(forum ? { isForum: true } : {}),");
    expect(estado).toContain('isForum?: boolean;');
    expect(estado).toContain('export interface WebTopic');
    expect(estado).toContain('topic: input.topic ??');
  });
  it('el contrato de la interfaz declara las tres claves', () => {
    linea(contrato, 17, 'isForum?:boolean;');
    linea(contrato, 159, 'forumTopicId?:number;');
    linea(contrato, 206, 'topic?: {');
  });
  it('la pantalla pinta el panel, la barra y el salto al hilo del mensaje', () => {
    linea(aplicacion, 178, 'const forumView=!desktop&&!!active?.isForum&&!state.topic?.id;');
    linea(aplicacion, 1287, "onClick={()=>void run('forum.close')}");
    linea(aplicacion, 671, '...(message.forumTopicId?{topicId:message.forumTopicId}:{})');
    expect(andamio).toContain("if (method === 'forum.close')");
  });
});

describe('ronda DL · nada se quedó sin su aguja', () => {
  it('el cortafuegos de citas registra las tres ramas', () => {
    expect(anclas).toContain("622: ['forum.close'],");
    expect(anclas).toContain("690: ['retry'],");
    expect(anclas).toContain("691: ['error.clear'],");
  });
  it('Windows sigue sin abrir temas', () => {
    expect(ambito).toContain("'forum.create', 'forum.topics'");
    expect(ambito).not.toContain("'forum.open'");
  });
  it('los tres nombres están documentados en la ficha de la ronda', () => {
    const validacion = text('../../../docs/validation.md');
    const bloque = validacion.slice(indiceDe(validacion, '### Ronda DL web'));
    expect(bloque).toContain('`NativeBridge.java:690-691`');
    expect(bloque).toContain('`:622`');
    expect(bloque).toContain('queueNetworkRefresh');
  });
  it('la lista del rpc y sus brazos siguen siendo la misma cifra', () => {
    const lista = nombres();
    expect(lista.length).toBe(Number(/const TG_METODOS = (\d+)/.exec(borde)?.[1]));
    for (const nombre of NOMBRES) expect(lista, nombre).toContain(`'${nombre}'`);
  });
});
