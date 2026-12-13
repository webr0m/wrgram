import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Ronda DG: los ocho brazos de `contentMedia`, del oráculo java a la tarjeta.
 *
 * **Qué faltaba.** La ronda DF abrió la tubería de archivos (`media.load`, `/media/:id` en flujo) pero la
 * proyección seguía dando a todo lo que no era foto la clase `file`: el vídeo se descargaba y no se reproducía,
 * la nota de voz no tenía `<audio>` y el `.tgs` se rechazaba en la puerta de las imágenes porque un ZIP no pasa el
 * sniffing de cabeceras. Android decide esas tres cosas en `NativeSnapshot.contentMedia`
 * (`NativeSnapshot.java:396-405`), con `sticker()` (`:446-453`), `animation()` (`:455-459`), `thumbnail()` (`:461`)
 * y los techos de `NativeMediaStore.downloadLimit` (`NativeMediaStore.java:61`).
 *
 * **Qué se prueba aquí.** Que los ocho brazos del oráculo están pinchaos línea a línea y el orden de la proyección
 * web es ese orden; que la tabla de sufijos y los dos techos se leen del puente en vez de copiarse; que el techo
 * viaja con la fila proyectada y no con lo que escribe el visitante; que la lista de chats dice lo que dice
 * `TdSession.text`; y que nada de esto inventa un método nuevo ni finge una función de dispositivo. Como en
 * `rondaDF.test.ts`, los números java se pinchan y los web se buscan por su texto.
 */

const rows = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const text = (path: string) => rows(path).join('\n');
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const ficha = rows(`${javaDir}NativeSnapshot.java`);
const extras = rows(`${javaDir}MessageExtras.java`);
const almacen = rows(`${javaDir}NativeMediaStore.java`);
const sesionJava = rows(`${javaDir}TdSession.java`);
const puente = rows(`${javaDir}NativeBridge.java`);
const politica = text(`${javaDir}BridgePolicy.java`);
const proyeccion = text('../../../packages/telegram/src/web-media.ts');
const imagenes = text('../../api/src/telegram/web-images.ts');
const brazos = text('../../api/src/telegram/web-operations.ts');
const despacho = text('../../api/src/telegram/rpc.ts');
const mapa = text('../../api/src/telegram/tdlib.ts');
const tarjeta = text('./MediaView.tsx');
const visor = text('./DocumentViewer.tsx');
const navegador = text('./web-browser.ts');
const alcance = text('./desktopScope.ts');

/** Leo la línea java que se cita, para que un número suelto no valga como prueba. */
const lineaJava = (fuente: string[], cita: string) => {
  const fila = fuente[Number(cita) - 1];
  if (fila === undefined) throw new Error(`Falta la línea ${cita}`);
  return fila;
};

/** El cuerpo de una función del módulo, desde su firma hasta la llave que la cierra a su nivel de sangrado. */
function cuerpoDe(fuente: string, firma: string): string {
  const inicio = fuente.indexOf(firma);
  if (inicio < 0) throw new Error(`No encuentro la firma ${firma}`);
  const resto = fuente.slice(inicio);
  const fin = resto.indexOf('\n  }');
  return fin < 0 ? resto : resto.slice(0, fin + 4);
}

