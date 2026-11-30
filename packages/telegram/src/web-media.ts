/** Datos de presentación, nunca rutas locales de TDLib ni URLs con credenciales. */
export interface WebMedia {
  id: number; ready: boolean; mime: string; kind: 'image' | 'video' | 'audio' | 'file' | 'sticker'; name: string; size: number;
  width?: number; height?: number; animated?: boolean; downloadLimit?: number; minithumbnail?: string;
  thumbnail?: WebMedia; variants?: { id: number; width: number; height: number; size: number }[]; exportable?: boolean;
}
type Td = Record<string, any>;
export const WEB_IMAGE_LIMIT = 8 * 1024 * 1024;
/**
 * Lo que el gateway admite bajar de un documento. Android deja que TDLib use todo el disco del teléfono
 * (`NativeMediaStore.java:29`, cuatro GB); la web lo baja al directorio de la sesión y lo sirve con rangos HTTP, así
 * que lo que se gasta es disco del miniPC y no memoria de la pestaña. La raya de 64 MB es deliberada y es la de
 * Android para su única vista de archivo grande: por encima no enseña ni el índice de un ZIP
 * (`NativeBridge.java:5241`), así que un archivo mayor no tendría nada que mostrar mientras se descarga.
 */
export const WEB_DOC_LIMIT = 64 * 1024 * 1024;
/**
 * `NativeMediaStore.downloadLimit` (`NativeMediaStore.java:61`): el único archivo al que Android le pone un techo
 * propio es el sticker animado, y son dos megabytes. No es un capricho —un `.tgs` es un ZIP con el JSON de Lottie y
 * Telegram no los deja pasar de ahí—, y la web lo respeta porque bajar un sticker cuesta la misma ruta que bajar un
 * documento.
 */
export const TGS_MIME = 'application/x-tgsticker';
export const WEB_STICKER_LIMIT = 2 * 1024 * 1024;
export function miniPhoto(value: unknown): string | undefined {
  return typeof value === 'string' && value.length <= 22000 && /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value) && value.length > 0
    ? `data:image/jpeg;base64,${value}` : undefined;
}
function fileId(file: Td | undefined): number {
  return Number.isInteger(file?.id) && file!.id > 0 && file!.id <= 2147483647 ? file!.id : 0;
}
function sizeArea(size: Td): number { return size.width * size.height; }
/**
 * Las tallas reales de Telegram: `photoSize` con ancho, alto y un `file` propio. Se descartan las
 * entradas sin dimensiones porque la interfaz elige talla por ancho y una talla sin medida se renderiza borrosa.
 */
function realSizes(container: Td | undefined): Td[] {
  const sizes: Td[] = Array.isArray(container?.sizes) ? container.sizes : [];
  return sizes
    .filter(size => fileId(size?.photo) > 0 && Number.isFinite(size?.width) && Number.isFinite(size?.height) && size.width > 0 && size.height > 0)
    .sort((left, right) => sizeArea(left) - sizeArea(right));
}
function sizeBytes(size: Td | undefined): number {
  const photo = size?.photo;
  const bytes = Number(photo?.size);
  if (Number.isFinite(bytes) && bytes > 0) return bytes;
  const expected = Number(photo?.expected_size);
  return Number.isFinite(expected) && expected > 0 ? expected : 0;
}
function isLocal(size: Td | undefined): boolean { return size?.photo?.local?.is_downloading_completed === true; }
function variantOf(size: Td) { return { id: fileId(size.photo), width: size.width, height: size.height, size: sizeBytes(size) }; }
function mediaName(label: string, size: Td) {
  return { id: fileId(size.photo), ready: isLocal(size), mime: 'image/jpeg', kind: 'image' as const, name: label, size: sizeBytes(size), width: size.width, height: size.height, downloadLimit: WEB_IMAGE_LIMIT };
}
/**
 * `chatPhotoInfo` no trae dimensiones en sus `file`: son las que TDLib documenta para las dos tallas
 * fija del avatar. Sin ellas la interfaz no puede elegir talla y el círculo grande se dibuja con la
 * imagen de 100 px, que es lo que se ve borroso.
 */
