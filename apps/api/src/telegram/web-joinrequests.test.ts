import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { executeWebOperation, type WebOperationContext } from './web-operations';
import {
  JOIN_BIO, JOIN_CURSOR_BAD, JOIN_CURSOR_STALE, JOIN_NAME, JOIN_NOT_GROUP, JOIN_NO_READ, JOIN_NO_WRITE,
  JOIN_PAGE, JOIN_SELF, joinCursor, joinOffset, joinPage, joinRow, joinToken,
} from './web-joinrequests';
import { TelegramGatewayError } from './tdlib';

/**
 * La cola de solicitudes de ingreso, medida contra lo que escribe Android. Las frases se leen del archivo java y no
 * se copian aquí: si alguien cambia la palabra en `JoinRequests.java` o en `NativeBridge.java`, esta prueba se rompe
 * en lugar de dejar la web contestando con la frase vieja.
 */
const java = (nombre: string) => readFileSync(new URL(`../../../mobile/android/app/src/main/java/cc/webrom/wrgram/${nombre}`, import.meta.url), 'utf8');
const puente = java('NativeBridge.java');
const modelo = java('JoinRequests.java');
const chapa = java('NativeSnapshot.java');

const solicitud = (over: Record<string, any> = {}): Record<string, any> => ({
  _: 'chatJoinRequest', user_id: 4101, date: 1_700_000_000, bio: 'Hola, soy de la lista.', ...over,
});

const colaLlena = () => Array.from({ length: JOIN_PAGE }, (_, index) => solicitud({ user_id: 4101 + index, date: 1_700_000_000 + index }));
/** `joinPage` recibe filas ya proyectadas, que es como las devuelve el brazo después de `joinRow`. */
const filasLlenas = () => colaLlena().map(row => joinRow(row) as { userId: string; date: number; bio: string });

describe('la proyección es la de `JoinRequests.java`', () => {
  it('los tres topes son los de la tabla java', () => {
    expect(modelo).toContain('static final int PAGE = 20;');
    expect(JOIN_PAGE).toBe(20);
    expect(modelo).toContain('limit(request.bio, 140)');
    expect(JOIN_BIO).toBe(140);
    expect(puente).toContain('NativeSnapshot.limit(session.senderName(new TdApi.MessageSenderUser(Long.parseLong(row.getString("userId")))),80)');
    expect(JOIN_NAME).toBe(80);
  });

  it('las cinco negativas son las del puente, leídas de su línea', () => {
    expect(puente).toContain(`a.fail("${JOIN_NOT_GROUP}")`);
    expect(puente).toContain(`a.fail("${JOIN_CURSOR_STALE}")`);
    expect(puente).toContain(`a.fail("${JOIN_NO_READ}")`);
    expect(puente).toContain(`a.fail("${JOIN_NO_WRITE}")`);
    expect(puente).toContain(`a.fail("${JOIN_SELF}")`);
    expect(modelo).toContain(`throw new IllegalArgumentException("${JOIN_CURSOR_BAD}")`);
  });

  it('la fila descarta a quien no tiene persona y recorta la bio con los tres puntos', () => {
    expect(joinRow(undefined)).toBeUndefined();
    expect(joinRow({ user_id: 0, date: 5, bio: 'x' })).toBeUndefined();
    expect(joinRow(solicitud())).toEqual({ userId: '4101', date: 1_700_000_000, bio: 'Hola, soy de la lista.' });
    // `bio` es una cadena en el esquema, no un `formattedText`: leerla como objeto daba la bio siempre vacía.
    const larga = joinRow(solicitud({ bio: 'x'.repeat(200) })) as { userId: string; date: number; bio: string };
    expect(larga.bio).toHaveLength(JOIN_BIO + 1);
    expect(larga.bio.endsWith('…')).toBe(true);
    expect((joinRow(solicitud({ date: -9 })) as { date: number }).date).toBe(0);
    expect((joinRow(solicitud({ bio: null })) as { bio: string }).bio).toBe('');
  });

  it('el marcador vacío es «desde el principio» y lo demás tiene una sola forma', () => {
    expect(joinOffset(undefined)).toBeUndefined();
    expect(joinOffset('')).toBeUndefined();
    expect(joinOffset(null)).toBeUndefined();
    expect(joinOffset(17)).toBeUndefined();
    expect(joinOffset('4101:1700000000')).toEqual({ userId: '4101', date: 1_700_000_000 });
    for (const roto of ['sin-dos-puntos', '4101', ':1700000000', '4101:', '4101:17:20', '0:1700000000', '4101:0', '4101:-5', '-4101:1700000000', 'a:1700000000', '4101:b']) {
      expect(() => joinOffset(roto), roto).toThrow(new TelegramGatewayError(400, JOIN_CURSOR_BAD));
    }
    // Los dos techos de `:56-57`: `long.parseLong` para la persona e `int.parseInt` para la fecha.
    expect(() => joinOffset('9223372036854775808:1700000000')).toThrow(JOIN_CURSOR_BAD);
    expect(() => joinOffset('4101:2147483648')).toThrow(JOIN_CURSOR_BAD);
    expect(joinOffset('9223372036854775807:2147483647')).toEqual({ userId: '9223372036854775807', date: 2_147_483_647 });
  });

  it('el cursor viaja como el chatJoinRequest del esquema, con el identificador en número', () => {
    expect(joinCursor({ userId: '4101', date: 1_700_000_000 })).toEqual({ _: 'chatJoinRequest', user_id: 4101, date: 1_700_000_000, bio: '' });
  });

  it('«hay más» es la página llena y el marcador solo sale con ella', () => {
    expect(joinPage([], 0)).toEqual({ total: 0, requests: [], next: false, cursor: '' });
    expect(joinPage(undefined, 7)).toEqual({ total: 7, requests: [], next: false, cursor: '' });
    const corta = joinPage(filasLlenas().slice(0, 1), 41);
    expect(corta.next).toBe(false);
    expect(corta.cursor).toBe('');
    const llena = joinPage(filasLlenas(), 41);
    expect(llena.next).toBe(true);
    expect(llena.cursor).toBe(joinToken('4120', 1_700_000_019));
    expect(llena.total).toBe(41);
    expect(joinPage(filasLlenas(), -3).total).toBe(0);
    expect(joinPage(filasLlenas(), 41.9).total).toBe(41);
  });
});

