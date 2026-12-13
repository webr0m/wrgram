type Ticket = { visible: boolean; active: boolean; update(active: boolean): void };

/** One budget for vector players AND looping videos, shared by every UI host. */
export class AnimationBudget {
  private tickets = new Set<Ticket>();
  private timer: ReturnType<typeof setInterval> | undefined;
  private offset = 0;
  constructor(readonly limit = 8, private rotationMs = 3000) {}
  register(update: Ticket['update']) {
    const ticket: Ticket = { visible: false, active: false, update };
    this.tickets.add(ticket);
    return {
      visible: (value: boolean) => { if (ticket.visible !== value) { ticket.visible = value; this.sync(); } },
      dispose: () => { this.tickets.delete(ticket); if (ticket.active) update(false); this.sync(); },
    };
  }
  private sync() {
    const visible = [...this.tickets].filter(ticket => ticket.visible);
    const selected = new Set(Array.from({ length: Math.min(this.limit, visible.length) }, (_, i) => visible[(i + this.offset) % visible.length]));
    // Release old players before admitting new ones.
    for (const ticket of this.tickets) if (ticket.active && !selected.has(ticket)) { ticket.active = false; ticket.update(false); }
    for (const ticket of selected) if (!ticket.active) { ticket.active = true; ticket.update(true); }
    if (visible.length > this.limit && !this.timer) {
      this.timer = setInterval(() => { this.offset += this.limit; this.sync(); }, this.rotationMs);
    } else if (visible.length <= this.limit && this.timer) {
      clearInterval(this.timer); this.timer = undefined; this.offset = 0;
    }
  }
}

/** Downloads can overlap, but building a player yields between individual jobs. */
export class AnimationWorkQueue {
  private running = 0;
  private waiting: Array<() => void> = [];
  constructor(private concurrency = 1) {}
  run<T>(work: () => Promise<T>): Promise<T> {
    return new Promise((resolve, reject) => {
      const start = () => {
        this.running++;
        void Promise.resolve().then(work).then(resolve, reject).finally(() => {
          this.running--;
          const next = this.waiting.shift();
          if (next) { this.running++; setTimeout(() => { this.running--; next(); }, 16); }
        });
      };
      if (this.running < this.concurrency) start(); else this.waiting.push(start);
    });
  }
}
export const animationBudget = new AnimationBudget();
export const animationDownloads = new AnimationWorkQueue(2);
export const animationBuilds = new AnimationWorkQueue(1);
