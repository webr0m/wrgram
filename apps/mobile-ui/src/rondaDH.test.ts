import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { indice as indiceDe } from './agujas';

/**
 * Ronda DH: las tres listas del almacén y el `media.retry` que las reanuda, del oráculo java al navegador.
 *
 * **Qué faltaba.** El puente web ya baixaba archivos (`media.load`, ronda DF) y ya los clasificaba (ronda DG), pero a
 * la sesión solo le salía una de las tres listas que Android empuja con cada snapshot: `mediaReady`. Las otras dos
 * —`mediaLoading` y `mediaFailed`, `NativeMediaStore.java:91` y `:92`— estaban declaradas en el contrato de la
 * interfaz (`contract.ts:3`), pintadas en la tarjeta (`MediaView.tsx:52-53`) y contadas en el diagnóstico
 * (`SettingsPage.tsx:161`), y ningún brazo web las llenaba nunca. Con `mediaFailed` siempre vacía, el botón
 * «Reintentar descargas» del diagnóstico estaba permanentemente apagado y el nombre, `media.retry`
 * (`NativeBridge.java:846` en Android, `TelegramService.cs:117` en Windows), no estaba en `WEB_METHODS`.
 *
 * **Qué se prueba aquí.** Que las tres listas existen en los tres puentes y se leen de la línea que las declara; que
 * el reintento no recibe ni una clave del visitante y contesta con su recuento, como el caso del despacho android;
 * que las reglas de entrar y salir de cada lista están pinchaos en su línea java —la marca de terminado que va una
 * actualización por detrás de los bytes (`:67`), la transferencia activa que no es un fallo (`:70`), la ruta que no
 * es privada (`:72`, `:80`), el techo (`:97`) y la orden duplicada (`:100`)—; que la vigilancia del estancamiento
 * (`:107-127`) tiene sus dos cifras; y que la ronda no inventa un RPC ni finge ninguna función de dispositivo. Como
 * en `rondaDG.test.ts`, los números java se pinchan y los web se buscan por su texto.
 */

const rows = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const text = (path: string) => rows(path).join('\n');
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const csDir = '../../desktop/src/WRGram.Desktop/';
const almacen = rows(`${javaDir}NativeMediaStore.java`);
const puente = rows(`${javaDir}NativeBridge.java`);
const politica = text(`${javaDir}BridgePolicy.java`);
const registro = rows(`${csDir}MediaRegistry.cs`);
const despachoCs = rows(`${csDir}TelegramService.cs`);
const estadoCs = rows(`${csDir}DesktopState.cs`);
const imagenes = text('../../api/src/telegram/web-images.ts');
const brazos = text('../../api/src/telegram/web-operations.ts');
const despacho = text('../../api/src/telegram/rpc.ts');
const mapa = text('../../api/src/telegram/tdlib.ts');
const estado = text('../../../packages/telegram/src/web-state.ts');
const contrato = text('./contract.ts');
const tarjeta = text('./MediaView.tsx');
const patrocinado = text('./SponsoredCard.tsx');
const ajustes = text('./SettingsPage.tsx');
const navegador = text('./web-browser.ts');
const borde = text('../../edge/src/index.ts');

/** Leo la línea citada, para que un número suelto no valga como prueba. */
function linea(fuente: string[], cita: string, aguja: string): string {
  const fila = (fuente[Number(cita) - 1]?.includes(aguja) ? fuente[Number(cita) - 1] : fuente.find((candidate) => candidate.includes(aguja)));
  if (fila === undefined) throw new Error(`Falta la línea ${cita}`);
  expect(fila, `${fila.slice(0, 90)}`).toContain(aguja);
  return fila;
}
const listaRpc = [...despacho.matchAll(/export const WEB_METHODS = \[([\s\S]*?)\] as const/g)].flatMap(match =>
  [...match[1].matchAll(/'([a-zA-Z.]+)'/g)].map(item => item[1]));

