import { TelegramGatewayError } from './tdlib';
import type { TdValue } from './web-text';

/**
 * El registro de llamadas tampoco se busca en el servidor: `searchCallMessages` solo admite un cursor
 * opaco, un tamaño de página y `only_missed`, y responde `foundMessages` con el total aproximado, las
 * filas y el cursor siguiente. La palabra que escribe la persona se compara aquí, sobre lo ya bajado, así
 * que un filtro por título nunca ve las filas que todavía no se pidieron. `only_missed` además mete dentro
 * las rechazadas, y una página puede venir corta con el registro sin recorrer: el único testigo es el
 * cursor. Estas son las mismas reglas de `CallLog.java`, escritas una vez para que el brazo, la pantalla y
 * la prueba no tengan que improvisar cada una por su lado.
 */
const fail: (message: string) => never = (message) => { throw new TelegramGatewayError(400, message); };

/** TDLib admite hasta cien por página; con cincuenta la primera pantalla cabe sin desplazar. */
export const CALL_LOG_LIMIT = 50;
/** Un cursor opaco de Telegram no debería pasar de aquí; si lo pasa, algo se leyó mal. */
export const CALL_LOG_MAX_OFFSET = 64;
/** `loadSearchChats`: los chats que faltan se rellenan de uno en uno, y veinte por página es el tope. */
export const CALL_LOG_CHAT_LIMIT = 20;
export const CALL_LOG_BAD_OFFSET = 'El cursor del registro de llamadas no es válido.';
export const CALL_LOG_STALE_CURSOR = 'Vuelve a abrir el registro de llamadas para continuar.';
export const CALL_LOG_UNREADABLE = 'No se pudo preparar el registro de llamadas.';

/** Las dos familias que Telegram mete en el registro: la llamada de uno a uno y la de grupo. */
export const isCall = (content: TdValue | undefined): boolean =>
  content?._ === 'messageCall' || content?._ === 'messageGroupCall';

/** Lo que Telegram considera no contestada: perdida o rechazada, en la llamada uno a uno. */
export function callMissed(message: TdValue | undefined): boolean {
  const content = message?.content;
  if (!isCall(content)) return false;
  return content._ === 'messageCall'
    ? ['callDiscardReasonMissed', 'callDiscardReasonDeclined'].includes(String(content.discard_reason?._ ?? ''))
    : content.was_missed === true;
}

/** Vídeo o voz, en las dos familias; un contenido que no es llamada nunca es vídeo. */
export function callVideo(message: TdValue | undefined): boolean {
  const content = message?.content;
  return isCall(content) ? content.is_video === true : false;
}

/** Cincuenta segundos de una conversación grabada no son una llamada: la fila sigue sin duración. */
export function callDuration(message: TdValue | undefined): number {
  const content = message?.content;
  if (!isCall(content)) return 0;
  const seconds = Number(content.duration) || 0;
  return seconds > 0 ? seconds : 0;
}

/** Cursor ya validado; vacío significa «desde la última llamada». */
export function callOffset(raw: unknown): string {
  const value = raw === undefined || raw === null ? '' : String(raw);
  if (value.length > CALL_LOG_MAX_OFFSET) fail(CALL_LOG_BAD_OFFSET);
  return value;
}

/** TDLib puede devolver menos filas que el límite y dejar registro detrás: solo el cursor lo dice. */
export const callMore = (nextOffset: unknown): boolean => typeof nextOffset === 'string' && nextOffset !== '';

/** `total_count` es aproximado y vale -1 cuando Telegram no lo sabe; un negativo nunca se pinta. */
export const callTotal = (raw: unknown): number => Math.max(0, Number(raw) || 0);

/** Nombre sin acentos, en minúsculas y con los espacios de golpe: «José» y «jose » sirven igual. */
export function callNormalize(value: unknown): string {
  const text = value === undefined || value === null ? '' : String(value);
  return text.normalize('NFD').replace(/\p{Mn}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** Filtro local sobre el título del chat; la consulta vacía deja pasar todo. */
export function callMatches(title: string, query: unknown): boolean {
  const needle = callNormalize(query);
  if (!needle) return true;
  return callNormalize(title).includes(needle);
}

/** `ServiceMessages.duration`: la duración dicha como se lee dentro del chat. */
export function callDurationLabel(seconds: number): string {
  const total = Math.max(0, seconds);
  const hours = Math.floor(total / 3600), minutes = Math.floor((total % 3600) / 60), secs = total % 60;
  if (hours > 0) return `${hours} h ${minutes} min`;
  if (minutes > 0) return `${minutes} min ${secs} s`;
  return `${secs} s`;
}

/**
 * `ServiceMessages.participantList`: tres nombres como mucho, el último con «y», y puntos suspensivos si
 * sobran. `otherParticipantIds` dice «algunos participantes», no «todos», así que una cifra se leería como
 * el censo de la llamada.
 */
export function callParticipants(names: string[]): string {
  const unique = [...new Set(names.map(name => (name ?? '').trim()).filter(name => name))];
  if (!unique.length) return '';
  const shown = unique.slice(0, 3);
  if (shown.length === 1) return shown[0];
  const joined = `${shown.slice(0, -1).join(', ')} y ${shown.at(-1)}`;
  return unique.length > shown.length ? `${joined}…` : joined;
}

/**
 * `ServiceMessages.text` para las dos familias de llamada: la frase que ya se lee dentro del chat, para
 * que el registro no invente otra manera de decir lo mismo. `extra` añade lo que solo el puente sabe: los
 * nombres de los demás participantes de una llamada de grupo.
 */
export function callLabel(message: TdValue, extra = ''): string {
  const content = message?.content;
  if (content?._ === 'messageCall') {
    const type = content.is_video === true ? 'Videollamada' : 'Llamada';
    const reason = String(content.discard_reason?._ ?? '');
    if (reason === 'callDiscardReasonMissed') return `${type} perdida`;
    if (reason === 'callDiscardReasonDeclined') return `${type} rechazada`;
    if (reason === 'callDiscardReasonDisconnected') return `${type} interrumpida`;
    const seconds = Number(content.duration) || 0;
    return `${type} finalizada${seconds > 0 ? ` · ${callDurationLabel(seconds)}` : ''}`;
  }
  if (content?._ === 'messageGroupCall') {
    const type = content.is_video === true ? 'Videollamada' : 'Llamada de voz';
    const seconds = Number(content.duration) || 0;
    const base = content.was_missed === true
      ? `${type} perdida`
      : content.is_active === true ? `${type} en curso` : `${type} finalizada${seconds > 0 ? ` · ${callDurationLabel(seconds)}` : ''}`;
    return extra ? `${base} · Otros participantes: ${extra}` : base;
  }
  return '';
}

/** `CallLog.row`: la fila que pinta la interfaz, con identificadores en texto. */
export function callRow(message: TdValue, title: string, label: string): TdValue {
  return {
    chatId: String(message.chat_id ?? ''), messageId: String(message.id ?? ''),
    title: title ?? '', label: label ?? '', date: Number(message.date) || 0,
    missed: callMissed(message), video: callVideo(message),
    group: message.content?._ === 'messageGroupCall', duration: callDuration(message),
  };
}

/** `callLog`: el cuerpo de la respuesta, con las cifras que la pantalla puede prometer. */
export function callPage(rows: TdValue[], fetched: number, total: unknown, nextOffset: string): TdValue {
  return { rows, fetched, shown: rows.length, total: callTotal(total), nextOffset, more: callMore(nextOffset) };
}
