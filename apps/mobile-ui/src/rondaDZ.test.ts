import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Ronda DZ: la puerta del chat secreto.
 *
 * **Qué faltaba.** La pantalla tenía la puerta montada desde hace rondas —`App.tsx:824` abre el diálogo y manda
 * la orden con el nombre público, y el `chat.secretState` de `App.tsx:828` pinta el cuadro de
 * seguridad y `PeerProfile.tsx:124` los resume en la ficha— pero el puente web no existía: `chat.secret` no estaba
 * en `WEB_METHODS`, así que la orden moría en el filtro de métodos, y `tdlib.ts` marcaba cualquier `chatTypeSecret`
 * como conversación no disponible. La interfaz ofrecía una cosa que el cliente web no hacía, que es el defecto que
 * estas rondas miden.
 *
 * **Qué se prueba aquí.** En Android son cinco piezas: el brazo del puente (`NativeBridge.java:511`), la lista de
 * métodos del puente (`BridgePolicy.java:14`), las dos negativas antes de crear nada (`TdSession.java:729`), el
 * cache que alimenta la fila (`TdSession.java:32` y su aviso en `TdSession.java:317`, leído por `TdSession.java:728`
 * y tirado en el reset de `TdSession.java:340`), la guarda de escritura (`ChatAccessPolicy.java:7` desde
 * `TdSession.java:733`) y la proyección de estado y huella (`NativeSnapshot.java:120`). Del lado web, el viaje
 * completo: la clave declarada y delegada (`rpc.ts:13` y `rpc.ts:493`), el brazo que lee y escribe
 * (`web-operations.ts:1233` y `web-operations.ts:4891`), el cache y la fila (`tdlib.ts:545`, `tdlib.ts:1266` y
 * `tdlib.ts:420`) y la misma guarda de `web-catalog.ts:130`.
 *
 * **Lo que no viaja.** `session.open(chat.id)` de `NativeBridge.java:511` no abre una ventana nueva: es el mismo
 * `openChat` que usa `chat.find`, y el `chats.put` de `TdSession.java:729` lo hace el `upsertChat` de la sesión. El
 * host de Windows sigue sin brazo (`chat.secret` no aparece en `TelegramService.cs`) y por eso `desktopScope.ts:93`
 * lo sigue listado entre lo pendiente del escritorio. Tampoco viaja la autofuga del contenido temporal: la
 * autodestrucción de un secreto sigue proyectándose como «Contenido temporal: ábralo en el cliente oficial».
 */

const rows = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');

const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const puente = rows(`${javaDir}NativeBridge.java`);
const medidas = rows(`${javaDir}BridgePolicy.java`);
const sesion = rows(`${javaDir}TdSession.java`);
const fotograma = rows(`${javaDir}NativeSnapshot.java`);
const acceso = rows(`${javaDir}ChatAccessPolicy.java`);
const agenda = rows('../../api/src/telegram/rpc.ts');
const brazos = rows('../../api/src/telegram/web-operations.ts');
const mapa = rows('../../api/src/telegram/tdlib.ts');
const politica = rows('../../api/src/telegram/web-catalog.ts');
const clave = rows('../../api/src/telegram/web-secret.ts');
const modelo = rows('../../../packages/telegram/src/web-state.ts');
const borde = rows('../../edge/src/index.ts');
const contrato = rows('./contract.ts');
const aplicacion = rows('./App.tsx');
const ficha = rows('./PeerProfile.tsx');
const alcance = rows('./desktopScope.ts');
const host = rows('../../desktop/src/WRGram.Desktop/TelegramService.cs');
const pruebaPuente = rows('../../api/src/telegram/web-secret.test.ts');
const pruebaMapa = rows('../../api/src/telegram/tdlib.test.ts');

