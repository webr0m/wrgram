import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { existsSync } from 'node:fs';
import { TdlibSession, extractContent, mapTdChat, mapTdMessage, safeTdlibError, type TdChatLookup } from './tdlib';
import type { TelegramWebConfig } from './config';

const lookup = (values: { user?: Record<string, unknown>; supergroup?: Record<string, unknown>; basicGroup?: Record<string, unknown> } = {}): TdChatLookup => ({
  user: (id) => values.user && String(values.user.id) === id ? values.user : undefined,
  supergroup: (id) => values.supergroup && String(values.supergroup.id) === id ? values.supergroup : undefined,
  basicGroup: (id) => values.basicGroup && String(values.basicGroup.id) === id ? values.basicGroup : undefined,
});

function privateChat(overrides: Record<string, unknown> = {}) {
  return {
    _: 'chat',
    id: '100',
    type: { _: 'chatTypePrivate', user_id: '9' },
    title: 'Ana',
    permissions: { _: 'chatPermissions', can_send_basic_messages: true },
    positions: [{ _: 'chatPosition', list: { _: 'chatListMain' }, order: '10', is_pinned: false }],
    last_message: {
      _: 'message', id: '7', chat_id: '100', date: 1_700_000_000, is_outgoing: false,
      sender_id: { _: 'messageSenderUser', user_id: '9' },
      content: { _: 'messageText', text: { _: 'formattedText', text: 'Hola desde Telegram' } },
    },
    unread_count: 2,
    last_read_inbox_message_id: '5',
    last_read_outbox_message_id: '0',
    ...overrides,
  };
}

describe('mapeo TDLib → contrato web', () => {
  it('extrae texto, medios y contenido temporal sin descargar adjuntos', () => {
    expect(extractContent({ _: 'messageText', text: { text: 'Hola' } })).toEqual({ text: 'Hola', kind: 'text' });
    expect(extractContent({ _: 'messagePhoto', caption: { text: { text: 'Pie' } } })).toEqual({ text: 'Pie\n[Foto]', kind: 'unsupported' });
    expect(extractContent({ _: 'messagePinMessage' })).toEqual({ text: 'Mensaje de servicio de Telegram.', kind: 'service' });
  });

  it('mapea un mensaje de texto con identidad aislada por cuenta y chat', () => {
    const message = mapTdMessage({
      _: 'message', id: '7', chat_id: '100', date: 1_700_000_000, edit_date: 1_700_000_100,
      is_outgoing: false, self_destruct_in: 0,
      sender_id: { _: 'messageSenderUser', user_id: '9' },
      content: { _: 'messageText', text: { text: 'Hola desde Telegram' } },
    }, '42', 'Ana');
    expect(message).toMatchObject({
      id: '42/100/7', accountId: '42', chatId: '100', messageId: 7, sender: 'Ana',
      outgoing: false, text: 'Hola desde Telegram', kind: 'text', sentAt: 1_700_000_000_000,
      editedAt: 1_700_000_100_000,
    });
    expect(message.time).toMatch(/^\d{2}:\d{2}$/);
  });

  it('oculta el contenido autodestructible', () => {
    const message = mapTdMessage({
      _: 'message', id: '8', chat_id: '100', date: 1_700_000_000, is_outgoing: false, self_destruct_in: 30,
      content: { _: 'messageText', text: { text: 'secreto' } },
    }, '42', 'Ana');
    expect(message.kind).toBe('temporary');
    expect(message.text).not.toContain('secreto');
  });

  it('marca un canal como solo lectura y con alcance por canal', () => {
    const chat = mapTdChat({
      ...privateChat(), id: '-100200', title: 'Canal WR',
      type: { _: 'chatTypeSupergroup', supergroup_id: '200', is_channel: true },
    }, '42', lookup({
      supergroup: { id: 200, is_channel: true, status: { _: 'chatMemberStatusMember' }, member_count: 1200 },
    }));
    expect(chat.kind).toBe('channel');
    expect(chat.canSendText).toBe(false);
    expect(chat.readOnlyReason).toContain('canales');
    expect(chat.messageScope).toBe('channel');
  });

  it('deshabilita foros y cuentas eliminadas', () => {
    const forum = mapTdChat({
      ...privateChat(), id: '-100201', title: 'Foro',
      type: { _: 'chatTypeSupergroup', supergroup_id: '201', is_channel: false },
    }, '42', lookup({ supergroup: { id: 201, is_channel: false, is_forum: true, status: { _: 'chatMemberStatusMember' } } }));
    expect(forum.canSendText).toBe(false);
    expect(forum.readOnlyReason).toContain('foro');

    const deleted = mapTdChat(privateChat(), '42', lookup({ user: { id: 9, first_name: 'Ana', type: { _: 'userTypeDeleted' } } }));
    expect(deleted.canSendText).toBe(false);
    expect(deleted.readOnlyReason).toContain('no está disponible');
  });

  it('usa la miniatura de TDLib sin descargar el archivo original', () => {
    const chat = mapTdChat(privateChat({
      photo: { _: 'chatPhotoInfo', small: { _: 'file', id: 77 }, big: { _: 'file', id: 78 }, minithumbnail: { data: 'AAECAw==' } },
    }), '42', lookup());
    expect(chat.photo).toBe('data:image/jpeg;base64,AAECAw==');
    expect(chat.photoKey).toBe('77');
    expect(mapTdChat(privateChat(), '42', lookup()).photo).toBeUndefined();
  });

  it('lee silencio y archivado de la posición y los avisos de TDLib', () => {
    const callado = mapTdChat(privateChat({
      notification_settings: { _: 'chatNotificationSettings', use_default_mute_for: false, mute_for: 3_600 },
      positions: [{ _: 'chatPosition', list: { _: 'chatListArchive' }, order: '10', is_pinned: false }],
    }), '9', lookup());
    expect([callado.muted, callado.archived]).toEqual([true, true]);
    const normal = mapTdChat(privateChat(), '9', lookup());
    expect([normal.muted, normal.archived]).toEqual([false, false]);
  });

  it('marca los mensajes guardados y detecta verificación', () => {
    const saved = mapTdChat(privateChat({ title: '' }), '9', lookup({
      user: { id: 9, first_name: 'Ana', verification_status: { is_verified: true }, type: { _: 'userTypeRegular' } },
    }));
    expect(saved.isSelf).toBe(true);
    expect(saved.title).toBe('Mensajes guardados');
    expect(saved.verified).toBe(true);
    expect(saved.canSendText).toBe(true);
  });
});

