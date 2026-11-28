import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import {
  APPS_ACCOUNT_CHANGED, APPS_BOT_CHAT, APPS_BOT_UNAVAILABLE, APPS_NO_MAIN, APPS_NO_URL,
  BUILT_IN_APPS, BUILT_IN_FIELD, BUILT_IN_UNKNOWN, MENU_BOT_UNAVAILABLE, MENU_CHANGED, MENU_NO_APP,
  MENU_NO_LAUNCH, MENU_NOT_PRIVATE, botUsable, builtInApp, builtInAppsJson, hasMainWebApp, sideMenu,
  webAppParameters,
} from './web-builtapps';
import { executeWebOperation, type WebOperationContext } from './web-operations';

/**
 * La ronda DP porta la familia de Mini Apps: las cuatro órdenes del panel propio (`NativeBridge.java:512-515`) y el
 * botón del compositor (`:5587`). Las pantallas llevaban rondas escritas y colgadas de `native`/`platform ===
 * 'android'`, así que el hueco no era de diseño sino de cable: el puente web no tenía brazos.
 *
 * **Qué se prueba aquí.** Las seis identidades, comparadas carácter a carácter con las filas de `BuiltInApps.java`
 * y no con una lista copiada a ojo; la proyección de `json():24`, campo por campo y con su `builtIn`; las once
 * frases de negativa, cada una en la fila que las escribe; y sobre el brazo, que el orden de las guardas es el del
 * puente (`:1212` antes que `:1215`, `:1217` antes que `:1219`), que la conversación a cero de `getMainWebApp` no se
 * convierte en la conversación abierta, y que sin respuesta de Telegram no hay `openWebApp` con una dirección escrita
 * a mano por el visitante.
 *
 * Lo que Android hace y aquí no pasa está escrito en la cabecera de `web-builtapps.ts`: el contenedor
 * (`MiniAppLaunch`/`MiniAppActivity`), la exigencia de `DOCUMENT_START_SCRIPT` (`:1209`, `:5530`) y el consentimiento
 * recordado por cuenta y bot (`:5567`). Ninguna de las tres se finge: la primera se sustituye por el enlace que el
 * navegador abre, la segunda no tiene equivalente que negar y la tercera la pinta la pantalla en cada lanzamiento.
 */

const java = (nombre: string) => readFileSync(new URL(`../../../mobile/android/app/src/main/java/cc/webrom/wrgram/${nombre}`, import.meta.url), 'utf8');
const puente = java('NativeBridge.java').replace(/\r\n/g, '\n').split('\n');
const nativo = java('BuiltInApps.java').replace(/\r\n/g, '\n').split('\n');
const enlaces = java('TelegramLinks.java').replace(/\r\n/g, '\n').split('\n');

/** La aguja tiene que estar en la fila exacta que cita el comentario: ni una arriba ni una abajo. */
function linea(filas: string[], n: number, aguja: string) {
  expect((filas[n - 1] ?? ''), `fila ${n}: ${aguja}`).toContain(aguja);
}

describe('las seis apps propias, medidas sobre BuiltInApps.java', () => {
  it('cada identidad está en su fila del java, con su categoría en minúscula', () => {
    BUILT_IN_APPS.forEach((app, index) => {
      const fila = nativo[15 + index] ?? '';
      expect(fila, `BuiltInApps.java:${16 + index}`).toContain(`new App("${app.id}","${app.username}","${app.name}","${app.description}","${app.category}")`);
    });
    expect(BUILT_IN_APPS).toHaveLength(6);
    linea(nativo, 15, 'static final List<App> ALL=Collections.unmodifiableList(Arrays.asList(');
    linea(nativo, 21, 'new App("snake","Wrsnakebot"');
  });

  it('require:23 niega con su frase y el campo del puente mide veinte', () => {
    linea(nativo, 23, `"${BUILT_IN_UNKNOWN}"`);
    linea(nativo, 23, 'orElseThrow(()->new IllegalArgumentException');
    linea(puente, 513, `BridgePolicy.text(p,"app",${BUILT_IN_FIELD})`);
    linea(puente, 514, `BridgePolicy.text(p,"app",${BUILT_IN_FIELD})`);
    linea(puente, 515, `BridgePolicy.text(p,"app",${BUILT_IN_FIELD})`);
    expect(builtInApp('snake')?.username).toBe('Wrsnakebot');
    expect(builtInApp('Snake')).toBeUndefined();
    expect(builtInApp('')).toBeUndefined();
  });

  it('json:24 proyecta los cinco campos y la marca, en el orden en que los mete', () => {
    linea(nativo, 24, '.put("id",app.id).put("username",app.username).put("name",app.name).put("description",app.description).put("category",app.category).put("builtIn",true)');
    const filas = builtInAppsJson();
    expect(filas).toHaveLength(6);
    expect(filas.map(fila => Object.keys(fila))).toEqual(filas.map(() => ['id', 'username', 'name', 'description', 'category', 'builtIn']));
    expect(filas.every(fila => fila.builtIn === true)).toBe(true);
  });
});

