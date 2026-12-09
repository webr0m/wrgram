import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  SHARE_MAX_ITEMS, SHARE_MAX_TEXT, SHARE_METHODS, SHARE_TTL_MS, shareName, shareParams, sharePayload, shareText, watchShareInbox,
} from './web-share';

/**
 * Ronda EI: el compartir hacia WRGram en el cliente web, de la copia de Android a la bandeja del navegador.
 *
 * **Qué faltaba.** `share.import` tenía nombre y brazo en Android (`NativeBridge.java:887`, cuerpo en `:4774`) y
 * pasaba por alto en la web: el `ACTION_SEND` es una cosa del sistema operativo, así que el método estaba en la
 * lista de los que esperan al aparato. Lo que sí existe en el navegador es su equivalente exacto: el
 * `share_target` de la manifest, que entrega lo compartido como un `POST` multipart al servicio de la pestaña. Con
 * esa entrada y el almacén de subidas que la ronda CM ya tenía (`web-uploads.ts`), el viaje se puede hacer entero.
 *
 * **Qué se prueba aquí.** Primero Android, renglón a renglón: las dos constantes de `ShareInbox.java:16-17`, la
 * norma de las diez piezas de `:24`, el vacío que no abre bandeja de `:25`, el saneado del nombre de `:32-37`, la
 * copia privada de `ShellActivity.java:228-249` con su caducación de `:229-231` y su tope de `UploadPolicy`, las
 * cuatro columnas que se enseñan de `:249`, la entrega sólo con interfaz lista y desbloqueada de `:260-264`, y el
 * brazo del puente con sus seis guardas de `:4774` (incluida la ruta canónica que el visitante no puede escribir).
 * Después el gateway: el nombre en la agenda, su brazo sin una sola llamada a TDLib, el sello de conversación que
 * `send.attachment` exige. Al final el navegador: la manifest que declara el destino, el `sw.js` que recibe el
 * `POST` y lo guarda, `web-share.ts` que convierte la bandeja en el mismo evento que Android inyecta, el puerto que
 * sube las bytes y cambia el asa por el vale, y el panel que ya existía.
 *
 * Las divergencias son contadas, no fingidas: Android copia a un directorio y aquí no hay directorio —las bytes
 * viven en IndexedDB hasta que el puerto las sube al almacén del gateway, y por eso el brazo habla con vales y no
 * con rutas—; el techo de `UploadPolicy` (2 GB / 4 GB) lo sustituye el techo del almacén web, que es más bajo y se
 * impone antes de que el vale exista; el `Toast` de `:255` es un toast de la interfaz; y el búfer de 32768 de `:245`
 * no tiene traducción porque el `fetch` del navegador ya transmite a trozos. La conducta del brazo se criba en
 * `apps/api/src/telegram/web-operations.test.ts`.
 */

const filasDe = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');

const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const bandejaJava = filasDe(`${javaDir}ShareInbox.java`);
const actividad = filasDe(`${javaDir}ShellActivity.java`);
const puente = filasDe(`${javaDir}NativeBridge.java`);
const politica = filasDe(`${javaDir}BridgePolicy.java`);
const techo = filasDe(`${javaDir}UploadPolicy.java`);
const agenda = filasDe('../../api/src/telegram/rpc.ts');
const operaciones = filasDe('../../api/src/telegram/web-operations.ts');
const almacena = filasDe('../../api/src/telegram/web-uploads.ts');
const navegador = filasDe('./web-share.ts');
const borde = filasDe('./httpPort.ts');
const panel = filasDe('./ShareInboxPanel.tsx');
const pantalla = filasDe('./App.tsx');
const puenteLocal = filasDe('./bridge.ts');
const servicio = filasDe('../public/sw.js');
const pagina = filasDe('../index.html');
const worker = filasDe('../../edge/src/index.ts');
const manifest = JSON.parse(readFileSync(new URL('../public/manifest.webmanifest', import.meta.url), 'utf8'));

