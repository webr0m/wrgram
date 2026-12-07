import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CACHE_BAD_CATEGORY, CACHE_BUSY_DETAILS, CACHE_BUSY_SWEEP, CACHE_CHAT_UNCLEANABLE, CACHE_DAY, CACHE_DETAILS_LIMIT,
  CACHE_GIB, CACHE_MAX_EXCEPTIONS, CACHE_NO_AGE_LIMIT, CACHE_NO_SIZE_LIMIT, CACHE_STORAGE_GONE, WebCacheStore,
  cacheAgeSweep, cacheBuckets, cacheCategory, cacheChatKind, cacheDays, cacheGib, cacheOptimize,
  cachePolicy, cacheQuotaSweep, cacheRetention, cacheSweepQuery, cacheUniformSweep, cacheRetentionsTied, storageDays, storageDto,
} from './web-cache';
import { executeWebOperation, type WebOperationContext } from './web-operations';

/**
 * La ronda DV porta la familia del caché: `CachePolicy.java` (los clamps, las categorías y la consulta),
 * `TelegramCache.java` (la política guardada, el detalle y los barridos del mantenedor) y los cuatro despachos
 * de `NativeBridge.java:876-879`.
 *
 * **Qué faltaba.** `BatchPanels.tsx` tiene el panel entero escrito —el resumen en `:316-318`, las barras en
 * `:320-325`, el campo de limpieza automática en `:326-330` y los tres botones—, pero el brazo de
 * `storage.status` devolvía el objeto crudo de TDLib (`files_size`, sin `policy`), el de `storage.details`
 * devolvía el recuento sin agrupar y el de `storage.optimize` leía `size`/`ttl`/`count`, que ninguna pantalla
 * manda. `storage.settings` no tenía ni línea. `contract.ts:150-156` tipa las cuatro formas.
 *
 * **Qué se prueba aquí.** Cada regla sobre su fila java, las consultas con la forma exacta de
 * `CachePolicy.optimize:43-55` y los dos brazos de `TelegramCache.java:175-177`, las siete negativas de la
 * familia letra por letra, y los cuatro brazos bajo arnés: la proyección del resumen y del detalle, la
 * respuesta `{size,count,days}` de la limpieza y la política guardada que responde normalizada y lanza el
 * barrido de `:121-137` con su techo de `:146-153`.
 *
 * **Lo que no viaja.** El reloj de `TelegramCache.java:19` y `:104`: la sesión web no tiene planificador en
 * segundo plano, así que el mantenimiento corre detrás del guardado y el `INTERVAL` de seis horas no existe.
 * La marca `key + ".last"` de `:79` y `:114` tampoco: sin reloj no hay nada que anotar. Y las dos frases de
 * sus frases de `JSONException` (`:200` y `NativeBridge.java:4987`) quedan afirmadas como constantes, sin
 * rama, porque aquí la fila se arma con objetos de JavaScript.
 */

const filas = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const puente = filas('../../../mobile/android/app/src/main/java/cc/webrom/wrgram/NativeBridge.java');
const politica = filas('../../../mobile/android/app/src/main/java/cc/webrom/wrgram/CachePolicy.java');
const almac = filas('../../../mobile/android/app/src/main/java/cc/webrom/wrgram/TelegramCache.java');

/** Leo la línea citada, para que un número suelto no valga como prueba. */
function linea(source: string[], at: number, aguja: string): string {
  const fila = (source[at - 1]?.includes(aguja) ? source[at - 1] : source.find((candidate) => candidate.includes(aguja)));
  expect(fila, `la línea ${at} dejó de decir «${aguja}»`).toBeDefined();
  expect(fila, `la línea ${at} dice: ${fila?.trim().slice(0, 90)}`).toContain(aguja);
  return fila!;
}

const porBorrar: string[] = [];
async function archivo() {
  const raiz = await mkdtemp(join(tmpdir(), 'wrgram-cache-'));
  porBorrar.push(raiz);
  return join(raiz, 'cache-policy.json');
}