describe('las once negativas, cada una sobre la fila que las escribe', () => {
  it('las cuatro de openApp', () => {
    linea(puente, 1212, `"${APPS_BOT_CHAT}"`);
    linea(puente, 1215, `"${APPS_BOT_UNAVAILABLE}"`);
    linea(puente, 1219, `"${APPS_NO_MAIN}"`);
    linea(puente, 1219, `"${APPS_NO_URL}"`);
    linea(puente, 513, `"${APPS_ACCOUNT_CHANGED}"`);
  });

  it('las cinco de openBotMenu', () => {
    linea(puente, 5528, `"${MENU_NOT_PRIVATE}"`);
    linea(puente, 5537, `"${MENU_BOT_UNAVAILABLE}"`);
    linea(puente, 5543, `"${MENU_NO_APP}"`);
    linea(puente, 5547, `"${MENU_CHANGED}"`);
    linea(puente, 5554, `"${MENU_NO_LAUNCH}"`);
    linea(puente, 5561, `"${MENU_NO_LAUNCH}"`);
  });

  it('lo que no viaja está citado por su nombre', () => {
    // El guion de Mini Apps no se puede abrir en un navegador: Android lo decide por la ausencia del script de
    // arranque del WebView, y aquí esa comprobación no existe ni puede existir.
    linea(puente, 1209, 'WebViewFeature.DOCUMENT_START_SCRIPT');
    linea(puente, 5530, 'WebViewFeature.DOCUMENT_START_SCRIPT');
    linea(puente, 5567, 'botMenuConsent.');
    linea(puente, 1223, 'MiniAppLaunch.put(session,title,url)');
    // Y `openBotMenu:5551` no lanza todo: lo que `TelegramLinks.normalize` reconoce se va por `openLinkOrTelegram`.
    linea(puente, 5551, 'TelegramLinks.normalize(menu.url) != null');
    linea(enlaces, 11, 'static String normalize(String raw)');
    linea(enlaces, 24, '"t.me".equals(host) || "telegram.me".equals(host)');
  });
});

describe('las guardas del puente, leídas de las mismas condiciones', () => {
  const bot = (extra: Record<string, unknown> = {}) => ({ _: 'user', id: '31', type: { _: 'userTypeBot' }, ...extra });

  it('un usuario que no es bot o está restringido no abre nada', () => {
    expect(botUsable(bot())).toBe(true);
    expect(botUsable({ _: 'user', id: '31', type: { _: 'userTypeHuman' } })).toBe(false);
    expect(botUsable(bot({ restriction_info: { restriction_reason: 'blocked in region' } }))).toBe(false);
    // `:1215` solo niega una razón no vacía: el objeto vacío sigue dejando abrir.
    expect(botUsable(bot({ restriction_info: { restriction_reason: '' } }))).toBe(true);
    expect(botUsable(undefined)).toBe(false);
  });

  it('la aplicación principal es un campo del usuario, no del chat', () => {
    expect(hasMainWebApp(bot({ type: { _: 'userTypeBot', has_main_web_app: true } }))).toBe(true);
    expect(hasMainWebApp(bot())).toBe(false);
    expect(hasMainWebApp({ _: 'user', id: '31', type: { _: 'userTypeHuman', has_main_web_app: true } })).toBe(false);
  });

  it('el botón del menú se lee del perfil completo y su dirección tiene que traer texto', () => {
    expect(sideMenu({ bot_info: { menu_button: { text: 'Jugar', url: ' https://webrom.cc/snake ' } } })).toEqual({ text: 'Jugar', url: 'https://webrom.cc/snake' });
    // `:5541`: `menu.url!=null && !menu.url.isBlank()` — un botón sin dirección no cuenta como Mini App.
    expect(sideMenu({ bot_info: { menu_button: { text: 'Jugar', url: '   ' } } })).toBeUndefined();
    expect(sideMenu({ bot_info: null })).toBeUndefined();
    expect(sideMenu(undefined)).toBeUndefined();
  });

  it('los parámetros de lanzamiento son los tres del puente', () => {
    for (const at of [1217, 1219, 5549]) {
      expect(((puente[at - 1] ?? '').replace(/,\s+/g, ',')), `fila ${at}`).toContain('new TdApi.WebAppOpenParameters(null,"WRGram",new TdApi.WebAppOpenModeFullSize())');
    }
    expect(webAppParameters()).toEqual({
      _: 'webAppOpenParameters', application_name: 'WRGram', mode: { _: 'webAppOpenModeFullSize' },
    });
  });
});

