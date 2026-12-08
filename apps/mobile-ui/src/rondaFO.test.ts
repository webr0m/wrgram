import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Ronda FO: los dos pares frágiles de lectura que quedaban, el estado emoji y las estadísticas de la comunidad.
 *
 * **Qué pasaba.** `apps/api/src/telegram/web-operations.ts:2105-2108` (como estaba antes de este lote) preguntaba
 * `getDefaultEmojiStatuses` y proyectaba `(result.emoji_statuses ?? result.statuses ?? []).map((s: any) => ({ emoji:
 * s.emoji ?? '', ...s }))`, pero `DefaultEmojiStatuses` no tiene ninguna de esas dos claves: trae `statuses`,
 * `topChatsStatuses` y `preinstalledDefaultEmojiStatuses`, y `statuses` son `EmojiStatus` —`{expirationDate, type}`—,
 * que no llevan ni `id` ni `media`. `contract.ts:233` pide `{id, emoji?, expiration?, media?}` y
 * `EmojiStatusSettings.tsx:151` pinta la lista, así que la pestaña salía con filas sin identificador y sin dibujo.
 * `groups.stats` (`:3040-3044`) era el `return result` pelado de la auditoría de la FK, con el `is_dark` elegido por
 * la pantalla (`boolean(params.dark, false)` en `:3042`): devolvía el `ChatStatistics` crudo de TDLib,
 * `GroupStatsPanel.tsx:35` exigía `Array.isArray(value.values)` y la pantalla se caía a «No se pudieron preparar las
 * estadísticas.» sin que Telegram hubiera fallado nada.
 *
 * **Por qué no se veía.** Por caminos distintos. `preview.ts` **sí** finge `groups.stats` (`:2422-2430`) y desde
 * `:2429` devuelve `statsSample(chat.type === 'channel')`, un muestrario con la forma del contrato cuya función vive
 * en `:3423`: en desarrollo la tarjeta se llenaba y el hueco estaba debajo, en el gateway. `emojiStatus.options` no
 * tiene brazo en el andamio —**0** ocurrencias de `emojiStatus` en los **3.787** renglones de `preview.ts`—, así que
 * la pestaña caía en el rechazo genérico de `:2628`, «Vista sintética: esta acción requiere una cuenta real en
 * Android», que suena a limitación del andamio y no a forma equivocada. Ninguno de los dos brazos tenía una sola
 * prueba en `web-operations.test.ts`.
 *
 * **Qué se copia.** `NativeBridge.java:318-346` entero: los tres pasos de `loadEmojiStatuses` (`:323-325`) encadenados
 * y fallando **hacia adelante** —cada `error->loadEmojiStatuses(...)`—, la criba de `addEmojiStatusIds:329` (distinto
 * de cero, menos de doscientas plazas, ninguna repetida), el `ids.put(...)` de `:325` que no pasa por esa criba, las
 * doscientas primeras para `GetCustomEmojiStickers` (`:333`) y la rama de error de `:336`, que contesta las filas sin
 * medios. Y `GroupChatStats.java:26-101`, su `NOT_A_COMMUNITY`/`NO_RIGHT`/`CHANGED`/`BROKEN` (`:27-30`), su
 * `explain:40-44`, sus dos reglas de honestidad (`put:83-88`) y las dos variantes aplanadas (`dto:46-81`), llamado
 * desde el brazo de `NativeBridge.java:887` en el orden del puente: chat, orden, cuenta a la vuelta, forma.
 *
 * **Qué no viaja.** `explain:43` devuelve el texto de Telegram tal cual para lo que no es 403; la web no publica ese
 * texto —`safeTdlibError` (`tdlib.ts:504`) lo sustituye por una frase suya—, así que el espejo cierra con
 * `STATS_BROKEN`. El nombre de los que más escriben sale de `userOf` (la caché de la sesión con su `getUser` de
 * reserva) y no del `session.user(id)` + `requestUser(id)` de `:887`, que en Android lanza sin esperar. Y el cuadro de
 * `emojiStatusState` no se toca: sigue en su brazo, que este lote solo baja las opciones.
 *
 * **Cero cuenta real.** Los dos pares son lectura, y está probada contra el `invoke` falseado del archivo de prueba:
 * no se abrió sesión ni se le pidió a Telegram ninguna estadística ni ningún estado emoji.
 */

const texto = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const bytes = (path: string) => readFileSync(new URL(path, import.meta.url)).length;
const veces = (fuente: string, aguja: string) => fuente.split(aguja).length - 1;
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const apiDir = '../../api/src/telegram/';