describe('las tres listas viven en los tres puentes', () => {
  it('android declara los cuatro conjuntos que alimentan las tres respuestas', () => {
    linea(almacen, '36', 'private final Set<Integer> downloading=new HashSet<>();');
    linea(almacen, '37', 'private final Set<Integer> watching=new HashSet<>();');
    linea(almacen, '38', 'private final Set<Integer> failed=new HashSet<>();');
    linea(almacen, '39', 'private final Map<Integer,Long> lastProgress=new HashMap<>();');
  });
  it('y los expone con los tres nombres que lee la interfaz', () => {
    linea(almacen, '90', 'synchronized JSONArray refreshReady()');
    linea(almacen, '91', 'synchronized JSONArray loadingIds(){return new JSONArray(downloading);}');
    linea(almacen, '92', 'synchronized JSONArray failedIds(){return new JSONArray(failed);}');
  });
  it('windows tiene las tres listas en el mismo orden de nombres', () => {
    linea(registro, '240', 'public List<long> ReadyIds()');
    linea(registro, '241', 'public List<long> LoadingIds()');
    linea(registro, '242', 'public List<long> FailedIds()');
    linea(despachoCs, '523', '_state.MediaReady = _media.ReadyIds();');
    linea(despachoCs, '524', '_state.MediaLoading = _media.LoadingIds();');
    linea(despachoCs, '525', '_state.MediaFailed = _media.FailedIds();');
    linea(estadoCs, '36', 'public List<long> MediaReady { get; set; } = new();');
    linea(estadoCs, '37', 'public List<long> MediaLoading { get; set; } = new();');
    linea(estadoCs, '38', 'public List<long> MediaFailed { get; set; } = new();');
  });
  it('el snapshot web emite las tres, no solo la primera', () => {
    expect(mapa).toContain('mediaReady: this.images().readyIds(), mediaLoading: this.images().loadingIds(), mediaFailed: this.images().failedIds()');
    expect(estado).toContain('mediaReady?: number[]; mediaLoading?: number[]; mediaFailed?: number[];');
    expect(contrato).toContain('mediaReady?: number[]; mediaLoading?:number[]; mediaFailed?:number[]');
  });
  it('el almacén web tiene los cuatro conjuntos de su homologa java', () => {
    for (const nombre of ['ready', 'ordered', 'failed', 'watching']) expect(imagenes, nombre).toContain(`private readonly ${nombre} = new Set<number>();`);
    expect(imagenes).toContain('lastBytes');
    expect(imagenes).toContain('private readonly idle = new Map<number, number>();');
  });
});

describe('el reintento: sin parámetros del visitante y con su recuento', () => {
  it('android despacha la clave y cuenta lo que reanudó', () => {
    linea(puente, '846', 'case "media.retry":requireAccount();JSONArray failedMedia=media.failedIds();');
    // Dos callbacks vacíos: la respuesta no espera ningún byte, y el recuento es lo que vuelve a la pantalla.
    linea(puente, '846', 'media.load(mediaId,ignored->{},ignored->{});retriedMedia++;');
    linea(puente, '846', 'schedule();a.ok(retriedMedia);break;');
  });
  it('windows hace lo mismo en dos líneas', () => {
    linea(despachoCs, '117', 'if (method == "media.retry") return _media.RetryFailed();');
    linea(registro, '244', 'public int RetryFailed()');
    linea(registro, '248', 'foreach (var id in failed) _ = RetryAsync(id);');
    linea(registro, '249', 'return failed.Count;');
    // Lo que vuelve a caer se queda en la lista: es lo que permite reintentar otra vez.
    linea(registro, '255', 'El fallo ya se refleja en FailedIds');
  });
  it('el nombre está en la agenda del rpc y en su despacho', () => {
    expect(listaRpc).toContain('media.retry');
    expect(despacho).toContain("case 'media.retry': return session.webOperation(method, params);");
    // La agenda la cierra hoy la ronda DI, así que el nombre se busca dentro del literal, no pegado al cierre.
    expect(despacho.match(/const WEB_METHODS = \[[\s\S]*?\] as const;/)?.[0]).toContain("'media.retry',");
  });
  it('el brazo vive en las operaciones y no lee una sola clave del cuerpo', () => {
    const inicio = brazos.indexOf("case 'media.retry':");
    expect(inicio).toBeGreaterThan(-1);
    const cuerpo = brazos.slice(inicio, indiceDe(brazos, "case 'chat.transfer.check':", inicio, 'cierre'));
    expect(cuerpo).toContain('return context.retryMedia();');
    expect(cuerpo.includes('params.')).toBe(false);
    // Sin la capacidad de la sesión no hay respuesta: un visitante no puede fabricarse descargas.
    expect(cuerpo).toContain("if (!context.retryMedia) invalid('Este cliente no tiene descargas que reintentar.');");
  });
  it('la capacidad de reanudar la pone la sesión, porque la lista es suya', () => {
    expect(mapa).toContain('retryMedia: () => { const retried = this.images().retry(); this.pushState(); return retried; },');
    expect(brazos).toContain('retryMedia?(): number;');
    expect(imagenes).toContain('retry(): number {');
    expect(imagenes).toContain('const reanudada = this.docInfo(id) ? this.prepare(id) : this.read(id);');
  });
  it('android reanuda con las dos órdenes que ya tenía, no con una nueva', () => {
    linea(puente, '841', 'case "media.load":requireAccount();media.load(p.getInt("id")');
    linea(puente, '846', 'media.load(mediaId,ignored->{},ignored->{});');
    // El par de caminos web es el mismo: documento por `prepare` (`tdlib.ts:2232`), foto por `read` (`web-images.ts:83`).
    expect(mapa).toContain('if (store.docInfo(id)) await store.prepare(id); else await this.readWebImage(id);');
    expect(imagenes).toContain('const reanudada = this.docInfo(id) ? this.prepare(id) : this.read(id);');
  });
});

