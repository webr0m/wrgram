import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { indice as indiceDe } from './agujas';

/**
 * Ronda FB: la tarjeta del eslabón baja por fin al gateway.
 *
 * **Qué faltaba.** `NativeSnapshot.java:227` escribe la clave `preview` de la fila con sus tres campos y su foto, y
 * `MessageContent.tsx:152` monta sobre ella el `<section className="link-preview">` entero, pero el puente web no la ponía
 * nunca: `contract.ts:84` declaraba la forma desde hacía rondas y `packages/telegram/src/web-state.ts` no tenía la clave,
 * así que la tarjeta solo existía en el índice simulado (`preview.ts:3278`). Y el recorte del título y del resumen
 * —`NativeSnapshot.java:552`— llevaba el punto suspensivo del puente, no el `limit` sin puntos de `tdlib.ts:125`.
 *
 * **Qué se prueba aquí.** La línea del puente leída entera (`:227`, `:167`, `:462-467`, `:469`, `:552`), los tipos y los
 * campos del esquema que la sostienen (`TdApi.java:44987`, `:48417`, `:48425`, `:19596` y los siete `LinkPreviewType*`),
 * las tres guardias del módulo nuevo, la escalera de 640 píxeles, lo que la web no copia del teléfono y las fichas del
 * viaje con sus cuatro archivos medidos del lado del servidor.
 */

const texto = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const bytes = (path: string) => readFileSync(new URL(path, import.meta.url)).length;
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const tdlibJava = '../../mobile/android/tdlib/vendor/java/org/drinkless/tdlib/TdApi.java';

const puente = texto(`${javaDir}NativeSnapshot.java`).split('\n');
const almacen = texto(`${javaDir}NativeMediaStore.java`).split('\n');
const esquema = texto(tdlibJava).split('\n');
const modulo = texto('../../api/src/telegram/web-preview.ts').split('\n');
const mapa = texto('../../api/src/telegram/tdlib.ts').split('\n');
const medios = texto('../../../packages/telegram/src/web-media.ts').split('\n');
const estado = texto('../../../packages/telegram/src/web-state.ts').split('\n');
const extras = texto('../../api/src/telegram/web-extras.ts').split('\n');
const pantalla = texto('../../mobile-ui/src/MessageContent.tsx').split('\n');
const visor = texto('../../mobile-ui/src/MediaView.tsx').split('\n');
const contrato = texto('../../mobile-ui/src/contract.ts').split('\n');
const indice = texto('../../mobile-ui/src/preview.ts').split('\n');
const pruebas = texto('../../api/src/telegram/web-preview.test.ts');

const linea = (filas: string[], at: number, aguja: string) => {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  expect(fila, `el renglón ${at} dejó de decir: ${aguja}`).toContain(aguja);
  return fila;
};
const tramo = (filas: string[], desde: number, hasta: number) => filas.slice(desde - 1, hasta).join('\n');
const numero = (n: number) => n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');

describe('la línea que el puente escribe a mano', () => {
  it('nace de un messageText en un chat que no es secreto', () => {
    linea(puente, 227, 'if(!temporary&&message.content instanceof TdApi.MessageText&&(chat==null||!(chat.type instanceof TdApi.ChatTypeSecret)))');
    linea(puente, 227, 'TdApi.LinkPreview link=((TdApi.MessageText)message.content).linkPreview;if(link!=null)');
    expect(linea(puente, 227, 'data.put("preview",card)')).toBeTruthy();
  });

  it('los dos recortes con punto suspensivo y el sitio tal cual', () => {
    linea(puente, 227, '.put("title",limit(link.title==null?"":link.title,240))');
    linea(puente, 227, '.put("description",limit(link.description==null?"":link.description.text,700))');
    expect(linea(puente, 227, '.put("site",link.siteName==null?"":link.siteName)')).toBeTruthy();
    linea(puente, 552, 'static String limit(String text,int size){return text.length()>size?text.substring(0,size)+"…":text;}');
  });

  it('la foto solo si el puente la arma', () => {
    linea(puente, 227, 'JSONObject image=linkThumbnail(link.type);if(image!=null)');
    expect(linea(puente, 227, 'card.put("photo",image);')).toBeTruthy();
  });

  it('y el contenido protegido la cierra', () => {
    linea(puente, 227, 'if(restricted){protect(image);image.put("exportable",false);}');
    linea(puente, 167, 'boolean restricted=!message.canBeSaved||(chat!=null&&(chat.hasProtectedContent||chat.type instanceof TdApi.ChatTypeSecret));');
    expect(linea(almacen, 128, 'void protect(int id)')).toContain('protectedFiles.add(id)');
  });
});