describe('errores seguros de TDLib', () => {
  it('traduce códigos conocidos sin exponer el objeto original', () => {
    expect(safeTdlibError({ code: 400, message: 'PHONE_CODE_INVALID' })).toMatchObject({ statusCode: 400 });
    expect(safeTdlibError({ code: 400, message: 'PHONE_CODE_INVALID' }).message).toContain('código');
  });

  it('respeta FLOOD_WAIT y no filtra mensajes internos', () => {
    expect(safeTdlibError({ code: 420, message: 'FLOOD_WAIT_30' })).toMatchObject({ statusCode: 429 });
    const unknown = safeTdlibError({ code: 500, message: 'SECRET_INTERNAL_TOKEN' });
    expect(unknown.statusCode).toBe(502);
    expect(unknown.message).not.toContain('SECRET_INTERNAL_TOKEN');
  });
});

const webConfig: TelegramWebConfig = {
  apiId: 1, apiHash: 'a'.repeat(32), dataDir: '/tmp/wrgram-sin-apertura',
  secureCookies: false, sessionTtlMs: 60_000, authTtlMs: 10_000, maxSessions: 4, maxSessionsPerIp: 4,
  persist: false, dbKey: null,
};

type Shadow = {
  meId: string;
  chats: Map<string, Record<string, unknown>>;
  users: Map<string, Record<string, unknown>>;
  store: { setActive(id: string): void };
  onUpdate(update: Record<string, unknown>): void;
  mappingQueue: Promise<void>;
};

describe('sesión web y estado proyectado', () => {
  it('empuja el estado completo detrás de cada evento', async () => {
    const session = new TdlibSession(webConfig, 'hash');
    const sombra = session as unknown as Shadow;
    sombra.meId = '9';
    sombra.chats.set('100', privateChat());
    sombra.users.set('9', { id: 9, first_name: 'Ana', type: { _: 'userTypeRegular' } });
    sombra.store.setActive('100');
    const events: Record<string, unknown>[] = [];
    const unsubscribe = session.subscribe(event => events.push(event as unknown as Record<string, unknown>));
    sombra.onUpdate({
      _: 'updateNewMessage',
      message: {
        _: 'message', id: '9', chat_id: '100', date: 1_700_000_900, is_outgoing: false,
        sender_id: { _: 'messageSenderUser', user_id: '9' },
        content: { _: 'messageText', text: { _: 'formattedText', text: 'Nuevo' } },
      },
    });
    await sombra.mappingQueue;
    unsubscribe();
    expect(events.map(event => event.type)).toEqual(['message', 'state']);
    const state = events[1].state as { messages: { text: string }[]; chats: { preview: string }[] };
    expect(state.messages.map(message => message.text)).toEqual(['Nuevo']);
    expect(state.chats[0].preview).toBe('Nuevo');
  });

  it('el estado que se empuja es el mismo que devuelve stateSnapshot', async () => {
    const session = new TdlibSession(webConfig, 'hash');
    const sombra = session as unknown as Shadow;
    sombra.meId = '9';
    sombra.chats.set('100', privateChat());
    const events: Record<string, unknown>[] = [];
    session.subscribe(event => events.push(event as unknown as Record<string, unknown>));
    sombra.onUpdate({ _: 'updateChatReadInbox', chat_id: '100', last_read_inbox_message_id: '9', unread_count: 0 });
    expect(events.map(event => event.type)).toEqual(['read', 'state']);
    expect(events[1].state).toEqual(session.stateSnapshot());
  });

  it('no mete en la lista los chats que el navegador aún no pidió', async () => {
    const session = new TdlibSession(webConfig, 'hash');
    const sombra = session as unknown as Shadow;
    sombra.meId = '9';
    sombra.chats.set('100', privateChat());
    const events: Record<string, unknown>[] = [];
    session.subscribe(event => events.push(event as unknown as Record<string, unknown>));
    sombra.onUpdate({ _: 'updateChatTitle', chat_id: '100', title: 'Nombre nuevo' });
    await sombra.mappingQueue;
    expect(events).toEqual([]);
    expect(session.stateSnapshot().chats).toEqual([]);
  });
});

