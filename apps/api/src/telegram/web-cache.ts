import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { recorta, type TdValue } from './web-text'; // HH: el título de la fila de caché es pantalla, no token

/**
 * La política de caché de la cuenta, portada de `CachePolicy.java` y de `TelegramCache.java`. Android la
 * guarda en el almacén `getSharedPreferences` de `TelegramCache.java:64` bajo la clave `slot.selfId` de `:67`, y la usa un mantenedor
 * que corre solo cada seis horas (`:19`); aquí vive en un JSON dentro del directorio privado de la sesión —
 * lo mismo que `web-settings.ts` hace con los filtros de búsqueda— y el barrido se corre cuando la política
 * cambia, que es lo que aquel hace con su `schedule(3500)` de `:81`.
 */

/** `CachePolicy.java:8`: un día en segundos, la unidad con la que TDLib mide el `ttl`. */
export const CACHE_DAY = 86400;
/** `CachePolicy.java:9-10`: lo que el puente escribe cuando el valor recibido no está entre los que ofrece. */
export const CACHE_DEFAULT_DAYS = 30;
export const CACHE_DEFAULT_GIB = 5;
/** `CachePolicy.java:11-13`: el techo del tamaño, el de la edad y la medida de un gibibyte. */
export const CACHE_GIB = 1024 * 1024 * 1024;
export const CACHE_NO_SIZE_LIMIT = 2 ** 52 - 1;
export const CACHE_NO_AGE_LIMIT = 2147483647;
/** `TelegramCache.java:20-21`: cuántos chats se miran en el mantenedor y cuántos se salvan de la limpieza. */
export const CACHE_CHAT_SCAN_LIMIT = 1000;
export const CACHE_MAX_EXCEPTIONS = 100;
/** `TelegramCache.java:196`: el detalle de la pantalla se pide con treinta chats, no con mil. */
export const CACHE_DETAILS_LIMIT = 30;
/** `NativeBridge.java:4956`: el panel de limpieza solo ofrece estos tres plazos. */
export const CACHE_SWEEP_DAYS = [7, 30, 90];

/** Las cuatro negativas de la familia, letra por letra de su línea. */
export const CACHE_STORAGE_GONE = 'No se pudo consultar el almacenamiento.';   // `NativeBridge.java:4974`
export const CACHE_SWEEP_FAILED = 'No se pudo preparar el resultado de la limpieza.';   // `:4987`
export const CACHE_BUSY_SWEEP = 'Hay una limpieza de caché en curso. Vuelve a intentarlo en un momento.';   // `TelegramCache.java:166`
export const CACHE_BUSY_DETAILS = 'El almacenamiento se está actualizando. Inténtalo de nuevo en un momento.';   // `:193`
export const CACHE_DETAILS_FAILED = 'No se pudo preparar el detalle de almacenamiento.';   // `:200`
export const CACHE_CHAT_UNCLEANABLE = 'Esta conversación no está disponible para la limpieza de caché.';   // `:170`
export const CACHE_BAD_CATEGORY = 'Tipo de archivo no válido.';   // `CachePolicy.java:53`

/** `CachePolicy.java:17-19`: los plazos que el puente admite; el cero significa «sin límite de edad». */
export function cacheDays(value: unknown): number {
  const days = Number(value);
  return days === 0 || days === 3 || days === 7 || days === 30 || days === 90 ? days : CACHE_DEFAULT_DAYS;
}

/** `CachePolicy.java:21-23`: los techos de la lista desplegable; el cero es «sin límite de tamaño». */
export function cacheGib(value: unknown): number {
  const gib = Number(value);
  return gib === 0 || gib === 1 || gib === 2 || gib === 5 || gib === 10 || gib === 20 ? gib : CACHE_DEFAULT_GIB;
}

/**
 * `CachePolicy.java:25-32`: el tipo de chat en la palabra que usa la política. Un canal es un supergrupo con
 * `is_channel`; sin esa bandera el chat cuenta como grupo, y lo que no es ninguno de los tres no tiene
 * retención —`null`— y se queda fuera del barrido.
 */
