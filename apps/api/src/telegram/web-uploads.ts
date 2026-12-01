import { randomBytes } from 'node:crypto';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { TelegramGatewayError } from './tdlib';
import { telegramUploadLimit } from '@wrgram/telegram';
import { WebUploadParts } from './web-upload-parts';
import { WebUploadHandoff } from './web-upload-handoff';

/** Single-request transport limit. Larger files use bounded chunks, up to Telegram's account limit. */
export const WEB_UPLOAD_LIMIT = 64 * 1024 * 1024;
const MAX_UPLOADS = 12;
const MAX_TOTAL = 16 * 1024 * 1024 * 1024;
/** Un vale sin usar se borra del disco: el panel de adjuntos puede cerrarse sin avisar al servidor. */
const TTL_MS = 30 * 60 * 1000;

export type WebUploadKind = 'photo' | 'video' | 'videoNote' | 'voiceNote' | 'animation' | 'audio' | 'document';
export interface WebUploadMetadata {
  name: unknown; mime: unknown; width?: unknown; height?: unknown; duration?: unknown;
  note?: unknown; voice?: unknown; waveform?: unknown; document?: unknown;
}

/**
 * Lo que `NativeBridge.java` fija alrededor del micrófono y no admite regateo: la grabación corta por debajo
 * de un KiB (`:4948`), la duración se mide en segundos y no pasa de sesenta (`:4949`) y la forma son como
 * mucho cien barras de cinco bits (`:4943`). El contenedor es el que TDLib acepta por su `inputVoiceNote`:
 * OGG/Opus, MP3 o M4A —el mismo m4a que escribe el `MediaRecorder` de Android en `:4937-4938`—, y un webm
 * no es una nota de voz de Telegram, así que se niega antes de gastar el viaje.
 */
export const VOICE_MIN_BYTES = 1_024;
export const VOICE_MAX_SECONDS = 60;
export const VOICE_WAVEFORM_BARS = 100;
/** Base64 de la barra única en cero: el `waveform = new byte[]{0}` con el que Android no manda forma vacía (`:4949`). */
export const VOICE_SILENT_WAVEFORM = 'AA==';
const VOICE_MIME = /^audio\/(ogg|mp4|m4a|x-m4a|mpeg|mp3)$/;
export const VOICE_BAD_CONTAINER = 'Una nota de voz tiene que llegar en OGG/Opus, MP3 o M4A: el navegador no graba en ninguno de esos formatos.';
export const VOICE_EMPTY = 'La grabación quedó vacía. Inténtalo de nuevo.';
export const VOICE_BAD_WAVEFORM = 'La forma de la nota de voz no es válida.';
export const VOICE_DENIED = 'Este chat no permite notas de voz.';
export const VIDEO_NOTE_DENIED = 'Este chat no permite videomensajes.';
export const GIF_DENIED = 'Este chat no permite enviar GIF o stickers.';

export interface WebUpload {
  token: string;
  path: string;
  name: string;
  mime: string;
  size: number;
  kind: WebUploadKind;
  /** Medidas que lee el navegador antes de subir. TDLib las acepta en cero y las corrige él. */
  width: number;
  height: number;
  duration: number;
  /** Base64 de las barras de cinco bits que el navegador midió (`NativeBridge.java:4943`); vacío si no las hay. */
  waveform: string;
  /** La conversación a la que `share.import` pegó este vale (`NativeBridge.java:4774`, `item.chat`). Sin sello, el vale es del panel de adjuntos y no de un compartir. */
  chat?: string;
}

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif',
  'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm',
  'audio/mpeg': 'mp3', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/wav': 'wav',
  'application/pdf': 'pdf', 'text/plain': 'txt', 'application/zip': 'zip',
};

/**
 * Lo que el navegador declara, corregido por las primeras bytes: un cliente no convierte un jpg en
 * vídeo poniéndole cabecera, y de la clase depende qué `inputMessage*` se construye.
 */
