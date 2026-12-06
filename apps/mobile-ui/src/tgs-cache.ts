import type { TgsAnimation } from './tgs';

/** Parsed vectors are reused; Lottie gets a private copy because it mutates data. */
export class TgsAnimationCache {
  private entries = new Map<string, { data: TgsAnimation; bytes: number }>();
  private pending = new Map<string, Promise<TgsAnimation>>();
  private bytes = 0;
  constructor(private limit = 32, private budget = 4 * 1024 * 1024) {}
  async load(key: string, loader: () => Promise<TgsAnimation>): Promise<TgsAnimation> {
    const cached = this.entries.get(key);
    if (cached) { this.entries.delete(key); this.entries.set(key, cached); return this.copy(cached.data); }
    let task = this.pending.get(key);
    if (!task) {
      task = loader().then(data => {
        const bytes = new TextEncoder().encode(JSON.stringify(data)).byteLength;
        if (bytes <= this.budget) {
          this.entries.set(key, { data, bytes }); this.bytes += bytes;
          while (this.entries.size > this.limit || this.bytes > this.budget) {
            const oldest = this.entries.keys().next().value!;
            this.bytes -= this.entries.get(oldest)!.bytes; this.entries.delete(oldest);
          }
        }
        return data;
      }).finally(() => { this.pending.delete(key); });
      this.pending.set(key, task);
    }
    return this.copy(await task);
  }
  private copy(data: TgsAnimation): TgsAnimation {
    return typeof structuredClone === 'function' ? structuredClone(data) : JSON.parse(JSON.stringify(data));
  }
}
export const tgsAnimations = new TgsAnimationCache();