describe('ronda DG · los brazos del oráculo, en su línea', () => {
  const anclas: Record<string, string> = {
    '396': 'JSONObject contentMedia(TdApi.MessageContent content)',
    '397': 'TdApi.MessageGift',
    '398': 'TdApi.MessagePhoto',
    '399': 'return sticker(((TdApi.MessageSticker)content).sticker)',
    '400': 'return animation(((TdApi.MessageAnimation)content).animation)',
    '401': 'mediaMime(value.mimeType,value.fileName);return preview(media.register(value.video,mime,"video"',
    '402': 'media.register(value.video,"video/mp4","video","Videomensaje")',
    '403': 'return documentMedia(((TdApi.MessageDocument)content).document)',
    '404': 'media.register(value.audio,mime,"audio",value.fileName)',
    '405': 'media.register(value.voice,mediaMime(value.mimeType,"voice.ogg"),"audio","Nota de voz")',
    '429': 'JSONObject documentMedia(TdApi.Document value)',
    '444': 'static String mediaMime(String mime,String name)',
    '445': 'static String mediaKind(String mime,String fallback)',
    '446': 'JSONObject sticker(TdApi.Sticker sticker)',
    '447': 'StickerFormatWebp)return media.register(sticker.sticker,"image/webp","image"',
    '448': 'StickerFormatTgs)return preview(media.register(sticker.sticker,"application/x-tgsticker","sticker"',
    '449': 'if(sticker.format instanceof TdApi.StickerFormatWebm){',
    '451': 'return video.put("animated",true).put("width",sticker.width).put("height",sticker.height)',
    '453': 'if(sticker.thumbnail!=null)return thumbnail(sticker.thumbnail,sticker.emoji)',
    '455': 'JSONObject animation(TdApi.Animation animation)',
    '457': 'mediaKind(mime,"video"),animation.fileName)',
    '458': 'return file.put("animated",true).put("width",animation.width).put("height",animation.height)',
    '459': 'return animation.thumbnail==null?null:thumbnail(animation.thumbnail,"GIF")',
    '461': 'JSONObject thumbnail(TdApi.Thumbnail thumb,String name)',
    '468': 'JSONObject preview(JSONObject file,TdApi.Thumbnail thumb,TdApi.Minithumbnail mini)',
    '166': 'boolean temporary=MessageExtras.temporary(message)',
    '225': 'if(!temporary){JSONObject file=contentMedia(message.content)',
  };
  for (const [cita, aguja] of Object.entries(anclas)) {
    it(`NativeSnapshot.java:${cita}`, () => {
      expect(lineaJava(ficha, cita), `NativeSnapshot.java:${cita}`).toContain(aguja);
    });
  }

  it('el filtro de lo temporal es el de `MessageExtras`, y la web no lo afloja', () => {
    expect(lineaJava(extras, '11'), 'MessageExtras.java:11').toContain('message.selfDestructType != null || message.ephemeralContent != null');
    // La puerta web cubre las dos condiciones del puente y añade `self_destruct_in`, que es más estricta: donde
    // Android no proyecta, la web tampoco.
    expect(proyeccion).toContain("return message.self_destruct_in > 0 || !!message.self_destruct_type || !!message.ephemeral_content;");
    for (const nombre of ['messagePhotoMedia', 'messageDocumentMedia', 'messageStickerMedia', 'messageAnimationMedia',
      'messageVideoMedia', 'messageVideoNoteMedia', 'messageAudioMedia', 'messageVoiceNoteMedia']) {
      expect(proyeccion, nombre).toContain(`if (ephemeral(message) || message.content?._ !== '`);
    }
  });

  it('el regalo se queda fuera y se dice por qué', () => {
    // `NativeSnapshot.java:397` saca el sticker del objeto `TdApi.Gift`; la web proyecta el regalo por su propia
    // tarjeta (`gifts.*`), no como pieza de mensaje, así que `messageMedia` tiene ocho brazos y no nueve.
    expect(proyeccion.split('?? message').length - 1).toBe(7);
    expect(lineaJava(ficha, '397'), 'NativeSnapshot.java:397').toContain('gift==null||gift.sticker==null?null:sticker');
  });
});

