import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  BOT_ACCOUNT_CALL, BOT_ACCOUNT_RETRY, BOT_ACCOUNT_SAVED, BOT_ACCOUNT_STORED, BOT_ACTION_PREP, BOT_ACTION_SUPER,
  BOT_AUTHOR, BOT_BAD_FORMAT, BOT_CHAT_MOVED, BOT_CIPHER_FAILED, BOT_DELETE_MOVED, BOT_EDIT_EMPTY, BOT_EMPTY,
  BOT_ENTITY_LIMIT, BOT_FATHER_NOT, BOT_FATHER_VERIFY, BOT_MOVED, BOT_NAME_LIMIT, BOT_NO_CONFIG, BOT_NO_NETWORK,
  BOT_NO_STORE, BOT_NO_USERNAME, BOT_NOT_A_BOT, BOT_NOT_SUPER, BOT_OTHER_TOKEN,
  BOT_PICK, BOT_POSTS_PAGE, BOT_POSTS_SUPER, BOT_PUBLISH_MOVED, BOT_READ_FAILED, BOT_SELF_DESTRUCT, BOT_STALE,
  BOT_TEXT_LIMIT, BOT_TEXT_ONLY, BOT_TOKEN_LIMIT, BOT_TOO_LONG, BOT_TOPIC, BOT_UNREADABLE,
  RECORD_MAX_BYTES, RECORD_MIN_BYTES, WebBotStore, botEntities, botEntityType, botPostRow, botPublishProblem,
  botRecordDto, botTextPayload, botUsername, sameBot,
} from './web-bots';
import { BOT_UNAUTHORIZED } from './web-botapi';
import { executeWebOperation, type WebOperationContext } from './web-operations';
import type { TdValue } from './web-text';

/** `BotAccounts.java:38`: el IV de GCM ocupa los doce primeros bytes del blob, así que el trece es el primer cifrado. */
const IV = 12;

/**
 * Las dos mitades del puente de bots: las funciones que juzgan (las nueve estáticas de `NativeBridge.java`) y el
 * almacén cifrado (`BotAccounts.java`). El almacén se prueba sobre un directorio temporal, porque su contrato es
 * exactamente un archivo: lo que entra cifrado con un id de cuenta no sale descifrado con otro, y lo que se escribe
 * no deja migajas.
 */
const porBorrar: string[] = [];
async function carpeta() {
  const raiz = await mkdtemp(join(tmpdir(), 'wrgram-bots-'));
  porBorrar.push(raiz);
  return raiz;
}
afterEach(async () => {
  await Promise.all(porBorrar.splice(0).map(dir => rm(dir, { recursive: true, force: true })));
});
/** La clave de una sesión: treinta y dos bytes en base64, igual que el `encryptionKey` de `tdlib.ts:559`. */
const clave = () => randomBytes(32).toString('base64');
const TOKEN = '123456789:AAaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

describe('lo que el puente puede decir de un registro', () => {
  it('el dto nunca lleva el token', () => {
    const registro = { configured: true, botUserId: '42', username: 'sample_bot', name: 'Muestreo', token: TOKEN };
    expect(botRecordDto(registro)).toEqual({ configured: true, botUserId: '42', username: 'sample_bot', name: 'Muestreo' });
    expect(JSON.stringify(botRecordDto(registro))).not.toContain('token');
    expect(botRecordDto({ botUserId: '0', username: 'x' })).toEqual({ configured: false });
    expect(botRecordDto({})).toEqual({ configured: false });
  });
  it('el token solo vale si es del bot elegido', () => {
    expect(sameBot({ id: 42, username: 'Sample_Bot' }, '42', 'sample_bot')).toBe(true);
    expect(sameBot({ id: 42, username: 'otro_bot' }, '42', 'sample_bot')).toBe(false);
    expect(sameBot({ id: 43, username: 'sample_bot' }, '42', 'sample_bot')).toBe(false);
    expect(sameBot(undefined, '42', 'sample_bot')).toBe(false);
    expect(sameBot({ id: 42 }, '42', '')).toBe(false);
  });
  it('el nombre publicado es el editable y si no, el primero activo', () => {
    expect(botUsername({ usernames: { editable_username: 'editable_bot', active_usernames: ['primero'] } })).toBe('editable_bot');
    expect(botUsername({ usernames: { active_usernames: ['', 'activo_bot'] } })).toBe('activo_bot');
    expect(botUsername({ usernames: { editable_username: '   ', active_usernames: ['activo_bot'] } })).toBe('activo_bot');
    expect(botUsername({})).toBe('');
    expect(botUsername(null)).toBe('');
  });
  it('las cuatro posiciones del bot en el chat, con su frase', () => {
    const admin = { _: 'chatMemberStatusAdministrator', rights: { can_post_messages: true } };
    expect(botPublishProblem(admin, true)).toBeNull();
    expect(botPublishProblem(admin, false)).toBeNull();
    expect(botPublishProblem({ _: 'chatMemberStatusAdministrator', rights: { can_post_messages: false } }, true))
      .toBe('El bot es administrador del canal pero sin permiso para publicar. Cambia sus permisos desde Miembros.');
    expect(botPublishProblem({ _: 'chatMemberStatusCreator' }, true)).toBeNull();
    expect(botPublishProblem({ _: 'chatMemberStatusLeft' }, false)).toContain('Vuelve a añadirlo y promuévelo a administrador.');
    expect(botPublishProblem({ _: 'chatMemberStatusBanned' }, false)).toContain('Quítale el baneo antes de publicar.');
    expect(botPublishProblem({ _: 'chatMemberStatusMember' }, false)).toContain('Promuévelo desde Miembros');
    expect(botPublishProblem(undefined, false)).toContain('Promuévelo desde Miembros');
  });
});