const puente = texto(`${javaDir}NativeBridge.java`).split('\n');
const estadisticas = texto(`${javaDir}GroupChatStats.java`).split('\n');
const tdapi = texto('../../mobile/android/tdlib/vendor/java/org/drinkless/tdlib/TdApi.java').split('\n');
const operaciones = texto(`${apiDir}web-operations.ts`).split('\n');
const espejo = texto(`${apiDir}web-statistics.ts`).split('\n');
const pruebaOperaciones = texto(`${apiDir}web-operations.test.ts`).split('\n');
const contrato = texto('./contract.ts').split('\n');
const estados = texto('./EmojiStatusSettings.tsx').split('\n');
const panel = texto('./GroupStatsPanel.tsx').split('\n');
const etiquetas = texto('./groupStats.ts').split('\n');
const andamio = texto('./preview.ts');
const validacion = texto('../../../docs/validation.md');
const torre = texto('../../../docs/web-tdlib.md');

const linea = (filas: string[], at: number, aguja: string) => {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : (filas.filter(candidate => candidate.includes(aguja)).length === 1 ? filas.find(candidate => candidate.includes(aguja)) : undefined));
  expect(fila, `el renglón ${at} dejó de decir: ${aguja}`).toContain(aguja);
  return fila!;
};
const tramo = (filas: string[], desde: number, hasta: number) => filas.slice(desde - 1, hasta).join('\n');

/** Las fichas de `GroupChatStats.java:54-70`, con el nombre que la pantalla sabe traducir. */
const CANAL = ['members', 'viewsPerPost', 'sharesPerPost', 'reactionsPerPost', 'viewsPerStory', 'sharesPerStory', 'reactionsPerStory', 'notifications'];
const GRUPO = ['members', 'messages', 'viewers', 'senders'];

