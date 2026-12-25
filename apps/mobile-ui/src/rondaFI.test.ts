import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

/**
 * Ronda FI: la historia de vídeo deja de ser una promesa vacía.
 *
 * **Qué faltaba, y por qué parecía un problema de reproductor.** FH dejó medido que `story.open` respondía «Este
 * formato de historia todavía no está disponible.» contra una historia real de vídeo. El culpable no era
 * `/media/:id` ni el `<video>` de la pantalla: era `storyMedia` del gateway, que solo sabía armar la rama de la foto
 * (`if (String(content?._ ?? '') !== 'storyContentPhoto') return undefined;`) y devolvía nulo para
 * `storyContentVideo`, así que `openStoryValue` se negaba antes de llamar siquiera a `openStory` —la misma frase que
 * Android reserva para `storyContentUnsupported`—. El andamio de `preview.ts` pintaba la historia de vídeo con su
 * carátula, y por eso en desarrollo se veía viva.
 *
 * **Qué se copia del puente.** `NativeSnapshot.java:426` registra el archivo del `StoryVideo` con el mime que el
 * puente fija a mano (`"video/mp4"`), la clase `"video"` y el nombre `"Video de historia"`, y lo envuelve en
 * `preview(...)` con `video.thumbnail` y `video.minithumbnail`. Anunciado con `kind:'video'`, el identificador
 * entra en la ficha de documento de `collectPublishedMedia` (`web-images.ts:418`) y `/media/:id` lo sirve por
 * `stream` (`tdlib.ts:2163`), el brazo que no le pide a los bytes la firma de una imagen y por tanto no cae en el
 * `415` de `web-images.ts:386`. La pantalla ya pedía descarga para `kind:'video'` y ya montaba `<video>`, así que
 * el arreglo cabe entero en el gateway: el bundle sigue siendo el de Android.
 *
 * **Qué se prueba aquí.** Las cinco líneas del puente y su negativa, leídas del `.java`; la proyección nueva del
 * paquete y del gateway con sus pesos; que `openStoryValue` no se tocó; que la pantalla ya estaba lista y el
 * contrato compartido tampoco se movió; y las dos pruebas de `apps/api` que fijaban la negativa y ahora fijan el
 * archivo.
 */

const texto = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const bytes = (path: string) => readFileSync(new URL(path, import.meta.url)).length;
const veces = (fuente: string, aguja: string) => fuente.split(aguja).length - 1;
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const apiDir = '../../api/src/telegram/';

const instantanea = texto(`${javaDir}NativeSnapshot.java`).split('\n');
const puente = texto(`${javaDir}NativeBridge.java`).split('\n');
const medios = texto('../../../packages/telegram/src/web-media.ts').split('\n');
const extras = texto(`${apiDir}web-extras.ts`).split('\n');
const operaciones = texto(`${apiDir}web-operations.ts`).split('\n');
const imagenes = texto(`${apiDir}web-images.ts`).split('\n');
const tdlib = texto(`${apiDir}tdlib.ts`).split('\n');
const pruebaExtras = texto(`${apiDir}extras.test.ts`).split('\n');
const pruebaOperaciones = texto(`${apiDir}web-operations.test.ts`).split('\n');
const visor = texto('./MediaView.tsx').split('\n');
const aplicacion = texto('./App.tsx');
const contrato = texto('./contract.ts').split('\n');
const validacion = texto('../../../docs/validation.md');
const torre = texto('../../../docs/web-tdlib.md');

const linea = (filas: string[], at: number, aguja: string) => {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  expect(fila, `el renglón ${at} dejó de decir: ${aguja}`).toContain(aguja);
  return fila;
};
const tramo = (filas: string[], desde: number, hasta: number) => filas.slice(desde - 1, hasta).join('\n');

