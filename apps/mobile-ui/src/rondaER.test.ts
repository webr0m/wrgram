import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Ronda ER · el aviso de Telegram que confirma un envío cambia el borrador por la fila buena.
 *
 * **Qué faltaba.** El despacho de avisos de la sesión web se paraba en `updateNewMessage`, `updateMessageContent`
 * y `updateDeleteMessages`, y dejaba en `default` los dos avisos que cierran un envío propio. `sendMessage`
 * devuelve el mensaje con el identificador provisional y su `sending_state` pendiente, así que ese borrador se
 * quedaba en la ventana para siempre: la fila confirmada no entraba hasta recargar el historial, y un fracaso no
 * se anunciaba nunca —la pantalla seguía enseñando un mensaje que Telegram no dio por bueno—.
 *
 * **Qué se prueba aquí.** Primero Android, que es quien fija el orden (`TdSession.java:473-475` quita el
 * provisional y luego vuelca la fila buena, `:479-481` hace lo mismo y además grita la frase) y el estado que
 * ese aviso deja pintado en la fila (`NativeSnapshot.java:144`: `pending` mientras dura, `failed` si no cuaja).
 * Después las cuatro capas por las que pasa la llave: el contrato
 * compartido (`live.ts`), el contrato web (`web-protocol.ts`), el adaptador de la pestaña (`tdlibApi.ts`) y el
 * store (`store.ts`). Al final el gateway, que es quien lee `old_message_id` y quien arregla su ventana sombra.
 *
 * **Qué se adaptó, que no es copiar.** Android tiene su ventana en memoria del aparato y la reconstruye con
 * `emit("messages")`; la web tiene dos ventanas —la sombra del gateway y la del store— que se mueven con el mismo
 * aviso, y la sombra viaja además en el fotograma `state` del SSE. La llave del borrador no puede ser un
 * `deleted`: el store anotaría un tombstone y la bandeja gritaría «Mensaje eliminado.» por un mensaje que acaba de
 * llegar, así que el aviso trae su propio campo. Y `updateMessageIsPinned`, que en Android redibuja la ventana, no
 * tiene aquí a quién redibujar: la fila web no proyecta fijado y el ancla se pide por su propia llamada.
 */

const filas = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const java = filas('../../mobile/android/app/src/main/java/cc/webrom/wrgram/TdSession.java');
const foto = filas('../../mobile/android/app/src/main/java/cc/webrom/wrgram/NativeSnapshot.java');
const contrato = filas('../../../packages/telegram/src/live.ts');
const protocolo = filas('../../../packages/telegram/src/web-protocol.ts');
const pesta = filas('../../web/src/features/telegram/tdlibApi.ts');
const store = filas('../../../packages/telegram/src/store.ts');
const gateway = filas('../../api/src/telegram/tdlib.ts');
const sombra = filas('../../api/src/telegram/web-store.ts');
const puerto = filas('./httpPort.ts');
const puente = filas('./bridge.ts');
const app = filas('./App.tsx');
const modelo = filas('./contract.ts');

