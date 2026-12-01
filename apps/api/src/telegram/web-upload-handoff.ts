import { basename, join } from 'node:path';
import { readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import type { WebUpload } from './web-uploads';

interface Held { key: string; token: string; name: string; size: number }
const messageKey = (chat: unknown, id: unknown) => `${chat}:${id}`;

/** TDLib reads inputFileLocal asynchronously, after sendMessage has returned a pending message. */
export class WebUploadHandoff {
  private readonly held = new Map<string, Held>();
  private readonly completed = new Set<string>();
  private readonly redirects = new Map<string, string>();
  private tail: Promise<unknown> = Promise.resolve();
  private recovery?: Promise<number>;
  constructor(private readonly dir: string, private readonly released: (bytes: number) => void) {}
  get count() { return this.held.size; }
  restore(): Promise<number> {
    return this.recovery ??= this.lock(async () => {
      let total = 0;
      for (const name of (await readdir(this.dir).catch(() => [])).filter(name => /^[A-Za-z0-9_-]{16,24}\.inflight\.json$/.test(name)).slice(0, 100)) {
        try {
          const manifest = join(this.dir, name);
          if ((await stat(manifest)).size > 2048) continue;
          const item = JSON.parse(await readFile(manifest, 'utf8')) as Held;
          if (!/^-?\d{1,20}:\d{1,20}$/.test(item.key) || !/^[A-Za-z0-9_-]{16,24}$/.test(item.token) || name !== `${item.token}.inflight.json`
            || !/^[A-Za-z0-9_-]{16,24}\.[a-z0-9]+$/.test(item.name) || !item.name.startsWith(item.token + '.')
            || !Number.isSafeInteger(item.size) || item.size <= 0 || item.size > 4000 * 1024 ** 2) continue;
          if ((await stat(join(this.dir, item.name))).size !== item.size || this.held.has(item.token)) continue;
          this.held.set(item.token, item); total += item.size;
        } catch { /* An incomplete manifest does not authorize a file outside this session. */ }
      }
      return total;
    });
  }
  retain(upload: WebUpload, message: { chat_id?: unknown; id?: unknown }): Promise<void> {
    return this.lock(async () => {
      let key = messageKey(message.chat_id, message.id);
      for (let count = 0; this.redirects.has(key) && count < 20; count++) key = this.redirects.get(key)!;
      const held: Held = { key, token: upload.token, name: basename(upload.path), size: upload.size };
      if (!/^-?\d{1,20}:\d{1,20}$/.test(key)) throw new Error('Telegram no confirmó el identificador del envío.');
      if (!this.completed.has(key)) await writeFile(this.manifest(held), JSON.stringify(held), { mode: 0o600 });
      if (this.completed.has(key)) await this.remove(held);
      else this.held.set(held.token, held);
    });
  }
  finish(chat: unknown, id: unknown): Promise<void> {
    const key = messageKey(chat, id);
    this.completed.add(key); while (this.completed.size > 400) this.completed.delete(this.completed.values().next().value!);
    return this.lock(async () => { for (const held of this.held.values()) if (held.key === key) { this.held.delete(held.token); await this.remove(held); } });
  }
  move(chat: unknown, oldId: unknown, newId: unknown): Promise<void> {
    const from = messageKey(chat, oldId), to = messageKey(chat, newId); if (from === to) return Promise.resolve();
    this.redirects.set(from, to); while (this.redirects.size > 400) this.redirects.delete(this.redirects.keys().next().value!);
    return this.lock(async () => {
      for (const held of this.held.values()) if (held.key === from) { held.key = to; await writeFile(this.manifest(held), JSON.stringify(held), { mode: 0o600 }); }
    });
  }
  async clear(preserve: boolean) {
    await this.tail.catch(() => undefined);
    if (!preserve) { for (const held of this.held.values()) await this.remove(held); this.held.clear(); }
  }
  private manifest(held: Held) { return join(this.dir, `${held.token}.inflight.json`); }
  private async remove(held: Held) {
    await rm(join(this.dir, held.name), { force: true }); await rm(this.manifest(held), { force: true }); this.released(held.size);
  }
  private lock<T>(action: () => Promise<T>): Promise<T> {
    const task = this.tail.catch(() => undefined).then(action); this.tail = task; return task;
  }
}