describe('las dos ramas de linkThumbnail', () => {
  it('tres tipos traen foto, y el reproductor por su clave `thumbnail`', () => {
    linea(puente, 462, 'private JSONObject linkThumbnail(TdApi.LinkPreviewType type)throws Exception{');
    linea(puente, 463, 'type instanceof TdApi.LinkPreviewTypeArticle?((TdApi.LinkPreviewTypeArticle)type).photo');
    linea(puente, 463, 'type instanceof TdApi.LinkPreviewTypePhoto?((TdApi.LinkPreviewTypePhoto)type).photo');
    expect(linea(puente, 463, 'type instanceof TdApi.LinkPreviewTypeEmbeddedVideoPlayer?((TdApi.LinkPreviewTypeEmbeddedVideoPlayer)type).thumbnail:null;')).toBeTruthy();
  });

  it('la escalera arranca en la primera talla y compite con su techo de 640', () => {
    linea(puente, 464, 'if(photo!=null&&photo.sizes!=null&&photo.sizes.length>0){TdApi.PhotoSize best=photo.sizes[0];');
    linea(puente, 464, 'if(size.width>0&&size.width<=640&&size.width>best.width)best=size;');
    linea(puente, 464, 'media.register(best.photo,"image/jpeg","image","Vista previa del enlace")');
    expect(linea(puente, 464, 'preview(media.register(')).toContain('photo.minithumbnail');
  });

  it('los cuatro recortes y su reserva, con el mismo nombre de archivo', () => {
    linea(puente, 465, 'type instanceof TdApi.LinkPreviewTypeVideo?((TdApi.LinkPreviewTypeVideo)type).video.thumbnail');
    linea(puente, 465, 'type instanceof TdApi.LinkPreviewTypeAnimation?((TdApi.LinkPreviewTypeAnimation)type).animation.thumbnail');
    linea(puente, 465, 'type instanceof TdApi.LinkPreviewTypeDocument?((TdApi.LinkPreviewTypeDocument)type).document.thumbnail');
    expect(linea(puente, 465, 'type instanceof TdApi.LinkPreviewTypeAudio?((TdApi.LinkPreviewTypeAudio)type).audio.albumCoverThumbnail:null;')).toBeTruthy();
    linea(puente, 466, 'return thumb==null?null:thumbnail(thumb,"Vista previa del enlace");');
  });

  it('los siete tipos del puente y sus campos están en el esquema', () => {
    for (const [at, aguja] of [[45449, 'class LinkPreviewTypeArticle extends'], [46250, 'class LinkPreviewTypePhoto extends'], [45869, 'class LinkPreviewTypeEmbeddedVideoPlayer extends'], [46754, 'class LinkPreviewTypeVideo extends'], [45373, 'class LinkPreviewTypeAnimation extends'], [45695, 'class LinkPreviewTypeDocument extends'], [45487, 'class LinkPreviewTypeAudio extends']] as [number, string][]) {
      linea(esquema, at, aguja);
    }
    linea(esquema, 45881, '@Nullable public Photo thumbnail;');
    expect(linea(esquema, 46254, 'public Photo photo;')).toBeTruthy();
  });

  it('la vista previa viene pegada al texto: Telegram no se pregunta aquí', () => {
    linea(esquema, 48417, 'class MessageText extends MessageContent');
    linea(esquema, 48425, '@Nullable public LinkPreview linkPreview;');
    linea(esquema, 44987, 'class LinkPreview extends Object');
    linea(esquema, 44999, 'public String siteName;');
    expect(linea(esquema, 45007, 'public FormattedText description;')).toBeTruthy();
    linea(esquema, 19596, 'class ChatTypeSecret extends ChatType');
  });
});

