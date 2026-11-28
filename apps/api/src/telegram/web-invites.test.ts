import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { executeWebOperation, type WebOperationContext } from './web-operations';
import {
  INVITE_BAD_CURSOR, INVITE_BAD_URL, INVITE_DEFAULT_NAME, INVITE_FAILED, INVITE_FOREIGN, INVITE_FOREIGN_REVOKE,
  INVITE_GONE, INVITE_MEMBERS, INVITE_NAME, INVITE_NO_LINK, INVITE_PAGE, INVITE_PERMISSION, INVITE_PRIMARY,
  INVITE_PROBLEM, INVITE_REVOKED, INVITE_SCOPE, INVITE_SPAN, INVITE_STALE, INVITE_SUBSCRIPTION, INVITE_UNNAMED,
  INVITE_URL, inviteCursor, inviteEditable, inviteExpiration, invitePage, inviteProblem, inviteRow, inviteToken,
  inviteValidUrl,
} from './web-invites';
import { TelegramGatewayError } from './tdlib';

/**
 * La política de los enlaces de invitación, medida contra lo que escribe Android. Las frases se leen del archivo java
 * y no se copian aquí: si alguien cambia la palabra en `InviteLinks.java` o en `NativeBridge.java`, esta prueba se
 * rompe en lugar de dejar la web contestando con la frase vieja.
 */
const java = (nombre: string) => readFileSync(new URL(`../../../mobile/android/app/src/main/java/cc/webrom/wrgram/${nombre}`, import.meta.url), 'utf8');
const puente = java('NativeBridge.java');
const modelo = java('InviteLinks.java');

/** La primera frase con punto de la línea java que menciona el marcador. */
function fraseDe(fuente: string, marcador: string): string {
  const fila = fuente.split(/\r?\n/).find(linea => linea.includes(marcador));
  const cita = fila ? /"([^"]*\.)"/.exec(fila) : undefined;
  if (!cita) throw new Error(`ninguna línea del modelo menciona «${marcador}» con una frase`);
  return cita[1];
}

/** El patrón de `InviteLinks.validUrl` convertido a expresión javascript: las dos implementaciones se comparan sobre el mismo corpus. */
function patronJava(): RegExp {
  const fila = modelo.split(/\r?\n/).find(linea => linea.includes('value.matches("(?i)'));
  const cita = fila ? /"\(\?i\)(.*)"/.exec(fila)?.[1] ?? '' : '';
  if (!cita) throw new Error('el patrón de enlaces ya no está en InviteLinks.java');
  return new RegExp(`^(?:${cita.replace(/\\\\/g, '\\')})$`, 'i');
}

const enlace = (over: Record<string, any> = {}): Record<string, any> => ({
  _: 'chatInviteLink', invite_link: 'https://t.me/+abcDEF', name: 'Familia', creator_user_id: 9, date: 1_700_000_000,
  edit_date: 0, expiration_date: 0, member_limit: 0, member_count: 3, pending_join_request_count: 0,
  creates_join_request: false, is_primary: false, is_revoked: false, ...over,
});

const paginaLlena = () => Array.from({ length: INVITE_PAGE }, (_, index) => enlace({ invite_link: `https://t.me/+${index}`, date: 1_700_000_000 + index }));

