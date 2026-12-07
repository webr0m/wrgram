import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Ronda DN: compartir la ubicación en directo deja de ser un nombre sin brazo.
 *
 * **Qué faltaba.** La pantalla ya estaba escrita desde la CB: el menú de cuatro duraciones de `liveLocation.ts:15`,
 * la tarjeta con su cuenta atrás y su botón de dejar de compartir (`MessageExtraCard.tsx:41`), y el andamio que lo
 * dibuja. Lo que no existía era la línea del gateway: `location.live.start` (`NativeBridge.java:861`) estaba en la
 * agenda del rpc sin brazo que lo atendiera, así que desde el navegador no se escribía nada. La CB también dejó
 * medido el apagado (`:862`), que era el otro medio del flujo.
 *
 * **Qué se prueba aquí.** Que el nombre sale de su línea del puente y llega a las operaciones; que las tres cotas y
 * las dos frases que el gateway copia caen sobre su línea de `LiveLocationPolicy.java`; que el brazo respeta el
 * orden de `NativeBridge.java:4828-4831` —primero el permiso del chat, luego la compartida ya abierta, luego el
 * periodo—, porque ese orden es lo que hace que dos cosas mal a la vez se oigan en ese sitio; que escribe el
 * `inputMessageLiveLocation` con la forma de `:4863-4864` y contesta el objeto de `:4867`; que la marca de la
 * compartida es por sesión, como `liveMessage` de Android, y que `location.live.stop` solo la suelta de su propia
 * fila (`:4921`). Las divergencias están dichas donde se producen: el sensor es del equipo, no del gateway
 * (`:4841-4847`), y el refresco con su tictac (`:4881-4909`) no tiene con qué ejercitarse aquí.
 */

const rows = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const text = (path: string) => rows(path).join('\n');
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const puente = rows(`${javaDir}NativeBridge.java`);
const libreria = rows(`${javaDir}LiveLocationPolicy.java`);
const extras = rows('../../api/src/telegram/web-extras.ts');
const brazos = rows('../../api/src/telegram/web-operations.ts');
const mapa = rows('../../api/src/telegram/tdlib.ts');
const agenda = rows('../../api/src/telegram/rpc.ts');
const borde = rows('../../edge/src/index.ts');
const lector = rows('./web-location.ts');
const andamio = rows('./preview.ts');
const menu = rows('./liveLocation.ts');
const aplicacion = rows('./App.tsx');
const permitidos = rows('./bridge.ts');
const ficha = rows('./MessageExtraCard.tsx');
const criba = text('../../../scripts/check-web-parity.mjs');

