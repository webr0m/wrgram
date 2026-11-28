import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { TelegramGatewayError } from './tdlib';
import type { TdValue } from './web-text';

/**
 * La cola de descargas del puente web, portada de `DownloadsPolicy.java`: los tres topes de la búsqueda
 * (`:12-14`), las cinco redes y los cuatro niveles (`:33-58`), los diez campos del ajuste de Telegram
 * (`:60-96`), las tres clases del archivo (`:98-121`), las quince claves de la fila (`:128-152`) y las cuatro
 * redes guardadas (`:164-180`). Las órdenes salen de `NativeBridge.java:629-638`. Del visitante solo viajan el
 * filtro de la búsqueda, el id del archivo y la red que se ajusta: la lista la escribe Telegram, nunca aquí.
 */

/** `DownloadsPolicy.java:12-14`: búsqueda, offset y página que el puente pone antes de preguntar a Telegram. */
export const DOWNLOAD_QUERY_LIMIT = 128;
export const DOWNLOAD_OFFSET_LIMIT = 512;
export const DOWNLOAD_PAGE = 50;

/** `DownloadsPolicy.java:19`, `:26`, `:35`, `:43`, `:76`: las cuatro frases de la política y su preset ausente. */
export const DOWN_BAD_QUERY = 'Búsqueda de descargas no válida.';
export const DOWN_BAD_OFFSET = 'Offset de descargas no válido.';
export const DOWN_BAD_NETWORK = 'Elige una red: wifi, mobile, roaming u other.';
export const DOWN_BAD_LEVEL = 'Elige un nivel: off, low, medium o high.';
export const DOWN_NO_PRESETS = 'Telegram no devolvió los niveles de descarga automática.';
/** `NativeBridge.java:4195` y `:4204`: las dos negativas de los manejadores. */
export const DOWN_ADD_FAILED = 'No se pudo volver a poner el archivo en cola.';
export const DOWN_RULE_FAILED = 'No se pudo preparar la regla de descarga.';

/** Las cuatro redes que la pantalla lista (`NativeBridge.java:4199` con `DownloadsPolicy.java:169`), sin `none`. */
export const DOWNLOAD_NETWORKS = ['wifi', 'mobile', 'roaming', 'other'];
/** `DownloadsPolicy.java:49-58`: la misma tabla, con el nombre de tipo que TDLib espera. */
const NETWORK_TYPES: Record<string, TdValue> = {
  wifi: { _: 'networkTypeWiFi' },
  mobile: { _: 'networkTypeMobile' },
  roaming: { _: 'networkTypeMobileRoaming' },
  other: { _: 'networkTypeOther' },
  none: { _: 'networkTypeNone' },
};
const LEVELS = /^(?:off|low|medium|high)$/;

function invalid(message: string): never { throw new TelegramGatewayError(400, message); }
const whole = (value: unknown): number => Number(value) || 0;

/** `DownloadsPolicy.query` (`:16-21`): ausente es vacío; lo que pasa del tope se rechaza sin preguntar. */
export function downloadQuery(params: TdValue): string {
  const value = params.query;
  if (value === undefined) return '';
  if (typeof value !== 'string' || value.length > DOWNLOAD_QUERY_LIMIT) invalid(DOWN_BAD_QUERY);
  return value;
}
/** `:23-28`: el offset lo dio Telegram en la página anterior; aquí solo se mide, no se interpreta. */
export function downloadOffset(params: TdValue): string {
  const value = params.offset;
  if (value === undefined) return '';
  if (typeof value !== 'string' || value.length > DOWNLOAD_OFFSET_LIMIT) invalid(DOWN_BAD_OFFSET);
  return value;
}
/** `:30-31`: los dos alcances se excluyen. Si la pantalla manda los dos, Android no filtra ninguno. */
export function onlyActive(params: TdValue): boolean { return params.active === true && params.completed !== true; }
export function onlyCompleted(params: TdValue): boolean { return params.completed === true && params.active !== true; }

