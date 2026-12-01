import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { DESKTOP_AVAILABLE, DESKTOP_PENDING } from './desktopScope';
import { indice as indiceDe } from './agujas';

// `bridge.ts` lee `window.WRGramNative` al importarse y el andamio de estas pruebas corre en node: el módulo se
// carga después de dejar el global, que es lo que hacen las demás pruebas de ronda.
vi.stubGlobal('window', {});
const { documentFormat } = await import('./DocumentViewer');

/**
 * Ronda DF: las dos vistas de un documento, del disco de la sesión a la tarjeta.
 *
 * **Qué faltaba.** El visor ya estaba escrito: `MediaView.tsx` llama a `DocumentViewer` (línea 219),
 * `DocumentViewer.tsx` pide `media.text` o `media.archive` (línea 40) y `PdfPreview.tsx` lee el rango que haga
 * falta. Lo que no existía era el brazo: `rpc.ts` no tenía los dos `case`, `WebImageStore` no guardaba el mime ni
 * el nombre de los documentos y `/media/:id` solo sabía bufferizar imágenes. Android sí las tiene, en
 * `previewDownloadedText` (`NativeBridge.java:5214-5235`) y `previewDownloadedArchive` (`:5237-5257`).
 *
 * **Qué se prueba aquí.** Que el par está cableado una sola vez en cada capa, que las cuatro cifras y las seis
 * negativas salen de la línea java que las escribe, que las tablas de formatos del andamio y del gateway son la
 * misma tabla de `FileViewers.java`, y que ninguna de las tres capas le pregunta al visitante por un camino de
 * disco. Como en `rondaDE.test.ts`, los números java se pinchan y los web se buscan por su texto: el puente no se
 * mueve, los módulos propios sí.
 */

const rows = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const text = (path: string) => rows(path).join('\n');
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const puente = rows(`${javaDir}NativeBridge.java`);
const viewers = rows(`${javaDir}FileViewers.java`);
const almacen = rows(`${javaDir}NativeMediaStore.java`);
const politica = text(`${javaDir}BridgePolicy.java`);
const despacho = text('../../api/src/telegram/rpc.ts');
const brazos = text('../../api/src/telegram/web-operations.ts');
const modulo = text('../../api/src/telegram/web-documents.ts');
const imagenes = text('../../api/src/telegram/web-images.ts');
const rutas = text('../../api/src/telegram/routes.ts');
const sesion = text('../../api/src/telegram/tdlib.ts');
const borde = text('../../edge/src/index.ts');
const criba = text('../../../scripts/check-web-parity.mjs');
const tarjeta = text('./MediaView.tsx');
const visor = text('./DocumentViewer.tsx');
const navegador = text('./web-browser.ts');
const alcance = text('./desktopScope.ts');

const NOMBRES = ['media.text', 'media.archive'];

describe('ronda DF · el par existe una sola vez en cada capa', () => {
  const lista = (() => {
    const bloque = /export const WEB_METHODS = \[([\s\S]*?)\] as const/.exec(despacho)?.[1] ?? '';
    return [...bloque.matchAll(/'([a-zA-Z.]+)'/g)].map(match => match[1]);
  })();

  it('están en la agenda del despacho y cada uno tiene su brazo', () => {
    for (const nombre of NOMBRES) {
      expect(lista.filter(valor => valor === nombre)).toHaveLength(1);
      expect(despacho.split(`case '${nombre}': return session.webOperation(method, params);`).length - 1).toBe(1);
      expect(brazos.split(`case '${nombre}':`).length - 1).toBe(1);
    }
    // Un solo cuerpo para los dos, como en el `switch` del puente.
    expect(brazos).toContain("case 'media.text':\n    case 'media.archive': {");
  });

  it('Android los declara y el host de Windows los sirve', () => {
    for (const nombre of NOMBRES) expect(politica, nombre).toContain(`"${nombre}"`);
    expect(text('../../desktop/src/WRGram.Desktop/TelegramService.cs')).toContain(
      '"media.text" or "media.archive" => await PreviewMediaAsync(Long(args, "id"), method == "media.archive"),',
    );
  });

  it('la criba conoce el módulo nuevo y lo tiene en su orden', () => {
    expect(criba).toContain('apps/api/src/telegram/web-documents.ts');
    const orden = [...criba.matchAll(/apps\/api\/src\/telegram\/(web-[a-z-]+\.ts)/g)].map(match => match[1])
      .filter(nombre => nombre !== 'web-operations.ts');
    expect(orden).toEqual([...orden].sort());
  });

  it('no viajan por otro transporte: ni el navegador los hace, ni el borde los nombra', () => {
    for (const nombre of NOMBRES) {
      expect(navegador.includes(`'${nombre}'`)).toBe(false);
      expect(borde.includes(`'${nombre}'`)).toBe(false);
    }
    expect(Number(/const TG_METODOS = (\d+)/.exec(borde)?.[1])).toBe(lista.length);
  });
});

