/** tgcalls v3 signaling envelope. WebCrypto does AES/SHA; no call keys are persisted. */
const concat = (...parts: Uint8Array[]) => {
  const bytes = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0; for (const part of parts) { bytes.set(part, at); at += part.length; } return bytes;
};
const hash = async (bytes: Uint8Array) => new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>));
async function transform(bytes: Uint8Array, kind: 'gzip' | 'gunzip') {
  const stream = kind === 'gzip' ? new CompressionStream('gzip') : new DecompressionStream('gzip');
  const reader = new Blob([bytes as Uint8Array<ArrayBuffer>]).stream().pipeThrough(stream).getReader();
  const parts: Uint8Array[] = []; let size = 0;
  try {
    while (true) {
      const item = await reader.read(); if (item.done) break;
      size += item.value.length; if (size > 512 * 1024) throw new Error('Señal de llamada demasiado grande.');
      parts.push(item.value);
    }
    return concat(...parts);
  } finally { await reader.cancel().catch(() => undefined); }
}
export const callBase64 = (bytes: Uint8Array) => btoa(Array.from(bytes, b => String.fromCharCode(b)).join(''));
export function callBytes(value: string): Uint8Array {
  if (!value || value.length > 180_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) throw new Error('Señal de llamada no válida.');
  return Uint8Array.from(atob(value), c => c.charCodeAt(0));
}
export class CallCipher {
  private sequence = 0;
  private maximum = 0;
  private seen = new Set<number>();
  private destroyed = false;
  private readonly key: Uint8Array;
  constructor(key: Uint8Array, private readonly outgoing: boolean) {
    if (key.length !== 256) throw new Error('La clave de llamada no tiene 256 bytes.');
    this.key = key.slice();
  }
  private async aes(bytes: Uint8Array, msgKey: Uint8Array, x: number) {
    const [a, b] = await Promise.all([hash(concat(msgKey, this.key.slice(x, x + 36))), hash(concat(this.key.slice(x + 40, x + 76), msgKey))]);
    if (this.destroyed) throw new Error('La llamada terminó.');
    const key = await crypto.subtle.importKey('raw', concat(a.slice(0, 8), b.slice(8, 24), a.slice(24, 32)), 'AES-CTR', false, ['encrypt']);
    const iv = concat(b.slice(0, 4), a.slice(8, 16), b.slice(24, 28));
    return new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-CTR', counter: iv, length: 128 }, key, bytes as Uint8Array<ArrayBuffer>));
  }
  async encode(message: unknown) {
    if (this.destroyed || this.sequence === 0xffffffff) throw new Error('La llamada terminó.');
    const seq = ++this.sequence;
    const json = new TextEncoder().encode(JSON.stringify(message));
    if (json.length > 512 * 1024) throw new Error('Señal de llamada demasiado grande.');
    const data = await transform(json, 'gzip');
    const body = new Uint8Array(4 + data.length); new DataView(body.buffer).setUint32(0, seq); body.set(data, 4);
    const x = 128 + (this.outgoing ? 0 : 8);
    const msgKey = (await hash(concat(this.key.slice(x + 88, x + 120), body))).slice(8, 24);
    const encrypted = await this.aes(body, msgKey, x);
    if (encrypted.length > 128 * 1024 - 16) throw new Error('Señal de llamada demasiado grande.');
    return concat(msgKey, encrypted);
  }
  async decode(bytes: Uint8Array): Promise<Record<string, unknown> | undefined> {
    if (this.destroyed || bytes.length < 21 || bytes.length > 128 * 1024) return;
    const x = 128 + (this.outgoing ? 8 : 0), msgKey = bytes.slice(0, 16);
    const body = await this.aes(bytes.slice(16), msgKey, x);
    const expected = (await hash(concat(this.key.slice(x + 88, x + 120), body))).slice(8, 24);
    let mismatch = 0; for (let i = 0; i < 16; i++) mismatch |= expected[i] ^ msgKey[i];
    if (mismatch || this.destroyed) return;
    const seq = new DataView(body.buffer, body.byteOffset, body.byteLength).getUint32(0);
    if (!seq || seq <= this.maximum - 64 || this.seen.has(seq)) return;
    this.maximum = Math.max(seq, this.maximum); this.seen.add(seq);
    for (const prior of this.seen) if (prior <= this.maximum - 64) this.seen.delete(prior);
    let payload = body.slice(4);
    if (payload[0] === 0x1f && payload[1] === 0x8b) payload = await transform(payload, 'gunzip');
    const message: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(payload));
    if (!message || typeof message !== 'object' || Array.isArray(message)) throw new Error('Señal de llamada no válida.');
    return message as Record<string, unknown>;
  }
  close() { this.destroyed = true; this.key.fill(0); this.seen.clear(); }
}
