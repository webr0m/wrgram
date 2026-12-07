import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  SECRET_CLOSED, SECRET_FINGERPRINT_BYTES, SECRET_NOT_HUMAN, SECRET_NOT_PERSON, SECRET_STATES, SECRET_WAIT_KEY,
  secretFingerprint, secretReady, secretStateOf,
} from './web-secret';
import { chatSendsText } from './web-catalog';
import { executeWebOperation, type WebOperationContext } from './web-operations';
import type { TdValue } from './web-text';

/**
 * Ronda DZ: la política del chat secreto y su puerta.
 *
 * Lo que se mide aquí sale de tres archivos de Android que no tocan la red: `ChatAccessPolicy.java:7` (cuándo se
 * escribe), `NativeSnapshot.java:120` (qué ve la pantalla) y `TdSession.java:729` (las dos negativas antes de
 * crear nada). La escritura en sí, con sus dos lecturas, vive en el brazo de `web-operations.ts`, y el cache que
 * alimenta la proyección en `tdlib.ts`: aquí se prueba el brazo con un mock de sesión, igual que la cartera de la
 * ronda DY, porque con una cuenta real no se comprueba sin autorización de Telegram.
 */

const filas = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const puente = filas('../../../mobile/android/app/src/main/java/cc/webrom/wrgram/NativeBridge.java');
const sesion = filas('../../../mobile/android/app/src/main/java/cc/webrom/wrgram/TdSession.java');
const snapshot = filas('../../../mobile/android/app/src/main/java/cc/webrom/wrgram/NativeSnapshot.java');
const acceso = filas('../../../mobile/android/app/src/main/java/cc/webrom/wrgram/ChatAccessPolicy.java');