function linea(filas: string[], at: number, aguja: string): string {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  if (fila === undefined) throw new Error(`Falta la línea ${at}`);
  expect(fila, `línea ${at}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}
const veces = (filas: string[], aguja: string) => filas.filter(fila => fila.includes(aguja)).length;
const cuerpo = (filas: string[], desde: number, hasta: number) => filas.slice(desde - 1, hasta).join('\n');

// Las agujas del modelo android, medidas sobre el árbol.
const anclas: Record<string, string> = {
  'ShareInbox.java:16': 'static final int MAX_ITEMS=10;',
  'ShareInbox.java:17': 'static final int MAX_TEXT=4096;',
  'ShareInbox.java:19': 'static JSONObject payload(String action,String type,String text,List<String> uris)',
  'ShareInbox.java:20': 'if(!SEND.equals(action)&&!SEND_MULTIPLE.equals(action))return null;',
  'ShareInbox.java:21': 'String body=SEND.equals(action)&&text!=null?text.trim():"";',
  'ShareInbox.java:22': 'if(body.length()>MAX_TEXT)body=body.substring(0,MAX_TEXT);',
  'ShareInbox.java:24': 'if(uris!=null)for(String uri:uris){if(uri==null||uri.isBlank())continue;if(items.length()>=MAX_ITEMS)break;items.put(uri);}',
  'ShareInbox.java:25': 'if(body.isEmpty()&&items.length()==0)return null;',
  'ShareInbox.java:28': 'value.put("mime",type==null||type.isBlank()?"*/*":type);',
  'ShareInbox.java:32': 'static String nameOf(String raw){',
  'ShareInbox.java:33': 'String name=raw==null?"archivo":raw.replaceAll("[^\\\\p{L}\\\\p{N}._ -]","_");',
  'ShareInbox.java:34': 'if(name.length()>90)name=name.substring(name.length()-90);',
  'ShareInbox.java:35': 'if(name.isBlank()||name.startsWith("."))name="archivo";',
  'ShellActivity.java:60': 'private String pendingShare;',
  'ShellActivity.java:204': 'private void captureShare(Intent intent){',
  'ShellActivity.java:207': 'if(!ShareInbox.SEND.equals(action)&&!ShareInbox.SEND_MULTIPLE.equals(action))return;',
  'ShellActivity.java:217': 'try{payload=ShareInbox.payload(action,intent.getType(),intent.getStringExtra(Intent.EXTRA_TEXT),uris);}',
  'ShellActivity.java:219': 'stageShare(payload);',
  'ShellActivity.java:224': 'boolean premium=UploadPolicy.premium(session.user(session.selfId));',
  'ShellActivity.java:226': 'if(items==null||items.length()==0){pendingShare=payload.toString();dispatchPendingShare();return;}',
  'ShellActivity.java:228': 'File base=new File(getNoBackupFilesDir(),"share-inbox");',
  'ShellActivity.java:230': 'long cutoff=System.currentTimeMillis()-3600000L;for(File folder:stale)if(folder.isDirectory()&&folder.lastModified()<cutoff)deleteTree(folder);',
  'ShellActivity.java:231': 'File folder=new File(base,UUID.randomUUID().toString());',
  'ShellActivity.java:238': 'try(Cursor cursor=getContentResolver().query(uri,new String[]{OpenableColumns.DISPLAY_NAME}',
  'ShellActivity.java:239': 'name=ShareInbox.nameOf(name);',
  'ShellActivity.java:241': 'if(output.exists())output=new File(folder,(i+1)+"-"+name);',
  'ShellActivity.java:245': 'byte[] buffer=new byte[32768];int count;',
  'ShellActivity.java:246': 'while((count=input.read(buffer))!=-1){size+=count;if(size>UploadPolicy.maxBytes(premium))throw new IllegalArgumentException();stream.write(buffer,0,count);}',
  'ShellActivity.java:249': 'staged.put(new org.json.JSONObject().put("path",output.getPath()).put("name",name).put("size",size).put("mime",mime==null?"application/octet-stream":mime));',
  'ShellActivity.java:251': 'org.json.JSONObject ready=new org.json.JSONObject().put("text",payload.optString("text")).put("items",staged);',
  'ShellActivity.java:254': 'deleteTree(folder);',
  'ShellActivity.java:255': 'runOnUiThread(()->android.widget.Toast.makeText(this,UploadPolicy.tooBig(premium),android.widget.Toast.LENGTH_LONG).show());',
  'ShellActivity.java:261': 'if(pendingShare==null||web==null||!uiReady||!AppLock.isUnlocked())return;',
  'ShellActivity.java:262': 'String payload=pendingShare;pendingShare=null;',
  'ShellActivity.java:263': 'web.evaluateJavascript("window.dispatchEvent(new CustomEvent(\'wrgram:share-in\',{detail:"+payload+"}))",null);',
  'ShellActivity.java:393': 'super.onNewIntent(intent);setIntent(intent);captureThemeLink(intent);captureIntentExtras(intent);captureShare(intent);',
  'BridgePolicy.java:59': 'static long id(JSONObject params,String key)',
  'BridgePolicy.java:61': 'static String text(JSONObject params,String key,int maximum)',
  'UploadPolicy.java:11': 'static final long FREE_MAX_BYTES=2L*1024*1024*1024;',
  'UploadPolicy.java:12': 'static final long PREMIUM_MAX_BYTES=4L*1024*1024*1024;',
  'UploadPolicy.java:20': 'static long maxBytes(boolean premium){return premium?PREMIUM_MAX_BYTES:FREE_MAX_BYTES;}',
  'UploadPolicy.java:22': 'static String tooBig(boolean premium){return premium?TOO_BIG_PREMIUM:TOO_BIG;}',
};
const fuente = (cita: string) => cita.startsWith('ShareInbox') ? bandejaJava
  : cita.startsWith('ShellActivity') ? actividad
    : cita.startsWith('BridgePolicy') ? politica
      : cita.startsWith('UploadPolicy') ? techo : puente;

describe('ronda EI · Android, renglón por renglón', () => {
  it.each(Object.entries(anclas))('%s', (cita, aguja) => {
    linea(fuente(cita), Number(cita.split(':')[1]), aguja);
  });

  it('diez piezas y 4096 de texto, ni una letra más', () => {
    expect(bandejaJava.join('')).toContain('static final int MAX_ITEMS=10;');
    expect(bandejaJava.join('')).toContain('static final int MAX_TEXT=4096;');
    // `:24` corta el bucle al llegar al tope: el undécimo archivo se suelta, no se guarda a medias.
    expect(linea(bandejaJava, 24, 'MAX_ITEMS')).toContain('break');
    expect(linea(bandejaJava, 24, 'MAX_ITEMS')).toContain('uri.isBlank()');
  });

  it('el texto solo lo trae el ACTION_SEND y el título del intent se ignora', () => {
    linea(bandejaJava, 21, 'SEND.equals(action)&&text!=null');
    expect(cuerpo(bandejaJava, 19, 31)).not.toContain('EXTRA_SUBJECT');
    // El `mime` del payload es el del intent, con su comodín cuando el sistema no lo dijo.
    expect(linea(bandejaJava, 28, '"*/*"')).toBeTruthy();
  });

  it('un compartir vacío no abre bandeja', () => {
    linea(bandejaJava, 25, 'return null;');
    // `ShellActivity:218` reproduce la misma guarda sobre el `null` del payload.
    expect(linea(actividad, 218, 'if(payload==null)return;')).toBeTruthy();
  });

  it('el nombre se sana con la misma regla del selector y se recorta por el final', () => {
    expect(linea(bandejaJava, 34, 'name.length()>90')).toContain('name.length()-90');
    expect(linea(bandejaJava, 35, 'startsWith(".")')).toContain('isBlank()');
    expect(bandejaJava.slice(31, 38).join(' ')).toContain('"archivo"');
  });

  it('la copia es del almacén privado de la app, en una carpeta nueva por compartir', () => {
    linea(actividad, 228, 'getNoBackupFilesDir(),"share-inbox"');
    linea(actividad, 231, 'UUID.randomUUID().toString()');
    expect(linea(actividad, 234, 'if(!folder.mkdirs())throw')).toContain('throw new IllegalStateException()');
    // Dos piezas con el mismo nombre no se pisan: la segunda se numera.
    expect(linea(actividad, 241, '"-"+name')).toContain('(i+1)');
  });

  it('la bandeja caduca a la hora y se limpia al escribir, no al arrancar', () => {
    expect(linea(actividad, 230, '3600000L')).toContain('lastModified()<cutoff');
    expect(linea(actividad, 229, 'File[] stale=base.listFiles();')).toBeTruthy();
    expect(veces(actividad, 'deleteTree(folder)')).toBe(2);
  });

  it('el tope de tamaño se mide mientras se copia, no después', () => {
    const copia = linea(actividad, 246, 'UploadPolicy.maxBytes(premium)');
    expect(copia).toContain('size+=count');
    expect(copia).toContain('stream.write(buffer,0,count)');
    expect(linea(techo, 20, 'maxBytes')).toContain('premium?PREMIUM_MAX_BYTES:FREE_MAX_BYTES');
    // Si rebasa, se borra lo copiado y se avisa con la frase del techo.
    expect(linea(actividad, 254, 'deleteTree(folder)')).toBeTruthy();
    expect(linea(actividad, 255, 'UploadPolicy.tooBig(premium)')).toContain('Toast');
  });

  it('a la interfaz le llegan cuatro columnas: ruta, nombre, tamaño y tipo', () => {
    const fila = linea(actividad, 249, '"path",output.getPath()');
    for (const columna of ['"name",name', '"size",size', '"mime"']) expect(fila).toContain(columna);
    expect(fila).toContain('"application/octet-stream"');
    expect(linea(actividad, 251, '"text",payload.optString("text")')).toContain('"items",staged');
  });

  it('lo compartido no se suelta hasta que la interfaz está lista y desbloqueada', () => {
    const guarda = linea(actividad, 261, 'if(pendingShare==null||web==null||!uiReady');
    expect(guarda).toContain('!AppLock.isUnlocked()');
    expect(guarda).toContain('pendingShare==null');
    expect(linea(actividad, 260, 'private void dispatchPendingShare(){')).toBeTruthy();
    // Se vacía la mochila antes de inyectarla: recargar no vuelve a abrir el mismo panel.
    expect(linea(actividad, 262, 'pendingShare=null;')).toBeTruthy();
    expect(linea(actividad, 263, 'wrgram:share-in')).toContain('evaluateJavascript');
    expect(veces(actividad, 'dispatchPendingShare()')).toBe(8);
    expect(linea(actividad, 306, 'if (view==web&&ENTRY.equals(url))')).toContain('dispatchPendingShare()');
  });

  it('el brazo del puente exige cuenta y conversación y no fía nada al visitante', () => {
    linea(puente, 887, 'case "share.import":shareImport(p,a);break;');
    const cuerpoDelBrazo = linea(puente, 4775, 'private void shareImport(JSONObject p,Answer a)');
    expect(cuerpoDelBrazo).toContain('requireAccount();');
    expect(cuerpoDelBrazo).toContain('long chat=BridgePolicy.id(p,"chat");');
    expect(cuerpoDelBrazo).toContain('if(session.chat(chat)==null)throw new IllegalArgumentException("La conversación ya no está disponible.");');
    expect(cuerpoDelBrazo).toContain('values.length()<1||values.length()>ShareInbox.MAX_ITEMS)throw new IllegalArgumentException("Comparte entre 1 y 10 archivos.");');
    // La ruta la pone el sistema: el brazo sólo mueve lo que ya está dentro de `share-inbox`.
    expect(cuerpoDelBrazo).toContain('root=base.getCanonicalPath()+File.separator;');
    expect(cuerpoDelBrazo).toContain('new File(BridgePolicy.text(entry,"path",400))');
    expect(cuerpoDelBrazo).toContain('if(!source.getCanonicalPath().startsWith(root)||!source.isFile())throw new IllegalArgumentException("El archivo compartido ya no está disponible.");');
    expect(cuerpoDelBrazo).toContain('if(mime.isEmpty()||mime.length()>100)throw new IllegalArgumentException("El tipo del archivo compartido no es válido.");');
    expect(cuerpoDelBrazo).toContain('Files.move(source.toPath(),output.toPath());');
  });

  it('el vale sale pegado a su cuenta y a su conversación, y si algo falla se deshace', () => {
    const brazo = linea(puente, 4775, 'private void shareImport(JSONObject p,Answer a)');
    expect(brazo).toContain('item.account=session.selfId;item.chat=chat;moved.add(item);');
    expect(brazo).toContain('for(Attachment item:moved){attachments.values().remove(item);');
    expect(brazo).toContain('"No se pudieron importar los archivos compartidos."');
    // `sendAttachment` comprueba el sello: si la conversación activa ya no es la del vale, no se envía.
    expect(puente.join(' ')).toContain('item.chat!=session.activeChat');
  });
});

describe('ronda EI · el gateway', () => {
  it('el nombre está declarado, despachado y fuera de la lista del host', () => {
    expect(agenda.join('\n')).toContain("'share.import',");
    expect(agenda.join('\n').match(/const HOST_ONLY_METHODS = \[[^\]]*\]/)?.[0]).not.toContain("'share.import'");
    linea(agenda, 382, "case 'share.import': return session.webOperation(method, params);");
    expect(veces(agenda, "case 'share.import':")).toBe(1);
    expect(veces(operaciones, "case 'share.import':")).toBe(1);
  });

  it('ninguna pieza del brazo habla con TDLib: mueve vales del almacén', () => {
    expect(cuerpo(operaciones, 1681, 1713)).not.toContain('invoke(');
    expect(cuerpo(operaciones, 1681, 1713)).not.toContain('send(');
  });

  it('las guardas van en el orden de `shareImport` y con sus mismas frases', () => {
    linea(operaciones, 1688, 'const target = id(params.chat);');
    linea(operaciones, 1689, "invalid('La conversación ya no está disponible.');");
    linea(operaciones, 1690, 'const values = Array.isArray(params.items) ? params.items : [];');
    linea(operaciones, 1691, "invalid('Comparte entre 1 y 10 archivos.');");
    linea(operaciones, 1698, "invalid('El archivo compartido ya no está disponible.');");
    linea(operaciones, 1702, "invalid('El tipo del archivo compartido no es válido.');");
    expect(linea(operaciones, 1690, 'params.items')).toBeTruthy();
    // El tope de piezas es el de Android, contado en el mismo sitio.
    expect(linea(operaciones, 364, 'const SHARE_IMPORT_MAX = 10;')).toBeTruthy();
    expect(bandejaJava.join('')).toContain('MAX_ITEMS=10');
  });

  it('el visitante no trae rutas: sólo vales del almacén del gateway', () => {
    const brazo = cuerpo(operaciones, 1636, 1668);
    expect(brazo).not.toContain('path');
    expect(linea(operaciones, 1696, 'UPLOAD_TOKEN.test(entry.token)')).toBeTruthy();
    expect(linea(operaciones, 1697, 'context.uploads?.().get(token)')).toBeTruthy();
  });

  it('el vale queda sello de su conversación y el retroceso lo suelta', () => {
    expect(linea(operaciones, 1703, 'upload.chat = target;')).toBeTruthy();
    expect(linea(operaciones, 1704, 'moved.push(upload);')).toBeTruthy();
    expect(linea(operaciones, 1710, 'for (const upload of moved) await context.uploads?.().drop(upload.token);')).toBeTruthy();
    expect(linea(almacena, 56, 'chat?: string;')).toBeTruthy();
  });

  it('send.attachment no saca un archivo compartido de su conversación', () => {
    // `:4774` estampa `item.chat` y el envío lo compara con la conversación activa.
    linea(operaciones, 1718, "if (upload.chat && upload.chat !== target) invalid('La conversación cambió. Vuelve a compartir los archivos.');");
    expect(veces(operaciones, 'upload.chat !== target')).toBe(1);
    // El adjunto del panel no lleva sello, así que la guarda no le estorba.
    expect(linea(operaciones, 1718, 'upload.chat &&')).toBeTruthy();
  });

  it('el techo web es el del almacén, no el de `UploadPolicy`', () => {
    expect(linea(almacena, 10, 'export const WEB_UPLOAD_LIMIT = 64 * 1024 * 1024;')).toBeTruthy();
    expect(linea(almacena, 193, 'El archivo supera el límite web de')).toBeTruthy();
    // Diez piezas caben en los doce huecos del almacén; si no cupieran, el desalojo decide.
    expect(linea(almacena, 11, 'const MAX_UPLOADS = 12;')).toBeTruthy();
  });
});

describe('ronda EI · la manifest y el servicio', () => {
  it('la manifest declara el destino del compartir como un POST multipart', () => {
    expect(manifest.share_target.method).toBe('POST');
    expect(manifest.share_target.enctype).toBe('multipart/form-data');
    expect(manifest.share_target.params).toEqual({ title: 'title', text: 'text', url: 'url', files: [{ name: 'files', accept: ['*/*'] }] });
    // La acción es relativa: se queda dentro del alcance del servicio, que es el de la interfaz.
    expect(manifest.share_target.action).toBe('share-target');
    expect(manifest.share_target.action.startsWith('/')).toBe(false);
    expect(manifest.start_url).toBe('./');
    expect(manifest.scope).toBe('./');
  });

  it('la manifest está enlazada y es instalable, que es lo que pide el compartir', () => {
    expect(pagina.join(' ')).toContain('<link rel="manifest" href="./manifest.webmanifest"/>');
    expect(manifest.display).toBe('standalone');
    expect(manifest.icons[0].sizes).toBe('any');
    expect(readFileSync(new URL('../public/brand/wrgram-icon.svg', import.meta.url), 'utf8')).toContain('<svg');
  });

  it('el servicio intercepta solo esa acción y solo por POST', () => {
    linea(servicio, 106, "if (event.request.method !== 'POST') return;");
    linea(servicio, 107, 'if (new URL(event.request.url).href !== SHARE_ACTION) return;');
    linea(servicio, 110, 'event.respondWith(recibir(event.request));');
    linea(servicio, 25, "const SHARE_ACTION = new URL('share-target', APP).href;");
    expect(veces(servicio, "addEventListener('fetch'")).toBe(2);
  });

  it('los nombres de la manifest son los que el servicio lee, y el título no', () => {
    expect(linea(servicio, 133, "form.getAll('files')")).toBeTruthy();
    expect(linea(servicio, 124, "form.get('text')")).toBeTruthy();
    expect(linea(servicio, 125, "form.get('url')")).toBeTruthy();
    // `ShareInbox` no lee `EXTRA_SUBJECT` (`:21`), así que el servicio tampoco lee el título.
    expect(cuerpo(servicio, 122, 129)).not.toContain("get('title')");
    expect(linea(servicio, 127, 'cuerpo.slice(0, SHARE_MAX_TEXT);')).toBeTruthy();
    expect(linea(servicio, 29, 'const SHARE_MAX_TEXT = 4096;')).toBeTruthy();
  });

  it('las mismas diez piezas y el mismo saneado del nombre', () => {
    expect(linea(servicio, 28, 'const SHARE_MAX = 10;')).toBeTruthy();
    expect(linea(servicio, 139, 'if (items.length >= SHARE_MAX) break;')).toBeTruthy();
    // La clase de caracteres que se sana es una sola en las tres capas: `ShareInbox:33`, el servicio y la página.
    const claseDe = (texto: string) => (/\[\^\\*p\{L\}[^"]*?\]/.exec(texto)?.[0] ?? '').replace(/\\/g, '');
    const igual = '[^p{L}p{N}._ -]';
    expect(claseDe(linea(bandejaJava, 33, 'replaceAll'))).toBe(igual);
    expect(claseDe(cuerpo(servicio, 114, 120))).toBe(igual);
    expect(claseDe(cuerpo(navegador, 30, 36))).toBe(igual);
    expect(linea(servicio, 117, 'name.length > 90')).toContain('slice(-90)');
    expect(linea(servicio, 118, "name.startsWith('.')")).toContain("'archivo'");
  });

  it('lo que no cabe en la bandeja del servicio no entra: sin texto y sin archivos, 201 vacío', () => {
    linea(servicio, 136, "if (!text && !files.length) return new Response('', { status: 201 });");
    linea(servicio, 133, "typeof item.size === 'number'");
    linea(servicio, 143, "return new Response('La bandeja del navegador no está disponible.', { status: 500 });");
    expect(linea(servicio, 146, "return new Response('', { status: 201")).toBeTruthy();
  });

  it('la bandeja caduca a la hora y se limpia al guardar, como `ShellActivity:229-231`', () => {
    expect(linea(servicio, 30, 'const SHARE_TTL = 3600000;')).toBeTruthy();
    expect(linea(servicio, 164, 'const cutoff = entry.at - SHARE_TTL;')).toBeTruthy();
    expect(linea(servicio, 169, 'cursor.value.at < cutoff) cursor.delete();')).toBeTruthy();
    expect(linea(servicio, 172, 'store.put(entry, entry.id)')).toBeTruthy();
  });

  it('la bandeja se vacía al entregarla, para que recargar no repita el panel', () => {
    expect(linea(servicio, 188, 'cursor.delete();')).toBeTruthy();
    expect(linea(servicio, 213, 'vaciar().then(entries => port.postMessage({')).toBeTruthy();
    expect(linea(servicio, 217, 'token: `${entry.id}/${item.name}`')).toContain('file: item.file');
    expect(linea(servicio, 219, 'shares: []')).toBeTruthy();
  });

  it('sin ventana abierta se abre la interfaz, que es lo único que el navegador permite', () => {
    expect(linea(servicio, 199, 'String(client.url).startsWith(APP)')).toBeTruthy();
    expect(linea(servicio, 202, 'target.postMessage({ type: SHARE_IN })')).toBeTruthy();
    expect(linea(servicio, 205, 'await self.clients.openWindow(APP)')).toBeTruthy();
    expect(linea(servicio, 26, "const SHARE_IN = 'wrgram:share-in';")).toBeTruthy();
    expect(linea(servicio, 27, "const SHARE_TAKE = 'wrgram:share-take';")).toBeTruthy();
  });
});

describe('ronda EI · la página', () => {
  it('las mismas constantes de Android, escritas una vez', () => {
    expect(SHARE_MAX_ITEMS).toBe(10);
    expect(SHARE_MAX_TEXT).toBe(4096);
    expect(SHARE_TTL_MS).toBe(3600000);
    expect([...SHARE_METHODS]).toEqual(['share.import']);
    expect(linea(navegador, 26, "export const SHARE_IN_EVENT = 'wrgram:share-in';")).toBeTruthy();
    expect(linea(navegador, 27, "const TAKE = 'wrgram:share-take';")).toBeTruthy();
  });

  it('el asa de la bandeja se convierte en el evento que Android inyecta', () => {
    expect(linea(navegador, 108, 'window.dispatchEvent(new CustomEvent(SHARE_IN_EVENT')).toBeTruthy();
    expect(linea(navegador, 111, 'active.postMessage({ type: TAKE }, [channel.port2]);')).toBeTruthy();
    expect(linea(navegador, 114, 'if (event.data?.type === BELL) pedir();')).toBeTruthy();
    expect(linea(navegador, 95, 'export function watchShareInbox(): () => void {')).toBeTruthy();
    // Sin servicio de avisos no hay bandeja que mirar, y eso no es un error: `ShellActivity:261` tampoco avisa.
    expect(typeof watchShareInbox()).toBe('function');
  });

  it('el puerto sube las bytes y cambia el asa por el vale antes de bajar la orden', () => {
    const guard = borde.findIndex(line => line.includes('if (SHARE_METHODS.has(request.method)) {'));
    const upload = borde.findIndex(line => line.includes('request.params = await shareParams(request.params, (m, p) => rpc(request.id, m, p))'));
    expect(guard).toBeGreaterThanOrEqual(0);
    expect(upload).toBeGreaterThan(guard);
    expect(veces(borde, 'SHARE_METHODS.has(request.method)')).toBe(1);
    expect(borde.join('\n')).toContain('shareWatch = watchShareInbox()');
    expect(borde.join('\n')).toContain('pushWatch?.(); shareWatch?.();');
  });

  it('el panel lleva el asa de la web junto a la ruta de Android', () => {
    expect(linea(panel, 9, 'export interface ShareInItem { path?: string; token?: string;')).toBeTruthy();
    expect(linea(panel, 61, 'items:payload.items.map(item=>({path:item.path,token:item.token,mime:item.mime}))')).toBeTruthy();
    // El techo que se le promete al visitante es el de su transporte: 64 MiB del almacén aquí, 2/4 GB de `UploadPolicy` en Android.
    expect(linea(panel, 83, "state.platform==='web'?'64 MB':state.wallet?.premium?'4 GB':'2 GB'")).toBeTruthy();
    expect(veces(panel, "'share.import'")).toBe(1);
    expect(linea(pantalla, 232, "window.addEventListener('wrgram:share-in',onShareIn)")).toBeTruthy();
    expect((pantalla.join('').match(/'wrgram:share-in'/g) ?? []).length).toBe(2);
  });
});

describe('ronda EI · las cuatro capas nombran lo mismo', () => {
  it('«share.import» está en el puente, en la política, en la agenda y en la pantalla', () => {
    expect(puente.join('')).toContain('case "share.import":shareImport(p,a);break;');
    expect(politica.join('')).toContain('"share.import"');
    expect(agenda.join('\n')).toContain("'share.import',");
    expect(panel.join('')).toContain("'share.import'");
    // El timeout largo del selector se sigue aplicando: un compartir copia tantos archivos como el álbum.
    expect(puenteLocal.join('')).toContain("'attachment.pick', 'attachment.album', 'share.import'");
  });

  it('la aguja del worker cuenta el método nuevo', () => {
    const declarada = ((/export const WEB_METHODS = \[([\s\S]*?)\] as const;/.exec(agenda.join('\n'))?.[1] ?? '').match(/'[a-z][a-zA-Z0-9._]*'/g) ?? []).length;
    expect(declarada).toBe(Number(/const TG_METODOS = (\d+)/.exec(worker.join('\n'))?.[1]));
    expect(worker.join('\n')).toContain('const TG_METODOS = 363');
  });
});

// ------------------------------------------------------------------ las reglas puras, cribadas con archivos fingidos

const simular = vi.hoisted(() => ({ subidos: [] as string[], soltados: [] as string[], fallan: [] as string[] }));

vi.mock('./web-attachments', () => ({
  upload: async (file: File, note: boolean) => {
    if (simular.fallan.includes(file.name)) throw new Error('El navegador no leyó el archivo.');
    // Un compartir nunca es videomensaje: `shareImport` (`NativeBridge.java:4774`) construye un adjunto normal.
    if (note) throw new Error('Un archivo compartido no se marca como videomensaje.');
    simular.subidos.push(file.name);
    return { token: `vale-${file.name}`, name: file.name, size: file.size, mime: file.type || 'application/octet-stream', kind: 'document' };
  },
  releaseAttachment: (token: unknown) => { simular.soltados.push(String(token)); },
}));

const pieza = (handle: string, nombre: string, mime = 'text/plain') => ({
  file: new File([`bytes de ${nombre}`], nombre, { type: mime }),
  token: handle, name: nombre, size: 10, mime,
});

beforeEach(() => {
  simular.subidos.length = 0; simular.soltados.length = 0; simular.fallan.length = 0;
});

describe('ronda EI · las reglas de la bandeja web, medidas', () => {
  it('el nombre sale saneado igual que `ShareInbox.nameOf`', () => {
    expect(shareName(null)).toBe('archivo');
    expect(shareName('foto (1).png')).toBe('foto _1_.png');
    expect(shareName('C:\\ruta\\informe.pdf')).toBe('C__ruta_informe.pdf');
    expect(shareName('.bashrc')).toBe('archivo');
    expect(shareName('   ')).toBe('archivo');
    expect(shareName('ñÑ 2026 · documento final.txt')).toBe('ñÑ 2026 _ documento final.txt');
    expect(shareName('a'.repeat(120))).toBe('a'.repeat(90));
  });

  it('el texto se recorta al tope del mensaje, con sus huecos fuera', () => {
    expect(shareText('  hola  ')).toBe('hola');
    expect(shareText(null)).toBe('');
    expect(shareText('x'.repeat(5000))).toHaveLength(SHARE_MAX_TEXT);
  });

  it('el undécimo archivo se suelta y lo que no es archivo no cuenta', () => {
    const payload = sharePayload({ text: '', items: Array.from({ length: 11 }, (_, i) => pieza(`bandeja-cuenta/p${i}.txt`, `p${i}.txt`)) });
    expect(payload?.items).toHaveLength(SHARE_MAX_ITEMS);
    expect(payload?.items.map(item => item.name)).toEqual([
      ...Array.from({ length: 10 }, (_, i) => `p${i}.txt`),
    ]);
    expect(sharePayload({ text: '', items: [{ token: 'sin-archivo', name: 'a.txt', size: 1, mime: 'text/plain' }, { token: '', file: new File(['x'], 'b.txt') }] })).toBeNull();
  });

  it('un compartir de solo texto llega sin piezas, y un payload vacío no llega', () => {
    expect(sharePayload({ text: ' Mira: https://webrom.cc ', items: [] })).toEqual({ text: 'Mira: https://webrom.cc', items: [] });
    expect(sharePayload({ text: '   ', items: [] })).toBeNull();
    expect(sharePayload(null as never)).toBeNull();
    expect(sharePayload({ text: 'hola' })).toEqual({ text: 'hola', items: [] });
  });

  it('el tipo que no dijo el sistema sale con el octeto de Android', () => {
    const payload = sharePayload({ text: '', items: [{ file: new File(['x'], 'bin'), token: 'bandeja-tipo/bin', name: 'bin', size: 1 }] });
    expect(payload?.items).toEqual([{ token: 'bandeja-tipo/bin', name: 'bin', size: 1, mime: 'application/octet-stream' }]);
  });
});

describe('ronda EI · el puerto cambia el asa por el vale', () => {
  it('las bytes suben y sólo viajan el vale, el tipo y la conversación', async () => {
    const payload = sharePayload({ text: '', items: [pieza('bandeja-vale/informe.pdf', 'informe.pdf', 'application/pdf')] })!;
    const rpc = vi.fn(async () => ({ ok: true }));
    const salida = await shareParams(
      { chat: '100', items: [{ ...payload.items[0], path: '/home/persona/informe.pdf' }] },
      rpc,
    );
    expect(salida).toEqual({ chat: '100', items: [{ token: 'vale-informe.pdf', mime: 'application/pdf' }] });
    expect(simular.subidos).toEqual(['informe.pdf']);
    expect(JSON.stringify(salida)).not.toContain('/home/persona');
    expect(rpc).not.toHaveBeenCalled();
  });

  it('el asa se consume: la misma pieza no sube dos veces', async () => {
    const payload = sharePayload({ text: '', items: [pieza('bandeja-unica/unica.txt', 'unica.txt')] })!;
    await shareParams({ chat: '100', items: payload.items }, async () => ({}));
    await expect(shareParams({ chat: '100', items: payload.items }, async () => ({}))).rejects.toThrow('El archivo compartido ya no está disponible.');
    expect(simular.subidos).toEqual(['unica.txt']);
  });

  it('si una pieza no sube, las ya subidas se sueltan en el equipo y en el gateway', async () => {
    const payload = sharePayload({
      text: '',
      items: [pieza('bandeja-uno/uno.bin', 'uno.bin', 'application/octet-stream'), pieza('bandeja-uno/dos.bin', 'dos.bin', 'application/octet-stream')],
    })!;
    simular.fallan.push('dos.bin');
    const rpc = vi.fn(async () => ({}));
    await expect(shareParams({ chat: '100', items: payload.items }, rpc)).rejects.toThrow('El navegador no leyó el archivo.');
    expect(simular.soltados).toEqual(['vale-uno.bin']);
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith('attachment.discard', { token: 'vale-uno.bin' });
    expect(simular.subidos).toEqual(['uno.bin']);
  });

  it('un tipo imposible se rechaza antes de subir nada', async () => {
    const payload = sharePayload({ text: '', items: [pieza('bandeja-mime/m.txt', 'm.txt')] })!;
    const rpc = vi.fn(async () => ({}));
    await expect(shareParams({ chat: '100', items: [{ ...payload.items[0], mime: 'x'.repeat(101) }] }, rpc)).rejects.toThrow('El tipo del archivo compartido no es válido.');
    expect(simular.subidos).toEqual([]);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('un tipo ausente vale tanto como en Android: el de octeto', async () => {
    const payload = sharePayload({ text: '', items: [pieza('bandeja-silencio/s.txt', 's.txt', 'application/octet-stream')] })!;
    const sinMime = { token: payload.items[0].token, name: payload.items[0].name };
    const salida = await shareParams({ chat: '77', items: [sinMime] }, async () => ({}));
    expect(salida).toEqual({ chat: '77', items: [{ token: 'vale-s.txt', mime: 'application/octet-stream' }] });
  });

  it('un panel que no dijo conversación manda el destino vacío, que es lo que el gateway niega', async () => {
    const payload = sharePayload({ text: '', items: [pieza('bandeja-sin-chat/x.txt', 'x.txt')] })!;
    const salida = await shareParams({ items: payload.items }, async () => ({}));
    expect(salida).toEqual({ chat: '', items: [{ token: 'vale-x.txt', mime: 'text/plain' }] });
  });

  it('la bandeja caduca a la hora, como la copia de `ShellActivity:229-231`', async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-11-27T10:00:00Z'));
      const antes = sharePayload({ text: '', items: [pieza('bandeja-hora/antes.txt', 'antes.txt')] })!;
      vi.setSystemTime(new Date('2026-11-27T11:00:01Z'));
      sharePayload({ text: '', items: [pieza('bandeja-hora/despues.txt', 'despues.txt')] });
      await expect(shareParams({ chat: '100', items: antes.items }, async () => ({}))).rejects.toThrow('El archivo compartido ya no está disponible.');
      expect(simular.subidos).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });
});