describe('los tramos de formato que la Bot API admite', () => {
  it('solo los nombres que el puente conoce', () => {
    expect(botEntityType('bold')).toBe('bold');
    expect(botEntityType('mention')).toBe('mention');
    expect(botEntityType('phone')).toBe('phone_number');
    expect(botEntityType('botCommand')).toBe('bot_command');
    expect(botEntityType('underline2')).toBe('');
    expect(botEntityType(undefined)).toBe('');
  });
  it('el tramo tiene que caber en el texto publicado', () => {
    expect(botEntities([{ type: 'bold', offset: 0, length: 4 }], 'hola')).toEqual([{ offset: 0, length: 4, type: 'bold' }]);
    expect(botEntities([], 'hola')).toEqual([]);
    expect(botEntities('no-es-lista', 'hola')).toEqual([]);
    expect(() => botEntities([{ type: 'bold', offset: 2, length: 4 }], 'hola')).toThrow('Un tramo con formato no coincide con el texto publicado.');
    expect(() => botEntities([{ type: 'bold', offset: 0, length: 0 }], 'hola')).toThrow('Un tramo con formato no coincide con el texto publicado.');
    expect(() => botEntities([{ type: 'code', offset: 0, length: 2 }], 'hola')).not.toThrow();
    expect(() => botEntities([{ type: 'marca', offset: 0, length: 2 }], 'hola')).toThrow('Ese formato no está disponible al publicar con un bot.');
    expect(() => botEntities([null], 'hola')).toThrow('Uno de los tramos con formato no es válido.');
  });
  it('cien tramos es el techo, y el enlace su forma', () => {
    const llenos = Array.from({ length: BOT_ENTITY_LIMIT + 1 }, () => ({ type: 'bold', offset: 0, length: 2 }));
    expect(() => botEntities(llenos, 'hola')).toThrow('La publicación admite como máximo 100 tramos con formato.');
    expect(() => botEntities([{ type: 'link', offset: 0, length: 2, url: 'https://webrom.cc' }], 'ab')).not.toThrow();
    expect(botEntities([{ type: 'link', offset: 0, length: 2, url: 'https://webrom.cc' }], 'ab')[0].url).toBe('https://webrom.cc');
    expect(() => botEntities([{ type: 'link', offset: 0, length: 2, url: 'ftp://webrom.cc' }], 'ab')).toThrow('no cumple lo que admite la Bot API');
    expect(() => botEntities([{ type: 'link', offset: 0, length: 2, url: `https://${'x'.repeat(250)}` }], 'ab')).toThrow('no cumple lo que admite la Bot API');
  });
  it('el payload: el id solo si existe y el silencio solo al enviar', () => {
    expect(botTextPayload('100', 0, 'hola', [{ type: 'bold', offset: 0, length: 4 }], true, true, false))
      .toEqual({ chat_id: '100', text: 'hola', entities: [{ offset: 0, length: 4, type: 'bold' }], disable_notification: true });
    expect(botTextPayload('100', 7, 'hola', null, true, true, true)).toEqual({ chat_id: '100', message_id: 7, text: 'hola' });
    expect(botTextPayload('100', 7, 'hola', null, false, false, false).link_preview_options).toEqual({ is_disabled: true });
  });
});

describe('la fila de una publicación', () => {
  const mensaje = (over: Record<string, any> = {}) => ({
    _: 'message', id: 7, chat_id: '100', date: 1_700_000_100, is_pinned: false,
    sender_id: { _: 'messageSenderUser', user_id: '42' },
    content: { _: 'messageText', text: { _: 'formattedText', text: 'texto del bot', entities: [] } },
    ...over,
  });
  it('es del bot, saliente no; texto sí, autodestrucción no', () => {
    expect(botPostRow(mensaje(), '42', [])).toEqual({ id: '7', text: 'texto del bot', entities: [], pinned: false, date: 1_700_000_100 });
    expect(botPostRow(mensaje({ sender_id: { _: 'messageSenderChat', chat_id: '100' } }), '42', [])).toBeNull();
    expect(botPostRow(mensaje({ sender_id: { _: 'messageSenderUser', user_id: '43' } }), '42', [])).toBeNull();
    expect(botPostRow(mensaje({ is_outgoing: true }), '42', [])).toBeNull();
    expect(botPostRow(mensaje({ self_destruct_type: { _: 'messageSelfDestructTypeAfterImport' } }), '42', [])).toBeNull();
    expect(botPostRow(mensaje({ content: { _: 'messagePhoto' } }), '42', [])).toBeNull();
    expect(botPostRow(mensaje({ is_pinned: true }), '42', [{ offset: 0, length: 4, type: 'bold' }])).toMatchObject({ pinned: true });
  });
  it('el texto sale recortado a lo que la pantalla pinta', () => {
    const largo = botPostRow(mensaje({ content: { _: 'messageText', text: { text: 'a'.repeat(9_000) } } }), '42', []);
    expect(largo?.text).toHaveLength(BOT_TEXT_LIMIT);
  });
  it('los topes de la familia son los medidos en android', () => {
    expect(BOT_TOKEN_LIMIT).toBe(128);
    expect(BOT_NAME_LIMIT).toBe(90);
    expect(BOT_POSTS_PAGE).toBe(20);
    expect(BOT_BAD_FORMAT).toBe('El token no tiene el formato que entrega @BotFather.');
    expect(BOT_OTHER_TOKEN).toContain('No se guardó nada.');
    expect(BOT_AUTHOR).toContain('WRGram solo actúa sobre sus propias publicaciones.');
    expect(BOT_DELETE_MOVED).toBe('La conversación cambió. No se borró nada.');
    expect(BOT_EMPTY).toBe('Escribe algo antes de publicar.');
    expect(BOT_EDIT_EMPTY).toBe('Escribe el texto nuevo antes de editar.');
    expect(BOT_ACTION_PREP).toBe('No se pudo preparar la acción sobre la publicación del bot.');
    expect(BOT_NO_STORE).toBe('Este cliente no guarda tokens de bots.');
  });
});

