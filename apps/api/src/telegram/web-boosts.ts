import { TelegramGatewayError } from './tdlib';
import { LINK_NOT_SUPER } from './web-links';
import { type TdValue } from './web-text';

/**
 * La ronda V baja al gateway la proyección de `BoostsPolicy.java`: los seis métodos de impulsos que
 * `apps/mobile-ui/src/BoostsPanel.tsx` pide por RPC. El puente no devuelve nunca el objeto de TDLib: lo serializa
 * en camelCase (`:42-62` los espacios, `:69-92` el estado, `:94-124` las ventajas, `:126-129` el enlace) y esa es la
 * forma que declaró `contract.ts:110-116` y que la pantalla recorre. La web contestaba el JSON crudo de TDLib, que
 * viene en snake_case y con otras claves, así que ninguna de las cuatro pestañas del panel leía nada: la de
 * «Tus espacios» se caía en el primer render porque pedía `value.items` y la respuesta era un array.
 *
 * **Los espacios libres los calcula la política, no Telegram.** `TdApi.ChatBoostSlot` (`TdApi.java:12448-12468`)
 * trae `slotId`, `currentlyBoostedChatId`, `startDate`, `expirationDate` y `cooldownUntilDate` — no trae ninguna
 * clave de disponibilidad. `BoostsPolicy.slot:42-51` la saca de ahí: `inUse` es que el chat impulsado no sea cero,
 * `available` es «no en uso y el descanso ya pasó» y `expired` solo se escribe si el impulso estaba en uso y su
 * vencimiento ya quedó atrás. Copiar la respuesta tal cual habría dejado el panel diciendo «0 de 0 espacios».
 *
 * **Las negativas del payload.** `:19` «Elige entre 1 y 64 espacios de boost.» (ni vacía ni mayor que los meses de
 * Premium), `:24-27` «Espacio de boost no válido.» (entero entre 0 y 64) y `:28` «Hay espacios de boost repetidos.».
 * `:36` añade «Nivel de boost no válido.» para el nivel, que en el puente va de 1 a `MAX_LEVEL` (12) mientras la web
 * admitía de 0 a 100. Las cinco salen antes del `try` del brazo y llegan al visitante con su frase; lo que cae dentro
 * del `try` se convierte en la negativa del propio brazo, que es lo que hace `catch (Exception ignored)` en `:4449`.
 *
 * **El chat, solo supergrupos.** `NativeBridge.java:4444-4448` resuelve `target(p)` y corta antes de consultar
 * Telegram con la misma frase que ya usaba el enlace de impulso desde la ronda del portón. El puente lee el chat de
 * su memoria; la sesión web no lo guarda, así que el guarda cuesta un `getChat` y por eso va detrás del identificador.
 */

/** `BoostsPolicy.java:14-15`: Telegram no da más espacios que meses de Premium pagados, ni más niveles que doce. */
export const BOOST_MAX_SLOTS = 64;
export const BOOST_MAX_LEVEL = 12;

/** `BoostsPolicy.java:19`, la lista vacía o pasada de los sesenta espacios. */
export const BOOST_SLOTS_RANGE = `Elige entre 1 y ${BOOST_MAX_SLOTS} espacios de boost.`;
/** `BoostsPolicy.java:24-27`, un miembro que no es entero o se sale del rango. */
export const BOOST_SLOT_BAD = 'Espacio de boost no válido.';
/** `BoostsPolicy.java:28`. */
export const BOOST_SLOT_DUP = 'Hay espacios de boost repetidos.';
/** `BoostsPolicy.java:36`. */
export const BOOST_LEVEL_BAD = 'Nivel de boost no válido.';

/** Las seis negativas del `catch`, una por brazo de `NativeBridge.java:4449-4457`. */
export const BOOST_STATUS_FAILED = 'No se pudo leer el estado de impulsos del chat.';
export const BOOST_SLOTS_FAILED = 'No se pudieron leer tus espacios de impulso.';
export const BOOST_FEATURES_FAILED = 'No se pudieron leer las ventajas por nivel de impulso.';
export const BOOST_LEVEL_FAILED = 'No se pudieron leer las ventajas de ese nivel.';
export const BOOST_LINK_FAILED = 'No se pudo generar el enlace de impulso del chat.';
export const BOOST_APPLY_FAILED = 'Telegram no confirmó los espacios de impulso.';

/** `NativeSnapshot.limit(...,512)` sobre el enlace y `NativeBridge.java:4456` sobre el título del diálogo. */
export const BOOST_URL_LIMIT = 512;

function bad(message: string): never { throw new TelegramGatewayError(400, message); }
function failed(message: string): never { throw new TelegramGatewayError(502, message); }
/** Lo que el puente no deja nombrar: su `catch (Exception ignored)` tapa la frase de la política y responde la suya. */
function unusable(message: string): never { throw new Error(message); }