describe('ronda DF · las cifras y las frases están en la línea que las escribe', () => {
  const anclas: Record<string, string> = {
    'NativeBridge.java:843': 'case "media.text":previewDownloadedText(p.getInt("id"),a);break;',
    'NativeBridge.java:844': 'case "media.archive":previewDownloadedArchive(p.getInt("id"),a);break;',
    'NativeBridge.java:5203': 'private void openDownloadedMedia(int id,Answer answer){',
    'NativeBridge.java:5214': 'private void previewDownloadedText(int id,Answer answer){',
    'NativeBridge.java:5217': 'answer.fail("Descarga primero el archivo.");',
    'NativeBridge.java:5220': 'answer.fail("Este archivo no es un documento de texto.");',
    'NativeBridge.java:5224': 'byte[] data=new byte[256*1024];',
    'NativeBridge.java:5227': 'boolean truncated=input.read()!=-1;',
    'NativeBridge.java:5233': '()->answer.fail("No se pudo leer el archivo."));',
    'NativeBridge.java:5237': 'private void previewDownloadedArchive(int id,Answer answer){',
    'NativeBridge.java:5241': 'if(file.length()>64L*1024*1024)',
    'NativeBridge.java:5242': 'FileViewers.extension(file).matches("zip|epub|cbz|jar")',
    'NativeBridge.java:5249': 'entries.length()<200',
    'NativeBridge.java:5251': 'NativeSnapshot.limit(entry.getName(),512)',
    'NativeBridge.java:5255': '()->answer.fail("No se pudo leer el índice del archivo."));',
    'FileViewers.java:15': 'static String extension(File file) {',
    'FileViewers.java:49': 'static boolean readableText(String mime,File file) {',
    'NativeMediaStore.java:93': 'synchronized void load(int id,',
    'NativeMediaStore.java:146': 'File displayFile(int id){',
    'NativeMediaStore.java:154': 'WebResourceResponse response(String path,String rangeHeader){',
    'NativeMediaStore.java:174': 'private static ByteRange parseRange(String header,long total){',
  };
  const fuente = (cita: string) => (cita.startsWith('NativeBridge') ? puente : cita.startsWith('FileViewers') ? viewers : almacen);

  it.each(Object.entries(anclas))('%s', (cita, aguja) => {
    const linea = Number(cita.split(':')[1]);
    expect(fuente(cita)[linea - 1], cita).toContain(aguja);
  });

  it('el módulo web lleva los mismos cuatro números y las mismas seis negativas', () => {
    expect(modulo).toContain('export const DOC_TEXT_BYTES = 256 * 1024;');
    expect(modulo).toContain('export const DOC_ARCHIVE_LIMIT = 64 * 1024 * 1024;');
    expect(modulo).toContain('export const DOC_ARCHIVE_ENTRIES = 200;');
    expect(modulo).toContain('export const DOC_NAME_LIMIT = 512;');
    for (const cita of ['5214-5235', '5224-5227', '5237-5257', '5241', '5242-5243', '5246', '5249-5251', '5249', '5251']) {
      expect(modulo, `NativeBridge.java:${cita}`).toContain(cita);
    }
    for (const frase of [
      'Este archivo no es un documento de texto.', 'Descarga primero el archivo.', 'No se pudo leer el archivo.',
      'El archivo es demasiado grande para mostrar su índice.', 'Este archivo no usa el formato ZIP.',
      'No se pudo leer el índice del archivo.',
    ]) expect(modulo, frase).toContain(frase);
  });

  it('el flujo de bytes se niega sin descargar, como el `displayFile` de Android', () => {
    expect(imagenes).toContain("if (!path) throw new TelegramGatewayError(503, 'Descarga primero el archivo.');");
    expect(imagenes).toContain('const path = file.local?.is_downloading_completed === true ? await this.located(file) : undefined;');
    // La respuesta no mete una descarga de decenas de megabytes dentro del hilo de la petición.
    expect(imagenes.split('private async onDisk(').length - 1).toBe(1);
    expect(rutas).toContain('return reply.code(206).type(image.mime).send(createReadStream(image.path, { start: range.start, end: range.end }));');
    expect(rutas).toContain('return reply.code(416).type(image.mime).send(\'\');');
  });
});