describe('el puente: `NativeSnapshot.storyMedia` y su negativa de `NativeBridge.java:429`', () => {
  it('las dos ramas viven una al lado de la otra, y la de vídeo es la quinta línea del método', () => {
    expect(instantanea.length - 1, 'NativeSnapshot.java cambió de renglón').toBe(562); // Auditoría TDLib: detección de bloques parciales añadida al final.
    linea(instantanea, 423, 'JSONObject storyMedia(TdApi.Story story)throws Exception{');
    linea(instantanea, 424, 'if(story==null||story.content==null)return null;JSONObject value=null;');
    linea(instantanea, 425, 'if(story.content instanceof TdApi.StoryContentPhoto)');
    linea(instantanea, 427, 'if(value!=null){media.protect(value.getInt("id"));');
  });

  it('el vídeo se registra con el mime que el puente escribe a mano, no con el que anuncia Telegram', () => {
    linea(instantanea, 426, 'else if(story.content instanceof TdApi.StoryContentVideo){TdApi.StoryVideo video=((TdApi.StoryContentVideo)story.content).video;');
    linea(instantanea, 426, 'if(video!=null&&video.video!=null)');
    linea(instantanea, 426, 'media.register(video.video,"video/mp4","video","Video de historia")');
    linea(instantanea, 426, 'video.thumbnail,video.minithumbnail);}');
  });

  it('sin archivo no hay dto, y sin dto el puente se niega con su frase', () => {
    linea(instantanea, 426, 'if(video!=null&&video.video!=null)value=');
    linea(puente, 429, 'JSONObject file=dto.storyMedia(story);if(file==null){answer.fail("Este formato de historia todavía no está disponible.");return;}');
    expect(puente.length - 1, 'NativeBridge.java cambió de renglón').toBe(5613);
  });
});

describe('la proyección: `storyVideoMedia` en el paquete compartido', () => {
  it('el archivo cierra el renglón del puente, con su techo de documento', () => {
    linea(medios, 369, 'export function storyVideoMedia(video: Td | undefined): WebMedia | undefined {');
    linea(medios, 370, "mediaFile(video?.video, 'video/mp4', 'video', 'Video de historia', 'Video de historia')");
    linea(medios, 370, 'withPreview(');
    linea(medios, 371, '}');
    expect(tramo(medios, 361, 371).split('\n').length).toBe(11);
  });

  it('viaja exportado por la puerta de siempre, así que el gateway lo ve sin tocar `index.ts`', () => {
    const puerta = texto('../../../packages/telegram/src/index.ts');
    expect(puerta).toContain("export * from './web-media'");
    expect(veces(texto('../../../packages/telegram/src/web-media.ts'), 'export function storyVideoMedia')).toBe(1);
  });

  it('pesa lo medido: once renglones y su sha nuevos, y el resto del archivo intacto', () => {
    expect(medios.length - 1).toBe(371); // FT: el trabajo ajeno sube el techo del documento a 4 GB desde el módulo nuevo `file-limits.ts`: una línea y 211 bytes menos.
    expect(bytes('../../../packages/telegram/src/web-media.ts')).toBe(23_155); // FT: la misma resta de la línea y los 211 bytes.
    linea(medios, 360, '}');
    expect(tramo(medios, 1, 361)).toContain('export function storyPhotoMedia');
  });
});