describe('el registro cifrado de BotAccounts.java', () => {
  const registro = { botUserId: '42', username: 'sample_bot', name: 'Muestreo', token: TOKEN };

  it('sin archivo no hay cuenta, y no es un error', async () => {
    const almacén = new WebBotStore(await carpeta(), clave());
    expect(await almacén.read('42')).toBeNull();
  });
  it('lo que se escribe con una cuenta no lo lee otra', async () => {
    const almacén = new WebBotStore(await carpeta(), clave());
    await almacén.write('42', registro);
    expect(await almacén.read('42')).toEqual(registro);
    await expect(almacén.read('43')).rejects.toThrow();
  });
  it('el id de cuenta entra en el texto autenticado, y cero no vale', async () => {
    const almacén = new WebBotStore(await carpeta(), clave());
    await expect(almacén.write('0', registro)).rejects.toThrow('Account required');
    await almacén.write('42', registro);
    await expect(almacén.read('')).rejects.toThrow('Account required');
    await expect(almacén.read('-42')).rejects.toThrow('Account required');
  });
  it('en el disco no hay token en claro y el archivo es de la dueña', async () => {
    const dir = await carpeta();
    const almacén = new WebBotStore(dir, clave());
    await almacén.write('42', registro);
    const crudo = await readFile(join(dir, 'bot.v1'));
    expect(crudo.toString('latin1')).not.toContain(TOKEN);
    expect(crudo.length).toBeGreaterThanOrEqual(RECORD_MIN_BYTES);
    expect(crudo.length).toBeLessThan(RECORD_MAX_BYTES);
    if (process.platform !== 'win32') expect((await stat(join(dir, 'bot.v1'))).mode & 0o777).toBe(0o600);
  });
  it('la clave tiene que ser de treinta y dos bytes', async () => {
    const dir = await carpeta();
    const corta = new WebBotStore(dir, randomBytes(16).toString('base64'));
    await expect(corta.write('42', registro)).rejects.toThrow('Invalid bot key');
    await new WebBotStore(dir, clave()).write('42', registro);
    await expect(corta.read('42')).rejects.toThrow('Invalid bot key');
  });
  it('un blob recortado o inflado no es un registro', async () => {
    const dir = await carpeta();
    const almacén = new WebBotStore(dir, clave());
    await almacén.write('42', registro);
    const bueno = await readFile(join(dir, 'bot.v1'));
    await writeFile(join(dir, 'bot.v1'), bueno.subarray(0, RECORD_MIN_BYTES - 1));
    await expect(almacén.read('42')).rejects.toThrow();
    await writeFile(join(dir, 'bot.v1'), Buffer.concat([bueno, Buffer.alloc(RECORD_MAX_BYTES)]));
    await expect(almacén.read('42')).rejects.toThrow();
  });
  it('tocar un byte rompe la etiqueta GCM', async () => {
    const dir = await carpeta();
    const almacén = new WebBotStore(dir, clave());
    await almacén.write('42', registro);
    const bueno = await readFile(join(dir, 'bot.v1'));
    const roto = Buffer.from(bueno);
    roto[IV] = (roto[IV] ?? 0) ^ 0xff;
    await writeFile(join(dir, 'bot.v1'), roto);
    await expect(almacén.read('42')).rejects.toThrow();
  });
  it('olvidar borra el registro y el temporal de un corte', async () => {
    const dir = await carpeta();
    const almacén = new WebBotStore(dir, clave());
    await almacén.write('42', registro);
    await writeFile(join(dir, 'bot.v1.tmp'), 'a medias');
    await almacén.clear();
    expect(await almacén.read('42')).toBeNull();
    await expect(readFile(join(dir, 'bot.v1.tmp'))).rejects.toThrow();
    await almacén.clear();
  });
});

/**
 * Los once brazos del despacho (`web-operations.ts:3390-3608`) se prueban sobre un arnés que sustituye las dos patas que la
 * pantalla no ve: el almacén cifrado (`storedBot`, `:4289`) y el viaje a api.telegram.org (`botApi`, `:4312`). El registro queda en
 * memoria y el contestador anota token, método y cuerpo, porque lo que hay que comprobar es lo contrario de lo que
 * se ve en la interfaz: que el brazo no manda lo que no puede mandar —ni el token fuera del gateway, ni una
 * publicación sin las guardas de `NativeBridge.java:2585-2629`—.
 */
