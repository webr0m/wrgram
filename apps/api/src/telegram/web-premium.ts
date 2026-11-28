import { TelegramGatewayError } from './tdlib';
import type { TdValue } from './web-text';

/**
 * La pantalla de Premium no pinta `TdApi.PremiumFeature`: pinta clave y etiqueta, y la clave es lo que
 * permite volver a preguntar por un límite concreto. `StarsPolicy` de Android escribe esa pareja una vez
 * —`featureKey`/`featureLabel`, `limitKey`/`limitLabel`— y la hoja web no puede ir por libre: si aquí se
 * inventa una clave, el botón de recargar de cada límite se queda sin nada que mandar a `premium.limit`.
 * Lo que la schema de TDLib 1.8.69 no menciona se nombra «no reconocido», que es lo que hace la tabla de
 * Android por defecto, en vez de traducir por encima de lo que Telegram ha dicho.
 */
const fail: (message: string) => never = (message) => { throw new TelegramGatewayError(400, message); };

/** `StarsPolicy.featureKey`: los 30 estados que la schema describe, y ninguno inventado. */
const FEATURE_KEYS: Record<string, string> = {
  premiumFeatureIncreasedLimits: 'increasedLimits',
  premiumFeatureIncreasedUploadFileSize: 'uploadSize',
  premiumFeatureImprovedDownloadSpeed: 'downloadSpeed',
  premiumFeatureVoiceRecognition: 'voiceRecognition',
  premiumFeatureDisabledAds: 'disabledAds',
  premiumFeatureUniqueReactions: 'uniqueReactions',
  premiumFeatureUniqueStickers: 'uniqueStickers',
  premiumFeatureCustomEmoji: 'customEmoji',
  premiumFeatureAdvancedChatManagement: 'advancedChatManagement',
  premiumFeatureProfileBadge: 'profileBadge',
  premiumFeatureEmojiStatus: 'emojiStatus',
  premiumFeatureAnimatedProfilePhoto: 'animatedProfilePhoto',
  premiumFeatureForumTopicIcon: 'forumTopicIcon',
  premiumFeatureAppIcons: 'appIcons',
  premiumFeatureRealTimeChatTranslation: 'realTimeTranslation',
  premiumFeatureUpgradedStories: 'upgradedStories',
  premiumFeatureChatBoost: 'chatBoost',
  premiumFeatureAccentColor: 'accentColor',
  premiumFeatureBackgroundForBoth: 'backgroundForBoth',
  premiumFeatureSavedMessagesTags: 'savedMessagesTags',
  premiumFeatureMessagePrivacy: 'messagePrivacy',
  premiumFeatureLastSeenTimes: 'lastSeenTimes',
  premiumFeatureBusiness: 'business',
  premiumFeatureMessageEffects: 'messageEffects',
  premiumFeatureChecklists: 'checklists',
  premiumFeaturePaidMessages: 'paidMessages',
  premiumFeatureProtectPrivateChatContent: 'protectPrivateContent',
  premiumFeatureTextComposition: 'textComposition',
  premiumFeatureRichMessages: 'richMessages',
};

/** `StarsPolicy.featureLabel`: la frase en español que ve la lista, clave por clave. */
const FEATURE_LABELS: Record<string, string> = {
  increasedLimits: 'Límites ampliados',
  uploadSize: 'Archivos de hasta 4 GB',
  downloadSpeed: 'Descarga sin límite de velocidad',
  voiceRecognition: 'Transcripción de voz y vídeo',
  disabledAds: 'Sin anuncios patrocinados',
  uniqueReactions: 'Reacciones adicionales',
  uniqueStickers: 'Stickers exclusivos',
  customEmoji: 'Emojis personalizados en cualquier chat',
  advancedChatManagement: 'Gestión avanzada de chats',
  profileBadge: 'Insignia en el perfil',
  emojiStatus: 'Estado emoji junto a tu nombre',
  animatedProfilePhoto: 'Foto de perfil animada',
  forumTopicIcon: 'Iconos personalizados en temas de foro',
  appIcons: 'Iconos de aplicación alternativos',
  realTimeTranslation: 'Traducción de chats en tiempo real',
  upgradedStories: 'Historias ampliadas',
  chatBoost: 'Impulsos para canales',
  accentColor: 'Color de perfil y nombre',
  backgroundForBoth: 'Fondo de chat para ambas partes',
  savedMessagesTags: 'Etiquetas en mensajes guardados',
  messagePrivacy: 'Privacidad de mensajes de voz',
  lastSeenTimes: 'Última vez visto con más detalle',
  business: 'Funciones de Telegram Business',
  messageEffects: 'Efectos de mensaje',
  checklists: 'Listas de tareas',
  paidMessages: 'Mensajes de pago',
  protectPrivateContent: 'Protección del contenido en chats privados',
  textComposition: 'Estilos de redacción',
  richMessages: 'Mensajes enriquecidos',
};

const UNKNOWN_FEATURE = 'Ventaja no reconocida por esta versión';
const UNKNOWN_LIMIT = 'Límite no reconocido por esta versión';