describe('el gateway: las dos ramas de `storyMedia` y su despacho', () => {
  it('la rama de vídeo se decide antes que la de la foto, y la tercera forma sigue a nulo', () => {
    linea(extras, 242, "const content = story?.content, kind = String(content?._ ?? '');");
    linea(extras, 243, "if (kind === 'storyContentVideo') return storyVideoMedia(content.video);");
    linea(extras, 244, "return kind === 'storyContentPhoto' ? storyPhotoMedia(content.photo, 'Historia') : undefined;");
    expect(tramo(extras, 241, 245).split('\n').length).toBe(5);
  });

  it('el import del paquete trae las dos ramas, en la misma línea de siempre', () => {
    linea(extras, 1, "import { stickerMedia, storyPhotoMedia, storyVideoMedia, type WebExtra,");
    expect(veces(extras.join('\n'), 'storyVideoMedia')).toBe(2);
  });

  it('pesa lo medido, y la frase de la negativa sigue siendo la de `NativeBridge.java:429`', () => {
    expect(extras.length - 1).toBe(391);
    expect(bytes(`${apiDir}web-extras.ts`)).toBe(22_610);
    linea(extras, 247, 'NativeBridge.java:429');
    expect(texto(`${apiDir}web-extras.ts`)).toContain('STORY_FORMAT');
  });

  it('el brazo del despacho no se tocó: leer, negarse, marcar, publicar, devolver', () => {
    linea(operaciones, 747, 'async function openStoryValue(context: WebOperationContext, chat: string, storyId: number): Promise<TdValue> {');
    expect(tramo(operaciones, 747, 754)).toContain('  const media = storyMedia(story);');
    expect(tramo(operaciones, 747, 754)).toContain('  if (!media) invalid(STORY_FORMAT);');
    expect(tramo(operaciones, 747, 754)).toContain("  await context.invoke({ _: 'openStory', story_poster_chat_id: Number(chat), story_id: storyId });");
    expect(tramo(operaciones, 747, 754)).toContain('  context.publishImages?.([media]);');
    expect(tramo(operaciones, 747, 754)).toContain('  return storyOpenDto(story, chat, storyId, media);');
    expect(veces(operaciones.join('\n'), 'storyMedia(story)')).toBe(1);
  });

  it('la ficha del documento la guarda el propio `publishImages`, sin lista blanca nueva', () => {
    linea(imagenes, 421, 'private collectPublishedMedia(media: WebMedia, target: Map<number, PublishedMedia>): void {');
    linea(imagenes, 422, 'for (const item of [media, media.thumbnail, ...(media.variants ?? [])]) {');
    linea(imagenes, 425, "const doc = 'kind' in item && item.kind !== 'image' ? { mime: item.mime, name: item.name, limit");
    linea(tdlib, 2163, 'if (store.docInfo(id)) { const file = await store.stream(id);');
    linea(imagenes, 393, "if (!mime) throw new TelegramGatewayError(415, 'El archivo no es una imagen compatible.');");
  });
});

describe('la pantalla: ya sabía pedir y ya sabía reproducir', () => {
  it('la clase `video` pide descarga y se monta en `<video>`', () => {
    linea(visor, 64, "const asksForDownload=native||media.kind==='file'||media.kind==='video'");
    linea(visor, 190, 'const video=<LoopingVideo key={`${media.id}:${retry}`} src={mediaUrl(media.id)}');
    linea(visor, 203, "media.kind==='video'?renderVideo()");
  });

  it('el visor conserva sus líneas y registra el ajuste de calidad de las miniaturas', () => {
    expect(visor.length - 1).toBe(248);
    expect(bytes('./MediaView.tsx')).toBe(23_090); // Animaciones: canvas compartido, vídeos limitados y estado multimedia selectivo.
    expect(contrato.length - 1).toBe(256);
    expect(bytes('./contract.ts')).toBe(35_978); // Progreso y selección independiente del motor de WRIA. // IJ: la preferencia del banner se suma a las diecinueve del bloque de apariencia.
  });

  it('la orden la sigue mandando `App.tsx` con el id de la conversación y el número de historia', () => {
    expect(veces(aplicacion, "run<OpenStory>('story.open',{id:chat.id,storyId})")).toBe(1);
    expect(veces(aplicacion, "'message.story.open',{id:sharedMessageId}")).toBe(1);
  });
});

