import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { indice as indiceDe } from './agujas';

/**
 * Ronda FD: la ficha de la multimedia de pago baja por fin al gateway.
 *
 * **Qué faltaba.** `NativeSnapshot.java:172-181` escribe `paidMedia` dentro de su `if(!temporary){` con el precio, el
 * candado y la lista de piezas, `MessageContent.tsx:139-146` sabe dibujar las dos suertes y `App.tsx:1183` ofrece el
 * botón de comprar, pero `apps/api/src/telegram/tdlib.ts` nunca escribió la clave y `packages/telegram/src/web-state.ts`
 * no la declaraba: con una sesión real la burbuja se quedaba en la etiqueta «Multimedia de pago» de `:191`, sin tarjeta
 * y sin forma de desbloquear.
 *
 * **Qué se prueba aquí.** Las diez líneas del bloque del puente y sus tres claves, las cuatro suertes de
 * `paidMediaPiece:376-395` y la proyección que prestan, las catorce declaraciones del esquema, el módulo nuevo función
 * por función, la fila que ahora lleva la ficha y la pantalla que ya la pedía. Y las tres cosas que la web no copia del
 * teléfono: la forma de la carta, el criterio del candado y la escalera de tallas.
 */

const texto = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const bytes = (path: string) => readFileSync(new URL(path, import.meta.url)).length;
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const tdlibJava = '../../mobile/android/tdlib/vendor/java/org/drinkless/tdlib/TdApi.java';

const ficha = texto(`${javaDir}NativeSnapshot.java`).split('\n');
const puente = texto(`${javaDir}NativeBridge.java`).split('\n');
const sesion = texto(`${javaDir}TdSession.java`).split('\n');
const almacen = texto(`${javaDir}NativeMediaStore.java`).split('\n');
const esquema = texto(tdlibJava).split('\n');
const modulo = texto('../../api/src/telegram/web-paid.ts').split('\n');
const mapa = texto('../../api/src/telegram/tdlib.ts').split('\n');
const estado = texto('../../../packages/telegram/src/web-state.ts').split('\n');
const multimedia = texto('../../../packages/telegram/src/web-media.ts').split('\n');
const operaciones = texto('../../api/src/telegram/web-operations.ts').split('\n');
const puerta = texto('../../api/src/telegram/rpc.ts').split('\n');
const tarjeta = texto('./MessageContent.tsx').split('\n');
const aplicacion = texto('./App.tsx').split('\n');
const contrato = texto('./contract.ts').split('\n');
const indice = texto('./preview.ts').split('\n');
const pruebas = texto('../../api/src/telegram/web-paid.test.ts');

const linea = (filas: string[], at: number, aguja: string) => {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  expect(fila, `el renglón ${at} dejó de decir: ${aguja}`).toContain(aguja);
  return fila!;
};
const tramo = (filas: string[], desde: number, hasta: number) => filas.slice(desde - 1, hasta).join('\n');
const numero = (n: number) => n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');