describe('las tres guardias, leídas del módulo', () => {
  it('las dos reservas y el nombre del archivo, letra por letra', () => {
    linea(modulo, 27, 'export const PREVIEW_TITLE = 240;');
    linea(modulo, 28, 'export const PREVIEW_TEXT = 700;');
    expect(linea(modulo, 30, "export const PREVIEW_NAME = 'Vista previa del enlace';")).toBeTruthy();
    linea(modulo, 34, 'export interface LinkPreviewCard { title: string; site: string; description: string; photo?: WebMedia }');
  });

  it('la rama de foto no deja pasar a la del recorte', () => {
    linea(modulo, 42, 'export function linkPreviewPhoto(type: TdValue | undefined): WebMedia | undefined {');
    linea(modulo, 46, 'return Array.isArray(photo?.sizes) && photo.sizes.length ? linkPreviewPhotoMedia(photo, PREVIEW_NAME) : undefined;');
    expect(tramo(modulo, 42, 53)).toContain('return thumbnailMedia(thumb, PREVIEW_NAME);');
  });

  it('la elección de talla vive donde está la escalera', () => {
    linea(medios, 343, 'export const LINK_PREVIEW_WIDTH = 640;');
    linea(medios, 355, 'let best = sizes[0];');
    linea(medios, 356, 'if (size.width > 0 && size.width <= LINK_PREVIEW_WIDTH && size.width > best.width) best = size;');
    expect(linea(medios, 352, 'export function linkPreviewPhotoMedia(photo: Td | undefined, label: string): WebMedia | undefined {')).toBeTruthy();
  });

  it('la tarjeta corta los dos textos y no mide el sitio', () => {
    linea(modulo, 56, 'export function linkPreviewCard(link: TdValue | undefined, restricted = false): LinkPreviewCard | undefined {');
    linea(modulo, 60, "title: clip(String(link.title ?? ''), PREVIEW_TITLE),");
    linea(modulo, 61, "site: String(link.site_name ?? ''),");
    linea(modulo, 62, "description: clip(String(link.description?.text ?? ''), PREVIEW_TEXT),");
    expect(linea(modulo, 63, '...(photo ? { photo: restricted ? { ...photo, exportable: false } : photo } : {}),')).toBeTruthy();
  });

  it('el candado del archivo lee las mismas señales que la sesión', () => {
    linea(modulo, 69, 'message?.can_be_saved === false || chat?.has_protected_content === true;');
    linea(extras, 197, "const protect = chat?.has_protected_content === true || message.can_be_saved === false || chat?.type?._ === 'chatTypeSecret';");
    linea(modulo, 72, 'export function linkPreview(message: TdValue | undefined, chat: TdValue | undefined): LinkPreviewCard | undefined {');
    linea(modulo, 74, "if (content?._ !== 'messageText') return undefined;");
    expect(linea(modulo, 75, "if (chat && chat.type?._ === 'chatTypeSecret') return undefined;")).toBeTruthy();
  });
});

describe('la tarjeta baja a la fila', () => {
  it('el guardia, la clave y el registro', () => {
    linea(mapa, 21, "from './web-preview'");
    linea(mapa, 314, 'const preview = temporal ? undefined : linkPreview(message, chat);');
    linea(mapa, 345, '...(preview ? { preview } : {})');
    expect(linea(mapa, 660, 'this.images().remember(message.preview?.photo);')).toContain('NativeSnapshot.java:464');
  });

  it('la forma declarada es la que pide la pantalla', () => {
    linea(estado, 129, 'preview?: { title: string; site: string; description: string; photo?: WebMedia };');
    expect(linea(contrato, 84, 'preview?:{title:string;site:string;description:string;photo?:Media}')).toContain('senderPhoto?:Media');
    linea(pantalla, 152, 'message.preview&&<section className="link-preview">');
    linea(pantalla, 152, 'message.preview.photo&&<MediaView media={message.preview.photo} auto/>');
    expect(linea(pantalla, 152, '<button className="text-button" onClick={openLink}>Abrir enlace externo</button>')).toBeTruthy();
  });

  it('la foto cerrada no ofrece salida, y el índice simulado ya la pintaba', () => {
    linea(visor, 213, 'media.exportable!==false');
    expect(linea(indice, 3278, 'preview: {')).toContain("filter: 'links'");
    expect(pruebas).toContain("expect(foto_de({ can_be_saved: false })).toMatchObject({ id: 95, exportable: false })");
    expect(pruebas).toContain("describe('la foto de la vista previa, con su techo de 640'");
    expect(pruebas).toContain("describe('la tarjeta baja a la fila'");
  });
});

