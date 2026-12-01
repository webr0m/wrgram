import type { TdValue } from './web-text';

/**
 * Las estadísticas de una comunidad convertidas al contrato que comparten Android y Windows
 * (`GroupChatStats.java:26-101`, llamado desde `NativeBridge.java:887`). TDLib contesta una sola clase
 * abstracta con dos variantes —`chatStatisticsChannel` (`TdApi.java:18868`) y `chatStatisticsSupergroup`
 * (`:18740`)— y WTelegramClient dos métodos distintos, así que aquí se aplana todo a `kind`, el periodo, las
 * fichas `{id,value,previous}` y, solo en los grupos, la tabla de los que más escriben
 * (`ChatStatisticsMessageSenderInfo`, `TdApi.java:19188`). Las etiquetas en español no viven aquí: las pone la
 * pantalla desde `groupStats.ts:15`, así que un número que Windows llame `viewers` no puede aparecer en
 * Android bautizado de otra manera.
 *
 * **Las dos reglas de honestidad, y las dos por escrito.** Una ficha cuyo valor no sea un número acabado se
 * **omite** (`:84`) en vez de mandarse a cero: Telegram contesta NaN cuando no tiene el dato, y un cero
 * pintado como dato es una afirmación falsa. `previous` solo viaja si también es acabado (`:86`), porque la
 * pantalla calcula con él el crecimiento (`groupStats.ts:59`) y su ausencia significa «no lo sé», no «valía 0».
 *
 * **Qué no viaja de Android.** `explain:43` devuelve el texto de Telegram tal cual para los códigos que no son
 * el 403; la web no publica ese texto —`safeTdlibError` (`tdlib.ts:504`) lo cambia por una frase suya—, así que
 * aquí cualquier otro rechazo sale con `STATS_BROKEN`. El nombre del remitente tampoco se le pide a Telegram en
 * fila: Android lee su caché y lanza un `requestUser` que no espera (`:887`); la web usa `userOf`, que es esa
 * misma caché con su `getUser` de reserva. Y el periodo viene duro: `is_dark` del puente está fijado a `false`
 * en `:887`, no es un capricho de la pantalla, así que el brazo tampoco deja que el visitante lo cambie.
 */

/** `GroupChatStats.java:27-30`, palabra por palabra. */
export const STATS_NOT_A_COMMUNITY = 'Las estadísticas solo existen en supergrupos y canales.';
export const STATS_NO_RIGHT = 'Telegram no concede a esta cuenta el permiso para ver las estadísticas de la comunidad.';
export const STATS_CHANGED = 'La cuenta cambió. Vuelve a abrir la conversación.';
export const STATS_BROKEN = 'No se pudieron preparar las estadísticas.';

/**
 * `GroupChatStats.java:40-44`: el vacío es `BROKEN` y el 403 se traduce, que es el único rechazo que puede dar
 * esta petición. El número llega escrito de dos maneras —el `(403)` con el que `TdSession.safeError:299` remata
 * su frase genérica, y el 403 suelto del texto crudo de TDLib—, así que se buscan las dos.
 */
export function statsExplain(error: unknown): string {
  const texto = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  if (!texto) return STATS_BROKEN; // `:41`
  if (texto.includes('(403)') || /\b403\b/.test(texto)) return STATS_NO_RIGHT; // `:42`
  return STATS_BROKEN; // `:43` devolvería el texto de Telegram; la web no lo publica.
}

const entero = (valor: unknown): number => (typeof valor === 'number' && Number.isFinite(valor) ? Math.trunc(valor) : 0);

/** `GroupChatStats.java:83-88`: sin número acabado no hay ficha, y sin `previous` acabado no hay crecimiento. */
function statsCard(cards: TdValue[], id: string, value: TdValue | undefined): void {
  const actual = value?.value;
  if (typeof actual !== 'number' || !Number.isFinite(actual)) return; // `:84`
  const card: TdValue = { id, value: actual };
  const anterior = value?.previous_value;
  if (typeof anterior === 'number' && Number.isFinite(anterior)) card.previous = anterior; // `:86`
  cards.push(card);
}

/** `GroupChatStats.java:98-100`: `yyyymmdd` pasado a fecha ISO, con ceros a la izquierda y sin zona horaria. */
function statsDay(value: number): string {
  const day = Math.trunc(value);
  return `${String(Math.floor(day / 10000)).padStart(4, '0')}-${String(Math.floor(day / 100) % 100).padStart(2, '0')}-${String(day % 100).padStart(2, '0')}`;
}

/** `GroupChatStats.java:91-96`: con ceros no hay periodo que enseñar, y la pantalla lo omite. */
function statsRange(out: TdValue, period: TdValue | undefined): void {
  const from = period?.start_date, to = period?.end_date;
  if (typeof from !== 'number' || typeof to !== 'number' || from <= 0 || to <= 0) return;
  out.from = statsDay(from);
  out.to = statsDay(to);
}

/** `GroupChatStats.java:71-76`: la fila nula se salta y el nombre lo pone la sesión, nunca el visitante. */
async function statsTop(list: unknown, nombre: (userId: string) => Promise<string>): Promise<TdValue[]> {
  const rows: TdValue[] = [];
  for (const sender of (Array.isArray(list) ? list : []) as TdValue[]) {
    if (!sender) continue; // `:72`
    rows.push({
      name: await nombre(String(sender.user_id ?? '')),
      messages: entero(sender.sent_message_count),
      avgChars: entero(sender.average_character_count),
    });
  }
  return rows;
}

/**
 * `GroupChatStats.java:46-81`: las dos variantes aplanadas en el mismo objeto. Una tercera respuesta no es
 * estadísticas de comunidad y no se inventa forma (`:77`): el brazo la recibe como `undefined` y responde con
 * `STATS_BROKEN`, que es el `a.fail(GroupChatStats.BROKEN)` de `NativeBridge.java:887`.
 */
export async function groupStatsDto(value: TdValue | undefined, nombre: (userId: string) => Promise<string>): Promise<TdValue | undefined> {
  const cards: TdValue[] = [];
  const out: TdValue = {};
  let top: TdValue[] = [];
  if (value?._ === 'chatStatisticsChannel') { // `TdApi.java:18868`
    out.kind = 'channel';
    statsRange(out, value.period);
    statsCard(cards, 'members', value.member_count);
    statsCard(cards, 'viewsPerPost', value.mean_message_view_count);
    statsCard(cards, 'sharesPerPost', value.mean_message_share_count);
    statsCard(cards, 'reactionsPerPost', value.mean_message_reaction_count);
    statsCard(cards, 'viewsPerStory', value.mean_story_view_count);
    statsCard(cards, 'sharesPerStory', value.mean_story_share_count);
    statsCard(cards, 'reactionsPerStory', value.mean_story_reaction_count);
    const porcentaje = value.enabled_notifications_percentage; // `:61-62`, la única ficha que es porcentaje
    if (typeof porcentaje === 'number' && Number.isFinite(porcentaje)) cards.push({ id: 'notifications', value: porcentaje });
  } else if (value?._ === 'chatStatisticsSupergroup') { // `:18740`
    out.kind = 'group';
    statsRange(out, value.period);
    statsCard(cards, 'members', value.member_count);
    statsCard(cards, 'messages', value.message_count);
    statsCard(cards, 'viewers', value.viewer_count);
    statsCard(cards, 'senders', value.sender_count);
    top = await statsTop(value.top_senders, nombre); // `:18796`
  } else return undefined; // `:77`
  out.values = cards; // `:78`
  out.top = top; // `:79`
  return out;
}
