/** Respect Telegram's wait without holding requests open or retrying writes. */
export class TelegramCooldowns {
  private waits = new Map<string, number>();
  private key(query: Record<string, unknown>, slow: boolean): string { return slow ? `slow:${query.chat_id ?? ''}` : `flood:${query._}`; }
  remaining(query: Record<string, unknown>, now = Date.now()): number {
    let until = 0;
    for (const slow of [false, true]) {
      if (slow && !['sendMessage','sendMessageAlbum'].includes(String(query._))) continue;
      const key = this.key(query, slow), expiry = this.waits.get(key) ?? 0;
      if (expiry <= now) this.waits.delete(key); else until = Math.max(until, expiry);
    }
    return Math.max(0, Math.ceil((until - now) / 1000));
  }
  record(query: Record<string, unknown>, error: unknown, now = Date.now()): number {
    const message = String((error as {message?:unknown})?.message ?? error);
    const wait = /(FLOOD_WAIT_|SLOWMODE_WAIT_|retry after\s+)(\d+)/i.exec(message);
    if (!wait) return 0;
    const seconds = Math.min(86400, Math.max(1, Number(wait[2]))), key = this.key(query, /SLOWMODE/i.test(wait[1]));
    if (this.waits.size > 256) for (const [item, expiry] of this.waits) if (expiry <= now) this.waits.delete(item);
    this.waits.set(key, Math.max(this.waits.get(key) ?? 0, now + seconds * 1000));
    return seconds;
  }
}
