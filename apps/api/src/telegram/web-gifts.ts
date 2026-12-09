import { TelegramGatewayError } from './tdlib';
import { recorta, type TdValue } from './web-text'; // `recorta` es `NativeSnapshot.limit`; `limit`, la poda de los tokens opacos

/**
 * Regalos de Telegram Star: copia de `GiftsPolicy.java` sobre los campos de TDLib. La pantalla ya sabe
 * leer estas formas (`CatalogGift`, `ReceivedGiftItem`, `GiftUpgradePreview` del contrato), así que lo que
 * cambia aquí respecto al puente de Android es solo de dónde se lee cada campo, no qué se envía. Desde la ronda HH lo que una persona lee —título, nombre, fondo, moneda, remitente, texto, motivo (`GiftsPolicy.java:76`, `:88`, `:89`, `:95`, `:97`, `:112`, `:136`, `:139`, `:167`, `:177`)— sale por `recorta`, que es `NativeSnapshot.limit` con su punto suspensivo, y `limit` se queda con lo que no se lee: el `nextOffset` de `:158` y los `receivedGiftId` de `:125` y `:214`, que el teléfono también cierra con punto pero que aquí se cortan sin marca, porque un token adornado con «…» es la llamada que va a fallar a la página siguiente.
 */
const MAX_PAGE = 100;
const MAX_PINNED = 64;
/** `gift_text_length_max` es un ajuste de TDLib; 500 se queda por debajo de cualquier valor publicado. */
const MAX_TEXT = 500;

const limit = (value: string, size: number) => (value.length > size ? value.slice(0, size) : value);
// Anotada como variable para que TypeScript la trate como salida real y estreche los tipos tras su llamada.
const fail: (message: string) => never = (message) => { throw new TelegramGatewayError(400, message); };

/** Un `receivedGiftId` es un token opaco de Telegram: nunca sale del puente como otra cosa que una cadena acotada. */
export function giftReceivedId(value: unknown): string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(value)) fail('Identificador de regalo no válido.');
  return value;
}

export function giftReceivedIds(value: unknown): string[] {
  const rows = Array.isArray(value) ? value : [];
  if (rows.length < 1 || rows.length > MAX_PINNED) fail(`Elige entre 1 y ${MAX_PINNED} regalos.`);
  const ids: string[] = [];
  for (const item of rows) {
    const id = giftReceivedId(item);
    if (!ids.includes(id)) ids.push(id);
  }
  return ids;
}

export function giftOffset(value: unknown): string {
  const raw = typeof value === 'string' ? value : '';
  return limit(raw, 256);
}

export function giftPage(value: unknown): number {
  const size = value === undefined ? 20 : Number(value);
  if (!Number.isSafeInteger(size) || size < 1 || size > MAX_PAGE) fail(`Elige entre 1 y ${MAX_PAGE} regalos por página.`);
  return size;
}

/** Solo los filtros que TDLib puede responder: una vista desconocida pide todo en vez de fingir que filtra. */
export function giftFilters(params: TdValue, owner: TdValue, size: number, offset: string): TdValue {
  const query: TdValue = { _: 'getReceivedGifts', owner_id: owner, offset, limit: size, sort_by_price: params.sort === true };
  const view = typeof params.view === 'string' ? params.view : 'all';
  if (view === 'saved') query.exclude_unsaved = true;
  else if (view === 'unsaved') query.exclude_saved = true;
  else if (view === 'upgradable') query.exclude_non_upgradable = true;
  else if (view === 'upgraded') query.exclude_upgradable = true;
  else if (view === 'colors') query.exclude_without_colors = true;
  else if (view !== 'all') fail('Ese filtro de regalos no existe en Telegram.');
  return query;
}

/** Los colores de TDLib son enteros 0xRRGGBB; el navegador solo entiende cadenas hexadecimales. */
const hex = (value: number) => `#${((value & 0xff_ffff) >>> 0).toString(16).toUpperCase().padStart(6, '0')}`;

export function giftColors(colors: TdValue | undefined): TdValue | undefined {
  if (!colors) return undefined;
  return {
    center: hex(Number(colors.center_color) || 0), edge: hex(Number(colors.edge_color) || 0),
    symbol: hex(Number(colors.symbol_color) || 0), text: hex(Number(colors.text_color) || 0),
  };
}

/** TDLib no nombra la rareza común: la que no es de las otras es común, igual que en `GiftsPolicy.rarity`. */
const RARITY: Record<string, string> = {
  upgradedGiftAttributeRarityUncommon: 'uncommon',
  upgradedGiftAttributeRarityRare: 'rare', upgradedGiftAttributeRarityEpic: 'epic',
  upgradedGiftAttributeRarityLegendary: 'legendary',
};