afterEach(async () => {
  await Promise.all(porBorrar.splice(0).map(dir => rm(dir, { recursive: true, force: true })));
});

const RAPIDO = { files_size: 5000, files_count: 12, database_size: 1000, language_pack_database_size: 200, log_size: 800 };
const RECUESTA = {
  by_chat: [
    { chat_id: '77', size: 900, by_file_type: [{ file_type: { _: 'fileTypePhoto' }, size: 600, count: 4 }, { file_type: { _: 'fileTypeVideo' }, size: 300, count: 1 }, { file_type: { _: 'fileTypeSticker' }, size: 9999, count: 9 }] },
    { chat_id: '0', size: 5, by_file_type: [{ file_type: { _: 'fileTypeDocument' }, size: 5, count: 1 }] },
    { chat_id: '88', size: 40, by_file_type: [{ file_type: { _: 'fileTypeAudio' }, size: 40, count: 2 }] },
    { chat_id: '99', size: 7, by_file_type: [{ file_type: { _: 'fileTypePhoto' }, size: 7, count: 1 }] },
  ],
};
const CHATS: Record<string, any> = {
  '77': { _: 'chat', id: '77', title: 'Comunidad grande', type: { _: 'chatTypeSupergroup', is_channel: false } },
  '88': { _: 'chat', id: '88', title: 'Ana', type: { _: 'chatTypePrivate' } },
  '99': { _: 'chat', id: '99', title: 'Canal', type: { _: 'chatTypeSupergroup', is_channel: true } },
};

describe('las reglas de CachePolicy, sobre sus filas', () => {
  it('los plazos y los techos son los de las dos listas', () => {
    linea(politica, 18, 'value == 0 || value == 3 || value == 7 || value == 30 || value == 90 ? value : DEFAULT_DAYS');
    linea(politica, 22, 'value == 0 || value == 1 || value == 2 || value == 5 || value == 10 || value == 20 ? value : DE');
    for (const days of [0, 3, 7, 30, 90]) expect(cacheDays(days), String(days)).toBe(days);
    for (const days of [1, 5, 15, 60, 365, -7, undefined, 'x']) expect(cacheDays(days), String(days)).toBe(30);
    for (const gib of [0, 1, 2, 5, 10, 20]) expect(cacheGib(gib), String(gib)).toBe(gib);
    for (const gib of [3, 7, 50, undefined]) expect(cacheGib(gib), String(gib)).toBe(5);
    expect(linea(politica, 9, 'DEFAULT_DAYS = 30')).toBeTruthy();
    expect(linea(politica, 10, 'DEFAULT_GIB = 5')).toBeTruthy();
  });
  it('el día, el gibibyte y los dos «sin límite» son los de las cuatro constantes', () => {
    linea(politica, 8, 'DAY = 86400');
    linea(politica, 11, 'GIB = 1024L * 1024L * 1024L');
    linea(politica, 12, 'NO_SIZE_LIMIT = (1L << 52) - 1');
    linea(politica, 13, 'NO_AGE_LIMIT = Integer.MAX_VALUE');
    expect(CACHE_DAY).toBe(86400);
    expect(CACHE_GIB).toBe(1024 * 1024 * 1024);
    expect(CACHE_NO_SIZE_LIMIT).toBe(2 ** 52 - 1);
    expect(CACHE_NO_AGE_LIMIT).toBe(2147483647);
  });
  it('la clase del chat sale del tipo, con el canal como supergrupo marcado', () => {
    linea(politica, 26, 'ChatTypePrivate) return "private"');
    linea(politica, 29, '((TdApi.ChatTypeSupergroup) type).isChannel ? "channel" : "group"');
    expect(cacheChatKind({ _: 'chatTypePrivate' })).toBe('private');
    expect(cacheChatKind({ _: 'chatTypeBasicGroup' })).toBe('group');
    expect(cacheChatKind({ _: 'chatTypeSupergroup' })).toBe('group');
    expect(cacheChatKind({ _: 'chatTypeSupergroup', is_channel: true })).toBe('channel');
    expect(cacheChatKind({ _: 'chatTypeSecret' })).toBeUndefined();
    expect(cacheChatKind(undefined)).toBeUndefined();
  });
  it('las ocho clases de archivo se juntan en las cuatro categorías', () => {
    linea(politica, 35, 'FileTypePhoto) return "photos"');
    linea(politica, 36, 'FileTypeVideo || type instanceof TdApi.FileTypeAnimation');
    linea(politica, 38, 'FileTypeAudio || type instanceof TdApi.FileTypeVoiceNote) return "audio"');
    linea(politica, 39, 'FileTypeDocument) return "files"');
    const clases: [string, string][] = [
      ['fileTypePhoto', 'photos'], ['fileTypeVideo', 'videos'], ['fileTypeAnimation', 'videos'],
      ['fileTypeVideoNote', 'videos'], ['fileTypeLivePhotoVideo', 'videos'], ['fileTypeAudio', 'audio'],
      ['fileTypeVoiceNote', 'audio'], ['fileTypeDocument', 'files'],
    ];
    for (const [constructor, kind] of clases) expect(cacheCategory({ _: constructor }), constructor).toBe(kind);
    for (const resto of ['fileTypeSticker', 'fileTypeThumbnail', 'fileTypeWallpaper', 'fileTypeSecret', 'fileTypeUnknown']) {
      expect(cacheCategory({ _: resto }), resto).toBeUndefined();
    }
  });
  it('el plazo de la limpieza manual es uno de los tres que ofrece el panel', () => {
    linea(puente, 4957, 'days==7||days==30||days==90?days:30');
    expect([7, 30, 90].map(storageDays)).toEqual([7, 30, 90]);
    for (const value of [0, 1, 15, 365, undefined]) expect(storageDays(value), String(value)).toBe(30);
  });
});

