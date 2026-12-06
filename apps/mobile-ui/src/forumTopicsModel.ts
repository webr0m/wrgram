import type { ForumTopicInfo } from './contract';

export const FORUM_TOPICS_ERROR = 'No se pudo cargar la lista de temas del grupo.';
type RecordValue = Record<string, unknown>;
const object = (value: unknown): RecordValue | undefined => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as RecordValue : undefined;
const text = (value: unknown): string => typeof value === 'string' ? value : '';
const integer = (value: unknown): number | undefined => {
  if (typeof value !== 'number' && !(typeof value === 'string' && /^\d+$/.test(value))) return;
  const number = Number(value);
  return Number.isSafeInteger(number) ? number : undefined;
};

export function forumTopicDate(value: unknown): Date | undefined {
  const seconds = integer(value);
  if (seconds === undefined || seconds <= 0 || seconds > 253402300799) return;
  return new Date(seconds * 1000);
}

/** Accept the current DTO and the TDLib envelope still served by older gateways. */
export function normalizeForumTopics(value: unknown): ForumTopicInfo[] {
  const envelope = object(value);
  const rows = Array.isArray(value) ? value : envelope && Array.isArray(envelope.topics) ? envelope.topics : undefined;
  if (!rows) throw new Error(FORUM_TOPICS_ERROR);
  const topics: ForumTopicInfo[] = [];
  const seen = new Set<number>();
  for (const row of rows) {
    const entry = object(row);
    if (!entry) continue;
    const info = object(entry.info) ?? entry;
    if (info.is_hidden === true) continue;
    const id = integer(info.forum_topic_id ?? info.id);
    if (id === undefined || id <= 0 || id > 2147483647 || seen.has(id)) continue;
    seen.add(id);
    const last = object(entry.last_message), content = object(last?.content);
    const icon = object(info.icon);
    const unread = integer(entry.unread ?? entry.unread_count);
    const color = integer(entry.iconColor ?? icon?.color);
    const emoji = entry.iconEmoji ?? icon?.custom_emoji_id;
    const date = entry.date ?? last?.date;
    const topic: ForumTopicInfo = {
      id, name: text(info.name).trim() || 'Tema general',
      closed: info.closed === true || info.is_closed === true,
      general: info.general === true || info.is_general === true,
      pinned: entry.pinned === true || entry.is_pinned === true,
      unread: unread !== undefined && unread > 0 ? Math.min(unread, 2147483647) : 0,
    };
    const lastText = text(entry.lastText) || text(object(content?.text)?.text) || text(object(content?.caption)?.text);
    if (lastText) topic.lastText = lastText;
    const sender = text(entry.lastSender) || (last?.is_outgoing === true ? 'Tú' : '');
    if (sender) topic.lastSender = sender;
    if (forumTopicDate(date)) topic.date = Number(date);
    if (color !== undefined && color > 0 && color <= 0xffffff) topic.iconColor = color;
    if (typeof emoji === 'string' && /^[1-9]\d{0,18}$/.test(emoji)) topic.iconEmoji = emoji;
    const readInbox = entry.readInbox ?? entry.last_read_inbox_message_id;
    if (typeof readInbox === 'string' && /^\d+$/.test(readInbox)) topic.readInbox = readInbox;
    topics.push(topic);
  }
  if (rows.length > 0 && topics.length === 0 && !rows.every(row => { const entry = object(row); return (object(entry?.info) ?? entry)?.is_hidden === true; })) throw new Error(FORUM_TOPICS_ERROR);
  return topics;
}

type Run = <T = unknown>(method: string, params?: Record<string, unknown>) => Promise<T | undefined>;
export type ForumTopicsResult = { topics: ForumTopicInfo[]; error?: undefined } | { topics?: undefined; error: string };

export type ForumFilter = 'all' | 'unread' | 'pinned' | 'open' | 'closed';
export type ForumSort = 'telegram' | 'activity' | 'name';
export interface ForumRights { create: boolean; manage: boolean; pin: boolean; delete: boolean }
export interface ForumCursor { offsetDate: number; offsetMessage: number; offsetTopic: number }
export interface ForumPage { topics: ForumTopicInfo[]; next?: ForumCursor; rights?: ForumRights; owned: number[]; total?: number }
export const TOPIC_COLORS = [0x6fb9f0, 0xffd67e, 0xcb86db, 0x8eee98, 0xff93b2, 0xfb6f5f] as const;
export function normalizeForumPage(value: unknown): ForumPage {
  const envelope = object(value), cursor = object(envelope?.next), rights = object(envelope?.rights);
  const result: ForumPage = { topics: normalizeForumTopics(value), owned: [] };
  if (cursor && ['offsetDate','offsetMessage','offsetTopic'].every(key => integer(cursor[key]) !== undefined && Number(cursor[key]) >= 0) && Number(cursor.offsetTopic) > 0) result.next = cursor as unknown as ForumCursor;
  if (rights && ['create','manage','pin','delete'].every(key => typeof rights[key] === 'boolean')) result.rights = rights as unknown as ForumRights;
  if (Array.isArray(envelope?.owned)) result.owned = envelope.owned.map(integer).filter((id):id is number => id !== undefined && id > 0);
  const total = integer(envelope?.total); if (total !== undefined && total >= 0) result.total = total;
  return result;
}
export function mergeForumTopics(previous: ForumTopicInfo[], page: ForumTopicInfo[]): ForumTopicInfo[] {
  const rows = new Map(previous.map(topic => [topic.id, topic]));
  for (const topic of page) rows.set(topic.id, topic);
  return [...rows.values()];
}
export function visibleForumTopics(topics: ForumTopicInfo[], query: string, filter: ForumFilter, sort: ForumSort): ForumTopicInfo[] {
  const needle = query.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
  return topics.filter(topic => {
    const text = `${topic.name} ${topic.lastText ?? ''} ${topic.lastSender ?? ''}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
    return (!needle || text.includes(needle)) && (filter === 'all' || filter === 'unread' && (topic.unread ?? 0) > 0 || filter === 'pinned' && topic.pinned || filter === 'open' && !topic.closed || filter === 'closed' && topic.closed);
  }).sort((a,b) => Number(!!b.pinned) - Number(!!a.pinned) || (sort === 'name' ? a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }) : sort === 'activity' ? (b.date ?? 0) - (a.date ?? 0) : 0));
}
export function nextUnreadForumTopic(topics: ForumTopicInfo[], current: number): ForumTopicInfo | undefined {
  const index = topics.findIndex(topic => topic.id === current);
  return [...topics.slice(index + 1), ...topics.slice(0, index + 1)].find(topic => topic.id !== current && (topic.unread ?? 0) > 0);
}

/** Ignore completion after navigation, refresh, account change or unmount. */
export function loadForumTopics(run: Run, chatId: string, receive: (result: ForumTopicsResult) => void): () => void {
  let active = true;
  void Promise.resolve().then(() => run<unknown>('forum.topics', { id: chatId })).then(normalizeForumTopics).then(
    topics => { if (active) receive({ topics }); },
    error => { if (active) receive({ error: error instanceof Error && error.message ? error.message : FORUM_TOPICS_ERROR }); },
  );
  return () => { active = false; };
}