const directorios: string[] = [];
afterEach(async () => {
  for (const directorio of directorios.splice(0)) await rm(directorio, { recursive: true, force: true });
});

const secreto = 's'.repeat(24);
const persistConfig: TelegramWebConfig = { ...webConfig, persist: true, dbKey: secreto };

type PersistShadow = { client: unknown; encryptionKey: string; dir: string; meId: string };

async function sesionConBaseEnDisco(config: TelegramWebConfig, tokenHash = 'cookie-1') {
  const dataDir = await mkdtemp(join(tmpdir(), 'wrgram-persist-'));
  directorios.push(dataDir);
  const base = join(dataDir, 'sessions', tokenHash, 'database');
  await mkdir(base, { recursive: true, mode: 0o700 });
  return { session: new TdlibSession({ ...config, dataDir }, tokenHash), base };
}

describe('persistencia opt-in de la base TDLib', () => {
  it('deriva la clave de la cookie y del secreto, no del azar del proceso', () => {
    const clave = (tokenHash: string, config: TelegramWebConfig) =>
      (new TdlibSession(config, tokenHash) as unknown as PersistShadow).encryptionKey;
    expect(clave('cookie-1', persistConfig)).toBe(clave('cookie-1', persistConfig));
    expect(clave('cookie-1', persistConfig)).not.toBe(clave('cookie-2', persistConfig));
    expect(clave('cookie-1', persistConfig)).not.toBe(clave('cookie-1', webConfig));
    expect(clave('cookie-1', webConfig)).not.toBe(clave('cookie-1', webConfig));
  });

  it('usa el hash de la cookie como directorio de la base', () => {
    const session = new TdlibSession(persistConfig, 'cookie-1') as unknown as PersistShadow;
    expect(session.dir).toBe(join(webConfig.dataDir, 'sessions', 'cookie-1'));
  });

  it('deja la base en disco al apagarse el servidor si la persistencia está activada', async () => {
    const { session, base } = await sesionConBaseEnDisco(persistConfig);
    await session.dispose();
    expect(existsSync(base)).toBe(true);
  });

  it('borra la base cuando el usuario cierra sesión aunque la persistencia esté activada', async () => {
    const { session, base } = await sesionConBaseEnDisco(persistConfig);
    await session.dispose({ purge: true });
    expect(existsSync(base)).toBe(false);
  });

  it('borra la base al apagarse cuando la persistencia está desactivada', async () => {
    const { session, base } = await sesionConBaseEnDisco(webConfig);
    await session.dispose();
    expect(existsSync(base)).toBe(false);
  });

  it('no revoca la autorización de Telegram al apagar el servidor si la base persiste', async () => {
    const { session } = await sesionConBaseEnDisco(persistConfig);
    const sombra = session as unknown as PersistShadow;
    const invoke = vi.fn(async () => ({ _: 'ok' }));
    let cerrado = false;
    sombra.meId = '9';
    sombra.client = { isClosed: () => cerrado, invoke, close: async () => { cerrado = true; } };
    await session.dispose();
    expect(invoke).not.toHaveBeenCalled();
    expect(cerrado).toBe(true);
  });

  it('revoca la autorización de Telegram cuando el usuario pide salir', async () => {
    const { session } = await sesionConBaseEnDisco(persistConfig);
    const sombra = session as unknown as PersistShadow;
    const invoke = vi.fn(async () => ({ _: 'ok' }));
    let cerrado = false;
    sombra.meId = '9';
    sombra.client = { isClosed: () => cerrado, invoke, close: async () => { cerrado = true; } };
    await session.dispose({ purge: true });
    expect(invoke).toHaveBeenCalledWith({ _: 'logOut' });
    expect(cerrado).toBe(true);
  });
});