describe('la consulta de TDLib, con los nueve argumentos del constructor', () => {
  it('el filtro por categoría deja fuera lo que la pantalla no sabe nombrar', () => {
    linea(politica, 49, 'if (!"all".equals(category))');
    linea(politica, 53, 'throw new IllegalArgumentException("Tipo de archivo no válido.")');
    expect(CACHE_BAD_CATEGORY).toBe('Tipo de archivo no válido.');
    const all = cacheOptimize(1, 2, 3, 'all', [], [])!;
    expect(all.file_types.map((type: any) => type._)).toEqual([
      'fileTypePhoto', 'fileTypeVideo', 'fileTypeAnimation', 'fileTypeVideoNote',
      'fileTypeLivePhotoVideo', 'fileTypeAudio', 'fileTypeVoiceNote', 'fileTypeDocument',
    ]);
    expect(cacheOptimize(1, 2, 3, 'audio', [], [])!.file_types).toEqual([{ _: 'fileTypeAudio' }, { _: 'fileTypeVoiceNote' }]);
    expect(cacheOptimize(1, 2, 3, 'stickers', [], [])).toBeUndefined();
  });
  it('count, return_deleted y chat_limit van como en la línea java', () => {
    linea(politica, 54, 'new TdApi.OptimizeStorage(bytes, ttl, Integer.MAX_VALUE, immunity, eligible, chats, excluded, t');
    const query = cacheOptimize(9, 8, 7, 'files', [11], [12])!;
    expect(query).toEqual({
      _: 'optimizeStorage', size: 9, ttl: 8, count: 2147483647, immunity_delay: 7,
      file_types: [{ _: 'fileTypeDocument' }], chat_ids: [11], exclude_chat_ids: [12],
      return_deleted_file_statistics: true, chat_limit: 0,
    });
  });
  it('la limpieza del panel va por edad con plazo o por tamaño cero sin él', () => {
    linea(almac, 176, 'CachePolicy.optimize(CachePolicy.NO_SIZE_LIMIT, days * CachePolicy.DAY, 0, category, chats, ');
    linea(almac, 177, 'CachePolicy.optimize(0, CachePolicy.NO_AGE_LIMIT, 0, category, chats, new long[0])');
    expect(cacheSweepQuery(30, 'photos', 77)).toEqual({
      _: 'optimizeStorage', size: CACHE_NO_SIZE_LIMIT, ttl: 30 * CACHE_DAY, count: 2147483647, immunity_delay: 0,
      file_types: [{ _: 'fileTypePhoto' }], chat_ids: [77], exclude_chat_ids: [], return_deleted_file_statistics: true, chat_limit: 0,
    });
    expect(cacheSweepQuery(0, 'all', 0)).toMatchObject({ size: 0, ttl: CACHE_NO_AGE_LIMIT, immunity_delay: 0, chat_ids: [] });
  });
  it('el barrido del mantenedor protege la hora reciente y barre todos los tipos', () => {
    linea(almac, 141, 'CachePolicy.optimize(CachePolicy.NO_SIZE_LIMIT, days * CachePolicy.DAY, 3600, "all", chats, exc');
    expect(cacheAgeSweep(7, [3], [4])).toMatchObject({ ttl: 7 * CACHE_DAY, immunity_delay: 3600, size: CACHE_NO_SIZE_LIMIT, chat_ids: [3], exclude_chat_ids: [4] });
    expect(cacheAgeSweep(7, [], [])!.file_types).toHaveLength(8);
  });
  it('el techo se mide en gibibytes y excluye el chat abierto', () => {
    linea(almac, 147, 'long limit = policy.maximum * CachePolicy.GIB;');
    linea(almac, 152, 'CachePolicy.optimize(limit, CachePolicy.NO_AGE_LIMIT, 3600, "all", new lon');
    expect(cacheQuotaSweep(5, 77)).toMatchObject({ size: 5 * CACHE_GIB, ttl: CACHE_NO_AGE_LIMIT, immunity_delay: 3600, chat_ids: [], exclude_chat_ids: [77] });
    expect(cacheQuotaSweep(5, 0)).toMatchObject({ exclude_chat_ids: [] });
    expect(cacheQuotaSweep(0, 77)).toMatchObject({ size: 0 });
  });
});