describe('ronda DF · las tablas de formato son la tabla de FileViewers', () => {
  const tablaJava = /extension\(file\)\.matches\("([^"]+)"\)/.exec(viewers[50])?.[1] ?? '';
  const lineaTexto = visor.split('\n').find(linea => linea.includes("return 'text'")) ?? '';
  const tablaVisor = /\\\.\(([a-z|?]+)\)\$/i.exec(lineaTexto)?.[1] ?? '';
  const tablaModulo = /TEXT_SUFFIX = \/\^?\(\?\:([a-z|?]+)\)\$/i.exec(modulo)?.[1] ?? '';

  it('la lista de texto plano es idéntica en las tres capas', () => {
    expect(tablaJava).toContain('txt|log|md|');
    expect(tablaVisor, 'la tabla del visor se separó de la de Android').toBe(tablaJava);
    expect(tablaModulo, 'la tabla del gateway se separó de la de Android').toBe(tablaJava);
  });

  it('cada extensión de texto abre la vista de texto', () => {
    const sufijos = tablaJava.split('|').flatMap(sufijo => sufijo === 'html?' ? ['htm', 'html'] : [sufijo]);
    expect(sufijos.length).toBe(21);
    for (const sufijo of sufijos) expect(documentFormat({ mime: '', name: `documento.${sufijo}` }), sufijo).toBe('text');
  });

  it('el índice se abre con las cuatro extensiones del puente, epub incluido', () => {
    const tabla = /matches\("([^"]+)"\)/.exec(puente[5241])?.[1] ?? '';
    expect(tabla).toBe('zip|epub|cbz|jar');
    for (const sufijo of tabla.split('|')) expect(documentFormat({ mime: '', name: `archivo.${sufijo}` }), sufijo).toBe('archive');
    expect(modulo).toContain("ext === 'zip' || ext === 'epub' || ext === 'cbz' || ext === 'jar'");
    expect(text('../../desktop/src/WRGram.Desktop/DesktopDocuments.cs')).toContain('".zip" or ".epub" or ".cbz" or ".jar"');
  });

  it('un contenedor ofimático no se ofrece como ZIP aunque Telegram lo anuncie así', () => {
    // `FileViewers.mime` (`FileViewers.java:26-32`) da a cada uno su mime de oficina, así que en Android tampoco
    // llega a la raya de `application/zip` de `NativeBridge.java:5242`.
    for (const sufijo of ['docx', 'xlsx', 'pptx', 'odt', 'ods', 'odp']) {
      expect(documentFormat({ mime: 'application/zip', name: `memoria.${sufijo}` }), sufijo).toBeUndefined();
    }
    expect(documentFormat({ mime: 'application/zip', name: 'sin-extension' })).toBe('archive');
  });

  it('el PDF se reconoce por el mime y por el nombre, y el vídeo se queda en el reproductor', () => {
    expect(documentFormat({ mime: 'application/pdf', name: 'sin-nombre' })).toBe('pdf');
    expect(documentFormat({ mime: '', name: 'contrato.PDF' })).toBe('pdf');
    expect(documentFormat({ mime: 'application/pdf', name: 'x' })).toBeDefined();
    expect(documentFormat({ mime: '', name: 'concierto.mp3' })).toBeUndefined();
    expect(documentFormat({ mime: 'application/octet-stream', name: 'datos' })).toBeUndefined();
  });

  it('el visor no repite la raya de tamaño que ya corta el puente', () => {
    // El techo de descarga es del gateway (`WEB_DOC_LIMIT`) y el del índice es el de Android (`NativeBridge.java:5241`),
    // y los dos contestan con su propia frase: repetidos en la tarjeta serían tres números que se pueden separar.
    expect(visor).not.toMatch(/media\.size|const limited/);
    expect(visor).toContain("if (format === 'pdf') return;");
    expect(visor).toContain("void request<FileData>(format === 'text' ? 'media.text' : 'media.archive', { id: media.id })");
    expect(modulo).toContain('export const DOC_ARCHIVE_LIMIT = 64 * 1024 * 1024;');
    expect(visor).toContain('Vista previa de los primeros 256 KB.');
  });
});

