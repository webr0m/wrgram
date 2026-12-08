import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { indice as indiceDe } from './agujas';

/**
 * Ronda CX: la tarjeta de contenido del mensaje llega hasta el navegador y `message.location.open` tiene brazo.
 *
 * **Qué faltaba.** `MessageExtras.java:37-88` proyecta en Android la ubicación, el lugar, la ubicación en vivo, el
 * contacto y la historia compartida, y `MessageExtraCard.tsx:89-106` ya sabía pintarlas. El puente web proyectaba el
 * texto y las reacciones pero nunca el contenido de la tarjeta, así que la pantalla no tenía `extra` que dibujar y
 * el brazo `message.location.open` no tenía de dónde salir. Ahora `mapTdMessage` recibe su chat —que es de donde
 * `MessageExtras.card:37` saca `protect`— y publica la tarjeta, y los dos brazos escriben en Telegram lo que Android
 * escribe: la dirección del mapa, primero, y `EditMessageLiveLocation` con la ubicación apagada, después.
 *
 * **La web no abre el mapa.** `NativeBridge.java:425` llama a `ExternalLinks.open`, que aquí no existe: el brazo
 * devuelve `{action:'link', url}` y la pantalla entrega esa dirección al embudo de enlaces, el único sitio que puede
 * abrir una ventana. Por eso la tarjeta llama a `openUrl` con lo que contestó el puente y no finge un `true`.
 */

const text = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';

const bridge = text(`${javaDir}NativeBridge.java`);
const tarjetas = text(`${javaDir}MessageExtras.java`);
const reglas = text(`${javaDir}LiveLocationPolicy.java`);
const sesion = text(`${javaDir}TdSession.java`);
// La cota del rumbo la escribe TDLib en su propio archivo, y la ronda DN la cita desde `web-extras.ts`.
const tdapi = text('../../mobile/android/tdlib/vendor/java/org/drinkless/tdlib/TdApi.java');
const politica = text('../../api/src/telegram/web-extras.ts');
const brazos = text('../../api/src/telegram/web-operations.ts');
const despacho = text('../../api/src/telegram/rpc.ts');
const mapa = text('../../api/src/telegram/tdlib.ts');
const estado = text('../../../packages/telegram/src/web-state.ts');
const card = text('./MessageExtraCard.tsx');
const cuerpo = text('./MessageContent.tsx');
const pantalla = text('./App.tsx');
const andamio = text('./preview.ts');

const count = (needle: string, hoja: string) => hoja.split(needle).length - 1;

/** Las tres frases y la base del mapa, leídas del puente en lugar de copiadas aquí. */
function frase(marker: string, variable = 'answer'): string {
  const fila = bridge.split('\n').find(row => row.includes(`${variable}.fail(`) && row.includes(marker));
  if (!fila) throw new Error(`ninguna negativa del puente menciona ${marker}`);
  return /fail\("([^"]+)"\)/.exec(fila)![1];
}
const PROTEGIDA = frase('solo se puede ver dentro');
const PERDIDA = frase('La ubicación ya no está disponible');
const NO_COMPARTE = /NOT_SHARING = "([^"]+)"/.exec(reglas)![1];
const BUSCADOR = /"(https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=)"/.exec(bridge)![1];
/** La frase con la que el andamio despide a una fila que no está: la de siempre, no una inventada para la ronda. */
const SIN_FILA = /const ALBUM_REFUSALS = \{[\s\S]*?\n\s*gone: '([^']+)',/.exec(andamio)![1];

