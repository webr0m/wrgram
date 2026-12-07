import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (url: string) => readFileSync(new URL(url, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const java = (name: string) => read(`../../mobile/android/app/src/main/java/cc/webrom/wrgram/${name}.java`);
const line = (source: string, at: number) => {
  const entry = source.split('\n')[at - 1];
  if (entry === undefined) throw new Error(`La línea ${at} no existe`);
  return entry;
};

/** El cuerpo de un método Java: desde la firma hasta la llave que lo cierra al mismo nivel. */
const body = (source: string, start: string) => {
  const open = source.indexOf(start);
  if (open < 0) throw new Error(`No se encuentra ${start}`);
  const brace = source.indexOf('{', open);
  let depth = 0;
  for (const [index, character] of source.slice(brace).split('').entries()) {
    if (character === '{') depth++;
    if (character === '}' && --depth === 0) return source.slice(brace, brace + index + 1);
  }
  throw new Error(`Llave sin cerrar tras ${start}`);
};

/** El trozo de un archivo entre dos anclas, para mirar un solo método o una sola rama de una muestra. */
const slice = (source: string, from: string, to: string) => {
  const start = source.indexOf(from);
  const end = source.indexOf(to, start + from.length);
  if (start < 0 || end < 0) throw new Error(`No se cierra ${from}`);
  return source.slice(start, end);
};

const CHANNEL_IDS = ['members', 'viewsPerPost', 'sharesPerPost', 'reactionsPerPost', 'viewsPerStory', 'sharesPerStory', 'reactionsPerStory', 'notifications'];
const GROUP_IDS = ['members', 'messages', 'viewers', 'senders'];

describe('ronda CA · las estadísticas de una comunidad las dice una sola vez el mismo contrato', () => {
  const shared = java('GroupChatStats');
  const bridge = java('NativeBridge');
  const policy = java('BridgePolicy');
  const webStats = read('../../api/src/telegram/web-statistics.ts');
  const webOperations = read('../../api/src/telegram/web-operations.ts');
  const catalog = read('./groupStats.ts');
  const sample = read('./preview.ts');

  it('las tres capas se reparten el cable: orden en la lista, brazo en cada host, entrada en la pantalla', () => {
    expect(policy).toContain('"groups.stats"');
    expect(line(bridge, 887)).toContain('case "groups.stats":');
    expect(line(bridge, 887)).toContain('new TdApi.GetChatStatistics(statsChat.id,false)');
    expect(line(bridge, 887)).toContain('GroupChatStats.dto(stats,');
    expect(read('../../api/src/telegram/rpc.ts')).toContain("'groups.stats'");
    expect(webOperations).toContain("case 'groups.stats':");
    expect(webOperations).toContain('communityStatsDto(context, target)');
    // La pantalla compartida pide las estadísticas al mismo gateway en web y Android.
    const app = read('./App.tsx');
    const statsMenu = app.split('\n').find(row => row.includes('label="Estadísticas"'));
    expect(statsMenu).toContain("chat.supergroup===true||chat.type==='channel'");
    expect(statsMenu).toContain('setStatsChat(chat)');
    expect(app).toContain('<GroupStatsPanel chat={statsChat}');
    // Y ningún archivo se movió de su aguja sin que la ronda lo sepa. Las longitudes se miden hoy sobre el texto
    // en disco, incluidos los desplazamientos que acumularon CH-A, CH-A2 y CT.
    expect(bridge.split('\n').length - 1).toBe(5613);
    expect(policy.split('\n').length - 1).toBe(62);
    expect(app.split('\n').length - 1).toBe(1620);
    expect(read('./contract.ts').split('\n').length - 1).toBe(256);
  });

  it('las fichas de cada forma son las del catálogo, en su orden y en las dos bibliotecas', () => {
    const dto = body(shared, 'public static JSONObject dto(TdApi.ChatStatistics value');
    const javaChannel = [...slice(dto, 'TdApi.ChatStatisticsChannel channel =', 'TdApi.ChatStatisticsSupergroup group =')
      .matchAll(/put\(cards, "([A-Za-z]+)"/g)].map(hit => hit[1]);
    expect(javaChannel).toEqual(CHANNEL_IDS.slice(0, 7));
    expect(shared).toContain('cards.put(new JSONObject().put("id", "notifications").put("value"');
    const javaGroup = [...slice(dto, 'TdApi.ChatStatisticsSupergroup group =', 'out.put("values"').matchAll(/put\(cards, "([A-Za-z]+)"/g)].map(hit => hit[1]);
    expect(javaGroup).toEqual(GROUP_IDS);

    const statsDto = slice(webStats, 'export async function groupStatsDto(', '\n}');
    for (const id of CHANNEL_IDS) expect(statsDto, id).toContain(`'${id}'`);
    for (const id of GROUP_IDS) expect(statsDto, id).toContain(`'${id}'`);
    expect(statsDto).toContain('statsTop(value.top_senders, nombre)');

    // El catálogo español es la misma lista, y es el único sitio donde vive una etiqueta.
    expect(catalog).toContain(`export const CHANNEL_STAT_IDS = ['${CHANNEL_IDS.join("', '")}'];`);
    expect(catalog).toContain(`export const GROUP_STAT_IDS = ['${GROUP_IDS.join("', '")}'];`);
    // Windows no mantiene un segundo DTO MTProto: la PWA reutiliza este contrato compartido.
    expect(statsDto).toContain("out.kind = 'channel'");
    expect(statsDto).toContain("out.kind = 'group'");
  });

  it('lo que Telegram no contesta se omite, y el periodo anterior solo viaja si la biblioteca lo sabe', () => {
    const put = body(shared, 'private static void put(JSONArray cards');
    expect(put).toContain('if (value == null || !Double.isFinite(value.value)) return;');
    expect(put).toContain('if (Double.isFinite(value.previousValue)) card.put("previous", value.previousValue);');
    const card = slice(webStats, 'function statsCard(', 'async function statsTop(');
    expect(card).toContain("if (typeof actual !== 'number' || !Number.isFinite(actual)) return;");
    expect(card).toContain("if (typeof anterior === 'number' && Number.isFinite(anterior)) card.previous = anterior;");
    // El porcentaje no tiene pasado y su valor se omite si no es finito.
    expect(webStats).toContain("const porcentaje = value.enabled_notifications_percentage;");
    expect(webStats).toContain("cards.push({ id: 'notifications', value: porcentaje })");
    expect(line(shared, 62)).toContain('cards.put(new JSONObject().put("id", "notifications").put("value"');
    // Y la muestra de diseño repite la regla: siete fichas con su anterior y las notificaciones solas.
    const channelSample = slice(sample, "kind: 'channel'", "kind: 'group'");
    expect([...channelSample.matchAll(/\{ id: '([A-Za-z]+)'/g)].map(hit => hit[1])).toEqual(CHANNEL_IDS);
    expect(channelSample).toContain("{ id: 'notifications', value: 64.5 }");
    expect([...channelSample.matchAll(/previous:/g)].length).toBe(7);
    // La muestra del grupo termina donde empieza el muestrario de Mini Apps de la DP: las seis identidades también
    // llevan su `id`, y contarlas aquí sería mezclar dos catálogos.
    const groupSample = slice(sample, "kind: 'group'", 'const MINI_APPS');
    expect([...groupSample.matchAll(/\{ id: '([A-Za-z]+)'/g)].map(hit => hit[1])).toEqual(GROUP_IDS);
    expect([...groupSample.matchAll(/\{ name: /g)].length).toBe(3);
    expect(groupSample).toContain('name: ROSTER_UNKNOWN_NAME');
  });

  it('el periodo se escribe como fecha y con ceros no hay fecha que escribir', () => {
    const range = body(shared, 'private static void putRange');
    expect(range).toContain('if (period.startDate <= 0 || period.endDate <= 0) return;');
    expect(body(shared, 'private static String day')).toContain('"%04d-%02d-%02d"');
    const period = body(webStats, 'function statsRange(');
    expect(period).toContain("typeof from !== 'number' || typeof to !== 'number' || from <= 0 || to <= 0");
    expect(period).toContain('out.from = statsDay(from)');
    expect(webStats).toContain('function statsDay(value: number)');
    // Y la pantalla formatea la fecha ella sola, sin preguntar en qué capa se fabricó.
    expect(body(catalog, 'export function statDate')).toContain("`${parts[3]}/${parts[2]}/${parts[1]}`");
  });

  it('los nombres salen por la regla de la casa y el derecho lo decide Telegram en las dos capas', () => {
    expect(line(bridge, 887)).toContain('String statsName=PersonName.of(statsUser)');
    expect(line(bridge, 887)).toContain('return statsName==null?"Usuario de Telegram":statsName;');
    expect(line(bridge, 887)).toContain('session.requestUser(id)');
    expect(webOperations).toContain('personName(await userOf(context, userId))');
    // Ninguna capa pregunta otro derecho antes de la red: Telegram da el rechazo en esta petición.
    expect(line(bridge, 885)).not.toContain('GetChatMember');
    expect(body(shared, 'public static String explain')).toContain('if (error.contains("(403)")) return NO_RIGHT;');
    expect(webStats).toContain("if (texto.includes('(403)') || /\\b403\\b/.test(texto)) return STATS_NO_RIGHT;");
  });

  it('las frases compartidas son idénticas carácter a carácter y el rechazo sin medida viaja tal cual', () => {
    for (const [literal, key] of [
      ['Las estadísticas solo existen en supergrupos y canales.', 'notCommunity'],
      ['Telegram no concede a esta cuenta el permiso para ver las estadísticas de la comunidad.', 'noRight'],
    ] as const) {
      expect(catalog).toContain(`${key}: '${literal}',`);
      expect(shared).toContain(`"${literal}"`);
      expect(webStats).toContain(literal);
    }
    expect(shared).toContain('"La cuenta cambió. Vuelve a abrir la conversación."');
    expect(webOperations).toContain('if (context.selfId() !== owner) invalid(STATS_CHANGED);');
    expect(shared).toContain('return error;'); // Lo que no se midió no se reescribe.
    expect(webStats).toContain('return STATS_BROKEN;');
    // Y el paracaídas de Android tiene su prueba JVM, no solo su frase.
    const junit = read('../../mobile/android/app/src/test/java/cc/webrom/wrgram/GroupChatStatsTest.java');
    expect(junit.split('\n').filter(entry => entry.trim() === '@Test').length).toBe(4);
    expect(junit).toContain('aNumberTelegramDidNotAnswerIsOmittedInsteadOfZero');
    expect(junit).toContain('theRefusalKeepsItsOwnWords');
  });
});