describe('la política guardada, campo por campo', () => {
  it('lo que no viene se queda en el defecto y lo que viene torcido se recorta', () => {
    linea(almac, 34, 'Policy(JSONObject value) {');
    expect(cachePolicy(undefined)).toEqual({ maxGiB: 5, privateDays: 30, groupDays: 30, channelDays: 30, keepChats: [] });
    expect(cachePolicy({ maxGiB: 4, privateDays: 4, groupDays: 90, channelDays: 2, keepChats: 'no' }))
      .toEqual({ maxGiB: 5, privateDays: 30, groupDays: 90, channelDays: 30, keepChats: [] });
  });
  it('las excepciones se quitan de en medio, el cero no cuenta y el techo son cien', () => {
    linea(almac, 41, 'for (int i = 0; i < Math.min(ids.length(), MAX_EXCEPTIONS); i++)');
    expect(CACHE_MAX_EXCEPTIONS).toBe(100);
    expect(cachePolicy({ keepChats: ['7', '7', 0, '8', null, '9'] }).keepChats).toEqual(['7', '8', '9']);
    expect(cachePolicy({ keepChats: Array.from({ length: 140 }, (_, i) => String(i + 1)) }).keepChats).toHaveLength(100);
    linea(almac, 49, 'ids.put(Long.toString(id))');
    expect(cachePolicy({ keepChats: [7, 8] }).keepChats).toEqual(['7', '8']);
  });
  it('la retención es por clase de chat y lo desconocido no se limpia', () => {
    linea(almac, 54, 'int retention(String kind) {');
    linea(almac, 58, 'return 0;');
    const policy = cachePolicy({ privateDays: 3, groupDays: 7, channelDays: 90 });
    expect(cacheRetention(policy, 'private')).toBe(3);
    expect(cacheRetention(policy, 'group')).toBe(7);
    expect(cacheRetention(policy, 'channel')).toBe(90);
    expect(cacheRetention(policy, undefined)).toBe(0);
    expect(cacheRetention(policy, 'secret')).toBe(0);
  });
  it('los tres plazos iguales se barren de una y el cero no barre nada', () => {
    linea(almac, 121, 'if (policy.people == policy.groups && policy.groups == policy.channels)');
    linea(almac, 122, 'if (policy.people != 0) operations.add(ageSweep(policy.people, new long[0], ids(retained)))');
    expect(cacheRetentionsTied(cachePolicy({ privateDays: 7, groupDays: 7, channelDays: 7 }))).toBe(true);
    expect(cacheRetentionsTied(cachePolicy({ privateDays: 7, groupDays: 7, channelDays: 30 }))).toBe(false);
    expect(cacheUniformSweep(cachePolicy({ privateDays: 7, keepChats: ['4'] }), '77')).toMatchObject({ chat_ids: [], exclude_chat_ids: [4, 77] });
    expect(cacheUniformSweep(cachePolicy({ privateDays: 0, groupDays: 0, channelDays: 0 }), '77')).toBeUndefined();
    expect(cacheUniformSweep(cachePolicy({ privateDays: 7, keepChats: ['4'] }), '')).toMatchObject({ exclude_chat_ids: [4] });
  });
  it('los cubos juntan los chats por su plazo y se saltan lo salvado', () => {
    linea(almac, 129, 'if (item.chatId == 0 || retained.contains(item.chatId)) continue;');
    linea(almac, 131, 'int days = policy.retention(chat == null ? null : CachePolicy.chatKind(chat.type))');
    const policy = cachePolicy({ privateDays: 3, groupDays: 7, channelDays: 90 });
    const kinds = new Map<string, string | undefined>([['77', 'group'], ['88', 'private'], ['99', 'channel'], ['55', undefined]]);
    const buckets = cacheBuckets(RECUESTA, policy, kinds, new Set(['99']));
    expect([...buckets.entries()].sort()).toEqual([[3, ['88']], [7, ['77']]]);
    const cero = cacheBuckets({ by_chat: [{ chat_id: '77' }, { chat_id: '0' }] }, policy, kinds, new Set());
    expect(cero.size).toBe(1);
  });
});

