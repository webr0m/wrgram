import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Ronda DO: el selector de expresiones deja de ser exclusivo del puente.
 *
 * **Qué faltaba.** Las dos pestañas que Telegram sabe llenar —stickers y GIF— vivían en `NativeCatalog.java`, y la
 * pantalla ya las dibujaba desde la ronda BS porque el andamio las tenía; lo que no existía era el brazo: `catalog`
 * y `send.catalog` estaban en la agenda del navegador sin nadie que los atendiera fuera de Android. Desde la web se
 * miraba el catálogo y al tocar una baldosa no se escribía nada.
 *
 * **Qué se prueba aquí.** Que los cinco campos del puente caen sobre su línea de `NativeBridge.java:839-840` con sus
 * cinco techos; que las trece frases que el cable copia son las del archivo de Android carácter por carácter, cada
 * una en su línea; que `loadStickers:77-90` conserva el orden de las cinco ramas, con la negativa de Premium por
 * delante de la pregunta a Telegram (`:81`); que la guarda del envío es la lista de razones de `:115` —selección,
 * chat, tema, `canSend`, `canSendExpressions`— y que el orden dentro del brazo es el mismo, porque ese orden es lo
 * que hace que dos cosas mal a la vez se oigan en el sitio que Android las pone. Se mide también que la clave la
 * pone el puente y no la pantalla (`mint:111`), que el almacén vive en la sesión y se tira al cambiar de cuenta
 * (`NativeBridge.java:126`, `:128`, `:890`), y que lo que **no** viaja está negado por su nombre: el archivo de
 * Giphy, que en Android se baja al caché del teléfono y se sube como `InputFileLocal` (`:119-126`), y la guarda de
 * `:117`, que pide `TdSession.uncertainSends` (`TdSession.java:64`) y no tiene con qué ejercitarse aquí.
 */

const rows = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const text = (path: string) => rows(path).join('\n');
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const puente = rows(`${javaDir}NativeBridge.java`);
const catalogo = rows(`${javaDir}NativeCatalog.java`);
const sesionJava = rows(`${javaDir}TdSession.java`);
const acceso = rows(`${javaDir}ChatAccessPolicy.java`);
const giphyJava = rows(`${javaDir}GiphySource.java`);
const libreria = rows('../../api/src/telegram/web-catalog.ts');
const brazos = rows('../../api/src/telegram/web-operations.ts');
const mapa = rows('../../api/src/telegram/tdlib.ts');
const agenda = rows('../../api/src/telegram/rpc.ts');
const borde = rows('../../edge/src/index.ts');
const andamio = rows('./preview.ts');
const pantalla = rows('./ExpressionPicker.tsx');
const aplicacion = rows('./App.tsx');
const contrato = rows('./contract.ts');
const escritorio = text('./desktopScope.ts');
const criba = text('../../../scripts/check-web-parity.mjs');