const CHAT_PHOTO_LADDER = [
  { key: 'small', width: 100, height: 100 },
  { key: 'big', width: 600, height: 600 },
];
export function chatPhotoMedia(chat: Td): WebMedia | undefined {
  const photo = chat?.photo;
  const mini = miniPhoto(photo?.minithumbnail?.data);
  const ladder = realSizes(photo);
  if (!ladder.length) {
    for (const rung of CHAT_PHOTO_LADDER) {
      const file = photo?.[rung.key];
      if (fileId(file) > 0) ladder.push({ type: rung.key, width: rung.width, height: rung.height, photo: file });
    }
  }
  if (!ladder.length && !mini) return undefined;
  const chosen = ladder.at(-1), smallest = ladder[0];
  const variants = ladder.map(variantOf);
  return {
    id: chosen ? fileId(chosen.photo) : 0, ready: isLocal(chosen),
    mime: 'image/jpeg', kind: 'image', name: 'Foto del chat', size: sizeBytes(chosen),
    width: chosen?.width, height: chosen?.height, downloadLimit: WEB_IMAGE_LIMIT,
    ...(mini ? { minithumbnail: mini } : {}),
    ...(variants.length ? { variants } : {}),
    ...(smallest && smallest !== chosen ? { thumbnail: mediaName('Miniatura del chat', smallest) } : {}),
  };
}
/**
 * Las tallas de un `photo` de TDLib: `profilePhoto` y las fotos de las opciones de una encuesta traen la
 * misma forma que `chatPhotoInfo`, así que la escalera se reutiliza y solo cambia el nombre de descarga.
 */
export function photoMedia(photo: Td | undefined, name: string): WebMedia | undefined {
  const media = chatPhotoMedia({ photo });
  return media ? { ...media, name } : undefined;
}
export function profilePhotoMedia(photo: Td | undefined): WebMedia | undefined {
  return photoMedia(photo, 'Foto de perfil');
}
function fileBytes(file: Td | undefined): number {
  const bytes = Number(file?.size);
  if (Number.isFinite(bytes) && bytes > 0) return bytes;
  const expected = Number(file?.expected_size);
  return Number.isFinite(expected) && expected > 0 ? expected : 0;
}
/**
 * El nombre tal como lo anunció Telegram, con el suelo que pone `NativeMediaStore.register`
 * (`NativeMediaStore.java:59`, `name==null?""`) y el techo de 512 que Android ya aplica a los nombres largos de
 * archivo (`NativeBridge.java:5251`): uno de miles de caracteres no es información, es carga del estado, y desde HH el corte trae el punto suspensivo de `NativeSnapshot.limit`, que es el que escribe esa línea del puente.
 */
function mediaLabel(name: unknown, fallback: string): string {
  const raw = String(name ?? '').trim() || fallback;
  return raw.length > 512 ? `${raw.slice(0, 512)}…` : raw; // `NativeSnapshot.java:552`, medido en unidades UTF-16 como Java
}
/**
 * `NativeMediaStore.register` (`NativeMediaStore.java:56-59`) en la proyección web: el id, si ya está en disco, el
 * mime y la clase que decidió la tabla, el nombre, el mayor de los dos tamaños que TDLib conoce y el techo con el
 * que el gateway admite bajarlo. Sin id no hay archivo que anunciar, igual que Android devuelve nulo cuando el
 * `TdApi.File` viene vacío.
 */
function mediaFile(file: Td | undefined, mime: string, kind: WebMedia['kind'], name: unknown, fallback: string): WebMedia | undefined {
  const id = fileId(file);
  if (id <= 0) return undefined;
  return {
    id, ready: file?.local?.is_downloading_completed === true, mime, kind, name: mediaLabel(name, fallback), size: fileBytes(file),
    downloadLimit: kind === 'image' ? WEB_IMAGE_LIMIT : mime === TGS_MIME ? WEB_STICKER_LIMIT : WEB_DOC_LIMIT,
  };
}
/**
 * `NativeSnapshot.preview` (`NativeSnapshot.java:468`): el archivo y, si Telegram las tiene, la miniatura recortada
 * y la imagen embebida de arranque. Son el par que evita el hueco en blanco mientras baja el original.
 */
function withPreview(media: WebMedia | undefined, thumbnail: Td | undefined, minithumbnail: Td | undefined): WebMedia | undefined {
  if (!media) return undefined;
  const thumb = thumbnailMedia(thumbnail, 'Miniatura');
  const mini = miniPhoto(minithumbnail?.data);
  return { ...media, ...(thumb ? { thumbnail: thumb } : {}), ...(mini ? { minithumbnail: mini } : {}) };
}
/**
 * El filtro de `NativeSnapshot.java:225` (`if(!temporary)`): un mensaje autodestructible o efímero no saca su
 * archivo a la vista, porque el caché del navegador no sabe de plazos.
 */
