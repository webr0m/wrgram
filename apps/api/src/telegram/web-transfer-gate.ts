import { TelegramGatewayError } from './tdlib';

/** Applied before parsing a body, so queued transfers do not buffer blocks in Node memory. */
export class WebTransferGate {
  private active = 0;
  private readonly waiting: { grant(release: () => void): void; reject(error: Error): void; signal: AbortSignal; abort(): void }[] = [];
  constructor(private readonly capacity = 2, private readonly queueSize = 8) {}
  take(signal: AbortSignal): Promise<() => void> {
    if (signal.aborted) return Promise.reject(new TelegramGatewayError(499, 'Subida cancelada.'));
    if (this.active < this.capacity) { this.active++; return Promise.resolve(this.release()); }
    if (this.waiting.length >= this.queueSize) return Promise.reject(new TelegramGatewayError(429, 'Hay varias subidas en curso. Reintenta en unos segundos.'));
    return new Promise((grant, reject) => {
      const entry = { grant, reject, signal, abort: () => { const index = this.waiting.indexOf(entry); if (index >= 0) this.waiting.splice(index, 1); reject(new TelegramGatewayError(499, 'Subida cancelada.')); } };
      this.waiting.push(entry); signal.addEventListener('abort', entry.abort, { once: true });
    });
  }
  private release(): () => void {
    let used = false;
    return () => {
      if (used) return; used = true;
      const next = this.waiting.shift();
      if (next) { next.signal.removeEventListener('abort', next.abort); next.grant(this.release()); }
      else this.active--;
    };
  }
}