describe('ronda DG · la proyección reproduce el orden del puente', () => {
  it('`messageMedia` decide en el orden de `contentMedia`', () => {
    const cuerpo = /export function messageMedia[\s\S]*?\n\}/.exec(proyeccion)?.[0] ?? '';
    const orden = [...cuerpo.matchAll(/message([A-Za-z]+)Media\(message\)/g)].map(match => match[1]);
    expect(orden).toEqual(['Photo', 'Sticker', 'Animation', 'Video', 'VideoNote', 'Document', 'Audio', 'VoiceNote']);
  });

  it('cada brazo cita la línea del puente que lo escribe', () => {
    const citas: Record<string, string> = {
      messageStickerMedia: '399', messageAnimationMedia: '400', messageVideoMedia: '401',
      messageVideoNoteMedia: '402', messageAudioMedia: '404', messageVoiceNoteMedia: '405',
      documentMedia: '429', mediaKind: '445', mediaMime: '444', stickerMedia: '446', withPreview: '468',
    };
    for (const [funcion, cita] of Object.entries(citas)) {
      const inicio = proyeccion.indexOf(`function ${funcion}`);
      expect(inicio, funcion).toBeGreaterThan(-1);
      const entorno = proyeccion.slice(Math.max(0, inicio - 900), inicio);
      expect(entorno, funcion).toContain(`NativeSnapshot.java:${cita}`);
    }
  });

  it('`kind` admite las cinco clases del puente y ninguna más', () => {
    expect(proyeccion).toContain("kind: 'image' | 'video' | 'audio' | 'file' | 'sticker';");
    for (const clase of ["'video'", "'audio'", "'sticker'"]) {
      expect(proyeccion.split(`kind: ${clase},`).length + proyeccion.split(`, ${clase},`).length).toBeGreaterThan(1);
    }
    // `mediaKind` devuelve lo que devuelve `NativeSnapshot.java:445`, con el mismo suelo.
    expect(lineaJava(ficha, '445'), 'NativeSnapshot.java:445').toContain('?mime.startsWith("image/")?"image":mime.startsWith("audio/")?"audio":"video":fallback');
  });

  it('la miniatura sale con su clase, no disfrazada de foto', () => {
    expect(lineaJava(ficha, '461'), 'NativeSnapshot.java:461').toContain('ThumbnailFormatMpeg4?"video/mp4"');
    expect(lineaJava(ficha, '461'), 'NativeSnapshot.java:461').toContain('ThumbnailFormatTgs?');
    expect(proyeccion).toContain("thumbnailFormatMpeg4: 'video/mp4', thumbnailFormatWebm: 'video/webm', thumbnailFormatTgs: TGS_MIME,");
    expect(proyeccion).toContain("function thumbnailKind(mime: string): 'image' | 'video' | 'sticker' {");
    expect(proyeccion).toContain("return mime.startsWith('video/') ? 'video' : mime === TGS_MIME ? 'sticker' : 'image';");
    const formatos = [...lineaJava(ficha, '461').matchAll(/ThumbnailFormat([A-Za-z0-9]+)\?/g)].map(match => match[1].toLowerCase());
    expect(formatos).toHaveLength(7);
    for (const formato of formatos) expect(proyeccion, formato).toContain(`thumbnailFormat${formato[0].toUpperCase()}${formato.slice(1)}`);
  });

  it('el `.webm` y el GIF se anuncian animados, con sus dimensiones, como en `:451` y `:458`', () => {
    expect(proyeccion).toContain("return video ? { ...video, ...size, animated: true } : still;");
    expect(proyeccion).toContain("return media ? { ...media, ...dims, animated: true } : thumbnailMedia(animation?.thumbnail, 'GIF');");
  });
});

describe('ronda DG · la tabla de sufijos se lee del puente', () => {
  /** `NativeSnapshot.java:444`, token a token: cada `endsWith` acumula y cada `return` cierra su fila. */
  function tablaJava(): Map<string, string> {
    const salida = new Map<string, string>();
    let pendientes: string[] = [];
    const fuente = lineaJava(ficha, '444');
    for (const match of fuente.matchAll(/filename\.endsWith\("(\.[a-z0-9]+)"\)|return "([^"]+)";/g)) {
      if (match[1]) { pendientes.push(match[1]); continue; }
      for (const sufijo of pendientes) salida.set(sufijo, match[2]!);
      pendientes = [];
    }
    return salida;
  }
  function tablaWeb(): Map<string, string> {
    const bloque = /const SUFFIX_MIME[^=]*=\s*\[([\s\S]*?)\];/.exec(proyeccion)?.[1] ?? '';
    const salida = new Map<string, string>();
    for (const match of bloque.matchAll(/\['(\.[a-z0-9]+)', '([^']+)'\]/g)) salida.set(match[1], match[2]);
    return salida;
  }

  it('las dos tablas tienen las mismas filas, en el mismo orden', () => {
    const java = tablaJava(), web = tablaWeb();
    expect(java.size).toBeGreaterThanOrEqual(17);
    expect([...web.keys()]).toEqual([...java.keys()]);
    expect([...web.values()]).toEqual([...java.values()]);
  });

  it('el suelo de las dos es el mismo `application/octet-stream`', () => {
    expect(lineaJava(ficha, '444'), 'NativeSnapshot.java:444').toContain('"application/octet-stream"');
    expect(proyeccion).toContain("return supplied.trim() ? supplied : 'application/octet-stream';");
  });
});

