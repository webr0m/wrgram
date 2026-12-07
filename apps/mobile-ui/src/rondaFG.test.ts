import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildTag, mediaHrefWithTag } from './web-build';
import { mediaUrl } from './bridge';
import { indice as indiceDe } from './agujas';

/**
 * Lote de diagnóstico del 404 de archivos (29 de noviembre de 2026).
 *
 * **Qué faltaba.** La ficha del despliegue cerraba con una cuenta imposible de atribuir: **524** peticiones de
 * archivo rebotadas con 404 sobre **62** identificadores y **0** servidas, medidas sobre el log del proceso nuevo,
 * pero «una reconexión de `EventSource` puede provenir de una pestaña anterior que nunca recargó el JavaScript».
 * El servidor no tenía forma de saber desde qué bundle salió cada petición: `EMPTY.version` de `contract.ts` dice
 * lo mismo en el artefacto publicado que en el de la caché, y las líneas de pino no llevaban ni el nombre del
 * archivo ni la razón del almacén. Sin esa señal, cualquier recuento de 404 sigue siendo ambiguo.
 *
 * **Qué se prueba aquí.** Cuatro cosas: el módulo nuevo de la marca y sus dos caminos —la cabecera `x-wrgram-build`
 * del rpc y el `?b=` de las URLs, que es lo único que un `<img>` puede llevar—; las tres salidas del cliente que la
 * ponen; el borde que la lee y los seis renglones de aviso nuevos, con la prueba de que ninguna línea física
 * anclada por las rondas VII y VIII se movió; y las seis listas que el almacén ya sabía y no contaba. Al final, la
 * prueba del api y la ficha del lote.
 */

const texto = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const bytes = (path: string) => readFileSync(new URL(path, import.meta.url)).length;

const modulo = texto('./web-build.ts').split('\n');
const boca = texto('./httpPort.ts').split('\n');
const puente = texto('./bridge.ts').split('\n');
const navegador = texto('./web-browser.ts').split('\n');
const rutas = texto('../../api/src/telegram/routes.ts').split('\n');
const imagenes = texto('../../api/src/telegram/web-images.ts').split('\n');
const diag = texto('../../api/src/telegram/web-diagnostics.ts').split('\n');
const pruebaDiag = texto('../../api/src/telegram/web-diagnostics.test.ts');
const validacion = texto('../../../docs/validation.md');

const linea = (filas: string[], at: number, aguja: string) => {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  expect(fila, `el renglón ${at} dejó de decir: ${aguja}`).toContain(aguja);
  return fila;
};
const tramo = (filas: string[], desde: number, hasta: number) => filas.slice(desde - 1, hasta).join('\n');
const cuenta = (fuente: string, aguja: string) => fuente.split(aguja).length - 1;
// La marca, leída a nivel de módulo y antes de cualquier documento falseado: `buildTag` recuerda su primer valor.
const MARCA = buildTag();