type Trama = { botChat?: unknown; chat?: unknown; user?: unknown; full?: unknown; main?: unknown; opened?: unknown };

function contexto(trama: Trama = {}, ventana = { active: '100', self: '9' }) {
  const invoke = vi.fn(async (query: Record<string, any>): Promise<Record<string, any>> => {
    if (query._ === 'searchPublicChat') return (trama.botChat ?? { _: 'chat', id: '300', type: { _: 'chatTypePrivate', user_id: '31' } }) as Record<string, any>;
    if (query._ === 'getChat') return (trama.chat ?? { _: 'chat', id: '100', type: { _: 'chatTypePrivate', user_id: '31' } }) as Record<string, any>;
    if (query._ === 'getUser') return (trama.user ?? { _: 'user', id: '31', type: { _: 'userTypeBot' } }) as Record<string, any>;
    if (query._ === 'getUserFullInfo') return (trama.full ?? { _: 'userFullInfo', bot_info: { menu_button: { text: 'Jugar', url: 'https://webrom.cc/snake' } } }) as Record<string, any>;
    if (query._ === 'getMainWebApp') return (trama.main ?? { _: 'webAppUrl', url: { _: 'webAppUrl', url: 'https://t.me/Wrsnakebot/app?startapp=x' } }) as Record<string, any>;
    if (query._ === 'openWebApp') return (trama.opened ?? { _: 'webAppUrl', url: { _: 'webAppUrl', url: 'https://webrom.cc/snake?tgWebAppData=x' } }) as Record<string, any>;
    return { _: 'ok' };
  });
  const context = {
    invoke, activeId: () => ventana.active, selfId: () => ventana.self,
    openChat: vi.fn(async () => undefined), closeChat: vi.fn(async () => undefined),
    refreshChat: vi.fn(async () => undefined), refreshHistory: vi.fn(async () => undefined),
  } as unknown as WebOperationContext;
  return { context, invoke, openChat: (context as any).openChat as ReturnType<typeof vi.fn>, ventana };
}

const pedir = (method: string, params: Record<string, unknown> = {}, trama: Trama = {}, ventana = { active: '100', self: '9' }) => {
  const bundle = contexto(trama, ventana);
  return { ...bundle, respuesta: () => executeWebOperation(bundle.context, method, params) as Promise<any> };
};
const llamada = (invoke: ReturnType<typeof vi.fn>, nombre: string) =>
  (invoke.mock.calls as [Record<string, any>][]).filter(([query]) => query._ === nombre).map(([query]) => query);

describe('apps.list y apps.profile, sobre las dos primeras filas del despacho', () => {
  it('la lista no llama a Telegram: es la firma del desarrollador', async () => {
    const { respuesta, invoke } = pedir('apps.list');
    await expect(respuesta()).resolves.toHaveLength(6);
    expect(invocate(invoke)).toBe(0);
  });

  it('la ficha busca el usuario escrito en la lista y responde su foto', async () => {
    const { respuesta, invoke } = pedir('apps.profile', { app: 'snake' }, {
      full: { _: 'userFullInfo' },
      botChat: { _: 'chat', id: '300', type: { _: 'chatTypePrivate', user_id: '31' }, photo: { small: { id: 44 }, big: { id: 45 }, minithumbnail: { data: '/9j/AA==' } } },
    });
    const ficha = await respuesta();
    expect(llamada(invoke, 'searchPublicChat')).toEqual([{ _: 'searchPublicChat', username: 'Wrsnakebot' }]);
    expect(ficha.id).toBe('300');
    expect(ficha.photo).toMatchObject({ kind: 'image' });
  });

  it('un identificador desconocido se niega antes de preguntar a Telegram', async () => {
    const { respuesta, invoke } = pedir('apps.profile', { app: 'noexiste' });
    await expect(respuesta()).rejects.toThrow(BUILT_IN_UNKNOWN);
    expect(invocate(invoke)).toBe(0);
  });

  it('la cuenta cambiada por el camino se niega con la frase de la fila 513', async () => {
    let leido = false;
    const bundle = pedir('apps.profile', { app: 'antiu' });
    const original = bundle.invoke.getMockImplementation()!;
    bundle.invoke.mockImplementation(async (query: Record<string, any>) => {
      if (query._ === 'searchPublicChat') { leido = true; return { _: 'chat', id: '300', type: { _: 'chatTypePrivate', user_id: '31' } }; }
      return await original(query);
    });
    (bundle.context as any).selfId = () => (leido ? '10' : '9');
    await expect(executeWebOperation(bundle.context, 'apps.profile', { app: 'antiu' })).rejects.toThrow(APPS_ACCOUNT_CHANGED);
  });
});