describe('la política de enlaces es la de `InviteLinks.java`', () => {
  it('los cinco topes son los de la tabla java', () => {
    for (const [nombre, valor] of [['PAGE', INVITE_PAGE], ['MAX_URL', INVITE_URL], ['MAX_NAME', INVITE_NAME], ['MAX_MEMBERS', INVITE_MEMBERS], ['MAX_SPAN', INVITE_SPAN]] as const) {
      expect(modelo, nombre).toContain(`static final int ${nombre} = ${valor === INVITE_MEMBERS ? '99_999' : valor === INVITE_SPAN ? '31_536_000' : valor};`);
    }
  });

  it('el marcador vacío empieza de nuevo y lo demás tiene una sola forma', () => {
    expect(inviteCursor(undefined)).toBeNull();
    expect(inviteCursor('')).toBeNull();
    // Lo que no es texto no es un marcador: `InviteLinks.cursor(null)` significa «desde el principio».
    expect(inviteCursor(null)).toBeNull();
    expect(inviteCursor(17_000_000_000)).toBeNull();
    expect(inviteCursor({})).toBeNull();
    expect(inviteCursor('1700000000:https://t.me/+abc')).toEqual({ date: 1_700_000_000, link: 'https://t.me/+abc' });
    expect(inviteToken(0, '')).toBe('0:');
    expect(inviteToken(-5, 'x')).toBe('0:x');
    expect(modelo).toContain('if (split <= 0 || split == value.length() - 1) throw new IllegalArgumentException("El marcador de enlaces no es válido.");');
    for (const malo of [':solo-enlace', '1700000000:', 'abc:enlace', '1:con espacio', '12345678901:enlace', '1:']) {
      expect(() => inviteCursor(malo), JSON.stringify(malo)).toThrow(TelegramGatewayError);
      try { inviteCursor(malo); } catch (error) {
        expect((error as TelegramGatewayError).message).toBe(INVITE_BAD_CURSOR);
        expect((error as TelegramGatewayError).statusCode).toBe(400);
      }
    }
    expect(INVITE_BAD_CURSOR).toBe(fraseDe(modelo, 'IllegalArgumentException("El marcador'));
  });

  it('la fila sale con las trece claves que la pantalla pinta, y sin enlace no sale', () => {
    const fila = (over: Record<string, any> = {}) => inviteRow(enlace(over)) as Record<string, any>;
    expect(inviteRow(enlace())).toEqual({
      link: 'https://t.me/+abcDEF', name: 'Familia', creator: '9', created: 1_700_000_000, edited: 0, expires: 0,
      memberLimit: 0, memberCount: 3, pending: 0, approval: false, primary: false, revoked: false, paid: false,
    });
    expect(Object.keys(inviteRow(enlace()) as object)).toHaveLength(13);
    expect(fila({ name: 'x'.repeat(40) }).name).toHaveLength(INVITE_NAME); // HH: la fila se poda muda (`InviteLinks.java:44`); el punto es solo del diálogo
    expect(fila({ name: null }).name).toBe('');
    expect(inviteRow(enlace({ invite_link: '' }))).toBeNull();
    expect(inviteRow(enlace({ invite_link: 'https://t.me/+' + 'y'.repeat(520) }))).toBeNull();
    expect(fila({ subscription_pricing: { _: 'starSubscriptionPricing' } }).paid).toBe(true);
    expect(fila({ creator_user_id: -3 }).creator).toBe('0');
    expect(fila({ member_count: '7' }).memberCount).toBe(7);
  });

  it('la página se anuncia aproximada y el marcador solo sale si la página está llena', () => {
    expect(invitePage([], 0, false)).toEqual({ total: 0, links: [], revoked: false, next: false });
    expect(invitePage([inviteRow(enlace()) as never], 4, false)).toMatchObject({ next: false });
    expect(invitePage([inviteRow(enlace()) as never], 4, false)).not.toHaveProperty('cursor');
    const pagina = invitePage(paginaLlena().map(row => inviteRow(row) as never), 55, true);
    expect(pagina).toMatchObject({ total: 55, revoked: true, next: true });
    expect(pagina.cursor).toBe(inviteToken(1_700_000_019, 'https://t.me/+19'));
    expect(invitePage(paginaLlena().map(row => inviteRow(row) as never), -8, false).total).toBe(0);
    expect(modelo).toContain('boolean full = values.length() >= PAGE;');
    expect(modelo).toContain('data.put("next", full);');
  });

  it('solo se editan los enlaces que Telegram deja editar', () => {
    expect(inviteEditable(enlace() as never)).toBe(true);
    expect(inviteEditable(enlace({ is_primary: true }) as never)).toBe(false);
    expect(inviteEditable(enlace({ is_revoked: true }) as never)).toBe(false);
    expect(inviteEditable(enlace({ subscription_pricing: {} }) as never)).toBe(false);
    expect(inviteEditable(null as never)).toBe(false);
    expect(inviteEditable(undefined as never)).toBe(false);
    expect(modelo).toContain('return link != null && !link.isPrimary && link.subscriptionPricing == null && !link.isRevoked;');
  });

  it('las formas de url que se aceptan son exactamente las del patrón java', () => {
    for (const bueno of ['https://t.me/+abcDEF', 'https://t.me/joinchat/AAAAAeF', 'https://t.me/join?invite=abc', 'tg://join?invite=abc', 'https://telegram.dog/wrgram', 'https://telegram.me/wrgram', 'https://T.ME/wrgram']) {
      expect(inviteValidUrl(bueno), bueno).toBe(true);
    }
    for (const malo of ['', '   ', 'https://t.me/ab', 'https://evil.example/+abc', 'https://t.me/ con espacio', 'https://t.me/+' + 'z'.repeat(520), 'tg://other?x=1', 'https://t.me/wrgram/', null, undefined, 7, {}]) {
      expect(inviteValidUrl(malo), JSON.stringify(malo)).toBe(false);
    }
    // Las dos implementaciones se comparan sobre los casos donde un ancla escrita a mano no se entera de nada.
    const patron = patronJava();
    const corpus = ['https://t.me/abc', 'https://t.me/abcd', 'https://t.me/' + 'a'.repeat(32), 'https://t.me/' + 'a'.repeat(33), 'https://t.me/_abc',
      'https://t.me/1abc', 'https://t.me/wrgram?x=1', 'https://t.me/+a b', 'http://t.me/wrgram', 'https://t.me', 'https://telegram.me/joinchat/x',
      'tg://join?invite=', 'TG://join?invite=ABC', 'https://t.me/joinchat/', 'https://t.me/+'];
    for (const valor of corpus) {
      expect(inviteValidUrl(valor), valor).toBe(patron.test(valor));
    }
    expect(modelo).toContain('[A-Za-z][A-Za-z0-9_]{3,31}');
  });

  it('los seis motivos del formulario son los del modelo, en su orden', () => {
    const orden = [INVITE_PROBLEM.name, INVITE_PROBLEM.long, INVITE_PROBLEM.span, INVITE_PROBLEM.year, INVITE_PROBLEM.members, INVITE_PROBLEM.both];
    const leidas = ['if (name == null)', 'name.length() > MAX_NAME', 'expiresIn < 0', 'expiresIn > MAX_SPAN', 'memberLimit < 0', 'approval && memberLimit > 0'];
    for (const [indice, marcador] of leidas.entries()) {
      // Cada frase se lee de la línea que la decide: cambiar el orden en java rompe esta prueba.
      expect(modelo, marcador).toContain(marcador);
      expect(fraseDe(modelo, marcador), marcador).toBe(orden[indice]);
    }
    expect(inviteProblem(undefined as never, 0, 0, false)).toBe(INVITE_PROBLEM.name);
    expect(inviteProblem('x'.repeat(33), 0, 0, false)).toBe(INVITE_PROBLEM.long);
    expect(inviteProblem('x'.repeat(32), 0, 0, false)).toBe('');
    expect(inviteProblem('ok', -1, 0, false)).toBe(INVITE_PROBLEM.span);
    expect(inviteProblem('ok', INVITE_SPAN + 1, 0, false)).toBe(INVITE_PROBLEM.year);
    expect(inviteProblem('ok', INVITE_SPAN, 0, false)).toBe('');
    expect(inviteProblem('ok', 0, -1, false)).toBe(INVITE_PROBLEM.members);
    expect(inviteProblem('ok', 0, INVITE_MEMBERS + 1, false)).toBe(INVITE_PROBLEM.members);
    expect(inviteProblem('ok', 0, INVITE_MEMBERS, false)).toBe('');
    expect(inviteProblem('ok', 0, 5, true)).toBe(INVITE_PROBLEM.both);
    expect(inviteProblem('ok', 0, 0, true)).toBe('');
  });

  it('la caducidad absoluta nace de los segundos pedidos, y se corta donde se corta el modelo', () => {
    expect(inviteExpiration(1_000, 0)).toBe(0);
    expect(inviteExpiration(1_000, -5)).toBe(0);
    expect(inviteExpiration(1_000, 604_800)).toBe(605_800);
    expect(inviteExpiration(1_000.7, 60)).toBe(1_060);
    try { inviteExpiration(1_000, INVITE_SPAN + 1); expect.unreachable(); } catch (error) {
      expect((error as TelegramGatewayError).message).toBe(INVITE_PROBLEM.year);
    }
    try { inviteExpiration(2_147_483_647, 604_800); expect.unreachable(); } catch (error) {
      expect((error as TelegramGatewayError).message).toBe(INVITE_PROBLEM.span);
    }
    expect(modelo).toContain('if (value > Integer.MAX_VALUE) throw new IllegalArgumentException("La caducidad del enlace no es válida.");');
  });

  it('las once negativas y las dos etiquetas existen literalmente en el puente', () => {
    expect(INVITE_SCOPE).toBe(fraseDe(puente, 'Los enlaces de invitación solo existen'));
    expect(INVITE_STALE).toBe(fraseDe(puente, 'Vuelve a abrir los enlaces'));
    expect(INVITE_BAD_URL).toBe(fraseDe(puente, 'El enlace no es válido.'));
    expect(INVITE_GONE).toBe(fraseDe(puente, 'Telegram ya no reconoce ese enlace'));
    expect(INVITE_SUBSCRIPTION).toBe(fraseDe(puente, 'se administran desde Stars'));
    expect(INVITE_PRIMARY).toBe(fraseDe(puente, 'El enlace principal no admite'));
    expect(INVITE_REVOKED).toBe(fraseDe(puente, 'ya está revocado y no se puede editar'));
    expect(INVITE_NO_LINK).toBe(fraseDe(puente, 'Indica qué enlace quieres revocar'));
    expect(INVITE_FAILED).toBe(fraseDe(puente, 'No se pudieron preparar los enlaces'));
    for (const [clave, marcador] of [['list', 'a.fail("Telegram no concede a esta cuenta permiso para revisar sus enlaces de invitación.")'], ['create', 'a.fail("Telegram no concede a esta cuenta permiso para crear enlaces de invitación.")'], ['edit', 'a.fail("Telegram no concede a esta cuenta permiso para editar sus enlaces de invitación.")'], ['revoke', 'a.fail("Telegram no concede a esta cuenta permiso para revocar sus enlaces de invitación.")']] as const) {
      expect(INVITE_PERMISSION[clave], marcador).toBe(fraseDe(puente, marcador));
    }
    expect(INVITE_FOREIGN).toBe(fraseDe(puente, 'puede cambiar un enlace creado por otra persona'));
    expect(INVITE_FOREIGN_REVOKE).toBe(fraseDe(puente, 'puede revocar un enlace creado por otra persona'));
    expect(puente).toContain('new TdApi.CreateChatInviteLink(chat.id,"WRGram",expiration,0,false)');
    expect(INVITE_DEFAULT_NAME).toBe('WRGram');
    expect(INVITE_UNNAMED).toBe('sin nombre');
    expect(puente).toContain('"sin nombre"');
  });
});

