import { type TdValue } from './web-text';

/**
 * La ronda FF sube al gateway las guardas con las que Android deja en mano un archivo nuevo: las tres de `problem`
 * (`MessageMediaEdit.java:81-86`) y la del vale que no es de esta conversación, que en el puente es `CHANGED` de
 * `NativeBridge.java:4711`. El brazo que las consume es `message.edit.media` de `web-operations.ts:3189`, y la pantalla
 * que las promete es el diálogo de `replaceMessageMedia` (`App.tsx:1184`): «si el mensaje está en un álbum, Telegram no
 * deja cambiarlo por otro tipo que no sea foto o vídeo». Antes de FF el gateway leía el mensaje, sacaba el pie y
 * escribía `editMessageMedia` sin preguntar ninguna de las cuatro, así que la frase vivía en el diálogo y no en el
 * servidor: la guarda la saltaba cualquiera que llamara al método a mano.
 *
 * **El orden no es decorativo.** `:82` mira primero la forma del mensaje —sin medio de los cinco de `currentKind`
 * (`MessageMediaEdit.java:53-60`) no hay nada que preguntar—, `:83` después lo que Telegram concede, y `:84` al final
 * la restricción del álbum, «que solo tiene sentido sobre un mensaje que ya admite el cambio» (el comentario de
 * `:79`). Importa porque las tres frases son distintas y la pantalla enseña la que toque: un mensaje de texto no es
 * un mensaje que Telegram no deje editar, y decirlo con la segunda frase mandaría a la persona a pelearse con un
 * permiso que nunca existió. El orden se copia tal cual, con sus tres `if` en el mismo sitio.
 *
 * **La cuarta guarda, que en el puente no vive en el mismo archivo.** `:4711` rechaza el vale cuando no existe, cuando
 * es de otra cuenta o cuando está pegado a otro chat, y las tres salen con la misma frase, `CHANGED`
 * (`MessageMediaEdit.java:47`). En la web el vale vive en el almacén de la sesión —una carpeta por cuenta, y `uploadOf`
 * (`web-operations.ts:364`) ya niega el token que no está—, así que cuenta y ausencia quedan cubiertas antes de llegar
 * aquí; lo que no estaba cubierto es el sello de conversación, que `share.import` pone con `upload.chat` en `:1689` y
 * que ningún brazo leía. Solo se comprueba cuando el vale viene sellado: los del panel de adjuntos no llevan sello, y
 * un sello vacío no es otra conversación.
 *
 * **Un `mime` que la web llamaría foto.** `kindOf` (`web-uploads.ts:73-82`) clasifica cualquier `image/*` como foto, y
 * el puente (`wantedKind`, `MessageMediaEdit.java:67-74`) solo llama foto a `image/jpeg`, `image/png` e
 * `image/webp`: un HEIC o un SVG entran como documento. La guarda usa la regla del puente, que es la más estricta de
 * las dos, y por eso coincide con el teléfono justo donde importa —dentro de un álbum, `photo↔video`
 * (`exchangeableInAlbum`, `:89-91`) es la única pareja que se admite y un documento no entra en ninguna—. Fuera del
 * álbum ninguna de las dos reglas corta nada y el contenido se construye con la clase que ya eligió el navegador.
 *
 * **Dónde se separa la web del teléfono.** La pregunta de `can_edit_media` sigue siendo la pregunta de
 * `canEditMedia` (`TdApi.java:54713`), y aquí se hace después de leer el mensaje y antes de escribir, que es el orden inverso al
 * del puente: Android arma el contenido nuevo antes de preguntar y por eso su `:4712` va delante de `:4715`, mientras
 * que la web ya tiene el contenido construido dentro de la llamada de `:3157` y no necesita el archivo para decidir.
 * No hay reintento ni cola: si alguna de las cuatro falla, el brazo lanza `TelegramGatewayError` en 400, `run`
 * (`App.tsx:228`) lo coge y `report` (`App.tsx:175`) lo deja como aviso en pantalla, que es exactamente como se ve la
 * frase en el teléfono. Y ninguna de las cuatro toca el mensaje: la negativa se responde antes de que
 * `EditMessageMedia` (`TdApi.java:120729`) llegue a Telegram.
 */

