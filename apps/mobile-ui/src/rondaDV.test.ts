import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Ronda DV: el caché de la cuenta deja de ser exclusivo del teléfono.
 *
 * **Qué faltaba.** Las cuatro órdenes viven en el puente desde su ronda de descargas —`NativeBridge.java:876-879`
 * las despacha y `BridgePolicy.java:26` las declara—, la pantalla está escrita entera (`BatchPanels.tsx:254`,
 * `:259`, `:277` y `:292`) y `contract.ts:150-156` tipa las cuatro formas. Lo que no existía era el contenido:
 * `storage.status` devolvía el objeto crudo de TDLib con las claves en `snake_case` y sin `policy`, así que el
 * campo «Limpieza automática» (`:326`, que pide `policy`) nunca se pintaba en el navegador; `storage.details`
 * devolvía el recuento sin agrupar por las cuatro categorías que la barra lee; `storage.optimize` leía
 * `size`/`ttl`/`count` del cuerpo de la petición, que ninguna pantalla manda; y `storage.settings` no estaba
 * siquiera en la agenda. Cuatro nombres declarados con brazo vacío o con brazo que la pantalla no entendía.
 *
 * **Qué se prueba aquí.** Que las cuatro ramas caen sobre su línea del puente y tienen su fila en la tabla de
 * cables; que viajan por RPC —ninguna toca el navegador— y que Windows sigue negándolas por las cuatro
 * (`desktopScope.ts:105`); que el almacén de la política cuelga del directorio privado de la sesión, como el de
 * los filtros de búsqueda; y que las formas que salen son las que el contrato tipa, medidas una por una en
 * `web-cache.test.ts` sobre `CachePolicy.java:8-55`, `TelegramCache.java:34-228` y `NativeBridge.java:4956-4989`.
 *
 * **Lo que no viaja.** El `INTERVAL` de seis horas de `TelegramCache.java:19` y su `schedule(3500)` de `:81`: la
 * sesión web no tiene planificador en segundo plano, así que el mantenimiento corre detrás del guardado
 * (`web-operations.ts:4704`). La marca `key + ".last"` de `:102` y `:114` tampoco —sin reloj no hay nada que
 * anotar— y el `generation` de `:178`, que en Android descarta el callback de una pasada ya abandonada: aquí el
 * brazo espera y el candado de `:166` no deja superponer dos. `session.cacheChanged()` de `:183` no tiene
 * equivalente: el panel recarga solo (`BatchPanels.tsx:296`). Y las dos frases de construcción de `JSONObject`
 * (`:200` y `NativeBridge.java:4987`) quedan afirmadas como constantes, sin rama.
 */

const rows = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const text = (path: string) => rows(path).join('\n');
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const puente = rows(`${javaDir}NativeBridge.java`);
const almac = rows(`${javaDir}TelegramCache.java`);
const politica = rows(`${javaDir}CachePolicy.java`);
const declaracion = rows(`${javaDir}BridgePolicy.java`);
const agenda = rows('../../api/src/telegram/rpc.ts');
const brazos = rows('../../api/src/telegram/web-operations.ts');
const almacen = rows('../../api/src/telegram/web-cache.ts');
const sesion = rows('../../api/src/telegram/tdlib.ts');
const borde = rows('../../edge/src/index.ts');
const navegador = rows('./web-browser.ts');
const contrato = rows('./contract.ts');
const pantalla = rows('./BatchPanels.tsx');
const alcance = rows('./desktopScope.ts');
const cables = rows('./citasNativas.test.ts');
const servicio = readFileSync(new URL('../../desktop/src/WRGram.Desktop/TelegramService.cs', import.meta.url), 'utf8');
const pruebasApi = readFileSync(new URL('../../api/src/telegram/web-cache.test.ts', import.meta.url), 'utf8');

