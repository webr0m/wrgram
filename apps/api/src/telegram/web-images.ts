import { realpath, stat, readFile, open } from 'node:fs/promises';
import { isAbsolute, join, relative, sep } from 'node:path';
import { WEB_DOC_LIMIT, WEB_IMAGE_LIMIT, type WebMedia } from '@wrgram/telegram';
import { TelegramGatewayError } from './tdlib';
import type { TdValue } from './web-text'; import type { MediaDiagnosis } from './web-diagnostics';

/** Descargas simultáneas por sesión: por encima, la petición espera su turno en vez de rebotarse. */
const MAX_DOWNLOADS = 8;
/** Cola máxima de espera. Un `<img>` rebotado con 429 no se reintenta nunca: el hueco queda en blanco. */
const MAX_WAITING = 64;
const MAX_PENDING = 200;
const ALLOWED_MAX = 4000;
const PUBLISHED_READY_MAX = ALLOWED_MAX * 2;
const READY_GRACE_MS = 5 * 60_000;
/** `NativeMediaStore.java:126`: cada ocho segundos el puente mira si la descarga movió bytes. */
const STALL_WINDOW = 8_000;
/** `NativeMediaStore.java:121`: tres ventanas seguidas sin avance y el archivo pasa a la lista de fallos. */
const STALL_CHECKS = 3;

interface Waiting { resolve(): void }
type PublishedMedia = { doc?: { mime: string; name: string; limit: number }; ready: boolean }; interface PublishedReady extends PublishedMedia { expiresAt: number }

/** Las cinco clases que `WebMedia` anuncia: lo que no es una de ellas no es un archivo que la vista pueda pedir. */
const MEDIA_KINDS = new Set(['image', 'video', 'audio', 'file', 'sticker']);
/**
 * La forma que la proyección deja escrita. `mediaFile` y `chatPhotoMedia` ponen siempre id, clase, mime y nombre,
 * y un `File` crudo de TDLib —que trae `id` y `size` pero no clase ni mime— no la cumple. Sin esta prueba el borde
 * daría de alta identificadores que ninguna pantalla pidió, y `/media/:id` serviría lo primero que nombrara un
 * visitante con números.
 */
function isMedia(value: unknown): value is WebMedia {
  if (typeof value !== 'object' || value === null) return false;
  const node = value as Record<string, unknown>;
  return Number.isInteger(node.id) && Number(node.id) > 0 && typeof node.mime === 'string' && typeof node.name === 'string'
    && typeof node.kind === 'string' && MEDIA_KINDS.has(node.kind);
}
/**
 * Techo de nodos que el borde recorre por valor, medido sobre la proyección de verdad (`rondaVIII.test.ts`): el
 * fotograma cuesta tres nodos por fila de chat, cuatro por mensaje y nueve de base, así que incluso forzando la
 * lista al doble de su tope —mil chats y la ventana de 300 llena— son 4.282, la quinta parte del techo. Lo que hoy
 * deja ids fuera no es este corte: es la ventana de los 4.000 de `allowed`, que desde la VII desaloja por uso.
 */
const TREE_NODES = 20_000;

/** Only trusted projections supply a class limit; none may exceed Telegram's file ceiling. */
function documentLimit(value: unknown): number {
  const limit = Number(value);
  return Number.isSafeInteger(limit) && limit > 0 ? Math.min(limit, WEB_DOC_LIMIT) : WEB_DOC_LIMIT;
}

/**
 * La puerta de los archivos que esta sesión publicó: ids y mimes que decidió la proyección, nunca el visitante.
 * Sirve las fotos (tal como las trajo Telegram, sniffadas) y los documentos (con el mime anunciado), y abre la
 * ventana de bytes que necesitan las dos vistas de `web-documents.ts`. Sus tres listas —`readyIds`, `loadingIds`,
 * `failedIds`— son las mismas tres que el puente expone en `NativeMediaStore.java:90-92` y que la interfaz pinta
 * como «miniaturas listas», «descargando» y «con error».
 */
