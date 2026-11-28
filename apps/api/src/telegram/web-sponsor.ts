import { photoMedia, thumbnailMedia, type WebMedia, type WebSponsored } from '@wrgram/telegram';
import { TelegramGatewayError } from './tdlib';
import type { TdValue } from './web-text';

/**
 * Los anuncios patrocinados existen en Android (`TdSession.fetchSponsoredMessages` y la tarjeta de
 * `NativeSnapshot`) y la interfaz ya los pinta, pero el navegador solo puede enseñar lo que TDLib devuelve
 * como imagen: un patrocinado en vídeo o con audio se lista sin medio, no se disfraza de foto.
 */
export const SPONSORED_GONE = 'El anuncio ya no está disponible.';
export const SPONSORED_NOT_ACTIVE = 'El anuncio no pertenece a la conversación abierta.';
export const SPONSORED_NO_LINK = 'Telegram no publicó el enlace de este anuncio.';
/** `TdSession.fetchSponsoredMessages`: el único aviso que Android deja leer cuando Telegram no contestó. */
export const SPONSORED_UNAVAILABLE = 'Los anuncios patrocinados no están disponibles ahora.';
export const SPONSORED_PREMIUM_HIDE = 'Telegram requiere Premium para ocultar todos los mensajes patrocinados.';
export const SPONSORED_FAILED = 'Telegram no pudo tramitar la solicitud. El anuncio puede haber caducado.';
export const SPONSORED_STEP = 'Esta opción del anuncio no está disponible.';
/** `NativeBridge.setSponsoredSettings`: desactivar los patrocinados es un privilegio de cuenta Premium. */
export const SPONSORED_PREMIUM_SETTING = 'Telegram solo permite desactivar los mensajes patrocinados a las cuentas Premium.';
export const SPONSORED_ACCOUNT = 'La cuenta cambió. Vuelve a abrir este ajuste.';
export const SPONSORED_OPTION_STALE = 'Las opciones del anuncio caducaron. Vuelve a abrir el aviso.';
export const SPONSORED_BAD_OPTION = 'Elige una de las opciones que te mostró Telegram.';

/** `TdSession.openChat`: TDLib solo devuelve patrocinados en canales y en chats con bots. */
export function supportsSponsored(chat: TdValue | undefined, bot: boolean): boolean {
  if (!chat?.type) return false;
  if (chat.type._ === 'chatTypePrivate') return bot;
  return chat.type._ === 'chatTypeSupergroup' && chat.type.is_channel === true;
}

/** `NativeSnapshot.contentCaption`: el texto del patrocinado viene en el contenido, no en un campo suelto. */
function adCaption(content: TdValue | undefined): string {
  if (!content) return '';
  if (content._ === 'messageText') return String(content.text?.text ?? '');
  return String((typeof content.caption?.text === 'string' ? content.caption.text : content.caption?.text?.text) ?? ''); // `FormattedText.text` es la cadena pelada; la forma anidada la usan las pruebas ya cribadas
}

/**
 * `NativeSnapshot.contentMedia` recortado a lo que el navegador puede pintar: la foto del patrocinado y, en
 * un vídeo o una animación, su portada fija. El archivo multimedia en sí no tiene reproductor web.
 */
function adMedia(content: TdValue | undefined): WebMedia | undefined {
  if (!content) return undefined;
  if (content._ === 'messagePhoto') return photoMedia(content.photo, 'Foto patrocinada');
  if (content._ === 'messageVideo') return thumbnailMedia(content.video?.thumbnail, 'Anuncio de Telegram');
  if (content._ === 'messageAnimation') return thumbnailMedia(content.animation?.thumbnail, 'Anuncio de Telegram');
  return undefined;
}

/** `NativeSnapshot`: cada anuncio se proyecta con el chat que lo pidió, que es el único donde puede pulsarse. */
export function projectSponsored(chatId: string, ads: TdValue[]): WebSponsored[] {
  return ads.map(ad => {
    const media = adMedia(ad.content);
    return {
      id: String(ad.message_id ?? ''),
      chatId,
      title: String(ad.title ?? ''),
      text: adCaption(ad.content),
      label: ad.is_recommended === true ? 'Recomendado' : 'Patrocinado',
      button: String(ad.button_text ?? ''),
      info: String(ad.additional_info ?? ''),
      canReport: ad.can_be_reported === true,
      ...(ad.sponsor ? { sponsor: String(ad.sponsor.info ?? '') } : {}),
      ...(media ? { media } : {}),
    };
  });
}