/** El puente de la prueba: TDLib responde lo que Android le haría responder y se queda la orden escrita. */
function entorno(de: 'chatTypeSupergroup' | 'chatTypePrivate' = 'chatTypeSupergroup', actor: Record<string, any> = { status: { _: 'chatMemberStatusCreator' } }, requests: Record<string, any>[] = [solicitud()], total = requests.length) {
  const orders: Record<string, any>[] = [];
  const context = {
    selfId: () => '9',
    activeId: () => '100',
    invoke: vi.fn(async (query: Record<string, any>) => {
      orders.push(query);
      if (query._ === 'getChat') return { _: 'chat', id: query.chat_id, title: 'Familia', type: { _: de } };
      if (query._ === 'getChatMember') return { _: 'chatMember', member_id: { _: 'messageSenderUser', user_id: 9 }, ...actor };
      if (query._ === 'getChatJoinRequests') return { _: 'chatJoinRequests', requests, total_count: total };
      if (query._ === 'getUser') return String(query.user_id) === '4101' ? { _: 'user', id: 4101, first_name: 'Luis', last_name: 'Rey' } : { _: 'user', id: query.user_id, first_name: 'Otro' };
      return { _: 'ok' };
    }),
    refreshChat: vi.fn(async () => undefined),
  } as unknown as WebOperationContext;
  return { context, orders };
}

const pedir = (context: WebOperationContext, method: string, params: Record<string, any> = {}) =>
  executeWebOperation(context, method, params) as Promise<any>;