/** El puente de la prueba: TDLib responde lo que Android le haría responder y se queda la orden escrita. */
function entorno(de: 'chatTypeSupergroup' | 'chatTypePrivate' = 'chatTypeSupergroup', actor: Record<string, any> = { status: { _: 'chatMemberStatusCreator' } }, enlaces: Record<string, any>[] = [enlace()], total = 41) {
  const orders: Record<string, any>[] = [];
  const invites = { owner: '', chat: '', revoked: false, date: 0, link: '' };
  const context = {
    invites,
    selfId: () => '9',
    activeId: () => '100',
    invoke: vi.fn(async (query: Record<string, any>) => {
      orders.push(query);
      if (query._ === 'getChat') return { _: 'chat', id: query.chat_id, title: 'Familia', type: { _: de } };
      if (query._ === 'getChatMember') return { _: 'chatMember', member_id: { _: 'messageSenderUser', user_id: 9 }, ...actor };
      if (query._ === 'getChatInviteLinks') return { _: 'chatInviteLinks', invite_links: enlaces, total_count: total };
      if (query._ === 'getChatInviteLink') return enlaces.find(item => item.invite_link === query.invite_link) ?? { _: 'error' };
      return { _: 'ok' };
    }),
    refreshChat: vi.fn(async () => undefined),
  } as unknown as WebOperationContext;
  return { context, orders, invites, enlaces };
}