/** Leo la línea citada, para que un número suelto no valga como prueba. */
function linea(filas: string[], at: number, aguja: string): string {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  if (fila === undefined) throw new Error(`Falta la línea ${at}`);
  expect(fila, `línea ${at}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}

describe('las cuatro órdenes, sobre su fila del puente', () => {
  it('los cuatro `case` y su declaración caen sobre su línea', () => {
    linea(puente, 876, 'case "storage.status":storageStatus(a);break;');
    linea(puente, 877, 'case "storage.details":storageDetails(a);break;');
    linea(puente, 878, 'case "storage.settings":requireAccount();a.ok(session.cache.save(p));break;');
    linea(puente, 879, 'case "storage.optimize":optimizeStorage(p,a);break;');
    linea(declaracion, 26, '"storage.status","storage.details","storage.settings","storage.optimize"');
    linea(cables, 160, "876: ['storage.status'],");
    linea(cables, 161, "879: ['storage.optimize'],");
  });

  it('están en la agenda, en el despacho del gateway y en su brazo', () => {
    linea(agenda, 16, "'message.emoji.play', 'storage.settings', 'stars.subscription.cancel', 'stars.subscription.resume', 'stars.subscription.reuse', 'stars.ads.url', 'payments.stars.prepare', 'payments.stars.confirm', 'payments.stars.cancel', 'notifications.status', 'notifications.enable', 'notifications.disable', 'share.import', ] as const;");
    linea(agenda, 240, "case 'storage.status': return session.webOperation(method, params);");
    linea(agenda, 413, "case 'storage.details': return session.webOperation(method, params);");
    linea(agenda, 519, "case 'storage.settings': return session.webOperation(method, params);");
    linea(brazos, 2094, "case 'storage.status': return cacheStatus(context, invoke);");
    linea(brazos, 2098, "case 'storage.optimize': return cacheClear(context, invoke, params);");
    linea(brazos, 2617, "case 'storage.details': return cacheDetails(context, invoke);");
    linea(brazos, 4206, "case 'storage.settings': return await cacheSave(context, invoke, params);");
  });

  it('viajan por RPC y el navegador no las nombra', () => {
    // Aquí no hay nada que hacer en el aparato: lo que se limpia está en el disco del gateway.
    expect(navegador.join('\n')).not.toContain('storage.');
    expect(text('../../api/src/telegram/rpc.test.ts')).toContain('expect(WEB_METHODS).toHaveLength(363);');
    linea(borde, 117, 'const TG_METODOS = 363;');
  });

  it('Windows sigue negando las cuatro y la lista lo dice por su nombre', () => {
    linea(alcance, 100, "'storage.status', 'storage.details', 'storage.settings', 'storage.optimize'");
    expect(servicio).not.toContain('storage.optimize');
    expect(servicio).not.toContain('GetStorageStatistics');
  });
});

describe('dónde vive la política', () => {
  it('el almacén cuelga de la sesión, junto a los filtros de búsqueda', () => {
    linea(sesion, 22, "import { WebCacheStore } from './web-cache';");
    linea(sesion, 2118, 'private cacheStore?: WebCacheStore;');
    linea(sesion, 2120, "new WebCacheStore(join(this.dir, 'cache-policy.json'))");
    linea(sesion, 2300, 'cachePolicy: () => this.cache(),');
    linea(almac, 64, 'getSharedPreferences("telegram_cache", 0)');
    linea(almac, 67, 'return session.slot + "." + session.selfId');
    // El equivalente web es un archivo por sesión: ni `localStorage` del navegador ni ruta de disco elegida por quien mira.
    linea(almacen, 1, "import { mkdir, readFile, writeFile } from 'node:fs/promises';");
    expect(almacen.join('\n')).toContain('mode: 0o600');
  });
});

describe('las formas que la pantalla consume', () => {
  it('el contrato tipa las cuatro y el panel las llama', () => {
    linea(contrato, 150, "export type CacheCategory = 'photos'|'videos'|'audio'|'files';");
    linea(contrato, 151, 'export interface CachePolicy {maxGiB:number;privateDays:number;groupDays:number;channelDays:number;keepChats:string[]}');
    linea(contrato, 156, 'export interface StorageStatus { filesSize:number;fileCount:number;databaseSize:number;languagePackDatabaseSize:number;logSize:number;total:number;policy:CachePo');
    linea(pantalla, 254, "run<StorageStatus>('storage.status')");
    linea(pantalla, 259, "run<CacheDetails>('storage.details')");
    linea(pantalla, 277, "run<CachePolicy>('storage.settings',{...policy})");
    linea(pantalla, 292, "run<{size:number;count:number}>('storage.optimize',{category,...(chatId?{chatId}:{})})");
  });

  it('el campo de limpieza automática solo se pinta con la política ya en la respuesta', () => {
    linea(pantalla, 326, '{policy&&<fieldset className="cache-controls" disabled={busy}>');
    linea(pantalla, 327, '<legend>Limpieza automática</legend>');
    linea(pantalla, 340, '<fieldset className="cache-controls" disabled={busy||!status}>');
    // Antes de la ronda el brazo no devolvía `policy` y el campo entero no llegaba a existir en el navegador.
    linea(brazos, 4866, 'return { ...storageDto(fast), policy: await cacheOf(context).settings() };');
  });

  it('cada forma está medida sobre su línea java', () => {
    expect(pruebasApi).toContain('filesSize: 5000, fileCount: 12, databaseSize: 1000, languagePackDatabaseSize: 200, logSize: 800, total: 7000');
    expect(pruebasApi).toContain('categories: { photos: 607, videos: 300, audio: 40, files: 5 }');
    expect(pruebasApi).toContain('{ size: 4200, count: 7, days: 7 }');
    expect(pruebasApi).toContain("linea(puente, 4979, 'object(\"filesSize\"");
    expect(pruebasApi).toContain('CACHE_BUSY_SWEEP');
    expect(pruebasApi).toContain('CACHE_CHAT_UNCLEANABLE');
    linea(puente, 4979, 'object("filesSize",value.filesSize,"fileCount",value.fileCount');
    linea(puente, 4986, 'object("size",result.size,"count",result.count,"days",days)');
  });

  it('los números de la forma salen de su clamp, no de una cifra inventada', () => {
    linea(politica, 18, 'value == 0 || value == 3 || value == 7 || value == 30 || value == 90 ? value : DEFAULT_DAYS');
    linea(politica, 22, 'value == 0 || value == 1 || value == 2 || value == 5 || value == 10 || value == 20 ? value : DE');
    linea(politica, 53, 'throw new IllegalArgumentException("Tipo de archivo no válido.")');
    linea(almacen, 42, 'return days === 0 || days === 3 || days === 7 || days === 30 || days === 90 ? days : CACHE_DEFAULT_DAYS');
    linea(almacen, 261, 'export function cacheSweepQuery(days: number, category: string, chatId: number): TdValue | undefined {');
  });
});

describe('lo que no viaja, dicho donde ocurre', () => {
  it('el reloj de seis horas se queda en el teléfono y el barrido va detrás del guardado', () => {
    linea(almac, 19, 'INTERVAL = 6 * 60 * 60 * 1000L');
    linea(almac, 81, 'schedule(3500);');
    linea(brazos, 4925, 'void cacheMaintain(context, invoke, policy).catch(() => undefined);');
    expect(almacen.join('\n')).toContain('sin reloj de mantenimiento no hay nada que anotar');
    expect(brazos.join('\n')).toContain('El `INTERVAL`');
    expect(almacen.join('\n')).not.toContain('setInterval');
  });
  it('la marca de la última pasada y el token de generación tampoco', () => {
    linea(almac, 102, 'preferences.getLong(key + ".last", 0L)');
    linea(almac, 178, 'int run = ++generation;');
    linea(almac, 183, 'session.cacheChanged();');
    linea(almac, 166, 'if (busy) { failure.accept("Hay una limpieza de caché en curso.');
    linea(brazos, 4900, 'const refusal = store.refuse(true);');
    expect(almacen.join('\n')).not.toContain('generation');
    // Android avisa a la interfaz; la pantalla web recarga ella misma cuando termina la limpieza.
    linea(pantalla, 296, 'await load();');
  });
});