describe('la cola que sirve el gateway', () => {
  it('solo existe en grupos y canales, y lo dice antes de preguntar nada', async () => {
    const { context, orders } = entorno('chatTypePrivate');
    await expect(pedir(context, 'chat.requests', { id: '100' })).rejects.toThrow(JOIN_NOT_GROUP);
    expect(orders.map(order => order._)).toEqual(['getChat']);
  });

  it('pide el permiso antes de la primera página y la página es de veinte', async () => {
    const { context, orders } = entorno();
    const page = await pedir(context, 'chat.requests', { id: '100' });
    expect(orders.map(order => order._)).toEqual(['getChat', 'getChatMember', 'getChatJoinRequests', 'getUser']);
    expect(orders[2]).toMatchObject({ chat_id: '100', limit: JOIN_PAGE, offset_request: null, invite_link: '', query: '' });
    expect(page).toMatchObject({ total: 1, next: false, cursor: '' });
    expect(page.requests[0]).toEqual({ userId: '4101', date: 1_700_000_000, bio: 'Hola, soy de la lista.', name: 'Luis Rey' });
  });

  it('el nombre lo escribe Telegram, recortado a ochenta como en `:3602`', async () => {
    const orders: Record<string, any>[] = [];
    const context = {
      selfId: () => '9',
      activeId: () => '100',
      invoke: vi.fn(async (query: Record<string, any>) => {
        orders.push(query);
        if (query._ === 'getChat') return { _: 'chat', id: query.chat_id, title: 'Familia', type: { _: 'chatTypeSupergroup' } };
        if (query._ === 'getChatMember') return { _: 'chatMember', status: { _: 'chatMemberStatusCreator' } };
        if (query._ === 'getChatJoinRequests') return { _: 'chatJoinRequests', requests: [solicitud(), solicitud({ user_id: 5150 })], total_count: 2 };
        if (query._ === 'getUser') return String(query.user_id) === '4101' ? { _: 'user', id: 4101, first_name: 'A'.repeat(120) } : undefined;
        return { _: 'ok' };
      }),
      refreshChat: vi.fn(async () => undefined),
    } as unknown as WebOperationContext;
    const page = await pedir(context, 'chat.requests', { id: '100' });
    expect(page.requests[0].name).toBe(`${'A'.repeat(JOIN_NAME)}…`);
    // La persona que no llegó: `session.user(...)` de Android es null y la fila se queda sin nombre, no con uno inventado.
    expect(page.requests[1].name).toBe('');
    expect(orders.filter(order => order._ === 'getUser')).toHaveLength(2);
  });

  it('la cuenta sin derecho no ve la cola', async () => {
    const { context, orders } = entorno('chatTypeSupergroup', { status: { _: 'chatMemberStatusMember' } });
    await expect(pedir(context, 'chat.requests', { id: '100' })).rejects.toThrow(JOIN_NO_READ);
    expect(orders.map(order => order._)).toEqual(['getChat', 'getChatMember']);
  });

  it('la sesión recuerda el marcador que emitió y lo acepta para la segunda página', async () => {
    const { context, orders } = entorno('chatTypeSupergroup', { status: { _: 'chatMemberStatusCreator' } }, colaLlena(), 60);
    const page = await pedir(context, 'chat.requests', { id: '100' });
    expect(context.joinQueue).toEqual({ owner: '9', chat: '100', user: '4120', date: 1_700_000_019 });
    orders.length = 0;
    await pedir(context, 'chat.requests', { id: '100', cursor: page.cursor });
    // `NativeBridge.java:3566-3569`: con marcador válido no se vuelve a pedir el permiso.
    expect(orders.filter(order => order._ === 'getChatMember')).toHaveLength(0);
    expect(orders.slice(0, 2).map(order => order._)).toEqual(['getChat', 'getChatJoinRequests']);
    expect(orders[1].offset_request).toEqual({ _: 'chatJoinRequest', user_id: 4120, date: 1_700_000_019, bio: '' });
  });

  it('un marcador de otro chat, de otra cuenta o sin memoria se niega con su frase', async () => {
    const { context } = entorno('chatTypeSupergroup', { status: { _: 'chatMemberStatusCreator' } }, colaLlena(), 60);
    const page = await pedir(context, 'chat.requests', { id: '100' });
    await expect(pedir(context, 'chat.requests', { id: '200', cursor: page.cursor })).rejects.toThrow(JOIN_CURSOR_STALE);
    context.selfId = () => '10';
    await expect(pedir(context, 'chat.requests', { id: '100', cursor: page.cursor })).rejects.toThrow(JOIN_CURSOR_STALE);
    context.selfId = () => '9';
    context.joinQueue = undefined;
    await expect(pedir(context, 'chat.requests', { id: '100', cursor: page.cursor })).rejects.toThrow(JOIN_CURSOR_STALE);
  });

  it('una página incompleta borra el marcador: no se puede seguir una cola que ya se acabó', async () => {
    const { context } = entorno();
    const page = await pedir(context, 'chat.requests', { id: '100' });
    expect(page.next).toBe(false);
    expect(context.joinQueue).toBeUndefined();
  });
});