export function giftRarity(rarity: TdValue | undefined): string {
  return RARITY[String(rarity?._ ?? '')] ?? 'common';
}

const perMille = (rarity: TdValue | undefined): number =>
  rarity?._ === 'upgradedGiftAttributeRarityPerMille' ? Number(rarity.per_mille) || 0 : 0;

function attribute(name: unknown, rarity: TdValue | undefined, sticker?: TdValue): TdValue {
  const item: TdValue = { name: recorta(String(name ?? ''), 120), rarity: giftRarity(rarity), perMille: perMille(rarity) };
  if (sticker) item.sticker = sticker;
  return item;
}

/** Los datos que hacen único a un regalo mejorado: número de serie, atributos y colores del fondo. */
export function giftUnique(gift: TdValue | undefined, sticker?: TdValue): TdValue {
  const item: TdValue = {
    title: recorta(String(gift?.title ?? ''), 180), name: recorta(String(gift?.name ?? ''), 180),
    number: Number(gift?.number) || 0, totalUpgradedCount: Number(gift?.total_upgraded_count) || 0,
    maxUpgradedCount: Number(gift?.max_upgraded_count) || 0, isPremium: gift?.is_premium === true,
    isCrafted: gift?.is_crafted === true, isBurned: gift?.is_burned === true,
    publisherChatId: String(gift?.publisher_chat_id ?? '0'),
  };
  if (gift?.model) item.model = { ...attribute(gift.model.name, gift.model.rarity), crafted: gift.model.is_crafted === true };
  if (gift?.symbol) item.symbol = attribute(gift.symbol.name, gift.symbol.rarity);
  if (gift?.backdrop) {
    const colors = giftColors(gift.backdrop.colors);
    item.backdrop = {
      id: Number(gift.backdrop.id) || 0, name: recorta(String(gift.backdrop.name ?? ''), 120),
      rarity: giftRarity(gift.backdrop.rarity), perMille: perMille(gift.backdrop.rarity),
      ...(colors ? { colors } : {}),
    };
  }
  if (Number(gift?.value_amount) > 0) {
    item.valueCurrency = recorta(String(gift?.value_currency ?? ''), 8);
    item.valueAmount = Number(gift?.value_amount) || 0;
    item.valueUsdAmount = Number(gift?.value_usd_amount) || 0;
  }
  if (sticker) item.sticker = sticker;
  return item;
}

export function giftModels(values: TdValue[] | undefined, stickerOf: (model: TdValue) => TdValue | undefined): TdValue[] {
  return (values ?? []).map(model => ({ ...attribute(model?.name, model?.rarity), crafted: model?.is_crafted === true, ...(stickerOf(model) ? { sticker: stickerOf(model) } : {}) }));
}

export function giftSymbols(values: TdValue[] | undefined, stickerOf: (symbol: TdValue) => TdValue | undefined): TdValue[] {
  return (values ?? []).map(symbol => {
    const sticker = stickerOf(symbol);
    return attribute(symbol?.name, symbol?.rarity, sticker);
  });
}

export function giftAvailable(value: TdValue, sticker?: TdValue): TdValue {
  const gift = value?.gift;
  if (!gift) fail('Regalo de Telegram no válido.');
  const item: TdValue = {
    id: String(gift.id ?? ''), starCount: Number(gift.star_count) || 0,
    defaultSellStarCount: Number(gift.default_sell_star_count) || 0, upgradeStarCount: Number(gift.upgrade_star_count) || 0,
    upgradeVariantCount: Number(gift.upgrade_variant_count) || 0, hasColors: gift.has_colors === true,
    isPremium: gift.is_premium === true, isForBirthday: gift.is_for_birthday === true,
    nextSendDate: Number(gift.next_send_date) || 0, publisherChatId: String(gift.publisher_chat_id ?? '0'),
    resaleCount: Number(value.resale_count) || 0, minResaleStarCount: Number(value.min_resale_star_count) || 0,
    upgradedTitle: recorta(String(value.title ?? ''), 180),
  };
  if (sticker) item.sticker = sticker;
  return item;
}

export function giftCatalog(items: TdValue[]): TdValue {
  return { gifts: items.filter(Boolean) };
}