/** Un entero de TDLib: lo que no llega o no es número vale cero, que es lo que vale en el binding de Java. */
const int = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? Math.trunc(value) : 0);
/** Un `long` de TDLib viaja en número o en texto; cero es «no hay nada», y así lo lee `String.valueOf` del puente. */
const longText = (value: unknown): string => (typeof value === 'number' && Number.isFinite(value) ? String(Math.trunc(value))
  : typeof value === 'string' && /^-?\d{1,20}$/.test(value.trim()) ? value.trim() : '0');
/** `params.optBoolean("channel")` de `:40`: lo que no sea `true` a secas cuenta como falso. */
export const boostChannel = (params: TdValue): boolean => params.channel === true;

/**
 * `BoostsPolicy.slot:42-51`. La disponibilidad no viene de Telegram: se calcula contra el reloj de la cuenta, como la
 * calcula el puente con su `System.currentTimeMillis()/1000`.
 */
export function boostSlot(slot: TdValue, now: number): TdValue {
  if (!slot) unusable(BOOST_SLOT_BAD);
  const boosted = longText(slot.currently_boosted_chat_id);
  const inUse = boosted !== '0';
  const expiration = int(slot.expiration_date);
  const item: TdValue = {
    slotId: int(slot.slot_id), chatId: boosted, startDate: int(slot.start_date), expirationDate: expiration,
    cooldownUntilDate: int(slot.cooldown_until_date), inUse, available: !inUse && int(slot.cooldown_until_date) <= now,
  };
  if (inUse && expiration > 0 && expiration <= now) item.expired = true;
  return item;
}

/** `BoostsPolicy.slots:53-62`: `{total, available, items}`. Un hueco en la respuesta del puente no se filtra:
 * `slot(null)` revienta en `:43` y el brazo lo traduce por su cuenta, igual que hace `catch (Exception ignored)`. */
export function boostSlots(value: TdValue, now: number): TdValue {
  const items = (Array.isArray(value?.slots) ? value.slots : []).map((slot: TdValue) => boostSlot(slot, now));
  return { total: items.length, available: items.filter((slot: TdValue) => slot.available).length, items };
}

/** `BoostsPolicy.percentage:64-67`: un porcentaje que no es finito o es negativo vale cero, y nadie pasa de cien. */
export function boostPercentage(value: unknown): number {
  const raw = typeof value === 'number' ? value : Number.NaN;
  if (!Number.isFinite(raw) || raw < 0) return 0;
  return raw > 100 ? 100 : raw;
}

/** `BoostsPolicy.status:69-92`, con los sorteos prepagados de `:79-89` y el enlace recortado a quinientos doce. */
export function boostStatus(status: TdValue): TdValue {
  if (!status) unusable('Estado de boost no válido.');
  const item: TdValue = {
    level: int(status.level), boostCount: int(status.boost_count),
    currentLevelBoostCount: int(status.current_level_boost_count), nextLevelBoostCount: int(status.next_level_boost_count),
    giftCodeBoostCount: int(status.gift_code_boost_count), premiumMemberCount: int(status.premium_member_count),
    premiumMemberPercentage: boostPercentage(status.premium_member_percentage),
    appliedSlotIds: (Array.isArray(status.applied_slot_ids) ? status.applied_slot_ids : []).map(int),
  };
  const url = String(status.boost_url ?? '');
  if (url) item.boostUrl = url.slice(0, BOOST_URL_LIMIT);
  const source = Array.isArray(status.prepaid_giveaways) ? status.prepaid_giveaways : [];
  const giveaways = source.filter((entry: TdValue) => entry).map((entry: TdValue) => {
    const prize = entry.prize ?? {};
    const giveaway: TdValue = { id: longText(entry.id), winnerCount: int(entry.winner_count), boostCount: int(entry.boost_count), paymentDate: int(entry.payment_date) };
    if (prize._ === 'giveawayPrizePremium') giveaway.monthCount = int(prize.month_count);
    if (prize._ === 'giveawayPrizeStars') giveaway.starCount = int(prize.star_count);
    return giveaway;
  });
  if (giveaways.length) item.giveaways = giveaways;
  return item;
}