describe('entrar y salir de cada lista, línea por línea', () => {
  it('lo que ya está listo limpia el fallo', () => linea(almacen, '96', 'if(ready.containsKey(id)){failed.remove(id);success.accept(true);return;}'));
  it('lo que no cabe en su techo es un fallo', () => linea(almacen, '97', 'if(size>limit){failed.add(id);'));
  it('una orden repetida no vuelve a bajar el archivo', () => linea(almacen, '100', 'if(!downloading.add(id)){failed.remove(id);'));
  it('la orden limpia el fallo antes de viajar', () => linea(almacen, '104', 'failed.remove(id);lastProgress.remove(id);'));
  it('un aviso de descarga puede llegar con la marca retrasada', () => linea(almacen, '67', 'file.local.isDownloadingCompleted||(size>0&&file.local.downloadedSize>=size'));
  it('una transferencia activa no es un fallo', () => linea(almacen, '70', 'if(file.local.isDownloadingActive){downloading.add(file.id);failed.remove(file.id);}'));
  it('una ruta que no es del almacén sí lo es', () => {
    linea(almacen, '72', 'if(!path.isAbsolute()){ready.remove(file.id);if(downloading.remove(file.id))failed.add(file.id);return;}');
    linea(almacen, '80', 'else{ready.remove(file.id);if(downloading.remove(file.id))failed.add(file.id);}');
  });
  it('y lo que llega a disco sale de las tres listas de espera', () => linea(almacen, '78', 'downloading.remove(file.id);watching.remove(file.id);failed.remove(file.id);'));
  it('el registro caducado se lleva todo', () => {
    expect(linea(almacen, '58', 'while(known.size()>4000)')).toContain('downloading.remove(id);watching.remove(id);failed.remove(id);lastProgress.remove(id);');
    expect(imagenes).toContain('this.ordered.delete(oldest); this.watching.delete(oldest); this.lastBytes.delete(oldest); this.idle.delete(oldest);');
  });
  it('la web reproduce las mismas cinco salidas', () => {
    for (const aguja of [
      'this.ready.add(id); this.failed.delete(id); this.ordered.delete(id);',  // `:96` y `:78`
      'if (size > ceiling) { this.discard(id); throw new TelegramGatewayError(413,',  // `:97`
      'if (this.ordered.has(id)) return false;',  // `:100`
      'catch (error) { this.discard(id); throw error; }',  // `:105`
      'this.ordered.delete(id);\n    if (!this.hasAuthorization(id)) return;\n    this.failed.add(id);',  // `:72`, `:80`
    ]) expect(imagenes, aguja.slice(0, 40)).toContain(aguja);
  });
});

