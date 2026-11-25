import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RpcError, HOST_ONLY_METHODS, WEB_METHODS, handleRpc, rpcErrorBody } from './rpc';

const session = {
  getChats: async () => ({ items: [], nextCursor: null }),
  getMessages: async () => ({ items: [], nextCursor: null }),
  sendMessage: async () => ({ id: '1' }),
  markRead: async () => undefined,
  setTyping: async () => undefined,
  authSnapshot: () => ({ enabled: true, active: true, step: 'ready' }),
  getConnectionState: () => 'connected',
} as never;

describe('rpc del cliente web', () => {
  it('niega por su nombre un método declarado que el corte 1 no implementa', async () => {
    await expect(handleRpc(session, 'gifts.catalog', {})).rejects.toMatchObject({
      name: 'metodo_no_implementado',
    });
  });
  it('responde sin datos lo que la interfaz pide sin que nadie lo pida', async () => {
    expect(await handleRpc(session, 'accounts.list', {})).toBeNull();
    expect(await handleRpc(null, 'notifications.status', {})).toBeNull();
  });
  it('no deja pasar un nombre que ni siquiera está en el puente', async () => {
    await expect(handleRpc(session, 'secreto.inventado', {})).rejects.toMatchObject({
      name: 'metodo_no_implementado',
    });
  });
  it('exige sesión antes que parámetros', async () => {
    await expect(handleRpc(null, 'send.text', { text: 'hola' })).rejects.toMatchObject({ name: 'sin_sesion' });
  });
  it('rechaza el texto vacío con su propio nombre de error', async () => {
    await expect(handleRpc(session, 'send.text', { text: '   ' })).rejects.toMatchObject({ name: 'parametro_invalido' });
  });
  it('devuelve el id en el cuerpo del error para que la promesa muera', () => {
    expect(JSON.parse(rpcErrorBody('7', new RpcError('parametro_invalido', 'Vacío.', 400)))).toEqual({
      id: '7', error: 'Vacío.', name: 'parametro_invalido',
    });
  });
  it('declara los once nombres que los verbos reales ya sirven', () => {
    expect([...WEB_METHODS].sort()).toEqual([
      'authenticate', 'chat.open', 'chat.read', 'chats.list', 'chats.more', 'chats.search', 'history.older', 'history.refresh', 'send.text', 'state', 'typing',
    ]);
  });
  it('cada nombre declarado tiene su brazo y cada brazo tiene su nombre', () => {
    const fuente = readFileSync(new URL('./rpc.ts', import.meta.url), 'utf8');
    const brazos = [...fuente.matchAll(/\n    case '([a-z.]+)':/g)].map(match => match[1]);
    expect(brazos.sort()).toEqual([...WEB_METHODS].sort());
  });

  it('declara los siete que se responden sin tocar la sesión', () => {
    expect([...HOST_ONLY_METHODS].sort()).toEqual(['accounts.list', 'composer.focus', 'contacts.sync.status', 'downloads.status', 'inbox.tabs', 'inbox.tabs.set', 'notifications.status']);
    expect(WEB_METHODS.filter(name => (HOST_ONLY_METHODS as readonly string[]).includes(name))).toEqual([]);
  });
});

const trazas: string[] = [];

function sesionWeb(paso = 'ready') {
  trazas.length = 0;
  let step = paso;
  return {
    getChats: async () => ({ items: [], nextCursor: null }),
    getMessages: async () => ({ items: [], nextCursor: null }),
    sendMessage: async () => ({ id: '1' }),
    markRead: async () => undefined,
    setTyping: async () => undefined,
    stateSnapshot: () => ({ selfId: '9', access: { checked: true } }),
    authSnapshot: () => ({ enabled: true, active: true, step }),
    loginPhone: async (value: string) => { trazas.push(`telefono=${value}`); step = 'code'; },
    loginCode: async (value: string) => { trazas.push(`codigo=${value}`); step = 'ready'; },
    loginPassword: async (value: string) => { trazas.push(`contrasena=${value}`); step = 'ready'; },
    selectChatList: async (list: string) => { trazas.push(`lista=${list}`); return { chats: [] }; },
    moreChats: async () => { trazas.push('mas'); return { chats: [] }; },
    searchChats: (query: string) => { trazas.push(`buscar=${query}`); return [{ id: '1', bot: true }]; },
    openChat: async (id: string) => { trazas.push(`abrir=${id}`); },
    loadOlder: async () => { trazas.push('older'); return true; },
    refreshHistory: async () => { trazas.push('refrescar'); return { messages: [] }; },
    readActive: async (id?: string, messageId?: number) => { trazas.push(`leer=${id || '-'}=${messageId ?? 0}`); },
    sendText: async (value: string, id?: string) => { trazas.push(`enviar=${value}=${id || '-'}`); return { messages: [] }; },
    setActiveTyping: async (active: boolean) => { trazas.push(`escribiendo=${active}`); },
  } as never;
}