describe('ronda DG · los techos salen de la fila proyectada', () => {
  it('Android pone dos megabytes al sticker animado y cuatro gigas al resto', () => {
    expect(lineaJava(almacen, '61'), 'NativeMediaStore.java:61').toContain('"application/x-tgsticker"');
    const tgs = Number(/(\d+)L\*MB/.exec(lineaJava(almacen, '61'))?.[1]);
    const general = Number(/(\d+)L\*MB/.exec(lineaJava(almacen, '29'))?.[1]);
    expect(tgs).toBe(2);
    expect(general).toBe(4096);
    const webTgs = Number(/export const WEB_STICKER_LIMIT = (\d+) \* 1024 \* 1024;/.exec(proyeccion)?.[1]);
    expect(webTgs).toBe(tgs);
    expect(proyeccion).toContain("export const TGS_MIME = 'application/x-tgsticker';");
  });

  it('la web copia el techo de Telegram: cuatro gigas por documento, con la vista todavía en 64 MB', () => {
    const limites = text('../../../packages/telegram/src/file-limits.ts'), vista = text('../../api/src/telegram/web-documents.ts');
    expect(proyeccion).toContain('export const WEB_DOC_LIMIT = TELEGRAM_DOWNLOAD_LIMIT;'); expect(limites).toContain('export const TELEGRAM_DOWNLOAD_LIMIT = 4000 * 1024 * 1024;'); // FU: el lote de transferencias tiró el recorte propio de 64 MB y pincho la descarga al techo de la cuenta, que queda por debajo del `4096L*MB` del puente (`NativeMediaStore.java:29`).
    expect(4_000).toBeLessThan(Number(/TELEGRAM_FILE_LIMIT=(\d+)L\*MB/.exec(lineaJava(almacen, '29'))?.[1] ?? 0));
    expect(/\/\*\*[\s\S]{0,600}?export const WEB_DOC_LIMIT/.exec(proyeccion)?.[0]).toMatch(/streamed with HTTP ranges, without buffering/i);
    expect(vista).toContain('export const DOC_ARCHIVE_LIMIT = 64 * 1024 * 1024;'); // FU: los sesenta y cuatro megas siguen existiendo, pero son el techo de la vista del archivo, no el de la bajada.
  });

  it('el techo viaja con la fila y el gateway lo lee de ahí', () => {
    expect(proyeccion).toContain("downloadLimit: kind === 'image' ? WEB_IMAGE_LIMIT : mime === TGS_MIME ? WEB_STICKER_LIMIT : WEB_DOC_LIMIT,");
    expect(imagenes).toContain('this.docs.set(item.id, { mime: item.mime, name: item.name, limit: documentLimit(item.downloadLimit) });'); expect(imagenes).toContain('return Number.isSafeInteger(limit) && limit > 0 ? Math.min(limit, WEB_DOC_LIMIT) : WEB_DOC_LIMIT;'); // FU: la talla ya no se hereda con un `||` sobre la fila: pasa por `documentLimit`, que recorta al techo de Telegram lo que la proyección anunciara más alto.
    expect(imagenes).toContain('private ceiling(id: number): number { return this.docInfo(id)?.limit ?? WEB_IMAGE_LIMIT; }');
    expect(imagenes.split('const ceiling = this.ceiling(id);').length - 1).toBe(1);
    expect(imagenes).toContain('await this.onDisk(id, info.limit)');
    expect(imagenes.split('this.onDisk(id, this.ceiling(id))').length - 1).toBe(2);
    expect(imagenes).not.toContain('if (size > WEB_DOC_LIMIT)');
  });

  it('el tamaño se mide igual que en el puente, antes de pedir nada', () => {
    expect(lineaJava(almacen, '64'), 'NativeMediaStore.java:64').toContain('Math.max(file.size,file.expectedSize)');
    const MEDIDA = 'Math.max(Number(file.size) || 0, Number(file.expected_size) || 0)';
    // Las tres puertas del archivo (`prepare`, `onDisk`, `load`) comprueban la talla antes de ordenar nada.
    for (const firma of ['async prepare(', 'private async onDisk(', 'private async load(']) {
      expect(cuerpoDe(imagenes, firma), firma).toContain(MEDIDA);
    }
    for (const firma of ['async prepare(', 'private async load(']) {
      const cuerpo = cuerpoDe(imagenes, firma);
      expect(cuerpo.indexOf(MEDIDA), firma).toBeLessThan(cuerpo.indexOf('downloadFile'));
    }
    // `onDisk` es la ruta de la respuesta HTTP: mide y si no está en disco responde «descarga primero», sin bajar.
    const flujo = cuerpoDe(imagenes, 'private async onDisk(');
    expect(flujo).not.toContain('downloadFile');
    expect(flujo).toContain("throw new TelegramGatewayError(503, 'Descarga primero el archivo.')");
    expect(cuerpoDe(imagenes, 'async prepare(')).toContain('if (size > ceiling)');
    expect(cuerpoDe(imagenes, 'private async onDisk(')).toContain('if (size > ceiling)');
    // La foto sigue su propio techo de 8 MB: `load` es la ruta que bufferiza la respuesta.
    expect(cuerpoDe(imagenes, 'private async load(')).toContain('if (size > WEB_IMAGE_LIMIT)');
  });

  it('el registro está acotado con el mismo tope que `NativeMediaStore.register`', () => {
    expect(lineaJava(almacen, '58'), 'NativeMediaStore.java:58').toContain('while(known.size()>4000)');
    expect(imagenes).toContain('while (this.allowed.size > ALLOWED_MAX) {');
    expect(lineaJava(almacen, '56'), 'NativeMediaStore.java:56').toContain('synchronized JSONObject register(TdApi.File original,String mime,String kind,String name)');
  });
});

