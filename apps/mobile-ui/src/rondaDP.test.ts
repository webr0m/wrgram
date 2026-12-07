import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DESKTOP_AVAILABLE, DESKTOP_PENDING } from './desktopScope';
import { indice as indiceDe } from './agujas';

/**
 * Ronda DP: la familia de Mini Apps deja de ser un nombre sin brazo.
 *
 * **Qué faltaba.** Las cinco órdenes estaban escritas en el puente de Android —`apps.list`, `apps.profile`,
 * `apps.open` y `apps.chat` en `NativeBridge.java:512-515`, y `bot.menu.open` en `:5587`—, y las dos pantallas que
 * las piden también: el panel de complementos dibuja la lista desde la ronda S y el compositor del bot ofrece el
 * botón desde la CC. Lo que no existía era el despacho: desde el navegador la lista salía del andamio y el botón no
 * abría nada, porque el gateway contestaba «no tiene integración web».
 *
 * **Qué se prueba aquí.** Que los cinco nombres salen de sus cinco líneas del puente y caen sobre su brazo del
 * despacho —el bloque rotulado `Ronda DP`, buscado por su rótulo y no por un número que la ronda siguiente desplaza—;
 * que las seis identidades de la lista son las de
 * `BuiltInApps.java:16-21` con sus cinco campos y su marca `builtIn` de `json():24`, en ese orden; que las once
 * negativas que responde el gateway son las frases del archivo de Android letra por letra, cada una sobre la fila
 * que la escribe; y que el orden de guardas del brazo es el del puente: identidad, chat privado, bot usable,
 * cuenta, y solo después la pregunta a Telegram. Se miden también las dos cosas que el puente hace con su propio
 * contenedor y que aquí no se fingan —el aislamiento de WebView (`:1209`, `:5530`) y el `MiniAppActivity` con su
 * `launchId` (`:1223`, `:5556`)—, el consentimiento que en Android se recuerda por cuenta y bot (`:5567`) y que la
 * web repite en cada lanzamiento, y que ninguna dirección entra por lo que dice el visitante.
 */

const rows = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const text = (path: string) => rows(path).join('\n');
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const puente = rows(`${javaDir}NativeBridge.java`);
const fichas = rows(`${javaDir}BuiltInApps.java`);
const permitido = rows(`${javaDir}BridgePolicy.java`);
const enlaces = rows(`${javaDir}TelegramLinks.java`);
const modulo = rows('../../api/src/telegram/web-builtapps.ts');
const brazos = rows('../../api/src/telegram/web-operations.ts');
const agenda = rows('../../api/src/telegram/rpc.ts');
const borde = rows('../../edge/src/index.ts');
const andamio = rows('./preview.ts');
const contrato = rows('./contract.ts');
const compositor = rows('./BotComposer.tsx');
const paneles = rows('./BetaPanels.tsx');
const aplicacion = rows('./App.tsx');
const alcance = text('./desktopScope.ts');
const criba = text('../../../scripts/check-web-parity.mjs');