describe('el almacén de la sesión', () => {
  it('arranca en los defectos y vuelve de lo que escribió', async () => {
    const ruta = await archivo();
    const store = new WebCacheStore(ruta);
    expect(await store.settings()).toEqual({ maxGiB: 5, privateDays: 30, groupDays: 30, channelDays: 30, keepChats: [] });
    await store.save({ maxGiB: 10, privateDays: 3, groupDays: 7, channelDays: 90, keepChats: ['5', '5', '6'] });
    expect(JSON.parse(await readFile(ruta, 'utf8'))).toEqual({ maxGiB: 10, privateDays: 3, groupDays: 7, channelDays: 90, keepChats: ['5', '6'] });
    expect(await new WebCacheStore(ruta).settings()).toEqual({ maxGiB: 10, privateDays: 3, groupDays: 7, channelDays: 90, keepChats: ['5', '6'] });
  });
  it('un archivo ilegible es la política por defecto, no un error', async () => {
    const ruta = await archivo();
    await rm(ruta, { force: true });
    const store = new WebCacheStore(ruta);
    expect(await store.settings()).toMatchObject({ maxGiB: 5 });
  });
  it('el candado responde la frase de su caso y se levanta al terminar', async () => {
    linea(almac, 166, 'Hay una limpieza de caché en curso. Vuelve a intentarlo en un momento.');
    linea(almac, 193, 'El almacenamiento se está actualizando. Inténtalo de nuevo en un momento.');
    expect(CACHE_BUSY_SWEEP).toBe('Hay una limpieza de caché en curso. Vuelve a intentarlo en un momento.');
    expect(CACHE_BUSY_DETAILS).toBe('El almacenamiento se está actualizando. Inténtalo de nuevo en un momento.');
    const store = new WebCacheStore(await archivo());
    expect(store.refuse(true)).toBeUndefined();
    let abrir: () => void = () => {};
    const enCurso = new Promise<void>(resolve => { abrir = resolve; });
    const corriendo = store.run(() => enCurso);
    expect(store.refuse(true)).toBe(CACHE_BUSY_SWEEP);
    expect(store.refuse(false)).toBe(CACHE_BUSY_DETAILS);
    abrir();
    await corriendo;
    expect(store.refuse(true)).toBeUndefined();
  });
});

