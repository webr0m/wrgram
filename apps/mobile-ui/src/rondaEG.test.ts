import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest'; import { indiceEn } from './agujas'; // GB: la importación va en la misma línea para no mover los renglones que pincha la ronda.

/**
 * Ronda EG: el estado del Envío, del par de campos de `TdSession` al spinner de la pantalla.
 *
 * **Qué faltaba.** El cliente web mandaba y se quedaba mirando: `sending` y `uncertain` salían del proyector
 * constantes (`web-state.ts:205` los leía de un `input` que nadie rellenaba), así que el botón seguía habilitado
 * durante el vuelo y una orden que vencía a los 45 segundos se contestaba con la frase genérica de «inténtalo de
 * nuevo», que es justamente lo que Android no dice. Android lleva los dos estados en `TdSession.java:63-64` y los
 * proyecta por el chat abierto (`NativeSnapshot.java:20`); las negativas viven en tres sitios —el puente mientras
 * hay duda (`NativeBridge.java:751`, `:5068`, `:5075`, `:5083`), la clase del catálogo en el mismo caso
 * (`NativeCatalog.java:117`) y la sesión mientras hay vuelo (`TdSession.java:1106`, `:1153`, `:1168`)— y aquí caben
 * las tres en el cuello de `executeWebOperation`, que es por donde pasan las cinco órdenes que escriben en el
 * historial.
 *
 * **Qué se prueba aquí.** Primero el modelo android, renglón a renglón: los dos campos y sus tres manos
 * (`:63-64`, `:154-159`), las cuatro ramas que marcan y quitan (`:1119`, `:1154`, `:1175` y la silenciosa de
 * `:1199`), las tres frases de vencimiento (`:1135`, `:1163`, `:1190`), la fila que deshace la duda (`:1138`), el
 * limpiado de la desconexión (`:341`), las cuatro negativas del puente, la duda que corta la clase del catálogo
 * (`NativeCatalog.java:117`) y su despacho sin reconocimiento (`NativeBridge.java:840`), el
 * `sendContent` común de `NativeCatalog.java:132` y `NativeBridge.java:5116`, y el diálogo de
 * `MainActivity.java:419-420` que es lo único que puede cerrar la duda. Después el gateway: las tres frases por
 * orden, el orden de las dos guardas, la marca que rodea la escritura y el 504 que se convierte en duda. Al final
 * el viaje: el almacén (`web-store.ts`), el proyector (`web-state.ts`), el cableado (`tdlib.ts:2000-2003`) y los
 * cuatro sitios de `App.tsx` que dejan de depender de una bandera local.
 *
 * Las divergencias son contadas, no fingidas: el reloj de Android son 25 segundos (`TdSession.java:1131`) y el del
 * gateway 45 (`tdlib.ts:1124`); la marca la lleva el wrapper y no cada brazo; y la duda del catálogo la corta la
 * clase (`NativeCatalog.java:117`) sin dejar forma de reconocerla, porque el despacho de `NativeBridge.java:840` no
 * pasa `acknowledge` y el único camino con él es el del texto. La conducta —no los renglones— se criba en
 * `apps/api/src/telegram/web-send.test.ts`.
 */

const rows = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');

const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const sesion = rows(`${javaDir}TdSession.java`);
const puente = rows(`${javaDir}NativeBridge.java`);
const fotograma = rows(`${javaDir}NativeSnapshot.java`);
const nativo = rows(`${javaDir}NativeCatalog.java`);
const actividad = rows(`${javaDir}MainActivity.java`);
const despacho = rows('../../api/src/telegram/web-operations.ts');
const almac = rows('../../api/src/telegram/web-store.ts');
const mapa = rows('../../api/src/telegram/tdlib.ts');
const modelo = rows('../../../packages/telegram/src/web-state.ts');
const pantalla = rows('./App.tsx');

