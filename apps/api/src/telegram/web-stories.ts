import { TelegramGatewayError } from './tdlib';
import type { WebOperationContext } from './web-operations';
import type { WebUpload } from './web-uploads';
import type { TdValue } from './web-text';

/**
 * Historias de la web: la segunda mitad de `NativeBridge.java:447-487`.
 *
 * **Qué se copia.** Android abre un selector del sistema (`:447` y `:448`), prepara el archivo en el aparato
 * (`StoryPhotoProcessor.java`, `VideoStoryProcessor.java`), pregunta si se puede publicar
 * (`prepareStoryAudience`, `:451`), traduce la negativa de Telegram con las siete frases de `:452`, monta el
 * diálogo de revisión (`:453-461`) y escribe el `PostStory` de `:469-472`. La primera mitad —elegir el archivo,
 * recortarlo y subirlo— le toca al navegador, así que este módulo empieza donde empieza el puente: recibe el
 * vale de la subida ya terminada y hace la comprobación de audiencia, el diálogo validado y la publicación.
 *
 * **Qué no viaja.** Ninguna ruta del aparato: el archivo lo escribe el almacén de subidas de la sesión y aquí
 * solo se lee su `path` ya resuelto, como en `account.photo.pick`. Ningún bitmap ni ningún códec: la foto sale
 * recortada a 1080 × 1920 por el navegador, que es lo que TDLib exige, y el vídeo se sube tal cual, igual que
 * Android, que tampoco lo re-codifica.
 *
 * **Dónde se separa.** `VideoStoryProcessor.java:56` saca `silent` del metadato «HAS_AUDIO» del aparato y
 * `:55` la duración exacta del códec; el navegador no puede leer si un MP4 tiene pista de audio, así que la
 * pantalla lo pregunta y manda el booleano, y la duración llega redondeada a segundos. Se dice en la nota de
 * la ronda y en la propia pantalla, no se disimula.
 */
/** `StoryPhotoProcessor.java:41-43`: recorte centrado a la razón 1080/1920 y escala exacta a ese tamaño. */
const FOTO_ANCHO = 1080, FOTO_ALTO = 1920;
/** `StoryPhotoProcessor.java:47`: tras bajar la calidad a 60 la foto sigue teniendo que caber en diez megas. */
const FOTO_MAX = 10 * 1024 * 1024;
/** `VideoStoryProcessor.java:15` y `:62`: veinte megas y de un minuto a sesenta segundos. */
const VIDEO_MAX = 20 * 1024 * 1024;
/** `NativeBridge.java:456`: el campo del pie lleva `InputFilter.LengthFilter(1024)`. */
const PIE_MAX = 1024;
/** `NativeBridge.java:457` con su `LengthFilter(200)` y la comprobación del `:467`. */
const ENLACE_MAX = 200;
const ENLACE = /^(https?:\/\/|tg:\/\/).{3,}$/i;
/** `NativeBridge.java:469`: medio segundo de vídeo como portada, el número que pasa el puente. */
const PORTADA = 0.5;
/** `NativeBridge.java:472`: el `86400` del `PostStory`, o sea las «24 horas» del mensaje del diálogo. */
const VIGENCIA = 86400;

/** Las siete clases de `CanPostStoryResult` del TDLib que usa el puente; la primera no es una negativa. */
const LÍMITES: Record<string, string> = {
  canPostStoryResultPremiumNeeded: 'Telegram indica que hace falta Premium para publicar otra historia.',
  canPostStoryResultBoostNeeded: 'Telegram indica que este chat necesita más boosts para publicar historias.',
  canPostStoryResultActiveStoryLimitExceeded: 'Alcanzaste el límite de historias activas de Telegram.',
  canPostStoryResultWeeklyLimitExceeded: 'Alcanzaste el límite semanal de historias de Telegram.',
  canPostStoryResultMonthlyLimitExceeded: 'Alcanzaste el límite mensual de historias de Telegram.',
  canPostStoryResultLiveStoryIsActive: 'Termina la historia en vivo antes de publicar otra.',
};
/** El `return` final de `storyPostLimit` (`NativeBridge.java:452`) para todo lo que no tenga frase propia. */
export const STORY_NO_PERMITE = 'Telegram no permite publicar una historia ahora.';

/** `NativeBridge.java:452`: la negativa de Telegram se traduce entera, sin dejar la cadena en inglés. */
export function storyPostLimit(result: TdValue | null | undefined): string {
  return LÍMITES[String(result?._ ?? '')] ?? STORY_NO_PERMITE;
}

const rechazo = (message: string): never => { throw new TelegramGatewayError(400, message); };

/** Los valores ya publicados, para que el margen de `:485` no se pueda usar de doble publicación. */
const publicadas = new Set<string>();

/** `NativeBridge.java:465`: el pie se recorta a mil veinticuatro y se manda sin entidades, como en Android. */
function captionOf(params: TdValue): TdValue {
  const value = typeof params.text === 'string' ? params.text.trim().slice(0, PIE_MAX) : '';
  return { _: 'formattedText', text: value, entities: [] };
}