/** Los cinco medios de `MessageMediaEdit.java:32-36`, más el vacío de `:38`. */
export const MEDIA_PHOTO = 'photo';
export const MEDIA_VIDEO = 'video';
export const MEDIA_ANIMATION = 'animation';
export const MEDIA_AUDIO = 'audio';
export const MEDIA_DOCUMENT = 'document';
export const MEDIA_NONE = '';

/** Las cuatro frases del puente: `REFUSED` de `:41`, `NOT_MEDIA` de `:43`, `ALBUM_TYPE` de `:45`, `CHANGED` de `:47`. */
export const MEDIA_REFUSED = 'Telegram no permite cambiar el medio de este mensaje.';
export const MEDIA_NOT_MEDIA = 'Este mensaje no tiene un medio que se pueda sustituir.';
export const MEDIA_ALBUM_TYPE = 'Dentro de un álbum solo se puede cambiar una foto por un vídeo, o un vídeo por una foto.';
export const MEDIA_CHANGED = 'La conversación cambió. Vuelve a elegir el archivo.';

/** Los cinco contenidos que `EditMessageMedia` admite de verdad, los mismos del conjunto de `web-operations.ts:1475`. */
const EDITABLE = new Set(['messagePhoto', 'messageVideo', 'messageAnimation', 'messageAudio', 'messageDocument']);
const PHOTOS = new Set(['image/jpeg', 'image/png', 'image/webp']);
const KIND_OF: Record<string, string> = { messagePhoto: MEDIA_PHOTO, messageVideo: MEDIA_VIDEO, messageAnimation: MEDIA_ANIMATION, messageAudio: MEDIA_AUDIO, messageDocument: MEDIA_DOCUMENT };

/** `MessageMediaEdit.currentKind:53-60`: todo lo demás —texto, nota de voz, videomensaje, sticker, encuesta— sale vacío. */
export function currentKindOf(content: TdValue | undefined): string {
  return EDITABLE.has(String(content?._ ?? '')) ? KIND_OF[String(content?._)] : MEDIA_NONE;
}

/** `MessageMediaEdit.wantedKind:67-74`: el GIF es animación, cualquier vídeo es vídeo, cualquier audio es audio y el resto es documento. */
export function wantedKindOf(mime: unknown): string {
  const value = String(mime ?? '').toLowerCase();
  if (value === 'image/gif') return MEDIA_ANIMATION;
  if (PHOTOS.has(value)) return MEDIA_PHOTO;
  if (value.startsWith('video/')) return MEDIA_VIDEO;
  if (value.startsWith('audio/')) return MEDIA_AUDIO;
  return MEDIA_DOCUMENT;
}

/** `exchangeableInAlbum:89-91`: la única pareja que puede intercambiarse dentro de un álbum, en los dos sentidos. */
export function exchangeableInAlbum(current: string, wanted: string): boolean {
  return (current === MEDIA_PHOTO || current === MEDIA_VIDEO) && (wanted === MEDIA_PHOTO || wanted === MEDIA_VIDEO);
}

/** `problem:81-86` entero, con sus tres ramas en el orden del puente; sale la frase o sale nada. */
export function mediaEditProblem(canEditMedia: boolean, current: string, wanted: string, albumId: number): string | undefined {
  if (current === MEDIA_NONE) return MEDIA_NOT_MEDIA;
  if (!canEditMedia) return MEDIA_REFUSED;
  if (albumId !== 0 && !exchangeableInAlbum(current, wanted)) return MEDIA_ALBUM_TYPE;
  return undefined;
}

/** `NativeBridge.java:4711`, la mitad que en la web depende del sello: sin sello el vale es del panel de adjuntos. */
export function staleUpload(stamp: unknown, target: string): string | undefined {
  const chat = String(stamp ?? '');
  return chat !== '' && chat !== target ? MEDIA_CHANGED : undefined;
}
