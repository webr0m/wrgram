/** Per-tab RPC budget. Writes are never replayed, including after a 429. */
export class WebRpcScheduler {
  private running = 0;
  private nextStart = 0;
  private timer?: ReturnType<typeof setTimeout>;
  private stopped = false;
  private blockedUntil = 0;
  private queue: { start(): void; reject(error: Error): void; expires: number }[] = [];
  private reads = new Map<string, Promise<Record<string, unknown>>>();
  constructor(private readonly spacing = 350, private readonly concurrency = 3) {}
  run(key: string | undefined, send: () => Promise<Record<string, unknown>>): Promise<Record<string, unknown>> {
    if (this.stopped) return Promise.reject(new Error('El transporte web se cerró.'));
    if (Date.now() < this.blockedUntil) return Promise.reject(this.waitError());
    const existing = key ? this.reads.get(key) : undefined;
    if (existing) return existing;
    const task = new Promise<Record<string, unknown>>((resolve, reject) => {
      this.queue.push({ reject, expires: Date.now() + 12_000, start: () => {
        this.running++;
        void Promise.resolve().then(send).then(resolve, reject).finally(() => { this.running--; this.pump(); });
      } });
      this.pump();
    });
    if (key) { this.reads.set(key, task); void task.finally(() => { if (this.reads.get(key) === task) this.reads.delete(key); }).catch(() => {}); }
    return task;
  }
  block(seconds: number): void {
    this.blockedUntil = Math.max(this.blockedUntil, Date.now() + Math.min(86400, Math.max(1, seconds)) * 1000);
    clearTimeout(this.timer); this.timer = undefined;
    for (const job of this.queue.splice(0)) job.reject(this.waitError());
  }
  close(): void {
    this.stopped = true; clearTimeout(this.timer); this.timer = undefined;
    for (const job of this.queue.splice(0)) job.reject(new Error('El transporte web se cerró.'));
    this.reads.clear();
  }
  private waitError() { return new Error(`El servidor pide esperar ${Math.max(1, Math.ceil((this.blockedUntil - Date.now()) / 1000))} segundos. No se repitió ninguna operación.`); }
  private pump(): void {
    if (this.stopped || this.timer || this.running >= this.concurrency || !this.queue.length) return;
    const delay = Math.max(0, this.nextStart - Date.now());
    if (delay) { this.timer = setTimeout(() => { this.timer = undefined; this.pump(); }, delay); return; }
    const job = this.queue.shift()!;
    if (job.expires < Date.now()) { job.reject(new Error('Hay demasiadas operaciones pendientes. Vuelve a intentarlo.')); this.pump(); return; }
    if (Date.now() < this.blockedUntil) { job.reject(this.waitError()); this.pump(); return; }
    this.nextStart = Date.now() + this.spacing;
    job.start(); this.pump();
  }
}
const READS = new Set(['state','media.load','customEmoji.get','chat.pinned','pinned.list','forum.topics','bot.commands','bot.publish.available','chat.senders.get','profile.peer','account.profile','privacy.get','storage.status','notifications.status','premium.state']);
export function rpcReadKey(method: string, params: Record<string, unknown>): string | undefined {
  return READS.has(method) ? method + ':' + JSON.stringify(Object.entries(params).sort(([a],[b]) => a.localeCompare(b))) : undefined;
}
export function retryAfterSeconds(value: string | null | undefined, body: Record<string, unknown>, now = Date.now()): number {
  if (value && /^\d+$/.test(value)) return Math.min(86400, Math.max(1, Number(value)));
  const date = value ? Date.parse(value) : NaN;
  if (Number.isFinite(date)) return Math.min(86400, Math.max(1, Math.ceil((date - now) / 1000)));
  const match = /(?:FLOOD_WAIT_|SLOWMODE_WAIT_|retry (?:in|after)\s+|esperar\s+)(\d+)/i.exec(String(body.message ?? body.error ?? ''));
  return match ? Math.min(86400, Math.max(1, Number(match[1]))) : 30;
}