/**
 * `ExternalLinks.open` en Android: la dirección la publica Telegram dentro del anuncio, así que se relee con
 * las mismas condiciones que el navegador exige después: http o https, sin credenciales y corta.
 */
export function sponsorLink(ad: TdValue | undefined): string {
  const url = String(ad?.sponsor?.url ?? '').trim();
  if (!url || url.length > 2048) return '';
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return '';
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
  if (parsed.username || parsed.password) return '';
  return parsed.href;
}

/** `ReportPolicy.sponsoredStep`: los cinco pasos que Telegram publica, con el nombre que usa el puente. */
export function sponsoredStep(result: TdValue): 'reported' | 'hidden' | 'premium' | 'failed' | 'options' {
  if (result?._ === 'reportSponsoredResultOk') return 'reported';
  if (result?._ === 'reportSponsoredResultAdsHidden') return 'hidden';
  if (result?._ === 'reportSponsoredResultPremiumRequired') return 'premium';
  if (result?._ === 'reportSponsoredResultFailed') return 'failed';
  if (result?._ === 'reportSponsoredResultOptionRequired') return 'options';
  throw new TelegramGatewayError(400, SPONSORED_STEP);
}

/** `ReportPolicy.options`: Telegram no publica más de cien y ninguna opción puede venir vacía. */
export const REPORT_OPTIONS = 100;
const OPTION_ID_BYTES = 4096;
const OPTION_TEXT = 256;

/**
 * Las opciones que la pantalla puede ofrecer. El identificador real se queda en el puente: la interfaz recibe
 * la posición, nunca los bytes que habría que devolver para que TDLib tramitara la denuncia.
 */
export function sponsoredOptions(result: TdValue): { title: string; options: { index: number; text: string }[]; ids: string[] } {
  const raw = Array.isArray(result.options) ? result.options : [];
  const options: { index: number; text: string }[] = [], ids: string[] = [];
  for (const option of raw.slice(0, REPORT_OPTIONS)) {
    const id = String(option?.id ?? '');
    const text = String(option?.text ?? '').trim();
    if (!id || id.length > OPTION_ID_BYTES || !text) continue;
    options.push({ index: ids.length, text: text.slice(0, OPTION_TEXT) });
    ids.push(id);
  }
  return { title: String(result.title ?? '').slice(0, 256), options, ids };
}

/**
 * Una denuncia a medias: el paso que Telegram pidió elegir, congelado con la cuenta, el chat y el anuncio que
 * lo generaron. Sin esto la web enviaría a TDLib un identificador fabricado por quien abre la consola.
 */
export type WebSponsoredReport = {
  owner: string; chat: string; id: string; ids: string[]; expiresAt: number;
};

/** `SponsoredReportFlow.alive`: el flujo nativo caduca a los 280 s; la web corta antes, como sus otros pasos. */
export const REPORT_TTL = 120_000;
export const REPORT_FLOWS = 8;

/** Un identificador de paso vale mientras sea el del anuncio que lo pidió, en la misma cuenta y conversación. */
export function sameReport(flow: WebSponsoredReport, owner: string, chat: string, id: string): boolean {
  return flow.owner === owner && flow.chat === chat && flow.id === id && flow.expiresAt > Date.now();
}

/** La tabla no crece sola: el flujo más viejo sale cuando pasan de ocho, igual que los lotes inline. */
export function rememberReport<T>(cache: Map<string, T>, token: string, value: T): void {
  cache.set(token, value);
  while (cache.size > REPORT_FLOWS) {
    const oldest = cache.keys().next();
    if (oldest.done) break;
    cache.delete(oldest.value);
  }
}

/** `AccountSafetyPolicy.sponsoredSettings`: sin Premium el ajuste no existe, y lo que Telegram calla cuenta como activo. */
export function sponsoredSettingsDto(premium: boolean, enabled: boolean): { premium: boolean; canDisable: boolean; enabled: boolean } {
  return { premium, canDisable: premium, enabled: !premium || enabled };
}
