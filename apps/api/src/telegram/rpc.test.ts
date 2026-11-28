import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RpcError, HOST_ONLY_METHODS, WEB_METHODS, handleRpc, rpcErrorBody } from './rpc';
import { AGE_ALLOWED_METHODS } from './web-access';

const session = {
  getChats: async () => ({ items: [], nextCursor: null }),
  getMessages: async () => ({ items: [], nextCursor: null }),
  sendMessage: async () => ({ id: '1' }),
  markRead: async () => undefined,
  setTyping: async () => undefined,
  authSnapshot: () => ({ enabled: true, active: true, step: 'ready' }),
  getConnectionState: () => 'connected',
  // Lo que devuelve el brazo del rpc, sin nombre, para que las pruebas vean a qué método lo mandaron.
  webOperation: async (method: string) => method,
  // El muro de `NativeBridge.java:166`: estas pruebas hablan de verbos de chat, así que llegan con el acceso concedido.
  age: () => ({ allowed: () => true }),
} as never;

describe('rpc del cliente web', () => {
  it('niega por su nombre un método declarado que el corte 1 no implementa', async () => {
    await expect(handleRpc(session, 'attachment.pick', {})).rejects.toMatchObject({
      name: 'metodo_no_implementado',
    });
  });
  it('responde sin datos lo que la interfaz pide sin que nadie lo pida', async () => {
    expect(await handleRpc(session, 'accounts.list', {})).toBeNull();
    expect(await handleRpc(null, 'inbox.tabs', {})).toBeNull();
  });
  // `notifications.status` salió de la lista del host en la ronda EH: su retrato ya no es el almacén de
  // preferencias de Android sino el registro de ventanas del gateway (`web-push.ts`), así que necesita la sesión.
  it('pide sesión para el retrato de avisos', async () => {
    await expect(handleRpc(null, 'notifications.status', {})).rejects.toMatchObject({ name: 'sin_sesion' });
    await expect(handleRpc(session, 'notifications.status', {})).resolves.toBe('notifications.status');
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
  it('conserva los once verbos iniciales y amplía la lista sin nombres duplicados', () => {
    expect([...WEB_METHODS]).toEqual(expect.arrayContaining([
      'authenticate', 'chat.open', 'chat.read', 'chats.list', 'chats.more', 'chats.search', 'history.older', 'history.refresh', 'send.text', 'state', 'typing',
      // La ronda DI: las diez de la cola, con su nombre exacto del despacho nativo (`NativeBridge.java:629-638`).
      'downloads.status', 'downloads.pause', 'downloads.queue', 'downloads.item.pause', 'downloads.item.cancel',
      'downloads.item.remove', 'downloads.item.add', 'downloads.presets', 'downloads.rules', 'downloads.rules.set',
      // La ronda DJ: las once de los bots administrados (`NativeBridge.java:812-813` y `:820-828`).
      'bot.status', 'bot.forget', 'bot.father', 'bot.save', 'bot.publish.available', 'bot.posts', 'bot.publish', 'bot.edit', 'bot.delete', 'bot.pin', 'bot.unpin',
      // La ronda DL: los dos botones del aviso (`NativeBridge.java:690-691`) y la salida del tema (`:622`).
      'retry', 'error.clear', 'forum.close',
      // La ronda DN: compartir la ubicación en directo (`NativeBridge.java:861`), que la tarjeta de la CB ya pedía.
      'location.live.start',
      // La ronda DO: las dos del selector de expresiones (`NativeBridge.java:839-840`).
      'catalog', 'send.catalog',
      // La ronda DP: la familia de Mini Apps (`NativeBridge.java:512-515` y `:5587`).
      'apps.list', 'apps.profile', 'apps.chat', 'apps.open', 'bot.menu.open',
      // La ronda DR: los cuatro de la puerta de edad (`NativeBridge.java:499-506`).
      'access.countries', 'access.declare', 'access.terms', 'access.privacy',
      // La ronda DW: las cuatro que le faltaban a la cartera de Stars (`NativeBridge.java:665-667` y `:670`), y la DY: los tres de la compra (`:659-661`).
      'stars.subscription.cancel', 'stars.subscription.resume', 'stars.subscription.reuse', 'stars.ads.url', 'payments.stars.prepare', 'payments.stars.confirm', 'payments.stars.cancel',
      // La ronda EI: el importar de un compartir ajeno (`NativeBridge.java:887`), el último nombre de la ronda CO que quedaba sin brazo en el puente.
      'share.import',
    ])); expect(WEB_METHODS).toHaveLength(354); expect(new Set(WEB_METHODS).size).toBe(WEB_METHODS.length);
  });
  it('cada nombre declarado tiene su brazo y cada brazo tiene su nombre', () => {
    const fuente = readFileSync(new URL('./rpc.ts', import.meta.url), 'utf8');
    const brazos = [...fuente.matchAll(/(?:^[ \t]*|:[ \t]*)case '([a-zA-Z.]+)'/gm)].map(match => match[1]); // La misma forma que mira la criba (`check-web-parity.mjs:11`): dos `case` pueden compartir renglón.
    expect(brazos.sort()).toEqual([...WEB_METHODS].sort());
  });

  // La ronda DR: `NativeBridge.java:166` cierra el puente entero hasta que el recibo de edad vale, y `:120`
  // es la lista de lo único que se puede pedir sin él. El muro va después de exigir la sesión (`:162`).
  it('el muro de edad no deja pasar un verbo de chat sin recibo', async () => {
    const base = {
      stateSnapshot: () => ({ access: { checked: true, allowed: false, blocked: false, expiresAt: 0 } }),
      declareAccess: async () => ({ checked: true, allowed: true, blocked: false, expiresAt: 1 }),
      retry: () => undefined,
      age: () => ({ allowed: () => false }),
    }; const negada = base as never;
    await expect(handleRpc(negada, 'send.text', { text: 'hola' })).rejects.toMatchObject({
      statusCode: 403, message: 'Completa primero la comprobación regional de edad y residencia.',
    });
    await expect(handleRpc(negada, 'chat.open', { id: '100' })).rejects.toMatchObject({ statusCode: 403 });
    expect(await handleRpc(negada, 'state', {})).toEqual({ access: { checked: true, allowed: false, blocked: false, expiresAt: 0 } });
    expect(await handleRpc(negada, 'access.countries', {})).toHaveLength(249);
    expect(await handleRpc(negada, 'access.declare', { country: 'ES', day: '1', month: '1', year: '1990' }))
      .toEqual({ checked: true, allowed: true, blocked: false, expiresAt: 1 });
    expect(await handleRpc(negada, 'access.terms', {})).toEqual({ action: 'link', url: 'https://telegram.org/tos' });
    expect(await handleRpc(negada, 'access.privacy', {})).toEqual({ action: 'link', url: 'https://wrgram.webrom.cc/android/privacy/' });
    await expect(handleRpc(null, 'send.text', { text: 'hola' })).rejects.toMatchObject({ name: 'sin_sesion' });
    // Con recibo vigente vuelve todo: el muro mira el almacén en cada petición y no la respuesta anterior.
    const abierta = { ...base, age: () => ({ allowed: () => true }) } as never;
    expect(await handleRpc(abierta, 'retry', {})).toBe(true);
    // `app.background`, el sexto de `NativeBridge.java:120`, no llega al muro: la web no tiene gesto de
    // segundo plano y la interfaz lo nombra sin más (`AgeGate.tsx:36`), que es de los 41 sin brazo.
    expect(AGE_ALLOWED_METHODS.has('app.background')).toBe(true);
  });

  // `downloads.status` salió de la lista en la ronda DI: sus cuatro cifras no son del almacenamiento del
  // teléfono, las empuje Telegram con `UpdateFileDownloads` (`TdSession.java:313`) y la sesión web las guarda.
  it('declara los cinco que se responden sin tocar la sesión', () => {
    expect([...HOST_ONLY_METHODS].sort()).toEqual(['accounts.list', 'composer.focus', 'contacts.sync.status', 'inbox.tabs', 'inbox.tabs.set']);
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
    loginEmail: async (value: string) => { trazas.push(`correo=${value}`); step = 'emailCode'; },
    loginEmailCode: async (value: string) => { trazas.push(`codigo-correo=${value}`); step = 'ready'; },
    loginPassword: async (value: string) => { trazas.push(`contrasena=${value}`); step = 'ready'; },
    loginRegister: async (first: string, last: string) => { trazas.push(`registro=${first}=${last}`); step = 'ready'; },
    loginRecoveryRequest: async () => { trazas.push('recuperar-pedido'); return { step }; },
    loginRecoveryReset: async (code: string, password: string, hint: string) => { trazas.push(`recuperar=${code}=${password}=${hint}`); step = 'ready'; },
    loginResend: async () => { trazas.push('reenviar'); return { step }; },
    selectChatList: async (list: string) => { trazas.push(`lista=${list}`); return { chats: [] }; },
    moreChats: async () => { trazas.push('mas'); return { chats: [] }; },
    searchChats: (query: string, scope: string) => { trazas.push(`buscar=${scope}=${query}`); return [{ id: '1', bot: true }]; },
    openChat: async (id: string) => { trazas.push(`abrir=${id}`); },
    loadOlder: async () => { trazas.push('older'); return true; },
    refreshHistory: async () => { trazas.push('refrescar'); return { messages: [] }; },
    readActive: async (id?: string, messageId?: number) => { trazas.push(`leer=${id || '-'}=${messageId ?? 0}`); },
    sendText: async (value: string, id?: string) => { trazas.push(`enviar=${value}=${id || '-'}`); return { messages: [] }; },
    setActiveTyping: async (active: boolean) => { trazas.push(`escribiendo=${active}`); },
    // El muro de NativeBridge.java:166.
    age: () => ({ allowed: () => true }),
  } as never;
}

describe('los diez verbos del corte 1', () => {
  it('chats.list y chats.more responden verdadero y la lista llega por el estado', async () => {
    const session = sesionWeb();
    expect(await handleRpc(session, 'chats.list', { list: 'archive' })).toBe(true);
    expect(await handleRpc(session, 'chats.more', {})).toBe(true);
    expect(trazas).toEqual(['lista=archive', 'mas']);
  });

  it('chats.search pasa los dos parámetros con sus topes y deja el vacío a la sesión', async () => {
    const session = sesionWeb();
    expect(await handleRpc(session, 'chats.search', { query: '  Ana  ', scope: 'public' })).toEqual([{ id: '1', bot: true }]);
    expect(trazas).toEqual(['buscar=public=  Ana  ']);
    // El recorte y la longitud mínima son de `TdlibSession.searchChats`, como `:3234` y `:3238` lo son del puente.
    trazas.length = 0;
    await handleRpc(session, 'chats.search', { query: '', scope: 'account' });
    expect(trazas).toEqual(['buscar=account=']);
    const rechazos: [Record<string, unknown>, string][] = [
      [{ scope: 'account' }, 'Falta «query».'],
      [{ query: 'Ana' }, 'Falta «scope».'],
      [{ query: 'x'.repeat(81), scope: 'account' }, '«query» supera los 80 caracteres.'],
      [{ query: 'Ana', scope: 'contactos' }, '«scope» supera los 8 caracteres.'],
    ];
    for (const [params, mensaje] of rechazos) await expect(handleRpc(session, 'chats.search', params)).rejects.toThrow(mensaje);
    expect(trazas).toEqual(['buscar=account=']);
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
  // de acceso manda siempre `{value}` (App.tsx:1593). El paso autoritativo lo sabe la sesión, no el navegador.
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
  // Ronda EJ: los dos pasos de correo tienen su brazo, en el mismo orden en que `TdSession.java:537-544` los prueba.
  it('el correo va al brazo del correo, normalizado igual que en el puente', async () => {
    expect(await handleRpc(sesionWeb('email'), 'authenticate', { value: ' RoCio@Domínio.COM ' })).toEqual({ selfId: '9', access: { checked: true } });
    expect(trazas).toEqual(['correo=rocio@domínio.com']);
  });
  it('el código recibido por correo no se confunde con el del SMS', async () => {
    await handleRpc(sesionWeb('emailCode'), 'authenticate', { value: '  4KD92  ' });
    expect(trazas).toEqual(['codigo-correo=4KD92']);
  });
  it('ninguna credencial de correo mal formada llega a la sesión', async () => {
    await expect(handleRpc(sesionWeb('email'), 'authenticate', { value: 'rocio' })).rejects.toMatchObject({ name: 'parametro_invalido', message: 'Escribe una dirección de correo válida.' });
    await expect(handleRpc(sesionWeb('emailCode'), 'authenticate', { value: '   ' })).rejects.toMatchObject({ name: 'parametro_invalido', message: 'Escribe el código que recibiste por correo.' });
    expect(trazas).toEqual([]);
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

/**
 * Ronda CZ: el registro, la recuperación de la contraseña y el reenvío del código.
 *
 * **Qué faltaba.** `NativeBridge.java:529-532` despacha los cuatro nombres y `TdSession.java:552-582` los
 * resuelve con `registerUser`, `requestAuthenticationPasswordRecovery`, `recoverAuthenticationPassword` y
 * `resendAuthenticationCode`. En la web el formulario ya estaba escrito (`App.tsx:1591-1593`) pero el paso
 * `authorizationStateWaitRegistration` se declaraba `unsupported`, así que ninguna de las cuatro pantallas
 * llegaba a verse. Estos brazos no pasan por `webOperation` porque no hablan de un chat: hablan del acceso,
 * y el único que sabe en qué paso está la sesión es la sesión.
 *
 * **El techo es del brazo, el vacío es de la sesión.** Android mide con `BridgePolicy.text(...,64/256)` antes
 * de llamar y decide la frase de «falta» dentro del paso. Aquí igual: `authText` corta el desbordamiento para
 * que un visitante no meta 40 KB en `registerUser` y deja que `loginRegister` diga la suya.
 */
describe('ronda CZ · los cuatro pasos de acceso', () => {
  const nombres = ['auth.register', 'auth.recover.request', 'auth.recover.reset', 'auth.resend'];

  it('están declarados, cada uno tiene un solo brazo', () => {
    const fuente = readFileSync(new URL('./rpc.ts', import.meta.url), 'utf8');
    for (const name of nombres) {
      expect(WEB_METHODS).toContain(name);
      expect(fuente.split(`\n    case '${name}':`).length - 1, name).toBe(1);
    }
  });

  it('devuelven el estado proyectado para que la pantalla pinte sin esperar al SSE', async () => {
    for (const [method, params] of [['auth.register', { firstName: 'Ana', lastName: 'Pérez' }], ['auth.recover.request', {}],
      ['auth.recover.reset', { code: '8KD-2Q', password: 'nueva', hint: 'gato' }], ['auth.resend', {}]] as [string, Record<string, unknown>][]) {
      expect(await handleRpc(sesionWeb(), method, params)).toEqual({ selfId: '9', access: { checked: true } });
    }
  });

  it('llevan a Telegram los campos con los nombres que espera', async () => {
    const session = sesionWeb('registration');
    await handleRpc(session, 'auth.register', { firstName: 'Ana', lastName: 'Pérez' });
    await handleRpc(session, 'auth.recover.reset', { code: '8KD-2Q', password: 'nueva', hint: 'gato' });
    await handleRpc(session, 'auth.recover.request', {});
    await handleRpc(session, 'auth.resend', {});
    expect(trazas).toEqual(['registro=Ana=Pérez', 'recuperar=8KD-2Q=nueva=gato', 'recuperar-pedido', 'reenviar']);
  });

  // El apellido y la pista son opcionales en TDLib; convertirlos en obligatorios sería rechazar un alta válida.
  it('acepta el apellido y la pista vacíos', async () => {
    const session = sesionWeb('registration');
    await handleRpc(session, 'auth.register', { firstName: 'Ana' });
    await handleRpc(session, 'auth.recover.reset', { code: '8KD', password: 'nueva' });
    expect(trazas).toEqual(['registro=Ana=', 'recuperar=8KD=nueva=']);
  });

  it('corta el texto desbordado antes de tocar la sesión', async () => {
    for (const params of [
      { firstName: 'A'.repeat(65), lastName: '' },
      { firstName: 'Ana', lastName: 'P'.repeat(65) },
    ]) {
      const session = sesionWeb('registration');
      await expect(handleRpc(session, 'auth.register', params)).rejects.toMatchObject({ name: 'parametro_invalido' });
      expect(trazas).toEqual([]);
    }
    for (const params of [{ code: '1'.repeat(65), password: 'x' }, { code: '1', password: 'x'.repeat(257) }, { code: '1', password: 'x', hint: 'h'.repeat(65) }]) {
      const session = sesionWeb('password');
      await expect(handleRpc(session, 'auth.recover.reset', params)).rejects.toMatchObject({ name: 'parametro_invalido' });
      expect(trazas).toEqual([]);
    }
  });

  it('una credencial que no es texto no llega a TDLib', async () => {
    const session = sesionWeb('password');
    await expect(handleRpc(session, 'auth.recover.reset', { code: 81234, password: 'x' })).rejects.toMatchObject({ name: 'parametro_invalido' });
    expect(trazas).toEqual([]);
  });
});

/**
 * Ronda DA: los enlaces de invitación del panel.
 *
 * **Qué faltaba.** `NativeBridge.java:762-764` despacha las tres escrituras junto a la lista, y la lista ya tenía
 * nombre en la web pero devolvía un array pelado con claves que el panel no lee. Los cuatro brazos viajan por
 * `webOperation`, que es donde vive la política (`web-invites.ts`, medida en `InviteLinks.java`); el despacho solo
 * asegura que el nombre existe, que hay sesión y que el visitante no elige el creador de la lista.
 */
describe('ronda DA · los cuatro nombres del panel de enlaces', () => {
  const nombres = ['chat.invitelinks', 'chat.invitelink.create', 'chat.invitelink.edit', 'chat.invitelink.revoke'];

  it('están declarados, cada uno tiene un solo brazo', () => {
    const fuente = readFileSync(new URL('./rpc.ts', import.meta.url), 'utf8');
    for (const name of nombres) {
      expect(WEB_METHODS, name).toContain(name);
      expect(fuente.split(`\n    case '${name}':`).length - 1, name).toBe(1);
    }
  });

  it('los cuatro pasan al puente con los parámetros que escribió la pantalla', async () => {
    const via: [string, Record<string, unknown>][] = [];
    const enlace = { webOperation: async (method: string, params: Record<string, unknown>) => { via.push([method, params]); return { ok: method }; } , age: () => ({ allowed: () => true }) } as never;
    for (const [index, name] of nombres.entries()) {
      expect(await handleRpc(enlace, name, { id: '100', n: index })).toEqual({ ok: name });
    }
    expect(via).toEqual(nombres.map((name, index) => [name, { id: '100', n: index }]));
  });

  // Sin sesión no hay cuenta que liste, ni creador al que fijar la página.
  it('piden sesión antes que nada', async () => {
    for (const name of nombres) {
      await expect(handleRpc(null, name, { id: '100' })).rejects.toMatchObject({ name: 'sin_sesion' });
    }
  });
});

/**
 * Ronda DB: la agenda y el correo de recuperación.
 *
 * **Qué faltaba.** `NativeBridge.java:579` atiende `contacts.add` y `contacts.remove` en el mismo brazo y
 * `NativeBridge.java:558-561` los cuatro verbos del correo. En la web `contacts.remove` existía pero escribía mal:
 * mandaba a `removeContacts` el id del chat que le pasó la pantalla (`App.tsx:768`), y TDLib pide el id de la persona,
 * así que la baja no quitaba a nadie. `contacts.add` y el correo no tenían brazo, con `RecoveryEmailSettings.tsx` ya
 * escrito esperando `password.email.*`.
 *
 * **Qué hace el despacho.** Nada de política: los cinco nombres viajan a `webOperation` tal cual los escribió la
 * interfaz —el `accountId` lo mira antes la propia capa rpc (`rpc.ts:99`) y la cuenta vuelve a mirarse dentro del
 * brazo, que es donde `AccountSafetyPolicy.java:10-12` decide la frase— porque quien resuelve el chat y lee el
 * estado de la contraseña es la sesión, no el navegador.
 */
describe('ronda DB · los cinco nombres de la agenda y del correo', () => {
  const nombres = ['contacts.add', 'password.email.set', 'password.email.check', 'password.email.resend', 'password.email.cancel'];

  it('están declarados, cada uno tiene un solo brazo', () => {
    const fuente = readFileSync(new URL('./rpc.ts', import.meta.url), 'utf8');
    for (const name of nombres) {
      expect(WEB_METHODS, name).toContain(name);
      expect(fuente.split(`\n    case '${name}':`).length - 1, name).toBe(1);
    }
  });

  it('los cinco pasan al puente con los parámetros que escribió la pantalla', async () => {
    const via: [string, Record<string, unknown>][] = [];
    const enlace = { webOperation: async (method: string, params: Record<string, unknown>) => { via.push([method, params]); return { ok: method }; } , age: () => ({ allowed: () => true }) } as never;
    for (const [index, name] of nombres.entries()) {
      expect(await handleRpc(enlace, name, { accountId: '9', id: '100', n: index })).toEqual({ ok: name });
    }
    expect(via).toEqual(nombres.map((name, index) => [name, { accountId: '9', id: '100', n: index }]));
  });

  it('piden sesión antes que nada', async () => {
    for (const name of nombres) {
      await expect(handleRpc(null, name, {})).rejects.toMatchObject({ name: 'sin_sesion' });
    }
  });

  it('la agenda no duplica nombres: los seis son distintos', () => {
    const agenda = WEB_METHODS.filter(name => name.startsWith('contacts.'));
    expect(new Set(agenda)).toEqual(new Set(['contacts.list', 'contacts.search', 'contacts.open', 'contacts.remove', 'contacts.add', 'contacts.import']));
    expect(agenda).toHaveLength(6);
  });
});

describe('ronda DD · el reintento y el quitado de un sin enviar salen por el puente', () => {
  const nombres = ['message.retry', 'message.unsent.delete'];

  it('están declarados y cada uno tiene un solo brazo', () => {
    const fuente = readFileSync(new URL('./rpc.ts', import.meta.url), 'utf8');
    for (const name of nombres) {
      expect(WEB_METHODS, name).toContain(name);
      expect(fuente.split(`\n    case '${name}':`).length - 1, name).toBe(1);
    }
  });

  it('pasan al puente con lo que escribió la pantalla, sin inventar nada', async () => {
    const via: [string, Record<string, unknown>][] = [];
    const enlace = { webOperation: async (method: string, params: Record<string, unknown>) => { via.push([method, params]); return true; } , age: () => ({ allowed: () => true }) } as never;
    for (const name of nombres) expect(await handleRpc(enlace, name, { id: '7', accountId: '9' })).toBe(true);
    expect(via).toEqual([['message.retry', { id: '7', accountId: '9' }], ['message.unsent.delete', { id: '7', accountId: '9' }]]);
  });

  it('sin sesión no hay escritura que intentar', async () => {
    for (const name of nombres) await expect(handleRpc(null, name, { id: '7' })).rejects.toMatchObject({ name: 'sin_sesion' });
  });
});

describe('ronda DE · el feed de canales sale por el puente', () => {
  it('está declarado y tiene un solo brazo', () => {
    const fuente = readFileSync(new URL('./rpc.ts', import.meta.url), 'utf8');
    expect(WEB_METHODS).toContain('feed.channels');
    expect(fuente.split("\n    case 'feed.channels':").length - 1).toBe(1);
  });

  it('pasa lo que pidió la pantalla, sin argumentos', async () => {
    const via: [string, Record<string, unknown>][] = [];
    const enlace = { webOperation: async (method: string, params: Record<string, unknown>) => { via.push([method, params]); return []; } , age: () => ({ allowed: () => true }) } as never;
    expect(await handleRpc(enlace, 'feed.channels', {})).toEqual([]);
    expect(via).toEqual([['feed.channels', {}]]);
  });

  it('sin sesión la lista no se puede leer', async () => {
    await expect(handleRpc(null, 'feed.channels', {})).rejects.toMatchObject({ name: 'sin_sesion' });
  });
});