const pedir = (context: WebOperationContext, method: string, params: Record<string, any> = {}) =>
  executeWebOperation(context, method, params) as Promise<any>;

/** El nombre viaja recortado: `NativeBridge.java` manda la etiqueta del formulario, no el espacio sobrante. */
const nombreDe = (query: Record<string, any> | undefined): string => String(query?.name ?? '\u0000');

describe('la lista de enlaces llega con la forma que lee el panel', () => {
  it('la página trae total, links, pestaña y marcador, como en Android y como en el andamio', async () => {
    const { context } = entorno();
    const page = await pedir(context, 'chat.invitelinks', { id: '100', revoked: false });
    expect(page).toMatchObject({ total: 41, revoked: false, next: false });
    expect(Array.isArray(page.links)).toBe(true);
    expect(page.links[0]).toMatchObject({ link: 'https://t.me/+abcDEF', name: 'Familia', creator: '9', memberCount: 3, approval: false });
    expect(Object.keys(page).sort()).toEqual(['links', 'next', 'revoked', 'total']);
  });

  it('el creador es esta cuenta: el visitante no elige de quién se lista', async () => {
    const { context, orders } = entorno();
    await pedir(context, 'chat.invitelinks', { id: '100', revoked: true, creator: '777', creator_user_id: 777 });
    const leida = orders.find(order => order._ === 'getChatInviteLinks');
    expect(leida).toEqual({ _: 'getChatInviteLinks', chat_id: '100', creator_user_id: 9, is_revoked: true, offset_date: 0, offset_invite_link: '', limit: INVITE_PAGE });
  });

  it('lo que Telegram no proyecta no se pinta: una fila sin enlace se descarta', async () => {
    const { context } = entorno('chatTypeSupergroup', { status: { _: 'chatMemberStatusCreator' } }, [enlace(), enlace({ invite_link: '' })]);
    const page = await pedir(context, 'chat.invitelinks', { id: '100' });
    expect(page.links).toHaveLength(1);
  });

  it('un chat que no es grupo ni canal no tiene enlaces que listar', async () => {
    const { context, orders } = entorno('chatTypePrivate');
    await expect(pedir(context, 'chat.invitelinks', { id: '100' })).rejects.toThrow(INVITE_SCOPE);
    expect(orders.map(order => order._)).toEqual(['getChat']);
  });

  it('sin permiso de Telegram no se lee la lista', async () => {
    const { context, orders } = entorno('chatTypeSupergroup', { status: { _: 'chatMemberStatusMember' } });
    await expect(pedir(context, 'chat.invitelinks', { id: '100' })).rejects.toThrow(INVITE_PERMISSION.list);
    expect(orders.map(order => order._)).toEqual(['getChat', 'getChatMember']);
    expect(orders.some(order => order._ === 'getChatInviteLinks')).toBe(false);
  });

  it('el marcador se guarda con la cuenta, el chat y la pestaña de la que salió', async () => {
    const { context, invites } = entorno('chatTypeSupergroup', { status: { _: 'chatMemberStatusCreator' } }, paginaLlena());
    const page = await pedir(context, 'chat.invitelinks', { id: '100', revoked: false });
    expect(page.next).toBe(true);
    expect(page.cursor).toBe(inviteToken(1_700_000_019, 'https://t.me/+19'));
    expect(invites).toEqual({ owner: '9', chat: '100', revoked: false, date: 1_700_000_019, link: 'https://t.me/+19' });
    // `NativeBridge.java:3647`: cambiar de pestaña con el marcador en la mano corta la lectura.
    await expect(pedir(context, 'chat.invitelinks', { id: '100', revoked: true, cursor: page.cursor })).rejects.toThrow(INVITE_STALE);
    await expect(pedir(context, 'chat.invitelinks', { id: '200', cursor: page.cursor })).rejects.toThrow(INVITE_STALE);
    const siguiente = await pedir(context, 'chat.invitelinks', { id: '100', cursor: page.cursor });
    expect(siguiente.links).toHaveLength(INVITE_PAGE);
  });

  it('un marcador escrito a mano no arrastra una lista que no se vio', async () => {
    const { context, invites } = entorno();
    Object.assign(invites, { owner: '9', chat: '100', revoked: false, date: 1_700_000_019, link: 'https://t.me/+19' });
    await expect(pedir(context, 'chat.invitelinks', { cursor: '1_600:https://t.me/+19' })).rejects.toThrow(INVITE_BAD_CURSOR);
    await expect(pedir(context, 'chat.invitelinks', { cursor: '1600000000:https://t.me/+19' })).rejects.toThrow(INVITE_STALE);
    await expect(pedir(context, 'chat.invitelinks', { cursor: '1700000019:https://t.me/otro' })).rejects.toThrow(INVITE_STALE);
  });

  it('empezar de nuevo retira el marcador guardado', async () => {
    const { context, invites } = entorno('chatTypeSupergroup', { status: { _: 'chatMemberStatusCreator' } }, paginaLlena());
    await pedir(context, 'chat.invitelinks', { id: '100' });
    expect(invites.owner).toBe('9');
    // La lista corta es otro viaje desde el principio: `NativeBridge.java:3652` tira la marca antes de leer.
    const corta = entorno('chatTypeSupergroup', { status: { _: 'chatMemberStatusCreator' } }, [enlace()]);
    Object.assign(corta.invites, { owner: '9', chat: '100', revoked: false, date: 1_700_000_019, link: 'https://t.me/+19' });
    const page = await pedir(corta.context, 'chat.invitelinks', { id: '100' });
    expect(page.next).toBe(false);
    expect(corta.invites).toEqual({ owner: '', chat: '', revoked: false, date: 0, link: '' });
  });
});