describe('ronda DG · la puerta de la sesión abre lo que proyectó la vista', () => {
  it('todo lo que no es foto entra por la tubería de archivos', () => {
    expect(imagenes).toContain("if ('kind' in item && item.kind !== 'image') {");
    expect(imagenes.split("if ('kind' in item && item.kind !== 'image') {").length - 1).toBe(1);
    // `read()` sigue siendo la ruta de las imágenes: sniffa la cabecera, y un `.tgs` o un `.pdf` no pasan.
    expect(imagenes).toContain('const mime = imageMime(bytes);');
    expect(imagenes).toContain("if (!mime) throw new TelegramGatewayError(415, 'El archivo no es una imagen compatible.');");
  });

  it('la clase proyectada es la que decide, no el nombre que escribe el visitante', () => {
    expect(imagenes).not.toMatch(/query\.(mime|name)/);
    expect(imagenes).toContain('docInfo(id: number): { mime: string; name: string; limit: number } | undefined');
  });

  it('los brazos existentes son los que sirven los tipos nuevos: ningún método nuevo', () => {
    const lista = (() => {
      const bloque = /export const WEB_METHODS = \[([\s\S]*?)\] as const/.exec(despacho)?.[1] ?? '';
      return [...bloque.matchAll(/'([a-zA-Z.]+)'/g)].map(match => match[1]);
    })();
    for (const nombre of ['video.play', 'audio.play', 'sticker.play', 'media.video', 'media.audio']) {
      expect(lista, nombre).not.toContain(nombre);
      expect(navegador, nombre).not.toContain(`'${nombre}'`);
    }
    // La ronda DG no añadió nombres: los cuatro tipos viajan por `media.load` y `/media/:id`, ya existentes.
    expect(lista).toContain('media.load');
    expect(mapa).toContain('if (store.docInfo(id)) await store.prepare(id); else await this.readWebImage(id);');
    expect(mapa).toContain('if (store.docInfo(id)) { const file = await store.stream(id); return { path: file.path, mime: file.mime, size: file.size }; }');
    expect(brazos).not.toContain("case 'media.video'");
  });

  it('`stickerMedia` con sus tres brazos sirve también lo que ya estaba cableado', () => {
    // Colecciones, teclados de bot, encuestas y regalos pasaban por la misma función: al abrirse los tres
    // formatos, los cuatro flujos reciben su `.tgs` sin tocar ninguna firma.
    expect(brazos.split('stickerMedia(').length - 1).toBeGreaterThanOrEqual(4);
    expect(mapa).toContain("if (media?._ === 'pollMediaSticker') return stickerMedia(media.sticker);");
  });
});

