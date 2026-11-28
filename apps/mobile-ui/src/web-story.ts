import { choose, upload, videoSize } from './web-attachments';

/**
 * Ronda ED: la mitad del navegador de la historia, o sea `NativeBridge.java:447-450` más los dos procesadores.
 *
 * **Qué es.** Android atiende la foto con `createPhotoStory` (`NativeBridge.java:447`) y el vídeo con `createVideoStory` (`:448`)
 * lanzando un selector del sistema, preparando el archivo en el aparato (`StoryPhotoProcessor.prepare`, `VideoStoryProcessor.prepare`)
 * y abriendo desde el propio puente el diálogo de revisión (`:453-461`), que termina en el `PostStory` de `:472`.
 * El puente del navegador no pinta diálogos ni escribe en disco, así que el viaje se parte en dos con la misma
 * costumbre que `account.photo.pick` y `chat.photo.pick`: esta mitad elige, recorta y sube y devuelve un vale;
 * la otra mitad, con el nombre de Android, hace la comprobación de audiencia y la publicación en el gateway.
 *
 * **Qué se copia.** Las reglas de `StoryPhotoProcessor.java`: `image/*` (`:26`), veinte megas de entrada (`:28`),
 * ningún lado mayor de doce mil píxeles (`:34`), recorte centrado a la razón 1080/1920 y escala justa a ese
 * tamaño (`:41-43`), la escalera de calidad de 90 en pasos de diez hasta 60 con su techo de diez megas (`:46-47`)
 * y la miniatura de 270 × 480 del diálogo (`:48`). Y las de `VideoStoryProcessor.java`: `video/*` (`:33`), veinte
 * megas (`:35` y `:46`), archivo no vacío (`:48`), de un minuto a sesenta segundos (`:62`) y vista previa (`:63`).
 *
 * **Qué no viaja, y por qué.** El selector es un `<input type=file>` del propio navegador (`:447`/`:448`), no un
 * `ActivityResultLauncher`; el `inSampleSize` de `:35` no hace falta —el navegador decodifica y el `drawImage`
 * recorta en el mismo paso—; el EXIF lo endereza `imageOrientation: 'from-image'` en vez de la matriz de `:38-40`;
 * y el directorio privado de `:44`, con su frase «No se pudo preparar el almacenamiento local.», no existe: el
 * archivo se sostiene en memoria hasta que lo recoge la subida. La miniatura del vídeo reutiliza el fotograma de
 * la confirmación de adjuntos (320 px de ancho) en lugar del rectángulo exacto de `:58`, porque aquí es un adorno
 * del diálogo: la portada real se la pide Telegram al archivo cuando arma el `InputStoryContentVideo` de `:469`.
 * Lo que el navegador no puede saber es si el MP4 tiene pista de audio (`:56`) ni las dimensiones sin decodificar
 * de `:34`, así que el silencio lo pregunta la pantalla y las medidas las lee el propio navegador. El selector de
 * foto lleva `accept="image/*"` sin `capture`: qué fuentes ofrecer con ese filtro —galería, cámara o las dos— lo
 * decide el navegador, que es quien tiene el aparato delante; Android fija las dos en `pickImageOrCameraForStory`.
 * Y mientras `:449` y `:450` funden cualquier fallo de preparación en una sola frase con su diálogo, aquí cada
 * rechazo del procesador llega con su propio texto al aviso de la pantalla, que es lo que Android muestra por
 * medio del `Toast` de `MainActivity`.
 */
/** `StoryPhotoProcessor.java:43`: adonde se recorta y se escala la foto, en ese orden. */
const FOTO_ANCHO = 1080, FOTO_ALTO = 1920;
/** `StoryPhotoProcessor.java:28` y `VideoStoryProcessor.java:15`: veinte megas antes de tocar el archivo. */
const ENTRADA_MAX = 20 * 1024 * 1024;
/** `StoryPhotoProcessor.java:46-47`: diez megas ya codificada, con la calidad bajando de diez en diez. */
const FOTO_CODIDA_MAX = 10 * 1024 * 1024;
/** `StoryPhotoProcessor.java:34`: ningún lado puede pasar de doce mil píxeles. */
const LADO_MAX = 12_000;
/** `StoryPhotoProcessor.java:46`: `int quality=90` y el `while(quality>=60)`. */
const CALIDAD = 90, CALIDAD_MINIMA = 60;

export interface StoryDraft {
  kind: 'photo' | 'video';
  token: string;
  name: string;
  size: number;
  mime: string;
  preview?: string;
  duration?: number;
}

/** `:35-37` y `:39-40`: un `BitmapFactory` con la orientación del EXIF ya aplicada. */
async function decodificar(file: File): Promise<ImageBitmap> {
  if (typeof createImageBitmap !== 'function') throw new Error('Este navegador no puede preparar la imagen de historia.');
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
  if (!bitmap) throw new Error('No se pudo decodificar la imagen.');
  if (!bitmap.width || !bitmap.height || bitmap.width > LADO_MAX || bitmap.height > LADO_MAX) {
    bitmap.close?.();
    throw new Error('Las dimensiones de la imagen no son válidas.'); // `:34`.
  }
  return bitmap;
}

