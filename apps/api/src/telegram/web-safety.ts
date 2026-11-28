import type { WebSafetyNotice } from '@wrgram/telegram';
import type { TdValue } from './web-text';

/**
 * Proyección pura de lo que Telegram ya dijo sobre un chat. Copia de `SafetySignals.java` con los campos
 * de TDLib: no se calcula reputación ni se opina de nadie, y lo que Telegram no informó no existe aquí.
 * Los textos los decide la interfaz (`safetySignals.ts`), así que aquí solo viajan ids y datos.
 */
const MAX_SIGNALS = 12;
const MAX_TITLE = 80;
const MAX_REASON = 140;

export type WebSafetyTone = 'bad' | 'warn' | 'good' | 'info';
export interface WebSafetySignal { id: string; tone: WebSafetyTone; value?: string }

const clip = (value: string, size: number) => (value.length > size ? value.slice(0, size) : value);

/** «2024-03» solo cuando Telegram informó un año y un mes reales. */
export function safetyRegistered(info: TdValue | undefined): string {
  const year = Number(info?.registration_year);
  const month = Number(info?.registration_month);
  if (!Number.isInteger(year) || year < 1970 || !Number.isInteger(month) || month < 1 || month > 12) return '';
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
}

/** La barra que Telegram pidió mostrar, o `null` cuando el chat no tiene aviso. */
export function safetyNotice(chat: TdValue | undefined): WebSafetyNotice | null {
  const bar = chat?.action_bar;
  if (!bar || typeof bar._ !== 'string') return null;
  if (bar._ === 'chatActionBarReportSpam') return { kind: 'spam', tone: 'warn', canUnarchive: bar.can_unarchive === true };
  if (bar._ === 'chatActionBarReportAddBlock') {
    const registered = safetyRegistered(bar.account_info);
    return {
      kind: 'unknown', tone: 'warn', canUnarchive: bar.can_unarchive === true,
      ...(registered ? { registered } : {}),
    };
  }
  if (bar._ === 'chatActionBarInviteMembers') return { kind: 'invite', tone: 'info' };
  if (bar._ === 'chatActionBarAddContact') return { kind: 'contact', tone: 'info' };
  if (bar._ === 'chatActionBarSharePhoneNumber') return { kind: 'phone', tone: 'info' };
  if (bar._ === 'chatActionBarJoinRequest') {
    return {
      kind: 'join', tone: 'info', channel: bar.is_channel === true,
      date: Math.max(0, Number(bar.request_date) || 0), title: clip(String(bar.title ?? ''), MAX_TITLE),
    };
  }
  return null;
}

/** Telegram permite quitar su aviso solo en las barras de spam y de cuenta desconocida. */
export function safetyDismissible(chat: TdValue | undefined): boolean {
  const kind = chat?.action_bar?._;
  return kind === 'chatActionBarReportSpam' || kind === 'chatActionBarReportAddBlock';
}

/** Señales de la más grave a la más informativa, recortadas a doce para no inundar el panel. */
export function safetySignals(chat: TdValue | null | undefined, user: TdValue | null | undefined,
  full: TdValue | null | undefined, group: TdValue | null | undefined): WebSafetySignal[] {
  const list: WebSafetySignal[] = [];
  const add = (id: string, tone: WebSafetyTone, value = '') => {
    if (list.length >= MAX_SIGNALS) return;
    list.push({ id, tone, value });
  };
  const status = user?.verification_status ?? group?.verification_status;
  if (status) {
    if (status.is_scam === true) add('scam', 'bad');
    if (status.is_fake === true) add('fake', 'bad');
    if (status.is_verified === true) add('verified', 'good');
  }
  const reason = String(user?.restriction_info?.restriction_reason ?? group?.restriction_info?.restriction_reason ?? '').trim();
  if (reason) add('restricted', 'bad', clip(reason, MAX_REASON));
  if (user) {
    if (user.type?._ === 'userTypeDeleted') add('deleted', 'warn');
    if (user.restricts_new_chats === true) add('restrictsNewChats', 'warn');
    if (user.is_contact !== true && user.is_mutual_contact !== true) add('notContact', 'warn');
  }
  if (full) {
    if (full.uses_unofficial_app === true) add('unofficialApp', 'warn');
    if (full.has_private_forwards === true) add('privateForwards', 'info');
    const shared = Number(full.group_in_common_count);
    if (Number.isSafeInteger(shared) && shared > 0) add('commonGroups', 'info', String(Math.min(shared, 999)));
  }
  if (group) {
    if (group.is_channel === true && group.show_message_sender !== true) add('anonymousSenders', 'info');
    if (group.sign_messages === true) add('signMessages', 'info');
    if (group.join_by_request === true) add('joinByRequest', 'info');
    if (group.join_to_send_messages === true) add('joinToSend', 'info');
  }
  if (chat?.has_protected_content === true) add('protectedContent', 'info');
  return list;
}