/** Leo la línea citada, para que un número suelto no valga como prueba. */
function linea(filas: string[], at: number, aguja: string): string {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  if (fila === undefined) throw new Error(`Falta la línea ${at}`);
  expect(fila, `línea ${at}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}

/**
 * El bloque de la DO se ancla en sus dos `case` y en el banner que lo cierra: lo demás se mide como distancia
 * desde ellos, que es lo que sobrevive a que otra ronda escriba líneas por encima.
 */
const CAT = brazos.findIndex(fila => fila.trim() === "case 'catalog': {") + 1;
const SEND = brazos.findIndex(fila => fila.trim() === "case 'send.catalog': {") + 1;
const FIN = brazos.findIndex(fila => fila.includes('── Ronda DP ·'));
if (CAT < 1 || SEND <= CAT || FIN <= SEND) throw new Error('El bloque del catálogo no está donde esta ronda lo busca.');
/** La línea del brazo, contada desde el `case` que lo abre. */
function brazo(desde: number, delta: number, aguja: string): string {
  return linea(brazos, desde + delta, aguja);
}
const LISTA = brazos.slice(CAT - 1, SEND - 1).join('\n');
const ENVIO = brazos.slice(SEND - 1, FIN).join('\n');

describe('las dos órdenes tienen su línea en el puente y su brazo en la web', () => {
  it('los cinco campos del puente caen sobre sus dos líneas', () => {
    linea(puente, 839, 'case "catalog":catalog.list(BridgePolicy.text(p,"tab",10),BridgePolicy.text(p,"query",100),BridgePolicy.text(p,"setId",40),BridgePolicy.text(p,"source",20)');
    linea(puente, 840, 'case "send.catalog":catalog.send(BridgePolicy.text(p,"key",80),BridgePolicy.id(p,"reply")');
    linea(catalogo, 20, 'void list(String tab,String query,String set,String source,');
    linea(catalogo, 113, 'void send(String key,long reply,');
    linea(libreria, 30, 'export const CATALOG_FIELDS = { tab: 10, query: 100, setId: 40, source: 20, key: 80 };');
    brazo(CAT, 0, "case 'catalog': {");
    brazo(CAT, 5, "const tab = text(params.tab ?? '', CATALOG_FIELDS.tab, true);");
    brazo(CAT, 8, "const source = text(params.source ?? '', CATALOG_FIELDS.source, true);");
    brazo(SEND, 0, "case 'send.catalog': {");
    brazo(SEND, 3, 'const key = text(params.key, CATALOG_FIELDS.key);');
  });
  it('la agenda los conoce, el borde los cuenta y la criba lee de ahí', () => {
    linea(agenda, 16, "'catalog', 'send.catalog', 'apps.list', 'apps.profile', 'apps.chat', 'apps.open', 'bot.menu.open', 'access.countries', 'access.declare', 'access.terms', 'access.privacy', 'account.phone.change', 'account.phone.check', 'account.phone.resend', 'message.emoji.play', 'storage.settings', 'stars.subscription.cancel', 'stars.subscription.resume', 'stars.subscription.reuse', 'stars.ads.url', 'payments.stars.prepare', 'payments.stars.confirm', 'payments.stars.cancel', 'notifications.status', 'notifications.enable', 'notifications.disable', 'share.import', ] as const;");
    linea(agenda, 491, "case 'catalog': return session.webOperation(method, params);");
    linea(agenda, 492, "case 'send.catalog': return session.webOperation(method, params);");
    const cuerpo = (/export const WEB_METHODS = \[([\s\S]*?)\] as const;/.exec(agenda.join('\n'))?.[1] ?? '')
      .split('\n').filter(fila => !fila.trimStart().startsWith('//')).join('\n');
    const nombres = [...cuerpo.matchAll(/'([^']+)'/g)].map(match => match[1]);
    expect(nombres).toContain('catalog');
    expect(nombres).toContain('send.catalog');
    expect(new Set(nombres).size).toBe(nombres.length);
    linea(borde, 117, `const TG_METODOS = ${nombres.length};`);
    expect(criba).toContain('TG_METODOS');
  });
});

describe('las frases del catálogo son las del puente, carácter por carácter', () => {
  it.each([
    [21, 41, 'Conecta tu cuenta para cargar el catálogo real.'],
    [39, 43, 'No se pudieron preparar los packs de stickers.'],
    [54, 45, 'Selector no disponible.'],
    [46, 47, 'Telegram no ha configurado un bot de GIF.'],
    [49, 49, 'Bot de GIF no disponible.'],
    [51, 51, 'No se pudo preparar la búsqueda de GIF.'],
    [44, 53, 'No se pudieron preparar tus GIF.'],
    [75, 55, 'No se pudo preparar el catálogo de stickers.'],
    [86, 59, 'Pack no válido.'],
    [87, 61, 'El pack debe estar instalado en tu cuenta.'],
    [115, 63, 'Selección caducada o envío no permitido en este chat.'],
  ])('la de `NativeCatalog.java:%i` está en `web-catalog.ts:%i` tal cual', (enJava, enTS, frase) => {
    linea(catalogo, enJava, `"${frase}"`);
    linea(libreria, enTS, `'${frase}'`);
  });
  it('las dos negativas de Premium dicen cosas distintas, como en el puente', () => {
    // `:81` niega la pestaña antes de preguntar a Telegram; `:116` niega la baldosa al enviar. Dos frases, no una.
    linea(catalogo, 81, 'if(!hasPremium()){failure.accept("Este catálogo requiere Telegram Premium.");return;}');
    linea(catalogo, 116, 'if(selected.premium&&!hasPremium()){failure.accept("Este sticker requiere Telegram Premium.");return;}');
    linea(libreria, 57, "export const CATALOG_PREMIUM_SET = 'Este catálogo requiere Telegram Premium.';");
    linea(libreria, 65, "export const CATALOG_PREMIUM_STICKER = 'Este sticker requiere Telegram Premium.';");
    expect(andamio.join('\n')).toContain("premium: 'Este catálogo requiere Telegram Premium.',");
  });
  it('el andamio pinta con las mismas palabras que el cable', () => {
    linea(andamio, 3649, "account: 'Conecta tu cuenta para cargar el catálogo real.',");
    linea(andamio, 3650, "selector: 'Selector no disponible.',");
    linea(andamio, 3653, "notInstalled: 'El pack debe estar instalado en tu cuenta.',");
    linea(andamio, 3655, "stale: 'Selección caducada o envío no permitido en este chat.',");
    expect(text('../../api/src/telegram/web-catalog.ts')).toContain('export const CATALOG_TABS');
  });
});

describe('las cotas caen cada una sobre su línea del puente', () => {
  it('cien baldosas, sesenta del bot, sesenta de búsqueda y quinientas claves vivas', () => {
    linea(catalogo, 61, 'if(items.length()>=100)break;');
    linea(catalogo, 44, 'if(items.length()>=100)break;');
    linea(libreria, 33, 'export const CATALOG_ITEMS = 100;');
    linea(catalogo, 51, 'items.length()<60');
    linea(libreria, 34, 'export const CATALOG_INLINE_ITEMS = 60;');
    linea(catalogo, 79, 'search.limit=60');
    linea(catalogo, 82, 'session.perform(new TdApi.GetPremiumStickers(60),stickers,failure);');
    linea(libreria, 36, 'export const CATALOG_SEARCH_LIMIT = 60;');
    linea(catalogo, 111, 'while(selections.size()>500)selections.remove(selections.keySet().iterator().next());');
    linea(libreria, 38, 'export const CATALOG_SELECTIONS = 500;');
  });
  it('las dos pestañas que el puente atiende, y la que no', () => {
    linea(catalogo, 24, 'if(tab.equals("sticker")){');
    linea(catalogo, 42, '}else if(tab.equals("gif")){');
    linea(catalogo, 54, '}else failure.accept("Selector no disponible.");');
    linea(libreria, 23, "export const CATALOG_TABS = ['sticker', 'gif'];");
    brazo(CAT, 31, "if (tab === 'sticker') {");
    brazo(CAT, 57, "if (tab === 'gif') {");
    brazo(CAT, 84, 'invalid(CATALOG_SELECTOR);');
  });
});

describe('loadStickers conserva las cinco ramas y su orden', () => {
  it('la búsqueda manda, Premium niega antes de preguntar, y el pack exige estar instalado', () => {
    linea(catalogo, 78, 'if(!query.isEmpty()){');
    linea(catalogo, 79, 'search.stickerType=new TdApi.StickerTypeRegular();search.emojis="";search.query=query;search.inputLanguageCodes=new String[]{"es","en"}');
    linea(catalogo, 80, '}else if(set.equals("premium")){');
    linea(catalogo, 83, '}else if(set.equals("favorites"))session.perform(new TdApi.GetFavoriteStickers(),stickers,failure);');
    linea(catalogo, 84, 'else if(set.isEmpty())session.perform(new TdApi.GetRecentStickers(false),stickers,failure);');
    linea(catalogo, 86, 'long id;try{id=Long.parseLong(set);}catch(Exception ignored){failure.accept("Pack no válido.");return;}');
    linea(catalogo, 88, 'session.perform(new TdApi.GetStickerSet(id),');
    linea(libreria, 76, 'if (query) {');
    linea(libreria, 78, "_: 'searchStickers', sticker_type: { _: 'stickerTypeRegular' }, emojis: '', query: query.slice(0, CATALOG_FIELDS.query),");
    linea(libreria, 79, "input_language_codes: ['es', 'en'], limit: CATALOG_SEARCH_LIMIT,");
    linea(libreria, 82, "if (set === 'premium') return premium ? { request: { _: 'getPremiumStickers', limit: CATALOG_SEARCH_LIMIT } } : { error: CATALOG_PREMIUM_SET };");
    linea(libreria, 83, "if (set === 'favorites') return { request: { _: 'getFavoriteStickers' } };");
    linea(libreria, 84, "if (!set) return { request: { _: 'getRecentStickers', is_attached: false } };");
    linea(libreria, 87, "if (!installed.has(set)) return { error: CATALOG_NOT_INSTALLED };");
    // El orden dentro de la función es la prueba: una búsqueda con un pack imposible se resuelve buscando, como allí.
    const ramas = libreria.slice(75, 89).join('\n');
    expect(ramas.indexOf('if (query)')).toBeLessThan(ramas.indexOf("'premium'"));
    expect(ramas.indexOf("'premium'")).toBeLessThan(ramas.indexOf("'favorites'"));
    expect(ramas.indexOf("'favorites'")).toBeLessThan(ramas.indexOf('if (!set)'));
    expect(ramas.indexOf('if (!set)')).toBeLessThan(ramas.indexOf('getStickerSet'));
    // En la librería la negativa de Premium es el ternario de `:82`, así que el «antes de preguntar» se mide donde
    // ocurre: en el puente, la frase de `:81` está escrita antes de la llamada de `:82`, y la de `:87` antes de `:88`.
    const ramasJava = catalogo.slice(77, 90).join('\n');
    expect(ramasJava.indexOf('Este catálogo requiere Telegram Premium.')).toBeLessThan(ramasJava.indexOf('GetPremiumStickers'));
    expect(ramasJava.indexOf('failure.accept("Pack no válido.");')).toBeLessThan(ramasJava.indexOf('El pack debe estar instalado en tu cuenta.'));
    expect(ramasJava.indexOf('El pack debe estar instalado en tu cuenta.')).toBeLessThan(ramasJava.indexOf('GetStickerSet'));
  });
  it('el brazo pregunta a la librería qué pedir, nunca a la pantalla', () => {
    brazo(CAT, 46, 'const chosen = stickerSource(query, set, installed, premium);');
    brazo(CAT, 47, "if ('error' in chosen) invalid(chosen.error);");
    brazo(CAT, 48, 'const stock = await invoke(chosen.request);');
    expect(LISTA).not.toContain('request: params');
  });
});

describe('la guarda del envío es la lista de razones de `:115`', () => {
  it('selección, chat, tema, `canSend` y `canSendExpressions`, en ese orden', () => {
    linea(catalogo, 114, 'Selection selected=find(key);TdApi.Chat chat=session.chat(session.activeChat);');
    linea(catalogo, 115, 'if(selected==null||selected.chat!=session.activeChat||selected.topic!=session.activeTopic||chat==null||!session.canSend()||!session.canSendExpressions(chat)');
    linea(libreria, 156, 'if (!selection || selection.chat !== state.chat || selection.topic !== state.topic || !state.canSend || !state.expressions) return CATALOG_STALE;');
    linea(libreria, 157, 'if (selection.premium && !state.premium) return CATALOG_PREMIUM_STICKER;');
    linea(libreria, 158, "return '';");
    brazo(SEND, 12, 'const problem = selectionProblem(selection, {');
    brazo(SEND, 16, 'canSend: !!account && chatSendsText(raw, group, context.secretOf?.(raw)), expressions: chatSendsExpressions(raw, group), premium,');
    brazo(SEND, 18, 'if (problem || !selection) invalid(problem || CATALOG_STALE);');
  });
  it('las dos reglas de `TdSession` están copiadas, con los permisos como respaldo', () => {
    linea(sesionJava, 735, 'boolean canSend() {');
    linea(sesionJava, 737, 'if (chat == null || !ready() || selfId <= 0 || !transportAvailable) return false;');
    linea(sesionJava, 745, 'if (type.isChannel) return group != null ? ChatAccessPolicy.canPost(group) : memberPermissions;');
    linea(sesionJava, 751, 'boolean canSendExpressions(TdApi.Chat chat) {');
    linea(sesionJava, 756, 'if(group!=null&&(type.isChannel?ChatAccessPolicy.canPost(group):ChatAccessPolicy.isAdmin(group)))return true;');
    linea(sesionJava, 758, 'return chat.permissions==null||chat.permissions.canSendOtherMessages;');
    linea(acceso, 9, 'if(group==null||!group.isChannel)return false;');
    linea(acceso, 10, 'if(group.status instanceof TdApi.ChatMemberStatusCreator)return ((TdApi.ChatMemberStatusCreator)group.status).isMember;');
    linea(acceso, 13, 'return rights!=null&&rights.canPostMessages;');
    linea(acceso, 23, 'return group.status instanceof TdApi.ChatMemberStatusAdministrator;');
    linea(libreria, 93, 'return group?.is_channel===true&&channelCanPublish(group.status);');
    linea(libreria, 113, 'if (supergroup && (channel ? canPost(supergroup) : isAdmin(supergroup))) return true;');
    linea(libreria, 115, 'return chat.permissions == null || chat.permissions.can_send_other_messages === true;');
    // Ronda DZ: la guarda secreta deja de ser una divergencia escrita. Android corta por el estado del acuerdo de
    // clave (`ChatAccessPolicy.java:7`, leído desde `TdSession.java:733`) y la web corta igual desde su cache.
    linea(acceso, 7, 'static boolean secretReady(TdApi.SecretChat secret){return secret!=null&&secret.state instanceof TdApi.SecretChatStateReady;}');
    linea(libreria, 127, "if (chat.type?._ === 'chatTypeSecret') return secretReady(secret);");
  });
});

describe('lo que no viaja está negado por su nombre', () => {
  it('la tercera fuente de GIF se baja al disco del teléfono, y el gateway no escribe rutas', () => {
    linea(giphyJava, 24, 'static final String SEARCH_ROOT = "https://wrgram.webrom.cc/api/v1/gifs";');
    linea(catalogo, 19, 'gifs=new GiphySource(new java.io.File(session.context().getCacheDir(),"gifs"))');
    linea(catalogo, 43, 'if(source.equals("giphy")){giphy(query,account,chat,topic,success,failure);return;}');
    linea(catalogo, 119, 'gifs.save(selected.gif,');
    linea(catalogo, 122, 'input.animation=new TdApi.InputFileLocal(file.getAbsolutePath());');
    linea(libreria, 67, "export const CATALOG_GIPHY = 'El catálogo de Giphy está disponible en Android, que es donde se descarga el archivo.';");
    brazo(CAT, 61, "if (source === 'giphy') invalid(CATALOG_GIPHY);");
    expect(LISTA).not.toContain('inputFileLocal');
    linea(andamio, 3697, "if (state.platform === 'web') throw new Error(CATALOG_REFUSALS.giphy);");
  });
  it('la guarda de envíos dudosos pide un registro que el puente web no lleva', () => {
    linea(catalogo, 117, 'if(session.uncertain(session.activeChat)){failure.accept("Comprueba el envío anterior en el historial antes de volver a enviar.");return;}');
    linea(sesionJava, 64, 'private final Map<Long, Long> uncertainSends = new HashMap<>();');
    // No hay espejo: cada escritura del gateway responde con su propio «Telegram no confirmó el envío…», así que aquí
    // la guarda no se simula. La divergencia está escrita en la cabecera de `web-catalog.ts`.
    expect(ENVIO).not.toContain('Comprueba el envío anterior en el historial');
    expect(ENVIO).toContain('await context.refreshHistory();');
  });
});

describe('la clave la pone el puente, y el destino lo pone la sesión', () => {
  it('un vale es un identificador aleatorio guardado contra el chat y el tema de turno', () => {
    linea(catalogo, 17, 'private final LinkedHashMap<String,Selection> selections=new LinkedHashMap<>();');
    linea(catalogo, 110, 'return new JSONObject().put("key",mint(selection)).put("label",label).put("media",media);');
    linea(catalogo, 111, 'String key=UUID.randomUUID().toString();selections.put(key,selection);');
    linea(catalogo, 112, 'private synchronized Selection find(String key){return selections.get(key);}');
    brazo(CAT, 18, 'const key = randomUUID();');
    brazo(CAT, 19, 'map.set(key, { ...selection, chat, topic });');
    brazo(CAT, 20, 'while (map.size > CATALOG_SELECTIONS) map.delete(map.keys().next().value as string);');
    brazo(CAT, 11, 'const chat = context.activeId();');
    brazo(CAT, 12, 'const topic = context.topicOf?.() ?? 0;');
    expect(LISTA).not.toContain('params.key');
    expect(ENVIO).toContain('const selection = context.catalog?.get(key);');
  });
  it('Premium lo dice el usuario propio que TDLib tiene en caché', () => {
    linea(catalogo, 134, 'private boolean hasPremium(){TdApi.User user=session.user(session.selfId);return user!=null&&user.isPremium;}');
    brazo(CAT, 9, 'const account = context.selfId();');
    brazo(CAT, 10, 'if (!account) invalid(CATALOG_ACCOUNT);');
    brazo(CAT, 25, "const premium = (await invoke({ _: 'getUser', user_id: account }).catch(() => undefined))?.is_premium === true;");
    brazo(SEND, 11, "const premium = account ? (await invoke({ _: 'getUser', user_id: account }).catch(() => undefined))?.is_premium === true : false;");
  });
  it('el almacén vive en la sesión y se tira al cambiar de cuenta o al cerrar', () => {
    linea(catalogo, 135, 'synchronized void clear(){selections.clear();}');
    linea(puente, 126, 'catalog.clear()');
    linea(puente, 128, 'catalog.clear()');
    linea(puente, 890, 'catalog.clear()');
    linea(mapa, 2094, 'private readonly webCatalog = new Map<string, CatalogSelection>();');
    linea(mapa, 2264, 'catalog: this.webCatalog,');
    linea(mapa, 2049, 'this.webCatalog.clear();');
  });
  it('el envío sale como contenido o como pareja consulta-resultado, y contesta fila', () => {
    linea(catalogo, 132, 'if(selected.content!=null)session.sendContent(selected.content,reply,completed);else session.sendInline(selected.query,selected.result,reply,completed);');
    brazo(SEND, 23, 'if (selection.query) {');
    brazo(SEND, 24, "await invoke({ _: 'sendInlineQueryResultMessage', chat_id: target, topic_id: topicFor(context, target), reply_to: reply, options: null,");
    brazo(SEND, 27, "await invoke({ _: 'sendMessage', chat_id: target, topic_id: topicFor(context, target), reply_to: reply, options: sendOptions(params),");
    brazo(SEND, 34, 'return true;');
    expect(ENVIO).not.toContain('return null');
  });
});

describe('la pantalla pide el catálogo y gasta la clave', () => {
  it('el andamio despacha las dos y reproduce las negativas', () => {
    linea(andamio, 2626, "if (method === 'catalog') return designCatalog(params, state);");
    linea(andamio, 2627, "if (method === 'send.catalog') return designCatalogSend(params, state);");
    linea(andamio, 3664, 'function designCatalog(params: Record<string, unknown>, state: State): Catalog {');
    linea(andamio, 3665, 'if (!state.ready) throw new Error(CATALOG_REFUSALS.account);');
    linea(andamio, 3675, "else if (set === 'premium') { if (!premium) throw new Error(CATALOG_REFUSALS.premium);");
    linea(andamio, 3679, "if (!/^[1-9][0-9]{0,19}$/.test(set)) throw new Error(CATALOG_REFUSALS.badPack);");
    linea(andamio, 3680, 'if (!installed.has(set)) throw new Error(CATALOG_REFUSALS.notInstalled);');
    linea(andamio, 3704, 'throw new Error(CATALOG_REFUSALS.selector);');
    linea(andamio, 3718, 'function designCatalogSend(params: Record<string, unknown>, state: State): boolean {');
    linea(andamio, 3721, 'if (!picked || picked.chat !== state.active || !state.canSend) throw new Error(CATALOG_REFUSALS.stale);');
  });
  it('la consulta entra con los cuatro argumentos y la fuente solo se ofrece donde hay puente', () => {
    linea(pantalla, 135, "const catalog=useResults<Catalog>('catalog',{tab,query:search,setId,source:tab==='gif'?gifSource:''},tab!=='emoji'&&ready&&canSendMedia&&!gifNeedsConsent");
    linea(pantalla, 156, `{tab==='gif'&&giphyNative&&<div className="expression-sections" aria-label="Fuente de GIF">`);
    linea(pantalla, 119, 'return item.preview?<img className="gif-preview" src={item.preview} alt="" loading="lazy" decoding="async"/>:<PackArt media={item.media} emoji={fallback}/>;');
    expect(text('./App.tsx')).toContain('giphyNative={!web}');
  });
  it('la baldosa se envía por su clave, y el contrato es el que devuelve el brazo', () => {
    linea(aplicacion, 1194, "void run<boolean>('send.catalog',{key:item.key,reply:replyId||'0'})");
    linea(contrato, 211, 'export interface CatalogItem { key: string; label: string; media?: Media; preview?: string;');
    linea(contrato, 212, 'export interface Catalog { items: CatalogItem[]; sets?:');
    brazo(CAT, 55, 'return { items, sets: packs };');
  });
  it('Windows no reclama el selector: el catálogo de expresiones no está en su lista', () => {
    expect(escritorio).not.toContain("'catalog'");
    expect(escritorio).not.toContain("'send.catalog'");
    expect(escritorio).toContain("'gifts.catalog'");
  });
});