describe('crear, cambiar y revocar escriben lo que escribe Android', () => {
  it('crear manda el nombre de la app cuando el formulario venía vacío', async () => {
    const { context, orders, invites } = entorno();
    Object.assign(invites, { owner: '9', chat: '100', revoked: false, date: 1, link: 'x' });
    expect(await pedir(context, 'chat.invitelink.create', { id: '100', accountId: '9', name: '  ', expiresIn: 604_800, memberLimit: 0, approval: false })).toBe(true);
    const escrita = orders.find(order => order._ === 'createChatInviteLink') as Record<string, any>;
    expect(nombreDe(escrita)).toBe(INVITE_DEFAULT_NAME);
    expect(escrita).toMatchObject({ chat_id: '100', member_limit: 0, creates_join_request: false });
    expect(escrita.expiration_date).toBeGreaterThan(Math.floor(Date.now() / 1000) + 600_000);
    expect(invites.owner).toBe('');
    expect(context.refreshChat).toHaveBeenCalledWith('100');
  });

  it('lo que el formulario escribe viaja tal cual, y sin caducidad es cero', async () => {
    const { context, orders } = entorno();
    await pedir(context, 'chat.invitelink.create', { id: '100', name: 'Ana María', expiresIn: 0, memberLimit: 25, approval: false });
    expect(orders.find(order => order._ === 'createChatInviteLink')).toMatchObject({ name: 'Ana María', expiration_date: 0, member_limit: 25, creates_join_request: false });
    await pedir(context, 'chat.invitelink.create', { id: '100', name: 'Solo aprobación', expiresIn: 86_400, memberLimit: 0, approval: true });
    expect(orders.filter(order => order._ === 'createChatInviteLink')[1]).toMatchObject({ name: 'Solo aprobación', member_limit: 0, creates_join_request: true });
  });

  it('las guardas de formulario y de permiso van en el orden del puente', async () => {
    const { context, orders } = entorno();
    // Un nombre de 33 caracteres no llega al formulario: `BridgePolicy.text` lo corta como parámetro, igual que Android.
    await expect(pedir(context, 'chat.invitelink.create', { id: '100', name: 'x'.repeat(33), approval: false })).rejects.toThrow('Los parámetros de la operación no son válidos.');
    expect(orders.map(order => order._)).toEqual(['getChat']);
    await expect(pedir(context, 'chat.invitelink.create', { id: '100', name: 'ok', memberLimit: 5, approval: true })).rejects.toThrow(INVITE_PROBLEM.both);
    const sinPermiso = entorno('chatTypeSupergroup', { status: { _: 'chatMemberStatusMember' } });
    await expect(pedir(sinPermiso.context, 'chat.invitelink.create', { id: '100', name: 'ok', approval: false })).rejects.toThrow(INVITE_PERMISSION.create);
    expect(sinPermiso.orders.map(order => order._)).toEqual(['getChat', 'getChatMember']);
    expect(sinPermiso.orders.some(order => order._ === 'createChatInviteLink')).toBe(false);
  });

  it('otra cuenta abierta mientras el panel estaba en pantalla no escribe y responde falso', async () => {
    for (const metodo of ['chat.invitelink.create', 'chat.invitelink.edit', 'chat.invitelink.revoke']) {
      const { context, orders } = entorno();
      expect(await pedir(context, metodo, { id: '100', accountId: '8', link: 'https://t.me/+abcDEF', name: 'ok' })).toBe(false);
      expect(orders.map(order => order._), metodo).toEqual(['getChat']);
    }
  });

  it('cambiar lee el enlace antes de tocarlo y rechaza lo que Telegram no admite', async () => {
    const { context, orders, enlaces } = entorno();
    const cambios = { id: '100', name: 'ok', expiresIn: 0, memberLimit: 0, approval: false };
    await expect(pedir(context, 'chat.invitelink.edit', { ...cambios, link: 'https://t.me/+otro' })).rejects.toThrow(INVITE_GONE);
    enlaces[0] = enlace({ subscription_pricing: { _: 'starSubscriptionPricing' } });
    await expect(pedir(context, 'chat.invitelink.edit', { ...cambios, link: 'https://t.me/+abcDEF' })).rejects.toThrow(INVITE_SUBSCRIPTION);
    enlaces[0] = enlace({ is_primary: true });
    await expect(pedir(context, 'chat.invitelink.edit', { ...cambios, link: 'https://t.me/+abcDEF' })).rejects.toThrow(INVITE_PRIMARY);
    enlaces[0] = enlace({ is_revoked: true });
    await expect(pedir(context, 'chat.invitelink.edit', { ...cambios, link: 'https://t.me/+abcDEF' })).rejects.toThrow(INVITE_REVOKED);
    expect(orders.some(order => order._ === 'editChatInviteLink')).toBe(false);
    expect(context.refreshChat).not.toHaveBeenCalled();
  });

  it('la url inventada se frena antes de preguntarle nada a Telegram', async () => {
    const { context, orders } = entorno();
    for (const link of ['', '   ', 'https://evil.example/+abc', 'https://t.me/+abc def']) {
      await expect(pedir(context, 'chat.invitelink.edit', { id: '100', link, name: 'ok', expiresIn: 0, memberLimit: 0, approval: false }), JSON.stringify(link)).rejects.toThrow(INVITE_BAD_URL);
    }
    expect(orders.filter(order => order._ === 'getChatInviteLink')).toHaveLength(0);
  });

  it('el enlace de otra persona no se cambia ni se revoca desde esta cuenta', async () => {
    const { context, orders, enlaces } = entorno();
    enlaces[0] = enlace({ creator_user_id: 11 });
    await expect(pedir(context, 'chat.invitelink.edit', { id: '100', link: 'https://t.me/+abcDEF', name: 'ok', expiresIn: 0, memberLimit: 0, approval: false })).rejects.toThrow(INVITE_FOREIGN);
    await expect(pedir(context, 'chat.invitelink.revoke', { id: '100', link: 'https://t.me/+abcDEF' })).rejects.toThrow(INVITE_FOREIGN_REVOKE);
    expect(orders.some(order => order._ === 'editChatInviteLink' || order._ === 'revokeChatInviteLink')).toBe(false);
    // Un enlace cuyo creador Telegram no dijo (0) sí lo toca cualquiera con permiso, como en el puente.
    const anonimo = entorno();
    anonimo.enlaces[0] = enlace({ creator_user_id: 0 });
    expect(await pedir(anonimo.context, 'chat.invitelink.revoke', { id: '100', link: 'https://t.me/+abcDEF' })).toBe(true);
  });

  it('cambiar manda los ajustes tal cual los vio la pantalla, con el nombre sin inventar', async () => {
    const { context, orders, invites } = entorno();
    Object.assign(invites, { owner: '9', chat: '100', revoked: false, date: 1, link: 'x' });
    expect(await pedir(context, 'chat.invitelink.edit', { id: '100', link: 'https://t.me/+abcDEF', name: '  ', expiresIn: 86_400, memberLimit: 7, approval: false })).toBe(true);
    const escrita = orders.find(order => order._ === 'editChatInviteLink') as Record<string, any>;
    expect(nombreDe(escrita)).toBe('');
    expect(escrita).toMatchObject({ chat_id: '100', invite_link: 'https://t.me/+abcDEF', member_limit: 7, creates_join_request: false });
    expect(escrita.expiration_date).toBeGreaterThan(Math.floor(Date.now() / 1000) + 80_000);
    expect(invites.owner).toBe('');
    expect(context.refreshChat).toHaveBeenCalledWith('100');
  });

  it('revocar sin enlace dice lo mismo que Android, y lo ya revocado responde falso', async () => {
    const { context, orders } = entorno();
    await expect(pedir(context, 'chat.invitelink.revoke', { id: '100', link: '   ' })).rejects.toThrow(INVITE_NO_LINK);
    expect(orders.map(order => order._)).toEqual(['getChat']);
    await expect(pedir(context, 'chat.invitelink.revoke', { id: '100' })).rejects.toThrow(INVITE_NO_LINK);
    expect(await pedir(context, 'chat.invitelink.revoke', { id: '100', link: 'https://t.me/+abcDEF' })).toBe(true);
    expect(orders.find(order => order._ === 'revokeChatInviteLink')).toEqual({ _: 'revokeChatInviteLink', chat_id: '100', invite_link: 'https://t.me/+abcDEF' });
    expect(context.refreshChat).toHaveBeenCalledWith('100');
    const revocado = entorno();
    revocado.enlaces[0] = enlace({ is_revoked: true });
    expect(await pedir(revocado.context, 'chat.invitelink.revoke', { id: '100', link: 'https://t.me/+abcDEF' })).toBe(false);
    expect(revocado.orders.some(order => order._ === 'revokeChatInviteLink')).toBe(false);
  });

  it('las guardas se respetan en el orden del puente: protegido antes que vacío', async () => {
    for (const metodo of ['chat.invitelink.create', 'chat.invitelink.edit', 'chat.invitelink.revoke']) {
      const { context, orders } = entorno('chatTypePrivate');
      await expect(pedir(context, metodo, { id: '100', link: '' }), metodo).rejects.toThrow(INVITE_SCOPE);
      expect(orders.map(order => order._), metodo).toEqual(['getChat']);
    }
  });
});