/** `StarsPolicy.limitType`: la clave del botón y el constructor de la schema, en las dos direcciones. */
const LIMIT_KEYS: Record<string, string> = {
  premiumLimitTypeSupergroupCount: 'supergroupCount',
  premiumLimitTypePinnedChatCount: 'pinnedChatCount',
  premiumLimitTypeCreatedPublicChatCount: 'createdPublicChatCount',
  premiumLimitTypeSavedAnimationCount: 'savedAnimationCount',
  premiumLimitTypeFavoriteStickerCount: 'favoriteStickerCount',
  premiumLimitTypeChatFolderCount: 'chatFolderCount',
  premiumLimitTypeChatFolderChosenChatCount: 'chatFolderChosenChatCount',
  premiumLimitTypePinnedArchivedChatCount: 'pinnedArchivedChatCount',
  premiumLimitTypePinnedSavedMessagesTopicCount: 'pinnedSavedMessagesTopicCount',
  premiumLimitTypeMessageTextLength: 'messageTextLength',
  premiumLimitTypeCaptionLength: 'captionLength',
  premiumLimitTypeBioLength: 'bioLength',
  premiumLimitTypeChatFolderInviteLinkCount: 'chatFolderInviteLinkCount',
  premiumLimitTypeShareableChatFolderCount: 'shareableChatFolderCount',
  premiumLimitTypeActiveStoryCount: 'activeStoryCount',
  premiumLimitTypeWeeklyPostedStoryCount: 'weeklyPostedStoryCount',
  premiumLimitTypeMonthlyPostedStoryCount: 'monthlyPostedStoryCount',
  premiumLimitTypeStoryCaptionLength: 'storyCaptionLength',
  premiumLimitTypeStorySuggestedReactionAreaCount: 'storySuggestedReactionAreaCount',
  premiumLimitTypeSimilarChatCount: 'similarChatCount',
  premiumLimitTypeOwnedBotCount: 'ownedBotCount',
  premiumLimitTypeCustomTextCompositionStyleCount: 'customTextCompositionStyleCount',
};

const LIMIT_LABELS: Record<string, string> = {
  supergroupCount: 'Grupos y canales unidos',
  pinnedChatCount: 'Chats fijados',
  createdPublicChatCount: 'Chats públicos propios',
  savedAnimationCount: 'GIF guardados',
  favoriteStickerCount: 'Stickers favoritos',
  chatFolderCount: 'Carpetas de chats',
  chatFolderChosenChatCount: 'Chats por carpeta',
  pinnedArchivedChatCount: 'Chats fijados en el archivo',
  pinnedSavedMessagesTopicCount: 'Temas fijados en mensajes guardados',
  messageTextLength: 'Longitud de un mensaje',
  captionLength: 'Longitud de un pie de foto',
  bioLength: 'Longitud de la biografía',
  chatFolderInviteLinkCount: 'Enlaces de invitación por carpeta',
  shareableChatFolderCount: 'Carpetas compartibles',
  activeStoryCount: 'Historias activas',
  weeklyPostedStoryCount: 'Historias por semana',
  monthlyPostedStoryCount: 'Historias por mes',
  storyCaptionLength: 'Longitud del pie de una historia',
  storySuggestedReactionAreaCount: 'Áreas de reacción en historias',
  similarChatCount: 'Chats similares',
  ownedBotCount: 'Bots propios',
  customTextCompositionStyleCount: 'Estilos de redacción propios',
};

/** `premiumSourceSettings` es el origen que Android usa siempre: la hoja de ajustes, no un anuncio. */
export const PREMIUM_FEATURES_SOURCE: TdValue = { _: 'premiumSourceSettings' };

export const featureKey = (feature: TdValue | undefined): string => FEATURE_KEYS[String(feature?._ ?? '')] ?? 'unsupported';
export const featureLabel = (key: string): string => FEATURE_LABELS[key] ?? UNKNOWN_FEATURE;
export const limitKey = (type: TdValue | undefined): string => LIMIT_KEYS[String(type?._ ?? '')] ?? 'unsupported';
export const limitLabel = (key: string): string => LIMIT_LABELS[key] ?? UNKNOWN_LIMIT;

/** `StarsPolicy.limit`: la cifra de Telegram con la clave que la pantalla usa para volver a pedirla. */
export function premiumLimitDto(limit: TdValue): TdValue {
  const key = limitKey(limit.type);
  return { key, label: limitLabel(key), defaultValue: Number(limit.default_value) || 0, premiumValue: Number(limit.premium_value) || 0 };
}

/** `StarsPolicy.features`: dos listas ya traducidas, sin `TdApi` de por medio. */
export function premiumFeaturesDto(value: TdValue): TdValue {
  return {
    features: (value.features ?? []).filter((feature: TdValue) => feature).map((feature: TdValue) => {
      const key = featureKey(feature);
      return { key, label: featureLabel(key) };
    }),
    limits: (value.limits ?? []).filter((limit: TdValue) => limit).map(premiumLimitDto),
  };
}

/** `StarsPolicy.limitType`: sin clave reconocida no hay consulta que mandar, y se dice antes. */
export function premiumLimitType(key: string): TdValue {
  const entry = Object.entries(LIMIT_KEYS).find(([, name]) => name === key);
  if (!entry) fail('Límite de Premium no válido.');
  return { _: entry[0] };
}

/** `paidMessageRevenue`: la schema responde `starCount` con un solo número, y eso es lo que se pinta. */
export const paidRevenueDto = (value: TdValue): TdValue => ({ starCount: Number(value.star_count) || 0 });

/** `SetChatPaidMessageStarCount`: el techo lo pone Telegram, no una cifra que alguien recuerde. */
export const paidMessagesMax = (option: unknown): number => {
  const max = Number(option);
  if (!Number.isSafeInteger(max) || max < 0) fail('Telegram no ha dicho cuál es el precio máximo de los mensajes de pago.');
  return max;
};