describe('las dos pruebas de `apps/api`: la negativa deja de ser el contrato', () => {
  it('`extras.test.ts` fija el documento del vídeo con el mime del puente', () => {
    linea(pruebaExtras, 244, "it('el vídeo de una historia se proyecta como documento, con el mime que fija el puente'");
    expect(tramo(pruebaExtras, 244, 251)).toContain(".toEqual({ id: 601, ready: true, mime: 'video/mp4', kind: 'video', name: 'Video de historia', size: 4_000_000, downloadLimit: WEB_DOC_LIMIT });");
    expect(tramo(pruebaExtras, 253, 259)).toContain("thumbnail: { id: 602, kind: 'image', mime: 'image/jpeg', name: 'Miniatura'");
    expect(tramo(pruebaExtras, 261, 268)).toContain("expect(storyMedia({ content: { _: 'storyContentUnsupported' } })).toBeUndefined();");
    expect(pruebaExtras.length - 1).toBe(269);
    expect(bytes(`${apiDir}extras.test.ts`)).toBe(18_472);
    linea(pruebaExtras, 232, 'toHaveLength(1_001); // HH:');
  });

  it('`web-operations.test.ts` abre la historia de vídeo y conserva la negativa para la tercera forma', () => {
    linea(pruebaOperaciones, 3611, "it('la historia de vídeo se abre y anuncia su archivo como documento'");
    expect(tramo(pruebaOperaciones, 3611, 3622)).toContain("expect(answer.media).toEqual({ id: 601, ready: false, mime: 'video/mp4', kind: 'video', name: 'Video de historia', size: 4_000_000, downloadLimit: 4000 * 1024 * 1024 });"); // FU: la prueba del despacho la reescribió el propio lote de transferencias al subir el techo del documento a los cuatro gigas de Telegram; la ventana y el resto del caso son los de FI.
    expect(tramo(pruebaOperaciones, 3611, 3622)).toContain("expect(context.storyViews?.has('100:42')).toBe(true);");
    expect(tramo(pruebaOperaciones, 3611, 3622)).toContain('expect(published).toEqual([answer.media]);');
    linea(pruebaOperaciones, 3624, "it('una historia que no es foto ni vídeo se niega con la frase de Android y no se marca como vista'");
    expect(tramo(pruebaOperaciones, 3624, 3629)).toContain("rejects.toThrow('Este formato de historia todavía no está disponible.')");
    expect(tramo(pruebaOperaciones, 3624, 3629)).toContain("expect(veces(invoke, 'openStory')).toBe(0);");
    expect(pruebaOperaciones.length - 1).toBe(5497); // FI cerró en 4.770 renglones y 336.386 bytes; FJ prueba la lista de temas por debajo de la aguja de `:3617`. La FK añade tres pruebas de la guarda. La FL suma cinco de Premium y la FM siete del regalo. La FN escribe nueve pruebas de la pareja por debajo del bloque de la FM. La FO escribe nueve pruebas de la pareja por debajo del bloque de la FN: 142 renglones y 14.132 bytes. FP: la FP añade su bloque de nueve casos: 125 renglones; FP: la FP une su import en el renglón de arriba y baja un renglón. FQ: las cuatro pruebas del canje, por debajo del bloque de la FP: 30 renglones y 2.273 bytes.
    expect(bytes(`${apiDir}web-operations.test.ts`)).toBe(402663); // la FK añade la guarda del foro, la FL sus cinco pruebas y la FM sus siete. La FN escribe nueve pruebas de la pareja por debajo del bloque de la FM. La FO escribe nueve pruebas de la pareja por debajo del bloque de la FN: 142 renglones y 14.132 bytes. FP: lo mismo en bytes: 12.213. FQ: las cuatro pruebas del canje, por debajo del bloque de la FP: 30 renglones y 2.273 bytes.FT: el trabajo ajeno añade dos bytes a la prueba del despacho.
    for (const at of [956, 3_213, 3_593]) expect(pruebaOperaciones[at - 1], `la aguja posicional de :${at} se movió`).toBeTruthy();
  });
});

describe('la ficha: el vídeo de una historia queda documentado como lo que es', () => {
  it('docs/validation.md lleva la ronda y su viaje, con las dos medidas de la pantalla', () => {
    expect(validacion).toContain('### Ronda FI web · la historia de vídeo se proyecta como documento · 30 de noviembre de 2026');
    expect(validacion).toContain('### Despliegue de la ronda FI · el gateway del miniPC, retrabajado · 30 de noviembre de 2026');
    expect(validacion).toContain('`storyVideoMedia`');
    expect(validacion).toContain('`video/mp4`');
    const ejecutado = validacion.split('## Ejecutado')[1]!.split('\n## ')[0]!;
    expect(ejecutado).toContain('(ronda FI)');
  });

  it('docs/web-tdlib.md cuenta la ronda encima de la de FH y cierra la deuda que FH dejó abierta', () => {
    expect(torre).toContain('(ronda FI)');
    expect(torre.indexOf('Ronda FI')).toBeLessThan(torre.indexOf('Antes de FI, el bloque más reciente'));
    expect(torre).toContain('historia de vídeo');
  });
});
