import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { indice as indiceDe } from './agujas';

/**
 * Ronda EP · la fila del chat sabe cuántas historias tiene y cuánta gente espera.
 *
 * **Qué faltaba.** La interfaz compartía dos aspecto de la fila que el teléfono sí pintaba: el anillo de
 * historias del avatar (`PeerProfile.tsx:86`) y el contador del menú «Solicitudes de ingreso (3)»
 * (`App.tsx:1028`). En Android los escribe la chapa con `activeStories` (`NativeSnapshot.java:91`) y `requests`
 * (`NativeSnapshot.java:94`), y el material sale de dos avisos de TDLib que `TdSession` escucha:
 * `UpdateChatActiveStories` (`TdSession.java:389`) y `UpdateChatPendingJoinRequests` (`TdSession.java:419`).
 * El gateway no tenía ninguno de los dos `case`, así que `mapTdChat` no podía escribir la clave y ambas pantallas
 * web mostraban «sin historias» y «sin solicitudes» aunque Telegram las estuviera anunciando.
 *
 * **Qué se prueba aquí.** Primero el puente, que fija de dónde sale cada cifra y con qué condición se escribe:
 * el recuento (`activeStoryCount`, `TdSession.java:156`) no el objeto, y `requests` solo si es mayor que cero.
 * Después las dos ramas web (`tdlib.ts:1283` y `tdlib.ts:1284`), la proyección (`tdlib.ts:420`) y el reset
 * (`tdlib.ts:1874`). Al final las cuatro claves del contrato, que son las que ya leían las pantallas.
 *
 * **Qué se adaptó, que no es copiar.** Android guarda el `ChatActiveStories` entero (`TdSession.java:52`) porque
 * su bandeja de historias recorre la lista, y al oír el aviso re-emite `emit("chats")` y redrawa la lista
 * completa. La web no tiene bandeja propia —`PeerProfile.tsx:86` solo decide si el botón existe—, así que la
 * caché guarda el número que la proyección va a escribir (`tdlib.ts:545`) y el aviso re-mapea solo la fila
 * tocada (`tdlib.ts:1288`), que es lo que `syncChat` sabe hacer. Las solicitudes siguen el otro camino
 * disponible: viajan dentro del `chat`, así que se fusionan con `patchChat` (`tdlib.ts:1447`) y `mapTdChat`
 * decide si la fila lleva insignia.
 */

const rows = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const sesion = rows(`${javaDir}TdSession.java`);
const chapa = rows(`${javaDir}NativeSnapshot.java`);
const cola = rows(`${javaDir}JoinRequests.java`);
const mapa = rows('../../api/src/telegram/tdlib.ts');
const acuerdo = rows('../../../packages/telegram/src/web-state.ts');
const contrato = rows('./contract.ts');
const ficha = rows('./PeerProfile.tsx');
const bandeja = rows('./App.tsx');