/** Un lienzo del tamaño pedido, con lo que cada llamador pinte dentro. */
function lienzo(ancho: number, alto: number, pintar: (ctx: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = ancho;
  canvas.height = alto;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Este navegador no puede preparar la imagen de historia.');
  pintar(ctx);
  return canvas;
}

/** `:46`: Android escribe el JPEG y mira `output.length()`; aquí se mira el tamaño del dato codificado. */
function codificado(canvas: HTMLCanvasElement, quality: number): Uint8Array<ArrayBuffer> {
  const base64 = /;base64,(.*)$/.exec(canvas.toDataURL('image/jpeg', quality))?.[1] ?? '';
  const bin = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(bin.length));
  for (let index = 0; index < bin.length; index += 1) bytes[index] = bin.charCodeAt(index);
  return bytes;
}

/** `StoryPhotoProcessor.java:23-49`: la foto del aparato llega, la de Telegram sale. */
async function prepararFoto(file: File): Promise<StoryDraft> {
  if (!file.type.startsWith('image/')) throw new Error('Selecciona una imagen.'); // `:26`.
  if (file.size > ENTRADA_MAX) throw new Error('La imagen supera 20 MB.'); // `:28`.
  const bitmap = await decodificar(file);
  try {
    const razon = FOTO_ANCHO / FOTO_ALTO; // `:41`.
    let ancho = bitmap.width, alto = bitmap.height, x = 0, y = 0;
    if (ancho / alto > razon) { ancho = Math.round(alto * razon); x = Math.floor((bitmap.width - ancho) / 2); } // `:42`: división entera, el medio píxel sobrante se va por la izquierda.
    else { alto = Math.round(ancho / razon); y = Math.floor((bitmap.height - alto) / 2); }
    const recortada = lienzo(FOTO_ANCHO, FOTO_ALTO, ctx => ctx.drawImage(bitmap, x, y, ancho, alto, 0, 0, FOTO_ANCHO, FOTO_ALTO)); // `:43`.
    let calidad = CALIDAD, datos = codificado(recortada, calidad); // `:46`.
    while (datos.length > FOTO_CODIDA_MAX && calidad > CALIDAD_MINIMA) { calidad -= 10; datos = codificado(recortada, calidad); }
    if (datos.length > FOTO_CODIDA_MAX) throw new Error('La foto de historia supera 10 MB tras optimizarla.'); // `:47`.
    const preview = recortada.toDataURL('image/jpeg', 0.8); // `:48`.
    const item = await upload(new File([datos], 'historia.jpg', { type: 'image/jpeg' }), false);
    return { kind: 'photo', token: item.token, name: item.name, size: item.size, mime: item.mime, preview };
  } finally {
    bitmap.close?.();
  }
}

/** `VideoStoryProcessor.java:26-66`: el archivo se sube tal cual, como lo copia Android sin re-codificar. */
async function prepararVideo(file: File): Promise<StoryDraft> {
  if (!file.type.startsWith('video/')) throw new Error('Selecciona un vídeo MP4.'); // `:33`.
  if (file.size > ENTRADA_MAX) throw new Error('El vídeo supera 20 MB.'); // `:35` y `:46`.
  if (!file.size) throw new Error('El vídeo está vacío.'); // `:48`.
  const medido = await videoSize(file).catch(() => { throw new Error('No se pudo leer el vídeo.'); }); // `:43`.
  const segundos = medido.exact ?? medido.duration; // El realce sin redondear: `0.6 s` no cabe, igual que en `:62`.
  if (segundos < 1 || segundos > 60) throw new Error('La historia de vídeo debe durar entre 1 y 60 segundos.'); // `:62`.
  const item = await upload(file, false);
  return {
    kind: 'video', token: item.token, name: item.name, size: item.size, mime: item.mime, duration: segundos,
    ...(medido.thumbnail ? { preview: medido.thumbnail } : {}), // `:63` exige la vista previa; aquí su ausencia no corta la historia.
  };
}

/**
 * `NativeBridge.java:447-450`: abrir el selector, preparar el archivo y devolver lo que el diálogo de revisión
 * necesita. Cancelar (`:449` con `uri == null`) no es un error: sale `null` y la pantalla se cierra sin publicar.
 */
export async function prepareStory(kind: 'photo' | 'video'): Promise<StoryDraft | null> {
  const [file] = await choose(false, kind, false);
  if (!file) return null;
  return kind === 'video' ? await prepararVideo(file) : await prepararFoto(file);
}

/** El mismo `story.create.*` de Android, elegido por el tipo que se está preparando. */
export const storyMethod = (kind: 'photo' | 'video'): string => kind === 'video' ? 'story.create.video' : 'story.create.photo';
