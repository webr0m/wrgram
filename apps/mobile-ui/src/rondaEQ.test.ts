import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Ronda EQ · la cola de solicitudes de ingreso deja de responder sin mirar a Telegram.
 *
 * **Qué faltaba.** `chat.requests` y `chat.request.answer` estaban declarados en el puente web y encaminados, pero
 * el brazo devolvía el arreglo crudo de TDLib —sin `total`, sin `next` y sin marcador—, leía `bio` como si fuera un
 * `Text` cuando el esquema lo declara cadena, y no preguntaba ni el tipo de chat, ni el permiso, ni guardaba el
 * marcador que emitía. La pantalla estaba escrita entera desde la ronda BG (`JoinRequestsPanel.tsx`) y su andamio
 * desde la misma ronda (`preview.ts:1983`), así que lo que el botón pulsaba no era lo que Telegram contestaba.
 *
 * **Qué se prueba aquí.** Primero Android, que fija el tamaño de página (`JoinRequests.java:12`), la forma de la
 * fila (`:23-28`), el marcador opaco (`:44`) y las tres negativas (`:51`, `:59`, `:61`), y en el puente el orden de
 * la lectura (`NativeBridge.java:3563-3573`) y las cuatro guardas de la respuesta (`:3613-:3624`) con su diálogo
 * (`:3625-3636`). Después el molde web (`web-joinrequests.ts`) y los dos brazos (`web-operations.ts`), renglón a
 * renglón donde el orden importa. Al final la pantalla, que ahora confirma antes de escribir.
 *
 * **Qué se adaptó, que no es copiar.** Android resuelve los nombres desde su caché de sesión y solo tira de
 * `GetUser` por los que le faltan (`NativeBridge.java:3586`); el gateway pregunta a TDLib por cada fila, que es un
 * método gratuito y lee la base local, así que el atajo no existe aquí. Android guarda el marcador en cuatro campos
 * del puente (`:60`); la web lo anota en la sesión (`web-operations.ts:119`) porque su sesión vive en el proceso del
 * gateway y no en la pestaña. Y lo que sí se queda del lado del aparato es la confirmación: el `AlertDialog` de
 * `NativeBridge.java:3625-3636` no baja por el cable, y en la web lo pone el modal propio (`App.tsx:232`) con las
 * dos frases del puente.
 */

const rows = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const puente = rows(`${javaDir}NativeBridge.java`);
const cola = rows(`${javaDir}JoinRequests.java`);
const molde = rows('../../api/src/telegram/web-joinrequests.ts');
const brazo = rows('../../api/src/telegram/web-operations.ts');
const panel = rows('./JoinRequestsPanel.tsx');
const bandeja = rows('./App.tsx');

