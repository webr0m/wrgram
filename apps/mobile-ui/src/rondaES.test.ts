import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Ronda ES · el chip de la identidad con la que se escribe, y el hilo del foro que otro dispositivo leyó.
 *
 * **Qué faltaba.** El despacho del gateway se paraba en `updateMessageSendFailed` y dejaba en `default` dos avisos
 * que Android sí atiende. `TdSession.java:423-425` —`UpdateChatMessageSender`— guarda en su fila la identidad con la
 * que Telegram deja escribir en un foro anónimo, y `NativeSnapshot.java:119` la convierte en
 * `senderKind`/`senderId`/`senderName`, las tres claves con las que `App.tsx:1294` pinta el chip sobre el campo de
 * texto. La web no proyectaba ninguna, así que el chip no aparecía nunca —aunque el mismo `chat.message_sender_id`
 * que lo alimenta ya se lee en `web-operations.ts:2311`, donde decide si el panel de remitentes se abre o se cierra—. `updateForumTopic`
 * (`:406-410`) es la lectura del hilo abierto: sin él, la barra del tema sigue gritando no-leídos que otro
 * dispositivo ya leyó y el divisor de la ventana no cae.
 *
 * **Qué se prueba aquí.** Primero Android, que fija el orden y las palabras. Luego las tres capas por las que pasa
 * la identidad: el tipo de la fila (`web-state.ts`), su proyección (`mapTdChat` y el resolver de nombres del
 * puente) y el aviso que la renueva (`tdlib.ts`). Después la lectura del tema, que vive en la sombra de ventanas
 * (`web-store.ts`). Al final lo que sigue sin oírse, con la razón.
 *
 * **Qué se adaptó, que no es copiar.** Android cachea la fila del chat en memoria del aparato, así que el chip le
 * sale del mismo `messageSenderId` que guarda; la web reconstruye la fila desde el `chat` de TDLib en cada fotograma,
 * de modo que el aviso tiene que fusionarse en el cache del gateway (`patchChat`) para que la proyección lo vea. El
 * nombre tampoco viene en el aviso: Android lo resuelve contra su cache de usuarios y, si no lo tiene, llama a
 * `requestUser` (`TdSession.java:1313`) y pinta el chip con el nombre viejo hasta que llega el perfil. Aquí se hace
 * lo mismo por las dos mitades: `patchChat` pinta enseguida con el nombre genérico y `ensureSender`, dentro de la
 * misma cola de mapeo, retaíza la fila cuando el perfil ya está leído. `is_pinned` del aviso del tema se queda sin
 * oír —la fila del tema no proyecta fijado, como el `updateMessageIsPinned` de la ronda ER—, y lo mismo pasa con
 * `updateChatMessageAutoDeleteTime`, `updateDefaultBackground` y las tres cifras de descargas: no porque no
 * signifiquen nada, sino porque la web no tiene una fila que los lean.
 */

const filas = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const java = filas('../../mobile/android/app/src/main/java/cc/webrom/wrgram/TdSession.java');
const foto = filas('../../mobile/android/app/src/main/java/cc/webrom/wrgram/NativeSnapshot.java');
const tdlib = filas('../../api/src/telegram/tdlib.ts');
const sombra = filas('../../api/src/telegram/web-store.ts');
const protocolo = filas('../../../packages/telegram/src/web-state.ts');
const operaciones = filas('../../api/src/telegram/web-operations.ts');
const app = filas('./App.tsx');