describe('apps.chat y apps.open, medidas sobre openApp', () => {
  it('la conversación se abre con el chat que Telegram devolvió, no con el que pidió la pantalla', async () => {
    const { respuesta, openChat, invoke } = pedir('apps.chat', { app: 'shorten', id: '999' });
    await expect(respuesta()).resolves.toBe(true);
    expect(openChat).toHaveBeenCalledWith('300');
    expect(llamada(invoke, 'getUser')).toEqual([{ _: 'getUser', user_id: '31' }]);
  });

  it('un chat que no es privado niega la app: `:1212` antes que `:1215`', async () => {
    const { respuesta, invoke } = pedir('apps.open', { app: 'snake' }, {
      botChat: { _: 'chat', id: '300', type: { _: 'chatTypeBasicGroup', basic_group_id: '7' } },
    });
    await expect(respuesta()).rejects.toThrow(APPS_BOT_CHAT);
    expect(llamada(invoke, 'getUser')).toEqual([]);
  });

  it('un bot restringido no abre ni conversación', async () => {
    const { respuesta } = pedir('apps.chat', { app: 'antiu' }, {
      user: { _: 'user', id: '31', type: { _: 'userTypeBot' }, restriction_info: { restriction_reason: 'región' } },
    });
    await expect(respuesta()).rejects.toThrow(APPS_BOT_UNAVAILABLE);
  });

  it('la aplicación principal se pide con la conversación a cero (`:1217`)', async () => {
    const { respuesta, invoke } = pedir('apps.open', { app: 'snake' }, {
      user: { _: 'user', id: '31', type: { _: 'userTypeBot', has_main_web_app: true } },
    });
    await expect(respuesta()).resolves.toEqual({ action: 'link', url: 'https://t.me/Wrsnakebot/app?startapp=x' });
    expect(llamada(invoke, 'getMainWebApp')).toEqual([{
      _: 'getMainWebApp', chat_id: 0, bot_user_id: '31', start_parameter: '', parameters: webAppParameters(),
    }]);
    // Con aplicación principal no se lee el perfil público: el puente tampoco lo consulta en esa rama.
    expect(llamada(invoke, 'getUserFullInfo')).toEqual([]);
    expect(llamada(invoke, 'openWebApp')).toEqual([]);
  });

  it('sin aplicación principal se baja al botón del menú (`:1219`) y su dirección entra en openWebApp', async () => {
    const { respuesta, invoke } = pedir('apps.open', { app: 'compressor' });
    await expect(respuesta()).resolves.toEqual({ action: 'link', url: 'https://webrom.cc/snake?tgWebAppData=x' });
    expect(llamada(invoke, 'openWebApp')).toEqual([{
      _: 'openWebApp', chat_id: '300', bot_user_id: '31', url: 'https://webrom.cc/snake', parameters: webAppParameters(),
    }]);
  });

  it('un bot sin menú publicado se niega con la frase larga de la fila 1219', async () => {
    const { respuesta, invoke } = pedir('apps.open', { app: 'downloads' }, { full: { _: 'userFullInfo', bot_info: null } });
    await expect(respuesta()).rejects.toThrow(APPS_NO_MAIN);
    expect(llamada(invoke, 'openWebApp')).toEqual([]);
  });

  it('Telegram sin dirección no abre una pestaña', async () => {
    const { respuesta } = pedir('apps.open', { app: 'snake' }, {
      user: { _: 'user', id: '31', type: { _: 'userTypeBot', has_main_web_app: true } },
      main: { _: 'webAppUrl' },
    });
    await expect(respuesta()).rejects.toThrow(APPS_NO_URL);
  });

  it('la dirección no la pone el visitante: `apps.open` no lee ninguna `url` de sus parámetros', async () => {
    const { respuesta, invoke } = pedir('apps.open', { app: 'snake', url: 'https://malicioso.example' }, { full: { _: 'userFullInfo', bot_info: null } });
    await expect(respuesta()).rejects.toThrow(APPS_NO_MAIN);
    expect(JSON.stringify(llamada(invoke, 'openWebApp'))).not.toContain('malicioso');
  });
});