/** `:33-39`: la red de la regla. `none` se acepta como tipo pero no sale en la lista de la pantalla. */
export function downloadNetwork(params: TdValue): string {
  const value = params.network;
  if (typeof value !== 'string' || !/^(?:wifi|mobile|roaming|other|none)$/.test(value)) invalid(DOWN_BAD_NETWORK);
  return value;
}
/** `:41-47`: el nivel elegido; `off` no es un preset de Telegram, es la descarga automática apagada. */
export function downloadLevel(params: TdValue): string {
  const value = params.level;
  if (typeof value !== 'string' || !LEVELS.test(value)) invalid(DOWN_BAD_LEVEL);
  return value;
}
/** `DownloadsPolicy.networkType` (`:49-58`): la red ya validada se traduce al tipo que pide TDLib. */
export function networkType(network: string): TdValue {
  const value = NETWORK_TYPES[network];
  if (!value) invalid(DOWN_BAD_NETWORK);
  return value;
}
/** `NativeBridge.java:4188` con `BridgePolicy.java:59`: la interfaz manda el id de archivo como texto y TDLib lo quiere entero. */
export function downloadFileId(params: TdValue): number {
  const value = params.fileId;
  if (typeof value !== 'string' || !/^[1-9][0-9]{0,9}$/.test(value) || Number(value) > 2147483647) invalid('Identificador no válido.');
  return Number(value);
}
/** `NativeBridge.java:4194-4195`: sin chat y sin mensaje TDLib no sabe de qué mensaje volver a bajar el archivo. */
export function downloadSource(params: TdValue): { chatId: string; messageId: string } {
  const chatId = typeof params.chatId === 'string' && /^[1-9][0-9]{0,19}$/.test(params.chatId) ? params.chatId : '';
  const messageId = typeof params.messageId === 'string' && /^[1-9][0-9]{0,19}$/.test(params.messageId) ? params.messageId : '';
  if (!chatId || !messageId) invalid(DOWN_ADD_FAILED);
  return { chatId, messageId };
}

/** `DownloadsPolicy.settings` (`:60-66`): los diez campos del nivel, con las claves cortas que lee la pantalla. */
export function downloadSettings(value: TdValue | null | undefined): TdValue {
  if (!value) return {};
  return {
    enabled: value.is_auto_download_enabled === true, photoLimit: whole(value.max_photo_file_size),
    videoLimit: whole(value.max_video_file_size), otherLimit: whole(value.max_other_file_size),
    bitrate: whole(value.video_upload_bitrate), preloadVideos: value.preload_large_videos === true,
    preloadAudio: value.preload_next_audio === true, preloadStories: value.preload_stories === true,
    lessDataForCalls: value.use_less_data_for_calls === true,
  };
}
/** `:68-73`: los tres presets con su etiqueta en español, en el orden que la pantalla los ofrece. */
export function downloadPresets(value: TdValue): TdValue {
  return {
    low: { label: 'Bajo', settings: downloadSettings(value?.low) },
    medium: { label: 'Medio', settings: downloadSettings(value?.medium) },
    high: { label: 'Alto', settings: downloadSettings(value?.high) },
  };
}
/**
 * `:75-96`: la escritura parte del preset de Telegram para ese nivel —`off` parte del medio— y copia sus
 * techos, que es lo que Android hace: la app no inventa números, los recibe de Telegram y los apaga a cero.
 */
export function downloadWrite(params: TdValue, presets: TdValue): TdValue {
  if (!presets?.medium) invalid(DOWN_NO_PRESETS);
  const level = downloadLevel(params);
  const off = level === 'off';
  const source = level === 'low' ? presets.low ?? presets.medium : level === 'high' ? presets.high ?? presets.medium : presets.medium;
  return {
    _: 'autoDownloadSettings',
    is_auto_download_enabled: !off,
    max_photo_file_size: off ? 0 : whole(source.max_photo_file_size),
    max_video_file_size: off ? 0 : whole(source.max_video_file_size),
    max_other_file_size: off ? 0 : whole(source.max_other_file_size),
    video_upload_bitrate: whole(source.video_upload_bitrate),
    preload_large_videos: off ? false : source.preload_large_videos === true,
    preload_next_audio: off ? false : source.preload_next_audio === true,
    preload_stories: off ? false : source.preload_stories === true,
    use_less_data_for_calls: source.use_less_data_for_calls === true,
  };
}