/** Leo la línea citada, para que un número suelto no valga como prueba. */
function linea(fuente: string[], at: number, aguja: string): string {
  const fila = fuente[at - 1];
  if (fila === undefined) throw new Error(`Falta la línea ${at}`);
  expect(fila, `línea ${at}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}

describe('Android guarda la identidad elegida en la fila del chat', () => {
  it('el aviso se fusiona en la fila y se re-emite la bandeja', () => {
    linea(java, 423, 'instanceof TdApi.UpdateChatMessageSender');
    linea(java, 425, 'chats.get(value.chatId).messageSenderId = value.messageSenderId; emit("chats")');
  });
  it('la fila proyecta las tres claves del chip', () => {
    linea(foto, 119, 'if(chat.messageSenderId!=null)data.put("senderKind",TdSession.senderKind(chat.messageSenderId))');
    linea(foto, 119, '.put("senderId",String.valueOf(TdSession.senderId(chat.messageSenderId))).put("senderName",session.senderName(chat.messageSenderId))');
  });
  it('el nombre lo pone el cache, con sus tres respuestas', () => {
    linea(java, 1312, 'if (id == selfId) return "Tú"');
    linea(java, 1313, 'if (user == null) requestUser(id)');
    linea(java, 1315, 'return chat == null ? "Conversación" : chat.title');
    linea(java, 1316, 'return "Telegram"');
  });
  it('la pantalla abre el panel con el chip, y nada más lo inventa', () => {
    linea(app, 1294, '{(active.senderKind||canPublishAsBot)&&<div className="sender-bar">');
    linea(app, 1294, '{active.senderKind&&<button type="button" className="sender-chip" onClick={()=>openSenders(active)}><Megaphone size={13}/><span>{active.senderName||\'Remitente\'}</span>');
  });
});

describe('la identidad llega a la fila web por sus tres capas', () => {
  it('el contrato de la fila declara las tres claves', () => {
    linea(protocolo, 18, "senderKind?: 'user' | 'chat'; senderId?: string; senderName?: string;");
  });
  it('la proyección las escribe solo cuando Telegram dio una identidad', () => {
    linea(tdlib, 438, "chat.message_sender_id && typeof chat.message_sender_id === 'object'");
    linea(tdlib, 439, "const senderKind = chosen?._ === 'messageSenderUser' ? 'user' : chosen?._ === 'messageSenderChat' ? 'chat' : ''");
    linea(tdlib, 464, '...(senderKind && senderId ? { senderKind, senderId, ...(senderName ? { senderName } : {}) } : {})');
  });
  it('el nombre lo resuelve el puente, con el «Tú» de Android', () => {
    linea(tdlib, 1718, 'private chatSenderName(sender: TdObject): string {');
    linea(tdlib, 1721, "if (userId === this.meId) return 'Tú';");
    linea(tdlib, 1725, "|| 'Conversación';");
    linea(tdlib, 1746, 'senderName: (sender) => this.chatSenderName(sender),');
  });
  it('la misma identidad es la que ya manda el panel de remitentes', () => {
    linea(operaciones, 2337, "if (!chat.message_sender_id) return { canChoose: false, senders: [] };");
  });
});

describe('el gateway oye los dos avisos', () => {
  it('la identidad entra por el cache, como el containsKey de Android', () => {
    linea(tdlib, 1345, "case 'updateChatMessageSender':");
    linea(tdlib, 1347, 'if (!this.chats.has(chatId)) break;');
    linea(tdlib, 1348, 'this.patchChat(chatId, { message_sender_id: update.message_sender_id });');
    linea(tdlib, 1349, 'await this.ensureSender(update.message_sender_id); this.patchChat(chatId, { message_sender_id: update.message_sender_id });');
  });
  it('la lectura del tema mueve la barra y el divisor', () => {
    linea(tdlib, 1308, "case 'updateForumTopic':");
    linea(tdlib, 1311, 'this.store.topicRead(chatId, topicId, positiveNumber(update.last_read_inbox_message_id))');
    linea(java, 408, 'activeTopicRead = Math.max(activeTopicRead, value.lastReadInboxMessageId)');
    linea(java, 408, 'if(activeTopicRead>=activeTopicNewest)activeTopicUnread=0');
    linea(java, 409, 'topicWindows.get(topicKey(value.chatId, value.forumTopicId))');
    linea(java, 410, 'topicRead.clearAnchor(value.lastReadInboxMessageId)');
  });
  it('la sombra hace las dos mitades del aviso, y dice si hubo cambio', () => {
    linea(sombra, 178, 'topicRead(chatId: string, topicId: number, lastReadInbox: number): boolean {');
    linea(sombra, 182, 'const read = Math.max(before, lastReadInbox);');
    linea(sombra, 183, 'const unread = read >= this.topicNewest ? 0 : this.topic.unread ?? 0;');
    linea(sombra, 185, 'this.topic = { ...this.topic, readInbox: String(read), unread };');
    linea(sombra, 191, "if (anchor > 0 && lastReadInbox >= anchor) { this.anchor.set(window, '0'); touched = true; }");
  });
});

describe('lo que sigue sin oírse, y por qué', () => {
  const texto = tdlib.join('\n');
  it('Android atiende cuatro avisos más que aquí no tienen fila', () => {
    linea(java, 393, 'instanceof TdApi.UpdateChatMessageAutoDeleteTime');
    linea(java, 318, 'instanceof TdApi.UpdateDefaultBackground');
    linea(java, 314, 'instanceof TdApi.UpdateFileAddedToDownloads');
    linea(java, 315, 'instanceof TdApi.UpdateFileDownload)');
    linea(java, 316, 'instanceof TdApi.UpdateFileRemovedFromDownloads');
  });
  it('el temporal y el fondo se piden cada vez, no se recuerdan', () => {
    // `chat.autoDelete` (`web-operations.ts:1384-1386`) vuelve a `getChat` en cada apertura, y el tema visual de la
    // pestaña es CSS del navegador: no hay fila que el aviso pueda dejar vieja.
    linea(operaciones, 1384, "case 'chat.autoDelete': {");
    linea(operaciones, 1385, "const chat = await invoke({ _: 'getChat', chat_id: id(params.id ?? context.activeId()) })");
    expect(sombra.join('\n')).not.toMatch(/background|wallpaper/);
  });
  it('las descargas de Android son el disco del aparato', () => {
    linea(java, 314, 'storeDownloadCounts');
    // La web no guarda una cola en disco: solo baja lo que la pantalla pidió, y eso ya lo trae `updateFileDownloads`
    // (`tdlib.ts:1420`), que es el único de los cuatro que tiene destinatario aquí.
    linea(tdlib, 1420, "case 'updateFileDownloads': this.downloads().note(update); break;");
    expect(texto).not.toMatch(/updateFileAddedToDownloads|updateFileRemovedFromDownloads|updateFileDownload'/);
  });
  it('el fijado del tema tampoco tiene fila donde pintarse', () => {
    expect(texto).not.toMatch(/case 'updateMessageIsPinned'/);
    const fila = linea(protocolo, 138, 'id: number; name: string; closed: boolean; readInbox?: string; unread?: number;');
    expect(fila, 'la fila del tema no tiene hueco para un fijado').not.toContain('pinned');
  });
});

describe('ronda ES · las fichas', () => {
  const validacion = filas('../../../docs/validation.md').join('\n');
  const plan = filas('../../../docs/superpowers/plans/2026-11-25-web-parity.md').join('\n');
  const cuenta = (fuente: string, aguja: string) => fuente.split(aguja).length - 1;

  it('la ronda está escrita donde se lee', () => {
    expect(cuenta(validacion, 'Ronda ES web ·'), 'el bloque de la ronda en validación').toBe(1);
    expect(validacion).toContain('Despliegue de la ronda ES ·');
    expect(plan).toContain('## Ampliación hasta la ronda VIII');
    expect(plan).toContain('EM, EN, EO, EP, EQ, ER, ES, ET, EU, EV, EW, EX, EY, EZ, FA, FB, FC, FD, FE, FF, GG, HH, II, III, IV, V, VI) añadieron bloques enteros');
  });
});