/** Leo la línea citada, para que un número suelto no valga como prueba. */
function linea(filas: string[], at: number, aguja: string): string {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  if (fila === undefined) throw new Error(`Falta la línea ${at}`);
  expect(fila, `línea ${at}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}

/** La misma frase, buscada en dos archivos distintos: carácter a carácter, sin reescribirla. */
function igual(filas: string[], at: number, aguja: string, texto: string): void {
  expect(filas[at - 1], `línea ${at}`).toContain(aguja);
  expect(texto).toContain(aguja);
}

describe('Android proyecta la cola antes de enseñarla', () => {
  it('el tamaño de página lo fija el modelo, no quien llama', () => {
    linea(cola, 12, 'static final int PAGE = 20;');
    linea(puente, 3578, 'JoinRequests.PAGE');
  });
  it('una solicitud sin persona no es fila y la nota corta a 140', () => {
    linea(cola, 24, 'if (request == null || request.userId == 0) return null;');
    linea(cola, 27, 'limit(request.bio, 140)');
    linea(cola, 65, 'text.substring(0, size) + "…"');
  });
  it('el marcador es identificador y fecha, y roto se niega tres veces', () => {
    linea(cola, 44, 'return Long.toString(userId) + ":" + Integer.toString(date);');
    for (const at of [51, 59, 61]) linea(cola, at, '"El marcador de solicitudes no es válido."');
  });
  it('solo la página llena emite marcador', () => {
    linea(cola, 35, 'boolean full = values.length() >= PAGE;');
    linea(cola, 39, 'data.put("cursor", token(');
  });
});

describe('el puente pregunta en un orden que la web copia', () => {
  it('mirar la cola empieza por el tipo de chat y termina en el permiso', () => {
    linea(puente, 3563, 'Las solicitudes de ingreso solo existen en grupos y canales.');
    linea(puente, 3567, 'Vuelve a abrir las solicitudes para continuar.');
    linea(puente, 3573, 'Telegram no concede a esta cuenta permiso para revisar solicitudes de ingreso.');
  });
  it('el nombre lo pone la sesión y solo se pide por el que falta', () => {
    linea(puente, 3586, 'if(session.user(request.userId)==null&&!missing.contains(request.userId))missing.add(request.userId);');
    linea(puente, 3596, 'session.perform(new TdApi.GetUser(id),user->joinResolve(');
    linea(puente, 3602, 'row.put("name",NativeSnapshot.limit(session.senderName(new TdApi.MessageSenderUser(Long.parseLong(row.getString("userId")))),80));');
  });
  it('el marcador emitido se recuerda y se olvida', () => {
    linea(puente, 60, 'private long requestOwner,requestChat,requestCursorUser;private int requestCursorDate;');
    linea(puente, 3606, 'if(next==null){requestOwner=0;requestChat=0;requestCursorUser=0;requestCursorDate=0;}');
    linea(puente, 3607, 'else{requestOwner=session.selfId;requestChat=chat.id;requestCursorUser=next.userId;requestCursorDate=next.date;}');
  });
  it('responder se confirma con las dos frases del puente', () => {
    linea(puente, 3616, 'if(p.has("accountId")&&BridgePolicy.id(p,"accountId")!=session.selfId){a.ok(false);return;}');
    linea(puente, 3620, 'if(userId==0||userId==session.selfId){a.fail("Esa solicitud no se puede responder desde aquí.");return;}');
    linea(puente, 3624, 'Telegram no concede a esta cuenta permiso para decidir solicitudes de ingreso.');
    linea(puente, 3628, '.setNegativeButton("Cancelar",(d,w)->a.ok(false))');
    linea(puente, 3631, 'perform(new TdApi.ProcessChatJoinRequest(chat.id,userId,approve),a,ignored->{');
  });
  it('y al escribir tira el marcador y redibuja la fila', () => {
    linea(puente, 3632, 'requestOwner=0;requestChat=0;requestCursorUser=0;requestCursorDate=0;');
    linea(puente, 3633, 'schedule();');
  });
});

describe('el gateway web arma la página que la pantalla espera', () => {
  it('los tres números son los del modelo', () => {
    linea(molde, 15, 'export const JOIN_PAGE = 20;');
    linea(molde, 17, 'export const JOIN_BIO = 140, JOIN_NAME = 80;');
  });
  it('las cinco negativas dicen lo mismo que en Android', () => {
    const texto = molde.join('\n');
    igual(puente, 3563, 'Las solicitudes de ingreso solo existen en grupos y canales.', texto);
    igual(puente, 3567, 'Vuelve a abrir las solicitudes para continuar.', texto);
    igual(puente, 3573, 'Telegram no concede a esta cuenta permiso para revisar solicitudes de ingreso.', texto);
    igual(puente, 3620, 'Esa solicitud no se puede responder desde aquí.', texto);
    igual(cola, 51, 'El marcador de solicitudes no es válido.', texto);
  });
  it('la fila descarta al cero y la página llena es la que emite marcador', () => {
    linea(molde, 41, "if (!request || userId === '0') return undefined;");
    linea(molde, 42, 'bio: recorta(String(request.bio ?? \'\'), JOIN_BIO)');
    linea(molde, 75, 'const full = values.length >= JOIN_PAGE;');
    linea(molde, 77, "cursor: full && last ? joinToken(last.userId, last.date) : ''");
  });
  it('las dos filas del despacho delegan en el molde', () => {
    linea(brazo, 2321, 'return await joinRequestsRead(context, params);');
    linea(brazo, 2326, 'return await joinRequestAnswer(context, params);');
  });
  it('leer: chat, marcador, permiso, página y nombre de cada fila', () => {
    linea(brazo, 5153, 'invalid(JOIN_NOT_GROUP)');
    linea(brazo, 5154, 'const offset = joinOffset(params.cursor);');
    linea(brazo, 5157, 'invalid(JOIN_CURSOR_STALE)');
    linea(brazo, 5160, 'await invitePermission(context, target, JOIN_NO_READ);');
    linea(brazo, 5162, 'offset_request: offset ? joinCursor(offset) : null, limit: JOIN_PAGE');
    linea(brazo, 5167, 'name: recorta(await userTitle(context, row.userId), JOIN_NAME)');
    linea(brazo, 5171, 'context.joinQueue = issued ? { owner: context.selfId(), chat: target, user: issued.userId, date: issued.date } : undefined;');
  });
  it('responder: cuenta, identidad, permiso, escritura y marcador borrado', () => {
    linea(brazo, 5187, 'if (inviteStaleAccount(context, params)) return false;');
    linea(brazo, 5188, "const asked = params.userId === '0' ? '' : id(params.userId);");
    linea(brazo, 5190, 'if (!asked || asked === context.selfId()) invalid(JOIN_SELF);');
    linea(brazo, 5191, 'await invitePermission(context, target, JOIN_NO_WRITE);');
    linea(brazo, 5192, "{ _: 'processChatJoinRequest', chat_id: target, user_id: Number(asked), approve }");
    linea(brazo, 5193, 'context.joinQueue = undefined;');
    linea(brazo, 5194, 'await context.refreshChat(target);');
  });
  it('la marca del marcador vive en la sesión, no en la pestaña', () => {
    linea(brazo, 119, 'joinQueue?: { owner: string; chat: string; user: string; date: number };');
    expect(brazo[118]).toContain('`NativeBridge.java:60`');
  });
});

describe('la pantalla confirma antes de escribir en Telegram', () => {
  it('el botón ya no decide solo: pasa por el modal', () => {
    linea(panel, 101, 'onClick={() => confirmDecide(item, true)}');
    linea(panel, 104, 'onClick={() => confirmDecide(item, false)}');
    linea(panel, 76, 'function confirmDecide(item: JoinRequest, approve: boolean)');
  });
  it('las dos frases son las del diálogo nativo, carácter a carácter', () => {
    const texto = panel.join('\n');
    igual(puente, 3625, 'Aprobar solicitud', texto);
    igual(puente, 3625, 'Rechazar solicitud', texto);
    igual(puente, 3626, 'entrará en «', texto);
    igual(puente, 3626, '» en cuanto Telegram lo confirme. Podrás retirarlo después desde Miembros.', texto);
    igual(puente, 3627, 'Se descartará la solicitud de «', texto);
    igual(puente, 3627, '». La persona podrá enviar otra si sigue teniendo un enlace válido.', texto);
    igual(puente, 3629, 'Aprobar en Telegram', texto);
    igual(puente, 3629, 'Rechazar en Telegram', texto);
  });
  it('cancelar no manda nada', () => {
    linea(panel, 77, 'if (deciding) return;');
    expect(linea(panel, 83, '() => void decide(item, approve), !approve)')).toContain('decide(item, approve)');
  });
  it('quien pregunta es el modal de la aplicación', () => {
    linea(panel, 17, 'ask(title: string, text: string, label: string, action: () => void, danger?: boolean): void;');
    linea(bandeja, 233, 'const confirm=(title:string,text:string,label:string,action:()=>void,danger=false)=>setDialog({');
    linea(bandeja, 1303, 'accountId={state.selfId} ask={confirm}');
  });
});

describe('ronda EQ · las fichas', () => {
  const validacion = rows('../../../docs/validation.md').join('\n');
  const plan = rows('../../../docs/superpowers/plans/2026-11-25-web-parity.md').join('\n');
  const cuenta = (fuente: string, aguja: string) => fuente.split(aguja).length - 1;

  it('la ronda está escrita donde se lee', () => {
    expect(cuenta(validacion, 'Ronda EQ web ·'), 'el bloque de la ronda en validación').toBe(1);
    expect(validacion).toContain('Despliegue de la ronda EQ ·');
    expect(plan).toContain('## Ampliación hasta la ronda VIII');
    expect(plan).toContain('EL, EM, EN, EO, EP, EQ, ER, ES, ET, EU, EV, EW, EX, EY, EZ, FA, FB, FC, FD, FE, FF, GG, HH, II, III, IV, V, VI) añadieron bloques enteros');
  });
});
