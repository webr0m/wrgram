import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Ronda EO: abrir el archivo de la sesión donde cada aparato sabe hacerlo.
 *
 * **Qué faltaba.** `media.open`, la rama `NativeBridge.java:842`, es en Android un `Intent` sobre
 * `openDownloadedMedia:5203-5212`: comprueba que el archivo ya está en el almacenamiento de la cuenta, rechaza lo
 * que no debe lanzarse y deja que el sistema escoja la app. La interfaz compartida lo llamaba solo cuando
 * `nativePlayer` era cierto, así que en la pestaña el botón desaparecía del todo —y con él, la única salida del
 * archivo que no fuera guardarla—. Un navegador no puede lanzar apps del sistema, pero sí puede hacer lo que la
 * persona quiere decir con ese botón: mostrar el archivo donde su visor lo abra. Eso es abrirlo en una pestaña por
 * la misma URL autenticada que ya usan el `<img>`, el `<video>` y el visor de PDF.
 *
 * **Qué se prueba aquí.** En tres piezas. Que el brazo del navegador existe y no abre nada sin comprobar antes que
 * el archivo es de esta sesión (`media.export` hace la misma sonda por la misma razón); que la ruta se arma con un
 * entero validado y no con texto del visitante; y que las dos pantallas que tenían el botón lo ofrecen ahora también
 * en la web, cada una con las palabras de su aparato. Lo que Android hace con una app externa no se copia: se
 * sustituye por el equivalente que existe, y se dice cuál es.
 *
 * **Lo que se queda en Android a propósito.** `media.play` (`:845` → `playDownloadedMedia:5190-5201`) abre el
 * `PlayerActivity` de Media3 sobre el archivo de la sesión. En la web el reproductor es el `<video controls>` de
 * `MediaView.tsx:193`, que ya se sirve del mismo flujo con rangos, así que el verbo no tiene nada que reproducir
 * fuera de él y sigue cortado por `nativePlayer`. El host de Windows sigue sin `media.open`: `desktopScope.ts:107`
 * lo declara pendiente y el botón no se le ofrece.
 */

const rows = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const puente = rows(`${javaDir}NativeBridge.java`);
const politica = rows(`${javaDir}BridgePolicy.java`);
const navegador = rows('./web-browser.ts');
const puerto = rows('./httpPort.ts');
const visor = rows('./MediaView.tsx');
const documento = rows('./DocumentViewer.tsx');
const alcance = rows('./desktopScope.ts');

