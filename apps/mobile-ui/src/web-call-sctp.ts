/** RFC 9260 association for Telegram's encrypted signaling (stream 0, binary PPID 53).
 * This is NOT the media data channel; ICE/DTLS/SRTP remain in RTCPeerConnection.
 */
const random = () => crypto.getRandomValues(new Uint32Array(1))[0] || 1;
const join = (parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, x) => n + x.length, 0));
  let at = 0; for (const part of parts) { out.set(part, at); at += part.length; } return out;
};
function crc(bytes: Uint8Array) {
  let sum = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    sum ^= i >= 8 && i < 12 ? 0 : bytes[i];
    for (let bit = 0; bit < 8; bit++) sum = (sum >>> 1) ^ (sum & 1 ? 0x82f63b78 : 0);
  }
  return (sum ^ 0xffffffff) >>> 0;
}
function chunk(type: number, data = new Uint8Array(), flags = 0) {
  const bytes = new Uint8Array((data.length + 7) & ~3);
  bytes[0] = type; bytes[1] = flags; new DataView(bytes.buffer).setUint16(2, data.length + 4); bytes.set(data, 4);
  return bytes;
}
export class CallSctp {
  private readonly tag = random();
  private peerTag = 0;
  private nextTsn = random();
  private peerTsn?: number;
  private initialPeerTsn?: number;
  private ssn = 0;
  private cookie = crypto.getRandomValues(new Uint8Array(32));
  private connected = false;
  private closed = false;
  private retries = 0;
  private handshake?: Uint8Array;
  private readonly sent = new Map<number, Uint8Array>();
  private readonly received = new Map<number, { flags: number; ssn: number; bytes: Uint8Array }>();
  private fragments: Uint8Array[] = [];
  private fragmentSize = 0;
  private fragmentSsn = -1;
  private waiting: Uint8Array[] = [];
  private timer?: ReturnType<typeof setInterval>;
  constructor(private readonly emit: (bytes: Uint8Array) => void, private readonly message: (bytes: Uint8Array) => void, private readonly fail: () => void) {}
  start(outgoing: boolean) {
    if (this.timer || this.closed) return;
    this.timer = setInterval(() => {
      if (this.closed || (!this.handshake && !this.sent.size)) return;
      if (++this.retries > 8) { this.fail(); this.close(); return; }
      if (this.handshake) this.emit(this.handshake); for (const data of this.sent.values()) this.emit(data);
    }, 3000);
    if (outgoing) { this.handshake = this.packet(chunk(1, this.init()), 0); this.emit(this.handshake); }
  }
  private init() {
    const bytes = new Uint8Array(16), view = new DataView(bytes.buffer);
    view.setUint32(0, this.tag); view.setUint32(4, 256 * 1024); view.setUint16(8, 1); view.setUint16(10, 1); view.setUint32(12, this.nextTsn);
    return bytes;
  }
  private packet(body: Uint8Array, tag = this.peerTag) {
    const bytes = new Uint8Array(12 + body.length), view = new DataView(bytes.buffer);
    view.setUint16(0, 5000); view.setUint16(2, 5000); view.setUint32(4, tag); bytes.set(body, 12);
    view.setUint32(8, crc(bytes), true); return bytes;
  }
  private send(type: number, body = new Uint8Array(), flags = 0) { this.emit(this.packet(chunk(type, body, flags))); }
  private establish() {
    this.connected = true; this.handshake = undefined; this.retries = 0;
    const queued = this.waiting; this.waiting = []; for (const bytes of queued) this.sendMessage(bytes);
  }
  sendMessage(bytes: Uint8Array) {
    if (this.closed) return;
    if (bytes.length > 128 * 1024 || this.sent.size > 256) throw new Error('Demasiadas señales de llamada.');
    if (!this.connected) { if (this.waiting.length >= 32) throw new Error('Demasiadas señales de llamada.'); this.waiting.push(bytes); return; }
    const sequence = this.ssn++ & 0xffff;
    for (let at = 0; at < bytes.length; at += 1100) {
      const payload = bytes.slice(at, at + 1100), tsn = this.nextTsn++ >>> 0;
      const data = new Uint8Array(12 + payload.length), view = new DataView(data.buffer);
      view.setUint32(0, tsn); view.setUint16(4, 0); view.setUint16(6, sequence); view.setUint32(8, 53); data.set(payload, 12);
      const packet = this.packet(chunk(0, data, (at === 0 ? 2 : 0) | (at + payload.length === bytes.length ? 1 : 0)));
      this.sent.set(tsn, packet); this.emit(packet);
    }
  }
  receive(bytes: Uint8Array) {
    if (this.closed || bytes.length < 16 || bytes.length > 132 * 1024) return;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (view.getUint16(0) !== 5000 || view.getUint16(2) !== 5000 || view.getUint32(8, true) !== crc(bytes)) return;
    const first = bytes[12], verification = view.getUint32(4);
    if ((first === 1 && verification !== 0) || (first !== 1 && verification !== this.tag)) return;
    for (let at = 12; at + 4 <= bytes.length;) {
      const type = bytes[at], flags = bytes[at + 1], length = view.getUint16(at + 2);
      if (length < 4 || at + length > bytes.length) return;
      const body = bytes.slice(at + 4, at + length), data = new DataView(body.buffer);
      if (type === 1 || type === 2) {
        if (body.length < 16 || !data.getUint32(0) || !data.getUint16(8) || !data.getUint16(10)) return;
        const peerTag = data.getUint32(0), peerInitial = data.getUint32(12);
        if (this.peerTag && this.peerTag !== peerTag) return;
        this.peerTag = peerTag; this.initialPeerTsn ??= peerInitial; this.peerTsn ??= (peerInitial - 1) >>> 0;
        if (type === 1) {
          const parameter = new Uint8Array(36); new DataView(parameter.buffer).setUint16(0, 7); new DataView(parameter.buffer).setUint16(2, 36); parameter.set(this.cookie, 4);
          this.send(2, join([this.init(), parameter]));
        } else {
          for (let p = 16; p + 4 <= body.length;) {
            const size = data.getUint16(p + 2); if (size < 4 || p + size > body.length) return;
            if (data.getUint16(p) === 7) { this.handshake = this.packet(chunk(10, body.slice(p + 4, p + size))); this.emit(this.handshake); break; }
            p += (size + 3) & ~3;
          }
        }
      } else if (type === 10) {
        if (body.length !== this.cookie.length || !body.every((b, i) => b === this.cookie[i])) return;
        this.send(11); this.establish();
      } else if (type === 11) this.establish();
      else if (type === 0 && this.connected && body.length >= 12 && this.peerTsn !== undefined) {
        const tsn = data.getUint32(0), distance = (tsn - this.peerTsn) | 0;
        if (data.getUint16(4) !== 0 || data.getUint32(8) !== 53 || distance > 256) return;
        if (distance > 0 && !this.received.has(tsn)) this.received.set(tsn, { flags, ssn: data.getUint16(6), bytes: body.slice(12) });
        while (this.received.has((this.peerTsn + 1) >>> 0)) {
          this.peerTsn = (this.peerTsn + 1) >>> 0; const part = this.received.get(this.peerTsn)!; this.received.delete(this.peerTsn);
          if (part.flags & 2) { this.fragments = []; this.fragmentSize = 0; this.fragmentSsn = part.ssn; }
          if (this.fragmentSsn !== part.ssn) return;
          this.fragmentSize += part.bytes.length;
          if (this.fragmentSize > 128 * 1024) { this.fail(); this.close(); return; }
          this.fragments.push(part.bytes);
          if (part.flags & 1) { this.message(join(this.fragments)); this.fragments = []; this.fragmentSsn = -1; }
        }
        const gaps = [...this.received.keys()].map(n => (n - this.peerTsn!) >>> 0).sort((a,b) => a-b);
        const sack = new Uint8Array(12 + gaps.length * 4), sackView = new DataView(sack.buffer);
        sackView.setUint32(0, this.peerTsn); sackView.setUint32(4, 256 * 1024); sackView.setUint16(8, gaps.length);
        gaps.forEach((n,i) => { sackView.setUint16(12+i*4,n); sackView.setUint16(14+i*4,n); }); this.send(3,sack);
      } else if (type === 3 && body.length >= 12) {
        const cumulative = data.getUint32(0), count = data.getUint16(8); if (body.length < 12 + count * 4) return;
        for (const tsn of this.sent.keys()) {
          const distance = (tsn - cumulative) | 0;
          if (distance <= 0) this.sent.delete(tsn);
          else for (let i=0;i<count;i++) if (distance >= data.getUint16(12+i*4) && distance <= data.getUint16(14+i*4)) this.sent.delete(tsn);
        }
        this.retries = 0;
      } else if (type === 4) this.send(5, body);
      else if (type === 6 || type === 7 || type === 8 || type === 14) { this.fail(); this.close(); return; }
      at += (length + 3) & ~3;
    }
  }
  close() { this.closed = true; clearInterval(this.timer); this.sent.clear(); this.received.clear(); this.waiting = []; this.fragments = []; this.cookie.fill(0); }
}