const BOT = { botUserId: '42', username: 'sample_bot', name: 'Muestreo', token: TOKEN };
type Llamada = { token: string; method: string; payload: TdValue | null };
function brazos(opciones: {
  registro?: TdValue | null; ilegible?: boolean; noEscribe?: boolean; sinAlmacen?: boolean; sinRed?: boolean;
  chat?: TdValue; usuario?: TdValue; padre?: TdValue; padreChat?: TdValue; mío?: TdValue; bot?: TdValue;
  mensaje?: TdValue; hallados?: TdValue[]; getMe?: TdValue; api?: TdValue;
  alLeer?: boolean; alEscribir?: boolean; alViajar?: boolean; chatSeMueveEn?: number;
} = {}) {
  const estado = { selfId: '1', activeId: '100' };
  const bot = String(opciones.registro?.botUserId ?? '42');
  const td: TdValue[] = []; const red: Llamada[] = []; const abiertos: string[] = [];
  let guardado: TdValue | null = opciones.registro === undefined ? null : opciones.registro;
  let lecturas = 0;
  const chat = opciones.chat ?? { _: 'chat', id: '100', title: 'Avisos', type: { _: 'chatTypeSupergroup', is_channel: true } };
  const almacén = {
    read: async () => { if (opciones.ilegible) throw new Error('Invalid bot record'); if (opciones.alLeer) estado.selfId = '9'; return guardado; },
    write: async (_dueña: string, record: TdValue) => { if (opciones.noEscribe) throw new Error('Invalid bot key'); guardado = record; if (opciones.alEscribir) estado.selfId = '9'; },
    clear: async () => { guardado = null; },
  };
  const botCall = async (token: string, method: string, payload: TdValue | null) => {
    red.push({ token, method, payload });
    if (opciones.alViajar) estado.selfId = '9';
    if (method === 'getMe') return opciones.getMe ?? { result: { _: 'user', id: Number(bot), username: 'sample_bot', first_name: 'Muestreo', is_bot: true } };
    return opciones.api ?? { result: { message_id: 901 } };
  };
  const context = {
    invoke: async (query: TdValue) => {
      td.push(query);
      if (query._ === 'getUser') return String(query.user_id) === '55'
        ? (opciones.padre ?? { _: 'user', id: '55', first_name: 'BotFather', type: { _: 'userTypeBot' }, verification_status: { _: 'verificationStatusVerified', is_verified: true } })
        : (opciones.usuario ?? { _: 'user', id: bot, first_name: 'Muestreo', type: { _: 'userTypeBot' }, usernames: { _: 'usernames', editable_username: 'sample_bot' } });
      if (query._ === 'searchPublicChat') return opciones.padreChat ?? { _: 'chat', id: '55', title: 'BotFather', type: { _: 'chatTypePrivate', user_id: '55' } };
      if (query._ === 'getChatMember') {
        const esBot = String(query.member_id?.user_id) === bot;
        return { _: 'chatMember', member_id: query.member_id, status: esBot ? (opciones.bot ?? { _: 'chatMemberStatusCreator' }) : (opciones.mío ?? { _: 'chatMemberStatusCreator' }) };
      }
      if (query._ === 'getMessage') return opciones.mensaje ?? {
        _: 'message', id: 901, chat_id: '100', date: 1_700_000_100,
        sender_id: { _: 'messageSenderUser', user_id: bot },
        content: { _: 'messageText', text: { _: 'formattedText', text: 'texto del bot', entities: [] } },
      };
      if (query._ === 'searchChatMessages') return { _: 'messages', messages: opciones.hallados ?? [] };
      return { _: 'ok' };
    },
    activeId: () => (++lecturas >= (opciones.chatSeMueveEn ?? Infinity) ? '999' : estado.activeId),
    selfId: () => estado.selfId,
    openChat: async (value: string) => { abiertos.push(value); },
    closeChat: async () => {}, refreshChat: async () => {}, refreshHistory: async () => ({}),
    projectMessages: async (items: TdValue[]) => items,
    chatOf: async () => chat,
    bots: opciones.sinAlmacen ? undefined : () => almacén,
    botCall: opciones.sinRed ? undefined : botCall,
  } as unknown as WebOperationContext;
  const run = (method: string, params: TdValue = {}) => executeWebOperation(context, method, params) as Promise<any>;
  return { run, td, red, abiertos, estado, registro: () => guardado };
}