describe('bot.menu.open, medido sobre openBotMenu', () => {
  it('el botón solo funciona en el chat privado del bot abierto (`:5527`)', async () => {
    const fuera = pedir('bot.menu.open', { id: '777' });
    await expect(fuera.respuesta()).rejects.toThrow(MENU_NOT_PRIVATE);
    // `:5527` corta antes de leer al bot: solo se miró la conversación que la pantalla traía.
    expect(llamada(fuera.invoke, 'getUser')).toEqual([]);

    const grupo = pedir('bot.menu.open', { id: '100' }, { chat: { _: 'chat', id: '100', type: { _: 'chatTypeSupergroup', supergroup_id: '5' } } });
    await expect(grupo.respuesta()).rejects.toThrow(MENU_NOT_PRIVATE);
  });

  it('con menú publicado se lanza por openWebApp con la conversación abierta', async () => {
    const { respuesta, invoke } = pedir('bot.menu.open', { id: '100' });
    await expect(respuesta()).resolves.toEqual({ action: 'link', url: 'https://webrom.cc/snake?tgWebAppData=x' });
    expect(llamada(invoke, 'openWebApp')).toEqual([{
      _: 'openWebApp', chat_id: '100', bot_user_id: '31', url: 'https://webrom.cc/snake', parameters: webAppParameters(),
    }]);
  });

  it('sin menú pero con aplicación principal se pide la principal con el chat delante (`:5559`)', async () => {
    const { respuesta, invoke } = pedir('bot.menu.open', { id: '100' }, {
      user: { _: 'user', id: '31', type: { _: 'userTypeBot', has_main_web_app: true } },
      full: { _: 'userFullInfo', bot_info: { menu_button: { text: '', url: '' } } },
    });
    await expect(respuesta()).resolves.toMatchObject({ action: 'link' });
    expect(llamada(invoke, 'getMainWebApp')).toEqual([{
      _: 'getMainWebApp', chat_id: '100', bot_user_id: '31', start_parameter: '', parameters: webAppParameters(),
    }]);
  });

  it('un bot que ya no publica nada se niega con la frase de la fila 5543', async () => {
    const { respuesta, invoke } = pedir('bot.menu.open', { id: '100' }, { full: { _: 'userFullInfo', bot_info: null } });
    await expect(respuesta()).rejects.toThrow(MENU_NO_APP);
    expect(llamada(invoke, 'openWebApp')).toEqual([]);
  });

  it('la cuenta cambiada mientras se leía niega el lanzamiento (`:5547`)', async () => {
    const bundle = pedir('bot.menu.open', { id: '100' });
    const original = bundle.invoke.getMockImplementation()!;
    bundle.invoke.mockImplementation(async (query: Record<string, any>) => {
      if (query._ === 'getUserFullInfo') (bundle.context as any).selfId = () => '10';
      return await original(query);
    });
    await expect(executeWebOperation(bundle.context, 'bot.menu.open', { id: '100' })).rejects.toThrow(MENU_CHANGED);
    expect(llamada(bundle.invoke, 'openWebApp')).toEqual([]);
  });

  it('una conversación cambiada después del permiso niega el lanzamiento (`:5553`)', async () => {
    const bundle = pedir('bot.menu.open', { id: '100' });
    const original = bundle.invoke.getMockImplementation()!;
    bundle.invoke.mockImplementation(async (query: Record<string, any>) => {
      if (query._ === 'openWebApp') { (bundle.context as any).activeId = () => '200'; }
      return await original(query);
    });
    await expect(executeWebOperation(bundle.context, 'bot.menu.open', { id: '100' })).rejects.toThrow(MENU_NO_LAUNCH);
  });
});

function invocate(invoke: ReturnType<typeof vi.fn>) {
  return (invoke.mock.calls as unknown[][]).length;
}
