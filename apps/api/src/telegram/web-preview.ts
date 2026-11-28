import { linkPreviewPhotoMedia, thumbnailMedia, type WebMedia } from '@wrgram/telegram';
import type { TdValue } from './web-text';

/**
 * La ronda FB baja al gateway la tarjeta que `NativeSnapshot.java:227` escribe bajo la clave `preview` de la fila:
 * el título, el sitio y el resumen que Telegram ya traía dentro del `messageText`, más la foto recortada. No hay
 * ninguna llamada: la vista previa viene pegada al mensaje —`TdApi.java:48425` declara `linkPreview` dentro de
 * `MessageText` (`TdApi.java:48417`)—, así que proyectar la fila no cuesta un viaje a la red.
 *
 * **Las dos guardias del puente.** La clave solo existe si el contenido es `messageText` y si el chat delante no es
 * secreto (`:227`, con `chat.type`), y ninguna de las dos decide nada sobre el texto: un mensaje con vista previa en
 * un chat secreto sigue teniendo su eslabón, simplemente Android no lo pinta. La otra guardia —la del contenido
 * temporal— vive en la sesión web, que es donde ya se calcula la marca, igual que en `thread` y en `forward`.
 *
 * **La guardia del archivo.** `:227` cierra su rama de foto con `if(restricted){protect(image);image.put("exportable",false);}`,
 * y `NativeSnapshot.java:167` es `!message.canBeSaved || chat.hasProtectedContent || chat.type instanceof ChatTypeSecret`. El chat secreto ya
 * echa la tarjeta entera, así que a la foto le quedan las dos señales de contenido protegido: la fila la marca como no exportable y
 * `MediaView.tsx:213` deja de ofrecer la salida, como en el teléfono. Lo que no viaja es el `protect` de `:469`, que es el registro de
 * ids de `NativeMediaStore.java:128` en el aparato: su equivalente web es el candado del descargador, no un campo de la fila.
 *
 * **Los tres recortes.** El título corta en 240 caracteres y la descripción en 700, ambos con el punto suspensivo
 * de `NativeSnapshot.java:552`; el sitio no se recorta, porque el puente lo pone tal cual. Es el mismo recorte que
 * Android aplica a la pastilla de servicio y a la cita respondida, y no el `limit` sin puntos que comparte el resto
 * del gateway: la tarjeta se lee igual en las dos plataformas, punto suspensivo incluido.
 */

export const PREVIEW_TITLE = 240;
export const PREVIEW_TEXT = 700;
/** El nombre con el que el puente apunta el archivo, en sus dos ramas: `NativeSnapshot.java:464` y `:466`. */
export const PREVIEW_NAME = 'Vista previa del enlace';

const clip = (value: string, size: number): string => (value.length > size ? `${value.slice(0, size)}…` : value);

export interface LinkPreviewCard { title: string; site: string; description: string; photo?: WebMedia }

/**
 * `NativeSnapshot.java:462-467`, con sus dos ramas y el orden del puente: si el tipo trae una de las tres
 * fotos (`article.photo`, `photo.photo`, `embeddedVideoPlayer.thumbnail`) se recorre su escalera y la rama del
 * recorte animado no se consulta; si no, se mira el `thumbnail` del vídeo, la animación, el documento o la portada
 * del álbum. Una foto sin tallas ni siquiera llega al registro, porque el puente la abandona con su `return null`.
 */
export function linkPreviewPhoto(type: TdValue | undefined): WebMedia | undefined {
  const kind = String(type?._ ?? '');
  if (kind === 'linkPreviewTypeArticle' || kind === 'linkPreviewTypePhoto' || kind === 'linkPreviewTypeEmbeddedVideoPlayer') {
    const photo = kind === 'linkPreviewTypeEmbeddedVideoPlayer' ? type?.thumbnail : type?.photo;
    return Array.isArray(photo?.sizes) && photo.sizes.length ? linkPreviewPhotoMedia(photo, PREVIEW_NAME) : undefined;
  }
  const thumb = kind === 'linkPreviewTypeVideo' ? type?.video?.thumbnail
    : kind === 'linkPreviewTypeAnimation' ? type?.animation?.thumbnail
      : kind === 'linkPreviewTypeDocument' ? type?.document?.thumbnail
        : kind === 'linkPreviewTypeAudio' ? type?.audio?.album_cover_thumbnail : undefined;
  return thumbnailMedia(thumb, PREVIEW_NAME);
}

/** La tarjeta de `NativeSnapshot.java:227`, con sus dos recortes, su sitio sin medir y su foto no exportable. */
export function linkPreviewCard(link: TdValue | undefined, restricted = false): LinkPreviewCard | undefined {
  if (!link) return undefined;
  const photo = linkPreviewPhoto(link.type);
  return {
    title: clip(String(link.title ?? ''), PREVIEW_TITLE),
    site: String(link.site_name ?? ''),
    description: clip(String(link.description?.text ?? ''), PREVIEW_TEXT),
    ...(photo ? { photo: restricted ? { ...photo, exportable: false } : photo } : {}),
  };
}

/** Las dos señales de contenido protegido que le quedan a la foto cuando el chat secreto ya no echó la tarjeta. */
const protectedContent = (message: TdValue | undefined, chat: TdValue | undefined): boolean =>
  message?.can_be_saved === false || chat?.has_protected_content === true;

/** Las tres guardias del puente, leídas del mensaje: el contenido de texto, el chat no secreto y el archivo cerrado. */
export function linkPreview(message: TdValue | undefined, chat: TdValue | undefined): LinkPreviewCard | undefined {
  const content = message?.content;
  if (content?._ !== 'messageText') return undefined;
  if (chat && chat.type?._ === 'chatTypeSecret') return undefined;
  return linkPreviewCard(content.link_preview, protectedContent(message, chat));
}