describe('el puente: tres lecturas que fallan hacia adelante y una estadística aplanada', () => {
  it('los dos nombres del despacho caen en los dos renglones de siempre', () => {
    expect(puente.length - 1, 'NativeBridge.java cambió de renglón').toBe(5613);
    linea(puente, 318, 'private void emojiStatusOptions(Answer a){');
    linea(puente, 887, 'case "groups.stats":{TdApi.Chat statsChat=target(p);');
  });

  it('los tres pasos se piden uno detrás de otro y cada error reintenta con el siguiente', () => {
    linea(puente, 320, 'loadEmojiStatuses(0,ids,()->emojiStatusMedia(ids,a),a);');
    expect(linea(puente, 323, 'if(step==0)session.perform(new TdApi.GetDefaultEmojiStatuses()'), 'el primer paso falla hacia el segundo').toContain('error->loadEmojiStatuses(1,ids,done,a)');
    expect(linea(puente, 324, 'else if(step==1)session.perform(new TdApi.GetThemedEmojiStatuses()'), 'y el segundo hacia el tercero').toContain('error->loadEmojiStatuses(2,ids,done,a)');
    expect(linea(puente, 325, 'else if(step==2)session.perform(new TdApi.GetRecentEmojiStatuses()'), 'el tercero no criba nada').toContain('ids.put(((TdApi.EmojiStatusTypeCustomEmoji)status.type).customEmojiId,status.expirationDate)');
    linea(puente, 326, 'else done.run();');
  });

  it('la criba es de los dos primeros pasos, y el tope son doscientas plazas', () => {
    linea(puente, 329, 'if(source==null)return;for(long id:source)if(id!=0&&ids.size()<200&&!ids.containsKey(id))ids.put(id,expiration==null?0:expiration);');
    linea(puente, 332, 'if(ids.isEmpty()){a.ok(new JSONArray());return;}');
    linea(puente, 333, 'long[] list=new long[Math.min(ids.size(),200)];');
    expect(veces(puente.join('\n'), 'ids.size()<200'), 'el tope se comprueba una sola vez, en la criba').toBe(1);
  });

  it('la media puede faltar sin romper la respuesta, y la fila es id, caducidad, media y emoji', () => {
    expect(linea(puente, 335, 'java.util.HashMap<Long,TdApi.Sticker> media=new java.util.HashMap<>();').trim(), 'el identificador sale de `customEmojiId`').toContain('if(customEmojiId(sticker)>0)media.put(customEmojiId(sticker),sticker)');
    linea(puente, 336, '},error->{try{a.ok(emojiStatusDtos(ids,new java.util.HashMap<>()));}catch(Exception ignored){a.fail("No se pudieron preparar los estados emoji.");}});');
    linea(puente, 341, 'JSONObject item=object("id",String.valueOf(entry.getKey()),"expiration",entry.getValue()==null?0:entry.getValue());');
    linea(puente, 342, 'TdApi.Sticker sticker=media.get(entry.getKey());if(sticker!=null){JSONObject file=dto.sticker(sticker);if(file!=null)item.put("media",file);item.put("emoji",sticker.emoji);}');
    expect(veces(puente.join('\n'), '"No se pudieron preparar los estados emoji."'), 'la misma frase en las dos ramas de `emojiStatusMedia`').toBe(2);
  });

  it('el brazo de estadísticas mira el chat antes de preguntar y la cuenta a la vuelta', () => {
    const brazo = linea(puente, 887, 'case "groups.stats":');
    for (const aguja of [
      'if(!(statsChat.type instanceof TdApi.ChatTypeSupergroup)){a.fail(GroupChatStats.NOT_A_COMMUNITY);break;}',
      'session.perform(new TdApi.GetChatStatistics(statsChat.id,false),stats->{',
      'if(destroyed||!currentAccount()||statsOwner!=session.selfId){a.fail(GroupChatStats.CHANGED);return;}',
      'GroupChatStats.dto(stats,id->{TdApi.User statsUser=session.user(id);if(statsUser==null)session.requestUser(id);',
      'return statsName==null?"Usuario de Telegram":statsName;',
      'if(statsValue==null){a.fail(GroupChatStats.BROKEN);return;}',
      'text->a.fail(GroupChatStats.explain(text))',
    ]) expect(brazo, `el brazo dejó de hacer: ${aguja}`).toContain(aguja);
  });

  it('`GroupChatStats.java` pone las cuatro frases, las dos reglas y las dos variantes', () => {
    expect(estadisticas.length - 1, 'GroupChatStats.java cambió de renglón').toBe(101);
    const frases: [number, string][] = [[27, 'NOT_A_COMMUNITY = "Las estadísticas solo existen en supergrupos y canales."'], [28, 'NO_RIGHT = "Telegram no concede a esta cuenta el permiso'], [29, 'CHANGED = "La cuenta cambió. Vuelve a abrir la conversación."'], [30, 'BROKEN = "No se pudieron preparar las estadísticas."'], [41, 'if (error == null || error.isEmpty()) return BROKEN;'], [42, 'if (error.contains("(403)")) return NO_RIGHT;'], [43, 'return error;']];
    for (const [at, aguja] of frases) linea(estadisticas, at, aguja);
    linea(estadisticas, 50, 'if (value instanceof TdApi.ChatStatisticsChannel) {');
    linea(estadisticas, 63, '} else if (value instanceof TdApi.ChatStatisticsSupergroup) {');
    linea(estadisticas, 77, '} else return null;');
    linea(estadisticas, 78, 'out.put("values", cards);');
    linea(estadisticas, 84, 'if (value == null || !Double.isFinite(value.value)) return;');
    linea(estadisticas, 86, 'if (Double.isFinite(value.previousValue)) card.put("previous", value.previousValue);');
    linea(estadisticas, 93, 'if (period.startDate <= 0 || period.endDate <= 0) return;');
    linea(estadisticas, 99, 'return String.format(Locale.ROOT, "%04d-%02d-%02d", value / 10000, value / 100 % 100, value % 100);');
  });
});