/** Leo la línea citada, para que un número suelto no valga como prueba. */
function linea(filas: string[], at: number, aguja: string): string {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  if (fila === undefined) throw new Error(`Falta la línea ${at}`);
  expect(fila, `línea ${at}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}

describe('Android abre el archivo con una app del sistema', () => {
  it('el verbo existe y su brazo es un Intent sobre el archivo de la cuenta', () => {
    linea(puente, 842, 'case "media.open":openDownloadedMedia(p.getInt("id"),a);break;');
    linea(puente, 5203, 'private void openDownloadedMedia(int id,Answer answer){');
    linea(puente, 5206, 'File file=media.exportFile(id);');
    linea(puente, 5210, 'FileViewers.open(activity,file,mime)');
  });
  it('rechaza lo protegido, lo que no está bajado y el instalador', () => {
    linea(puente, 5205, 'Telegram protege este archivo.');
    linea(puente, 5207, 'Descarga primero el archivo.');
    linea(puente, 5209, 'application/vnd.android.package-archive');
    linea(puente, 5209, 'Puedes guardar este APK desde el menú del archivo.');
    linea(puente, 5211, 'Android no tiene un visor para este formato. Puedes guardar el archivo.');
  });
  it('el nombre está declarado en la política del puente', () => {
    expect(politica.join('\n')).toContain('"media.open"');
  });
});

describe('la web abre la misma URL autenticada en una pestaña', () => {
  it('es función del navegador: no viaja al miniPC', () => {
    linea(navegador, 6, "'link.open', 'clipboard.copy', 'media.export', 'media.open',");
    linea(puerto, 64, 'if (BROWSER_METHODS.has(request.method))');
  });
  it('abre antes de sondear, porque tras el fetch ya no hay gesto', () => {
    linea(navegador, 94, "if (method === 'media.open') {");
    linea(navegador, 102, "window.open('about:blank', '_blank')");
    linea(navegador, 105, "fetch(url, { credentials: 'same-origin', signal: AbortSignal.timeout(45000), headers: { Range: 'bytes=0-0' } }");
    linea(navegador, 112, 'tab.location.href = url;');
    const brazo = navegador.slice(94, 116);
    const apertura = brazo.findIndex(f => f.includes("window.open('about:blank'"));
    const sonda = brazo.findIndex(f => f.includes('fetch(url'));
    expect(apertura).toBeGreaterThanOrEqual(0);
    expect(sonda).toBeGreaterThanOrEqual(0);
    expect(apertura).toBeLessThan(sonda);
  });
  it('la pestaña bloqueada se dice y la que se abrió se cierra si la sonda falla', () => {
    linea(navegador, 103, 'El navegador bloqueó la pestaña nueva.');
    linea(navegador, 109, 'if (!response.ok) throw new Error(await refused(response));');
    linea(navegador, 114, 'catch (error) { tab.close(); throw error; }');
  });
  it('la ruta la arma un entero validado, nunca una dirección del visitante', () => {
    linea(navegador, 95, 'const url = mediaHref(params.id);');
    linea(navegador, 121, "if (typeof raw !== 'number' || !Number.isInteger(raw) || raw <= 0 || raw > 2147483647) throw new Error('Archivo no válido.');");
    linea(navegador, 122, "return mediaHrefWithTag('/api/v1/telegram', raw);");
    expect(navegador.slice(94, 117).join('\n')).not.toMatch(/params\.(url|path|title)/);
  });
  it('el APK se guarda, no se abre, y la negativa del gateway llega con su frase', () => {
    linea(navegador, 111, "if (type === 'application/vnd.android.package-archive') throw new Error('Puedes guardar este APK desde el menú del archivo.');");
    linea(navegador, 128, "return message || 'No se pudo abrir el archivo de esta sesión.';");
  });
  it('el asa compartida es la misma que usa Guardar', () => {
    linea(navegador, 63, 'const url = mediaHref(params.id);');
    const compartida = navegador.filter(f => f.includes('mediaHref(params.id)')).length;
    expect(compartida).toBe(2);
  });
});

describe('las dos pantallas lo ofrecen con las palabras de su aparato', () => {
  it('la tarjeta del archivo: «Abrir en una pestaña» en la web, «Abrir con…» en el teléfono', () => {
    linea(visor, 214, "media.kind!=='sticker'&&(nativePlayer||state.platform==='web'||state.platform==='desktop')");
    linea(visor, 214, "state.platform==='web'||state.platform==='desktop'?'Abrir en una pestaña':'Abrir con…'");
    linea(visor, 214, "void fileAction('media.open',loadId)");
  });
  it('el protector de Telegram sigue sin ofrecer la salida del archivo', () => {
    linea(visor, 213, 'media.exportable!==false');
    linea(visor, 34, "const nativePlayer=native&&state.platform!=='desktop'&&state.platform!=='web';");
  });
  it('el visor de documentos lo suma a Android sin quitárselo a Windows', () => {
    linea(documento, 34, 'const platform = snapshot().platform;');
    linea(documento, 35, "const opensWithApps = platform === 'android' || platform === 'web' || platform === 'desktop';");
    linea(documento, 69, "platform === 'web' || platform === 'desktop' ? 'Abrir en una pestaña' : 'Abrir con otra app'");
    linea(alcance, 37, "'media.open'");
    linea(alcance, 102, "methods: ['media.play']");
  });
});

describe('lo que sigue siendo del teléfono', () => {
  it('media.play abre el reproductor de Android y en la web reproduce el elemento', () => {
    linea(puente, 845, 'case "media.play":playDownloadedMedia(p,a);break;');
    linea(visor, 33, '`media.play` abre el reproductor nativo de Android');
    linea(visor, 169, "void request('media.play',{id:media.id,title:media.name}).catch(()=>setNativePlayback(true))");
    linea(visor, 193, "if(!nativePlayer||nativePlayback)return <video");
  });
});