export function cacheChatKind(type: TdValue | undefined): string | undefined {
  const kind = String(type?._ ?? '');
  if (kind === 'chatTypePrivate' || kind === 'chatTypeUser') return 'private';
  if (kind === 'chatTypeBasicGroup') return 'group';
  if (kind === 'chatTypeSupergroup') return type?.is_channel === true ? 'channel' : 'group';
  return undefined;
}

/** `CachePolicy.java:34-41`: las cuatro categorías que la pantalla sabe nombrar; lo demás no se limpia. */
export function cacheCategory(fileType: TdValue | undefined): string | undefined {
  switch (String(fileType?._ ?? '')) {
    case 'fileTypePhoto': return 'photos';
    case 'fileTypeVideo': case 'fileTypeAnimation': case 'fileTypeVideoNote': case 'fileTypeLivePhotoVideo': return 'videos';
    case 'fileTypeAudio': case 'fileTypeVoiceNote': return 'audio';
    case 'fileTypeDocument': return 'files';
    default: return undefined;
  }
}

/** `CachePolicy.java:43-51`, los ocho tipos que pueden salir en un filtro; `all` son todos. */
const ELIGIBLE: [string, string][] = [
  ['fileTypePhoto', 'photos'], ['fileTypeVideo', 'videos'], ['fileTypeAnimation', 'videos'],
  ['fileTypeVideoNote', 'videos'], ['fileTypeLivePhotoVideo', 'videos'], ['fileTypeAudio', 'audio'],
  ['fileTypeVoiceNote', 'audio'], ['fileTypeDocument', 'files'],
];

/**
 * `CachePolicy.java:43-55`: la consulta de `optimizeStorage` ya con los tipos filtrados por categoría. El
 * comentario de `:52` es la parte que no se puede olvidar: una lista vacía de tipos o de chats significa
 * «todos» para TDLib, así que una categoría sin coincidencia se niega en vez de mandar el filtro vacío.
 */
export function cacheOptimize(size: number, ttl: number, immunity: number, category: string, chats: number[], excluded: number[]): TdValue | undefined {
  const eligible = category === 'all' ? ELIGIBLE : ELIGIBLE.filter(([, kind]) => kind === category);
  if (!eligible.length) return undefined;
  return {
    _: 'optimizeStorage', size, ttl, count: 2147483647, immunity_delay: immunity,
    file_types: eligible.map(([constructor]) => ({ _: constructor })), chat_ids: chats, exclude_chat_ids: excluded,
    return_deleted_file_statistics: true, chat_limit: 0,
  };
}

/** `NativeBridge.java:4956`: el plazo de la limpieza manual, con el treinta como único vecino del cero. */
export function storageDays(value: unknown): number {
  const days = Number(value);
  return CACHE_SWEEP_DAYS.includes(days) ? days : 30;
}

/** `NativeBridge.java:4979`: las seis claves del resumen rápido, con el total sumado de cuatro. */
export function storageDto(fast: TdValue): TdValue {
  const filesSize = Number(fast?.files_size ?? 0), fileCount = Number(fast?.files_count ?? 0);
  const databaseSize = Number(fast?.database_size ?? 0), languagePackDatabaseSize = Number(fast?.language_pack_database_size ?? 0);
  const logSize = Number(fast?.log_size ?? 0);
  return { filesSize, fileCount, databaseSize, languagePackDatabaseSize, logSize, total: filesSize + databaseSize + languagePackDatabaseSize + logSize };
}

/** La forma que `contract.ts:151` tipa y que `BatchPanels.tsx:277` vuelve a mandar entera. */
export interface WebCachePolicy { maxGiB: number; privateDays: number; groupDays: number; channelDays: number; keepChats: string[] }