function linea(filas: string[], at: number, aguja: string): string {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  if (fila === undefined) throw new Error(`Falta la línea ${at}`);
  expect(fila, `línea ${at}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}

/** Los treinta y dos bytes de la huella, en el base64 con el que TDLib los entrega. */
const bytes = (cuantos = SECRET_FINGERPRINT_BYTES) => Buffer.from(Array.from({ length: cuantos }, (_, at) => at * 7 + 3));
const clave = (cuantos?: number) => bytes(cuantos).toString('base64');

const CUENTA = '900';
const PRIVADO = { _: 'chat', id: '77', type: { _: 'chatTypePrivate', user_id: '500' } };
const PROPIA = { _: 'chat', id: '78', type: { _: 'chatTypePrivate', user_id: CUENTA } };
const CANAL = { _: 'chat', id: '79', type: { _: 'chatTypeSupergroup', supergroup_id: '3', is_channel: true } };
const PERSONA = { _: 'user', id: '500', type: { _: 'userTypeRegular' } };
const BOT = { _: 'user', id: '500', type: { _: 'userTypeBot' } };
const NUEVO = { _: 'chat', id: '4001', type: { _: 'chatTypeSecret', secret_chat_id: '31', user_id: '500' } };

/** La sesión de prueba: las respuestas por nombre de función y la cuenta que se espera abierta. */
function caja(opciones: { respuestas?: Record<string, unknown>; cuenta?: string } = {}) {
  const respuestas = opciones.respuestas ?? {};
  const invoke = vi.fn(async (query: TdValue) => (respuestas[query._] ?? {}) as TdValue);
  const opened: string[] = [];
  const context = {
    invoke,
    selfId: () => opciones.cuenta ?? CUENTA,
    activeId: () => '77',
    openChat: vi.fn(async (chatId: string) => { opened.push(chatId); }),
  } as unknown as WebOperationContext;
  return { context, invoke, respuestas, opened };
}

const abrir = (caja: { context: WebOperationContext }, username = 'ana_venta') =>
  executeWebOperation(caja.context, 'chat.secret', { username }) as Promise<boolean>;

describe('el estado de la clave, como lo lee Android', () => {
  it('solo `ready` deja escribir, y las otras dos formas no', () => {
    linea(acceso, 7, 'static boolean secretReady(TdApi.SecretChat secret){return secret!=null&&secret.state instanceof TdApi.SecretChatStateReady;}');
    expect(secretReady(undefined)).toBe(false);
    expect(secretReady({})).toBe(false);
    expect(secretReady({ state: { _: 'secretChatStatePending' } })).toBe(false);
    expect(secretReady({ state: { _: 'secretChatStateClosed' } })).toBe(false);
    expect(secretReady({ state: { _: 'secretChatStateReady' } })).toBe(true);
  });

  it('los tres nombres del contrato son los de la fila del fotograma', () => {
    linea(snapshot, 120, 'secret.state instanceof TdApi.SecretChatStateReady?"ready":secret.state instanceof TdApi.SecretChatStatePending?"pending":"closed"');
    expect(Object.keys(SECRET_STATES).sort()).toEqual(['secretChatStateClosed', 'secretChatStatePending', 'secretChatStateReady']);
    expect(secretStateOf(undefined)).toBe('closed');
    expect(secretStateOf({ state: { _: 'secretChatStatePending' } })).toBe('pending');
    expect(secretStateOf({ state: { _: 'secretChatStateReady' } })).toBe('ready');
    expect(secretStateOf({ state: { _: 'secretChatStateClosed' } })).toBe('closed');
    // El `else` de `:120` no distingue estado desconocido de chat cerrado: aquí tampoco.
    expect(secretStateOf({ state: { _: 'secretChatStateFuturo' } })).toBe('closed');
  });

  it('la huella son treinta y dos números de dos dígitos, ocho por línea', () => {
    linea(snapshot, 120, 'if(secret.keyHash!=null&&secret.keyHash.length>=32)');
    const printed = secretFingerprint(clave());
    const parts = printed.split(/\s/);
    expect(parts).toHaveLength(SECRET_FINGERPRINT_BYTES);
    expect(printed.split('\n')).toHaveLength(4);
    expect(parts[8]).toMatch(/^[0-9a-f]{2}$/);
    expect(parts[0]).toBe('03');
    expect(parts[31]).toBe((31 * 7 + 3).toString(16).padStart(2, '0'));
    // Menos de treinta y dos bytes es «sin huella», igual que en la fila de Android, que no pone la clave.
    expect(secretFingerprint(clave(31))).toBe('');
    expect(secretFingerprint('')).toBe('');
    expect(secretFingerprint(undefined)).toBe('');
    // Con más de treinta y dos, `:120` itera hasta 32: la huella de cuarenta bytes empieza igual que la de treinta y dos.
    expect(secretFingerprint(clave(40)).split('\n')[0]).toBe(printed.split('\n')[0]);
    expect(secretFingerprint(clave(40))).toBe(printed);
  });
});

describe('la guarda del envío', () => {
  it('un chat secreto corta por el estado de la clave y no por los permisos', () => {
    linea(sesion, 733, 'if (chat.type instanceof TdApi.ChatTypeSecret) return ChatAccessPolicy.secretReady(secret(chat));');
    const secreto = { _: 'chat', id: '4001', type: { _: 'chatTypeSecret', secret_chat_id: '31', user_id: '500' }, permissions: { can_send_basic_messages: false } };
    expect(chatSendsText(secreto, undefined)).toBe(false);
    expect(chatSendsText(secreto, undefined, { state: { _: 'secretChatStatePending' } })).toBe(false);
    expect(chatSendsText(secreto, undefined, { state: { _: 'secretChatStateClosed' } })).toBe(false);
    expect(chatSendsText(secreto, undefined, { state: { _: 'secretChatStateReady' } })).toBe(true);
    // Un privado normal sigue con su regla de permisos de siempre: la ronda DZ no lo tocó.
    expect(chatSendsText({ _: 'chat', type: { _: 'chatTypePrivate', user_id: '9' }, permissions: { can_send_basic_messages: false } }, undefined, { state: { _: 'secretChatStateReady' } })).toBe(false);
  });
});

describe('la puerta, brazo por brazo', () => {
  it('las dos negativas de `TdSession.java:729` caen antes de escribir', async () => {
    linea(puente, 511, 'case "chat.secret":requireAccount();session.createSecret(BridgePolicy.text(p,"username",33)');
    linea(sesion, 729, 'if(!(chat.type instanceof TdApi.ChatTypePrivate)||((TdApi.ChatTypePrivate)chat.type).userId==selfId){failure.accept("Elige una persona, no un canal o tu propia cuenta.");return;}');
    expect(sesion[728]).toContain('if(!(user.type instanceof TdApi.UserTypeRegular)){failure.accept("Los chats secretos solo pueden crearse con personas, no con bots.");return;}');
    expect(SECRET_NOT_PERSON).toBe('Elige una persona, no un canal o tu propia cuenta.');
    expect(SECRET_NOT_HUMAN).toBe('Los chats secretos solo pueden crearse con personas, no con bots.');

    for (const [nombre, chat] of [['un canal', CANAL], ['la cuenta propia', PROPIA]] as [string, TdValue][]) {
      const prueba = caja({ respuestas: { searchPublicChat: chat } });
      await expect(abrir(prueba)).rejects.toThrow(SECRET_NOT_PERSON);
      expect(prueba.invoke.mock.calls.map(call => call[0]._), nombre).toEqual(['searchPublicChat']);
    }
    const bot = caja({ respuestas: { searchPublicChat: PRIVADO, getUser: BOT } });
    await expect(abrir(bot)).rejects.toThrow(SECRET_NOT_HUMAN);
    expect(bot.invoke.mock.calls.map(call => call[0]._)).toEqual(['searchPublicChat', 'getUser']);
  });

  it('el nombre mal formado no llega a Telegram', async () => {
    const prueba = caja({ respuestas: { searchPublicChat: PRIVADO } });
    await expect(abrir(prueba, 'ana')).rejects.toThrow('Nombre de usuario no válido.');
    expect(prueba.invoke).not.toHaveBeenCalled();
    await expect(abrir(caja(), 'https://t.me/ana_venta')).rejects.toThrow('Nombre de usuario no válido.');
  });

  it('la creación va con la persona que dijo Telegram, y la pantalla se va a ese chat', async () => {
    const sinBuscar = caja({ respuestas: { searchPublicChat: PRIVADO, getUser: PERSONA, createNewSecretChat: NUEVO } });
    await expect(abrir(sinBuscar, '@ana_venta')).resolves.toBe(true);
    expect(sinBuscar.invoke.mock.calls.map(call => call[0]._)).toEqual(['searchPublicChat', 'getUser', 'createNewSecretChat']);
    expect(sinBuscar.invoke.mock.calls[2][0]).toEqual({ _: 'createNewSecretChat', user_id: '500' });
    expect(sinBuscar.opened).toEqual(['4001']);
    // El identificador lo puso TDLib en la respuesta, no el visitante: `params.id` no entra en el brazo.
    const conId = caja({ respuestas: { searchPublicChat: PRIVADO, getUser: PERSONA, createNewSecretChat: NUEVO } });
    await expect(executeWebOperation(conId.context, 'chat.secret', { username: 'ana_venta', id: '1', chatId: '2', userId: '3' })).resolves.toBe(true);
    expect(conId.invoke.mock.calls[2][0]).toEqual({ _: 'createNewSecretChat', user_id: '500' });
  });

  it('las tres órdenes son las que la interfaz ya pedía', async () => {
    const agenda = filas('./rpc.ts');
    linea(agenda, 14, "'chat.saved', 'chat.find', 'chat.secret', 'chat.pin',");
    linea(agenda, 527, "case 'chat.secret': return session.webOperation(method, params);");
    const brazos = filas('./web-operations.ts');
    linea(brazos, 1333, "case 'chat.secret': return createSecretChat(context, params);");
    const pantalla = filas('../../../mobile-ui/src/App.tsx');
    expect(pantalla[827]).toContain("run(secret?'chat.secret':'chat.find',{username})");
  });
});

describe('lo que la ronda no se inventó', () => {
  it('la puerta niega su frase antigua y la web no finge el acuerdo', () => {
    const brazo = filas('./web-operations.ts').join('\n');
    const fotograma = filas('./tdlib.ts').join('\n');
    const politica = filas('./web-secret.ts').join('\n');
    expect(brazo).not.toContain('Los chats secretos no están disponibles en este cliente web.');
    expect(fotograma).not.toContain('Los chats secretos no están disponibles en este cliente web.');
    // El fotograma no repite las frases: las importa del módulo de política, que es donde Android las tendría.
    expect(fotograma).toContain('SECRET_WAIT_KEY : SECRET_CLOSED');
    expect(fotograma).toContain("type: 'secret', secretState: secretStateOf(secret)");
    expect(fotograma).toContain('case \'updateSecretChat\'');
    expect(politica).toContain(SECRET_WAIT_KEY);
    expect(politica).toContain(SECRET_CLOSED);
    expect(SECRET_WAIT_KEY).toBe('El cifrado extremo a extremo aún no está listo: espera a que la otra persona acepte la clave.');
    expect(SECRET_CLOSED).toBe('Este chat secreto está cerrado: Telegram ya no cifra mensajes nuevos en él.');
  });

  it('el brazo no escribe dos veces ni abre cache propio', () => {
    const cuerpo = filas('./web-operations.ts').join('\n').split('async function createSecretChat(')[1].split('\n}\n')[0];
    expect(cuerpo).toContain("await context.openChat(id(String(chat.id)))");
    expect(cuerpo).not.toMatch(/invoke\(\{ _: '(sendMessage|createPrivateChat|getChat)'/);
    // El identificador lo puso TDLib en la respuesta: el brazo abre esa conversación y ninguna otra.
    expect(cuerpo).toContain('await context.openChat(id(String(chat.id)))');
  });
});