describe('responder a una solicitud', () => {
  it('el chat que no es grupo no se responde', async () => {
    const { context, orders } = entorno('chatTypePrivate');
    await expect(pedir(context, 'chat.request.answer', { id: '100', userId: '4101', approve: true })).rejects.toThrow(JOIN_NOT_GROUP);
    expect(orders.map(order => order._)).toEqual(['getChat']);
  });

  it('la cuenta que cambió con el panel abierto cancela sin escribir y sin error', async () => {
    const { context, orders } = entorno();
    expect(await pedir(context, 'chat.request.answer', { id: '100', userId: '4101', approve: true, accountId: '10' })).toBe(false);
    expect(orders.map(order => order._)).toEqual(['getChat']);
  });

  it('uno no se responde a sí mismo y la respuesta sin aprobar o rechazar no se manda', async () => {
    const { context, orders } = entorno();
    await expect(pedir(context, 'chat.request.answer', { id: '100', userId: '9', approve: true })).rejects.toThrow(JOIN_SELF);
    await expect(pedir(context, 'chat.request.answer', { id: '100', userId: '4101' })).rejects.toThrow('Los parámetros de la operación no son válidos.');
    expect(orders.map(order => order._)).toEqual(['getChat', 'getChat']);
  });

  it('quien no puede invitar no decide', async () => {
    const { context, orders } = entorno('chatTypeSupergroup', { status: { _: 'chatMemberStatusMember' } });
    await expect(pedir(context, 'chat.request.answer', { id: '100', userId: '4101', approve: true })).rejects.toThrow(JOIN_NO_WRITE);
    expect(orders.map(order => order._)).toEqual(['getChat', 'getChatMember']);
  });

  it('aprobar escribe en Telegram, borra el marcador y refresca la fila', async () => {
    const { context, orders } = entorno();
    context.joinQueue = { owner: '9', chat: '100', user: '4120', date: 1_700_000_19 };
    expect(await pedir(context, 'chat.request.answer', { id: '100', userId: '4101', approve: true })).toBe(true);
    expect(orders.map(order => order._)).toEqual(['getChat', 'getChatMember', 'processChatJoinRequest']);
    // El panel manda `id` y `userId`: la orden se escribe sobre el chat del panel, no sobre el chat abierto.
    expect(orders[2]).toEqual({ _: 'processChatJoinRequest', chat_id: '100', user_id: 4101, approve: true });
    expect(context.joinQueue).toBeUndefined();
    expect(context.refreshChat).toHaveBeenCalledWith('100');
  });

  it('rechazar es el mismo cable con approve a falso', async () => {
    const { context, orders } = entorno();
    await expect(pedir(context, 'chat.request.answer', { id: '100', userId: '4101', approve: false })).resolves.toBe(true);
    expect(orders[2]).toMatchObject({ _: 'processChatJoinRequest', approve: false });
  });
});

describe('ronda EQ · las agujas de Android', () => {
  it('el puente lee la cola en tres pasos y con el cursor en la orden', () => {
    expect(puente).toContain('case "chat.requests":joinRequests(p,a);break;');
    expect(puente).toContain('perform(new TdApi.GetChatJoinRequests(chat.id,"","",offset,JoinRequests.PAGE),a,result->{');
    expect(puente).toContain('joinResolve(a,chat,rows,missing,0,Math.max(0,result.totalCount));');
    expect(puente).toContain('case "chat.request.answer":answerJoinRequest(p,a);break;');
    expect(puente).toContain('perform(new TdApi.ProcessChatJoinRequest(chat.id,userId,approve),a,ignored->{');
  });

  it('después de responder se tira el marcador y se redibuja la lista', () => {
    expect(puente).toContain('requestOwner=0;requestChat=0;requestCursorUser=0;requestCursorDate=0;');
    expect(chapa).toContain('int requests=JoinRequests.count(chat);if(requests>0)data.put("requests",requests);');
  });
});