/** `DownloadsPolicy.name` (`:98-108`): el nombre lo escribe Telegram; los tres de abajo son los que el puente nombra. */
export function downloadName(message: TdValue | null): string {
  const content = message?.content;
  switch (content?._) {
    case 'messageDocument': return String(content.document?.file_name ?? '');
    case 'messageVideo': return String(content.video?.file_name ?? '');
    case 'messageAudio': return String(content.audio?.file_name ?? '');
    case 'messageVoiceNote': return 'Nota de voz.ogg';
    case 'messagePhoto': return 'Foto.jpg';
    case 'messageSticker': return 'Sticker.webp';
    default: return '';
  }
}
/** `:110-121`: ocho clases y el «archivo» de abajo; la animación existe aquí y no en el nombre. */
export function downloadKind(message: TdValue | null): string {
  const content = message?.content;
  switch (content?._) {
    case 'messageDocument': return 'documento';
    case 'messageVideo': return 'vídeo';
    case 'messageAudio': return 'audio';
    case 'messageVoiceNote': return 'nota de voz';
    case 'messagePhoto': return 'foto';
    case 'messageSticker': return 'sticker';
    case 'messageAnimation': return 'animación';
    default: return 'archivo';
  }
}
/** `:123-126`: los tres contadores que Telegram trae en la propia búsqueda. */
export function downloadCounts(value: TdValue | undefined): TdValue {
  return { active: whole(value?.active_count), paused: whole(value?.paused_count), completed: whole(value?.completed_count) };
}
/**
 * `:128-152`: la fila de la cola. El estado se decide con cuatro hechos y en el orden del puente: lo completado
 * manda sobre lo pausado, y lo pausado sobre lo que TDLib sigue bajando. El progreso sale de los bytes del
 * archivo, no de un tanto por ciento que nadie calcula; sin tamaño solo hay cero, o cien si ya terminó.
 */
export function downloadEntry(download: TdValue, file: TdValue | undefined, chatTitle: string): TdValue | undefined {
  if (!download) return undefined;
  const size = file ? (whole(file.size) > 0 ? whole(file.size) : whole(file.expected_size)) : 0;
  const local = file?.local;
  const downloaded = local ? whole(local.downloaded_prefix_size) : 0;
  let state = 'stopped';
  if (whole(download.complete_date) > 0 || local?.is_downloading_completed === true) state = 'completed';
  else if (download.is_paused === true) state = 'paused';
  else if (local?.is_downloading_active === true) state = 'downloading';
  const progress = size > 0 ? Math.min(100, Math.round((100 * downloaded) / size)) : state === 'completed' ? 100 : 0;
  const message = download.message;
  return {
    fileId: String(download.file_id ?? ''), name: downloadName(message), kind: downloadKind(message),
    size, downloaded, progress, state, date: whole(download.add_date), completeDate: whole(download.complete_date),
    chatId: message ? String(message.chat_id ?? '0') : '0',
    messageId: message ? String(message.id ?? '0') : '0',
    chatTitle,
    canPause: state === 'downloading' || state === 'paused',
    canCancel: state === 'downloading',
    canRetry: state === 'paused' || state === 'stopped',
  };
}

/** `:164-174`: las cuatro redes salen siempre, con el nivel guardado o vacías; lo que no es nivel se lee como vacío. */
export function storedRules(raw: string): TdValue {
  let stored: TdValue = {};
  try {
    const parsed = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === 'object') stored = parsed;
  } catch {
    // Un archivo ilegible es la pantalla sin establecer, igual que el `SharedPreferences` vacío de Android (`:166-167`).
  }
  return {
    networks: DOWNLOAD_NETWORKS.map(network => ({
      network,
      level: LEVELS.test(String(stored[network] ?? '')) ? String(stored[network]) : '',
    })),
  };
}
/** `:176-180`: la regla nueva se mezcla sobre lo guardado y se reescribe entera; lo que no se toca, se queda. */
export function rememberRule(raw: string, network: string, level: string): string {
  let stored: TdValue = {};
  try {
    const parsed = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === 'object') stored = parsed;
  } catch {
    stored = {};
  }
  stored[network] = level;
  return JSON.stringify(stored);
}

/**
 * Las reglas por red, guardadas: `NativeBridge.java:4198` las escribe en `SharedPreferences` con la clave
 * «downloads.rules.<selfId>» y `:4206-4208` reescribe la cadena entera tras cada cambio. Aquí viven en un JSON
 * dentro del directorio privado de la sesión, que ya es de una sola cuenta y solo lo lee su cookie. Se guardan
 * porque Telegram no deja leerlas una vez fijadas (`DownloadsPanels.tsx:145`): lo escrito aquí es la única
 * memoria que tiene la pantalla. Las cuatro cifras de la cola y la pausa no se guardan: `TdSession.java:65-67`
 * también las recuerda solo mientras la sesión vive, porque Telegram no las informa al abrirla.
 */