describe('lo que la web no copia del teléfono', () => {
  it('el registro de ids protegidos del aparato no viaja en la fila', () => {
    linea(puente, 469, 'void protect(JSONObject file)throws Exception{');
    // El candado del teléfono es un registro de archivos, no un campo de la fila: la tarjeta solo baja marcada.
    const sinComentarios = (fila: string) => { const s = fila.trim(); return !s.startsWith('*') && !s.startsWith('/*') && !s.startsWith('//'); };
    const codigo = modulo.filter(sinComentarios).join('\n');
    expect(codigo).not.toContain('protect(');
    expect(codigo).not.toContain('protectedFiles');
    expect(codigo).toContain('exportable: false');
    expect(tramo(almacen, 126, 130)).toContain('protectedFiles');
  });

  it('el módulo no pregunta a Telegram y no guarda nada entre llamadas', () => {
    const cuerpo = modulo.join('\n');
    for (const aguja of ['invoke(', 'await ', 'fetch(', 'sendRequest', 'getLinkPreview']) {
      expect(cuerpo, `la tarjeta no puede costar un viaje a la red (${aguja})`).not.toContain(aguja);
    }
    expect(modulo.filter(fila => /^let |^var /.test(fila))).toEqual([]);
  });
});

describe('ronda FB · las fichas', () => {
  it('los renglones y bytes que viajan al gateway', () => {
    // Los renglones se cuentan sobre el texto normalizado; los bytes, sobre el archivo tal como sube el zip.
    const medidas: [string, string, string[], number, number][] = [
      ['web-preview.ts', '../../api/src/telegram/web-preview.ts', modulo, 77, 5263],
      // FF separó los dos nombres de la foto en `:223` y el de la miniatura en `:228`, sobre renglones que ya estaban.
      ['web-media.ts', '../../../packages/telegram/src/web-media.ts', medios, 371, 23155], // HH: el nombre del documento cierra con el punto de `NativeSnapshot.java:552`. FI: el brazo de vídeo estrena once renglones al final del archivo. FT: el trabajo ajeno sube el techo del documento a 4 GB desde el módulo nuevo `file-limits.ts`: una línea y 211 bytes menos.
      ['tdlib.ts', '../../api/src/telegram/tdlib.ts', mapa, 2393, 155757], // FR: la FR publica los huecos en el fotograma y oye el aviso: 888 bytes y ni un renglón. FS: el fix ajeno de tópicos y acceso reescribe tres renglones del mapa sin abrir uno y le suma trece bytes. FT: el trabajo ajeno del premium oye `updateOption` y `updateUser` y escribe 829 bytes encima del mapa sin abrir renglón.
      ['web-state.ts', '../../../packages/telegram/src/web-state.ts', estado, 326, 27305],
    ];
    for (const [nombre, ruta, filas, renglones, peso] of medidas) {
      expect(filas.length - 1, nombre).toBe(renglones);
      expect(bytes(ruta), `${nombre} en bytes`).toBe(peso);
    }
    expect(numero(151580)).toBe('151.580');
    expect(numero(5263)).toBe('5.263');
    expect(bytes('../../api/src/telegram/web-preview.test.ts')).toBe(13501);
  });

  it('las seis claves de la fila que FB dejó pendientes ya bajan al gateway', () => {
    const interfaz = tramo(estado, 100, 130);
    const emision = linea(mapa, 345, '...(preview ? { preview } : {})');
    // La FC bajó `albumId`, la FD `paidMedia` y la FE `gift` e `invoice`: no queda ninguna sin proyectar.
    for (const clave of ['gift', 'invoice']) {
      expect(emision, `${clave} ya se proyecta en la fila web`).toContain(`...(${clave} ? { ${clave} } : {})`);
      expect(interfaz, `${clave} ya se declara en WebMessage`).toContain(`${clave}?:`);
    }
    expect(linea(estado, 129, 'gift?:')).toContain('NativeSnapshot.java:182');
    expect(linea(estado, 129, 'invoice?:')).toContain('NativeSnapshot.java:171');
    expect(linea(mapa, 345, '...(album ? { albumId: album } : {})'));
    expect(linea(estado, 129, 'albumId?: string;')).toContain('NativeSnapshot.java:157');
    // `forward` bajó con la FA y `preview` con esta: de las seis claves de EZ esta ficha dejaba cuatro, y la tarjeta ya tiene las suyas.
    expect(linea(estado, 129, 'forward?:')).toContain("kind: 'user' | 'hidden' | 'chat' | 'channel'");
    expect(emision).toContain('...(forward ? { forward } : {})');
    expect(tramo(puente, 143, 235)).toContain('data.put("preview",card)');
    expect(tramo(puente, 143, 235)).toContain('data.put("forward",forward)');
  });

  it('la prueba de módulo existe y cubre las dos ramas con su techo', () => {
    expect(pruebas).toContain("describe('las siete ramas del puente, leídas de `NativeSnapshot.java:462-467`'");
    expect(pruebas).toContain("expect(card?.title).toBe(");
    expect(pruebas).toContain("it('el sitio no se recorta y lo que TDLib no trajo viaja en blanco'");
    expect(pruebas).toContain("it('el módulo no pregunta a Telegram: todo lo que lee viene de la fila'");
  });
});

