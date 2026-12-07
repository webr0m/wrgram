import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Ronda DI: la cola de descargas, de `DownloadsPolicy.java` al navegador.
 *
 * **Qué faltaba.** Los dos paneles de la pantalla existen desde hace rondas (`DownloadsPanels.tsx`), los diez nombres
 * están declarados en el puente de Android (`BridgePolicy.java:20` y `:37`) y Windows despacha siete de ellos
 * (`TelegramService.cs:467-473`), pero en la web ninguno tenía brazo: `web-operations.ts` caía en
 * `«downloads.queue» no tiene integración web` y la sección entera estaba apartada de Ajustes con la guarda
 * `!hostOnly` (`SettingsPage.tsx:241`). Tampoco estaba `downloads.status` en `WEB_METHODS`: sus cuatro cifras viven en
 * la sesión de Telegram —`TdSession.java:65-67`, llenas por `:313`— y no en el `SharedPreferences` de Android, así que
 * dejarlo en la lista del host era un error de bulto.
 *
 * **Qué se prueba aquí.** Que las diez ramas del puente caen sobre su línea; que los tres topes, las cinco negativas y
 * los diez campos del nivel son los mismos números y las mismas frases en `web-downloads.ts`; que el brazo no lee del
 * visitante ni el tamaño de página ni un camino de disco; que la fila de la cola se arma con los cuatro hechos de
 * `DownloadsPolicy.entry` (`:128-152`) en su orden; que la pausa y las cifras salen del almacén de la sesión y no de
 * una respuesta inventada; y que ninguna función de dispositivo se finge. Las tres divergencias —el archivo se pregunta
 * con `getFile` en vez de leer una caché, las reglas por red viven en un JSON del directorio de la sesión y `media.*`
 * sigue sin existir— están escritas en el módulo, no escondidas.
 */

const rows = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const text = (path: string) => rows(path).join('\n');
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const csDir = '../../desktop/src/WRGram.Desktop/';
const politica = rows(`${javaDir}DownloadsPolicy.java`);
const puente = rows(`${javaDir}NativeBridge.java`);
const sesion = rows(`${javaDir}TdSession.java`);
const permitido = text(`${javaDir}BridgePolicy.java`);
const espejoCs = rows(`${csDir}DesktopParity.cs`);
const servicioCs = rows(`${csDir}TelegramService.cs`);
const politicaWeb = text('../../api/src/telegram/web-downloads.ts');
const brazos = text('../../api/src/telegram/web-operations.ts');
const despacho = text('../../api/src/telegram/rpc.ts');
const mapa = text('../../api/src/telegram/tdlib.ts');
const ajustes = text('./SettingsPage.tsx');
const paneles = text('./DownloadsPanels.tsx');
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
const NOMBRES = ['downloads.status', 'downloads.pause', 'downloads.queue', 'downloads.presets', 'downloads.rules',
  'downloads.rules.set', 'downloads.item.pause', 'downloads.item.cancel', 'downloads.item.remove', 'downloads.item.add'];