/** Leo la línea citada, para que un número suelto no valga como prueba. */
function linea(filas: string[], at: number, aguja: string): string {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  if (fila === undefined) throw new Error(`Falta la línea ${at}`);
  expect(fila, `línea ${at}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}

/** La frase que el módulo de la ronda declara bajo ese nombre, leída de su propia fila. */
function frase(nombre: string): string {
  const fila = modulo.find(item => item.includes(`export const ${nombre} =`));
  const valor = / = '(.*)';/.exec(fila ?? '')?.[1];
  if (!valor) throw new Error(`${nombre} no tiene frase en web-builtapps.ts`);
  return valor;
}

/** Las filas que son código: lo que la capa ejecuta, no lo que explica sobre lo que Android sí hace. */
function programa(filas: string[]): string {
  return filas.filter(fila => !/^\s*(\/\/|\*|\/\*|--)/.test(fila)).join('\n');
}

// El bloque de la ronda se busca por su rótulo: cada ronda que inserta encima mueve sus filas, y un número copiado
// en este archivo dejaría de señalar el brazo mientras el brazo siguiera funcionando.
const DP = brazos.findIndex(fila => fila.includes('── Ronda DP ·'));
const DP_FIN = brazos.findIndex((fila, at) => at > DP && fila.trimStart().startsWith('default: throw new TelegramGatewayError'));
if (DP < 0 || DP_FIN < 0) throw new Error('el despacho no tiene su bloque de la ronda DP');
/** La fila de un brazo que solo existe una vez dentro del bloque, o no existe: ni dos sitios ni ninguno. */
function brazo(agujas: string): number {
  const buscado = agujas.trim();
  const golpe = brazos.slice(DP, DP_FIN).map((fila, at) => (fila.trim() === buscado ? DP + at + 1 : 0)).filter(Boolean);
  if (golpe.length !== 1) throw new Error(`«${buscado}» aparece ${golpe.length} veces en el bloque DP`);
  return golpe[0];
}
/** Del `case` de un brazo hasta la víspera del que no es de la lista, sin las filas que solo explican. */
function rama(...nombres: string[]): string {
  const es = (fila: string) => nombres.some(nombre => fila.trim().startsWith(`case '${nombre}'`));
  const inicio = brazos.findIndex((fila, at) => at >= DP && at < DP_FIN && es(fila));
  if (inicio < 0) throw new Error(`el bloque DP no tiene brazo para ${nombres.join('/')}`);
  const siguiente = brazos.findIndex((fila, at) => at > inicio && /^ {4}(case |default:)/.test(fila) && !es(fila));
  return programa(brazos.slice(inicio, siguiente < 0 ? DP_FIN : siguiente));
}

const NOMBRES = ['apps.list', 'apps.profile', 'apps.chat', 'apps.open', 'bot.menu.open'];
const ABIERTOS = programa(brazos.slice(DP, DP_FIN));
const IDENTIDADES = [
  ['groupbutler', 'GroupButlerEsp_bot', 'Group Butler Español', 'Administración de grupos.', 'grupos'],
  ['antiu', 'antiubot', 'AntiU', 'Control de grupos contra bots y usuarios automatizados.', 'grupos'],
  ['compressor', 'anycompressorbot', 'Any Compressor', 'Compresión de archivos en distintos formatos.', 'archivos'],
  ['shorten', 'WRShorten_bot', 'WR Shorten', 'Acortador de URLs.', 'enlaces'],
  ['downloads', 'mutidlprobot', 'MultiDL Pro', 'Descargas de archivos y medios con autorización del titular.', 'archivos'],
  ['snake', 'Wrsnakebot', 'WR Snake', 'Juego Snake mediante Mini App.', 'juegos'],
] as const;

describe('las cinco órdenes tienen su línea en el puente y su brazo en la web', () => {
  it('las cuatro de arriba salen cada una de su case', () => {
    linea(puente, 512, 'case "apps.list":a.ok(BuiltInApps.json());break;');
    linea(puente, 513, 'case "apps.profile":{requireAccount();BuiltInApps.App app=BuiltInApps.require(BridgePolicy.text(p,"app",20))');
    linea(puente, 514, 'case "apps.open":openApp(BridgePolicy.text(p,"app",20),true,a);break;');
    linea(puente, 515, 'case "apps.chat":openApp(BridgePolicy.text(p,"app",20),false,a);break;');
    linea(brazos, brazo("case 'apps.list': return builtInAppsJson();"), "case 'apps.list'");
    linea(brazos, brazo("case 'apps.profile': {"), "case 'apps.profile'");
    linea(brazos, brazo("case 'apps.chat':"), "case 'apps.chat'");
    linea(brazos, brazo("case 'apps.open': {"), "case 'apps.open'");
  });
  it('la del menú del bot sale del bloque del panel', () => {
    linea(puente, 5587, 'case "bot.menu.open":');
    linea(puente, 5525, 'private void openBotMenu(JSONObject params, Answer answer) {');
    linea(brazos, brazo("case 'bot.menu.open': {"), "case 'bot.menu.open'");
    // El blanco del puente es el chat que el panel tiene delante (`:5526`), no el que manda la pantalla.
    linea(brazos, brazo('const target = panelChat(context, params);'), 'panelChat');
  });
  it('la agenda los conoce, el borde los cuenta y la criba los ve por su cuenta', () => {
    for (const nombre of NOMBRES) linea(agenda, 491 + NOMBRES.indexOf(nombre) + 1, `case '${nombre}': return session.webOperation(method, params);`);
    const lista = (/export const WEB_METHODS = \[([\s\S]*?)\] as const;/.exec(agenda.join('\n'))?.[1] ?? '')
      .split(',').map(item => item.trim().replace(/^'|'$/g, '')).filter(Boolean);
    for (const nombre of NOMBRES) expect(lista, nombre).toContain(nombre);
    expect(new Set(lista).size).toBe(lista.length);
    linea(borde, 117, `const TG_METODOS = ${lista.length};`);
    // La criba solo ve un `case 'x':` si empieza la línea: las etiquetas compartidas se quedan sin brazo a sus ojos.
    for (const nombre of NOMBRES) {
      expect(brazos.some(fila => fila.trimStart().startsWith(`case '${nombre}':`)), nombre).toBe(true);
    }
    expect(criba, 'la criba lee el contador del borde').toContain('TG_METODOS');
  });
});

describe('las seis identidades, medidas sobre BuiltInApps.java', () => {
  it('la lista está cerrada a seis y nadie la alarga desde fuera', () => {
    linea(fichas, 15, 'static final List<App> ALL=Collections.unmodifiableList(Arrays.asList(');
    linea(fichas, 24, '));');
    expect(modulo.filter(fila => /^\{ id: '/.test(fila.trim()))).toHaveLength(6);
    expect(ABIERTOS).not.toContain('params.apps');
  });
  it('cada campo, en la posición y el orden en que los escribe Java', () => {
    IDENTIDADES.forEach((app, index) => {
      const java = linea(fichas, 16 + index, `new App("${app[0]}","${app[1]}","${app[2]}","${app[3]}","${app[4]}")`);
      expect(java).not.toContain('token');
      const ts = linea(modulo, 34 + index, `{ id: '${app[0]}', username: '${app[1]}', name: '${app[2]}', description: '${app[3]}', category: '${app[4]}' }`);
      expect(ts).not.toContain('url');
    });
  });
  it('la marca `builtIn` es de la proyección, no de la lista', () => {
    linea(fichas, 24, 'items.put(new JSONObject().put("id",app.id).put("username",app.username).put("name",app.name).put("description",app.description).put("category",app.category).put("builtIn",true))');
    linea(modulo, 76, '{ id: app.id, username: app.username, name: app.name, description: app.description, category: app.category, builtIn: true }');
    expect(modulo.slice(33, 40).join('\n')).not.toContain('builtIn');
  });
  it('el techo del identificador es el del puente, y vacío también se niega', () => {
    linea(puente, 515, 'BridgePolicy.text(p,"app",20)');
    linea(puente, 515, 'BridgePolicy.text(p,"app",20)');
    linea(puente, 515, 'BridgePolicy.text(p,"app",20)');
    // `BridgePolicy.java:61` mide la longitud y deja pasar la cadena vacía: el que la rechaza es `require`, y aquí
    // hace lo mismo `text(..., true)` + `builtInApp`, que cae en la misma frase de `:23`.
    linea(permitido, 61, 'if(!(value instanceof String)||((String)value).length()>maximum)throw new IllegalArgumentException("Invalid text")');
    linea(brazos, 220, 'if (typeof value !== \'string\' || value.length > maximum || (!empty && !value.trim())) invalid();');
    // La identidad se comprueba igual en las dos ramas que la reciben: la ficha y la apertura.
    expect(ABIERTOS.match(/const app = builtInApp\(text\(params\.app, BUILT_IN_FIELD, true\)\);/g)).toHaveLength(2);
    expect(ABIERTOS.match(/if \(!app\) invalid\(BUILT_IN_UNKNOWN\);/g)).toHaveLength(2);
    linea(modulo, 27, 'export const BUILT_IN_FIELD = 20;');
    linea(modulo, 22, 'almacenamiento que el api no tiene');
    linea(modulo, 43, "export const BUILT_IN_UNKNOWN = 'Unknown built-in app';");
    expect(frase('BUILT_IN_UNKNOWN')).toBe('Unknown built-in app');
  });
  it('la cabecera del módulo dice de dónde sale cada cosa', () => {
    linea(fichas, 9, 'Owner-supplied identities. No bot tokens, guessed domains, payments or auto-enrolment.');
    const cabecera = modulo.slice(2, 25).join('\n');
    for (const aguja of ['BuiltInApps.java', 'NativeBridge.java:512-515', ':5587', ':16-21', 'json():24', 'require:23', 'Lo que **no** viaja es el contenedor', 'botMenuConsent.<cuenta>.<bot>']) {
      expect(cabecera, aguja).toContain(aguja);
    }
    linea(fichas, 15, 'static final List<App> ALL=Collections.unmodifiableList(Arrays.asList(');
    linea(fichas, 24, '));');
    linea(fichas, 23, `new IllegalArgumentException("${frase('BUILT_IN_UNKNOWN')}")`);
  });
});

describe('las once negativas, cada una sobre la fila del puente que la escribe', () => {
  it('las cinco de la lista y el perfil', () => {
    linea(puente, 1212, `"${frase('APPS_BOT_CHAT')}"`);
    linea(puente, 1215, `"${frase('APPS_BOT_UNAVAILABLE')}"`);
    linea(puente, 513, `"${frase('APPS_ACCOUNT_CHANGED')}"`);
    linea(puente, 1219, `"${frase('APPS_NO_MAIN')}"`);
    linea(puente, 1219, `"${frase('APPS_NO_URL')}"`);
  });
  it('las seis del menú del bot', () => {
    linea(puente, 5528, `"${frase('MENU_NOT_PRIVATE')}"`);
    linea(puente, 5537, `"${frase('MENU_BOT_UNAVAILABLE')}"`);
    linea(puente, 5543, `"${frase('MENU_NO_APP')}"`);
    linea(puente, 5547, `"${frase('MENU_CHANGED')}"`);
    linea(puente, 5554, `"${frase('MENU_NO_LAUNCH')}"`);
    linea(puente, 5561, `"${frase('MENU_NO_LAUNCH')}"`);
  });
  it('el aviso es la frase del puente, letra por letra', () => {
    linea(puente, 5569, 'Dialogs.builder(activity).setTitle("Abrir " + chat.title)');
    linea(puente, 5570, 'setMessage("Telegram compartirá tu identificador, nombre y datos públicos con la Mini App de este bot.")');
    linea(compositor, 11, `export const MINI_APP_CONSENT = 'Telegram compartirá tu identificador, nombre y datos públicos con la Mini App de este bot.';`);
    const exportada = /= '(.*)';/.exec(linea(compositor, 11, 'export const MINI_APP_CONSENT'))?.[1];
    expect(exportada).toBe(/setMessage\("([^"]*)"\)/.exec(puente[5570] ?? '')?.[1]);
    expect(paneles.join('\n')).not.toContain('Telegram compartirá tu identificador');
  });
  it('el brazo cita la constante y no copia la frase', () => {
    const frases = ['APPS_BOT_CHAT', 'APPS_BOT_UNAVAILABLE', 'APPS_NO_MAIN', 'APPS_NO_URL', 'APPS_ACCOUNT_CHANGED',
      'MENU_NOT_PRIVATE', 'MENU_BOT_UNAVAILABLE', 'MENU_NO_APP', 'MENU_CHANGED', 'MENU_NO_LAUNCH', 'BUILT_IN_UNKNOWN'];
    for (const nombre of frases) {
      expect(ABIERTOS, nombre).toContain(`invalid(${nombre})`);
      expect(ABIERTOS, nombre).not.toContain(`'${frase(nombre)}'`);
      expect(brazos.slice(55, 66).join('\n'), `${nombre} importado`).toContain(nombre);
    }
  });
});

describe('lo que no viaja está negado por su nombre', () => {
  it('el aislamiento es del contenedor de Android, no de esta capa', () => {
    linea(puente, 1209, 'if(miniApp&&!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT))');
    linea(puente, 5530, 'if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {');
    const todo = [modulo, brazos, andamio, compositor, paneles].map(filas => programa(filas)).join('\n');
    expect(todo).not.toContain('WebViewFeature');
    expect(todo).not.toContain('DOCUMENT_START_SCRIPT');
    expect(todo).not.toContain('Actualiza Android System WebView');
    // Y sí está escrito, en la cabecera del módulo y en la fila del puente, que el aislamiento no viaja.
    expect(modulo.join('\n')).toContain('Lo que **no** viaja es el contenedor');
  });
  it('no hay actividad nativa ni `launchId` que fingir', () => {
    linea(puente, 1223, 'private void launchMiniApp(String title,String url,Answer answer){');
    linea(puente, 5556, 'launchBotMenu(chat.title, result.url.url, botId, result.launchId, answer);');
    expect(ABIERTOS).not.toContain('launchId');
    expect(ABIERTOS).not.toContain('launchMiniApp');
    expect(text('./contract.ts')).toContain("export interface MiniAppLaunch { action:'link'; url:string }");
    linea(contrato, 218, "export interface MiniAppLaunch { action:'link'; url:string }");
  });
  it('el consentimiento no se guarda: la pantalla lo repite', () => {
    linea(puente, 5567, 'String consent = "botMenuConsent." + session.selfId + "." + botId;');
    const ui = [compositor, paneles, aplicacion].map(filas => programa(filas)).join('\n');
    expect(ui).not.toContain('botMenuConsent');
    expect(programa(modulo)).not.toContain('botMenuConsent');
    // El aviso de `:5569-5570` vive en la pantalla, que es donde puede repetirse sin un almacenamiento por cuenta.
    expect(ui).not.toMatch(/localStorage|sessionStorage|indexedDB/);
    linea(compositor, 93, "if(state.platform==='web')confirm(`Abrir ${chat?.title??'Mini App'}`,MINI_APP_CONSENT,'Abrir Mini App'");
  });
  it('ninguna dirección la pone el visitante', () => {
    expect(ABIERTOS).not.toContain('params.url');
    expect(ABIERTOS).not.toContain('params.link');
    // Android normaliza antes de decidir si la URL es un enlace de Telegram (`TelegramLinks.java:11`); aquí la
    // dirección la escribe TDLib en su respuesta, así que no hay enlace que normalizar.
    linea(puente, 5551, 'if (TelegramLinks.normalize(menu.url) != null) { openLinkOrTelegram(menu.url, answer); return; }');
    linea(enlaces, 11, 'static String normalize(String raw)');
    expect(ABIERTOS).not.toContain('normalize');
  });
});

describe('las guardas del brazo, en el orden del puente', () => {
  it('identidad, chat privado, bot usable y cuenta, antes de preguntar a Telegram', () => {
    const abierta = rama('apps.chat', 'apps.open');
    const posiciones = ['builtInApp(', "chat.type?._ !== 'chatTypePrivate'", 'botUsable(user)', 'context.selfId() !== account']
      .map(fragmento => abierta.indexOf(fragmento));
    expect(posiciones.every(item => item >= 0)).toBe(true);
    expect(posiciones).toEqual([...posiciones].sort((a, b) => a - b));
    expect(abierta).toContain("if (chat.type?._ !== 'chatTypePrivate') invalid(APPS_BOT_CHAT);");
    expect(abierta).toContain('if (!botUsable(user)) invalid(APPS_BOT_UNAVAILABLE);');
    expect(abierta).toContain('if (context.selfId() !== account) invalid(APPS_ACCOUNT_CHANGED);');
    // La misma guarda de cuenta, antes de la ficha pública: `:513` la escribe en las dos ramas que leen `app`.
    expect(rama('apps.profile')).toContain('if (context.selfId() !== account) invalid(APPS_ACCOUNT_CHANGED);');
  });
  it('abrir el chat no lanza nada, y se responde antes de la pregunta', () => {
    linea(puente, 1216, 'if(!miniApp){session.open(chat.id);answer.ok(true);return;}');
    const abierta = rama('apps.chat', 'apps.open');
    expect(abierta).toContain("if (method === 'apps.chat') { await context.openChat(id(String(chat.id))); return true; }");
    // El corte está antes de la pregunta: nada de `getMainWebApp` hasta después de responder el `apps.chat`.
    expect(abierta.slice(0, indiceDe(abierta, "if (method === 'apps.chat')", 0, 'cierre'))).not.toContain('getMainWebApp');
  });
  it('la aplicación principal se pide con chat cero y el botón, con el chat encontrado', () => {
    linea(puente, 1217, 'new TdApi.GetMainWebApp(0,bot,"",new TdApi.WebAppOpenParameters(null,"WRGram"');
    linea(puente, 1219, 'perform(new TdApi.OpenWebApp(chat.id,bot,menu.url,null,null,parameters)');
    const abierta = rama('apps.open');
    expect(abierta).toContain("const main = await invoke({ _: 'getMainWebApp', chat_id: 0, bot_user_id: bot, start_parameter: '', parameters });");
    expect(abierta).toContain("const opened = await invoke({ _: 'openWebApp', chat_id: id(String(chat.id)), bot_user_id: bot, url: menu.url, parameters });");
  });
  it('el menú releé la cuenta y la conversación después de leer el perfil', () => {
    linea(puente, 5546, 'if (!currentAccount() || answer.owner != session.selfId || session.activeChat != chat.id) {');
    linea(puente, 5553, 'if (session.activeChat != chat.id || result.url == null || result.url.url == null) {');
    const menu = rama('bot.menu.open');
    expect(menu).toContain("if (target !== context.activeId() || chat.type?._ !== 'chatTypePrivate') invalid(MENU_NOT_PRIVATE);");
    expect(menu).toContain("if (!menu && !hasMainWebApp(user)) invalid(MENU_NO_APP);");
    expect(menu).toContain('if (context.selfId() !== account || context.activeId() !== target) invalid(MENU_CHANGED);');
    // Y la respuesta, otra vez contra el mismo blanco: `:5553` y `:5559` comprueban `session.activeChat`.
    expect(menu.indexOf('invalid(MENU_CHANGED)')).toBeLessThan(menu.indexOf("_: 'openWebApp'"));
    expect(menu.slice(indiceDe(menu, "_: 'openWebApp'"))).toContain('context.activeId() !== target');
  });
  it('el botón del menú se lee del perfil completo, no del teclado del compositor', () => {
    linea(puente, 5540, 'TdApi.BotMenuButton menu = full.botInfo == null ? null : full.botInfo.menuButton;');
    linea(modulo, 96, "const menu = full?.bot_info?.menu_button;");
    linea(modulo, 97, "const url = typeof menu?.url === 'string' ? menu.url.trim() : '';");
    expect(linea(modulo, 95, 'export function sideMenu(')).not.toContain('menuButton(');
  });
  it('los parámetros de apertura llevan el nombre de la app, como en los dos sitios', () => {
    linea(puente, 5549, 'TdApi.WebAppOpenParameters options = new TdApi.WebAppOpenParameters(null, "WRGram", new TdApi.WebAppOpenModeFullSize());');
    linea(modulo, 115, "{ _: 'webAppOpenParameters', application_name: 'WRGram', mode: { _: 'webAppOpenModeFullSize' } }");
    expect(ABIERTOS).toContain('webAppParameters()');
  });
});

describe('la pantalla dejó de pedir Android para abrir una Mini App', () => {
  it('el panel de complementos pregunta al gateway y abre con el navegador', () => {
    expect(paneles.join('\n')).not.toContain("if (!native) return");
    linea(paneles, 21, "if(!state.ready)return;");
    linea(paneles, 21, "void request<BuiltInAppCard>('apps.profile',{app:item.id})");
    linea(paneles, 18, 'openUrl(url:string):void');
    linea(paneles, 22, "const answer=await request<Partial<MiniAppLaunch>>(chat?'apps.chat':'apps.open',{app:app.id})");
    linea(paneles, 22, "if(!chat&&answer?.action==='link'&&answer.url)openUrl(answer.url);");
  });
  it('el compositor pinta el botón con comandos o sin ellos', () => {
    expect(compositor.join('\n')).toContain('<ComposerBotControls commands={info.commands.length>0}');
    expect(compositor.join('\n')).toContain("menu={info.menu?(info.menu.text||'Abrir Mini App'):undefined}");
    expect(compositor.slice(105, 115).join('\n')).not.toContain("state.platform==='android'");
    expect(compositor.slice(105, 115).join('\n')).not.toContain('native&&');
  });
  it('el botón del compositor pide el aviso, lanza y suelta la dirección', () => {
    linea(compositor, 80, "const answer=await request<Partial<MiniAppLaunch>>('bot.menu.open',{id:state.active})");
    linea(compositor, 82, "if(answer?.action==='link'&&answer.url)openUrl(answer.url);");
    linea(compositor, 93, 'MINI_APP_CONSENT');
    expect(compositor.slice(88, 95).join('\n')).toContain('else void launchApp();');
  });
  it('la aplicación entrega el aviso y el enlace a las dos pantallas', () => {
    linea(aplicacion, 161, "confirm:(title,body,label,action)=>confirm(title,body,label,action),openUrl:url=>openUrl(url)");
    linea(aplicacion, 1300, 'openBot={newChat} openUrl={openUrl}/>');
  });
  it('el contrato trae las tres formas nuevas', () => {
    linea(contrato, 214, "export interface BuiltInApp { id:string; username:string; name:string; description:string; category:string; builtIn:boolean }");
    linea(contrato, 216, "export interface BuiltInAppCard { id:string; title:string; photo?:Media }");
    linea(contrato, 218, "export interface MiniAppLaunch { action:'link'; url:string }");
    linea(contrato, 213, 'BuiltInApps.java:16-21');
  });
});

describe('el andamio modela las cinco, delante de la puerta de escritorio', () => {
  it('la puerta va primero: Windows no tiene contenedor donde lanzar nada', () => {
    linea(andamio, 1855, "if (state.platform === 'desktop') { const gap = desktopGapRefusal(method); if (gap) throw new Error(gap); }");
    for (const nombre of NOMBRES) {
      const at = 1859 + NOMBRES.indexOf(nombre);
      expect(andamio[at - 1], nombre).toContain(`if (method === '${nombre}')`);
      expect(at).toBeGreaterThan(1855);
    }
    expect(andamio.slice(1847, 1858).join('\n')).not.toContain("'bot.menu.open'");
  });
  it('las seis identidades del andamio son las de Java, con su orden', () => {
    IDENTIDADES.forEach((app, index) => {
      linea(andamio, 3743 + index, `{ id: '${app[0]}', username: '${app[1]}', name: '${app[2]}', description: '${app[3]}', category: '${app[4]}' }`);
    });
    linea(andamio, 3742, 'const MINI_APPS = [');
    linea(andamio, 3749, '] as const;');
  });
  it('el andamio niega con las frases de la capa, no con las suyas', () => {
    linea(andamio, 3754, "if (!app) throw new Error('Unknown built-in app');");
    linea(andamio, 3772, "if (!chat || chat.type !== 'private' || !chat.bot) throw new Error('Abre el chat privado del bot para usar su Mini App.');");
    expect(andamio.join('\n')).toContain(frase('MENU_NOT_PRIVATE'));
  });
  it('y las respuestas llevan la forma que devuelve el api', () => {
    linea(andamio, 3758, "function designAppsList() { return MINI_APPS.map(app => ({ ...app, builtIn: true })); }");
    linea(andamio, 3768, "function designAppOpen(id: string) { return { action: 'link', url: `https://t.me/${designBuiltInApp(id).username}/app` }; }");
    expect(andamio.slice(3760, 3766).join('\n')).toContain('minithumbnail: `/bots/${app.id}.jpg`');
  });
  it('Windows sigue negando las cinco por su nombre', () => {
    const miniApp = DESKTOP_PENDING.find(claim => claim.methods.includes('apps.open'));
    expect(miniApp?.methods).toEqual(expect.arrayContaining(NOMBRES));
    linea(rows('./desktopScope.ts'), 103, "'Mini Apps, bots y el resto de Telegram Business'");
    for (const nombre of NOMBRES) expect(alcance, nombre).toContain(`'${nombre}'`);
    // Ninguna de las cinco se afirma en la lista de disponibles: el host no tiene contenedor donde lanzarlas.
    for (const nombre of NOMBRES) {
      expect(DESKTOP_AVAILABLE.flatMap(claim => claim.methods), nombre).not.toContain(nombre);
    }
  });
});