function ephemeral(message: Td): boolean {
  return message.self_destruct_in > 0 || !!message.self_destruct_type || !!message.ephemeral_content;
}
/**
 * La tabla de `NativeSnapshot.thumbnail` (`NativeSnapshot.java:461`): los siete formatos de `thumbnailFormat` que
 * TDLib puede anunciar, con el mime que Android les pone. Los tres últimos (`mpeg4`, `webm`, `tgs`) no son una foto
 * sino el recorte animado del archivo, y la interfaz ya los espera por su mime: `MediaView.tsx:155` llama a
 * `TgsSticker` con un `application/x-tgsticker` y a un `<video>` con un `video/…`.
 */
const THUMBNAIL_MIME: Record<string, string> = {
  thumbnailFormatJpeg: 'image/jpeg', thumbnailFormatPng: 'image/png',
  thumbnailFormatWebp: 'image/webp', thumbnailFormatGif: 'image/gif',
  thumbnailFormatMpeg4: 'video/mp4', thumbnailFormatWebm: 'video/webm', thumbnailFormatTgs: TGS_MIME,
};
/** El segundo brazo de `NativeSnapshot.java:461`: el mime decide la clase, y el tgs no es ni imagen ni vídeo. */
function thumbnailKind(mime: string): 'image' | 'video' | 'sticker' {
  return mime.startsWith('video/') ? 'video' : mime === TGS_MIME ? 'sticker' : 'image';
}

/** `thumbnail` de TDLib convertido en lo que la interfaz puede pedir por `/media/:id`. */
export function thumbnailMedia(thumbnail: Td | undefined, name: string): WebMedia | undefined {
  const mime = THUMBNAIL_MIME[String(thumbnail?.format?._ ?? '')];
  const id = fileId(thumbnail?.file);
  if (!mime || id <= 0) return undefined;
  const kind = thumbnailKind(mime);
  return {
    id, ready: thumbnail?.file?.local?.is_downloading_completed === true, mime, kind, name,
    size: fileBytes(thumbnail?.file), width: Number(thumbnail?.width) || undefined, height: Number(thumbnail?.height) || undefined,
    downloadLimit: kind === 'sticker' ? WEB_STICKER_LIMIT : kind === 'video' ? WEB_DOC_LIMIT : WEB_IMAGE_LIMIT,
  };
}

/**
 * El ancho máximo que la web pide para una historia: `NativeSnapshot.storyMedia` escoge «el más ancho que quepa en
 * 1280». Un original de 4000 px no lo reduce el navegador por su cuenta, así que cada visita pagaría la descarga
 * entera sobre el límite de `web-images.ts`; con la misma talla que elige Android la historia entra igual de nítida.
 */
export const STORY_WIDTH_CAP = 1280;
/**
 * La foto de una `storyContentPhoto` convertida en imagen servible. Sin tallas reales no hay historia que abrir:
 * Android devuelve nulo y el puente se niega con su frase, porque una miniatura de 100 px pintada a pantalla
 * completa es exactamente la borrosidad que la ronda CX desterró de los chats.
 */
export function storyPhotoMedia(photo: Td | undefined, label: string): WebMedia | undefined {
  const ladder = realSizes(photo);
  if (!ladder.length) return undefined;
  const within = ladder.filter(size => size.width <= STORY_WIDTH_CAP);
  const chosen = (within.length ? within : ladder).reduce((best, size) => (best.width >= size.width ? best : size));
  const mini = miniPhoto(photo?.minithumbnail?.data);
  return { ...mediaName(label, chosen), ...(mini ? { minithumbnail: mini } : {}) };
}
/**
 * `NativeSnapshot.sticker` (`NativeSnapshot.java:446-453`) con sus tres brazos: el `webp` se sirve entero como
 * imagen, el `tgs` sale como sticker animado con su techo de dos megabytes —`TgsSticker` lo descomprime y Lottie lo
 * reproduce— y el `webm` es vídeo marcado como animado, que es lo que Android anuncia en `:451`. Cuando el archivo
 * no está o el formato no es ninguno de los tres, queda la miniatura fija, el último brazo del puente.
 */