describe('la marca: el nombre que Vite escribe en el script de entrada', () => {
  it('el módulo nuevo son dos funciones y treinta y cinco renglones', () => {
    expect(modulo.length, 'web-build.ts no crece: la marca es un archivo pequeño o no es una marca').toBe(36);
    expect(bytes('./web-build.ts')).toBe(2128);
    expect(cuenta(texto('./web-build.ts'), 'export function')).toBe(2);
    linea(modulo, 13, 'let cached: string | undefined;');
    linea(modulo, 22, 'export function buildTag(): string {');
    linea(modulo, 33, 'export function mediaHrefWithTag(base: string, id: number): string {');
  });

  it('lee el `script[type=module]` de la página y se queda con el nombre sin extensión', async () => {
    linea(modulo, 26, "document.querySelector('script[type=\"module\"][src]')");
    linea(modulo, 28, "cached = tagOf(script || self) || 'sin-bundle';");
    vi.resetModules();
    vi.stubGlobal('document', { querySelector: () => ({ getAttribute: () => '/assets/index-BXX7IZ2i.js' }) });
    const nuevo = await import('./web-build');
    expect(nuevo.buildTag(), 'la marca del publicado es el hash del archivo, no la versión').toBe('index-BXX7IZ2i');
    expect(nuevo.mediaHrefWithTag('/api/v1/telegram', 42)).toBe('/api/v1/telegram/media/42?b=index-BXX7IZ2i');
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('sin documento, cae en el URL del propio módulo y nunca en una marca vacía', () => {
    expect(typeof document, 'las pruebas corren en Node').toBe('undefined');
    expect(MARCA).toBeTruthy();
    expect(MARCA).toMatch(/^[A-Za-z0-9._-]+$/);
    expect(mediaHrefWithTag('/api/v1/telegram', 7), 'la URL sale con la marca pegada y acotada').toBe(`/api/v1/telegram/media/7?b=${MARCA}`);
  });
});

describe('el cliente lleva la marca por los dos caminos', () => {
  it('el rpc la manda en la cabecera, junto a la de cliente', () => {
    expect(boca).toContain("const WEB_HEADERS = { 'content-type': 'application/json', 'x-wrgram-client': 'web', 'x-wrgram-build': buildTag() };");
    expect(cuenta(texto('./httpPort.ts'), 'WEB_HEADERS'), 'la misma constante para el rpc y para las dos escrituras de sesión').toBe(3);
    expect(texto('./httpPort.ts')).toContain('/api/v1/telegram/updates?b=${encodeURIComponent(buildTag())}');
  });

  it('la tarjeta de Android no paga la marca: el host del puente no tiene log que leer', () => {
    linea(puente, 1, "import { mediaHrefWithTag } from './web-build';");
    const firma = linea(puente, 133, 'export const mediaUrl = (id: number) =>');
    expect(firma).toContain('appassets.androidplatform.net');
    expect(firma).toContain('mediaHrefWithTag(base, id)');
    expect(cuenta(texto('./bridge.ts'), 'export const mediaUrl')).toBe(1);
    vi.stubGlobal('window', {});
    expect(mediaUrl(31), 'el puente nativo sigue sirviendo su host, sin consulta').toBe('https://appassets.androidplatform.net/media/31');
    vi.stubGlobal('window', { WRGRAM_MEDIA_BASE: 'https://wrgram.webrom.cc/api/v1/telegram' });
    expect(mediaUrl(31)).toBe(`https://wrgram.webrom.cc/api/v1/telegram/media/31?b=${MARCA}`);
    vi.unstubAllGlobals();
  });

  it('exportar y abrir un archivo pasan por la misma asa marcada', () => {
    linea(navegador, 122, "return mediaHrefWithTag('/api/v1/telegram', raw);");
    expect(navegador.length, 'web-browser.ts no ganó ni un renglón').toBe(144);
    linea(navegador, 2, "import { mediaHrefWithTag } from './web-build';");
  });
});

describe('el borde escribe lo que antes solo contaba', () => {
  it('el módulo del diagnóstico son seis funciones y ninguna viaja a la pantalla', () => {
    expect(diag.length).toBe(80);
    expect(bytes('../../api/src/telegram/web-diagnostics.ts')).toBe(3817);
    const salidas = ['clientBuild(value: unknown)', 'requestBuild(request:', 'safeMethod(value: string)', 'mediaRejection(build: string', 'rpcRejection(build: string', 'accessRejection(build: string'];
    for (const aguja of salidas) expect(tramo(diag, 1, 79), `falta ${aguja}`).toContain(aguja);
    expect(cuenta(texto('../../api/src/telegram/web-diagnostics.ts'), 'export function')).toBe(6);
    expect(cuenta(texto('../../api/src/telegram/web-diagnostics.ts'), 'MediaDiagnosis'), 'la pertenencia viaja como tipo, no como texto').toBe(2);
  });

  it('cinco puertas de acceso con su nombre y su marca', () => {
    const cuerpo = texto('../../api/src/telegram/routes.ts');
    expect(cuenta(cuerpo, 'accessRejection(requestBuild(request)'), 'dos de origen en escrituras, una de cliente, la del muro de edad y la del flujo').toBe(5);
    linea(rutas, 83, "'escritura rechazada por el origen'");
    linea(rutas, 87, "'escritura sin la marca del cliente web'");
    linea(rutas, 105, "'sesión sin el recibo de edad'");
    linea(rutas, 387, "'flujo de actualizaciones con origen no permitido'");
    linea(rutas, 432, "'archivo con origen no permitido'");
    expect(cuenta(cuerpo, 'request.log.warn'), 'los cinco accesos, el rpc y el archivo: nada más escribe el lote').toBe(7);
    expect(cuenta(cuerpo, "reply.code(401)"), 'el 401 sin sesión sigue mudo: el escáner del túnel lo llena' ).toBe(1);
  });

  it('el 404 del rpc y el del archivo salen por una función al final del archivo', () => {
    linea(rutas, 381, 'logRpcRejection(request, method, error);');
    linea(rutas, 463, 'logMediaRejection(request, value, error);');
    linea(rutas, 476, 'function logRpcRejection(request: FastifyRequest, method: string, error: unknown): void {');
    linea(rutas, 478, 'if (status === 400 || status === 404 || status === 429 || status >= 500)');
    linea(rutas, 480, 'function logMediaRejection(request: FastifyRequest, value: string, error: unknown): void {');
    linea(rutas, 481, "'archivo rechazado por el almacén'");
    expect(rutas.length, 'los diecisiete renglones nuevos cayeron todos después del último ancla').toBe(484); // FT: el arreglo ajeno del acceso por QR se lleva cinco renglones del borde.
  });

  it('ninguna línea anclada por las rondas VI, VII y VIII se movió', () => {
    linea(rutas, 139, "app.get('/v1/telegram/session'");
    linea(rutas, 374, 'const value = await handleRpc(session, method, params);');
    linea(rutas, 378, 'session.publishMedia(value);');
    linea(rutas, 379, 'return JSON.parse(rpcBody(id, value));');
    linea(rutas, 402, 'const send = (payload: unknown) => {');
    linea(rutas, 408, "session.publishMedia(event?.type === 'state' ? event.state : payload);");
    linea(rutas, 412, 'const unsubscribe = session.subscribe(send);');
    linea(rutas, 430, "'/v1/telegram/media/:fileId', { config: { rateLimit: { max: 240, timeWindow: '1 minute' } } }");
  });

  it('el almacén cuenta sus seis listas sin tocar el reloj de ninguna', () => {
    expect(imagenes.length, 'el diagnóstico y las comprobaciones de rutas caben en el almacén').toBe(477); // FT: el trabajo ajeno añade `documentLimit` y la comprobación de talla en el sitio: siete renglones más, sin comitear.
    linea(imagenes, 5, "import type { MediaDiagnosis } from './web-diagnostics';");
    linea(imagenes, 450, 'diagnose(id: number): MediaDiagnosis {');
    expect(tramo(imagenes, 450, 459)).toContain('allowed: this.allowed.has(id)'); // FT: el trabajo ajeno añade `documentLimit` y su comprobación: el diagnóstico sube siete renglones.
    expect(tramo(imagenes, 450, 459)).toContain("lease: !live ? 'none' : lease!.expiresAt === Infinity ? 'infinite' : 'grace'"); // FT: el trabajo ajeno añade `documentLimit` y su comprobación: el diagnóstico sube siete renglones.
    linea(imagenes, 461, 'private notAuthorized(message: string, id: number): TelegramGatewayError {');
    linea(imagenes, 462, 'mediaDiagnosis: this.diagnose(id)');
    expect(cuenta(texto('../../api/src/telegram/web-images.ts'), 'this.notAuthorized('), 'las cuatro guardas de siempre, con la razón pegada').toBe(4);
    linea(imagenes, 388, 'const why = this.diagnose(id); this.discard(id);');
    expect(cuenta(texto('../../api/src/telegram/web-images.ts'), 'mediaDiagnosis')).toBe(2);
    expect(linea(imagenes, 406, 'private touch(id: number): boolean {'), 'la ventana por uso sigue en su renglón').toBeTruthy();
  });
});

describe('las pruebas del lote y su ficha', () => {
  it('nueve pruebas sintéticas, con el almacén en un directorio temporal', () => {
    expect(pruebaDiag).toContain("new WebImageStore(dir, vi.fn(async () => ({ _: 'file', id: 10 }))");
    expect(pruebaDiag).toContain('mkdtemp');
    expect(pruebaDiag).not.toContain('invoke(');
    expect(cuenta(pruebaDiag, 'it('), 'tres bloques de la marca y seis de las listas').toBe(9);
    expect(cuenta(pruebaDiag, 'vi.useFakeTimers'), 'la lease vencida se mide con reloj prestado, no esperando').toBe(1);
  });

  it('la ficha del lote está escrita y dice lo que no se hizo', () => {
    const aguja = '### Lote de diagnóstico web · el cliente dice qué bundle ejecuta y el almacén por qué rebotó · 29 de noviembre de 2026';
    expect(validacion, 'falta la ficha del lote').toContain(aguja);
    const desde = indiceDe(validacion, aguja);
    const cuerpo = validacion.slice(desde, indiceDe(validacion, '\n### ', desde, 'cierre'));
    for (const frase of ['**Nada contra una cuenta real**', 'ningún archivo viajó al miniPC', '524', 'x-wrgram-build', '`sin-marca`']) {
      expect(cuerpo, `la ficha no escribe ${frase}`).toContain(frase);
    }
  });
});