describe('la vigilancia del estancamiento, con sus dos cifras', () => {
  it('el puente mira cada ocho segundos', () => linea(almacen, '126', '},8000);'));
  it('y da tres ventanas antes de dar el archivo por perdido', () => linea(almacen, '121', 'if(next<3){watching.remove(id);watchStall(id,next,failure);return;}'));
  it('el avance real reinicia la cuenta', () => linea(almacen, '119', 'if(downloaded>lastProgress.getOrDefault(id,-1L)){lastProgress.put(id,downloaded);next=0;}'));
  it('lo que ya no está en vuelo o ya llegó deja de vigilarse', () => linea(almacen, '116', 'if(!downloading.contains(id)||ready.containsKey(id)){watching.remove(id);'));
  it('el tercero saca el archivo de las descargas y lo apunta', () => linea(almacen, '122', 'downloading.remove(id);watching.remove(id);failed.add(id);lastProgress.remove(id);'));
  it('la web tiene las dos constantes y su temporizador', () => {
    expect(imagenes).toContain('const STALL_WINDOW = 8_000;');
    expect(imagenes).toContain('const STALL_CHECKS = 3;');
    expect(imagenes).toContain('const timer = setTimeout(() => { void this.watchStep(id); }, STALL_WINDOW);');
    expect(imagenes).toContain('timer.unref?.();');
    expect(imagenes).toContain('if (quiet < STALL_CHECKS) { this.watch(id); return; }');
  });
  it('la caída de la vigilancia pide su propio repintado, porque nadie la esperó', () => {
    expect(imagenes).toContain('this.changed?.();');
    expect(mapa).toContain('new WebImageStore(this.dir, query => this.invoke(query), () => this.scheduleFilePush())');
  });
});

describe('la interfaz pinta las tres listas', () => {
  it('la tarjeta distingue en vuelo de caído', () => {
    expect(tarjeta).toContain('const downloading=!!state.mediaLoading?.includes(loadId)||!!state.mediaLoading?.includes(media.id);');
    expect(tarjeta).toContain('const nativeFailed=!ready&&!!state.mediaFailed?.includes(loadId);');
  });
  it('el anuncio patrocinado también', () => {
    expect(patrocinado).toContain('state.mediaLoading?.includes(ad.media.id)');
    expect(patrocinado).toContain('state.mediaFailed?.includes(ad.media.id)');
  });
  it('el diagnóstico cuenta las tres y su botón dice cuántos reanudó', () => {
    expect(ajustes).toContain('const mediaReady=state.mediaReady?.length||0,mediaLoading=state.mediaLoading?.length||0,mediaFailed=state.mediaFailed?.length||0;');
    expect(ajustes.split("run<number>('media.retry')").length - 1).toBe(2);
    expect(ajustes).toContain('disabled={!native||mediaFailed===0}');
  });
  it('windows la declara disponible y la web no la negocia por otro transporte', () => {
    linea(rows('./desktopScope.ts'), '39', "'media.retry'");
    expect(navegador.includes("'media.retry'")).toBe(false);
    expect(borde.includes("'media.retry'")).toBe(false);
  });
});

describe('la ronda no inventa nada', () => {
  it('android declaró la clave antes de que existiera el brazo', () => expect(politica).toContain('"media.retry"'));
  it('el almacén sigue hablando con los dos métodos de siempre', () => {
    const nombres = [...imagenes.matchAll(/_:\s*'([A-Za-z0-9]+)'/g)].map(match => match[1]);
    expect([...new Set(nombres)].sort()).toEqual(['downloadFile', 'getFile']);
  });
  it('las dos funciones de dispositivo siguen sin brazo web', () => {
    for (const nombre of ['media.play', 'media.open']) {
      expect(listaRpc, nombre).not.toContain(nombre);
      expect(ajustes.includes(`run('media.play')`)).toBe(false);
    }
  });
  it('la agenda web y el borde siguen anclados a la misma cifra', () => {
    // DJ cerró la lista en 319 con las once de los bots administrados; DL sumó las dos del aviso de error
    // (`NativeBridge.java:690-691`) y la salida del tema (`:622`); DN sumó la ubicación en directo (`:861`); DP sumó
    // la familia de Mini Apps (`:512-515` y `:5587`). La DR abrió los cuatro de la puerta de edad (`:499-506`).
    expect(listaRpc.length).toBe(357);
    expect(new Set(listaRpc).size).toBe(listaRpc.length);
    expect(Number(/const TG_METODOS = (\d+)/.exec(borde)?.[1])).toBe(listaRpc.length);
  });
  it('la frase del estancamiento de android no se finge como respuesta web', () => {
    // En Android el `media.load` contestaba con ese texto (`NativeBridge.java:841`); la web lleva el estado en la
    // lista, así que el brazo no devuelve un aviso que nadie pidió.
    expect(brazos).not.toContain('Telegram no completó la descarga.');
    expect(imagenes).not.toContain('Telegram no completó la descarga.');
  });
});