export function stickerMedia(sticker: Td | undefined): WebMedia | undefined {
  if (!sticker) return undefined;
  const format = String(sticker.format?._ ?? '');
  const name = mediaLabel(sticker.emoji, 'Sticker de Telegram');
  const still = thumbnailMedia(sticker.thumbnail, name);
  const size = { ...(Number(sticker.width) ? { width: Number(sticker.width) } : {}), ...(Number(sticker.height) ? { height: Number(sticker.height) } : {}) };
  if (format === 'stickerFormatWebp') {
    const webp = mediaFile(sticker.sticker, 'image/webp', 'image', name, name);
    return webp ? { ...webp, ...size } : still;
  }
  if (format === 'stickerFormatTgs') return withPreview(mediaFile(sticker.sticker, TGS_MIME, 'sticker', name, name), sticker.thumbnail, undefined);
  if (format === 'stickerFormatWebm') {
    const video = withPreview(mediaFile(sticker.sticker, 'video/webm', 'video', name, name), sticker.thumbnail, undefined);
    return video ? { ...video, ...size, animated: true } : still;
  }
  return still;
}
export function messagePhotoMedia(message: Td): WebMedia | undefined {
  if (ephemeral(message) || message.content?._ !== 'messagePhoto') return undefined;
  const sizes = realSizes(message.content.photo);
  const mini = miniPhoto(message.content.photo?.minithumbnail?.data);
  if (!sizes.length && !mini) return undefined;
  const chosen = sizes.at(-1), smallest = sizes[0];
  const variants = sizes.map(variantOf);
  return {
    id: chosen ? fileId(chosen.photo) : 0, ready: isLocal(chosen),
    mime: 'image/jpeg', kind: 'image', name: sizes.length ? 'Foto' : 'Foto de Telegram',
    size: sizeBytes(chosen), width: chosen?.width, height: chosen?.height,
    downloadLimit: WEB_IMAGE_LIMIT,
    ...(mini ? { minithumbnail: mini } : {}),
    ...(variants.length ? { variants } : {}),
    ...(smallest && smallest !== chosen ? { thumbnail: mediaName('Miniatura de foto', smallest) } : {}),
  };
}
/**
 * La tabla de sufijos de `NativeSnapshot.java:444`: Telegram deja `mime_type` vacío en muchos documentos y el
 * nombre es lo único que dice qué es el archivo. Android prueba la extensión antes de rendirse a
 * `application/octet-stream`, y de ese mime sale después cómo se pinta la fila.
 */
const SUFFIX_MIME: readonly (readonly [string, string])[] = [
  ['.jpg', 'image/jpeg'], ['.jpeg', 'image/jpeg'], ['.png', 'image/png'], ['.webp', 'image/webp'], ['.gif', 'image/gif'],
  ['.mp4', 'video/mp4'], ['.m4v', 'video/mp4'], ['.webm', 'video/webm'], ['.mov', 'video/quicktime'], ['.3gp', 'video/3gpp'],
  ['.mkv', 'video/x-matroska'], ['.avi', 'video/x-msvideo'], ['.mp3', 'audio/mpeg'], ['.ogg', 'audio/ogg'], ['.opus', 'audio/ogg'],
  ['.m4a', 'audio/mp4'], ['.wav', 'audio/wav'],
];
const MEDIA_MIME = /^(?:image|video|audio)\/[a-z0-9.+-]+$/;
export function mediaMime(mime: unknown, name: unknown): string {
  const supplied = String(mime ?? '').toLowerCase();
  if (MEDIA_MIME.test(supplied)) return supplied;
  const file = String(name ?? '').toLowerCase();
  for (const [suffix, value] of SUFFIX_MIME) if (file.endsWith(suffix)) return value;
  return supplied.trim() ? supplied : 'application/octet-stream';
}
/**
 * `NativeSnapshot.mediaKind` (`NativeSnapshot.java:445`): el mime decide cómo se pinta la fila y el nombre solo
 * entra por la tabla de sufijos de `mediaMime`. Es la misma regla que `MediaRegistry.KindOf` aplica en Windows
 * (`MediaRegistry.cs:268-271`), así que las tres capas llaman igual a un archivo `video/mp4`.
 */