describe('el espejo web: el módulo nuevo y los dos brazos que delegan', () => {
  it('`web-statistics.ts` pesa lo medido y abre con la importación de siempre', () => {
    expect(espejo.length - 1, 'web-statistics.ts cambió de renglón').toBe(117);
    expect(bytes(`${apiDir}web-statistics.ts`), 'el espejo pesa lo que dice la ficha').toBe(6_939);
    linea(espejo, 1, "import type { TdValue } from './web-text';");
    expect((espejo.join('\n').match(/_:\s*'/g) ?? []).length, 'el espejo no habla con TDLib: el portón no lo cuenta como archivo que llama').toBe(0);
  });

  it('las cuatro frases son las cuatro de Android, palabra por palabra', () => {
    const delEspejo = espejo.filter(fila => /^export const STATS_/.test(fila)).map(fila => fila.match(/'(.+)';/)![1]!);
    const delPuente = estadisticas.filter(fila => /public static final String (NOT_A_COMMUNITY|NO_RIGHT|CHANGED|BROKEN)/.test(fila)).map(fila => fila.match(/"(.+)";/)![1]!);
    expect(delEspejo, 'mismo orden y mismo texto').toEqual(delPuente);
    expect(delEspejo.length, 'cuatro frases').toBe(4);
  });

  it('el 403 se traduce, el vacío es `BROKEN` y el resto no se reenvía', () => {
    linea(espejo, 39, 'if (!texto) return STATS_BROKEN; // `:41`');
    linea(espejo, 40, "if (texto.includes('(403)') || /\\b403\\b/.test(texto)) return STATS_NO_RIGHT; // `:42`");
    linea(espejo, 41, 'return STATS_BROKEN; // `:43` devolvería el texto de Telegram; la web no lo publica.');
    expect(texto(`${apiDir}tdlib.ts`).split('\n')[505], 'la web no publica el texto de Telegram').toContain('No se muestran datos privados del error');
  });

  it('sin número acabado no hay ficha, y sin `previous` acabado no hay crecimiento', () => {
    linea(espejo, 49, 'if (typeof actual !== \'number\' || !Number.isFinite(actual)) return; // `:84`');
    linea(espejo, 52, 'if (typeof anterior === \'number\' && Number.isFinite(anterior)) card.previous = anterior; // `:86`');
    expect(veces(espejo.join('\n'), "statsCard(cards, '"), 'las once fichas de las dos variantes salen de la misma criba').toBe(11);
  });

  it('las fichas tienen el nombre que la pantalla sabe traducir y en el orden del puente', () => {
    const delCanal = [...tramo(espejo, 96, 102).matchAll(/statsCard\(cards, '(\w+)'/g)].map(match => match[1]!);
    expect([...delCanal, linea(espejo, 104, "id: 'notifications'").match(/id: '(\w+)'/)![1]!], 'las ocho del canal, `GroupChatStats.java:54-62`').toEqual(CANAL);
    expect([...tramo(espejo, 108, 111).matchAll(/statsCard\(cards, '(\w+)'/g)].map(match => match[1]!), 'las cuatro del grupo, `:67-70`').toEqual(GRUPO);
  });

  it('el periodo se poda con ceros, la tabla salta la fila nula y la forma no se inventa', () => {
    linea(espejo, 65, 'if (typeof from !== \'number\' || typeof to !== \'number\' || from <= 0 || to <= 0) return;');
    linea(espejo, 59, 'return `${String(Math.floor(day / 10000)).padStart(4, \'0\')}-${String(Math.floor(day / 100) % 100).padStart(2, \'0\')}-${String(day % 100).padStart(2, \'0\')}`;');
    linea(espejo, 74, 'if (!sender) continue; // `:72`');
    linea(espejo, 76, "name: await nombre(String(sender.user_id ?? '')),");
    linea(espejo, 93, "if (value?._ === 'chatStatisticsChannel') { // `TdApi.java:18868`");
    linea(espejo, 105, "} else if (value?._ === 'chatStatisticsSupergroup') { // `:18740`");
    linea(espejo, 113, '} else return undefined; // `:77`');
    linea(tdapi, 18868, 'public static class ChatStatisticsChannel extends ChatStatistics {');
    linea(tdapi, 18740, 'public static class ChatStatisticsSupergroup extends ChatStatistics {');
    linea(tdapi, 18796, 'public ChatStatisticsMessageSenderInfo[] topSenders;');
    linea(tdapi, 19188, 'public static class ChatStatisticsMessageSenderInfo extends Object {');
  });

  it('los dos brazos delegan sin mover su renglón y la forma cruda desapareció', () => {
    const despacho = operaciones.join('\n');
    linea(operaciones, 2119, "case 'emojiStatus.options': {");
    linea(operaciones, 2121, 'return await emojiStatusOptionsDto(context);');
    linea(operaciones, 3054, "case 'groups.stats': {");
    linea(operaciones, 3057, 'return await communityStatsDto(context, target);');
    expect(veces(despacho, 'result.emoji_statuses'), 'la clave que `DefaultEmojiStatuses` no tiene').toBe(0);
    expect(veces(despacho, 'is_dark: boolean(params.dark'), 'el visitante no elige el modo oscuro: `NativeBridge.java:887` pasa `false`').toBe(0);
    expect(veces(despacho, "'chatStatisticsChannel'"), 'la forma vive en el espejo, no en el despacho').toBe(0);
    expect(veces(despacho, 'emojiStatusOptionsDto(context)'), 'una sola delegación de estados emoji').toBe(1);
    expect(veces(despacho, 'communityStatsDto(context, target)'), 'una sola delegación de estadísticas').toBe(1);
  });
});

describe('el gateway: las cuatro funciones nuevas, por debajo de la última aguja', () => {
  it('pesa lo medido y las agujas de posición de las rondas anteriores siguen en su renglón', () => {
    expect(operaciones.length - 1).toBe(5542); // FO: ochenta y dos renglones nuevos, todos por debajo de `giftCodeCreator`. FP: los dos brazos caben en los renglones que ya ocupaban y sus dos ayudantes bajan de `communityStatsDto`: 46 renglones y 3.919 bytes. FQ: el canje pregunta dentro de la ficha y su brazo baja dieciocho renglones nuevos (1.696 bytes) por debajo de la última aguja citada.
    expect(bytes(`${apiDir}web-operations.ts`)).toBe(374001); // FO: lo mismo en bytes. FP: lo mismo en bytes. FQ: el canje pregunta dentro de la ficha y su brazo baja dieciocho renglones nuevos (1.696 bytes) por debajo de la última aguja citada.FT: el trabajo ajeno de transferencias escribe 240 bytes encima del despacho sin abrir renglón.
    linea(operaciones, 27, "import { scopeSave, scopesRead } from './web-scopes';");
    linea(operaciones, 2654, 'const target = await forumChat(context, params)'); // FK
    linea(operaciones, 5269, 'async function forumChat(context: WebOperationContext, params: TdValue): Promise<string> {');
    linea(operaciones, 5287, 'async function premiumStateDto(context: WebOperationContext): Promise<TdValue> {');
    linea(operaciones, 5333, 'function customEmojiSearchDto(context: WebOperationContext, result: TdValue): TdValue[] {');
    linea(operaciones, 5372, 'async function giftCodeCreator(context: WebOperationContext, sender: TdValue): Promise<string> {');
    expect(linea(operaciones, 5379, '}'), '`giftCodeCreator` sigue cerrando en su renglón').toBe('}');
  });

  it('la criba copia `addEmojiStatusIds` y el paso de los recientes no pasa por ella', () => {
    linea(operaciones, 5388, 'function emojiStatusAdd(ids: Map<string, number>, list: unknown, expira: number): void {');
    linea(operaciones, 5391, "if (!/^[1-9][0-9]{0,18}$/.test(key) || ids.size >= 200 || ids.has(key)) continue;");
    expect(veces(tramo(operaciones, 5424, 5425), 'emojiStatusAdd('), 'los dos primeros pasos usan la criba').toBe(2);
    expect(veces(tramo(operaciones, 5427, 5434), 'emojiStatusAdd('), 'los recientes se escriben directo, como en `:325`').toBe(0);
    linea(operaciones, 5429, "if (status?.type?._ === 'emojiStatusTypeCustomEmoji') ids.set(String(status.type.custom_emoji_id ?? '0'), Math.trunc(Number(status.expiration_date ?? 0)) || 0);");
  });

  it('las tres lecturas van en el orden del puente, con su tope y su cuarta de medios', () => {
    linea(operaciones, 5424, "try { emojiStatusAdd(ids, (await context.invoke({ _: 'getDefaultEmojiStatuses' })).custom_emoji_ids, 0); } catch { /* `:323` */ }");
    linea(operaciones, 5425, "try { emojiStatusAdd(ids, (await context.invoke({ _: 'getThemedEmojiStatuses' })).custom_emoji_ids, 0); } catch { /* `:324` */ }");
    linea(operaciones, 5427, "const recientes = await context.invoke({ _: 'getRecentEmojiStatuses' });");
    linea(operaciones, 5432, "if (!ids.size) return []; // `:332`");
    linea(operaciones, 5435, "const stickers = await context.invoke({ _: 'getCustomEmojiStickers', custom_emoji_ids: [...ids.keys()].slice(0, 200) }); // `:333-334`");
    linea(operaciones, 5441, "catch { /* `:336`: sin medios se contesta igual */ }");
    linea(operaciones, 5442, 'return emojiStatusDtos(context, ids, medias);');
    expect(veces(tramo(operaciones, 5422, 5443), 'catch {'), 'cuatro brazos que fallan hacia adelante, como los del puente').toBe(4);
  });

  it('la fila sale con las cuatro claves del contrato y la media se registra', () => {
    linea(operaciones, 5397, 'function emojiStatusDtos(context: WebOperationContext, ids: Map<string, number>, medias: Map<string, TdValue>): TdValue[] {');
    linea(operaciones, 5400, 'const row: TdValue = { id, expiration: Number.isFinite(expira) ? expira : 0 };');
    linea(operaciones, 5405, "if (typeof sticker.emoji === 'string') row.emoji = sticker.emoji;");
    linea(operaciones, 5411, 'context.publishImages?.(rows.map((row: TdValue) => row.media as WebMedia | undefined));');
    expect(linea(operaciones, 5400, 'const row: TdValue = { id, expiration:'), '`contract.ts:233`: las dos claves que la fila siempre tiene').toContain('Number.isFinite(expira) ? expira : 0 };');
    expect(tramo(operaciones, 5397, 5406), '`NativeBridge.java:342`: `media` y `emoji` solo dentro del `if (sticker != null)`').toContain('if (sticker) {');
  });

  it('el brazo de la comunidad hace las cuatro cosas del puente, en su orden', () => {
    const cuerpo = tramo(operaciones, 5452, 5460);
    expect(cuerpo.indexOf('context.chatOf'), 'el chat, antes que Telegram').toBeLessThan(cuerpo.indexOf("'getChatStatistics'"));
    expect(cuerpo.indexOf("'getChatStatistics'"), 'la cuenta se compara a la vuelta').toBeLessThan(cuerpo.indexOf('STATS_CHANGED'));
    expect(cuerpo.indexOf('STATS_CHANGED'), 'y la forma al final').toBeLessThan(cuerpo.indexOf('groupStatsDto'));
    linea(operaciones, 5455, "if (chat?.type?._ !== 'chatTypeSupergroup') invalid(STATS_NOT_A_COMMUNITY);");
    expect(linea(operaciones, 5456, "is_dark: false"), '`NativeBridge.java:887` fija el modo claro').toContain('invalid(statsExplain(error))');
    linea(operaciones, 5458, 'const plano = await groupStatsDto(crudo, async (userId: string) => personName(await userOf(context, userId)));');
    linea(operaciones, 5459, 'if (!plano) invalid(STATS_BROKEN);');
    linea(operaciones, 5460, 'return plano;');
  });

  it('ningún verbo se inventa: los cinco están en el `TdApi` con su firma', () => {
    linea(tdapi, 126817, 'public static class GetDefaultEmojiStatuses extends Function<EmojiStatusCustomEmojis> {');
    linea(tdapi, 136047, 'public static class GetThemedEmojiStatuses extends Function<EmojiStatusCustomEmojis> {');
    linea(tdapi, 133407, 'public static class GetRecentEmojiStatuses extends Function<EmojiStatuses> {');
    linea(tdapi, 126613, 'public static class GetCustomEmojiStickers extends Function<Stickers> {');
    linea(tdapi, 125670, 'public static class GetChatStatistics extends Function<ChatStatistics> {');
    linea(tdapi, 24686, 'public static class EmojiStatusTypeCustomEmoji extends EmojiStatusType {');
    linea(tdapi, 82333, 'public static class StickerFullTypeCustomEmoji extends StickerFullType {');
  });
});

describe('la pantalla y el contrato: la fila del estado y la ficha con nombre', () => {
  it('el contrato compartido declara la fila del estado y la estadística aplanada', () => {
    expect(contrato.length - 1, 'contract.ts cambió de renglón').toBe(256);
    linea(contrato, 233, 'export interface EmojiStatusOption { id:string; emoji?:string; expiration?:number; media?:Media }');
    linea(contrato, 250, 'export interface ChatStatCard {id:string;value:number;previous?:number}');
    linea(contrato, 252, "export interface CommunityStats {kind:'channel'|'group';from?:string;to?:string;values:ChatStatCard[];top:ChatStatSender[]}");
  });

  it('la pestaña de estados pinta `options` tal cual, sin adivinar ninguna clave', () => {
    expect(estados.length - 1, 'EmojiStatusSettings.tsx cambió de renglón').toBe(210);
    linea(estados, 55, "? request<EmojiStatusOption[]>('emojiStatus.options').then(result => {if (seq===generation.current) setOptions(result);})");
    linea(estados, 151, "const items = pack?.items ?? (view==='status' ? options : []);");
    expect(veces(estados.join('\n'), "'emojiStatus.options'"), 'una sola lectura de opciones').toBe(1);
  });

  it('el panel de estadísticas exige la lista de fichas y solo tabla si es grupo', () => {
    expect(panel.length - 1, 'GroupStatsPanel.tsx cambió de renglón').toBe(82);
    linea(panel, 33, "const value = await request<CommunityStats>('groups.stats', { id: chat.id });");
    linea(panel, 35, "if (!value || !Array.isArray(value.values)) throw new Error(t('No se pudieron preparar las estadísticas.'));");
    linea(panel, 47, 'const cards = stats ? readableStats(stats.values, stats.kind) : [];');
    linea(panel, 48, "const top = stats && stats.kind === 'group' ? stats.top : [];");
    expect(veces(panel.join('\n'), "'groups.stats'"), 'una sola lectura de estadísticas').toBe(1);
  });

  it('las etiquetas viven en la pantalla y el gateway no puede inventar una tercera', () => {
    expect(etiquetas.length - 1, 'groupStats.ts cambió de renglón').toBe(82);
    linea(etiquetas, 15, 'export const STATS_LABELS: Record<string, string> = {');
    const idsDe = (fila: string) => [...fila.matchAll(/'(\w+)'/g)].map(match => match[1]!);
    expect(idsDe(linea(etiquetas, 30, 'export const CHANNEL_STAT_IDS')), '`groupStats.ts:30`: las ocho del canal, en su orden').toEqual(CANAL);
    expect(idsDe(linea(etiquetas, 33, 'export const GROUP_STAT_IDS')), '`groupStats.ts:33`: las cuatro del grupo, en su orden').toEqual(GRUPO);
    const conocidas = [...tramo(etiquetas, 16, 26).matchAll(/^ {2}(\w+):/gm)].map(match => match[1]!);
    expect(conocidas.length, 'una etiqueta por ficha, y las dos listas comparten `members`').toBe(new Set([...CANAL, ...GRUPO]).size);
    expect([...new Set([...CANAL, ...GRUPO])].filter(id => !conocidas.includes(id)), 'toda ficha que escribe el espejo tiene nombre en la pantalla').toEqual([]);
    const delEspejo = espejo.filter(fila => /^export const STATS_(NOT_A_COMMUNITY|NO_RIGHT)/.test(fila)).map(fila => fila.match(/'(.+)';/)![1]!);
    expect([linea(etiquetas, 37, 'notCommunity').match(/'([^']+)'/)![1]!, linea(etiquetas, 38, 'noRight').match(/'([^']+)'/)![1]!], 'las dos negativas que la pantalla ya tenía son las dos del espejo').toEqual(delEspejo);
  });
});

describe('el andamio: por qué esto no se veía roto en desarrollo', () => {
  it('`groups.stats` tiene muestrario con forma y `emojiStatus.options` no tiene brazo', () => {
    expect(veces(andamio, "if (method === 'groups.stats') {"), 'el andamio finge la estadística').toBe(1);
    expect(andamio).toContain('return statsSample(chat.type === \'channel\');');
    expect(andamio).toContain("if (!isSupergroupOrChannel(chat)) throw new Error(STATS_REFUSALS.notCommunity);");
    expect(veces(andamio, 'emojiStatus'), 'ningún estado emoji se finge: la pestaña cae en el rechazo genérico').toBe(0);
    expect(andamio).toContain("throw new Error('Vista sintética: esta acción requiere una cuenta real en Android. No se ha enviado nada.');");
    // La numeración de `preview.ts` la mueve cada ronda de interfaz, así que las agujas son de contenido.
  });
});

describe('la prueba del gateway, el portón y las fichas', () => {
  it('`web-operations.test.ts` cubre la pareja en nueve pruebas', () => {
    expect(pruebaOperaciones.length - 1).toBe(5497); // FO: nueve casos nuevos por debajo del bloque de la FN, que sigue en 5.039-5.157. FP: la FP añade su bloque de nueve casos: 125 renglones; FP: la FP une su import en el renglón de arriba y baja un renglón. FQ: las cuatro pruebas del canje, por debajo del bloque de la FP: 30 renglones y 2.273 bytes.
    expect(bytes(`${apiDir}web-operations.test.ts`)).toBe(402663); // FO: lo mismo en bytes. FP: lo mismo en bytes: 12.213. FQ: las cuatro pruebas del canje, por debajo del bloque de la FP: 30 renglones y 2.273 bytes.FT: el trabajo ajeno añade dos bytes a la prueba del despacho.
    linea(pruebaOperaciones, 5171, "describe('ronda FO · los estados emoji que la cuenta puede ponerse y las estadísticas de la comunidad', () => {");
    const bloque = tramo(pruebaOperaciones, 5171, 5_311);
    expect(veces(bloque, '  it('), 'nueve pruebas').toBe(9);
    expect(bloque).toContain("expect(leer.mock.calls.map(([q]) => q._), '`NativeBridge.java:318-337`: tres lecturas y la media, en ese orden y ninguna repetida')");
    expect(bloque).toContain("expect(Object.keys(answer[0]), '`:341-342`: la fila es id, caducidad, media y emoji, y en este orden').toEqual(['id', 'expiration', 'media', 'emoji']);");
    expect(bloque).toContain("expect(sent(desbordado, 'getCustomEmojiStickers').custom_emoji_ids, '`emojiStatusMedia:333`: `new long[Math.min(ids.size(),200)]`').toHaveLength(200);");
    expect(bloque).toContain("expect(veces(leer, 'getChatStatistics'), '`NativeBridge.java:887`: el chat se mira antes de preguntarle a Telegram').toBe(0);");
    expect(bloque).toContain("expect(Object.keys(answer), '`contract.ts:252`: kind, periodo, fichas y tabla, y ninguna clave de TDLib').toEqual(['kind', 'from', 'to', 'values', 'top']);");
    expect(bloque).toContain("expect(veces(leer, 'getUser'), 'el nombre sale de la caché de la sesión, como el `session.user(id)` de `:887`').toBe(2);");
  });

  it('el bloque de la FN no se movió', () => {
    linea(pruebaOperaciones, 5051, "describe('ronda FN · los ajustes que Telegram guarda por tipo de chat', () => {");
    expect(tramo(pruebaOperaciones, 5051, 5_169).split('\n').length, 'el bloque de la FN sigue en sus ciento diecinueve renglones').toBe(119);
  });

  it('el cotejo sube lo que sube: tres llamadas nuevas y dos verbos que no se mandaban', () => {
    for (const archivo of ['rondaIV.test.ts', 'rondaV.test.ts', 'rondaVI.test.ts']) {
      expect(texto(`${apiDir}${archivo}`), `${archivo} dejó de contar los estados emoji`).toContain('840 llamadas en 44 archivos (467 tipos, 287 verbos de 1076)'); // FP: el cotejo sube a 822 llamadas en 43 archivos: cuatro del espejo, dos del brazo, y se cae la `setChatBackground`.
    }
    expect(texto('./rondaII.test.ts'), 'la suma del árbol').toContain("'llamadas `_:` del árbol').toBe(840)"); // FP: la FP suma las seis llamadas del espejo y del brazo y resta la del chat.
    expect(texto('./rondaII.test.ts'), 'el espejo no escribe órdenes, así que no estrena archivo').toContain("'archivos del gateway con llamadas TDLib').toBe(29)"); // FP: la FP estrena `web-backgrounds.ts`, que escribe cuatro.
    expect(texto('./rondaII.test.ts'), 'la lista de la criba').toContain("'la lista de la criba incluye el módulo WebRTC').toBe(44)"); // FP: la criba registra el espejo de los fondos.
    expect(texto('./rondaII.test.ts'), 'los verbos con brazo').toContain('las 283 órdenes de primer nivel');
    expect(texto('./rondaII.test.ts'), 'los tipos').toContain('los 460 tipos existen'); // FP: la FP aporta cinco tipos y saca uno.
    expect(texto('./rondaFN.test.ts'), 'la FN sigue midiendo el cotejo de su turno').toContain('840 llamadas en 44 archivos (467 tipos, 287 verbos de 1076)'); // FP: el cotejo sube a 822 llamadas en 43 archivos: cuatro del espejo, dos del brazo, y se cae la `setChatBackground`.
  });

  it('la ficha de la ronda existe y la torre cede el turno', () => {
    expect(validacion).toContain('### Ronda FO web · el estado emoji y las estadísticas de la comunidad salen con forma · 30 de noviembre de 2026');
    const ejecutado = validacion.split('## Ejecutado')[1]!.split('\n## ')[0]!;
    expect(ejecutado).toContain('(ronda FO)');
    const nuevo = torre.indexOf('Antes de FP, el bloque más reciente baja al gateway los dos brazos de lectura que quedaban frágiles (ronda FO)'); // FP: la torre cede el turno y la aguja sigue la frase nueva.
    const cedido = torre.indexOf('Antes de FO, el bloque más reciente baja al gateway los dos brazos de los alcances de notificación (ronda FN)');
    expect(nuevo, 'el párrafo nuevo de la torre').toBeGreaterThanOrEqual(0);
    expect(cedido, 'el párrafo de la FN cede el turno').toBeGreaterThan(nuevo);
  });

  it('la deuda que FO deja escrita son los dos pares que quedan', () => {
    const parrafo = torre.split('\n').find(fila => fila.startsWith('Antes de FP, el bloque más reciente baja al gateway los dos brazos de lectura que quedaban frágiles (ronda FO)')); // FP: la torre cede el turno y la aguja sigue la frase nueva.
    expect(parrafo, 'el párrafo de la FO').toBeTruthy();
    for (const par of ['premium.gift.apply', 'backgrounds.list']) expect(parrafo!, `la deuda de ${par} sigue nombrada`).toContain(par);
    expect(parrafo!, 'dos pares, no cuatro').toContain('dos pares gateway↔interfaz siguen frágiles');
    expect(torre).toContain('cuatro pares gateway↔interfaz siguen frágiles'); // FN: su frase se queda en su párrafo histórico
  });
});