/** `NativeBridge.java:467`: el enlace del área, con su comprobación antes de armar el `AreaPosition` de `:471`. */
function areasOf(value: unknown): TdValue | null {
  const url = typeof value === 'string' ? value.trim() : '';
  if (!url) return null;
  if (url.length > ENLACE_MAX || !ENLACE.test(url)) rechazo('El enlace debe empezar por http://, https:// o tg://.');
  return {
    _: 'inputStoryAreas',
    areas: [{
      _: 'inputStoryArea',
      position: { _: 'areaPosition', x_percentage: 50, y_percentage: 84, width_percentage: 72, height_percentage: 8, rotation_angle: 0, corner_radius_percentage: 2 },
      type: { _: 'inputStoryAreaTypeLink', url },
    }],
  };
}

/** `NativeBridge.java:458`: los tres botones del grupo, con «Mis contactos» marcada al montar. */
function privacyOf(value: unknown): TdValue {
  const key = value === undefined || value === null || value === '' ? 'contacts' : String(value);
  if (key === 'close') return { _: 'storyPrivacySettingsCloseFriends' };
  if (key === 'everyone' || key === 'contacts') return { _: `storyPrivacySettings${key === 'everyone' ? 'Everyone' : 'Contacts'}`, except_user_ids: [] };
  return rechazo('Elige una audiencia para la historia.');
}

/** `StoryPhotoProcessor.java:41-47`: la foto ya viene recortada y codificada por el navegador; aquí se comprueba. */
function photoContent(upload: WebUpload): TdValue {
  if (upload.kind !== 'photo') rechazo('Selecciona una imagen.');
  if (upload.mime !== 'image/jpeg') rechazo('La historia de foto se publica en JPEG, que es como la codifica el navegador.');
  if (upload.width !== FOTO_ANCHO || upload.height !== FOTO_ALTO) rechazo(`La foto de historia debe medir ${FOTO_ANCHO} × ${FOTO_ALTO} píxeles.`);
  if (upload.size > FOTO_MAX) rechazo('La foto de historia supera 10 MB tras optimizarla.');
  return { _: 'inputStoryContentPhoto', photo: { _: 'inputFileLocal', path: upload.path }, added_sticker_file_ids: [] };
}

/** `VideoStoryProcessor.java:33-62`: el archivo se sube tal cual, con las cuatro comprobaciones del procesador. */
function videoContent(upload: WebUpload, params: TdValue): TdValue {
  if (upload.kind !== 'video') rechazo('Selecciona un vídeo MP4.');
  if (!upload.size) rechazo('El vídeo está vacío.');
  if (upload.size > VIDEO_MAX) rechazo('El vídeo supera 20 MB.');
  const duration = Number(upload.duration ?? 0);
  if (duration < 1 || duration > 60) rechazo('La historia de vídeo debe durar entre 1 y 60 segundos.');
  return {
    _: 'inputStoryContentVideo', video: { _: 'inputFileLocal', path: upload.path }, added_sticker_file_ids: [],
    duration, cover_frame_timestamp: PORTADA, is_animation: params.silent === true, // `:469`: Android encaja el silencio en el quinto campo posicional, que TDLib llama `is_animation`; se copia con su nombre y su sitio.
  };
}

/**
 * `NativeBridge.java:451` y `:464-472`: primero se re-checkea la audiencia contra Telegram y solo entonces sale
 * el `PostStory`. El archivo NO se borra al terminar: `deferStoryFiles` (`:486`) lo retrasa quince minutos por el
 * comentario de `:485` —TDLib sigue leyendo la ruta después de que la función devuelva—, así que aquí se queda
 * hasta que la tienda de subidas lo retire por su propio plazo. Para que ese margen no permita publicar dos
 * veces el mismo vale, el token queda anotado como gastado. Si Telegram falla, el vale sigue vivo: el diálogo de
 * Android re-habilita el botón (`:478`) y deja reintentar sin volver a elegir archivo.
 *
 * El tipo de historia no viene en los parámetros: lo dice el nombre, como en `:447` (`createPhotoStory`) y `:448`
 * (`createVideoStory`), que son dos funciones del puente y no una con bandera.
 */
export async function postStory(
  context: WebOperationContext,
  method: string,
  params: TdValue,
  take: (context: WebOperationContext, value: unknown) => WebUpload,
): Promise<boolean> {
  const kind = method === 'story.create.video' ? 'video' : 'photo';
  const owner = context.selfId();
  if (!owner) rechazo('Espera a que tu cuenta termine de conectar para publicar historias.'); // `NativeBridge.java:447`: `requireAccount()`.
  const upload = take(context, params.token);
  const content = kind === 'photo' ? photoContent(upload) : videoContent(upload, params);
  const caption = captionOf(params);
  const areas = areasOf(params.link);
  const privacy = privacyOf(params.audience);
  const saved = await context.invoke({ _: 'createPrivateChat', user_id: owner, force: false });
  const chat = String(saved?.id ?? '');
  if (!chat) rechazo('Telegram no devolvió «Mensajes guardados», que es donde se publica la historia.');
  const allowed = await context.invoke({ _: 'canPostStory', chat_id: Number(chat) });
  if (allowed?._ !== 'canPostStoryResultOk') throw new TelegramGatewayError(403, storyPostLimit(allowed));
  if (publicadas.has(upload.token)) rechazo('Esta historia ya se publicó. Elige el archivo otra vez si quieres repetir.');
  await context.invoke({
    _: 'postStory', chat_id: Number(chat), content, areas, caption, privacy_settings: privacy,
    album_ids: null, active_period: VIGENCIA, from_story_full_id: null, is_posted_to_chat_page: false, protect_content: false,
  });
  if (publicadas.size > 200) publicadas.clear();
  publicadas.add(upload.token);
  await context.refreshChat(chat);
  return true;
}