function sniff(bytes: Buffer): string | undefined {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'image/png';
  if (bytes.length >= 6 && /^GIF8[79]a$/.test(bytes.subarray(0, 6).toString('ascii'))) return 'image/gif';
  if (bytes.length >= 12 && bytes.subarray(0, 4).toString('ascii') === 'RIFF' && bytes.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  if (bytes.length >= 12 && bytes.subarray(4, 8).toString('ascii') === 'ftyp') return 'video/mp4';
  if (bytes.length >= 4 && bytes.subarray(0, 4).toString('ascii') === 'OggS') return 'audio/ogg';
  return undefined;
}

function kindOf(mime: string, note: boolean, voice: boolean): WebUploadKind {
  if (mime === 'image/gif') return 'animation';
  if (mime.startsWith('image/')) return 'photo';
  // La nota de voz es una clase propia en TDLib (`inputMessageVoiceNote`) y solo lo es si el contenedor lo
  // admite: lo comprueba `put` antes de llegar aquí, porque un webm grabado a medias no es una nota.
  if (voice) return 'voiceNote';
  if (mime.startsWith('video/')) return note ? 'videoNote' : 'video';
  if (mime.startsWith('audio/')) return 'audio';
  return 'document';
}

/**
 * Las barras que el navegador ya recortó a cien (`NativeBridge.java:4943`): llegan como base64 y se devuelven
 * como llegan, porque TDLib pide `bytes` y el JSON del binding los quiere en ese formato. Nada se inventa
 * cuando faltan: `''` es lo que Android manda cuando el micrófono no dio ninguna muestra (`:4949`).
 */
export function voiceWaveform(value: unknown): string {
  if (value === undefined || value === null || value === '') return '';
  if (typeof value !== 'string' || !/^[A-Za-z0-9+/=_-]{1,256}$/.test(value)) throw new TelegramGatewayError(400, VOICE_BAD_WAVEFORM);
  const canonical = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
  const bars = Buffer.from(canonical, 'base64');
  if (!bars.length || bars.length > VOICE_WAVEFORM_BARS || bars.toString('base64') !== canonical) {
    throw new TelegramGatewayError(400, VOICE_BAD_WAVEFORM);
  }
  return bars.toString('base64');
}

/** Nombre para la burbuja. Nunca es una ruta: se quitan separadores, los tramos «.» sueltos y los controles. */
export function uploadName(value: unknown): string {
  const parts = (typeof value === 'string' ? value : '')
    .replace(/[\u0000-\u001f\\\/:?*"<>|]/g, ' ')
    .split(' ')
    .filter(part => part && !/^\.{1,2}$/.test(part))
    .join(' ');
  return parts.slice(0, 120) || 'archivo';
}

/** Medida anunciada por el navegador: entera, plausible y sin inventar. Cero significa «no lo sé». */
function dim(value: unknown, maximum: number): number {
  const n = typeof value === 'string' ? Number(value) : NaN;
  return Number.isSafeInteger(n) && n >= 0 && n <= maximum ? n : 0;
}

const declaredMime = (value: unknown): string => {
  const raw = typeof value === 'string' ? value.split(';')[0].trim().toLowerCase() : '';
  return /^[a-z0-9.+-]{1,40}\/[a-z0-9.+-]{1,60}$/.test(raw) ? raw : '';
};

function details(input: WebUploadMetadata, head: Buffer, size: number) {
  const declared = declaredMime(input.mime);
  const announced = input.voice === true && VOICE_MIME.test(declared) ? declared : sniff(head) ?? declared;
  const mime = announced || 'application/octet-stream';
  if (input.voice === true) {
    if (!VOICE_MIME.test(mime)) throw new TelegramGatewayError(400, VOICE_BAD_CONTAINER);
    if (size < VOICE_MIN_BYTES) throw new TelegramGatewayError(400, VOICE_EMPTY);
  }
  return {
    name: uploadName(input.name), mime, kind: input.document === true ? 'document' as const : kindOf(mime, input.note === true, input.voice === true),
    width: dim(input.width, 10000), height: dim(input.height, 10000), waveform: voiceWaveform(input.waveform),
    duration: input.voice === true ? Math.min(dim(input.duration, 86400), VOICE_MAX_SECONDS) : dim(input.duration, 86400),
  };
}

interface Slot { upload: WebUpload; at: number }

/** Lo que ve el cliente: el vale y lo que hay que pintar, nunca la ruta del miniPC. */
export function uploadView(upload: WebUpload) {
  const { token, name, mime, size, kind, width, height, duration } = upload;
  return { token, name, mime, size, kind, width, height, duration };
}

/**
 * Bytes que la persona acaba de elegir y aún no han salido hacia Telegram. Viven en el directorio de la
 * sesión, así que TDLib los lee por ruta local y el alta de la sesión los borra con todo lo demás.
 */
export class WebUploadStore {
  private readonly dir: string;
  private readonly slots = new Map<string, Slot>();
  private total = 0;
  private parts?: WebUploadParts;
  private readonly handoff: WebUploadHandoff;
  private recovery?: Promise<void>;

  constructor(sessionDir: string, private readonly accountLimit: () => number = () => telegramUploadLimit(false)) {
    this.dir = join(sessionDir, 'uploads');
    this.handoff = new WebUploadHandoff(this.dir, bytes => { this.total -= bytes; });
  }

  maximumSize(): number { return this.accountLimit() >= telegramUploadLimit(true) ? telegramUploadLimit(true) : telegramUploadLimit(false); }
  chunks(): WebUploadParts {
    return this.parts ??= new WebUploadParts(this.dir, () => this.maximumSize(), () => ({ count: this.slots.size + this.handoff.count, bytes: this.total }), async part => {
      const info = details(part.input, part.head, part.size);
      const path = join(this.dir, `${part.token}.${EXTENSIONS[info.mime] ?? 'bin'}`);
      const upload: WebUpload = { ...info, token: part.token, path, size: part.size };
      await rename(part.path, path);
      this.slots.set(part.token, { upload, at: Date.now() }); this.total += part.size;
      return upload;
    }, token => this.get(token));
  }

  restore(): Promise<void> { return this.recovery ??= this.handoff.restore().then(bytes => { this.total += bytes; }); }
  async sent(token: string, message: { chat_id?: unknown; id?: unknown; sending_state?: unknown }): Promise<void> {
    const upload = this.get(token); if (!upload) return;
    if (!message.sending_state) { await this.drop(token); return; }
    await this.handoff.retain(upload, message); this.slots.delete(token);
  }
  messageFinished(chat: unknown, id: unknown): Promise<void> { return this.handoff.finish(chat, id); }
  messageFailed(chat: unknown, oldId: unknown, newId: unknown): Promise<void> { return this.handoff.move(chat, oldId, newId); }

  async put(input: WebUploadMetadata & { bytes: Buffer }): Promise<WebUpload> {
    const bytes = input.bytes;
    if (!Buffer.isBuffer(bytes) || bytes.length === 0) throw new TelegramGatewayError(400, 'El archivo llegó vacío.');
    if (bytes.length > WEB_UPLOAD_LIMIT) {
      throw new TelegramGatewayError(413, `El archivo supera el límite web de ${Math.floor(WEB_UPLOAD_LIMIT / 1024 / 1024)} MB.`);
    }
    if (this.slots.size >= MAX_UPLOADS || this.total + bytes.length > MAX_TOTAL) await this.evict(1);
    if (this.total + (this.parts?.reserved ?? 0) + bytes.length > MAX_TOTAL || this.slots.size + this.handoff.count + (this.parts?.count ?? 0) >= MAX_UPLOADS) throw new TelegramGatewayError(507, 'Termina o descarta archivos pendientes antes de añadir otro.');
    const token = randomBytes(12).toString('base64url');
    const info = details(input, bytes.subarray(0, 32), bytes.length);
    const path = join(this.dir, `${token}.${EXTENSIONS[info.mime] ?? 'bin'}`);
    const upload: WebUpload = { ...info, token, path, size: bytes.length };
    await mkdir(this.dir, { recursive: true, mode: 0o700 });
    await writeFile(path, bytes, { mode: 0o600 });
    this.slots.set(token, { upload, at: Date.now() });
    this.total += bytes.length;
    return upload;
  }

  get(token: string): WebUpload | undefined {
    const slot = this.slots.get(token);
    if (!slot) return undefined;
    if (Date.now() - slot.at > TTL_MS) {
      void this.drop(token);
      return undefined;
    }
    slot.at = Date.now();
    return slot.upload;
  }

  list(): WebUpload[] {
    const now = Date.now();
    return [...this.slots.values()].filter(slot => now - slot.at <= TTL_MS).map(slot => slot.upload);
  }

  async drop(token: string): Promise<void> {
    await this.parts?.cancel(token);
    const slot = this.slots.get(token);
    if (!slot) return;
    this.slots.delete(token);
    this.total -= slot.upload.size;
    await rm(slot.upload.path, { force: true }).catch(() => undefined);
  }

  /** Descarta los más antiguos hasta dejar sitio; el panel de adjuntos no puede llenar el miniPC. */
  private async evict(target: number): Promise<void> {
    const oldest = [...this.slots.entries()].sort((a, b) => a[1].at - b[1].at);
    for (const [token] of oldest.slice(0, Math.max(target, 1))) await this.drop(token);
  }

  async clear(options: { preserveInFlight?: boolean } = {}): Promise<void> {
    await this.parts?.clear();
    await this.handoff.clear(options.preserveInFlight === true);
    if (options.preserveInFlight) { for (const { upload } of this.slots.values()) { await rm(upload.path, { force: true }).catch(() => undefined); this.total -= upload.size; } this.slots.clear(); return; }
    this.slots.clear();
    this.total = 0;
    await rm(this.dir, { recursive: true, force: true }).catch(() => undefined);
  }
}