describe('la ficha, escrita donde la escribe el puente', () => {
  it('el bloque vive dentro de su guarda de temporalidad', () => {
    linea(ficha, 170, 'if(!temporary){');
    linea(ficha, 172, 'if(message.content instanceof TdApi.MessagePaidMedia){');
    linea(ficha, 173, 'TdApi.MessagePaidMedia paid=(TdApi.MessagePaidMedia)message.content;');
    expect(tramo(ficha, 172, 181).trimStart().startsWith('if(message.content instanceof TdApi.MessagePaidMedia){')).toBe(true);
  });

  it('las tres claves que escribe, en la línea que las escribe', () => {
    linea(ficha, 180, 'data.put("paidMedia",new JSONObject().put("starCount",paid.starCount).put("locked",locked).put("media",pieces));');
    expect(tramo(ficha, 172, 181).match(/\.put\("/g)?.length).toBe(5);
  });

  it('el candado arranca con la lista y la pieza nula se descarta', () => {
    linea(ficha, 174, 'JSONArray pieces=new JSONArray();boolean locked=paid.media==null||paid.media.length==0;');
    linea(ficha, 175, 'if(paid.media!=null)for(TdApi.PaidMedia piece:paid.media){');
    linea(ficha, 176, 'if(piece==null)continue;');
  });

  it('romper al proyectar una pieza no rompe el mensaje', () => {
    linea(ficha, 177, 'try{JSONObject row=paidMediaPiece(piece);if(row!=null)pieces.put(row);}catch(Exception ignored){pieces.put(new JSONObject().put("kind","unsupported"));}');
  });

  it('el candado lo quitan la foto y el vídeo, y solo esas dos', () => {
    linea(ficha, 178, 'if(piece instanceof TdApi.PaidMediaPhoto||piece instanceof TdApi.PaidMediaVideo)locked=false;');
    expect(tramo(ficha, 174, 179).match(/locked=false/g)?.length).toBe(1);
  });

  it('sus dos vecinos también esperan la guarda: la factura antes y el regalo después', () => {
    linea(ficha, 171, 'data.put("invoice"');
    expect(linea(ficha, 182, 'data.put("gift",item);').trimStart().startsWith('if(message.content instanceof TdApi.MessageGift)')).toBe(true);
  });
});

describe('la pieza, tal como la arma el puente', () => {
  it('la foto y el vídeo se montan como un mensaje normal con pie vacío', () => {
    linea(ficha, 376, 'private JSONObject paidMediaPiece(TdApi.PaidMedia piece)throws Exception{');
    linea(ficha, 378, 'content.photo=((TdApi.PaidMediaPhoto)piece).photo;content.caption=new TdApi.FormattedText("",new TdApi.TextEntity[0]);');
    linea(ficha, 379, 'return contentMedia(content);');
    expect(linea(ficha, 382, 'content.video=((TdApi.PaidMediaVideo)piece).video;')).toContain('content.caption=new TdApi.FormattedText("",new TdApi.TextEntity[0]);');
    expect(tramo(ficha, 381, 384)).toContain('return contentMedia(content);');
  });

  it('el anticipo copia las medidas que tiene y calla las que no', () => {
    linea(ficha, 385, 'if(piece instanceof TdApi.PaidMediaPreview){');
    linea(ficha, 387, 'JSONObject item=new JSONObject().put("kind","preview");');
    linea(ficha, 388, 'if(view.width>0)item.put("width",view.width);');
    linea(ficha, 389, 'if(view.height>0)item.put("height",view.height);');
    linea(ficha, 390, 'if(view.duration>0)item.put("duration",view.duration);');
    linea(modulo, 69, "...(Number(piece.width) > 0 ? { width: Number(piece.width) } : {})");
    expect(tramo(ficha, 388, 390).match(/>0/g)?.length).toBe(3);
  });

  it('una miniatura de anticipo demasiado grande no viaja', () => {
    linea(ficha, 391, 'view.minithumbnail.data.length<=16384');
    expect(linea(ficha, 391, '"data:image/jpeg;base64,"').trim().startsWith('if(view.minithumbnail!=null')).toBe(true);
    expect(linea(ficha, 392, 'return item;')).toBeTruthy();
  });

  it('lo que TDLib no conoce es una pieza no compatible', () => {
    linea(ficha, 394, 'return new JSONObject().put("kind","unsupported");');
    expect(tramo(modulo, 55, 76).match(/kind: 'unsupported'/g)?.length).toBe(2);
  });

  it('la proyección prestada devuelve nula cuando no hay nada que pintar', () => {
    linea(ficha, 396, 'JSONObject contentMedia(TdApi.MessageContent content)throws Exception{');
    expect(tramo(ficha, 396, 405)).toContain('return null;');
    linea(ficha, 401, 'String mime=mediaMime(value.mimeType,value.fileName);return preview(media.register(value.video,mime,"video",value.fileName),value.thumbnail,value.minithumbnail);');
  });

  it('el archivo registrado sale con sus siete claves', () => {
    linea(almacen, 59, '.put("id",file.id).put("ready",ready.containsKey(file.id)).put("mime",mime).put("kind",kind).put("name",name==null?"":name)');
    expect(linea(almacen, 59, '.put("size",Math.max(file.size,file.expectedSize))')).toContain('.put("downloadLimit",downloadLimit(file.id))');
  });
});

describe('el esquema de las cuatro suertes', () => {
  it('la clase del mensaje, su precio en long y su lista', () => {
    linea(esquema, 48655, 'public static class MessagePaidMedia extends MessageContent {');
    linea(esquema, 48659, 'public long starCount;');
    linea(esquema, 48663, 'public PaidMedia[] media;');
    linea(esquema, 48667, 'public FormattedText caption;');
  });

  it('el renglón que decide si el pie va encima del medio, que ningún lado copia', () => {
    linea(esquema, 48671, 'public boolean showCaptionAboveMedia;');
    expect(tramo(ficha, 172, 181)).not.toContain('showCaptionAboveMedia');
    expect(modulo.join('\n')).not.toContain('showCaptionAboveMedia');
    expect(tramo(estado, 100, 129)).not.toContain('showCaptionAboveMedia');
  });

  it('el anticipo trae medidas, duración y una miniatura que puede no venir', () => {
    linea(esquema, 60926, 'The media is hidden until the invoice is paid.');
    linea(esquema, 60928, 'public static class PaidMediaPreview extends PaidMedia {');
    linea(esquema, 60942, 'Media minithumbnail; may be null.');
    linea(esquema, 60944, '@Nullable public Minithumbnail minithumbnail;');
  });

  it('la foto pagada anuncia además el vídeo de una live photo, que el puente ignora', () => {
    linea(esquema, 60984, 'public static class PaidMediaPhoto extends PaidMedia {');
    linea(esquema, 60992, '@Nullable public Video video;');
    expect(tramo(ficha, 377, 380)).not.toContain('((TdApi.PaidMediaPhoto)piece).video');
    expect(linea(modulo, 60, "messagePhotoMedia({ content: { _: 'messagePhoto', photo: piece.photo } })")).not.toContain('video');
  });

  it('el vídeo pagado trae portada y arranque, que tampoco se copian', () => {
    linea(esquema, 61028, 'public static class PaidMediaVideo extends PaidMedia {');
    linea(esquema, 61036, '@Nullable public Photo cover;');
    linea(esquema, 61040, 'public int startTimestamp;');
    expect(tramo(ficha, 381, 384)).not.toContain('cover');
  });

  it('la cuarta suerte es la pieza que Telegram no describe', () => {
    linea(esquema, 61078, 'public static class PaidMediaUnsupported extends PaidMedia {');
    linea(modulo, 75, "return { kind: 'unsupported' };");
  });
});

describe('el módulo nuevo', () => {
  it('solo existe ficha si el contenido es multimedia de pago', () => {
    linea(modulo, 83, "export function paidMediaInfo(content: TdValue | undefined): WebPaidMedia | undefined {");
    linea(modulo, 84, "if (content?._ !== 'messagePaidMedia') return undefined;");
    expect(tramo(modulo, 83, 100).match(/return undefined/g)?.length).toBe(1);
  });

  it('la lista entra solo cuando TDLib la trae como array', () => {
    linea(modulo, 85, "const list: TdValue[] | undefined = Array.isArray(content.media) ? content.media : undefined;");
    expect(linea(modulo, 89, "const locked = !list?.some(piece => piece && piece._ !== 'paidMediaPreview');").startsWith('  ')).toBe(true);
  });

  it('la foto y el vídeo prestan la proyección de la fila', () => {
    linea(modulo, 56, "if (piece._ === 'paidMediaPhoto' || piece._ === 'paidMediaVideo') {");
    linea(modulo, 58, "if (photo ? !piece.photo : !piece.video) return { kind: 'unsupported' };");
    linea(modulo, 60, "? messagePhotoMedia({ content: { _: 'messagePhoto', photo: piece.photo } })");
    linea(modulo, 61, ": messageVideoMedia({ content: { _: 'messageVideo', video: piece.video } });");
  });

  it('una pieza sin nada que pintar se cae, pero la miniatura viaja dos veces', () => {
    linea(modulo, 62, 'if (!media) return undefined;');
    linea(modulo, 63, "return { kind: photo ? 'photo' : 'video', media, ...(media.minithumbnail ? { minithumbnail: media.minithumbnail } : {}) };");
    expect(tramo(modulo, 65, 74).match(/minithumbnail/g)?.length).toBe(2);
  });

  it('el bucle espeja las dos salidas del puente', () => {
    linea(modulo, 91, 'if (!piece) continue;');
    linea(modulo, 93, 'const fila = paidPiece(piece);');
    linea(modulo, 94, 'if (fila) media.push(fila);');
    linea(modulo, 95, '} catch {');
    linea(modulo, 96, "media.push({ kind: 'unsupported' });");
    expect(tramo(modulo, 90, 98).match(/pieces\.put|media\.push/g)?.length).toBe(2);
  });

  it('la ficha sale con las tres claves del puente', () => {
    linea(modulo, 99, 'return { starCount: Number(content.star_count) || 0, locked, media };');
    linea(modulo, 52, 'export interface WebPaidMedia { starCount: number; locked: boolean; media: WebPaidPiece[] }');
    linea(modulo, 43, "  kind: 'photo' | 'video' | 'preview' | 'unsupported';");
  });

  it('el módulo no guarda nada entre llamadas ni pregunta a Telegram', () => {
    expect(modulo.filter(fila => /^let |^var |^const CACHE|globalThis/.test(fila))).toEqual([]);
    expect(modulo.join('\n')).not.toContain('fetch(');
    expect(modulo.join('\n')).not.toContain('sendRequest');
    expect(modulo.join('\n')).not.toContain('invoke(');
  });
});

describe('la fila y la pantalla', () => {
  it('tdlib lee la ficha y la vuelca dentro del bolso web', () => {
    expect(linea(mapa, 21, "import { paidMediaInfo } from './web-paid';")).toContain("import { albumIdOf } from './web-album';");
    linea(mapa, 314, 'const paid = temporal ? undefined : paidMediaInfo(message.content);');
    const emision = linea(mapa, 345, '...(paid ? { paidMedia: paid } : {})');
    expect(emision).toContain('web: temporal ? {} :');
    expect(emision).toContain('...(album ? { albumId: album } : {})');
  });

  it('la etiqueta del catálogo ya existía y es la misma que la de la sesión', () => {
    linea(mapa, 191, "case 'messagePaidMedia': return shown('Multimedia de pago', content.caption);");
    linea(sesion, 1405, 'if (message.content instanceof TdApi.MessagePaidMedia) return "Multimedia de pago";');
    expect(linea(sesion, 1402, 'if (formatted != null && formatted.text != null && !formatted.text.isBlank()) return formatted.text;')).toBeTruthy();
    expect(tramo(ficha, 503, 513)).toContain('MessagePaidMedia');
  });

  it('la carta declara las dos interfaces y la clave del mensaje', () => {
    linea(contrato, 87, "export interface PaidMediaPiece { kind:'photo'|'video'|'preview'|'unsupported'; media?:Media;");
    linea(contrato, 88, 'export interface PaidMediaInfo { starCount:number; locked:boolean; media:PaidMediaPiece[] }');
    linea(contrato, 89, 'export interface Message { paidMedia?:PaidMediaInfo }');
  });

  it('la tarjeta pinta las dos suertes, con su franja de miniaturas', () => {
    linea(tarjeta, 139, 'function PaidMediaCard({message,payStars}:{message:Message;payStars():void}){');
    linea(tarjeta, 141, 'if(paid.locked)return <section className="paid-media-card is-locked">');
    expect(linea(tarjeta, 142, 'Stars por desbloquear')).toContain('Desbloquear por {paid.starCount} ⭐');
    linea(tarjeta, 143, 'paid-media-previews');
    expect(linea(tarjeta, 152, 'message.paidMedia&&<PaidMediaCard message={message} payStars={payStars}/>').startsWith('  return <>{message.poll')).toBe(true);
  });

  it('el botón de compra sale de la misma clave, y su brazo ya existía', () => {
    linea(aplicacion, 1183, 'props.canBePaid&&message.paidMedia?.locked&&<MenuItem icon={<LockKeyhole/>} label={`Desbloquear por ${message.paidMedia.starCount} ⭐`}');
    expect(linea(aplicacion, 413, "run<StarsPayment>('payments.stars.prepare',{id:message.id})")).toContain('startStarsPayment');
    linea(puerta, 519, "case 'payments.stars.prepare': return session.webOperation(method, params);");
    expect(linea(operaciones, 2836, "case 'payments.stars.prepare': {")).toBeTruthy();
  });

  it('el índice simulado dejaba la clave vacía desde la ronda AM', () => {
    linea(indice, 455, 'paidMedia: undefined,');
    expect(tramo(indice, 446, 458)).toContain('forward:');
  });

  it('la fila copia el bolso entero, sin campo nuevo en `messageRow`', () => {
    linea(estado, 129, 'paidMedia?: { starCount: number; locked: boolean; media:');
    expect(tramo(estado, 235, 242)).toContain('...message.web');
    expect(tramo(estado, 235, 242)).not.toContain('paidMedia');
  });
});

describe('lo que la web no copia del teléfono', () => {
  it('el candado se sostiene mientras todas las piezas sean anticipo', () => {
    // `NativeSnapshot.java:174` mide la longitud de la lista; el puente llama «compra hecha» a otra cosa.
    linea(puente, 2973, 'if(paid.media!=null)for(TdApi.PaidMedia piece:paid.media)if(piece!=null&&!(piece instanceof TdApi.PaidMediaPreview))return true;');
    expect(tramo(puente, 2970, 2974)).toContain('starsPurchaseDone');
    expect(linea(modulo, 89, "const locked = !list?.some(piece => piece && piece._ !== 'paidMediaPreview');")).toContain('paidMediaPreview');
  });

  it('la forma es la de la carta, no el objeto plano del puente', () => {
    expect(tramo(modulo, 55, 76)).toContain("kind: photo ? 'photo' : 'video', media,");
    expect(tramo(ficha, 376, 395)).not.toContain('"photo"');
    expect(linea(multimedia, 220, 'return {')).toBeTruthy();
    expect(tramo(modulo, 42, 49)).toContain('media?: WebMedia;');
  });

  it('la escalera de tallas es la de la fila, sin el tope de 1280 del puente', () => {
    expect(linea(ficha, 398, 'size.width>0&&size.width<=1280')).toBeTruthy();
    expect(tramo(multimedia, 214, 230)).not.toContain('1280');
    expect(tramo(multimedia, 214, 230)).toContain('const variants = sizes.map(variantOf);');
    expect(tramo(multimedia, 310, 314)).toContain('mediaMime(video?.mime_type, video?.file_name)');
  });

  it('la fila temporal se queda sin ficha, que es el bloque que la escribe', () => {
    expect(linea(mapa, 314, 'const paid = temporal ? undefined : paidMediaInfo(message.content);')).toContain('temporal ? undefined');
    expect(tramo(modulo, 83, 100)).not.toContain('temporal');
    expect(tramo(ficha, 170, 171)).toContain('if(!temporary){');
  });

  it('el hueco del array no abre la tarjeta web, aunque el puente lo cuente', () => {
    expect(linea(modulo, 89, "piece => piece && piece._ !== 'paidMediaPreview'")).toContain('piece &&');
    expect(linea(ficha, 174, 'paid.media.length==0')).toBeTruthy();
  });
});

describe('ronda FD · las fichas', () => {
  it('los renglones y bytes que viajan al gateway', () => {
    // Los renglones se cuentan sobre el texto normalizado; los bytes, sobre el archivo tal como sube el zip.
    const medidas: [string, string, string[], number, number][] = [
      ['web-paid.ts', '../../api/src/telegram/web-paid.ts', modulo, 100, 6421],
      // FF cambió el nombre de la foto con tallas (`web-media.ts:223`) y re-ancló esta aguja con su nota.
      ['web-paid.test.ts', '../../api/src/telegram/web-paid.test.ts', pruebas.split('\n'), 179, 10429],
      ['tdlib.ts', '../../api/src/telegram/tdlib.ts', mapa, 2393, 155757], // FR: la FR publica los huecos en el fotograma y oye el aviso: 888 bytes y ni un renglón. FS: el fix ajeno de tópicos y acceso reescribe tres renglones del mapa sin abrir uno y le suma trece bytes. FT: el trabajo ajeno del premium oye `updateOption` y `updateUser` y escribe 829 bytes encima del mapa sin abrir renglón.
      ['web-state.ts', '../../../packages/telegram/src/web-state.ts', estado, 326, 27305],
    ];
    for (const [nombre, ruta, filas, renglones, peso] of medidas) {
      expect(filas.length - 1, nombre).toBe(renglones);
      expect(bytes(ruta), `${nombre} en bytes`).toBe(peso);
    }
    expect(numero(6421)).toBe('6.421');
    expect(numero(151580)).toBe('151.580');
    expect(numero(27014)).toBe('27.014');
    // El brazo del cobro no se tocó en la ronda: sigue en su renglón de siempre. // FJ: el archivo creció por detrás, con la lista de temas del foro.
    expect(operaciones.length - 1, 'web-operations.ts').toBe(5528); // la FK escribe la guarda del foro por debajo, la FL las dos proyecciones de Premium y la FM las cuatro del regalo. La FO baja los dos brazos del estado emoji y de la comunidad por debajo de `giftCodeCreator`: 82 renglones y 5.260 bytes. FP: los dos brazos caben en los renglones que ya ocupaban y sus dos ayudantes bajan de `communityStatsDto`: 46 renglones y 3.919 bytes. FQ: el canje pregunta dentro de la ficha y su brazo baja dieciocho renglones nuevos (1.696 bytes) por debajo de la última aguja citada.
    expect(bytes('../../api/src/telegram/web-operations.ts'), 'web-operations.ts en bytes').toBe(372717); // FL: la FK añade la guarda del foro y la FL 2.742 bytes de Premium; la FM suma 3.931 del regalo y la búsqueda. La FN delega los dos brazos de alcances en `web-scopes.ts`: 239 bytes más y ni un renglón movido. La FO baja los dos brazos del estado emoji y de la comunidad por debajo de `giftCodeCreator`: 82 renglones y 5.260 bytes. FP: lo mismo en bytes. FQ: el canje pregunta dentro de la ficha y su brazo baja dieciocho renglones nuevos (1.696 bytes) por debajo de la última aguja citada.FT: el trabajo ajeno de transferencias escribe 240 bytes encima del despacho sin abrir renglón.
  });

  it('las dos claves de la fila que FD dejó pendientes ya bajan', () => {
    const interfaz = tramo(estado, 100, 130);
    const emision = linea(mapa, 345, '...(paid ? { paidMedia: paid } : {})');
    // La FE las bajó: `gift` e `invoice` viajan con la fila y están declaradas en `WebMessage`.
    for (const clave of ['gift', 'invoice']) {
      expect(emision, `${clave} ya se proyecta en la fila web`).toContain(`...(${clave} ? { ${clave} } : {})`);
      expect(interfaz, `${clave} ya se declara en WebMessage`).toContain(`${clave}?:`);
    }
    expect(linea(estado, 129, 'gift?:')).toContain('NativeSnapshot.java:182');
    expect(linea(estado, 129, 'invoice?:')).toContain('NativeSnapshot.java:171');
    // Las cinco que ya bajaban cuando se escribió esta ficha, con sus cinco renglones de `tdlib.ts`.
    for (const aguja of ['...(thread ? { thread } : {})', '...(forward ? { forward } : {})', '...(preview ? { preview } : {})', '...(album ? { albumId: album } : {})', '...(paid ? { paidMedia: paid } : {})']) {
      expect(emision, `la fila dejó de volcar ${aguja}`).toContain(aguja);
    }
    expect(linea(estado, 129, 'paidMedia?: { starCount: number; locked: boolean; media:')).toContain('NativeSnapshot.java:172-181');
    expect(tramo(ficha, 170, 182)).toContain('data.put("paidMedia"');
  });

  it('la prueba de módulo existe y cubre las cuatro suertes de pieza', () => {
    expect(pruebas).toContain("describe('la ficha, con sus tres claves'");
    expect(pruebas).toContain("describe('la foto y el vídeo, que piden prestada la proyección de la fila'");
    expect(pruebas).toContain("describe('el anticipo y lo no compatible'");
    expect(pruebas).toContain("describe('la fila que ve la pantalla'");
    expect(pruebas).toContain("const ficha = (media: unknown, star = 40) => paidMediaInfo({ _: 'messagePaidMedia', star_count: star, media })!");
  });
});

describe('ronda FD · lo que quedó escrito', () => {
  const validacion = texto('../../../docs/validation.md');
  const capas = texto('../../../docs/web-tdlib.md');
  const plan = texto('../../../docs/superpowers/plans/2026-11-25-web-parity.md');
  const cuenta = (fuente: string, aguja: string) => fuente.split(aguja).length - 1;
  const viaje = validacion.slice(indiceDe(validacion, '### Despliegue de la ronda FD'), indiceDe(validacion, '### Despliegue de la ronda FC', 0, 'cierre'));
  const ronda = validacion.slice(indiceDe(validacion, '### Ronda FD web'), indiceDe(validacion, '### Despliegue de la ronda FD', 0, 'cierre'));

  it('la ronda está escrita donde se lee', () => {
    expect(cuenta(validacion, '### Ronda FD web ·'), 'la ficha de la ronda').toBe(1);
    expect(validacion).toContain('### Ronda FD web · la ficha de la multimedia de pago, bajada al gateway · 28 de noviembre de 2026');
    // Las rondas suben y los despliegues bajan: FD va detrás de FC y delante de su viaje.
    expect(validacion.indexOf('### Ronda FC web')).toBeLessThan(validacion.indexOf('### Ronda FD web'));
    expect(validacion.indexOf('### Ronda FD web')).toBeLessThan(validacion.indexOf('### Despliegue de la ronda FD'));
    expect(validacion.indexOf('### Despliegue de la ronda FD')).toBeLessThan(validacion.indexOf('### Despliegue de la ronda FC'));
    expect(capas).toContain('Antes de FE, el bloque más reciente sube al gateway la ficha de la multimedia de pago (ronda FD):');
    expect(capas).toContain('Antes de FD, el bloque más reciente sube al gateway la chapa del álbum (ronda FC):');
    expect(capas).toContain('De las tres claves que FC dejó pendientes baja `paidMedia`');
    expect(plan).toContain('## Ampliación hasta la ronda VIII');
    expect(plan).toContain('EZ, FA, FB, FC, FD, FE, FF, GG, HH, II, III, IV, V, VI) añadieron bloques enteros');
    expect(plan).toContain('FD baja al gateway la ficha de la multimedia de pago');
  });

  it('la ficha de la ronda mide lo que había antes de tocarlo', () => {
    for (const aguja of ['**179** renglones, **10.362** bytes', 'las diez líneas del bloque `:172-181`', '**16384** bytes', 'una franja con las miniaturas', 'la misma etiqueta de `TdSession.java:1405`']) {
      expect(ronda, `la ficha olvidó ${aguja}`).toContain(aguja);
    }
    for (const medida of ['**100** renglones, **6.421** bytes', '`paidPiece:55-76`', '`paidMediaInfo:83-100`', 'tope de **1280**', '`paidMediaPiece:376-395`']) {
      expect(ronda, `la ficha dejó de medir ${medida}`).toContain(medida);
    }
    expect(ronda).toContain('la quinta de las seis claves que dejó la ronda EZ');
    expect(ronda).toContain('Nada contra una cuenta real');
    expect(ronda).toContain('las cuatro guardas de `MessageMediaEdit.java:81-91`');
  });

  it('la ficha del viaje mide los tres archivos que subieron', () => {
    expect(cuenta(validacion, '### Despliegue de la ronda FD ·'), 'la ficha del viaje').toBe(1);
    const bloques: [string, string, number, number, number, number?][] = [
      ['apps/api/src/telegram/web-paid.ts', '../../api/src/telegram/web-paid.ts', 100, 6_421, 6_421],
      ['apps/api/src/telegram/tdlib.ts', '../../api/src/telegram/tdlib.ts', 2362, 149_443, 149_133, 155_757], // FR: el aviso oído y su publicación escriben encima de `:652`, `:1434` y `:2113`: 888 bytes y ni un renglón. FS: el fix ajeno suma trece bytes al mapa sin abrirle renglón. FT: el trabajo ajeno del premium oye `updateOption` y `updateUser` y escribe 829 bytes encima del mapa sin abrir renglón.
      ['packages/telegram/src/web-state.ts', '../../../packages/telegram/src/web-state.ts', 326, 26_302, 25_770, 27_305],
    ];
    for (const [nombre, ruta, renglones, peso, antes, raiz] of bloques) {
      const i = viaje.indexOf(nombre);
      expect(i, `${nombre} nombrado en la ficha del viaje`).toBeGreaterThan(-1);
      const tramoNombre = viaje.slice(i, indiceDe(viaje, '—', i, 'cierre'));
      expect(tramoNombre, `${nombre} medido en renglones`).toContain(`**${numero(renglones)}**`);
      expect(tramoNombre, `${nombre} medido en bytes`).toContain(`**${numero(peso)}**`);
      expect(tramoNombre, `${nombre} con su SHA-256`).toMatch(/`[0-9a-f]{64}`/);
      expect(viaje, `${nombre} medido del lado del servidor`).toContain(`**${renglones}/${peso}**`);
      expect(texto(ruta).split('\n').length - 1, `${nombre} conserva sus renglones`).toBeGreaterThanOrEqual(renglones);
      expect(bytes(ruta), `${nombre} pesa ${raiz ? 'lo que mide el árbol después de FE' : 'lo que subió'}`).toBe(raiz ?? peso);
      if (antes !== peso) {
        // El estado que dejó FC, medido en el servidor antes del viaje, y el crecimiento de FD encima.
        expect(viaje, `${nombre} con su estado anterior`).toContain(`**${numero(antes)}**`);
        expect(peso, `${nombre} creció sobre lo que midió FC`).toBeGreaterThan(antes);
      }
    }
    expect(viaje).toContain('web-paid.ts` **no existía**');
    expect(viaje).toContain('**5.141** renglones y **339.971** bytes');
  });

  it('la ficha del viaje dice lo que subió, lo que no y cómo se midió', () => {
    expect(viaje).toContain('{"files":63,"differences":[]}');
    expect(viaje).toContain('{"files":63,"differences":["apps/api/src/telegram/tdlib.ts","apps/api/src/telegram/web-paid.ts","packages/telegram/src/web-state.ts"]}');
    expect(viaje).toContain('pre-deploy-FD-20261128-080448.zip');
    expect(viaje).toContain('**659.590**');
    expect(viaje).toContain('055a5f812dac047e07db9d7469471070c366dc541621a2ae6216cde67a967780');
    expect(viaje).toContain('1845681c465fff0476a469cd7c6943068c103b4e637376b70b40303ce468f51b');
    expect(viaje).toContain('75cb3ebcc6c38d93618af7c0e60f7891039cdd58261434991b8c9b5e0af30386');
    expect(viaje).toContain('88834bac550fc8d300d5368b78c2a46801077547fdcd0e9bd66a9fbb7d68dddc');
    // La única corrección del viaje fue una frase del comentario: el bloque caía en otra etiqueta.
    expect(viaje).toContain('un retrabajo, de comentario y no de código');
    expect(viaje).toContain('**6.376**');
    expect(viaje).toContain('ae5a2f6065b1da847b4f16e57db3801eab8badfa648af2701464c37a695c26c1');
    expect(viaje).toContain('**14904** y **17276**');
    expect(viaje).toContain('127.0.0.1:8788');
    expect(viaje).toContain('index-YTcU7r8g.js');
    expect(viaje).toContain('"methods":354');
    expect(viaje).toContain('No hubo nada que publicar');
    expect(viaje).toContain('sin `wrangler`');
  });
});