export class WebImageStore {
  private readonly allowed = new Set<number>();
  private readonly ready = new Set<number>();
  private readonly publishedReady = new Map<number, PublishedReady>();
  private readonly failed = new Set<number>();
  private readonly docs = new Map<number, { mime: string; name: string; limit: number }>();
  /** `NativeMediaStore.java:36`: ids cuya descarga ya se ordenó a TDLib y cuyo aviso aún no llega. */
  private readonly ordered = new Set<number>();
  private readonly pending = new Map<number, Promise<{ bytes: Buffer; mime: string }>>();
  private readonly waiting: Waiting[] = [];
  /** `NativeMediaStore.java:37-39`: la vigilancia del estancamiento, con su última lectura de bytes y sus ventanas. */
  private readonly watching = new Set<number>();
  private readonly lastBytes = new Map<number, number>();
  private readonly idle = new Map<number, number>();
  private downloading = 0;
  /** `changed` es el `schedule()` del puente: avisa a la sesión de que alguna de las tres listas cambió por su cuenta. */
  constructor(private readonly directory: string, private readonly invoke: (query: TdValue) => Promise<TdValue>, private readonly changed?: () => void) {}

  remember(media?: WebMedia): void {
    if (!media) return;
    for (const item of [media, media.thumbnail, ...(media.variants ?? [])]) {
      if (!item || !Number.isInteger(item.id) || item.id <= 0) continue;
      if (!this.touch(item.id)) this.allowed.add(item.id);
      // El mime de una foto se lee de sus bytes al servirla; lo demás sale por la tubería de archivos con el mime
      // que anunció Telegram —vídeo, audio, documento y sticker animado, que es un ZIP de Lottie— y con el techo
      // que la proyección trajo encima (`WEB_STICKER_LIMIT`, `NativeMediaStore.java:61`).
      if ('kind' in item && item.kind !== 'image') {
        this.docs.set(item.id, { mime: item.mime, name: item.name, limit: documentLimit(item.downloadLimit) });
      }
      if ('ready' in item && item.ready === true) this.ready.add(item.id);
    }
    // Un registro acotado: los ids se pueden volver a conceder al proyectar una página.
    while (this.allowed.size > ALLOWED_MAX) {
      const oldest = this.allowed.values().next().value!;
      this.allowed.delete(oldest); this.ready.delete(oldest); this.docs.delete(oldest); this.failed.delete(oldest); this.ordered.delete(oldest); this.watching.delete(oldest); this.lastBytes.delete(oldest); this.idle.delete(oldest);
    }
  }
  readyIds(): number[] { const now = Date.now(); const ids = new Set<number>(); for (const id of this.ready) if (this.allowed.has(id)) ids.add(id); for (const [id, lease] of this.publishedReady) if (lease.ready && (lease.expiresAt === Infinity || lease.expiresAt > now)) ids.add(id); return [...ids]; }
  /** Un id anunciado puede sobrevivir a su expulsión de allowed mientras el navegador todavía puede pedirlo. */
  advertiseReadyIds(ids: readonly unknown[]): number[] {
    const now = Date.now();
    const current = new Set<number>();
    for (const value of ids) {
      if (typeof value === 'number' && Number.isInteger(value) && value > 0 && ((this.ready.has(value) && this.allowed.has(value)) || (this.publishedReady.get(value)?.ready === true && this.publishedReady.get(value)?.expiresAt === Infinity))) current.add(value);
    }
    const demoted: number[] = [];
    for (const [id, lease] of this.publishedReady) {
      if (lease.expiresAt !== Infinity && lease.expiresAt <= now) this.publishedReady.delete(id);
      else if (lease.expiresAt === Infinity && lease.ready && !current.has(id)) demoted.push(id);
    }
    for (const id of demoted) {
      const lease = this.publishedReady.get(id)!;
      this.publishedReady.delete(id);
      this.publishedReady.set(id, { ...lease, expiresAt: now + READY_GRACE_MS });
    }
    for (const id of current) {
      const doc = this.docs.get(id);
      this.publishedReady.delete(id);
      this.publishedReady.set(id, { doc: doc ? { ...doc } : undefined, ready: true, expiresAt: Infinity });
    }
    for (const [id, lease] of this.publishedReady) {
      if (this.publishedReady.size <= PUBLISHED_READY_MAX) break;
      if (lease.expiresAt !== Infinity) this.publishedReady.delete(id);
    }
    return [...current];
  }
  private liveLease(id: number, refresh = false): PublishedReady | undefined {
    const lease = this.publishedReady.get(id);
    if (!lease) return undefined;
    const now = Date.now();
    if (lease.expiresAt !== Infinity && lease.expiresAt <= now) { this.publishedReady.delete(id); return undefined; }
    if (!refresh || lease.expiresAt === Infinity) return lease;
    const renewed = { ...lease, expiresAt: now + READY_GRACE_MS };
    this.publishedReady.delete(id); this.publishedReady.set(id, renewed);
    return renewed;
  }
  private authorize(id: number): boolean {
    if (!Number.isInteger(id) || id <= 0) return false;
    if (this.allowed.has(id)) { this.touch(id); this.liveLease(id, true); return true; }
    return this.liveLease(id, true) !== undefined;
  }
  private hasAuthorization(id: number): boolean {
    return Number.isInteger(id) && id > 0 && (this.allowed.has(id) || this.liveLease(id) !== undefined);
  }
  dispose(): void { this.publishedReady.clear(); this.progress.clear(); }
  /**
   * Lo que Android hace en cada proyección —`NativeMediaStore.register` (`NativeMediaStore.java:56`), con sus treinta
   * llamadas repartidas en veintitrés de `NativeSnapshot.java`, seis de `NativeBridge.java` y una de
   * `ConversationAdapter.java`— pero de una vez: recorrer el valor ya proyectado y dar de alta cada nodo que la
   * proyección anunció como multimedia, a la profundidad que sea. La web tiene unas treinta y cinco proyecciones más
   * de las que nadie registró a mano, y un id que no entró en `allowed` es un 404 en la cara del visitante: lo
   * rechazan `read`, `stream`, `prepare` y `onDisk`. Un nodo con forma de media se deja en manos de `remember`, que ya
   * baja por su `thumbnail` y sus `variants`, y el recorrido no entra dentro de él.
   */
  rememberTree(value: unknown): number {
    if (typeof value !== 'object' || value === null) return 0;
    const stack: unknown[] = [value];
    const walked = new Set<object>(); const published = new Map<number, PublishedMedia>();
    let nodes = 0;
    let found = 0;
    while (stack.length > 0 && nodes < TREE_NODES) {
      const node = stack.pop();
      if (typeof node !== 'object' || node === null || walked.has(node)) continue;
      walked.add(node); nodes += 1;
      if (isMedia(node)) { this.remember(node); found += 1; this.collectPublishedMedia(node, published); continue; }
      for (const child of Array.isArray(node) ? node : Object.values(node)) stack.push(child);
    }
    this.advertiseMediaIds(published); return found;
  }
  /**
   * `NativeMediaStore.loadingIds` (`NativeMediaStore.java:91`): lo que la sesión tiene en vuelo. En Android es el
   * conjunto `downloading` (`:36`), que `load` rellena antes de ordenar la descarga (`:100`) y `refresh` vacía cuando
   * el archivo aparece en disco (`:78`) o se da por perdido (`:72`, `:80`). Aquí lo forman las promesas de `pending`
   * —las fotos, porque `read` comparte una sola descarga por id— y los documentos que `prepare` ya ordenó.
   */
  loadingIds(): number[] { return [...new Set([...this.pending.keys(), ...this.ordered])].filter(id => this.hasAuthorization(id)); }
  /** `NativeMediaStore.failedIds` (`NativeMediaStore.java:92`): la lista que reanuda `media.retry`. */
  failedIds(): number[] { return [...this.failed].filter(id => this.hasAuthorization(id)); }
  /**
   * `NativeBridge.java:846`: reanuda cada archivo que esta sesión dio por fallido y devuelve cuántos se volvieron a
   * pedir. No espera los bytes: Android pasa dos callbacks vacíos a `media.load` y el `updateFile` los anuncia, así
   * que la respuesta del RPC sale al instante y la tarjeta se repinta con `mediaReady` cuando toca. Cada reanudación
   * pasa por `prepare` o por `read`, que son los dos caminos que el propio `load` de Android tiene por delante: limpia
   * la lista antes de ordenar (`:96`, `:104`) y deja el id en `downloading` si ya estaba en vuelo (`:100`).
   */
  retry(): number {
    const ids = this.failedIds();
    for (const id of ids) {
      this.failed.delete(id);
      const reanudada = this.docInfo(id) ? this.prepare(id) : this.read(id);
      reanudada.catch(() => { if (this.hasAuthorization(id)) this.failed.add(id); });
    }
    return ids.length;
  }
  /**
   * `updateFile` dice que TDLib ya tiene el archivo en disco. Sin este aviso la interfaz seguiría considerando la
   * imagen como pendiente y volvería a pedir la descarga en cada repintado. Es el `refresh` del puente
   * (`NativeMediaStore.java:62-81`) aplicado a un solo archivo, con sus tres reglas medidas: la marca de terminado
   * puede ir una actualización por detrás de los bytes (`:67`), una transferencia activa no es un fallo (`:70`) y lo
   * que llega a disco sale de las dos listas de espera (`:78`).
   */
  observe(file: TdValue): boolean {
    const id = Number(file?.id);
    if (!Number.isInteger(id) || !this.hasAuthorization(id)) return false; const progressChanged=this.recordProgress(file);
    // `NativeMediaStore.java:70`: una transferencia activa no es un fallo. Se desmarca y se espera al siguiente
    // aviso, que es lo que evita que la tarjeta oficie «reintentar» mientras Telegram sigue bajando.
    if (file?.local?.is_downloading_active === true) { this.failed.delete(id); return progressChanged; }
    const size = Math.max(Number(file?.size) || 0, Number(file?.expected_size) || 0);
    // `NativeMediaStore.java:67`: la marca de «terminado» puede ir una actualización por detrás de los bytes, y
    // TDLib solo reporta `downloadedSize == size` cuando el archivo ya existe en disco.
    const completed = file?.local?.is_downloading_completed === true
      || (size > 0 && Number(file?.local?.downloaded_size) >= size && typeof file?.local?.path === 'string' && file.local.path !== '');
    if (!completed || this.ready.has(id)) return progressChanged;
    this.ready.add(id); this.failed.delete(id); this.ordered.delete(id);
    return true;
  }
  read(id: number): Promise<{ bytes: Buffer; mime: string }> {
    if (!Number.isInteger(id) || !this.authorize(id)) return Promise.reject(this.notAuthorized('Imagen no disponible para esta sesión.', id));
    const existing = this.pending.get(id);
    if (existing) return existing;
    if (this.pending.size >= MAX_PENDING) return Promise.reject(new TelegramGatewayError(429, 'Hay demasiadas imágenes en descarga. Espera un momento.'));
    const task = this.load(id).finally(() => { this.pending.delete(id); });
    this.pending.set(id, task);
    return task;
  }
  /**
   * Ruta de un documento para que la respuesta lo mande como flujo: `/media/:id` no bufferiza los 64 MB de un
   * archivo en la memoria del miniPC, que costarían más que lo que pesa.
   */
  async stream(id: number): Promise<{ path: string; mime: string; size: number }> {
    const info = this.docInfo(id);
    if (!info) throw this.notAuthorized('Archivo no autorizado por esta vista.', id);
    const path = await this.onDisk(id, info.limit);
    return { path, mime: info.mime, size: (await stat(path)).size };
  }
  /**
   * Lo que la proyección anunció de un documento: el mime que dijo Telegram y su nombre. Las dos vistas de
   * archivo deciden con ellos, igual que Android decide con `media.mimeType(id)` y con el nombre del archivo
   * (`NativeBridge.java:5218` y `:5242`), nunca con lo que escriba el visitante. El `limit` es el techo con el que
   * esa clase de archivo se bajó, y viene de la misma proyección.
   */
  docInfo(id: number): { mime: string; name: string; limit: number } | undefined {
    if (!Number.isInteger(id) || id <= 0) return undefined;
    return this.docs.get(id) ?? this.liveLease(id, true)?.doc;
  }
  /**
   * `NativeMediaStore.load` (`NativeMediaStore.java:93-106`): el id tiene que haber salido ya de una proyección, el
   * tamaño se comprueba antes de pedir nada (`:97`), lo que ya está pedido no se vuelve a ordenar (`:100`) y lo que
   * TDLib rechaza pasa a la lista de fallos (`:105`). La divergencia está en el momento de responder: Android deja la
   * orden colgada del callback hasta que el archivo está o se da por perdido (`NativeBridge.java:841`), y aquí la
   * respuesta del rpc sale en cuanto TDLib acepta la descarga —`synchronous: false`— porque un archivo de decenas de
   * megabytes no puede tener abierta una petición HTTP; lo que llega después es `updateFile`, que sube la fila a
   * `mediaReady`.
   */
  async prepare(id: number): Promise<boolean> {
    if (!Number.isInteger(id) || id <= 0 || !this.authorize(id)) throw this.notAuthorized('Archivo no autorizado por esta vista.', id);
    const file = await this.invoke({ _: 'getFile', file_id: id });
    const size = Math.max(Number(file.size) || 0, Number(file.expected_size) || 0);
    const ceiling = this.ceiling(id);
    if (size > ceiling) { this.discard(id); throw new TelegramGatewayError(413, `Este archivo supera el límite de descarga de esta versión (${Math.floor(ceiling / (1024 * 1024))} MB).`); }
    if (this.ready.has(id)) { this.failed.delete(id); return true; }
    if (file.local?.is_downloading_completed) { this.ready.add(id); this.failed.delete(id); this.ordered.delete(id); return true; }
    if (this.ordered.has(id)) return false;
    this.ordered.add(id); this.recordProgress(file);
    try { const started=await this.slot(() => this.invoke({ _: 'downloadFile', file_id: id, priority: 32, offset: 0, limit: 0, synchronous: false })); this.observe(started); }
    catch (error) { this.discard(id); throw error; }
    this.watch(id);
    return false;
  }
  /**
   * `NativeMediaStore.watchStall` (`NativeMediaStore.java:107-127`): una transferencia puede seguir «activa» para
   * TDLib mientras la red no mueve ni un byte. El puente la mira cada ocho segundos (`:126`); si el archivo creció,
   * la cuenta de ventanas paradas vuelve a cero (`:119`), y si no, tras tres ventanas (`:121`) lo saca de las
   * descargas y lo apunta como fallido (`:122`) para que `media.retry` tenga algo que reanudar. En Android la
   * vigilancia la sostiene un `Handler` del hilo principal; aquí es un temporizador de Node que no mantiene vivo
   * el proceso, y solo cubre los documentos, porque una foto se baja dentro de la propia petición HTTP.
   */
  private watch(id: number): void {
    if (this.watching.has(id) || !this.ordered.has(id)) return;
    this.watching.add(id);
    const timer = setTimeout(() => { void this.watchStep(id); }, STALL_WINDOW);
    timer.unref?.();
  }
  private async watchStep(id: number): Promise<void> {
    this.watching.delete(id);
    // `:116`: lo que ya salió del vuelo o llegó a disco no necesita más vigilancia.
    if (!this.ordered.has(id) || this.ready.has(id)) { this.lastBytes.delete(id); this.idle.delete(id); return; }
    let downloaded = Number.NaN;
    try { downloaded = Number((await this.invoke({ _: 'getFile', file_id: id }))?.local?.downloaded_size); }
    catch { downloaded = Number.NaN; }
    // `:118-120`: sin lectura útil no hay avance, igual que en el puente cuando el archivo ya no está en su mapa.
    const moved = Number.isFinite(downloaded) && downloaded > (this.lastBytes.get(id) ?? -1);
    if (moved) this.lastBytes.set(id, downloaded);
    const quiet = moved ? 0 : (this.idle.get(id) ?? 0) + 1;
    this.idle.set(id, quiet);
    if (quiet < STALL_CHECKS) { this.watch(id); return; }
    this.lastBytes.delete(id); this.idle.delete(id);
    this.discard(id);
  }
  /** Bytes ya en disco de la sesión: lo que Android lee con `FileInputStream` sobre su copia descargada. */
  async localBytes(id: number, offset: number, want: number): Promise<Buffer> {
    const path = await this.onDisk(id, this.ceiling(id));
    const handle = await open(path, 'r');
    try {
      const info = await handle.stat();
      const start = Math.min(Math.max(0, Math.trunc(offset)), info.size);
      const buffer = Buffer.alloc(Math.max(0, Math.min(Math.trunc(want), info.size - start)));
      if (buffer.length) await handle.read(buffer, 0, buffer.length, start);
      return buffer;
    } finally { await handle.close(); }
  }
  async localSize(id: number): Promise<number> { return (await stat(await this.onDisk(id, this.ceiling(id)))).size; }
  /**
   * El techo con el que la proyección anunció cada archivo: los 8 MB de una foto, los 2 MB de un sticker animado
   * (`NativeMediaStore.java:61`) o los 64 MB del documento. Se lee de la fila proyectada, nunca de lo que pida el
   * visitante, y por eso la misma llamada sirve un `.mp4` y un `.tgs` sin que nadie tenga que recordar sus cifras.
   */
  private ceiling(id: number): number { return this.docInfo(id)?.limit ?? WEB_IMAGE_LIMIT; }
  /**
   * `NativeMediaStore.java:97`: lo que no cabe en su techo queda marcado como fallido, que es lo único que lo hace
   * visible en `mediaFailed` y, desde ahí, en la lista que reanuda `media.retry`. Las dos salidas malas de un archivo
   * en vuelo hacen lo mismo (`:72`, `:80`) y el error que TDLib devuelve en el callback de `load` también (`:105`).
   * Lo que todavía no está en disco no es un fallo: es una descarga pendiente, y por eso el 503 de `onDisk` no pasa
   * por aquí.
   */
  private discard(id: number): void {
    this.ordered.delete(id);
    if (!this.hasAuthorization(id)) return;
    this.failed.add(id);
    // `NativeBridge.java:841`: en Android la orden caída responde con su aviso; aquí la lista viaja con el snapshot,
    // así que lo que cambia sin que nadie lo pida —la vigilancia del estancamiento— tiene que pedir el repintado.
    this.changed?.();
  }
  /** TDLib también almacena medios proyectados en cachés específicas dentro de database. */
  private async located(file: TdValue): Promise<string | undefined> {
    const raw = typeof file?.local?.path === 'string' ? file.local.path : '';
    if (!raw) return undefined;
    try {
      const root = await realpath(this.directory);
      const path = await realpath(raw);
      const mediaDirectories = ['files', ...['profile_photos', 'thumbnails', 'stickers', 'stories'].map(name => join('database', name))];
      if (!mediaDirectories.some(directory => isInside(join(root, directory), path))) return undefined;
      return (await stat(path)).isFile() ? path : undefined;
    } catch { return undefined; }
  }
  /**
   * Ruta de un documento que ya está en el disco de la sesión, sin ordenar ninguna descarga. `displayFile`
   * (`NativeMediaStore.java:146-151`) devuelve null cuando el archivo no está y `response` (`:154`) lo paga con su
   * bloqueo; aquí la misma negativa es «Descarga primero el archivo.» (`NativeBridge.java:5217`). Meter una
   * descarga de decenas de megabytes dentro de la respuesta HTTP colgaría el hilo de la petición, y la interfaz ya
   * pide el archivo con `media.load` antes de ofrecer ninguna vista.
   */
  private async onDisk(id: number, ceiling: number): Promise<string> {
    if (!Number.isInteger(id) || id <= 0 || !this.authorize(id)) throw this.notAuthorized('Archivo no autorizado por esta vista.', id);
    const file = await this.invoke({ _: 'getFile', file_id: id });
    const size = Math.max(Number(file.size) || 0, Number(file.expected_size) || 0);
    if (size > ceiling) throw new TelegramGatewayError(413, `Este archivo supera el límite de descarga de esta versión (${Math.floor(ceiling / (1024 * 1024))} MB).`);
    const path = file.local?.is_downloading_completed === true ? await this.located(file) : undefined;
    if (!path) throw new TelegramGatewayError(503, 'Descarga primero el archivo.');
    if ((await stat(path)).size > ceiling) throw new TelegramGatewayError(413, 'El archivo supera el límite de descarga de Telegram de 4 GB.');
    // `NativeMediaStore.java:74-78`: el puente refresca antes de enseñar el archivo, y un documento que ya está en su
    // sitio privado sale de las dos listas de espera y entra en la de listos. Aquí se lee en el mismo momento en que
    // alguien lo abre, que es la prueba de que existe.
    this.ready.add(id); this.failed.delete(id); this.ordered.delete(id);
    return path;
  }
  /** El cupo solo protege las descargas reales: un archivo ya en disco se sirve sin ocupar plaza. */
  private slot<T>(task: () => Promise<T>): Promise<T> {
    if (this.downloading < MAX_DOWNLOADS) { this.downloading += 1; return this.run(task); }
    if (this.waiting.length >= MAX_WAITING) return Promise.reject(new TelegramGatewayError(429, 'Hay demasiadas imágenes en descarga. Espera un momento.'));
    return new Promise<T>((resolve) => {
      this.waiting.push({ resolve: () => { resolve(this.run(task)); } });
    });
  }
  private async run<T>(task: () => Promise<T>): Promise<T> {
    try { return await task(); } finally { this.release(); }
  }
  private release(): void {
    const next = this.waiting.shift();
    if (next) next.resolve(); else this.downloading -= 1;
  }
  private async load(id: number): Promise<{ bytes: Buffer; mime: string }> {
    let file = await this.invoke({ _: 'getFile', file_id: id }); this.recordProgress(file);
    const size = Math.max(Number(file.size) || 0, Number(file.expected_size) || 0);
    if (size > WEB_IMAGE_LIMIT) { this.discard(id); throw new TelegramGatewayError(413, 'La imagen supera el límite web de 8 MB.'); }
    if (!file.local?.is_downloading_completed) {
      file = await this.slot(() => this.invoke({ _: 'downloadFile', file_id: id, priority: 16, offset: 0, limit: WEB_IMAGE_LIMIT + 1, synchronous: true }));
    }
    if (!file.local?.is_downloading_completed || typeof file.local.path !== 'string' || !file.local.path) throw new TelegramGatewayError(503, 'Telegram aún no ha terminado de descargar la imagen.');
    const path = await this.located(file);
    if (!path) { const why = this.diagnose(id); this.discard(id); throw Object.assign(new TelegramGatewayError(404, 'Imagen no disponible para esta sesión.'), { mediaDiagnosis: why }); }
    if ((await stat(path)).size > WEB_IMAGE_LIMIT) { this.discard(id); throw new TelegramGatewayError(413, 'La imagen supera el límite web de 8 MB.'); }
    const bytes = await readFile(path);
    if (bytes.length > WEB_IMAGE_LIMIT) { this.discard(id); throw new TelegramGatewayError(413, 'La imagen supera el límite web de 8 MB.'); }
    const mime = imageMime(bytes);
    if (!mime) throw new TelegramGatewayError(415, 'El archivo no es una imagen compatible.');
    this.ready.add(id); this.failed.delete(id);
    return { bytes, mime };
  }
  /**
   * El mapa del puente es `new LinkedHashMap<>(32,.75f,true)` (`NativeMediaStore.java:32`): **orden de acceso**. El
   * `known.put` de un id ya registrado (`:57`) y los dos `known.get` del camino de servicio —`load` (`:94`) y la
   * vigilancia del estancamiento (`:117`)— pasan el id al final de la cola, y el desalojo de `:58` corta por la
   * cabecera, o sea por el menos usado. Un `Set` de JS pierde esa mitad: `add` de un número que ya estaba no lo
   * reordena, así que aquí lo mueven el alta repetida y cada lectura de `read`, `prepare` y `onDisk`. Sin esto la
   * ventana de 4.000 desalojaba por orden de alta: ni el re-registro ni la lectura devolvían el puesto. Medido sobre
   * el almacén: 90 frames con su página de 90 ids cortaban 140 veces 70 archivos que seguían en pantalla; con `touch`, cero.
   */
  private touch(id: number): boolean {
    if (!this.allowed.has(id)) return false;
    this.allowed.delete(id); this.allowed.add(id);
    return true;
  }
  beginStatePublication(): void {
    const now = Date.now();
    for (const [id, lease] of this.publishedReady) {
      if (lease.expiresAt === Infinity) {
        this.publishedReady.delete(id);
        this.publishedReady.set(id, { ...lease, expiresAt: now + READY_GRACE_MS });
      } else if (lease.expiresAt <= now) this.publishedReady.delete(id);
    }
    this.trimPublishedReady();
  }
  private collectPublishedMedia(media: WebMedia, target: Map<number, PublishedMedia>): void {
    for (const item of [media, media.thumbnail, ...(media.variants ?? [])]) {
      if (!item || !Number.isInteger(item.id) || item.id <= 0) continue;
      const previous = target.get(item.id);
      const doc = 'kind' in item && item.kind !== 'image' ? { mime: item.mime, name: item.name, limit: documentLimit(item.downloadLimit) } : undefined;
      const ready = 'ready' in item && item.ready === true;
      target.set(item.id, { doc: doc ?? previous?.doc, ready: ready || previous?.ready === true });
    }
  }
  private advertiseMediaIds(media: ReadonlyMap<number, PublishedMedia>): void {
    for (const [id, info] of media) {
      const previous = this.publishedReady.get(id);
      const doc = info.doc ?? previous?.doc;
      this.publishedReady.delete(id);
      this.publishedReady.set(id, { doc: doc ? { ...doc } : undefined, ready: info.ready || previous?.ready === true, expiresAt: Infinity });
    }
    this.trimPublishedReady();
  }
  private trimPublishedReady(): void {
    for (const [id, lease] of this.publishedReady) {
      if (this.publishedReady.size <= PUBLISHED_READY_MAX) break;
      if (lease.expiresAt !== Infinity) this.publishedReady.delete(id);
    }
  }
  /**
   * Por qué un id rebotaría: las seis listas que deciden, leídas sin tocar el reloj de ninguna. El lote de
   * diagnóstico del 404 necesita saber si el archivo nunca se proyectó, si se proyectó y lo desalojó la ventana de
   * los 4.000, o si la lease del anuncio ya venció —tres cosas que desde el log se ven idénticas.
   */
  diagnose(id: number): MediaDiagnosis {
    const lease = this.publishedReady.get(id);
    const live = lease !== undefined && (lease.expiresAt === Infinity || lease.expiresAt > Date.now());
    return {
      allowed: this.allowed.has(id),
      ready: this.ready.has(id) || (live && lease!.ready === true),
      lease: !live ? 'none' : lease!.expiresAt === Infinity ? 'infinite' : 'grace',
      doc: this.docs.has(id), failed: this.failed.has(id), ordered: this.ordered.has(id),
    };
  }
  /** El 404 del archivo, con la pertenencia pegada al error: la ruta la escribe sin volver a mirar el almacén. */
  private notAuthorized(message: string, id: number): TelegramGatewayError {
    return Object.assign(new TelegramGatewayError(404, message), { mediaDiagnosis: this.diagnose(id) });
  }
  private readonly progress=new Map<number,{id:number;downloaded:number;total:number}>();
  /** Project only the bytes of authorized, in-flight files. Never include TDLib paths. */
  progressSnapshot():{id:number;downloaded:number;total:number}[]{
    const loading=new Set(this.loadingIds());
    for(const id of this.progress.keys())if(!loading.has(id)||this.ready.has(id)||this.failed.has(id))this.progress.delete(id);
    return [...this.progress.values()].map(value=>({...value}));
  }
  private recordProgress(file:TdValue):boolean{
    const id=Number(file?.id);
    if(!this.hasAuthorization(id)||(!this.ordered.has(id)&&!this.pending.has(id))||!file.local)return false;
    const safe=(value:unknown)=>typeof value==='number'&&Number.isFinite(value)?Math.min(Number.MAX_SAFE_INTEGER,Math.max(0,Math.floor(value))):0;
    const total=Math.max(safe(file.size),safe(file.expected_size)),received=safe(file.local.downloaded_size);
    const downloaded=total>0?Math.min(total,received):received,previous=this.progress.get(id);
    if(previous?.downloaded===downloaded&&previous.total===total)return false;
    this.progress.set(id,{id,downloaded,total});
    while(this.progress.size>ALLOWED_MAX)this.progress.delete(this.progress.keys().next().value!);
    return true;
  }
}
function isInside(directory: string, file: string): boolean {
  const within = relative(directory, file);
  return Boolean(within) && within !== '..' && !within.startsWith(`..${sep}`) && !isAbsolute(within);
}

function imageMime(bytes: Buffer): string | undefined {
  if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'image/jpeg';
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'image/png';
  if (/^GIF8[79]a$/.test(bytes.subarray(0, 6).toString('ascii'))) return 'image/gif';
  if (bytes.length >= 12 && bytes.subarray(0, 4).toString('ascii') === 'RIFF' && bytes.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  return undefined;
}