/**
 * `TelegramCache.java:34-52`: la política leída de lo que mandó la pantalla. Cada campo pasa por su clamp,
 * los ids salvados se quitan de en medio si se repiten (`LinkedHashSet` de `:39`) y el techo son cien
 * excepciones (`:41`); los ids salen como texto (`:49`), que es como los tipa el contrato.
 */
export function cachePolicy(value: TdValue | undefined): WebCachePolicy {
  const keep = new Set<string>();
  const ids = Array.isArray(value?.keepChats) ? value!.keepChats : [];
  for (const raw of ids.slice(0, CACHE_MAX_EXCEPTIONS)) {
    const id = String(raw ?? '');
    if (id && id !== '0') keep.add(id);
  }
  return {
    maxGiB: cacheGib(value?.maxGiB), privateDays: cacheDays(value?.privateDays),
    groupDays: cacheDays(value?.groupDays), channelDays: cacheDays(value?.channelDays),
    keepChats: [...keep],
  };
}

/** `TelegramCache.java:54-59`: la retención con la que se limpia cada clase de chat; lo que no es ninguna, cero. */
export function cacheRetention(policy: WebCachePolicy, kind: string | undefined): number {
  if (kind === 'private') return policy.privateDays;
  if (kind === 'group') return policy.groupDays;
  if (kind === 'channel') return policy.channelDays;
  return 0;
}

/**
 * `TelegramCache.java:208-228`: el detalle que pinta el panel. Las tallas se juntan por categoría —cuatro
 * claves, ni una por tipo de archivo— y solo sale la fila de un chat que tiene algo pesado y que el llamador
 * resolvió, como el `chat` de `:222` donde Android descarta el ausente y el tipo sin retención; el título lo
 * escribe Telegram, cortado a ciento veintiocho como `:223`.
 */
export function cacheBreakdown(stats: TdValue, pesos: Map<string, string>): { categories: Record<string, number>; chats: TdValue[] } {
  const categories: Record<string, number> = {};
  const chats: TdValue[] = [];
  for (const item of Array.isArray(stats?.by_chat) ? stats.by_chat : []) {
    const sizes: Record<string, number> = {};
    let total = 0;
    for (const file of Array.isArray(item?.by_file_type) ? item.by_file_type : []) {
      const kind = cacheCategory(file?.file_type);
      if (!kind) continue;
      const size = Number(file?.size ?? 0);
      total += size;
      sizes[kind] = (sizes[kind] ?? 0) + size;
      categories[kind] = (categories[kind] ?? 0) + size;
    }
    const title = pesos.get(String(item?.chat_id ?? '0'));
    if (total > 0 && title !== undefined) {
      chats.push({ id: String(item.chat_id), title: recorta(title, 128), size: total, categories: sizes }); // `TelegramCache.java:223`
    }
  }
  return { categories, chats };
}

/**
 * La política de una sesión: el JSON del directorio privado más el mismo candado de `busy` con el que
 * Android no superpone un barrido y un detalle (`TelegramCache.java:166` y `:193`). El campo `last` de `:79`
 * no viaja: sin reloj de mantenimiento no hay nada que anotar.
 */
export class WebCacheStore {
  private cached?: WebCachePolicy;
  private busy = false;

  constructor(private readonly file: string) {}

  /** `TelegramCache.java:69-74`: un archivo ilegible es la política por defecto, no un error. */
  async settings(): Promise<WebCachePolicy> {
    if (this.cached) return this.cached;
    try {
      this.cached = cachePolicy(JSON.parse(await readFile(this.file, 'utf8')));
    } catch {
      this.cached = cachePolicy(undefined);
    }
    return this.cached;
  }

  /** `TelegramCache.java:76-83`: se normaliza, se escribe y se devuelve la forma ya escrita. */
  async save(values: TdValue): Promise<WebCachePolicy> {
    const policy = cachePolicy(values);
    this.cached = policy;
    await mkdir(dirname(this.file), { recursive: true, mode: 0o700 });
    await writeFile(this.file, JSON.stringify(policy), { mode: 0o600 });
    return policy;
  }