describe('ronda DF · la tarjeta pide el archivo antes de ofrecer la vista', () => {
  it('un documento se descarga con `media.load` y una foto no: la web la pide al pintarse', () => {
    // `NativeMediaStore.java:93-106` es la orden de descarga; sin ella la tarjeta de un archivo no tiene manera de
    // llegar a `mediaReady` y el botón de vista previa no aparece nunca.
    expect(tarjeta).toContain("const asksForDownload=native||media.kind==='file'||media.kind==='video'||media.kind==='audio'||media.kind==='sticker';");
    expect(tarjeta).toContain("const servedOnRequest=!native&&media.kind==='image';");
    expect(tarjeta.split('asksForDownload').length - 1).toBeGreaterThanOrEqual(8);
    for (const aguja of [
      '!evicted&&!failed&&!tooLarge&&asksForDownload&&loadSize<=previewLimit',
      'if(media.id<=0||!load||ready||!canFetch||tooLarge||!asksForDownload)return;',
      'if(auto&&media.id>0&&!ready&&!evicted&&!tooLarge&&asksForDownload&&loadSize<=previewLimit',
      'if(asksForDownload)void loadMedia(loadId)',
      'const spinner=downloading||load&&!ready&&!failed&&asksForDownload&&canFetch;',
    ]) expect(tarjeta, aguja).toContain(aguja);
    expect(tarjeta.split('!evicted&&!tooLarge&&native&&loadSize').length - 1).toBe(0);
  });

  it('las acciones del archivo se ofrecen donde tienen brazo', () => {
    expect(tarjeta).toContain("const hasFileActions=native||media.kind!=='sticker';");
    expect(tarjeta).toContain('{ready&&hasFileActions&&fileControls&&<span className="file-actions">');
    expect(tarjeta).toContain("{media.kind!=='sticker'&&(nativePlayer||state.platform==='web')&&<button type=\"button\" disabled={fileBusy} onClick={()=>void fileAction('media.open',loadId)}");
    expect(tarjeta).toContain("{format&&(format!=='video'||nativePlayer)&&<button");
  });

  // La ronda EO devolvió el botón a la web: `media.open` ya tiene brazo de navegador, pero el suyo —una pestaña
  // sobre la URL autenticada (`web-browser.ts`)— y no el `Intent` de `openDownloadedMedia` (`NativeBridge.java:5203-5212`),
  // que es lo que Windows sigue sin con qué resolver.
  it('el visor ofrece el archivo fuera de Windows: pestaña en la web, app en Android', () => {
    expect(visor).toContain("const platform = snapshot().platform;");
    expect(visor).toContain("const opensWithApps = platform === 'android' || platform === 'web';");
    expect(visor).toContain("platform === 'web' ? 'Abrir en una pestaña' : 'Abrir con otra app'");
    expect(visor).toContain("{opensWithApps && <button type=\"button\" className=\"secondary\" disabled={saving} onClick={() => void action('media.open')}>");
    expect(visor).toContain("await request(method, { id: media.id, title: media.name });");
    expect(visor).toContain("void request<FileData>(format === 'text' ? 'media.text' : 'media.archive', { id: media.id })");
  });

  it('guardar usa la URL de la sesión y no un camino del miniPC', () => {
    // La sonda `bytes=0-0` confirma que el archivo es de esta sesión antes de entregarle la URL al navegador.
    expect(navegador).toContain("headers: { Range: 'bytes=0-0' }");
    expect(navegador).toContain("if (!response.ok) throw new Error('No se pudo descargar el archivo de esta sesión.');");
    // FU: el lote de transferencias partió el `206` en dos salidas —el documento se entrega al navegador tras cancelar
    // la sonda, la imagen se bufferiza detrás—, así que la guarda del tipo ya no cuelga del `if` sino de su negativa.
    expect(navegador).toContain('if (response.status === 206 && total !== undefined) {');
    expect(navegador).toContain('await response.body?.cancel();');
    expect(navegador).toContain("if (!Object.hasOwn(IMAGE_EXT, type)) throw new Error('No se pudo descargar una imagen compatible de esta sesión.');");
    expect(navegador).toContain('saveTo(announced, url);');
    expect(navegador).toContain("if (!announced) throw new Error('Telegram no anunció el nombre del archivo.');");
    expect(navegador).toContain('anchor.download = name;');
    expect(navegador).not.toMatch(/saveTo\([^)]*params\.(path|url)/);
  });

  it('el alcance del host de Windows declara el par como disponible y sigue negando `media.open`', () => {
    for (const nombre of NOMBRES) {
      expect(DESKTOP_AVAILABLE.flatMap(item => item.methods)).toContain(nombre);
      expect(DESKTOP_PENDING.flatMap(item => item.methods)).not.toContain(nombre);
    }
    expect(alcance).toContain("{ label: 'vista previa de documentos de texto y archivos ZIP', methods: ['media.text', 'media.archive'] },");
    expect(DESKTOP_PENDING.flatMap(item => item.methods)).toContain('media.open');
  });
});