describe('ronda FB · lo que quedó escrito', () => {
  const validacion = texto('../../../docs/validation.md');
  const capas = texto('../../../docs/web-tdlib.md');
  const plan = texto('../../../docs/superpowers/plans/2026-11-25-web-parity.md');
  const cuenta = (fuente: string, aguja: string) => fuente.split(aguja).length - 1;
  const viaje = validacion.slice(indiceDe(validacion, '### Despliegue de la ronda FB'), indiceDe(validacion, '### Despliegue de la ronda FA', 0, 'cierre'));
  const ronda = validacion.slice(indiceDe(validacion, '### Ronda FB web'), indiceDe(validacion, '### Despliegue de la ronda FB', 0, 'cierre'));

  it('la ronda está escrita donde se lee', () => {
    expect(cuenta(validacion, '### Ronda FB web ·'), 'la ficha de la ronda').toBe(1);
    expect(validacion).toContain('### Ronda FB web · la tarjeta del eslabón, bajada al gateway · 28 de noviembre de 2026');
    // Las rondas suben y los despliegues bajan: FB va detrás de FA y delante de su viaje.
    expect(validacion.indexOf('### Ronda EZ web')).toBeLessThan(validacion.indexOf('### Ronda FA web'));
    expect(validacion.indexOf('### Ronda FA web')).toBeLessThan(validacion.indexOf('### Ronda FB web'));
    expect(validacion.indexOf('### Ronda FB web')).toBeLessThan(validacion.indexOf('### Despliegue de la ronda FB'));
    expect(validacion.indexOf('### Despliegue de la ronda FB')).toBeLessThan(validacion.indexOf('### Despliegue de la ronda FA'));
    expect(capas).toContain('la tarjeta del eslabón (ronda FB)');
    expect(capas).toContain('Antes de FB, el bloque más reciente sube al gateway la chapa de procedencia');
    expect(plan).toContain('## Ampliación hasta la ronda VIII');
    expect(plan).toContain('EZ, FA, FB, FC, FD, FE, FF, GG, HH, II, III, IV, V, VI) añadieron bloques enteros');
  });

  it('la ficha de la ronda mide lo que había antes de tocarlo', () => {
    for (const aguja of ['**553** renglones y **78.061** bytes', '**342** renglones y **20.851** bytes', 'no leía `link_preview`', '**4** de los **7** tipos', 'el `preview` de `NativeSnapshot.java:227`']) {
      expect(ronda, `la ficha olvidó ${aguja}`).toContain(aguja);
    }
    for (const medida of ['**77** renglones, **5.263** bytes', '**194** renglones, **13.501** bytes', '**361** renglones, **22.182** bytes', '**300 archivos / 6379 pruebas**', '**63 archivos / 1830 pruebas**', '**26** de `apps/mobile-ui/src/rondaFB.test.ts`', 'RPC=354, navegador=26, sesión=2, host-null=5, invocados-literales=325, pendientes=13, nombrados-sin-brazo=14']) {
      expect(ronda, `la ficha dejó de medir ${medida}`).toContain(medida);
    }
    expect(ronda).toContain('Nada contra una cuenta real');
    expect(ronda).toContain('`albumId` (`media_album_id`), `paidMedia`, `gift` e `invoice`');
  });

  it('la ficha del viaje mide los cuatro archivos que subieron', () => {
    expect(cuenta(validacion, '### Despliegue de la ronda FB ·'), 'la ficha del viaje').toBe(1);
    const bloques: [string, string, number, number, number?, number?][] = [
      ['apps/api/src/telegram/web-preview.ts', '../../api/src/telegram/web-preview.ts', 77, 5_263],
      ['packages/telegram/src/web-media.ts', '../../../packages/telegram/src/web-media.ts', 361, 22_182, 20_851, 23_155], // FI: lo que pesa el árbol hoy; lo de 361/22393 fue la medida de HH. FT: el trabajo ajeno del techo de 4 GB le quita una línea al módulo: la ventana y su peso bajan con ella.
      ['apps/api/src/telegram/tdlib.ts', '../../api/src/telegram/tdlib.ts', 2_362, 149_000, 148_605, 155_757], // FR: el aviso oído y su publicación escriben encima de `:652`, `:1434` y `:2113`: 888 bytes y ni un renglón. FS: el fix ajeno suma trece bytes al mapa sin abrirle renglón. FT: el trabajo ajeno del premium oye `updateOption` y `updateUser` y escribe 829 bytes encima del mapa sin abrir renglón.
      ['packages/telegram/src/web-state.ts', '../../../packages/telegram/src/web-state.ts', 326, 25_496, 25_195, 27_305],
    ];
    for (const [nombre, ruta, renglones, peso, antes, despues] of bloques) {
      const i = viaje.indexOf(nombre);
      expect(i, `${nombre} nombrado en la ficha del viaje`).toBeGreaterThan(-1);
      const tramo = viaje.slice(i, indiceDe(viaje, '—', i, 'cierre'));
      expect(tramo, `${nombre} medido en renglones`).toContain(`**${numero(renglones)}**`);
      expect(tramo, `${nombre} medido en bytes`).toContain(`**${numero(peso)}**`);
      expect(tramo, `${nombre} con su SHA-256`).toMatch(/`[0-9a-f]{64}`/);
      // La misma medida, escrita sin puntos porque es la que devolvió el servidor renglón por renglón.
      expect(viaje, `${nombre} medido del lado del servidor`).toContain(`**${renglones}/${peso}**`);
      expect(texto(ruta).split('\n').length - 1, `${nombre} conserva sus renglones`).toBeGreaterThanOrEqual(renglones);
      // Las rondas FC, FD, FE y FF volvieron a escribir encima de `tdlib.ts`, de `web-state.ts` y de `web-media.ts`, siempre
      // sobre renglones que ya estaban: lo que subió FB queda en su ficha y lo que pesa el árbol es lo que mide la ronda más reciente.
      expect(bytes(ruta), despues ? `${nombre} pesa lo que midió la ronda más reciente` : `${nombre} conserva sus bytes`).toBe(despues ?? peso);
      if (antes) {
        // El peso que el servidor tenía antes del viaje es el que midieron las rondas anteriores, no el del árbol.
        expect(viaje, `${nombre} medido antes de subir`).toContain(`**${numero(antes)}**`);
        expect(antes, `${nombre} creció sobre lo que había`).toBeLessThan(peso);
      } else {
        expect(viaje, `${nombre} no existía en el servidor`).toContain('no existía');
      }
    }
  });

  it('la ficha del viaje dice lo que no subió y por qué', () => {
    expect(viaje).toContain('{"files":61,"differences":[]}');
    expect(viaje).toContain('pre-deploy-FB-20261128-065157.zip');
    expect(viaje).toContain('**653.152**');
    expect(viaje).toContain('fff556332a11d711d68e83f65f305b8a267acabaa8b28c6f50060b675135d240');
    // Nada del paquete cambió: la pestaña sigue montada sobre el bloque que publicaron ER, ES, ET, EU, EV, EW, EX, EY, EZ y FA.
    expect(viaje).toContain('index-YTcU7r8g.js');
    expect(viaje).toContain('"methods":354');
    expect(viaje).toContain('No hubo nada que publicar');
    expect(viaje).toContain('un retrabajo: la primera pasada no subió nada');
    expect(viaje).toContain('sin `wrangler`');
    expect(viaje).toContain('mismo nombre y el mismo hash que publicaron ER, ES, ET, EU, EV, EW, EX, EY, EZ y FA');
    expect(viaje).toContain('6252');
    expect(viaje).toContain('8372');
    expect(viaje).toContain('06:53:20');
  });
});