/** `BoostsPolicy.levelFeatures:94-106`: las quince claves que `contract.ts:114` declara para un nivel. */
export function boostLevelFeatures(value: TdValue): TdValue {
  if (!value) unusable('Nivel de ventajas no válido.');
  return {
    level: int(value.level), storyPerDayCount: int(value.story_per_day_count),
    customEmojiReactionCount: int(value.custom_emoji_reaction_count), titleColorCount: int(value.title_color_count),
    profileAccentColorCount: int(value.profile_accent_color_count), accentColorCount: int(value.accent_color_count),
    chatThemeBackgroundCount: int(value.chat_theme_background_count),
    canSetProfileBackgroundCustomEmoji: value.can_set_profile_background_custom_emoji === true,
    canSetBackgroundCustomEmoji: value.can_set_background_custom_emoji === true,
    canSetEmojiStatus: value.can_set_emoji_status === true,
    canSetCustomBackground: value.can_set_custom_background === true,
    canSetCustomEmojiStickerSet: value.can_set_custom_emoji_sticker_set === true,
    canEnableAutomaticTranslation: value.can_enable_automatic_translation === true,
    canRecognizeSpeech: value.can_recognize_speech === true,
    canDisableSponsoredMessages: value.can_disable_sponsored_messages === true,
  };
}

const MINIMUM_KEYS: [string, string][] = [
  ['profileBackgroundCustomEmoji', 'min_profile_background_custom_emoji_boost_level'],
  ['backgroundCustomEmoji', 'min_background_custom_emoji_boost_level'],
  ['emojiStatus', 'min_emoji_status_boost_level'],
  ['chatThemeBackground', 'min_chat_theme_background_boost_level'],
  ['customBackground', 'min_custom_background_boost_level'],
  ['customEmojiStickerSet', 'min_custom_emoji_sticker_set_boost_level'],
  ['automaticTranslation', 'min_automatic_translation_boost_level'],
  ['speechRecognition', 'min_speech_recognition_boost_level'],
  ['sponsoredMessageDisable', 'min_sponsored_message_disable_boost_level'],
];

/** `BoostsPolicy.features:108-124`: los niveles proyectados y el mínimo de cada ventaja, con sus nueve claves. Un
 * `ChatBoostFeatures` vacío no revienta: el puente guarda todo detrás de `if(value!=null)` y responde vacío. */
export function boostFeatures(value: TdValue): TdValue {
  const levels = (Array.isArray(value?.features) ? value.features : []).filter((level: TdValue) => level).map(boostLevelFeatures);
  const minimum: TdValue = {};
  for (const [key, field] of MINIMUM_KEYS) minimum[key] = int(value?.[field]);
  return { levels, minimum };
}

/** `BoostsPolicy.link:126-129`: el enlace recortado a quinientos doce y la marca de público que `contract.ts:116` pide. */
export function boostLink(value: TdValue): TdValue {
  if (!value) unusable('Enlace de boost no válido.');
  return { link: String(value.link ?? '').slice(0, BOOST_URL_LIMIT), isPublic: value.is_public === true };
}

/** `BoostsPolicy.slotIds:17-32`: de uno a sesenta enteros de 0 a 64, sin repetir. */
export function boostSlotIds(value: unknown): number[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > BOOST_MAX_SLOTS) bad(BOOST_SLOTS_RANGE);
  const seen = new Set<number>();
  const slots: number[] = [];
  for (const item of value) {
    if (typeof item !== 'number' || !Number.isInteger(item)) bad(BOOST_SLOT_BAD);
    if (item < 0 || item > BOOST_MAX_SLOTS) bad(BOOST_SLOT_BAD);
    if (seen.has(item)) bad(BOOST_SLOT_DUP);
    seen.add(item);
    slots.push(item);
  }
  return slots;
}

/** `BoostsPolicy.level:34-38`: lo que no sea un nivel de 1 a 12 no se le pide a Telegram. */
export function boostLevel(value: unknown): number {
  const level = int(value);
  if (level < 1 || level > BOOST_MAX_LEVEL) bad(BOOST_LEVEL_BAD);
  return level;
}

/**
 * `NativeBridge.boostChat:4444-4448`: el chat del brazo se resuelve con el `id` que manda la pantalla y solo vale si
 * es un supergrupo. Sin esta guarda el `boostChat` llegaba a TDLib con un chat privado y el error crujía de vuelta.
 */
export async function boostTarget(invoke: (query: TdValue) => Promise<TdValue>, target: string): Promise<string> {
  const chat = await invoke({ _: 'getChat', chat_id: target });
  if (chat?.type?._ !== 'chatTypeSupergroup') bad(LINK_NOT_SUPER);
  return target;
}

/** El reloj que `BoostsPolicy` usa para el descanso y el vencimiento, en segundos de época. */
export const boostNow = (): number => Math.floor(Date.now() / 1000);

/**
 * El `try` de cada brazo del puente (`NativeBridge.java:4449-4457`): lo que la política no puede serializar se
 * responde con la negativa del brazo. Las frases de `BoostsPolicy` para un valor nulo se quedan dentro, tapadas por el
 * `catch (Exception ignored)` de Java, que es lo que reproduce esta envoltura.
 */
export function boostTry<T>(frase: string, body: () => T): T {
  try { return body(); } catch { return failed(frase); }
}