/** Leo la línea citada, para que un número suelto no valga como prueba. */
function linea(filas: string[], at: number, aguja: string): string {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  if (fila === undefined) throw new Error(`Falta la línea ${at}`);
  expect(fila, `línea ${at}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}

describe('la orden sale del puente y llega a las operaciones', () => {
  it('los dos nombres tienen su línea, y la web los conoce', () => {
    linea(puente, 861, 'case "location.live.start":startLiveLocation(p,a);break;');
    linea(puente, 862, 'case "location.live.stop":stopLiveLocation(p,a);break;');
    linea(agenda, 203, "'location.live.start'");
    linea(agenda, 203, "case 'location.live.start': return session.webOperation(method, params);");
    linea(permitidos, 24, "'share.location', 'location.live.start',");
  });
  it('la cuenta del borde es la lista, y la criba la lee de ahí', () => {
    const lista = (/export const WEB_METHODS = \[([\s\S]*?)\] as const;/.exec(agenda.join('\n'))?.[1] ?? '')
      .split('\n').filter(fila => !fila.trimStart().startsWith('//')).join('\n');
    const nombres = [...lista.matchAll(/'([^']+)'/g)].map(match => match[1]);
    expect(nombres).toContain('location.live.start');
    expect(new Set(nombres).size).toBe(nombres.length);
    linea(borde, 117, `const TG_METODOS = ${nombres.length};`);
    expect(criba).toContain('TG_METODOS');
  });
});

describe('las cotas de la librería, cada una sobre su línea', () => {
  it('el periodo, el techo y el «sin límite» son los tres números de la librería', () => {
    linea(libreria, 22, 'MIN_PERIOD = 60;');
    linea(libreria, 24, 'MAX_PERIOD = 86400;');
    linea(libreria, 26, 'PERMANENT = Integer.MAX_VALUE;');
    linea(libreria, 32, 'MAX_HEADING = 360;');
    linea(extras, 133, 'export const LIVE_MIN_PERIOD = 60;');
    linea(extras, 134, 'export const LIVE_MAX_PERIOD = 86_400;');
    linea(extras, 136, 'export const LIVE_PERMANENT = 2147483647;');
    linea(extras, 138, 'export const LIVE_MAX_HEADING = 360;');
  });
  it('las dos frases que niega el cable son las de la librería y del puente', () => {
    linea(libreria, 48, 'ALREADY = "Ya estás compartiendo una ubicación en directo.');
    linea(libreria, 52, 'BAD_PERIOD = "Elige una duración entre 1 minuto y 24 horas.');
    linea(extras, 141, "export const LIVE_ALREADY = 'Ya estás compartiendo una ubicación en directo.");
    linea(extras, 143, "export const LIVE_BAD_PERIOD = 'Elige una duración entre 1 minuto y 24 horas.");
    linea(puente, 4830, 'Ya hay una solicitud de ubicación en curso.');
    linea(extras, 145, "export const LIVE_IN_FLIGHT = 'Ya hay una solicitud de ubicación en curso.");
    // La pantalla dice las mismas dos, y por eso la CB las midió: no hay dos redacciones para el mismo rechazo.
    linea(menu, 34, "already: 'Ya estás compartiendo una ubicación en directo.");
    linea(menu, 36, "badPeriod: 'Elige una duración entre 1 minuto y 24 horas.");
  });
  it('la regla del periodo es la cota, no la lista del menú', () => {
    linea(libreria, 61, 'public static boolean validPeriod(int period) {');
    linea(libreria, 62, 'return period == PERMANENT || (period >= MIN_PERIOD && period <= MAX_PERIOD);');
    linea(libreria, 66, 'public static int period(JSONObject params) {');
    linea(extras, 152, 'export function livePeriod(value: unknown): number | string {');
    linea(extras, 155, 'return period === LIVE_PERMANENT || (period >= LIVE_MIN_PERIOD && period <= LIVE_MAX_PERIOD)');
    // El menú (`DURATIONS`) es otra cosa: cuatro botes, los mismos que ofrece Android en su diálogo.
    linea(libreria, 29, 'DURATIONS = {900, 3600, 28800, 86400}');
    linea(menu, 15, 'export const LIVE_DURATIONS: readonly LiveDuration[] = [');
  });
  it('el rumbo sin sensor es cero, y la cuenta atrás no existe con permanente', () => {
    linea(libreria, 76, 'public static int heading(boolean hasBearing, float bearing) {');
    linea(extras, 163, 'export function liveHeading(value: unknown): number {');
    linea(libreria, 87, 'public static long expiresAt(long sentAt, int period) {');
    linea(extras, 170, 'export function liveExpiresAt(sentAt: number, period: number): number {');
  });
});

describe('el brazo respeta el orden del puente', () => {
  it('primero el chat, luego la compartida, luego el periodo', () => {
    linea(puente, 4825, 'private void startLiveLocation(JSONObject p,Answer a)throws Exception{');
    linea(puente, 4828, 'if(chat.permissions!=null&&!chat.permissions.canSendOtherMessages)');
    linea(puente, 4829, 'if(liveMessage!=0){a.fail(LiveLocationPolicy.ALREADY);return;}');
    linea(puente, 4831, 'int period=LiveLocationPolicy.period(p);');
    linea(brazos, 1825, "case 'location.live.start': {");
    linea(brazos, 1828, "if (chat.permissions && chat.permissions.can_send_other_messages !== true) invalid('Este chat no permite compartir ubicaciones.');");
    linea(brazos, 1834, 'if (abierta?.message && (abierta.expiresAt === 0 || abierta.expiresAt > ahora)) invalid(LIVE_ALREADY);');
    linea(brazos, 1836, 'const period = livePeriod(params.period);');
    // El orden dentro del brazo es la prueba: negativas cruzadas se oyen en el sitio que Android las pone.
    const brazo = brazos.slice(1825, 1837).join('\n');
    expect(brazo.indexOf('can_send_other_messages')).toBeLessThan(brazo.indexOf('invalid(LIVE_ALREADY)'));
    expect(brazo.indexOf('invalid(LIVE_ALREADY)')).toBeLessThan(brazo.indexOf('invalid(LIVE_IN_FLIGHT)'));
    expect(brazo.indexOf('invalid(LIVE_IN_FLIGHT)')).toBeLessThan(brazo.indexOf('const period = livePeriod'));
  });
  it('escribe el `liveLocation` con la forma de `:4863-4864`', () => {
    linea(puente, 4862, 'TdApi.Location point=new TdApi.Location(fix.getLatitude(),fix.getLongitude(),meters);');
    linea(puente, 4863, 'TdApi.LiveLocation live=new TdApi.LiveLocation(point,period,LiveLocationPolicy.heading(');
    linea(puente, 4864, 'session.sendContentMessage(new TdApi.InputMessageLiveLocation(live),replyTo,silent,message->{');
    linea(brazos, 1813, 'const latitude = coordinate(params.latitude, 90), longitude = coordinate(params.longitude, 180);');
    linea(brazos, 1817, 'input_message_content: {');
    linea(brazos, 1852, "_: 'inputMessageLiveLocation',");
    linea(brazos, 1854, 'heading: liveHeading(params.heading), live_period: period, proximity_alert_radius: 0 },');
  });
  it('contesta el objeto de `:4867` y se queda con la marca de la sesión', () => {
    linea(puente, 4867, 'answer.ok(object("id",Long.toString(message.id),"chatId",Long.toString(message.chatId),"expiresAt"');
    linea(brazos, 1863, 'if (abierta) Object.assign(abierta, { chat: target, message: message_id, period, expiresAt });');
    linea(brazos, 1865, 'return { id: String(message_id), chatId: target, expiresAt };');
    // `liveMessage`/`liveChat` de Android son aquí un hueco por sesión, no un campo del almacén.
    linea(mapa, 2080, "private readonly webLive = { chat: '', message: 0, period: 0, expiresAt: 0, pending: false };");
    linea(mapa, 2256, 'live: this.webLive,');
    linea(brazos, 96, 'live?: { chat: string; message: number; period: number; expiresAt: number; pending: boolean };');
  });
  it('apagar suelta la marca solo de su fila, como `:4921`', () => {
    linea(puente, 4915, 'private void stopLiveLocation(JSONObject p,Answer a)throws Exception{');
    linea(puente, 4921, 'if(liveMessage==id)stopLiveTracking();');
    linea(puente, 4922, 'new TdApi.EditMessageLiveLocation(message.chatId,id,null,null)');
    linea(brazos, 1576, "_: 'editMessageLiveLocation', chat_id: target, message_id, location: null, reply_markup: null");
    linea(brazos, 1579, "if (context.live && context.live.message === message_id) Object.assign(context.live, { chat: '', message: 0, period: 0, expiresAt: 0 });");
  });
});

describe('el sensor lo pone el navegador, y lo que no tiene no se finge', () => {
  it('la lectura viaja con la orden', () => {
    linea(lector, 13, "export const LOCATION_METHODS = new Set(['share.location', 'location.live.start']);");
    linea(lector, 30, "heading: typeof coords.heading === 'number' && Number.isFinite(coords.heading) ? coords.heading : 0,");
    linea(lector, 40, '{ enableHighAccuracy: true, timeout: POSITION_TIMEOUT_MS, maximumAge: 0 },');
    linea(puente, 4841, 'private android.location.Location lastFix(){');
    linea(puente, 4857, 'String estimate=String.format(java.util.Locale.ROOT,"%.5f, %.5f (±%.0f m)"');
  });
  it('decir «no» sigue siendo la rama de `:4869`, no un permiso inventado', () => {
    linea(puente, 4852, 'answer.fail(LiveLocationPolicy.NO_PERMISSION)');
    linea(puente, 4869, '}).setOnCancelListener(d->answer.ok(false)).show();');
    linea(lector, 36, 'if (error.code === error.PERMISSION_DENIED) resolve(null);');
    // El navegador no distingue «denegado» de «cancelado», así que el cable toma la rama de Android al cancelar.
    expect(text('../../api/src/telegram/web-extras.ts')).not.toContain('No se concedió permiso');
    expect(text('../../api/src/telegram/web-operations.ts')).not.toContain('Android no tiene una ubicación reciente');
  });
  it('el refresco con tictac no tiene con qué ejercitarse aquí', () => {
    linea(libreria, 39, 'TICK_MS = 6_000L;');
    linea(libreria, 43, 'PUSH_MIN_METERS = 12f;');
    linea(puente, 4881, 'private void armLiveUpdates(){');
    linea(puente, 4905, 'session.perform(new TdApi.EditMessageLiveLocation(chat,message,null,live),ignored->{');
    linea(puente, 4911, 'private void stopLiveTracking(){');
    // No hay espejo: sin sensor no hay nada que reempujar, y la fila comparte el primer fijado hasta que se apaga.
    expect(text('../../api/src/telegram/tdlib.ts')).not.toContain('armLiveUpdates');
    expect(text('../../api/src/telegram/web-store.ts')).not.toContain('liveTicker');
  });
});

describe('la pantalla y el andamio ya hacían su parte', () => {
  it('el menú de cuatro duraciones manda la orden y su tema sale de la sesión', () => {
    linea(aplicacion, 1205, "void run<LiveStart>('location.live.start',{period,reply:replyId||'0',silent})");
    linea(brazos, 1816, "topic_id: topicFor(context, target), options: sendOptions(params), reply_to: replyTo(params.reply),");
  });
  it('el andamio niega con la frase de la librería y usa las coordenadas del visitante', () => {
    linea(andamio, 2728, 'function designLiveLocationStart(params: Record<string, unknown>, state: State): LiveStart {');
    linea(andamio, 2733, 'if (liveShareOf(state)) throw new Error(LIVE_REFUSALS.already);');
    linea(andamio, 2736, 'if (!LIVE_DURATIONS.some(item => item.period === period)) throw new Error(LIVE_REFUSALS.badPeriod);');
    // Divergencia escrita: el andamio se rige por la lista del menú (`LiveLocationPolicy.java:29`) y el cable, por la
    // cota de `LiveLocationPolicy.java:61-63`, que es la que Android aplica. Un `period` de 120 se acepta en el
    // gateway y el andamio lo rechaza porque su menú no lo ofrece; `web-live.test.ts` mide el cable.
    linea(andamio, 2741, "? { latitude, longitude } : { latitude: 40.416775, longitude: -3.70379 };");
  });
  it('la tarjeta sigue siendo quien apaga lo que se compartió', () => {
    linea(ficha, 41, "await run?.('location.live.stop',{id:message.id})");
    linea(ficha, 52, 'Dejar de compartir');
  });
});