describe('los diez verbos del corte 1', () => {
  it('chats.list y chats.more responden verdadero y la lista llega por el estado', async () => {
    const session = sesionWeb();
    expect(await handleRpc(session, 'chats.list', { list: 'archive' })).toBe(true);
    expect(await handleRpc(session, 'chats.more', {})).toBe(true);
    expect(trazas).toEqual(['lista=archive', 'mas']);
  });

  it('chats.search devuelve la lista de chats que la interfaz recorre', async () => {
    const session = sesionWeb();
    expect(await handleRpc(session, 'chats.search', { query: '  Ana  ', scope: 'public' })).toEqual([{ id: '1', bot: true }]);
    expect(await handleRpc(session, 'chats.search', { query: '   ' })).toEqual([]);
    expect(trazas).toEqual(['buscar=Ana']);
  });

  it('chat.open, history.refresh y typing devuelven verdadero', async () => {
    const session = sesionWeb();
    expect(await handleRpc(session, 'chat.open', { id: '22' })).toBe(true);
    expect(await handleRpc(session, 'history.refresh', {})).toBe(true);
    expect(await handleRpc(session, 'typing', { active: false })).toBe(true);
    expect(trazas).toEqual(['abrir=22', 'refrescar', 'escribiendo=false']);
  });

  it('history.older devuelve el booleano que la interfaz usa para su contabilidad', async () => {
    expect(await handleRpc(sesionWeb(), 'history.older', {})).toBe(true);
    expect(trazas).toEqual(['older']);
  });

  it('chat.read acepta la llamada sin parámetros y la que trae el messageId visto', async () => {
    const session = sesionWeb();
    expect(await handleRpc(session, 'chat.read', {})).toBe(true);
    expect(await handleRpc(session, 'chat.read', { accountId: '9', chatId: '22', messageId: 57 })).toBe(true);
    expect(trazas).toEqual(['leer=-=0', 'leer=22=57']);
  });

  it('send.text entrega el texto con el chat del borrador', async () => {
    const session = sesionWeb();
    expect(await handleRpc(session, 'send.text', { chatId: '22', text: 'hola' })).toBe(true);
    expect(trazas).toEqual(['enviar=hola=22']);
  });

  it('state devuelve el estado proyectado tal cual lo pide el puente', async () => {
    expect(await handleRpc(sesionWeb(), 'state', {})).toEqual({ selfId: '9', access: { checked: true } });
  });
});

describe('el paso de acceso por el puente http', () => {
  // `authenticate` es el único nombre que la interfaz lanza sin saber qué pide Telegram: el formulario
  // de acceso manda siempre `{value}` (App.tsx:1580). El paso autoritativo lo sabe la sesión, no el navegador.
  it('manda el número a Telegram cuando la sesión lo espera y devuelve el estado nuevo', async () => {
    expect(await handleRpc(sesionWeb('phone'), 'authenticate', { value: ' +34 600 111 222 ' })).toEqual({ selfId: '9', access: { checked: true } });
    expect(trazas).toEqual(['telefono=+34600111222']);
  });
  it('el código va al brazo del código', async () => {
    await handleRpc(sesionWeb('code'), 'authenticate', { value: ' 12-345 ' });
    expect(trazas).toEqual(['codigo=12-345']);
  });
  it('la contraseña de dos pasos va al brazo de la contraseña', async () => {
    await handleRpc(sesionWeb('password'), 'authenticate', { value: 'mi clave' });
    expect(trazas).toEqual(['contrasena=mi clave']);
  });
  // Sin esta guarda el formulario mal formado llegaría a TDLib como credencial.
  it('rechaza la credencial sin forma antes de tocar Telegram', async () => {
    const session = sesionWeb('phone');
    await expect(handleRpc(session, 'authenticate', { value: '600111222' })).rejects.toMatchObject({ name: 'parametro_invalido' });
    expect(trazas).toEqual([]);
  });
  it('avisa cuando Telegram ya no está pidiendo ninguna credencial', async () => {
    await expect(handleRpc(sesionWeb('ready'), 'authenticate', { value: 'hola' })).rejects.toMatchObject({ name: 'parametro_invalido' });
    expect(trazas).toEqual([]);
  });
});