  /** Quién tiene el candado: si está puesto, el brazo responde su frase y no toca TDLib. */
  refuse(clear: boolean): string | undefined {
    return this.busy ? (clear ? CACHE_BUSY_SWEEP : CACHE_BUSY_DETAILS) : undefined;
  }

  run<T>(work: () => Promise<T>): Promise<T> {
    this.busy = true;
    return work().finally(() => { this.busy = false; });
  }
}

/**
 * `TelegramCache.java:140-142`: la pasada por edad. Sin límite de tamaño, con el plazo en segundos, una hora
 * de inmunidad para lo recién bajado y todos los tipos de archivo —la retención es por chat, no por medio—.
 */
export function cacheAgeSweep(days: number, chats: number[], excluded: number[]): TdValue | undefined {
  return cacheOptimize(CACHE_NO_SIZE_LIMIT, days * CACHE_DAY, 3600, 'all', chats, excluded);
}

/**
 * `TelegramCache.java:147-152`: la pasada que queda por debajo del techo. Va por tamaño y no por edad
 * (`NO_AGE_LIMIT` de `CachePolicy.java:13`), sin chats seleccionados y excluyendo el que se está mirando.
 */
export function cacheQuotaSweep(maxGiB: number, active: number): TdValue | undefined {
  return cacheOptimize(maxGiB * CACHE_GIB, CACHE_NO_AGE_LIMIT, 3600, 'all', [], active ? [active] : []);
}

/**
 * `TelegramCache.java:127-134`: los chats del recuento se juntan por su plazo de retención. Se saltan los
 * salvados y el chat abierto (`:120` y `:129`), los que Telegram no confirmó como privados, grupos o canales
 * (`:131`, con `null` de `chatKind` dando cero en `:58`) y los que no tienen plazo propio.
 */
export function cacheBuckets(stats: TdValue, policy: WebCachePolicy, kinds: Map<string, string | undefined>, retained: Set<string>): Map<number, string[]> {
  const buckets = new Map<number, string[]>();
  for (const item of Array.isArray(stats?.by_chat) ? stats.by_chat : []) {
    const chatId = String(item?.chat_id ?? '0');
    if (chatId === '0' || retained.has(chatId)) continue;
    const days = cacheRetention(policy, kinds.get(chatId));
    if (!days) continue;
    buckets.set(days, [...(buckets.get(days) ?? []), chatId]);
  }
  return buckets;
}

/** `TelegramCache.java:121`: los tres plazos iguales se barren de una pasada, sin lista de chats. */
export function cacheRetentionsTied(policy: WebCachePolicy): boolean {
  return policy.privateDays === policy.groupDays && policy.groupDays === policy.channelDays;
}

/** `TelegramCache.java:122`: la pasada única salva las excepciones y el chat abierto; el cero no barre nada. */
export function cacheUniformSweep(policy: WebCachePolicy, active: string): TdValue | undefined {
  if (!policy.privateDays) return undefined;
  return cacheAgeSweep(policy.privateDays, [], [...policy.keepChats, active].filter(Boolean).map(Number));
}


/**
 * `TelegramCache.java:175-177`, los dos brazos de la limpieza que pide la pantalla: con plazo se barre por edad
 * sin techo de tamaño; sin él se barre todo lo de la categoría, con la edad al máximo y el tamaño a cero. La
 * inmunidad de ambas es cero (`:176`), a diferencia de la del mantenedor, que protege la hora reciente.
 */
export function cacheSweepQuery(days: number, category: string, chatId: number): TdValue | undefined {
  const chats = chatId ? [chatId] : [];
  return days > 0
    ? cacheOptimize(CACHE_NO_SIZE_LIMIT, days * CACHE_DAY, 0, category, chats, [])
    : cacheOptimize(0, CACHE_NO_AGE_LIMIT, 0, category, chats, []);
}