/** El `sentGift` envuelve el regalo original o su versión única; de ahí sale `kind` y lo que se puede mejorar. */
export function giftReceivedItem(value: TdValue | undefined, sender: string, sticker?: TdValue): TdValue {
  if (!value) fail('Regalo recibido no válido.');
  const item: TdValue = {
    id: limit(String(value.received_gift_id ?? ''), 64), date: Number(value.date) || 0,
    private: value.is_private === true, saved: value.is_saved === true, pinned: value.is_pinned === true,
    canUpgrade: value.can_be_upgraded === true, canTransfer: value.can_be_transferred === true,
    canDelete: value.can_be_deleted === true, refunded: value.was_refunded === true,
    number: Number(value.unique_gift_number) || 0, sellStarCount: Number(value.sell_star_count) || 0,
    prepaidUpgradeStarCount: Number(value.prepaid_upgrade_star_count) || 0,
    upgradeSeparate: value.is_upgrade_separate === true, transferStarCount: Number(value.transfer_star_count) || 0,
    dropOriginalDetailsStarCount: Number(value.drop_original_details_star_count) || 0,
    nextTransferDate: Number(value.next_transfer_date) || 0, nextResaleDate: Number(value.next_resale_date) || 0,
    exportDate: Number(value.mint_date ?? value.export_date) || 0, collections: (value.collection_ids ?? []).map((id: number) => Number(id) || 0),
  };
  if (sender) item.sender = recorta(sender, 180);
  const senderId = value.sender_id?._ === 'messageSenderUser' ? String(value.sender_id.user_id ?? '')
    : value.sender_id?._ === 'messageSenderChat' ? String(value.sender_id.chat_id ?? '') : '';
  if (senderId) item.senderId = senderId;
  const text = String(value.text?.text ?? '');
  if (text) item.text = recorta(text, MAX_TEXT);
  let kind = 'unknown';
  if (value.gift?._ === 'sentGiftRegular' && value.gift.gift) {
    const gift = value.gift.gift;
    kind = 'regular';
    item.giftId = String(gift.id ?? '');
    item.starCount = Number(gift.star_count) || 0;
    item.upgradeStarCount = Number(gift.upgrade_star_count) || 0;
    item.isPremium = gift.is_premium === true;
  } else if (value.gift?._ === 'sentGiftUpgraded') {
    kind = 'upgraded';
    if (value.gift.gift) item.unique = giftUnique(value.gift.gift, sticker);
  }
  if (sticker && kind !== 'upgraded') item.sticker = sticker;
  item.kind = kind;
  return item;
}

export function giftReceivedPage(value: TdValue | undefined, items: TdValue[]): TdValue {
  return {
    total: Number(value?.total_count) || 0,
    offset: limit(String(value?.next_offset ?? ''), 256),
    notifications: value?.are_notifications_enabled === true,
    gifts: items.filter(Boolean),
  };
}

export function giftCanSend(result: TdValue): TdValue {
  if (result?._ === 'canSendGiftResultOk') return { allowed: true, reason: '' };
  if (result?._ === 'canSendGiftResultFail') return { allowed: false, reason: recorta(String(result.reason?.text ?? ''), 300) };
  return { allowed: false, reason: 'Telegram no permite enviar este regalo ahora.' };
}

export function giftPreview(value: TdValue, models: TdValue[], symbols: TdValue[]): TdValue {
  const row = (price: TdValue) => ({ date: Number(price?.date) || 0, starCount: Number(price?.star_count) || 0 });
  return {
    models, symbols,
    backdrops: (value?.backdrops ?? []).map((backdrop: TdValue) => {
      const colors = giftColors(backdrop?.colors);
      return {
        id: Number(backdrop?.id) || 0, name: recorta(String(backdrop?.name ?? ''), 120),
        rarity: giftRarity(backdrop?.rarity), perMille: perMille(backdrop?.rarity),
        ...(colors ? { colors } : {}),
      };
    }),
    prices: (value?.prices ?? []).map(row),
    nextPrices: (value?.next_prices ?? []).map(row),
  };
}

export function giftUpgradeResult(value: TdValue | undefined, sticker?: TdValue): TdValue {
  if (!value) fail('Telegram no devolvió el regalo mejorado.');
  return {
    id: limit(String(value.received_gift_id ?? ''), 64), saved: value.is_saved === true,
    canTransfer: value.can_be_transferred === true, transferStarCount: Number(value.transfer_star_count) || 0,
    dropOriginalDetailsStarCount: Number(value.drop_original_details_star_count) || 0,
    nextTransferDate: Number(value.next_transfer_date) || 0, nextResaleDate: Number(value.next_resale_date) || 0,
    exportDate: Number(value.mint_date ?? value.export_date) || 0, unique: giftUnique(value.gift, sticker),
  };
}

/** El texto que acompaña el regalo: `GiftsPolicy.message`, con su techo de 500 caracteres. */
export function giftMessage(value: unknown): string {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') fail('El mensaje del regalo no es válido.');
  const clean = value.trim();
  if (clean.length > MAX_TEXT) fail(`El mensaje del regalo no puede superar ${MAX_TEXT} caracteres.`);
  return clean;
}