function linea(filas: string[], at: number, aguja: string): string {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  if (fila === undefined) throw new Error(`Falta la línea ${at}`);
  expect(fila, `línea ${at}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}
const veces = (filas: string[], aguja: string) => filas.filter(fila => fila.includes(aguja)).length;
/** La frase que Android repite por camino: se comprueba cuántas veces y en cuáles, para que no sobre ni falte una. */
function frase(filas: string[], aguja: string, ...renglones: number[]) {
  expect(veces(filas, aguja), aguja.slice(0, 40)).toBe(renglones.length);
  for (const at of renglones) linea(filas, at, aguja);
}

describe('ronda EG · el modelo android', () => {
  it('los dos estados del envío son campos de la sesión, no de la pantalla', () => {
    linea(sesion, 63, 'private final Set<Long> sending = new HashSet<>();');
    linea(sesion, 64, 'private final Map<Long, Long> uncertainSends = new HashMap<>();');
    linea(sesion, 154, 'boolean sending(long chat) { return sending.contains(chat); }');
    linea(sesion, 155, 'boolean uncertain(long chat) { return uncertainSends.containsKey(chat); }');
    linea(sesion, 159, 'void acknowledgeUncertain(long chat) { uncertainSends.remove(chat); }');
  });
  it('el texto: niega el segundo envío, marca el vuelo y convierte el 408 en duda', () => {
    linea(sesion, 1106, 'sending.contains(activeChat)) { fail("Revisa el texto, los permisos y el estado del envío.");');
    linea(sesion, 1119, 'sending.add(chat); stopTyping(); emit("sending");');
    linea(sesion, 1132, 'sending.remove(chat); uncertainSends.remove(chat, attempt); putMessage(message); emit("sending"); completed.accept(true);');
    // `:1134` quita la marca antes de mirar el código: un vencimiento no deja el chat «enviando» para siempre.
    linea(sesion, 1134, 'sending.remove(chat);');
    linea(sesion, 1135, 'if (value.code == 408) { uncertainSends.put(chat, attempt); fail("El envío no se confirmó a tiempo.');
  });
  it('la frase del texto avisa de que puede haber llegado y de que no se reintentó', () => {
    frase(sesion, 'El envío no se confirmó a tiempo. Puede llegar todavía: revisa el historial antes de reenviar. No se reintentó automáticamente.', 1135);
    linea(sesion, 1135, 'No se reintentó automáticamente.');
  });
  it('el archivo, el álbum y el pago comparten marca y duda, y cada uno niega con su frase', () => {
    linea(sesion, 1153, 'if (!canSend() || sending.contains(activeChat)) { fail("Comprueba la conexión y los permisos de envío.");');
    linea(sesion, 1154, 'sending.add(chat); stopTyping(); emit("sending");');
    linea(sesion, 1162, 'sending.remove(chat); if (value.code == 408) uncertainSends.put(chat, attempt);');
    linea(sesion, 1168, 'sending.contains(activeChat)) { fail("Elige entre 2 y 10 fotos y revisa el estado del envío.");');
    linea(sesion, 1175, 'sending.add(chat); stopTyping(); emit("sending");');
    linea(sesion, 1189, 'sending.remove(chat); if (value.code == 408) uncertainSends.put(chat, attempt);');
  });
  it('las cuatro ramas marcan el vuelo y dos de ellas avisan del vencimiento con la misma frase', () => {
    // La cuarta es `sendInline` (`:1199`), que sí marca y sí duda, pero se niega y se calla sin frase.
    expect(veces(sesion, 'sending.add(chat)')).toBe(4);
    frase(sesion, 'Envío sin confirmar. Puede llegar todavía; comprueba el historial antes de repetirlo.', 1163, 1190);
    linea(sesion, 1199, 'sending.add(chat);emit("sending");');
  });
  it('la fila confirmada por Telegram deshace la duda, y la desconexión deshace las dos', () => {
    frase(sesion, 'message -> { putMessage(message); uncertainSends.remove(chat, attempt);', 1138, 1164);
    linea(sesion, 341, 'sending.clear(); uncertainSends.clear();');
  });
  it('el puente niega el texto dudoso y solo el texto puede reconocerlo', () => {
    linea(puente, 751, 'if(session.uncertain(session.activeChat)&&!p.optBoolean("acknowledge")){a.fail("Comprueba el envío anterior antes de repetirlo.");break;}');
    linea(puente, 751, 'if(p.optBoolean("acknowledge"))session.acknowledgeUncertain(session.activeChat);');
    linea(puente, 5069, 'if(session.uncertain(session.activeChat)){a.fail("Revisa el envío anterior en el historial antes de enviar otro archivo.");return;}');
    linea(puente, 5076, 'if(session.uncertain(session.activeChat)){a.fail("Revisa el envío anterior en el historial antes de enviar un álbum.");return;}');
    linea(puente, 5084, 'if(session.uncertain(session.activeChat)){a.fail("Revisa el envío anterior en el historial antes de publicar multimedia de pago.");return;}');
    for (const at of [5069, 5076, 5084]) expect(linea(puente, at, 'session.uncertain')).not.toContain('acknowledge');
  });
  it('el catálogo se niega por su cuenta, sin que su despacho ofrezca reconocimiento', () => {
    linea(puente, 840, 'case "send.catalog":catalog.send(BridgePolicy.text(p,"key",80)');
    expect(linea(puente, 840, 'catalog.send')).not.toContain('acknowledge');
    linea(nativo, 117, 'if(session.uncertain(session.activeChat)){failure.accept("Comprueba el envío anterior en el historial antes de volver a enviar.");return;}');
    linea(nativo, 132, 'if(selected.content!=null)session.sendContent(selected.content,reply,completed);else session.sendInline(');
    linea(puente, 5116, 'session.sendContent(content,BridgePolicy.id(p,"reply"),p.optBoolean("silent"),sent->{if(sent)for(String token:tokens)');
  });
  it('la pantalla pregunta antes de reenviar y solo «Enviar de todas formas» reconoce la duda', () => {
    linea(actividad, 417, '!telegram.canSend() || telegram.sending(composerChat)');
    linea(actividad, 419, 'setTitle("Comprueba el envío anterior")');
    linea(actividad, 420, 'telegram.acknowledgeUncertain(composerChat)');
  });
  it('el fotograma proyecta las dos del chat que se está mirando', () => {
    linea(fotograma, 20, 'put("sending",session.sending(session.activeChat))');
    linea(fotograma, 20, 'put("uncertain",session.uncertain(session.activeChat))');
  });
});

describe('ronda EG · el cuello del gateway', () => {
  it('cada orden que escribe declara sus tres frases, incluida la duda del catálogo', () => {
    linea(despacho, 1252, 'const SEND_ORDERS: Record<string, { dudoso: string | null; enVuelo: string; vencido: string }> = {');
    for (const [orden, at] of Object.entries({ 'send.text': 1253, 'send.attachment': 1258, 'send.album': 1263, 'send.paidMedia': 1268, 'send.catalog': 1278 })) {
      linea(despacho, at, `'${orden}': {`);
      linea(despacho, at + 1, 'dudoso: ');
      linea(despacho, at + 2, 'enVuelo: ');
      linea(despacho, at + 3, 'vencido: ');
    }
    // Ninguna orden web se queda sin frase de duda: la del catálogo la dice `NativeCatalog.java:117`, no el puente.
    expect(veces(despacho, 'dudoso: null,')).toBe(0);
    linea(despacho, 1279, "dudoso: 'Comprueba el envío anterior en el historial antes de volver a enviar.',");
    // Las cuatro escrituras de contenido comparten la frase del vencimiento; el texto tiene la suya larga.
    expect(veces(despacho, "vencido: 'Envío sin confirmar. Puede llegar todavía; comprueba el historial antes de repetirlo.',")).toBe(4);
  });
  it('las dos negativas van antes de marcar, y la duda se niega primero', () => {
    linea(despacho, 1301, 'if (order.dudoso && context.uncertainNow?.(chat)) {');
    linea(despacho, 1302, "if (method === 'send.text' && params.acknowledge === true) context.acknowledgeUncertain?.(chat);");
    linea(despacho, 1303, 'else throw new TelegramGatewayError(409, order.dudoso);');
    linea(despacho, 1307, 'if (context.isSending?.(chat)) throw new TelegramGatewayError(409, order.enVuelo);');
    linea(despacho, 1308, 'context.markSending?.(chat, true);');
    expect(despacho.slice(1263, 1270).join('\n')).not.toContain('markSending?.(chat, true)');
  });
  it('la marca se quita siempre y el 504 se convierte en duda con la frase de Android', () => {
    linea(despacho, 1312, 'if (error instanceof TelegramGatewayError && error.statusCode === 504) {');
    linea(despacho, 1313, 'context.markUncertain?.(chat);');
    linea(despacho, 1314, 'throw new TelegramGatewayError(504, order.vencido);');
    linea(despacho, 1317, '} finally {');
    linea(despacho, 1318, 'context.markSending?.(chat, false);');
  });
  it('las órdenes que no escriben y el envío sin chat abierto pasan directos', () => {
    linea(despacho, 1294, "const order = Object.hasOwn(SEND_ORDERS, method) ? SEND_ORDERS[method] : undefined;");
    linea(despacho, 1295, 'if (!order) return dispatchWebOperation(context, method, params);');
    // Sin chat no hay marca posible: quien rechaza la orden es el despacho, con su propia frase de identificador.
    linea(despacho, 1297, 'if (!chat) return dispatchWebOperation(context, method, params);');
  });
});

describe('ronda EG · el estado hasta la pantalla', () => {
  it('el almacén guarda los dos conjuntos por chat y tiene sus seis manos', () => {
    linea(almac, 56, 'private readonly sending = new Set<string>();');
    linea(almac, 57, 'private readonly uncertainSends = new Set<string>();');
    linea(almac, 104, 'markSending(chatId: string, on: boolean): void { if (on) this.sending.add(chatId); else this.sending.delete(chatId); }');
    linea(almac, 106, 'isSending(chatId: string): boolean { return this.sending.has(chatId); }');
    linea(almac, 108, 'markUncertainSend(chatId: string): void { this.uncertainSends.add(chatId); }');
    linea(almac, 109, 'uncertainSend(chatId: string): boolean { return this.uncertainSends.has(chatId); }');
    linea(almac, 111, 'acknowledgeUncertainSend(chatId: string): void { this.uncertainSends.delete(chatId); }');
  });
  it('la fila propia deshace la duda y salir de sesión limpia las dos', () => {
    linea(almac, 329, 'if (message.outgoing) this.uncertainSends.delete(message.chatId);');
    linea(almac, 78, "if (step !== 'ready') { this.sending.clear(); this.uncertainSends.clear(); }");
  });
  it('la proyección es del chat abierto, no de ninguno', () => {
    linea(almac, 460, 'sending: this.sending.has(this.active), uncertain: this.uncertainSends.has(this.active),');
    linea(modelo, 249, 'sending?: boolean; uncertain?: boolean;');
    linea(modelo, 263, 'sending: input.sending === true, uncertain: input.uncertain === true,');
    linea(modelo, 156, 'sending: boolean; uncertain: boolean;');
  });
  it('el gateway cablea las cinco manos y avisa con pushState', () => {
    linea(mapa, 2248, 'markSending: (chat, on) => { this.store.markSending(chat, on); this.pushState(); },');
    linea(mapa, 2249, 'markUncertain: (chat) => { this.store.markUncertainSend(chat); this.pushState(); },');
    linea(mapa, 2250, 'uncertainNow: (chat) => this.store.uncertainSend(chat), isSending: (chat) => this.store.isSending(chat),');
    linea(mapa, 2251, 'acknowledgeUncertain: (chat) => this.store.acknowledgeUncertainSend(chat),');
    linea(mapa, 1132, 'private pushState(): WebState {');
    linea(despacho, 73, 'markSending?(chatId: string, on: boolean): void; isSending?(chatId: string): boolean;');
    linea(despacho, 76, 'acknowledgeUncertain?(chatId: string): void;');
  });
  it('la pantalla dejó de inventarse el estado: lee las dos banderas del stream', () => {
    linea(pantalla, 831, 'if(!draft.trim()||state.sending||!state.canSend)return;');
    linea(pantalla, 843, 'acknowledge:state.uncertain');
    linea(pantalla, 863, "if(state.uncertain)confirm('Comprueba el envío anterior'");
    linea(pantalla, 866, 'function openSchedule(){if(!draft.trim()||state.sending||!state.canSend)return;');
    linea(pantalla, 1203, 'function openChecklist(){if(!state.canSend||state.sending)return;');
    linea(pantalla, 1206, 'function recordVoice(){if(!state.canSend||state.sending||recording)return;');
    // El botón de confirmar de cada diálogo de envío se apaga con la marca del gateway, no con una esperanza local.
    expect(veces(pantalla, 'disabled={state.sending}')).toBeGreaterThanOrEqual(6);
  });
});

describe('ronda EG · lo que no se finge', () => {
  it('los dos relojes siguen siendo distintos y aquí se dice', () => {
    linea(sesion, 1131, 'request("send:" + chat, 25_000, send, message -> {');
    linea(mapa, 1201, 'const result = await withTimeout(this.client.invoke(query), 45_000).catch');
    // El vencimiento web sale como 504 con la frase genérica; el wrapper la cambia solo en las cinco de escritura.
    linea(mapa, 1203, "throw new TelegramGatewayError(504, 'Telegram no respondió a tiempo. Comprueba la conexión e inténtalo de nuevo.');");
    expect(veces(despacho, 'statusCode === 504')).toBe(1);
  });
  it('la duda del catálogo está declarada y no la levanta un `acknowledge`', () => {
    linea(despacho, 1279, "dudoso: 'Comprueba el envío anterior en el historial antes de volver a enviar.',");
    // El reconocimiento sigue atado al texto: es el único `acknowledge` que Android lee (`NativeBridge.java:751`).
    linea(despacho, 1302, "if (method === 'send.text' && params.acknowledge === true) context.acknowledgeUncertain?.(chat);");
  });
  it('sendInline no tiene frase de negativa: la suya es muda y así queda', () => {
    linea(sesion, 1198, 'if(!canSend()||sending.contains(activeChat)){completed.accept(false);return;}');
    expect(linea(sesion, 1198, 'sending.contains(activeChat)')).not.toContain('fail(');
    // Su vencimiento es de otra familia —«sin confirmar:» con dos puntos— y la orden web responde un booleano, sin
    // hueco para el mutis de `:1198`, así que el catálogo se queda con las frases del contenido (`:1163`).
    linea(sesion, 1202, 'fail(value.code==408?"Envío sin confirmar: comprueba el historial antes de repetirlo.":safeError(value))');
    linea(despacho, 1271, "vencido: 'Envío sin confirmar. Puede llegar todavía; comprueba el historial antes de repetirlo.',");
  });
  it('el inline del puente no pasa por el estado del envío, y la tabla web tampoco lo mete', () => {
    // `NativeBridge.java:1164`: `bot.inline.send` llama a `perform` con el `SendInlineQueryResultMessage` y no a
    // `TdSession.sendInline`, así que en Android tampoco marca vuelo ni deja duda: la orden web hace lo mismo.
    linea(puente, 1164, 'perform(new TdApi.SendInlineQueryResultMessage(batch.chatId,batch.topic,null,null,batch.queryId,resultId,false),answer');
    expect(linea(puente, 1164, 'inlineSend')).not.toContain('session.uncertain');
    // GB: `despacho` es un arreglo de renglones, no un texto: la guarda la pone `indiceEn`, que busca elementos y dice cuál falta.
    const tabla = despacho.slice(1214, indiceEn(despacho, '};', 1214));
    expect(tabla.filter(fila => /^\s*'send\./.test(fila)).length).toBe(5);
    expect(tabla.join('\n')).not.toContain('bot.inline.send');
  });
  it('la marca no se fía de cada brazo: la pone un solo cuello', () => {
    // Ningún `case 'send.…'` del despacho marca por su cuenta; si uno lo hiciera, el wrapper contaría dos vuelos.
    expect(veces(despacho, 'context.markSending')).toBe(2);
    expect(veces(despacho, 'context.markUncertain')).toBe(1);
  });
});