describe('ronda DJ · leer y olvidar el registro', () => {
  it('sin almacén la lectura se responde como una lectura fallida y el olvido se niega', async () => {
    // `NativeBridge.java:2432-2434` envuelve la lectura entera: el puente no distingue «no hay archivo» de «no se
    // descifra» y las dos cosas caen en la misma frase. `bot.forget` sí puede decir que no tiene dónde escribir.
    expect((await brazos({ sinAlmacen: true }).run('bot.status').catch((error: Error) => error.message))).toBe(BOT_READ_FAILED);
    expect((await brazos({ sinAlmacen: true }).run('bot.forget').catch((error: Error) => error.message))).toBe(BOT_NO_STORE);
  });
  it('el estado proyecta el registro sin token y dice «no configurado» cuando no lo hay', async () => {
    const conRegistro = brazos({ registro: { ...BOT } });
    expect(await conRegistro.run('bot.status')).toEqual({ configured: true, botUserId: '42', username: 'sample_bot', name: 'Muestreo' });
    expect(JSON.stringify(await brazos({ registro: { ...BOT } }).run('bot.status'))).not.toContain(TOKEN);
    expect(await brazos().run('bot.status')).toEqual({ configured: false });
    expect(await brazos({ registro: { botUserId: '0', token: TOKEN } }).run('bot.status')).toEqual({ configured: false });
    expect(brazos({ registro: { ...BOT } }).td).toEqual([]);
  });
  it('un registro ilegible no se inventa, y la cuenta que cambió a mitad se dice', async () => {
    expect((await brazos({ ilegible: true }).run('bot.status').catch((error: Error) => error.message))).toBe(BOT_READ_FAILED);
    expect((await brazos({ registro: { ...BOT }, alLeer: true }).run('bot.status').catch((error: Error) => error.message))).toBe(BOT_MOVED);
  });
  it('olvidar borra el archivo y no avisa a Telegram', async () => {
    const brazo = brazos({ registro: { ...BOT } });
    expect(await brazo.run('bot.forget')).toBe(true);
    expect(brazo.registro()).toBeNull();
    expect(brazo.red).toEqual([]);
    expect(await brazo.run('bot.status')).toEqual({ configured: false });
  });
  it('@BotFather se abre con la cuenta del bot oficial, y solo si Telegram lo verifica', async () => {
    const brazo = brazos();
    expect(await brazo.run('bot.father')).toBe('chat');
    expect(brazo.abiertos).toEqual(['55']);
    expect(brazo.td.map(llamada => llamada._)).toEqual(['searchPublicChat', 'getUser']);
    expect(brazo.td[0]).toEqual({ _: 'searchPublicChat', username: 'BotFather' });
    expect((await brazos({ padreChat: { _: 'chat', id: '55', type: { _: 'chatTypeSupergroup' } } }).run('bot.father').catch((error: Error) => error.message))).toBe(BOT_FATHER_NOT);
    expect((await brazos({ padre: { _: 'user', id: '55', type: { _: 'userTypeRegular' } } }).run('bot.father').catch((error: Error) => error.message))).toBe(BOT_FATHER_VERIFY);
    expect((await brazos({ padre: { _: 'user', id: '55', type: { _: 'userTypeBot' }, verification_status: { _: 'verificationStatusUnverified' } } }).run('bot.father').catch((error: Error) => error.message))).toBe(BOT_FATHER_VERIFY);
    expect(brazos({ padre: { _: 'user', id: '55', type: { _: 'userTypeRegular' } } }).abiertos).toEqual([]);
  });
});

describe('ronda DJ · las negativas antes de escribir en Telegram', () => {
  it('el guardado pide forma, usuario, nombre publicado y `getMe`, en ese orden', async () => {
    const brazo = brazos();
    expect(await brazo.run('bot.save', { botUserId: '42', token: TOKEN })).toEqual({ configured: true, botUserId: '42', username: 'sample_bot', name: 'Muestreo' });
    expect(brazo.registro()).toEqual(BOT);
    expect(brazo.red).toEqual([{ token: TOKEN, method: 'getMe', payload: null }]);
    expect(brazo.td).toEqual([{ _: 'getUser', user_id: '42' }]);
  });
  it('lo que no tiene la forma de @BotFather no llega a la red ni se guarda', async () => {
    for (const token of ['sin-barra', '1234:tooShort', 'abc:AAaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', '1234:AA aa aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa']) {
      const brazo = brazos();
      expect((await brazo.run('bot.save', { botUserId: '42', token }).catch((error: Error) => error.message))).toBe(BOT_BAD_FORMAT);
      expect(brazo.registro()).toBeNull();
      expect(brazo.red).toEqual([]);
    }
    const largo = brazos();
    expect((await largo.run('bot.save', { botUserId: '42', token: `${TOKEN}${'x'.repeat(90)}` }).catch((error: Error) => error.message)))
      .toBe('Los parámetros de la operación no son válidos.');
    expect(largo.red).toEqual([]);
  });
  it('el usuario tiene que ser un bot con nombre publicado', async () => {
    expect((await brazos({ usuario: { _: 'user', id: '42', type: { _: 'userTypeRegular' } } })
      .run('bot.save', { botUserId: '42', token: TOKEN }).catch((error: Error) => error.message))).toBe(BOT_NOT_A_BOT);
    const sinNombre = brazos({ usuario: { _: 'user', id: '42', first_name: 'Sin mango', type: { _: 'userTypeBot' } } });
    expect((await sinNombre.run('bot.save', { botUserId: '42', token: TOKEN }).catch((error: Error) => error.message))).toBe(BOT_NO_USERNAME);
    expect(sinNombre.red).toEqual([]);
  });
  it('el nombre que se guarda es el que pinta la pantalla: noventa caracteres o el nombre de usuario', async () => {
    const largo = brazos({ usuario: { _: 'user', id: '42', first_name: 'A'.repeat(70), last_name: 'B'.repeat(70), type: { _: 'userTypeBot' }, usernames: { editable_username: 'sample_bot' } } });
    await largo.run('bot.save', { botUserId: '42', token: TOKEN });
    expect(largo.registro()?.name).toHaveLength(BOT_NAME_LIMIT);
    const anónimo = brazos({
      usuario: { _: 'user', id: '42', type: { _: 'userTypeBot' }, usernames: { active_usernames: ['', 'alter_bot'] } },
      getMe: { result: { id: 42, username: 'alter_bot' } },
    });
    await anónimo.run('bot.save', { botUserId: '42', token: TOKEN });
    expect(anónimo.registro()).toEqual({ botUserId: '42', username: 'alter_bot', name: 'alter_bot', token: TOKEN });
  });
  it('sin viaje no hay guardado, y el rechazo de Telegram se entrega tal cual', async () => {
    const sinRed = brazos({ sinRed: true });
    expect((await sinRed.run('bot.save', { botUserId: '42', token: TOKEN }).catch((error: Error) => error.message))).toBe(BOT_NO_NETWORK);
    expect(sinRed.registro()).toBeNull();
    const rechazado = brazos({ getMe: { error: BOT_UNAUTHORIZED } });
    expect((await rechazado.run('bot.save', { botUserId: '42', token: TOKEN }).catch((error: Error) => error.message))).toBe(BOT_UNAUTHORIZED);
    expect(rechazado.registro()).toBeNull();
  });
  it('el token de otro bot no se guarda, y la cuenta que cambió tampoco', async () => {
    const otro = brazos({ getMe: { result: { id: 43, username: 'sample_bot' } } });
    expect((await otro.run('bot.save', { botUserId: '42', token: TOKEN }).catch((error: Error) => error.message))).toBe(BOT_OTHER_TOKEN);
    expect(otro.registro()).toBeNull();
    const cambióAlViajar = brazos({ alViajar: true });
    expect((await cambióAlViajar.run('bot.save', { botUserId: '42', token: TOKEN }).catch((error: Error) => error.message))).toBe(BOT_ACCOUNT_SAVED);
    expect(cambióAlViajar.registro()).toBeNull();
    const cambióAlEscribir = brazos({ alEscribir: true });
    expect((await cambióAlEscribir.run('bot.save', { botUserId: '42', token: TOKEN }).catch((error: Error) => error.message))).toBe(BOT_ACCOUNT_STORED);
    expect(cambióAlEscribir.registro()).toEqual(BOT);
    const sinClave = brazos({ noEscribe: true });
    expect((await sinClave.run('bot.save', { botUserId: '42', token: TOKEN }).catch((error: Error) => error.message))).toBe(BOT_CIPHER_FAILED);
    expect(sinClave.registro()).toBeNull();
  });
});