describe('los cuatro brazos', () => {
  function contexto(store: WebCacheStore, trama: Record<string, any> = {}) {
    const invoke = vi.fn(async (query: Record<string, any>) => {
      const clave = String(query._);
      if (trama[clave] instanceof Error) throw trama[clave];
      if (Object.hasOwn(trama, clave)) return trama[clave];
      return clave === 'getStorageStatisticsFast' ? RAPIDO : clave === 'getStorageStatistics' ? RECUESTA : clave === 'optimizeStorage' ? { size: 4200, count: 7 } : { _: 'ok' };
    });
    const context = {
      invoke, activeId: () => '77', selfId: () => '9', cachePolicy: () => store,
      chatOf: async (chatId: string) => CHATS[chatId],
    } as unknown as WebOperationContext;
    return { context, invoke };
  }
  const barrido = async () => { await new Promise(resolve => setTimeout(resolve, 0)); };
  const pasadas = (invoke: any) => invoke.mock.calls.map(([query]: [any]) => query).filter((query: any) => query._ === 'optimizeStorage');

  it('el resumen trae las seis claves del puente y la política de la cuenta', async () => {
    linea(puente, 4980, 'object("filesSize",value.filesSize,"fileCount",value.fileCount,"databaseSize",value.databaseSize,"languagePackDatabaseSize",v');
    expect(storageDto(RAPIDO)).toEqual({ filesSize: 5000, fileCount: 12, databaseSize: 1000, languagePackDatabaseSize: 200, logSize: 800, total: 7000 });
    const store = new WebCacheStore(await archivo());
    await store.save({ maxGiB: 2, privateDays: 3, groupDays: 3, channelDays: 3 });
    const { context, invoke } = contexto(store);
    await expect(executeWebOperation(context, 'storage.status', {})).resolves.toEqual({
      filesSize: 5000, fileCount: 12, databaseSize: 1000, languagePackDatabaseSize: 200, logSize: 800, total: 7000,
      policy: { maxGiB: 2, privateDays: 3, groupDays: 3, channelDays: 3, keepChats: [] },
    });
    expect(invoke.mock.calls[0][0]).toEqual({ _: 'getStorageStatisticsFast' });
  });
  it('el resumen niega con la frase del puente cuando TDLib falla', async () => {
    linea(puente, 4975, 'a.fail("No se pudo consultar el almacenamiento.")');
    const { context } = contexto(new WebCacheStore(await archivo()), { getStorageStatisticsFast: new Error('tdlib') });
    await expect(executeWebOperation(context, 'storage.status', {})).rejects.toThrow(CACHE_STORAGE_GONE);
  });
  it('el detalle junta las categorías y solo pisa los chats con retención', async () => {
    linea(almac, 196, 'new TdApi.GetStorageStatistics(30)');
    expect(CACHE_DETAILS_LIMIT).toBe(30);
    const { context, invoke } = contexto(new WebCacheStore(await archivo()));
    const detalle = await executeWebOperation(context, 'storage.details', {});
    expect(invoke).toHaveBeenCalledWith({ _: 'getStorageStatistics', chat_limit: 30 });
    expect(detalle).toEqual({
      categories: { photos: 607, videos: 300, audio: 40, files: 5 },
      chats: [
        { id: '77', title: 'Comunidad grande', size: 900, categories: { photos: 600, videos: 300 } },
        { id: '88', title: 'Ana', size: 40, categories: { audio: 40 } },
        { id: '99', title: 'Canal', size: 7, categories: { photos: 7 } },
      ],
    });
    linea(almac, 215, 'String type = CachePolicy.category(file.fileType)');
    expect(linea(almac, 222, 'if (total > 0 && chat != null && CachePolicy.chatKind(chat.type) != null)')).toBeTruthy();
  });
  it('el detalle corta el título a ciento veintiocho, como su línea', async () => {
    linea(almac, 223, 'NativeSnapshot.limit');
    const chat: Record<string, any> = { ...CHATS, '88': { _: 'chat', id: '88', title: 'x'.repeat(200), type: { _: 'chatTypePrivate' } } };
    const store = new WebCacheStore(await archivo());
    const context = {
      invoke: async () => RECUESTA, activeId: () => '77', cachePolicy: () => store,
      chatOf: async (chatId: string) => chat[chatId],
    } as unknown as WebOperationContext;
    const detalle = await executeWebOperation(context, 'storage.details', {}) as any;
    expect(detalle.chats.find((row: any) => row.id === '88').title).toHaveLength(129); // HH: `TelegramCache.java:223` usa `NativeSnapshot.limit`, con su punto.
  });
  it('el detalle se niega mientras hay una barrida en curso', async () => {
    const store = new WebCacheStore(await archivo());
    let abrir: () => void = () => {};
    const corriendo = store.run(() => new Promise<void>(resolve => { abrir = resolve; }));
    const { context, invoke } = contexto(store);
    await expect(executeWebOperation(context, 'storage.details', {})).rejects.toThrow(CACHE_BUSY_DETAILS);
    expect(invoke).not.toHaveBeenCalled();
    abrir();
    await corriendo;
  });
  it('la limpieza manda la categoría elegida y responde las tres claves del panel', async () => {
    linea(puente, 4987, 'object("size",result.size,"count",result.count,"days",days)');
    linea(puente, 4984, 'BridgePolicy.text(p,"category",10)');
    linea(puente, 4985, 'BridgePolicy.id(p,"chatId")');
    const { context, invoke } = contexto(new WebCacheStore(await archivo()));
    await expect(executeWebOperation(context, 'storage.optimize', { category: 'videos', chatId: '77' })).resolves.toEqual({ size: 4200, count: 7, days: 0 });
    expect(invoke).toHaveBeenCalledWith({
      _: 'optimizeStorage', size: 0, ttl: CACHE_NO_AGE_LIMIT, count: 2147483647, immunity_delay: 0,
      file_types: [{ _: 'fileTypeVideo' }, { _: 'fileTypeAnimation' }, { _: 'fileTypeVideoNote' }, { _: 'fileTypeLivePhotoVideo' }],
      chat_ids: [77], exclude_chat_ids: [], return_deleted_file_statistics: true, chat_limit: 0,
    });
  });
  it('la limpieza respeta el plazo pedido y lo recorta al que ofrece la lista', async () => {
    const { context, invoke } = contexto(new WebCacheStore(await archivo()));
    await executeWebOperation(context, 'storage.optimize', { days: 15, category: 'photos' });
    expect(invoke.mock.calls[0][0]).toMatchObject({ ttl: 30 * CACHE_DAY, size: CACHE_NO_SIZE_LIMIT, chat_ids: [] });
    await expect(executeWebOperation(context, 'storage.optimize', { days: 7 })).resolves.toEqual({ size: 4200, count: 7, days: 7 });
  });
  it('la limpieza niega la categoría que la política no conoce y el chat que no está', async () => {
    const store = new WebCacheStore(await archivo());
    const { context, invoke } = contexto(store);
    await expect(executeWebOperation(context, 'storage.optimize', { category: 'stickers' })).rejects.toThrow(CACHE_BAD_CATEGORY);
    await expect(executeWebOperation(context, 'storage.optimize', { chatId: '55' })).rejects.toThrow(CACHE_CHAT_UNCLEANABLE);
    linea(almac, 170, 'Esta conversación no está disponible para la limpieza de caché.');
    expect(invoke).not.toHaveBeenCalled();
  });
  it('la limpieza se niega mientras la sesión está barrriendo', async () => {
    const store = new WebCacheStore(await archivo());
    let abrir: () => void = () => {};
    const corriendo = store.run(() => new Promise<void>(resolve => { abrir = resolve; }));
    const { context, invoke } = contexto(store);
    await expect(executeWebOperation(context, 'storage.optimize', { category: 'files' })).rejects.toThrow(CACHE_BUSY_SWEEP);
    expect(invoke).not.toHaveBeenCalled();
    abrir();
    await corriendo;
  });
  it('el guardado responde la política normalizada y escribe el archivo de la sesión', async () => {
    linea(puente, 878, 'case "storage.settings":requireAccount();a.ok(session.cache.save(p));break;');
    linea(almac, 76, 'JSONObject save(JSONObject values) throws JSONException {');
    linea(almac, 79, 'preferences.edit().putString(key(), settings.toString()).remove(key() + ".last").apply();');
    const ruta = await archivo();
    const store = new WebCacheStore(ruta);
    const { context } = contexto(store);
    await expect(executeWebOperation(context, 'storage.settings', { maxGiB: 9, privateDays: 7, groupDays: 7, channelDays: 7, keepChats: ['88', 0, '88'] }))
      .resolves.toEqual({ maxGiB: 5, privateDays: 7, groupDays: 7, channelDays: 7, keepChats: ['88'] });
    expect(JSON.parse(await readFile(ruta, 'utf8')).maxGiB).toBe(5);
  });
  it('el guardado lanza la pasada única cuando los tres plazos son el mismo', async () => {
    linea(almac, 81, 'schedule(3500);');
    const store = new WebCacheStore(await archivo());
    const { context, invoke } = contexto(store);
    await executeWebOperation(context, 'storage.settings', { maxGiB: 0, privateDays: 90, groupDays: 90, channelDays: 90, keepChats: ['99'] });
    await barrido();
    expect(pasadas(invoke)).toEqual([cacheAgeSweep(90, [], [99, 77])]);
    expect(invoke).not.toHaveBeenCalledWith({ _: 'getStorageStatistics', chat_limit: 1000 });
  });
  it('el guardado parte los cubos cuando los plazos difieren y salva el chat abierto', async () => {
    linea(almac, 125, 'new TdApi.GetStorageStatistics(CHAT_SCAN_LIMIT)');
    const store = new WebCacheStore(await archivo());
    const { context, invoke } = contexto(store);
    await executeWebOperation(context, 'storage.settings', { maxGiB: 0, privateDays: 3, groupDays: 7, channelDays: 90 });
    await barrido();
    const pasadas_ = pasadas(invoke);
    linea(almac, 120, 'if (session.activeChat != 0) retained.add(session.activeChat);');
    expect(pasadas_.map((query: any) => [query.ttl / CACHE_DAY, query.chat_ids]).sort((a: any[], b: any[]) => a[0] - b[0])).toEqual([[3, [88]], [90, [99]]]);
    expect(pasadas_.every((query: any) => query.immunity_delay === 3600 && query.file_types.length === 8)).toBe(true);
  });
  it('el techo solo se barre cuando lo bajado pesa más que él', async () => {
    linea(almac, 150, 'if (stats.filesSize <= limit)');
    const store = new WebCacheStore(await archivo());
    const corto = contexto(store, { getStorageStatisticsFast: { ...RAPIDO, files_size: 10 } });
    await executeWebOperation(corto.context, 'storage.settings', { maxGiB: 5, privateDays: 0, groupDays: 0, channelDays: 0 });
    await barrido();
    expect(pasadas(corto.invoke)).toEqual([]);
    const gordo = contexto(store, { getStorageStatisticsFast: { ...RAPIDO, files_size: 9 * CACHE_GIB } });
    await executeWebOperation(gordo.context, 'storage.settings', { maxGiB: 5, privateDays: 0, groupDays: 0, channelDays: 0 });
    await barrido();
    expect(pasadas(gordo.invoke)).toEqual([cacheQuotaSweep(5, 77)]);
  });
  it('el brazo sin archivo donde escribir no se inventa un almacén', async () => {
    const context = { invoke: async () => ({}), activeId: () => '77' } as unknown as WebOperationContext;
    await expect(executeWebOperation(context, 'storage.settings', { maxGiB: 1 })).rejects.toThrow('Este cliente no puede guardar la configuración de caché.');
  });
});