describe('ronda DF · el visitante no nombra caminos ni tallas', () => {
  it('el brazo solo lee el id, con el tope del entero de TDLib', () => {
    const inicio = brazos.indexOf("    case 'media.text':");
    expect(inicio).toBeGreaterThan(-1);
    const cuerpo = brazos.slice(inicio, indiceDe(brazos, '\n    }', inicio, 'cierre'));
    expect(cuerpo).toContain('integer(params.id, 1, 2147483647)');
    expect(cuerpo).toContain('context.documents');
    expect(cuerpo).not.toMatch(/params\.(path|offset|limit|mime|name)/);
    expect(sesion).toContain('documents: this.images(),');
  });

  it('lo que la vista lee son ids que la proyección publicó, nunca los escritos por el visitante', () => {
    // El lote de diagnóstico del 404 dejó el rechazo escrito una sola vez (`notAuthorized`, `web-images.ts:454`)
    // para poder pegar al error a cuál de las seis listas no pertenecía el id. La guarda es la misma.
    expect(imagenes).toContain("if (!Number.isInteger(id) || id <= 0 || !this.authorize(id)) throw this.notAuthorized('Archivo no autorizado por esta vista.', id);");
    expect(imagenes).toContain("if ('kind' in item && item.kind !== 'image') {");
    // FU: la talla ya no sale de un `||` sobre la fila: el lote de transferencias la pasa por `documentLimit`, que
    // recorta al techo de Telegram lo que una proyección anunciara más alto. La guarda del id sigue siendo la misma.
    expect(imagenes).toContain('this.docs.set(item.id, { mime: item.mime, name: item.name, limit: documentLimit(item.downloadLimit) });');
    expect(imagenes).toContain('return Number.isSafeInteger(limit) && limit > 0 ? Math.min(limit, WEB_DOC_LIMIT) : WEB_DOC_LIMIT;');
    // Los documentos siguen confinados a rutas canónicas en los directorios de medios de la sesión.
    expect(imagenes).toContain('const root = await realpath(this.directory);');
    expect(imagenes).toContain('const path = await realpath(raw);');
    expect(imagenes).toContain('mediaDirectories.some(directory => isInside(join(root, directory), path))');
  });
});