describe('ronda DJ · las tres claves que la pantalla lee', () => {
  it('un chat que no es supergrupo, que no está abierto o que tiene tema no ofrece nada', async () => {
    const ninguno = { publish: false, configure: false, invite: false };
    const privado = brazos({ chat: { _: 'chat', id: '100', type: { _: 'chatTypePrivate', user_id: '9' } } });
    expect(await privado.run('bot.publish.available')).toEqual(ninguno);
    const otroChat = brazos({ registro: { ...BOT } });
    expect(await otroChat.run('bot.publish.available', { chatId: '200' })).toEqual(ninguno);
    const conTema = brazos({ registro: { ...BOT } });
    expect(await conTema.run('bot.publish.available', { topicId: 7 })).toEqual(ninguno);
    expect([privado.td, otroChat.td, conTema.td]).toEqual([[], [], []]);
  });
  it('publicar exige token con forma, bot con permiso y un `getMe` que lo confirme', async () => {
    const brazo = brazos({ registro: { ...BOT } });
    expect(await brazo.run('bot.publish.available')).toEqual({ publish: true, configure: true, invite: true });
    expect(brazo.red).toEqual([{ token: TOKEN, method: 'getMe', payload: {} }]);
    expect(brazo.td.map(llamada => llamada.member_id?.user_id)).toEqual(['1', '42']);
    const privado = brazos({ registro: { ...BOT }, chat: { _: 'chat', id: '100', title: 'Avisos', type: { _: 'chatTypeSupergroup', is_channel: false } } });
    expect(await privado.run('bot.publish.available')).toEqual({ publish: true, configure: true, invite: false });
  });
  it('el permiso se mide antes del viaje, y sin red la marca se queda en falso', async () => {
    const fuera = brazos({ registro: { ...BOT }, bot: { _: 'chatMemberStatusMember' } });
    expect(await fuera.run('bot.publish.available')).toEqual({ publish: false, configure: true, invite: true });
    expect(fuera.red).toEqual([]);
    const sinRed = brazos({ registro: { ...BOT }, sinRed: true });
    expect(await sinRed.run('bot.publish.available')).toEqual({ publish: false, configure: true, invite: true });
    const malo = brazos({ registro: { ...BOT }, getMe: { error: BOT_UNAUTHORIZED } });
    expect(await malo.run('bot.publish.available')).toEqual({ publish: false, configure: true, invite: true });
    const ilegible = brazos({ ilegible: true });
    expect(await ilegible.run('bot.publish.available')).toEqual({ publish: false, configure: true, invite: true });
    const sinPermiso = brazos({ registro: { ...BOT }, mío: { _: 'chatMemberStatusMember' } });
    expect(await sinPermiso.run('bot.publish.available')).toEqual({ publish: true, configure: false, invite: false });
  });
});