/** Leo la línea citada, para que un número suelto no valga como prueba. */
function linea(filas: string[], at: number, aguja: string): string {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  if (fila === undefined) throw new Error(`Falta la línea ${at}`);
  expect(fila, `línea ${at}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}

/** El brazo entero: desde su firma hasta el final del archivo, sin los comentarios de doc del camino. */
function cuerpo(nombre: string): string {
  const inicio = brazos.findIndex(fila => fila.includes(`function ${nombre}(`));
  return brazos.slice(inicio).filter(fila => !/^\s*(\/\/|\*|\/\*)/.test(fila)).join('\n');
}

describe('Android, línea por línea', () => {
  it('la puerta del puente llama a `createSecret` y contesta con el chat creado', () => {
    linea(puente, 511, 'case "chat.secret":requireAccount();session.createSecret(BridgePolicy.text(p,"username",33),chat->{session.open(chat.id);a.ok(true);},a::fail);break;');
    linea(medidas, 14, '"chat.secret"');
    // `BridgePolicy.text(p,"username",33)`: el recorte del nombre lo hace el puente antes de tocar Telegram.
    expect(String(puente[510]).includes('BridgePolicy.text(p,"username",33)')).toBe(true);
  });

  it('las dos negativas caen antes de mandar `CreateNewSecretChat`', () => {
    linea(sesion, 729, 'if(!(chat.type instanceof TdApi.ChatTypePrivate)||((TdApi.ChatTypePrivate)chat.type).userId==selfId){failure.accept("Elige una persona, no un canal o tu propia cuenta.");return;}');
    linea(sesion, 729, 'if(!(user.type instanceof TdApi.UserTypeRegular)){failure.accept("Los chats secretos solo pueden crearse con personas, no con bots.");return;}');
    linea(sesion, 729, 'perform(new TdApi.CreateNewSecretChat(userId),created->{chats.put(created.id,created);completed.accept(created);},failure);');
    // El orden manda: el `GetUser` va después de saber que el chat es privado, y la creación después de las dos.
    const fila = sesion[728];
    expect(fila.indexOf('Elige una persona')).toBeLessThan(fila.indexOf('new TdApi.GetUser'));
    expect(fila.indexOf('new TdApi.GetUser')).toBeLessThan(fila.indexOf('CreateNewSecretChat'));
  });

  it('la fila de la clave la cachea el aviso y la lee el chat, nunca una consulta', () => {
    linea(sesion, 32, 'Map<Integer,TdApi.SecretChat> secretChats=new HashMap<>()');
    linea(sesion, 317, 'secretChats.put(secret.id,secret);emit("chats");emit("messages")');
    linea(sesion, 728, 'return chat!=null&&chat.type instanceof TdApi.ChatTypeSecret?secretChats.get(((TdApi.ChatTypeSecret)chat.type).secretChatId):null;');
    linea(sesion, 340, 'secretChats.clear()');
    expect(sesion.slice(0, 760).some(fila => /new TdApi\.GetSecretChat\b/.test(fila)), 'TdSession.java: no se pregunta la fila, se oye').toBe(false);
  });

  it('en un secreto escribe la clave, no los permisos del chat', () => {
    linea(sesion, 733, 'if (chat.type instanceof TdApi.ChatTypeSecret) return ChatAccessPolicy.secretReady(secret(chat));');
    linea(acceso, 7, 'static boolean secretReady(TdApi.SecretChat secret){return secret!=null&&secret.state instanceof TdApi.SecretChatStateReady;}');
  });

  it('la pantalla ve el estado y los treinta y dos bytes de la huella', () => {
    linea(fotograma, 120, 'data.put("secretState",secret.state instanceof TdApi.SecretChatStateReady?"ready":secret.state instanceof TdApi.SecretChatStatePending?"pending":"closed")');
    linea(fotograma, 120, 'secret.keyHash!=null&&secret.keyHash.length>=32');
    linea(fotograma, 120, 'for(int i=0;i<32;i++)hash.append(String.format(java.util.Locale.ROOT,"%02x"');
  });
});

describe('La web, punto por punto', () => {
  it('la clave está declarada, delegada y contada', () => {
    linea(agenda, 14, "'chat.saved', 'chat.find', 'chat.secret', 'chat.pin',");
    linea(agenda, 527, "case 'chat.secret': return session.webOperation(method, params);");
    linea(brazos, 1333, "case 'chat.secret': return createSecretChat(context, params);");
    linea(borde, 117, 'const TG_METODOS = 363;');
  });

  it('el brazo lee las dos filas antes de escribir, con las negativas de Android', () => {
    const texto = cuerpo('createSecretChat');
    expect(texto).toContain("context.invoke({ _: 'searchPublicChat', username: username(params.username) })");
    expect(texto).toContain("invalid(SECRET_NOT_PERSON)");
    expect(texto).toContain("context.invoke({ _: 'getUser', user_id: userId })");
    expect(texto).toContain("invalid(SECRET_NOT_HUMAN)");
    expect(texto).toContain("context.invoke({ _: 'createNewSecretChat', user_id: userId })");
    expect(texto).toContain('await context.openChat(id(String(chat.id)))');
    // El identificador lo decide Telegram: lo que traiga el visitante no se usa.
    expect(texto).not.toContain("createNewSecretChat', user_id: String(params");
  });

  it('la sesión cachea la fila por aviso y la proyecta en la bandeja', () => {
    linea(mapa, 590, 'private readonly secretChats = new Map<string, TdObject>()');
    linea(mapa, 1394, "case 'updateSecretChat': { const row = update.secret_chat; if (row?.id != null) { const key = idString(row.id); this.secretChats.set(key, row);");
    linea(mapa, 1751, "secret: (id) => this.secretChats.get(id)");
    linea(mapa, 2042, 'this.webCatalog.clear(); this.secretChats.clear();');
    linea(mapa, 374, "typeId === 'chatTypeSecret' ? lookup.secret?.(String(type.secret_chat_id ?? ''))");
    linea(mapa, 465, "...(isSecret ? { type: 'secret', secretState: secretStateOf(secret), ...(secretPrint ? { fingerprint: secretPrint } : {}) } : {})");
  });

  it('escribir deja de ser un favor de los permisos y pasa a ser un acuerdo de clave', () => {
    linea(mapa, 396, 'const canSendText = !unavailable && !isChannel && !special && status !== \'left\' && (isSecret ? secretOk : status === \'admin\' || canSendPermission);');
    linea(mapa, 402, 'isSecret ? (secretOk ? undefined : secretStateOf(secret) === \'pending\' ? SECRET_WAIT_KEY : SECRET_CLOSED)');
    linea(mapa, 385, '(isSecret && !secret) ||');
    linea(politica, 130, "if (chat.type?._ === 'chatTypeSecret') return secretReady(secret);");
    linea(politica, 128, 'export function chatSendsText(chat: TdValue | undefined, supergroup: TdValue | undefined, secret?: TdValue): boolean {');
    linea(brazos, 4069, 'canSend: !!account && chatSendsText(raw, group, context.secretOf?.(raw))');
    linea(mapa, 2257, "secretOf: (chat: TdObject | undefined) => (chat?.type?._ === 'chatTypeSecret' ? this.secretChats.get(");
  });

  it('la fila del contrato lleva el estado y la huella, y la pantalla ya los leía', () => {
    linea(modelo, 20, "secretState?: 'pending'|'ready'|'closed'; fingerprint?: string;");
    linea(contrato, 30, "secretState?: 'pending'|'ready'|'closed'");
    linea(contrato, 30, "fingerprint?: string");
    expect(aplicacion[826]).toContain("run(secret?'chat.secret':'chat.find',{username})");
    expect(aplicacion[827]).toContain("{chat.secretState==='ready'?'E2EE listo'");
    expect(aplicacion[827]).toContain('<pre className="secret-fingerprint">{chat.fingerprint||');
    expect(ficha[123]).toContain("chat.secretState === 'ready' ? 'Cifrado de extremo a extremo'");
    expect(ficha[123]).toContain('{chat.fingerprint&&<pre>{chat.fingerprint}</pre>}');
    // Las tres piezas que hasta hoy solo pintaban en Android: el candado de la fila, el rótulo de la ficha y el
    // filtro de la bandeja, las tres pendientes del `type` que la ronda DZ empieza a proyectar.
    expect(rows('./Inbox.tsx')[98]).toContain("chat.type === 'secret' && <LockKeyhole size={12} aria-label=\"Chat secreto\"/>");
    expect(ficha[61]).toContain("chat?.type === 'secret' ? 'Chat secreto'");
    expect(rows('./InboxTabs.tsx')[10]).toContain("['secret','Chats secretos']");
  });

  it('las tres palabras del estado son las de la fila, y ninguna se inventa', () => {
    linea(clave, 29, "secretChatStatePending: 'pending', secretChatStateReady: 'ready', secretChatStateClosed: 'closed'");
    linea(clave, 25, "secret?.state?._ === 'secretChatStateReady'");
    linea(clave, 40, 'export const SECRET_FINGERPRINT_BYTES = 32;');
    expect(clave[24]).not.toContain('return true');
  });
});

describe('Lo que no viaja, declarado', () => {
  it('el host de Windows sigue sin brazo y el alcance lo sigue negando', () => {
    expect(host.some(fila => fila.includes('"chat.secret"'))).toBe(false);
    linea(alcance, 92, "'chat.transfer.check', 'chat.secret']");
  });

  it('el andamio no finge un chat secreto creado desde el navegador', () => {
    // `chat.find` tampoco tiene rama en el andamio: las dos puertas caen en el rechazo genérico del simulacro, que
    // es lo honesto mientras el andamio no tenga una cuenta donde crear el chat.
    expect(rows('./preview.ts').some(fila => fila.includes("'chat.secret'"))).toBe(false);
    expect(rows('./preview.ts').some(fila => fila.includes("'chat.find'"))).toBe(false);
  });

  it('lo que Android no hace en un secreto, la web tampoco lo promete', () => {
    // Las negativas de la familia secreta que ya estaban escritas siguen en su sitio: la ronda DZ abre la puerta y
    // la guarda de escritura, no inventa encuestas, historias ni galerías sobre un chat que no tiene nube.
    expect(brazos.join('\n')).toContain("'chatTypeSecret'");
    expect(pruebaPuente.join('\n')).toContain("expect(sinBuscar.invoke.mock.calls.map(call => call[0]._)).toEqual(['searchPublicChat', 'getUser', 'createNewSecretChat'])");
    expect(pruebaMapa.join('\n')).toContain("expect(fila.web?.secretState).toBe('pending')");
  });
});