export function mediaKind(mime: string, fallback: 'image' | 'video' | 'audio' | 'file'): 'image' | 'video' | 'audio' | 'file' {
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('audio/')) return 'audio';
  if (mime.startsWith('video/')) return 'video';
  return fallback;
}
/**
 * `documentMedia` de `NativeSnapshot.java:429` con su `mediaKind` (`:445`): el archivo se clasifica por el mime que
 * Telegram anunció, y un `video/mp4` enviado como documento es vídeo igual que en Android y en Windows. La foto
 * manda el suyo a la tubería de las imágenes —buffer de la respuesta y techo de 8 MB, `WEB_IMAGE_LIMIT`—; el resto
 * viaja por la de los documentos, que fluye desde el disco de la sesión y corta en `WEB_DOC_LIMIT`. La miniatura es
 * la que TDLib recorta, con su propio id descargable.
 */
export function documentMedia(document: Td | undefined): WebMedia | undefined {
  const mime = mediaMime(document?.mime_type, document?.file_name);
  const media = mediaFile(document?.document, mime, mediaKind(mime, 'file'), document?.file_name, 'Documento de Telegram');
  return withPreview(media, document?.thumbnail, undefined);
}
/**
 * Un documento solo se proyecta cuando la fila lo enseña entera: Android deja `media` fuera del mensaje
 * temporal (`NativeSnapshot.java:225`), y una foto que se autodestruye no puede quedarse servida en el
 * caché del navegador.
 */
export function messageDocumentMedia(message: Td): WebMedia | undefined {
  if (ephemeral(message) || message.content?._ !== 'messageDocument') return undefined;
  return documentMedia(message.content.document);
}
/** `NativeSnapshot.java:399`: el sticker del mensaje, con los tres brazos de `sticker()` (`:446`). */
export function messageStickerMedia(message: Td): WebMedia | undefined {
  if (ephemeral(message) || message.content?._ !== 'messageSticker') return undefined;
  return stickerMedia(message.content.sticker);
}
/**
 * `NativeSnapshot.animation` (`NativeSnapshot.java:455-459`) separado del mensaje: la misma proyección sirve a la
 * fila recibida y a la baldosa del catálogo (`NativeCatalog.java:44` y `:51`), que enseña un `Animation` de TDLib sin
 * mensaje detrás. Un GIF es vídeo —o el mime manda, o manda `video`— y sale marcado como animado con las dimensiones
 * que Telegram anunció.
 */
export function animationMedia(animation: Td | undefined): WebMedia | undefined {
  const mime = mediaMime(animation?.mime_type, animation?.file_name);
  const width = Number(animation?.width) || 0, height = Number(animation?.height) || 0;
  const dims = { ...(width ? { width } : {}), ...(height ? { height } : {}) };
  const media = withPreview(mediaFile(animation?.animation, mime, mediaKind(mime, 'video'), animation?.file_name, 'GIF'), animation?.thumbnail, animation?.minithumbnail);
  return media ? { ...media, ...dims, animated: true } : thumbnailMedia(animation?.thumbnail, 'GIF');
}
/**
 * `NativeSnapshot.java:400` con `animation()` (`:455-459`): un GIF es vídeo —o el mime manda, o manda `video`— y
 * sale marcado como animado y con las dimensiones que TDLib anunció, que son las que `MediaView` usa para no
 * saltar la burbuja cuando el archivo por fin llega.
 */