describe('ronda DG · la lista de chats dice lo que dice Android', () => {
  const etiquetas: Record<string, string> = {
    '1392': 'TdApi.MessagePhoto', '1393': 'TdApi.MessageVideo', '1394': 'document.fileName',
    '1395': 'TdApi.MessageAnimation', '1396': 'return "Nota de voz"', '1397': 'sticker.emoji',
    '1409': 'return "Audio"', '1410': 'return "Videomensaje"',
  };
  for (const [cita, aguja] of Object.entries(etiquetas)) {
    it(`TdSession.java:${cita}`, () => {
      expect(lineaJava(sesionJava, cita), `TdSession.java:${cita}`).toContain(aguja);
    });
  }

  it('el puente web lista con el nombre de Android, sin carteles de hueco', () => {
    const cadaBrazo: Record<string, string> = {
      messagePhoto: "case 'messagePhoto': return shown('Foto', content.caption);",
      messageVideo: "case 'messageVideo': return shown('Vídeo', content.caption);",
      messageAnimation: "case 'messageAnimation': return shown('GIF', content.caption);",
      messageAudio: "case 'messageAudio': return shown('Audio', content.caption);",
      messageVoiceNote: "case 'messageVoiceNote': return { text: 'Nota de voz', kind: 'unsupported' };",
      messageVideoNote: "case 'messageVideoNote': return { text: 'Videomensaje', kind: 'unsupported' };",
      messageSticker: "case 'messageSticker': return named('Sticker', content.sticker?.emoji);",
      messageDocument: "case 'messageDocument': return named('Documento', content.document?.file_name, content.caption);", // la aguja viajó con la ronda EY: el documento lee su pie antes que su nombre
    };
    for (const [caso, aguja] of Object.entries(cadaBrazo)) expect(mapa, caso).toContain(aguja);
    expect(mapa).toContain("const text = (typeof caption?.text === 'string' ? caption.text : typeof caption?.text?.text === 'string' ? caption.text.text : '').trim();"); // re-anclada en EY: `FormattedText.text` es la cadena pelada y la forma anidada sigue entrando
    // Las dos frases que se quitaron, escritas como estaban en el `git show` de la ronda anterior.
    expect(mapa).not.toContain('visualización pendiente.');
    expect(mapa).not.toContain('\\n[${label}]');
  });

  it('la promesa que ya no es cierta se borró de las capas de ejecución', () => {
    for (const fuente of [proyeccion, tarjeta, visor, brazos]) {
      expect(fuente.includes('visualización pendiente')).toBe(false);
    }
    expect(visor).toContain("format === 'text' ? 'media.text' : 'media.archive'");
  });
});