/** El cuerpo de un brazo, de su `case` hasta el siguiente, para medirlo sin leer lo de al lado. */
function brazo(nombre: string): string {
  const inicio = brazos.indexOf(`case '${nombre}':`);
  expect(inicio, nombre).toBeGreaterThan(-1);
  const despues = brazos.slice(inicio + 1);
  const siguiente = despues.search(/\n    case '/);
  return siguiente < 0 ? despues : despues.slice(0, siguiente);
}

describe('las diez órdenes salen del puente android, cada una de su línea', () => {
  it.each([
    ['629', 'case "downloads.status":requireAccount();a.ok(session.downloadsStatus());break;'],
    ['630', 'case "downloads.pause":requireAccount();session.toggleDownloads(p.getBoolean("value"),a::ok);break;'],
    ['631', 'case "downloads.queue":downloadsQueue(p,a);break;'],
    ['632', 'case "downloads.item.pause":requireAccount();downloadsItem(p,a);break;'],
    ['633', 'case "downloads.item.cancel":requireAccount();perform(new TdApi.CancelDownloadFile'],
    ['634', 'case "downloads.item.remove":requireAccount();perform(new TdApi.RemoveFileFromDownloads'],
    ['635', 'case "downloads.item.add":downloadsItemAdd(p,a);break;'],
    ['636', 'case "downloads.presets":requireAccount();perform(new TdApi.GetAutoDownloadSettingsPresets()'],
    ['637', 'case "downloads.rules":requireAccount();a.ok(object("networks",DownloadsPolicy.storedRules'],
    ['638', 'case "downloads.rules.set":downloadsRuleSet(p,a);break;'],
  ])('la rama %s despacha su clave', (at, aguja) => {
    linea(puente, at, aguja);
  });
  it('los diez nombres están en las dos listas de permitidos', () => {
    linea(permitido.split('\n'), '20', '"downloads.status","downloads.pause"');
    linea(permitido.split('\n'), '37', '"downloads.queue","downloads.item.pause"');
    for (const nombre of NOMBRES) expect(permitido).toContain(`"${nombre}"`);
  });
});

describe('la política, medida en su línea java', () => {
  it('los tres topes son tres números y no los fija quien visita', () => {
    expect(linea(politica, '12', 'MAX_QUERY=')).toContain('128');
    expect(linea(politica, '13', 'MAX_OFFSET=')).toContain('512');
    expect(linea(politica, '14', 'MAX_LIMIT=')).toContain('50');
  });
  it('la búsqueda y el offset se miden y se rechazan con su frase', () => {
    linea(politica, '18', 'if(value==null)return "";');
    linea(politica, '19', 'throw new IllegalArgumentException("Búsqueda de descargas no válida.");');
    linea(politica, '26', 'throw new IllegalArgumentException("Offset de descargas no válido.");');
  });
  it('los dos alcances se excluyen entre sí', () => {
    linea(politica, '30', 'params.optBoolean("active",false)&&!params.optBoolean("completed",false)');
    linea(politica, '31', 'params.optBoolean("completed",false)&&!params.optBoolean("active",false)');
  });
  it('la red admite `none` y la pantalla no lo lista', () => {
    linea(politica, '37', '"wifi|mobile|roaming|other|none"');
    linea(politica, '55', 'case "none":return new TdApi.NetworkTypeNone();');
    linea(politica, '56', 'default:throw new IllegalArgumentException("Elige una red: wifi, mobile, roaming u other.");');
  });
  it('el nivel son cuatro palabras y ninguna otra', () => {
    linea(politica, '45', '"off|low|medium|high"');
    linea(politica, '43', 'throw new IllegalArgumentException("Elige un nivel: off, low, medium o high.");');
  });
  it('el nivel escrito parte del preset de Telegram y `off` lo apaga a ceros', () => {
    linea(politica, '76', 'if(presets==null||presets.medium==null)throw new IllegalArgumentException("Telegram no devolvió los niveles de descarga automática.");');
    linea(politica, '80', 'case "off":source=presets.medium;break;');
    linea(politica, '81', 'source=presets.low!=null?presets.low:presets.medium');
    linea(politica, '86', 'value.isAutoDownloadEnabled=!level.equals("off");');
    linea(politica, '87', 'level.equals("off")?0:source.maxPhotoFileSize');
    linea(politica, '90', 'value.videoUploadBitrate=source.videoUploadBitrate;');
    // Los dos campos que `off` no toca: el bitrate de subida y el ahorro en llamadas.
    linea(politica, '94', 'value.useLessDataForCalls=source.useLessDataForCalls;');
  });
  it('los tres presets llevan su etiqueta española en el orden de la pantalla', () => {
    expect(linea(politica, '69', '"label"')).toContain('Bajo');
    expect(linea(politica, '70', '"label"')).toContain('Medio');
    expect(linea(politica, '71', '"label"')).toContain('Alto');
  });
  it('el nombre lo escribe Telegram y la animación no está en la lista', () => {
    linea(politica, '99', 'if(message==null||message.content==null)return "";');
    linea(politica, '101', 'TdApi.MessageDocument)return ((TdApi.MessageDocument)content).document.fileName;');
    linea(politica, '104', '"Nota de voz.ogg"');
    linea(politica, '107', 'return "";');
    linea(politica, '119', 'TdApi.MessageAnimation)return "animación"');
  });
  it('la fila se decide con cuatro hechos y en este orden', () => {
    linea(politica, '130', 'file.size>0?file.size:file.expectedSize');
    linea(politica, '131', 'file.local.downloadedPrefixSize');
    linea(politica, '135', 'download.completeDate>0)state="completed"');
    linea(politica, '137', 'download.isPaused)state="paused"');
    linea(politica, '138', 'active)state="downloading"');
    linea(politica, '139', 'else state="stopped"');
    linea(politica, '140', 'int progress=size>0?(int)Math.min(100L,Math.round(100.0*downloaded/size))');
    linea(politica, '142', 'String.valueOf(download.fileId)');
    linea(politica, '146', 'message==null?"0":String.valueOf(message.chatId)');
    linea(politica, '149', 'state.equals("downloading")||state.equals("paused")');
    linea(politica, '151', 'state.equals("paused")||state.equals("stopped")');
  });
  it('las reglas guardadas siempre devuelven cuatro redes y lo que no es nivel se lee vacío', () => {
    linea(politica, '166', 'raw==null||raw.isEmpty()?new JSONObject():new JSONObject(raw)');
    linea(politica, '167', 'catch(Exception invalid){stored=new JSONObject();}');
    linea(politica, '169', 'new String[]{"wifi","mobile","roaming","other"}');
    linea(politica, '171', 'level.matches("off|low|medium|high")?level:""');
    linea(politica, '178', 'stored.put(network,level);raw.setLength(0);raw.append(stored.toString())');
  });
});

describe('el módulo web porta esa política sin reinterpretarla', () => {
  it('los tres topes son los mismos números', () => {
    expect(politicaWeb).toContain('export const DOWNLOAD_QUERY_LIMIT = 128;');
    expect(politicaWeb).toContain('export const DOWNLOAD_OFFSET_LIMIT = 512;');
    expect(politicaWeb).toContain('export const DOWNLOAD_PAGE = 50;');
  });
  it('las siete frases de negativa son literalmente las de android', () => {
    const texto = politica.join('\n');
    for (const frase of ['Búsqueda de descargas no válida.', 'Offset de descargas no válido.',
      'Elige una red: wifi, mobile, roaming u other.', 'Elige un nivel: off, low, medium o high.',
      'Telegram no devolvió los niveles de descarga automática.']) {
      expect(texto, frase).toContain(`"${frase}"`);
      expect(politicaWeb, frase).toContain(`'${frase}'`);
    }
    const puenteTxt = puente.join('\n');
    for (const frase of ['No se pudo volver a poner el archivo en cola.', 'No se pudo preparar la regla de descarga.']) {
      expect(puenteTxt, frase).toContain(`"${frase}"`);
      expect(politicaWeb, frase).toContain(`'${frase}'`);
    }
  });
  it('las cuatro redes listadas y las cinco traducidas', () => {
    expect(politicaWeb).toContain("export const DOWNLOAD_NETWORKS = ['wifi', 'mobile', 'roaming', 'other'];");
    for (const tipo of ['networkTypeWiFi', 'networkTypeMobile', 'networkTypeMobileRoaming', 'networkTypeOther', 'networkTypeNone']) {
      expect(politicaWeb, tipo).toContain(`'${tipo}'`);
    }
  });
  it('el nivel escrito copia los techos de Telegram y `off` los pone a cero', () => {
    expect(politicaWeb).toContain("is_auto_download_enabled: !off,");
    expect(politicaWeb).toContain('max_photo_file_size: off ? 0 : whole(source.max_photo_file_size),');
    expect(politicaWeb).toContain('video_upload_bitrate: whole(source.video_upload_bitrate),');
    expect(politicaWeb).toContain('use_less_data_for_calls: source.use_less_data_for_calls === true,');
  });
  it('la clase de la fila es la misma tabla, con la animación', () => {
    for (const [clave, nombre] of [['messageDocument', 'documento'], ['messageVideo', 'vídeo'], ['messageAudio', 'audio'],
      ['messageVoiceNote', 'nota de voz'], ['messagePhoto', 'foto'], ['messageSticker', 'sticker'], ['messageAnimation', 'animación']]) {
      expect(politicaWeb, clave).toContain(`case '${clave}': return '${nombre}'`);
    }
    expect(politicaWeb).toContain("default: return 'archivo';");
  });
  it('el id de archivo es entero de 32 bits, como el cast del puente', () => {
    linea(puente, '4188', 'int fileId=(int)BridgePolicy.id(p,"fileId");');
    linea(puente, '4194', 'long chatId=BridgePolicy.id(p,"chatId"),messageId=BridgePolicy.id(p,"messageId");');
    linea(puente, '4195', 'if(chatId==0||messageId==0){a.fail("No se pudo volver a poner el archivo en cola.");return;}');
    expect(politicaWeb).toContain("if (typeof value !== 'string' || !/^[1-9][0-9]{0,9}$/.test(value) || Number(value) > 2147483647)");
    expect(politicaWeb).toContain("/^[1-9][0-9]{0,19}$/.test(params.chatId)");
  });
});

describe('el brazo no deja que el visitante escriba la consulta', () => {
  it('la búsqueda arma los cinco campos y la página la fija el puente', () => {
    for (const at of ['4172', '4173', '4174', '4175', '4176', '4177']) linea(puente, at, 'search');
    const cuerpo = brazo('downloads.queue');
    expect(cuerpo).toContain("_: 'searchFileDownloads'");
    expect(cuerpo).toContain('query: downloadQuery(params)');
    expect(cuerpo).toContain('only_active: onlyActive(params)');
    expect(cuerpo).toContain('only_completed: onlyCompleted(params)');
    expect(cuerpo).toContain('offset: downloadOffset(params)');
    expect(cuerpo).toContain('limit: DOWNLOAD_PAGE');
    expect(cuerpo).not.toContain('params.limit');
  });
  it('las cuatro escrituras por archivo usan exactamente la orden de android', () => {
    linea(puente, '4190', 'new TdApi.ToggleDownloadIsPaused(fileId,paused)');
    linea(puente, '4196', 'new TdApi.AddFileToDownloads(fileId,chatId,messageId,0)');
    expect(brazo('downloads.item.pause')).toContain("{ _: 'toggleDownloadIsPaused', file_id: fileId, is_paused: boolean(params.value) }");
    expect(brazo('downloads.item.add')).toContain("{ _: 'addFileToDownloads', file_id: fileId, chat_id: source.chatId, message_id: source.messageId, priority: 0 }");
    // `delete_file` en java (`:633`) es `only_if_pending` en el esquema instalado, y Android pasa `false`.
    expect(brazo('downloads.item.cancel')).toContain("{ _: 'cancelDownloadFile', file_id: downloadFileId(params), only_if_pending: false }");
    expect(brazo('downloads.item.remove')).toContain("{ _: 'removeFileFromDownloads', file_id: downloadFileId(params), delete_from_cache: false }");
  });
  it('ninguna lectura web pide un camino ni una función por su nombre', () => {
    for (const nombre of NOMBRES) {
      expect(brazo(nombre), nombre).not.toMatch(/params\.(path|localPath|file|_)\b/);
    }
    expect(politicaWeb).not.toContain('local_file_prefix');
  });
  it('sin almacén de la sesión no hay respuesta: los cinco nombres se niegan', () => {
    const frases = brazos.match(/if \(!context\.downloads\) invalid\('Este cliente no tiene cola de descargas.'\);/g);
    expect(frases?.length).toBe(5);
  });
});

describe('las cuatro cifras las da Telegram y la pausa la recuerda la sesión', () => {
  it('android las guarda en tres campos y las llena con un solo aviso', () => {
    linea(sesion, '65', 'private long downloadsTotal, downloadsDone;');
    linea(sesion, '66', 'private int downloadsCount;');
    linea(sesion, '67', 'private boolean downloadsPaused;');
    linea(sesion, '313', 'TdApi.UpdateFileDownloads status');
    linea(sesion, '628', 'put("paused",downloadsPaused).put("totalCount",downloadsCount)');
  });
  it('la web engancha el aviso a su almacén y no pregunta nunca el estado', () => {
    expect(mapa).toContain("case 'updateFileDownloads': this.downloads().note(update); break;");
    expect(politicaWeb).toContain('this.count = whole(update?.total_count);');
    expect(politicaWeb).toContain("status(): TdValue { return { paused: this.paused, totalCount: this.count, totalSize: this.total, downloadedSize: this.done }; }");
    expect(brazo('downloads.status')).not.toContain('invoke(');
  });
  it('la pausa se recuerda solo si Telegram la acepta', () => {
    linea(sesion, '639', 'perform(new TdApi.ToggleAllDownloadsArePaused(paused),ignored->{downloadsPaused=paused;');
    expect(politicaWeb).toContain("await this.invoke({ _: 'toggleAllDownloadsArePaused', are_paused: value });");
    expect(politicaWeb).toContain('this.paused = value;');
  });
  it('la regla nueva se escribe en Telegram antes de guardarse', () => {
    linea(puente, '4199', 'private void downloadsRuleSet(JSONObject p,Answer a)throws Exception{');
    linea(puente, '4202', 'perform(new TdApi.GetAutoDownloadSettingsPresets(),a,presets->{');
    linea(puente, '4204', 'a.fail("No se pudo preparar la regla de descarga.");return;');
    linea(puente, '4201', 'String network=DownloadsPolicy.network(p),level=DownloadsPolicy.level(p);');
    linea(puente, '4205', 'new TdApi.SetAutoDownloadSettings(value,DownloadsPolicy.networkType(network))');
    linea(puente, '4207', 'DownloadsPolicy.rememberRule(raw,network,level);');
    linea(puente, '4208', 'prefs.edit().putString("downloads.rules."+session.selfId,raw.toString()).apply()');
    expect(brazo('downloads.rules.set')).toContain('context.downloads().setRule(params)');
    expect(politicaWeb).toContain("await this.invoke({ _: 'setAutoDownloadSettings', settings: downloadWrite(params, presets), type: networkType(network) });");
    // Después de escribir en Telegram, y no antes: la lista no puede prometer una regla que el puente no aplicó.
    expect(politicaWeb.indexOf("settings: downloadWrite(params, presets)")).toBeLessThan(politicaWeb.indexOf('rememberRule(await this.read()'));
  });
  it('las reglas viven en el directorio privado de la sesión, no en un archivo compartido', () => {
    expect(politicaWeb).toContain("join(this.dir, 'download-rules.json')");
    expect(politicaWeb).toContain('mode: 0o700');
    expect(politicaWeb).toContain('mode: 0o600');
    expect(mapa).toContain('downloads: () => this.downloads()');
  });
});

describe('Windows lleva su propio registro: la web coincide con android, no con él', () => {
  it('el espejo cuece la cola desde su almacén de medios', () => {
    linea(espejoCs, '1095', 'private Task<object> DownloadsQueueAsync(JsonElement args)');
    linea(espejoCs, '1102', '_downloadTracked.OrderByDescending');
    linea(espejoCs, '1115', 'row.Meta?.Name ?? "Archivo"');
    linea(espejoCs, '1119', 'progress = completed ? 100 : 0');
    linea(espejoCs, '1123', 'chatId = ""');
    linea(espejoCs, '1127', 'canCancel = row.State == "paused"');
  });
  it('android y la web leen la cola de Telegram, con su chat y su progreso de bytes', () => {
    linea(puente, '4178', 'perform(search,a,found->{');
    linea(puente, '4182', 'session.chat(download.message.chatId).title');
    expect(brazo('downloads.queue')).toContain('context.downloads().queue(found)');
    expect(politicaWeb).toContain('chatTitle,');
    expect(politicaWeb).toContain('canCancel: state === \'downloading\',');
  });
  it('el límite lo pone el puente en android y en la web; windows recorta el del visitante', () => {
    linea(espejoCs, '1101', 'Math.Clamp((int)Long(args, "limit", QueuePageSize), 1, 100)');
    linea(politica, '14', 'MAX_LIMIT=50');
    expect(brazo('downloads.queue')).toContain('limit: DOWNLOAD_PAGE');
  });
  it('Windows no tiene las tres reglas por red, y la web no se las copia', () => {
    for (const at of ['467', '468', '469', '470', '471', '472', '473']) linea(servicioCs, at, 'downloads.');
    for (const nombre of ['downloads.presets', 'downloads.rules', 'downloads.rules.set']) {
      expect(text(`${csDir}TelegramService.cs`), nombre).not.toContain(`"${nombre}"`);
    }
  });
});

describe('la pantalla del navegador vuelve a tener cola', () => {
  it('la sección se pinta sin la guarda del host y con sus dos paneles', () => {
    const filas = ajustes.split('\n').filter(row => row.includes('title="Descargas multimedia"'));
    expect(filas).toHaveLength(1);
    // Una sola línea y sin `{!hostOnly&&` delante: la sección entera es también la del navegador.
    expect(filas[0].trimStart().startsWith('<Section icon={<Download/>} title="Descargas multimedia"')).toBe(true);
    expect(filas[0]).toContain('<DownloadsQueue run={run} ready={!!native&&state.ready} web={hostOnly}/><DownloadRules run={run} ready={!!native&&state.ready}/>'); // FU: el lote de transferencias añade `web={hostOnly}` a la cola y una rejilla de techos propia («Hasta 4 GB, con o sin Premium») dentro de la misma sección, que sigue sin guardarse tras `!hostOnly`.
  });
  it('el estado se sigue leyendo por `downloads.status` al abrir la categoría', () => {
    expect(ajustes).toContain("void run<DownloadStatus>('downloads.status').then(value=>value&&setDownloads(value))");
    expect(ajustes).toContain("if(native&&['account','notifications','contacts','storage'].includes(category))refresh()");
  });
  it('los paneles no cambiaron una coma', () => {
    expect(paneles).toContain("run<DownloadQueue>('downloads.queue',{query:search,active:scope==='active',completed:scope==='completed',offset,limit:50})");
    expect(paneles).toContain("'downloads.item.add',{fileId:item.fileId,chatId:item.chatId,messageId:item.messageId}");
  });
});

describe('la ronda no inventa nada', () => {
  it('los diez nombres están en la agenda del rpc y los diez despachan', () => {
    for (const nombre of NOMBRES) {
      expect(new RegExp(`case '${nombre.replace(/\./g, '\\.')}': return session\\.webOperation\\(method, params\\);`).test(despacho), nombre).toBe(true);
    }
    expect(despacho.split('\n').filter(row => row.trim().startsWith("case 'downloads.")).length).toBe(10);
  });
  it('ninguno se esconde en la lista del host', () => {
    const host = despacho.match(/const HOST_ONLY_METHODS = \[[^\]]*\]/)?.[0] ?? '';
    for (const nombre of NOMBRES) expect(host, nombre).not.toContain(nombre);
    expect(host.match(/'[a-z.]+'/g)?.length).toBe(5); // EH se llevó `notifications.status`: su retrato ya no vive en el almacén de Android.
  });
  it('la agenda, el borde y el conteo del worker siguen anclados', () => {
    for (const nombre of NOMBRES) expect(listaRpc, nombre).toContain(nombre);
    expect(new Set(listaRpc).size).toBe(listaRpc.length);
    expect(Number(/const TG_METODOS = (\d+)/.exec(borde)?.[1])).toBe(listaRpc.length);
  });
  it('ninguna función nueva de TDLib: las ocho ya las mandaba android', () => {
    const texto = `${puente.join('\n')}\n${sesion.join('\n')}`;
    for (const [web, enJava] of [['searchFileDownloads', 'TdApi.SearchFileDownloads'], ['toggleDownloadIsPaused', 'TdApi.ToggleDownloadIsPaused'],
      ['cancelDownloadFile', 'TdApi.CancelDownloadFile'], ['removeFileFromDownloads', 'TdApi.RemoveFileFromDownloads'],
      ['addFileToDownloads', 'TdApi.AddFileToDownloads'], ['getAutoDownloadSettingsPresets', 'TdApi.GetAutoDownloadSettingsPresets'],
      ['setAutoDownloadSettings', 'TdApi.SetAutoDownloadSettings'], ['toggleAllDownloadsArePaused', 'TdApi.ToggleAllDownloadsArePaused']]) {
      expect(brazos + politicaWeb, web).toContain(`'${web}'`);
      expect(texto, enJava).toContain(enJava);
    }
  });
  it('el archivo se pide con `getFile` porque la web no tiene la caché de la sesión', () => {
    // Android lee su mapa de archivos ya vistos (`cachedFile`, `TdSession.java:631`) y la web pregunta a TDLib, que
    // responde desde su base local sin empezar ninguna descarga. Es la única orden del brazo que el puente no usa.
    linea(sesion, '631', 'TdApi.File cachedFile(int fileId){return files.get(fileId);}');
    expect(politicaWeb).toContain("{ _: 'getFile', file_id: whole(row.file_id) }");
    expect(puente.join('\n')).not.toContain('new TdApi.GetFile(');
  });
  it('no se declara implementada ninguna función de dispositivo', () => {
    for (const nombre of ['downloads.share', 'downloads.open', 'downloads.folder', 'downloads.export']) {
      expect(listaRpc, nombre).not.toContain(nombre);
      expect(brazos, nombre).not.toContain(nombre);
    }
  });
});