describe('ronda CX · las tres capas dicen las mismas cuatro frases', () => {
  it('la política web escribe lo que escribe el puente', () => {
    expect(bridge).toContain(`answer.fail("${PROTEGIDA}")`);
    expect(politica).toContain(`export const LOCATION_PROTECTED = '${PROTEGIDA}';`);
    expect(politica).toContain(`export const LOCATION_GONE = '${PERDIDA}';`);
    expect(politica).toContain(`export const LIVE_NOT_SHARING = '${NO_COMPARTE}';`);
    expect(politica).toContain(`export const MAPS_BASE = '${BUSCADOR}';`);
    expect(politica).toContain(`export const STORY_GONE = '${frase('historia ya no está')}';`);
  });

  it('el andamio del diseño copia las dos negativas, no las parafrasea', () => {
    const bloque = /const LOCATION_REFUSALS = \{\n\s*protected: '([^']+)',\n\s*gone: '([^']+)',/.exec(andamio);
    expect(bloque, 'la tabla de negativas del andamio no está donde la ronda la dejó').toBeTruthy();
    expect(bloque![1]).toBe(PROTEGIDA);
    expect(bloque![2]).toBe(PERDIDA);
    expect(andamio).toContain(`const MAPS_QUERY = '${BUSCADOR}';`);
  });

  it('cada cita de la política cae sobre la línea java que afirma', () => {
    const hojas: Record<string, string[]> = {
      'NativeBridge.java': bridge.split(/\r?\n/), 'MessageExtras.java': tarjetas.split(/\r?\n/),
      'LiveLocationPolicy.java': reglas.split(/\r?\n/), 'MessageExtraCard.tsx': card.split(/\r?\n/),
      'MessageExtras.card': tarjetas.split(/\r?\n/), 'MessageExtras.temporary': tarjetas.split(/\r?\n/),
      'MessageExtras.location': tarjetas.split(/\r?\n/), 'MessageExtras.coordinates': tarjetas.split(/\r?\n/),
      'MessageExtras.validLocation': tarjetas.split(/\r?\n/), 'MessageExtras.contactName': tarjetas.split(/\r?\n/),
      'NativeBridge.openMessageLocation': bridge.split(/\r?\n/), 'NativeBridge.stopLiveLocation': bridge.split(/\r?\n/),
      'TdSession.java': sesion.split(/\r?\n/), 'TdApi.java': tdapi.split(/\r?\n/),
      // FI: `web-extras.ts` cita ahora la rama de vídeo del retrato de historia, y su número tiene que caer en el java.
      'NativeSnapshot.java': text(`${javaDir}NativeSnapshot.java`).split(/\r?\n/),
    };
    // Las agujas de cada número citado: la primera línea del rango dice lo que abre, la última lo que cierra.
    const agujas: Record<string, string> = {
      'NativeBridge.java:416': 'Esta ubicación solo se puede ver dentro de este chat.',
      'NativeBridge.java:421': 'La ubicación ya no está disponible.',
      'NativeBridge.java:385': 'Esta historia ya no está disponible.',
      'NativeBridge.java:390': 'Esta historia ya no está disponible.',
      'NativeBridge.java:425': BUSCADOR,
      'NativeBridge.java:411': 'private void openMessageLocation',
      'NativeBridge.java:4920': 'message.chatId!=session.activeChat',
      'NativeBridge.java:4923': 'EditMessageLiveLocation(message.chatId,id,null,null)',
      'MessageExtras.java:37': 'static JSONObject card(', 'MessageExtras.java:88': '}', 'MessageExtras.java:136': 'NativeSnapshot.limit(value, 2048)', // HH: la tabla de `web-extras.ts:70` sale de esta línea del molde.
      'LiveLocationPolicy.java:50': 'NOT_SHARING =',
      // La DN trajo las cotas y las dos negativas del puente: cada número que `web-extras.ts` cita, medido.
      'LiveLocationPolicy.java:22': 'MIN_PERIOD = 60;', 'LiveLocationPolicy.java:32': 'MAX_HEADING = 360;',
      'LiveLocationPolicy.java:48': 'ALREADY =', 'LiveLocationPolicy.java:52': 'BAD_PERIOD =',
      'NativeBridge.java:4830': 'a.fail(LiveLocationPolicy.ALREADY)',
      'NativeBridge.java:4831': 'liveAnswer!=null||locationAnswer!=null',
      'TdApi.java:46978': '1-360; 0 if unknown',
      'MessageExtras.card:37': 'boolean protect) throws Exception',
      'MessageExtras.card:42': 'live.location == null ? 0', 'MessageExtras.card:44': 'message.isOutgoing && live.expiresIn > 0',
      'MessageExtras.temporary:10': 'static boolean temporary(', 'MessageExtras.temporary:12': '}',
      'MessageExtras.location:110': 'private static JSONObject location(', 'MessageExtras.location:114': '}',
      'MessageExtras.coordinates:116': 'static TdApi.Location coordinates(', 'MessageExtras.coordinates:126': 'return null;',
      'MessageExtras.validLocation:129': 'static boolean validLocation(', 'MessageExtras.validLocation:131': 'Math.abs(value.longitude) <= 180',
      'MessageExtras.contactName:137': 'private static String contactName(', 'MessageExtras.contactName:140': '}',
      // La DU cableó el emoji animado: los cinco números del puente y las dos filas de la carta, medidos.
      'NativeBridge.java:396': 'private void playMessageEmoji(JSONObject params,Answer answer){',
      'NativeBridge.java:399': 'MessageExtras.temporary(source)', 'NativeBridge.java:400': '!source.canBeSaved||chat==null',
      'NativeBridge.java:404': 'new TdApi.ClickAnimatedEmojiMessage(source.chatId,source.id)',
      'NativeBridge.java:408': 'error->answer.ok(null)); // TDLib returns 404',
      'MessageExtras.card:58': 'instanceof TdApi.MessageAnimatedEmoji', 'MessageExtras.card:62': '.put("interactive", !protect)',
      'NativeBridge.openMessageLocation:411': 'openMessageLocation(JSONObject params',
      'NativeBridge.openMessageLocation:425': 'ExternalLinks.open(',
      'NativeBridge.stopLiveLocation:4920': 'TdApi.MessageLiveLocation', 'NativeBridge.stopLiveLocation:4923': 'stopLiveTracking()',
      'MessageExtraCard.tsx:89': 'export function MessageExtraCard(', 'MessageExtraCard.tsx:106': "case 'story':",
      // La familia de historias, contada desde la ronda CY: cada número citado tiene que seguir diciendo lo suyo.
      'NativeBridge.java:255': 'private void storyReactions(Answer a){', 'NativeBridge.java:259': 'object("top",reactionList(available.topReactions)',
      'NativeBridge.java:264': '}', 'NativeBridge.java:265': 'private static JSONArray reactionList(', 'NativeBridge.java:270': 'return result;',
      'NativeBridge.java:272': 'private static JSONObject reactionDto(', 'NativeBridge.java:275': 'return null;',
      'NativeBridge.java:279': 'boolean remove=p.optBoolean("remove")', 'NativeBridge.java:282': 'custom.matches("[0-9]{1,19}")',
      'NativeBridge.java:284': 'throw new IllegalArgumentException("Elige una reacción.")', 'NativeBridge.java:285': '}',
      'NativeBridge.java:289': 'private void storyInteractions(JSONObject p,Answer a){', 'NativeBridge.java:296': 'session.senderName(interaction.actorId)',
      'NativeBridge.java:306': '}', 'NativeBridge.java:365': 'private static String storyKey(long chatId,int storyId)',
      'NativeBridge.java:366': 'Los chats secretos no tienen historias compartidas en esta versión.',
      'NativeBridge.java:429': 'Este formato de historia todavía no está disponible.',
      // FI: la rama que `web-extras.ts:243` copia, medida sobre el renglón del puente.
      'NativeSnapshot.java:426': 'media.register(video.video,"video/mp4","video","Video de historia")',
      'NativeBridge.java:431': 'Telegram no permite editar esta historia.', 'NativeBridge.java:432': 'Telegram no permite eliminar esta historia.',
      'NativeBridge.java:433': 'Telegram no permite cambiar la visibilidad de esta historia después de caducar.',
      'TdSession.java:1316': 'String senderName(TdApi.MessageSender sender) {', 'TdSession.java:1322': 'return "Telegram";', 'TdSession.java:1323': '}',
    };
    const citadas = new Set<string>();
    for (const cita of politica.matchAll(/([A-Za-z]+\.(?:java|tsx|card|temporary|location|coordinates|validLocation|contactName|openMessageLocation|stopLiveLocation)):(\d{2,5})(?:-(\d{2,5}))?/g)) {
      for (const numero of [cita[2], cita[3]]) if (numero) citadas.add(`${cita[1]}:${numero}`);
    }
    expect(citadas.size).toBeGreaterThan(20);
    for (const cita of citadas) {
      const [hoja, numero] = cita.split(':');
      expect(agujas[cita], `${cita} no está en la tabla de agujas`).toBeTruthy();
      expect(hojas[hoja][Number(numero) - 1], `${cita} dejó de decir lo suyo`).toContain(agujas[cita]);
    }
  });
});

describe('ronda CX · la tarjeta viaja del puente a la pantalla', () => {
  it('el contrato web publica los cuatro contenidos que caben en la tarjeta', () => {
    expect(estado).toContain("export interface WebExtraLocation { kind: 'location';");
    expect(estado).toContain("export interface WebExtraContact { kind: 'contact';");
    expect(estado).toContain("export interface WebExtraStory { kind: 'story';");
    expect(estado).toContain('export type WebExtra = WebExtraLocation | WebExtraContact | WebExtraStory | WebExtraAnimatedEmoji;');
    expect(estado).toContain('extra?: WebExtra;');
  });

  it('la proyección pide el chat, porque la protección vive en el chat', () => {
    expect(mapa).toContain('export function mapTdMessage(message: TdObject, accountId: string, sender: string, chat?: TdObject, cited?: (chatId: string, messageId: string) => CitedOriginal | undefined, author?: TdObject, names?: ServiceNames, origin?: ForwardNames): LiveMessage');
    expect(mapa).toContain("import { messageExtra } from './web-extras';");
    expect(mapa).toContain('const extra = temporal || !chat ? undefined : messageExtra(message, chat);');
    expect(mapa).toContain('...(extra ? { extra } : {})');
    // Las siete llamadas del archivo pasan su chat: una que lo olvidara dejaría la tarjeta sin pintar. La
    // octava es `pageRows` (`tdlib.ts:1062`), la página cruda de la ventana anclada.
    expect(count('mapTdMessage(', mapa)).toBe(8);
    expect(count('sender_id, chat), chat,', mapa)).toBe(7);
  });

  it('la tarjeta de ubicación ofrece el mapa con la dirección del brazo', () => {
    expect(card).toContain("const open=async()=>{const answer=run?await run<{action?:string;url?:string}>('message.location.open',{id:message.id}):undefined;");
    expect(card).toContain("if(answer?.action==='link'&&answer.url)openUrl?.(answer.url);};");
    expect(card).toContain('{hasPoint&&location.canOpen&&run&&openUrl&&<button');
    expect(count('return true', card.slice(indiceDe(card, 'function LocationCard'), indiceDe(card, 'function ContactCard', 0, 'cierre')))).toBe(0);
  });

  it('el contenido le pasa a la tarjeta el mismo `openUrl` que ya usa el texto', () => {
    expect(cuerpo).toContain('<MessageExtraCard message={message} run={run} openUser={openUser} openStory={openStory} openUrl={openUrl} text={text}/>');
    expect(cuerpo).toContain('openUrl?(url:string):void');
    expect(pantalla).toContain('openUrl={openUrl} openUser={openUser} openTag={openTag} openCommand={command=>sendCommand(message,command)}');
    expect(pantalla).toContain("function openUrl(url:string){void run<TelegramLinkResult|boolean>('link.open',{url})");
  });
});

describe('ronda CX · los dos brazos del puente', () => {
  it('entran por su nombre, una sola vez cada uno, y el despacho los conoce', () => {
    expect(count("case 'message.location.open':", brazos)).toBe(1);
    expect(count("case 'location.live.stop':", brazos)).toBe(1);
    expect(despacho).toContain("'message.location.open', 'location.live.stop'");
    expect(count("case 'message.location.open': return session.webOperation(method, params);", despacho)).toBe(1);
    expect(count("case 'location.live.stop': return session.webOperation(method, params);", despacho)).toBe(1);
    // La línea de importación crece con cada ronda; lo que se prueba es que los tres nombres siguen viniendo de la política.
    expect(brazos).toMatch(/import \{[^}]*LOCATION_PROTECTED[^}]*liveStopError[^}]*locationOpenLink[^}]*\} from '\.\/web-extras';/);
  });

  it('el brazo de la dirección relee Telegram y niega con el código de la protección', () => {
    const bloque = brazos.slice(indiceDe(brazos, "case 'message.location.open':"), indiceDe(brazos, "case 'location.live.stop':", 0, 'cierre'));
    for (const llamada of ["_: 'getMessage'", "_: 'getChat'", "_: 'getMessageProperties'"]) expect(bloque, llamada).toContain(llamada);
    // El brazo de leer no escribe nada: `editMessageLiveLocation` es del otro, y aquí no se cuela.
    expect(bloque).not.toContain('editMessageLiveLocation');
    expect(bloque).toContain('opened.error === LOCATION_PROTECTED ? 403 : 400');
    expect(bloque).toContain("return { action: 'link', url: opened.url };");
  });

  it('apagar la ubicación escribe el apagado y refresca el historial', () => {
    const bloque = brazos.slice(indiceDe(brazos, "case 'location.live.stop':"), indiceDe(brazos, "case 'message.translate':", 0, 'cierre'));
    expect(bloque).toContain("await invoke({ _: 'editMessageLiveLocation', chat_id: target, message_id, location: null, reply_markup: null });");
    expect(bloque).toContain('await context.refreshHistory();');
    expect(bloque).toContain('return true;');
    expect(bloque).not.toContain('return { action:');
  });
});