describe('ronda DG · la tarjeta reproduce lo que el puente proyecta', () => {
  it('los cuatro tipos piden el archivo antes de pintar', () => {
    expect(tarjeta).toContain("const asksForDownload=native||media.kind==='file'||media.kind==='video'||media.kind==='audio'||media.kind==='sticker';");
    expect(tarjeta.split('asksForDownload').length - 1).toBeGreaterThanOrEqual(8);
  });

  it('cada clase tiene su elemento, y solo el suyo', () => {
    expect(tarjeta).toContain("media.kind==='video'?renderVideo():media.kind==='audio'");
    expect(tarjeta).toContain('<audio key={`${media.id}:${retry}`} src={mediaUrl(media.id)} controls preload="metadata"');
    expect(tarjeta).toContain('return <TgsSticker key={`${media.id}:${retry}`} id={media.id} onError={stickerError} fallback={fallback}/>;');
    expect(tarjeta).toContain("if(media.mime.startsWith('image/'))return <img src={mediaUrl(media.id)} alt={media.name||'Sticker de Telegram'}");
    // Un `.mp4` enviado como documento deja de ir al visor de documentos: la clase manda sobre la extensión.
    expect(tarjeta).toContain("const format=media.kind==='file'?documentFormat(media):undefined;");
  });

  it('la animación reserva su caja con el ancho y el alto que trajo Telegram', () => {
    expect(tarjeta).toContain('const animationFrame=!!media.animated&&!passive;');
    expect(tarjeta).toContain('`${Math.max(.8,Math.min(2.4,media.width/media.height))}`');
    expect(lineaJava(ficha, '451'), 'NativeSnapshot.java:451').toContain('.put("width",sticker.width).put("height",sticker.height)');
    expect(lineaJava(ficha, '458'), 'NativeSnapshot.java:458').toContain('.put("width",animation.width).put("height",animation.height)');
  });

  it('la miniatura animada se pinta sin bajar el original', () => {
    expect(tarjeta).toContain("const thumbnailVideo=!thumbError&&!!thumbReady&&!!thumb?.mime?.startsWith('video/');");
    expect(tarjeta).toContain("const thumbnailSticker=!thumbError&&!!thumbReady&&thumb?.mime==='application/x-tgsticker';");
    expect(tarjeta.split('thumbnailSticker?<TgsSticker id={thumb!.id}').length - 1).toBe(2);
  });
});

describe('ronda DG · nada de dispositivo se finge', () => {
  it('el visor nativo y el `Intent` de Android siguen donde tienen brazo', () => {
    expect(tarjeta).toContain("const nativePlayer=native&&state.platform!=='desktop'&&state.platform!=='web';");
    expect(tarjeta).toContain("{media.kind!=='sticker'&&(nativePlayer||state.platform==='web'||state.platform==='desktop')&&<button type=\"button\" disabled={fileBusy} onClick={()=>void fileAction('media.open',loadId)}");
    expect(tarjeta).toContain("state.platform==='web'||state.platform==='desktop'?'Abrir en una pestaña':'Abrir con…'");
    expect(tarjeta).toContain("(format!=='video'||nativePlayer)");
    expect(alcance).toContain("'media.open'");
    expect(alcance).toContain("methods: ['media.play']");
    for (const nombre of ['media.play', 'media.open']) expect(politica, nombre).toContain(`"${nombre}"`);
    expect(lineaJava(puente, '5204'), 'NativeBridge.java:5204').toContain('private void openDownloadedMedia(int id,Answer answer){');
  });

  // La ronda EO devolvió `media.open` a la web, pero no le devolvió la capacidad de Android: el brazo del
  // navegador no lanza una app del sistema, mueve la pestaña a la ruta de la sesión. `media.play` sigue sin
  // transporte web porque allí el reproductor es el `<video controls>` de la propia tarjeta.
  it('el navegador no aprende a abrir apps del sistema con esta ronda', () => {
    expect(navegador).not.toContain("'media.play'");
    expect(navegador).toContain("'media.open',");
    expect(navegador).toContain("return mediaHrefWithTag('/api/v1/telegram', raw);");
    const rama = (navegador.split("if (method === 'media.open') {")[1] ?? '').split('Función del navegador no disponible')[0];
    expect(rama.length).toBeGreaterThan(0);
    expect(rama).not.toMatch(/params\.(url|path)/);
  });
});