/** Leo la línea citada, para que un número suelto no valga como prueba. */
function linea(filas: string[], at: number, aguja: string): string {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  if (fila === undefined) throw new Error(`Falta la línea ${at}`);
  expect(fila, `línea ${at}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}

describe('Android saca las dos cifras de dos avisos distintos', () => {
  it('las historias se recuerdan de la lista, no del chat', () => {
    linea(sesion, 52, 'private final Map<Long,TdApi.ChatActiveStories> activeStories=new HashMap<>();');
    linea(sesion, 156, 'int activeStoryCount(long chatId){TdApi.ChatActiveStories value=activeStories.get(chatId);return value==null||value.stories==null?0:value.stories.length;}');
    linea(sesion, 389, 'if(value!=null)activeStories.put(value.chatId,value);emit("chats");');
    linea(chapa, 91, 'put("activeStories",session.activeStoryCount(chat.id))');
  });
  it('el recuento se escribe siempre, con cero incluido', () => {
    const fila = linea(chapa, 91, 'put("activeStories",session.activeStoryCount(chat.id))');
    expect(fila.slice(0, indiceDe(fila, 'put("activeStories"', 0, 'cierre'))).not.toContain('if(');
    expect(linea(chapa, 94, 'if(requests>0)data.put("requests",requests);')).not.toContain('activeStories');
  });
  it('las solicitudes viven dentro del chat y solo salen si hay alguna', () => {
    linea(sesion, 419, 'if (chats.containsKey(value.chatId)) chats.get(value.chatId).pendingJoinRequests = value.pendingJoinRequests; emit("chats");');
    linea(chapa, 94, 'int requests=JoinRequests.count(chat);if(requests>0)data.put("requests",requests);');
    linea(cola, 18, 'if (chat == null || chat.pendingJoinRequests == null) return 0;');
    linea(cola, 19, 'return Math.max(0, chat.pendingJoinRequests.totalCount);');
  });
  it('el reset de la cuenta tira la caché de historias con el resto', () => {
    linea(sesion, 340, 'activeStories.clear();');
  });
});

describe('el gateway oye los dos avisos y los proyecta', () => {
  it('la caché guarda el número que la fila va a escribir', () => {
    linea(mapa, 355, 'stories?(chatId: string): number;');
    linea(mapa, 590, 'private readonly activeStories = new Map<string, number>();');
    linea(mapa, 1751, 'stories: (id) => this.activeStories.get(id) ?? 0,');
    expect(/activeStories = new Map<string, TdObject/.test(mapa[554])).toBe(false);
  });
  it('el aviso de historias recuenta y re-mapea solo su fila', () => {
    linea(mapa, 1358, "case 'updateChatActiveStories': { const row = update.active_stories; if (row?.chat_id != null) { const key = idString(row.chat_id); this.activeStories.set(key, Array.isArray(row.stories) ? row.stories.length : 0); this.syncChat(key); } } break;");
    expect(mapa[1357]).toContain('this.activeStories.set(key, Array.isArray(row.stories) ? row.stories.length : 0)');
    expect(mapa[1357]).not.toContain('this.chats.set');
  });
  it('el aviso de solicitudes se fusiona en el chat y deja decidir a la proyección', () => {
    linea(mapa, 1359, "case 'updateChatPendingJoinRequests': this.patchChat(update.chat_id, { pending_join_requests: update.pending_join_requests }); break;");
    expect(mapa[1358]).toContain('patchChat');
    expect(mapa[1358]).not.toContain('positiveNumber');
    expect(mapa[1358]).not.toContain('{ requests');
  });
  it('la fila escribe las dos con la condición de cada una', () => {
    linea(mapa, 465, 'activeStories: lookup.stories?.(idString(chat.id)) ?? 0,');
    linea(mapa, 465, '...(positiveNumber(chat.pending_join_requests?.total_count) > 0 ? { requests: positiveNumber(chat.pending_join_requests?.total_count) } : {}),');
    const fila = mapa[464];
    expect(fila.indexOf('activeStories:')).toBeGreaterThan(-1);
    expect(fila.indexOf('requests:')).toBeGreaterThan(fila.indexOf('activeStories:'));
    expect(fila.indexOf('readInbox:')).toBeGreaterThan(fila.indexOf('requests:'));
  });
  it('la interfaz compartida declara las dos claves nuevas', () => {
    linea(acuerdo, 20, 'requests?: number; activeStories?: number;');
    expect(acuerdo[19]).toContain('keyboard?: WebBotKeyboard');
  });
  it('la cuenta que se va no deja anillo en la que viene', () => {
    linea(mapa, 2042, 'this.secretChats.clear(); this.activeStories.clear();');
  });
});

describe('las dos cifras son las que la pantalla ya pedía', () => {
  it('el contrato del cliente las tiene opcionales', () => {
    expect(contrato[29]).toContain('activeStories?:number');
    expect(contrato[183]).toContain('export interface Chat { requests?:number }');
  });
  it('el anillo del avatar se decide con el recuento, no con la lista', () => {
    linea(ficha, 86, '{!!chat.activeStories && <button type="button" onClick={() => stories(chat)}>');
  });
  it('el menú ofrece la cola con su número y sigue ofreciendo el grupo sin él', () => {
    linea(bandeja, 1029, "(chat.requests||chat.supergroup===true||chat.type==='group'||chat.type==='channel')");
    linea(bandeja, 1029, 'setRequests(chat)');
  });
});

describe('ronda EP · las fichas', () => {
  const texto = (path: string) => rows(path).join('\n');
  const validacion = texto('../../../docs/validation.md');
  const plan = texto('../../../docs/superpowers/plans/2026-11-25-web-parity.md');
  const cuenta = (fuente: string, aguja: string) => fuente.split(aguja).length - 1;

  it('la ronda está escrita donde se lee', () => {
    expect(cuenta(validacion, 'Ronda EP web ·'), 'el bloque de la ronda en validación').toBe(1);
    expect(validacion).toContain('Despliegue de la ronda EP ·');
    expect(plan).toContain('## Ampliación hasta la ronda VIII');
    expect(plan).toContain('EL, EM, EN, EO, EP, EQ, ER, ES, ET, EU, EV, EW, EX, EY, EZ, FA, FB, FC, FD, FE, FF, GG, HH, II, III, IV, V, VI) añadieron bloques enteros');
  });
});