export class WebDownloadStore {
  private raw?: string;
  /** `TdSession.java:65-67`: el tamaño total, lo bajado, cuántos archivos y si la persona los pausó. */
  private total = 0;
  private done = 0;
  private count = 0;
  private paused = false;

  constructor(
    private readonly dir: string,
    private readonly invoke: (query: TdValue) => Promise<TdValue>,
    private readonly chats: (id: string) => string,
  ) {}

  private get file(): string { return join(this.dir, 'download-rules.json'); }

  /** `TdSession.java:313`: `updateFileDownloads` trae las tres cifras de la cola entera y no hay que pedirlas. */
  note(update: TdValue): void {
    this.total = whole(update?.total_size);
    this.done = whole(update?.downloaded_size);
    this.count = whole(update?.total_count);
  }

  /** `TdSession.java:628`: las cuatro claves que Ajustes enseña; la pausa es lo que la sesión recuerda. */
  status(): TdValue { return { paused: this.paused, totalCount: this.count, totalSize: this.total, downloadedSize: this.done }; }

  /**
   * `TdSession.java:639`: la marca se recuerda solo si Telegram la acepta, y no llega en ninguna actualización.
   * La diferencia con Android está en el error: el puente nativo contesta `ok(false)` después de su `fail` y aquí
   * el rechazo de TDLib sube entero, que es lo que la pantalla sabe mostrar.
   */
  async pause(value: boolean): Promise<void> {
    await this.invoke({ _: 'toggleAllDownloadsArePaused', are_paused: value });
    this.paused = value;
  }

  /**
   * `NativeBridge.java:4178-4183`: la página armada fila a fila. Android lee su caché de archivos
   * (`TdSession.java:631`) y su caché de chats (`:623`) porque ya las tiene; aquí el archivo se pregunta con
   * `getFile`, que TDLib responde desde su base local sin empezar ninguna descarga, y el título sale de los
   * chats que la sesión ya conoce: un chat aún no cargado se queda sin nombre, igual que en el puente nativo.
   * El `catch` de `:4184` no tiene equivalente: en Java lo que puede fallar es dar forma al JSON de la fila, y
   * aquí esa forma ya es un objeto de JavaScript.
   */
  async queue(found: TdValue): Promise<TdValue> {
    const rows = (Array.isArray(found?.files) ? found.files : []).filter((row: TdValue) => row);
    const files = await Promise.all(rows.map(row => this.invoke({ _: 'getFile', file_id: whole(row.file_id) }).catch(() => undefined)));
    const items = rows.map((row, index) => downloadEntry(row, files[index], this.chats(String(row.message?.chat_id ?? ''))));
    return { counts: downloadCounts(found?.total_counts), items, nextOffset: String(found?.next_offset ?? '') };
  }

  /** `NativeBridge.java:637`: la lista que se pinta es la guardada, con las cuatro redes siempre presentes. */
  async rules(): Promise<TdValue> { return storedRules(await this.read()); }

  /**
   * `:4201-4209`: red y nivel se validan antes de leer los presets —el orden del manejo—, se escribe en
   * Telegram el nivel completo de esa red y solo después se guarda, para que la lista nunca prometa una regla
   * que el puente no aplicó.
   */
  async setRule(params: TdValue): Promise<TdValue> {
    const network = downloadNetwork(params);
    const level = downloadLevel(params);
    const presets = await this.invoke({ _: 'getAutoDownloadSettingsPresets' });
    // `:4204`: sin preset de Telegram no hay con qué construir la escritura, y el manejo la devuelve con su frase.
    if (!presets?.medium) invalid(DOWN_RULE_FAILED);
    await this.invoke({ _: 'setAutoDownloadSettings', settings: downloadWrite(params, presets), type: networkType(network) });
    const raw = rememberRule(await this.read(), network, level);
    await this.write(raw);
    return storedRules(raw);
  }

  private async read(): Promise<string> {
    if (this.raw === undefined) {
      try {
        this.raw = await readFile(this.file, 'utf8');
      } catch {
        this.raw = '';
      }
    }
    return this.raw;
  }

  private async write(raw: string): Promise<void> {
    this.raw = raw;
    await mkdir(dirname(this.file), { recursive: true, mode: 0o700 });
    await writeFile(this.file, raw, { mode: 0o600 });
  }
}