export function messageAnimationMedia(message: Td): WebMedia | undefined {
  if (ephemeral(message) || message.content?._ !== 'messageAnimation') return undefined;
  return animationMedia(message.content.animation);
}
/** `NativeSnapshot.java:401`: el mime sale de la tabla de sufijos y el nombre lo elige Telegram. */
export function messageVideoMedia(message: Td): WebMedia | undefined {
  if (ephemeral(message) || message.content?._ !== 'messageVideo') return undefined;
  const video = message.content.video;
  return withPreview(mediaFile(video?.video, mediaMime(video?.mime_type, video?.file_name), 'video', video?.file_name, 'Vídeo de Telegram'), video?.thumbnail, video?.minithumbnail);
}
/** `NativeSnapshot.java:402`: el vídeo circular no tiene mime propio que preguntar, es `video/mp4` y se llama «Videomensaje». */
export function messageVideoNoteMedia(message: Td): WebMedia | undefined {
  if (ephemeral(message) || message.content?._ !== 'messageVideoNote') return undefined;
  const note = message.content.video_note;
  return withPreview(mediaFile(note?.video, 'video/mp4', 'video', 'Videomensaje', 'Videomensaje'), note?.thumbnail, note?.minithumbnail);
}
/** `NativeSnapshot.java:404`: la portada del álbum es la miniatura del audio, no una talla del archivo. */
export function messageAudioMedia(message: Td): WebMedia | undefined {
  if (ephemeral(message) || message.content?._ !== 'messageAudio') return undefined;
  const audio = message.content.audio;
  return withPreview(mediaFile(audio?.audio, mediaMime(audio?.mime_type, audio?.file_name), 'audio', audio?.file_name, 'Audio de Telegram'), audio?.album_cover_thumbnail, audio?.album_cover_minithumbnail);
}
/** `NativeSnapshot.java:405`: la nota de voz se registra sin miniatura, con el nombre fijo y el ogg por defecto. */
export function messageVoiceNoteMedia(message: Td): WebMedia | undefined {
  if (ephemeral(message) || message.content?._ !== 'messageVoiceNote') return undefined;
  const voice = message.content.voice_note;
  return mediaFile(voice?.voice, mediaMime(voice?.mime_type, 'voice.ogg'), 'audio', 'Nota de voz', 'Nota de voz');
}
/**
 * `NativeSnapshot.contentMedia` (`NativeSnapshot.java:396-405`) en el mismo orden de decisión que el puente: foto,
 * sticker, animación, vídeo, videomensaje, documento, audio y nota de voz. Cada brazo mira su propio
 * `messageContent` y devuelve nulo si no es el suyo, así que un mensaje sigue teniendo una sola pieza de medios.
 */
export function messageMedia(message: Td): WebMedia | undefined {
  return messagePhotoMedia(message) ?? messageStickerMedia(message) ?? messageAnimationMedia(message)
    ?? messageVideoMedia(message) ?? messageVideoNoteMedia(message) ?? messageDocumentMedia(message)
    ?? messageAudioMedia(message) ?? messageVoiceNoteMedia(message);
}
/** El techo de `NativeSnapshot.java:464`: ninguna talla más ancha que 640 píxeles entra en la competencia. */
export const LINK_PREVIEW_WIDTH = 640;
/**
 * La foto de un eslabón, leída como la recorre el puente (`NativeSnapshot.java:464`): `best` arranca en
 * `sizes[0]` y solo cambia por una talla de ancho positivo que quepa en 640 y sea más ancha que la llevada, así que
 * sin ninguna talla que quepa se queda la primera —la más pequeña de la escalera, que es como Android pinta la
 * tarjeta de un artículo con un solo `photoSize`—. Se registra el archivo de esa talla, con la miniatura embebida de
 * `photo.minithumbnail` y sin escalera de variantes: a diferencia de `chatPhotoMedia`, la tarjeta no permite subir
 * de talla, porque el puente no le da ninguna.
 */
export function linkPreviewPhotoMedia(photo: Td | undefined, label: string): WebMedia | undefined {
  const sizes: Td[] = Array.isArray(photo?.sizes) ? photo.sizes : [];
  if (!sizes.length) return undefined;
  let best = sizes[0];
  for (const size of sizes) if (size.width > 0 && size.width <= LINK_PREVIEW_WIDTH && size.width > best.width) best = size;
  if (fileId(best?.photo) <= 0) return undefined;
  const mini = miniPhoto(photo?.minithumbnail?.data);
  return { ...mediaName(label, best), ...(mini ? { minithumbnail: mini } : {}) };
}
/**
 * El brazo de vídeo de `NativeSnapshot.storyMedia` (`NativeSnapshot.java:426`): el archivo del `StoryVideo` con el mime
 * que el puente fija a mano —`media.register(video.video,"video/mp4","video","Video de historia")`, sin mirar el mime
 * que Telegram anuncia— viaja con su carátula y su fotograma embebido. Anunciado con `kind:'video'`, `collectPublishedMedia`
 * le guarda su ficha de documento (`web-images.ts:418`) y `/media/:id` lo devuelve por `stream` (`tdlib.ts:2163`), el
 * único de sus dos brazos que no le pide a los bytes la firma de una imagen ni se queda en el `415` de `:386`. Lo que
 * no tiene `video.video` no tiene archivo que anunciar, y ahí el puente devuelve nulo igual que con la foto sin tallas.
 */
export function storyVideoMedia(video: Td | undefined): WebMedia | undefined {
  return withPreview(mediaFile(video?.video, 'video/mp4', 'video', 'Video de historia', 'Video de historia'), video?.thumbnail, video?.minithumbnail);
}