describe('ronda DJ · las publicaciones y sus cuatro acciones', () => {
  const fila = (over: TdValue = {}) => ({
    _: 'message', id: 901, chat_id: '100', date: 1_700_000_100,
    sender_id: { _: 'messageSenderUser', user_id: '42' },
    content: { _: 'messageText', text: { _: 'formattedText', text: 'texto del bot', entities: [{ offset: 0, length: 6, type: { _: 'textEntityTypeBold' } }] } },
    ...over,
  });
  it('la lista pide veinte filas del bot y proyecta el formato de vuelta', async () => {
    const brazo = brazos({
      registro: { ...BOT },
      hallados: [fila(), fila({ id: 902, sender_id: { _: 'messageSenderUser', user_id: '43' } }),
        fila({ id: 903, is_outgoing: true }), fila({ id: 904, content: { _: 'messagePhoto' } }),
        fila({ id: 905, self_destruct_type: { _: 'messageSelfDestructTypeAfterImport' } })],
    });
    expect(await brazo.run('bot.posts')).toEqual([{
      id: '901', text: 'texto del bot', entities: [{ type: 'bold', offset: 0, length: 6 }], pinned: false, date: 1_700_000_100,
    }]);
    expect(brazo.td[0]).toEqual({
      _: 'searchChatMessages', chat_id: '100', query: '', sender_id: { _: 'messageSenderUser', user_id: '42' },
      from_message_id: 0, offset: 0, limit: BOT_POSTS_PAGE, filter: { _: 'searchMessagesFilterEmpty' }, topic_id: null,
    });
  });
  it('la lista solo existe en grupos y canales, y con un registro vivo', async () => {
    const brazo = brazos({ chat: { _: 'chat', id: '100', type: { _: 'chatTypeBasicGroup', basic_group_id: '9' } } });
    expect((await brazo.run('bot.posts').catch((error: Error) => error.message))).toBe(BOT_POSTS_SUPER);
    expect(brazo.td).toEqual([]);
    expect((await brazos({}).run('bot.posts').catch((error: Error) => error.message))).toBe(BOT_NO_CONFIG);
    expect((await brazos({ registro: { botUserId: '0' } }).run('bot.posts').catch((error: Error) => error.message))).toBe(BOT_STALE);
    expect((await brazos({ registro: { ...BOT }, chatSeMueveEn: 2 }).run('bot.posts').catch((error: Error) => error.message))).toBe(BOT_CHAT_MOVED);
    expect((await brazos({ registro: { ...BOT }, alLeer: true }).run('bot.posts').catch((error: Error) => error.message))).toBe(BOT_ACCOUNT_CALL);
    expect((await brazos({ ilegible: true }).run('bot.posts').catch((error: Error) => error.message))).toBe(BOT_UNREADABLE);
  });
  it('publicar firma con el bot y devuelve el mensaje que dice Telegram', async () => {
    const brazo = brazos({ registro: { ...BOT } });
    expect(await brazo.run('bot.publish', { text: 'hola', entities: [{ type: 'bold', offset: 0, length: 4 }] }))
      .toEqual({ messageId: '901', username: 'sample_bot' });
    expect(brazo.red).toEqual([{
      token: TOKEN, method: 'sendMessage',
      payload: { chat_id: '100', text: 'hola', entities: [{ offset: 0, length: 4, type: 'bold' }] },
    }]);
    expect(brazo.red[0].payload).not.toHaveProperty('message_id');
    const callada = brazos({ registro: { ...BOT }, api: { result: {} } });
    expect(await callada.run('bot.publish', { text: 'hola', silent: true, preview: false })).toEqual({ messageId: '0', username: 'sample_bot' });
    expect(callada.red[0].payload).toEqual({ chat_id: '100', text: 'hola', disable_notification: true, link_preview_options: { is_disabled: true } });
  });
  it('el texto, el tema y el permiso se comprueban antes de gastar el viaje', async () => {
    const vacía = brazos({ registro: { ...BOT } });
    expect((await vacía.run('bot.publish', { text: '   ' }).catch((error: Error) => error.message))).toBe(BOT_EMPTY);
    expect((await brazos({ registro: { ...BOT } }).run('bot.publish', { text: 'a'.repeat(BOT_TEXT_LIMIT + 1) }).catch((error: Error) => error.message))).toBe(BOT_TOO_LONG);
    expect((await brazos({ registro: { ...BOT } }).run('bot.publish', { text: 'hola', entities: [{ type: 'bold', offset: 2, length: 9 }] }).catch((error: Error) => error.message)))
      .toBe('Un tramo con formato no coincide con el texto publicado.');
    expect((await brazos({ registro: { ...BOT } }).run('bot.publish', { text: 'hola', topicId: 3 }).catch((error: Error) => error.message))).toBe(BOT_TOPIC);
    const privado = brazos({ registro: { ...BOT }, chat: { _: 'chat', id: '100', type: { _: 'chatTypePrivate', user_id: '9' } } });
    expect((await privado.run('bot.publish', { text: 'hola' }).catch((error: Error) => error.message))).toBe(BOT_NOT_SUPER);
    expect(privado.red).toEqual([]);
    expect((await brazos({}).run('bot.publish', { text: 'hola' }).catch((error: Error) => error.message))).toBe(BOT_NO_CONFIG);
    const fuera = brazos({ registro: { ...BOT }, bot: { _: 'chatMemberStatusLeft' } });
    expect((await fuera.run('bot.publish', { text: 'hola' }).catch((error: Error) => error.message))).toContain('El bot ya no es miembro');
    expect(fuera.red).toEqual([]);
    const sinRed = brazos({ registro: { ...BOT }, sinRed: true });
    expect((await sinRed.run('bot.publish', { text: 'hola' }).catch((error: Error) => error.message))).toBe(BOT_NO_NETWORK);
    const rechazada = brazos({ registro: { ...BOT }, api: { error: 'Bad Request: chat not found' } });
    expect((await rechazada.run('bot.publish', { text: 'hola' }).catch((error: Error) => error.message))).toBe('Bad Request: chat not found');
  });
  it('la conversación o la cuenta que cambian a mitad anulan la publicación', async () => {
    const cambióElChat = brazos({ registro: { ...BOT }, chatSeMueveEn: 3 });
    expect((await cambióElChat.run('bot.publish', { text: 'hola' }).catch((error: Error) => error.message))).toBe(BOT_PUBLISH_MOVED);
    expect(cambióElChat.red).toEqual([]);
    const cambióLaCuenta = brazos({ registro: { ...BOT }, alViajar: true });
    expect((await cambióLaCuenta.run('bot.publish', { text: 'hola' }).catch((error: Error) => error.message))).toBe(BOT_ACCOUNT_RETRY);
  });
  it('editar lleva el id y el texto nuevo; fijar, desfijar y borrar llevan el id a secas', async () => {
    const editado = brazos({ registro: { ...BOT } });
    expect(await editado.run('bot.edit', { messageId: '901', text: 'texto nuevo', entities: [{ type: 'italic', offset: 0, length: 5 }] })).toBe(true);
    expect(editado.red).toEqual([{
      token: TOKEN, method: 'editMessageText',
      payload: { chat_id: '100', message_id: 901, text: 'texto nuevo', entities: [{ offset: 0, length: 5, type: 'italic' }] },
    }]);
    const fijado = brazos({ registro: { ...BOT } });
    expect(await fijado.run('bot.pin', { messageId: '901', silent: true })).toBe(true);
    expect(fijado.red[0]).toEqual({ token: TOKEN, method: 'pinChatMessage', payload: { chat_id: '100', message_id: 901, disable_notification: true } });
    const desfijado = brazos({ registro: { ...BOT } });
    expect(await desfijado.run('bot.unpin', { messageId: '901' })).toBe(true);
    expect(desfijado.red[0].method).toBe('unpinChatMessage');
    expect(desfijado.red[0].payload).toEqual({ chat_id: '100', message_id: 901 });
    const borrada = brazos({ registro: { ...BOT } });
    expect(await borrada.run('bot.delete', { messageId: '901' })).toBe(true);
    expect(borrada.red[0]).toEqual({ token: TOKEN, method: 'deleteMessage', payload: { chat_id: '100', message_id: 901 } });
  });
  it('las cuatro acciones solo caen sobre una publicación del bot, en texto y sin autodestrucción', async () => {
    const sinId = brazos({ registro: { ...BOT } });
    expect((await sinId.run('bot.delete', { messageId: '0' }).catch((error: Error) => error.message))).toBe(BOT_PICK);
    expect((await brazos({ registro: { ...BOT } }).run('bot.delete', {}).catch((error: Error) => error.message))).toBe(BOT_PICK);
    expect((await brazos({ registro: { ...BOT } }).run('bot.pin', { messageId: 'x' }).catch((error: Error) => error.message))).toBe(BOT_PICK);
    expect((await brazos({ registro: { ...BOT }, mensaje: fila({ sender_id: { _: 'messageSenderUser', user_id: '43' } }) })
      .run('bot.delete', { messageId: '901' }).catch((error: Error) => error.message))).toBe(BOT_AUTHOR);
    expect((await brazos({ registro: { ...BOT }, mensaje: fila({ is_outgoing: true }) })
      .run('bot.delete', { messageId: '901' }).catch((error: Error) => error.message))).toBe(BOT_AUTHOR);
    expect((await brazos({ registro: { ...BOT }, mensaje: fila({ self_destruct_type: { _: 'messageSelfDestructTypeAfterImport' } }) })
      .run('bot.delete', { messageId: '901' }).catch((error: Error) => error.message))).toBe(BOT_SELF_DESTRUCT);
    expect((await brazos({ registro: { ...BOT }, mensaje: fila({ content: { _: 'messagePhoto' } }) })
      .run('bot.edit', { messageId: '901', text: 'nuevo' }).catch((error: Error) => error.message))).toBe(BOT_TEXT_ONLY);
    expect((await brazos({ registro: { ...BOT }, chat: { _: 'chat', id: '100', type: { _: 'chatTypeBasicGroup', basic_group_id: '9' } } })
      .run('bot.pin', { messageId: '901' }).catch((error: Error) => error.message))).toBe(BOT_ACTION_SUPER);
    expect((await brazos({ registro: { ...BOT } }).run('bot.edit', { messageId: '901', text: '  ' }).catch((error: Error) => error.message))).toBe(BOT_EDIT_EMPTY);
    expect((await brazos({ registro: { ...BOT } }).run('bot.edit', { messageId: '901' }).catch((error: Error) => error.message))).toBe(BOT_TOO_LONG);
    const sinPermiso = brazos({ registro: { ...BOT }, bot: { _: 'chatMemberStatusMember' } });
    expect((await sinPermiso.run('bot.delete', { messageId: '901' }).catch((error: Error) => error.message))).toContain('Promuévelo desde Miembros');
    expect(sinPermiso.red).toEqual([]);
  });
  it('el borrado confirma la conversación abierta justo antes de llamar, y sin red no hay acción', async () => {
    const cambió = brazos({ registro: { ...BOT }, chatSeMueveEn: 3 });
    expect((await cambió.run('bot.delete', { messageId: '901' }).catch((error: Error) => error.message))).toBe(BOT_DELETE_MOVED);
    expect(cambió.red).toEqual([]);
    const sinRed = brazos({ registro: { ...BOT }, sinRed: true });
    expect((await sinRed.run('bot.pin', { messageId: '901' }).catch((error: Error) => error.message))).toBe(BOT_NO_NETWORK);
    const rechazada = brazos({ registro: { ...BOT }, api: { error: BOT_UNAUTHORIZED } });
    expect((await rechazada.run('bot.unpin', { messageId: '901' }).catch((error: Error) => error.message))).toBe(BOT_UNAUTHORIZED);
  });
});