describe('ronda CX · el andamio modela la rama web', () => {
  type DesignCall = (method: string, params: Record<string, unknown>) => Promise<unknown>;
  type Row = { id: string; extra?: Record<string, any> };
  let call: DesignCall = async () => undefined;
  let transport: typeof import('./bridge');
  let activo = '';
  let filas: () => Row[] = () => [];

  beforeEach(async () => {
    vi.stubGlobal('window', {});
    vi.resetModules();
    const { fixture, designRequest } = await import('./preview');
    transport = await import('./bridge');
    transport.acceptState({ ...fixture, platform: 'web' });
    call = designRequest as DesignCall;
    activo = '';
    filas = () => (transport.snapshot() as unknown as { messages: Row[] }).messages;
    await call('chat.open', { id: '14' });
    activo = (transport.snapshot() as unknown as { active: string }).active;
  });

  const pidable = async (id: string) => call('message.location.open', { id }).catch((error: Error) => error.message);

  it('entra en el chat de las cinco filas', () => {
    expect(activo).toBe('14');
    expect(filas().filter(fila => ['211', '212', '213', '214', '215'].includes(fila.id)).map(fila => fila.id))
      .toEqual(['211', '212', '213', '214', '215']);
  });

  it.each([
    ['la fija', '211', '40.416775,-3.70379'],
    ['la en vivo', '212', '41.89193,12.51133'],
    ['el lugar', '213', '40.41612,-3.70602'],
  ])('devuelve la dirección de %s con el orden latitud,longitud', async (_, id, punto) => {
    expect(await pidable(id)).toEqual({ action: 'link', url: `${BUSCADOR}${punto}` });
  });

  it('la fila sin coordenadas se niega con la frase del puente', async () => {
    expect(await pidable('214')).toBe(PERDIDA);
  });

  it('la fila sin permiso de exportar se queda dentro del chat', async () => {
    expect(await pidable('215')).toBe(PROTEGIDA);
  });

  it('la protección manda sobre la coordenada: sin tarjeta no hay mapa, pero la salida cerrada se dice primero', async () => {
    const state = transport.snapshot();
    transport.acceptState({
      ...state,
      messages: [...state.messages,
        { id: '771', chatId: activo, extra: { kind: 'location', title: 'Ubicación', address: '', canOpen: false } },
        { id: '772', chatId: activo, extra: { kind: 'contact', name: 'Ana', phone: '', userId: '', canCopy: true } }],
    } as never);
    expect(await pidable('771')).toBe(PROTEGIDA);
    // Una tarjeta que no es de ubicación no tiene coordenadas que ofrecer: la misma frase que la fila 214.
    expect(await pidable('772')).toBe(PERDIDA);
  });

  it('una fila que no existe y un identificador raro caen en la fila ausente', async () => {
    for (const id of ['999999', '0', 'abc', '']) expect(await pidable(id), id).toBe(SIN_FILA);
  });

  it('la rama web no interfiere con la de escritorio ni con la del puente nativo', () => {
    expect(count("if (method === 'message.location.open' && state.platform === 'desktop') return desktopOpenLocation(params, state);", andamio)).toBe(1);
    expect(count("if (method === 'message.location.open' && state.platform === 'web') return webOpenLocation(params, state);", andamio)).toBe(1);
    expect(count('function webOpenLocation(', andamio)).toBe(1);
  });
});