/** Leo la línea citada, para que un número suelto no valga como prueba. */
function linea(fuente: string[], at: number, aguja: string): string {
  const fila = (fuente[at - 1]?.includes(aguja) ? fuente[at - 1] : fuente.find((candidate) => candidate.includes(aguja)));
  if (fila === undefined) throw new Error(`Falta la línea ${at}`);
  expect(fila, `línea ${at}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}

/** La misma frase en dos archivos: carácter a carácter, sin reescribirla. */
function igual(fuente: string[], at: number, aguja: string, texto: string): void {
  expect(fuente[at - 1], `línea ${at}`).toContain(aguja);
  expect(texto).toContain(aguja);
}

describe('Android retira el borrador cuando el envío cuaja', () => {
  it('el éxito quita la fila provisional y luego vuelca la buena', () => {
    linea(java, 471, 'instanceof TdApi.UpdateMessageSendSucceeded');
    linea(java, 473, 'messageWindow(value.message.chatId,value.oldMessageId)');
    linea(java, 474, 'window.remove(value.oldMessageId); emit("messages")');
    linea(java, 475, 'putMessage(value.message);');
  });
  it('el fracaso hace lo mismo y avisa, porque el texto pudo salir', () => {
    linea(java, 476, 'instanceof TdApi.UpdateMessageSendFailed');
    linea(java, 479, 'window.remove(value.oldMessageId); emit("messages")');
    linea(java, 480, 'putMessage(value.message);');
    linea(java, 481, 'fail("Telegram no confirmó un envío. Revisa su estado en el chat antes de volver a enviarlo.");');
  });
  it('la fila del aviso trae el estado que el puente pinta', () => {
    linea(foto, 144, 'message.sendingState instanceof TdApi.MessageSendingStateFailed?"failed"');
    linea(gateway, 346, "message.sending_state?._ === 'messageSendingStateFailed' ? 'failed'");
  });
});

describe('el contrato web lleva la llave del borrador', () => {
  it('el aviso comparte campo en los dos contratos', () => {
    linea(contrato, 41, "| { type: 'message'; message: LiveMessage; chat: LiveChat; edited: boolean; replaces?: number }");
    linea(protocolo, 60, "| { type: 'message'; message: LiveMessage; chat: LiveChat; edited: boolean; replaces?: number }");
    linea(protocolo, 59, '`TdSession.java:473-475`');
  });
  it('la pestaña no deja la llave en el suelo al re-emitir', () => {
    linea(pesta, 176, 'edited: parsed.edited, ...(Number.isSafeInteger(parsed.replaces) && Number(parsed.replaces) > 0 ? { replaces: parsed.replaces } : {})');
  });
});

describe('la ventana compartida cambia de fila sin anunciar un borrado', () => {
  it('primero se quita el identificador antiguo y después se mezcla', () => {
    linea(store, 131, 'const retired = Number.isSafeInteger(event.replaces) && event.replaces !== event.message.messageId ? event.replaces! : 0;');
    linea(store, 132, 'items: history.cache.items.filter((message) => message.messageId !== retired)');
    linea(store, 133, 'const shouldMerge = base &&');
    linea(store, 134, 'histories: { ...this.state.histories, [chat.id]: { ...base, cache: mergeMessages(base.cache, [event.message]');
  });
  it('un identificador igual al de la fila no borra nada', () => {
    linea(store, 132, 'history && retired ?');
  });
  it('el camino del aviso no pisa la lista de borrados', () => {
    const inicio = store.findIndex(fila => fila.includes("if (event.message.accountId !== this.adapter.accountId) return;"));
    const trecho = store.slice(inicio, inicio + 14).join('\n');
    expect(inicio).toBeGreaterThan(0);
    expect(trecho).toContain('const retired =');
    expect(trecho).not.toContain('deletions.set');
    expect(trecho).not.toContain("'Mensaje eliminado.'");
  });
});

describe('el gateway oye los dos avisos y arregla su sombra', () => {
  const texto = gateway.join('\n');
  it('la frase de Android es la misma, carácter a carácter', () => {
    igual(java, 481, 'Telegram no confirmó un envío. Revisa su estado en el chat antes de volver a enviarlo.', texto);
    linea(gateway, 137, "const SEND_FAILED = 'Telegram no confirmó un envío. Revisa su estado en el chat antes de volver a enviarlo.';");
    linea(gateway, 1438, "this.emit({ type: 'error', message: SEND_FAILED })");
  });
  it('los dos casos entran en el despacho, no en el default', () => {
    linea(gateway, 1430, "case 'updateMessageSendSucceeded':");
    linea(gateway, 1431, 'this.enqueueMapping(() => this.handleNewMessage(update.message, positiveNumber(update.old_message_id)));');
    linea(gateway, 1433, "case 'updateMessageSendFailed':");
    linea(gateway, 1431, 'positiveNumber(update.old_message_id)');
  });
  it('la fila se arma con la llave puesta', () => {
    linea(gateway, 1628, 'private async handleNewMessage(message: TdObject, replaces = 0) {');
    linea(gateway, 1643, 'edited: false, ...(replaces ? { replaces } : {}) });');
  });
  it('la sombra quita el borrador antes de volcar, como la ventana de Android', () => {
    linea(gateway, 1113, 'this.store.removeMessages(event.message.chatId, [messageKey(event.message.accountId, event.message.chatId, event.replaces!)])');
    linea(gateway, 1114, 'this.store.upsertMessage(event.message);');
    linea(gateway, 1111, 'TdSession.java:474');
  });
});

describe('la pestaña publicada se entera por el fotograma de estado', () => {
  it('el puerto del producto deja pasar el estado y la autenticación, y nada más', () => {
    expect(puerto.join('\n')).toContain("if (event.type === 'state') port.onmessage?.({ data: JSON.stringify({ event: 'state', ...(event.snapshot === true ? { snapshot: true } : {}), state: withHuecos(event.state) }) });"); // FR: el fotograma del stream pasa por el pliegue de los huecos; sigue siendo el mismo `JSON.stringify`.
    expect(puerto.join('\n')).toContain("if (event.type === 'auth' && typeof event.auth?.step === 'string') {");
    linea(puente, 122, "if (data.event === 'state' && data.state && typeof data.state === 'object') { applyNativeState(data.state, false, data.snapshot === true); return; }");
  });
  it('el fotograma reemplaza la ventana en lugar de mezclarla', () => {
    linea(puente, 99, 'acceptState({ ...base, ...next, startupError: undefined });');
  });
  it('cada aviso arrastra su fotograma, y por eso la sombra alcanza', () => {
    linea(gateway, 1083, "[event, { type: 'state', state: this.stateSnapshot() }]");
    linea(gateway, 1126, "case 'error': this.store.setError(event.message); break;");
  });
  it('la frase del fracaso viaja en el campo que la pantalla avisa', () => {
    linea(gateway, 1438, 'this.store.setNotice(SEND_FAILED)');
    linea(sombra, 100, 'setNotice(text: string): void { this.notice = text; }');
    linea(sombra, 462, 'notice: this.notice,');
    linea(modelo, 210, 'notice: string;');
    linea(app, 516, 'useEffect(()=>{if(state.notice)setToast(state.notice);},[state.notice]);');
  });
});

describe('ronda ER · las fichas', () => {
  const validacion = filas('../../../docs/validation.md').join('\n');
  const plan = filas('../../../docs/superpowers/plans/2026-11-25-web-parity.md').join('\n');
  const cuenta = (fuente: string, aguja: string) => fuente.split(aguja).length - 1;

  it('la ronda está escrita donde se lee', () => {
    expect(cuenta(validacion, 'Ronda ER web ·'), 'el bloque de la ronda en validación').toBe(1);
    expect(validacion).toContain('Despliegue de la ronda ER ·');
    expect(plan).toContain('## Ampliación hasta la ronda VIII');
    expect(plan).toContain('EM, EN, EO, EP, EQ, ER, ES, ET, EU, EV, EW, EX, EY, EZ, FA, FB, FC, FD, FE, FF, GG, HH, II, III, IV, V, VI) añadieron bloques enteros');
  });
});
