import { describe, expect, it } from 'vitest';
import {
  giftAvailable, giftCanSend, giftCatalog, giftFilters, giftMessage, giftModels, giftOffset, giftPage,
  giftPreview, giftReceivedId, giftReceivedIds, giftReceivedItem, giftReceivedPage, giftRarity, giftSymbols, giftUnique, giftUpgradeResult,
} from './web-gifts';

const STICKER = {
  _: 'sticker', emoji: '🧸', width: 512, height: 512, format: { _: 'stickerFormatWebp' },
  sticker: { id: 900, size: 5000 }, thumbnail: { file: { id: 901, size: 800 }, format: { _: 'thumbnailFormatJpeg' } },
};

describe('identificadores y páginas de regalos', () => {
  it('un id de regalo es un token opaco y acotado', () => {
    expect(giftReceivedId('aB3_-x')).toBe('aB3_-x');
    expect(() => giftReceivedId('con espacio')).toThrow(/Identificador de regalo no válido/);
    expect(() => giftReceivedId(12_345)).toThrow(/Identificador de regalo no válido/);
    expect(() => giftReceivedId('x'.repeat(65))).toThrow(/Identificador de regalo no válido/);
  });
  it('los ids a la vez se limitan a 64 y se quedan sin duplicados', () => {
    expect(giftReceivedIds(['r1', 'r1', 'r2'])).toEqual(['r1', 'r2']);
    expect(() => giftReceivedIds([])).toThrow(/Elige entre 1 y 64 regalos/);
    expect(() => giftReceivedIds(Array.from({ length: 65 }, (_item, index) => `r${index}`))).toThrow(/Elige entre 1 y 64/);
    expect(() => giftReceivedIds(['r1', 'no válido'])).toThrow(/Identificador de regalo no válido/);
  });
  it('el cursor viaja como texto recortado y la página tiene techo', () => {
    expect(giftOffset('abc')).toBe('abc');
    expect(giftOffset(undefined)).toBe('');
    expect(giftOffset(12)).toBe('');
    expect(giftOffset('x'.repeat(300))).toHaveLength(256);
    expect(giftPage(undefined)).toBe(20);
    expect(giftPage('40')).toBe(40);
    expect(() => giftPage(0)).toThrow(/Elige entre 1 y 100 regalos por página/);
    expect(() => giftPage(101)).toThrow(/Elige entre 1 y 100/);
    expect(() => giftPage(1.5)).toThrow(/Elige entre 1 y 100/);
  });
  it('cada vista traduce su bandera y una inventada se rechaza', () => {
    const owner = { _: 'messageSenderUser', user_id: 9 };
    expect(giftFilters({ view: 'all', sort: true }, owner, 20, '')).toEqual({
      _: 'getReceivedGifts', owner_id: owner, offset: '', limit: 20, sort_by_price: true,
    });
    const flags: Record<string, string> = {
      saved: 'exclude_unsaved', unsaved: 'exclude_saved', upgradable: 'exclude_non_upgradable',
      upgraded: 'exclude_upgradable', colors: 'exclude_without_colors',
    };
    for (const [view, flag] of Object.entries(flags)) {
      expect(giftFilters({ view }, owner, 20, '')).toEqual({
        _: 'getReceivedGifts', owner_id: owner, offset: '', limit: 20, sort_by_price: false, [flag]: true,
      });
    }
    expect(() => giftFilters({ view: 'recibidos' }, owner, 20, '')).toThrow(/Ese filtro de regalos no existe en Telegram/);
    expect(giftFilters({}, owner, 20, '')).toMatchObject({ sort_by_price: false });
  });
});

describe('lo que Telegram dice de un regalo', () => {
  it('los colores enteros salen en hexadecimal mayúsculo', () => {
    expect(giftUnique({
      title: 'Oso', name: 'OSO', number: 7, total_upgraded_count: 100, max_upgraded_count: 500,
      backdrop: {
        _: 'upgradedGiftBackdrop', id: 5, name: 'Noche', rarity: { _: 'upgradedGiftAttributeRarityPerMille', per_mille: 25 },
        colors: { _: 'upgradedGiftBackdropColors', center_color: 0x11_22_33, edge_color: 0x00_00_00, symbol_color: 0xFF_EE_DD, text_color: 0x0A_0B_0C },
      },
    })).toEqual({
      title: 'Oso', name: 'OSO', number: 7, totalUpgradedCount: 100, maxUpgradedCount: 500,
      isPremium: false, isCrafted: false, isBurned: false, publisherChatId: '0',
      backdrop: {
        id: 5, name: 'Noche', rarity: 'common', perMille: 25,
        colors: { center: '#112233', edge: '#000000', symbol: '#FFEEDD', text: '#0A0B0C' },
      },
    });
  });
  it('la rareza es la palabra que lee la interfaz', () => {
    const cases: [string, string][] = [
      ['upgradedGiftAttributeRarityUncommon', 'uncommon'], ['upgradedGiftAttributeRarityRare', 'rare'],
      ['upgradedGiftAttributeRarityEpic', 'epic'], ['upgradedGiftAttributeRarityLegendary', 'legendary'],
      ['upgradedGiftAttributeRarityPerMille', 'common'], ['otro', 'common'],
    ];
    for (const [type, rarity] of cases) expect(giftRarity({ _: type })).toBe(rarity);
    expect(giftRarity(undefined)).toBe('common');
  });
  it('los atributos llevan nombre cortado, rareza y su sticker', () => {
    expect(giftModels([{ _: 'upgradedGiftModel', name: 'C'.repeat(200), rarity: { _: 'upgradedGiftAttributeRarityPerMille', per_mille: 12 }, is_crafted: true }],
      (model: Record<string, any>) => model.sticker)).toEqual([{ name: `${'C'.repeat(120)}…`, rarity: 'common', perMille: 12, crafted: true }]); // HH: `NativeSnapshot.limit` cierra el nombre con punto.
    expect(giftSymbols([{ _: 'upgradedGiftSymbol', name: 'Estrella', rarity: { _: 'upgradedGiftAttributeRarityRare' }, sticker: STICKER }],
      (symbol: Record<string, any>) => symbol.sticker)).toEqual([{ name: 'Estrella', rarity: 'rare', perMille: 0, sticker: STICKER }]);
    expect(giftModels(undefined, () => undefined)).toEqual([]);
  });
  it('el catálogo plano convierte las tarifas y exige el regalo', () => {
    expect(giftAvailable({ _: 'availableGift', gift: { _: 'gift', id: 300, star_count: 150, upgrade_star_count: 50, has_colors: true, is_premium: true, publisher_chat_id: 7 }, resale_count: 2, title: 'Oso' }, STICKER))
      .toMatchObject({ id: '300', starCount: 150, upgradeStarCount: 50, hasColors: true, isPremium: true, publisherChatId: '7', resaleCount: 2, upgradedTitle: 'Oso', sticker: STICKER });
    expect(() => giftAvailable({ _: 'availableGift' }, STICKER)).toThrow(/Regalo de Telegram no válido/);
    expect(giftCatalog([giftAvailable({ gift: { id: 1 } }), null as never])).toEqual({ gifts: [{
      id: '1', starCount: 0, defaultSellStarCount: 0, upgradeStarCount: 0, upgradeVariantCount: 0, hasColors: false,
      isPremium: false, isForBirthday: false, nextSendDate: 0, publisherChatId: '0', resaleCount: 0, minResaleStarCount: 0, upgradedTitle: '',
    }] });
  });
  it('una regular conserva su sticker y una única deja el sticker dentro de lo único', () => {
    const regular = giftReceivedItem({
      _: 'receivedGift', received_gift_id: 'r1', date: 1_700_000_000, is_saved: true, text: { text: 'x'.repeat(600) },
      gift: { _: 'sentGiftRegular', gift: { _: 'gift', id: 300, star_count: 150, upgrade_star_count: 50 } },
      sender_id: { _: 'messageSenderUser', user_id: '9' }, collection_ids: [4, 5],
    }, 'Ana Pérez', STICKER);
    expect(regular).toMatchObject({ id: 'r1', saved: true, sender: 'Ana Pérez', senderId: '9', kind: 'regular', giftId: '300', starCount: 150, sticker: STICKER, collections: [4, 5] });
    expect(regular.text).toHaveLength(501); // HH: el texto del regalo se lee, así que sale por `recorta` con su punto.
    const unico = giftReceivedItem({ _: 'receivedGift', received_gift_id: 'r2', gift: { _: 'sentGiftUpgraded', gift: { _: 'upgradedGift', title: 'Oso Único', number: 7 } } }, '', undefined);
    expect(unico).toMatchObject({ id: 'r2', kind: 'upgraded', unique: { title: 'Oso Único', number: 7 } });
    expect(unico.sticker).toBeUndefined();
    expect(unico.sender).toBeUndefined();
    expect(giftReceivedItem({ _: 'receivedGift', received_gift_id: 'r3', gift: { _: 'sentGiftFuture' } }, '')).toMatchObject({ kind: 'unknown' });
    expect(() => giftReceivedItem(undefined, '')).toThrow(/Regalo recibido no válido/);
  });
  it('la página devuelve el cursor y los avisos tal como los manda Telegram', () => {
    expect(giftReceivedPage({ _: 'receivedGifts', total_count: 3, next_offset: 'y'.repeat(300), are_notifications_enabled: true }, [null as never, { id: 'r1' }]))
      .toEqual({ total: 3, offset: 'y'.repeat(256), notifications: true, gifts: [{ id: 'r1' }] });
    expect(giftReceivedPage(undefined, [])).toEqual({ total: 0, offset: '', notifications: false, gifts: [] });
  });
  it('la respuesta de Telegram decide si se puede enviar', () => {
    expect(giftCanSend({ _: 'canSendGiftResultOk' })).toEqual({ allowed: true, reason: '' });
    expect(giftCanSend({ _: 'canSendGiftResultFail', reason: { text: 'r'.repeat(400) } })).toEqual({ allowed: false, reason: `${'r'.repeat(300)}…` }); // HH: `GiftsPolicy.java:177` muestra el motivo con punto.
    expect(giftCanSend({ _: 'ok' })).toEqual({ allowed: false, reason: 'Telegram no permite enviar este regalo ahora.' });
  });
});

describe('escribir y mejorar regalos', () => {
  it('el texto del regalo se recorta por los extremos y no se inventa', () => {
    expect(giftMessage('  Felicidades  ')).toBe('Felicidades');
    expect(giftMessage(undefined)).toBe('');
    expect(() => giftMessage({})).toThrow(/El mensaje del regalo no es válido/);
    expect(() => giftMessage('x'.repeat(501))).toThrow(/no puede superar 500 caracteres/);
  });
  it('la vista previa pinta modelos, fondos y precios', () => {
    expect(giftPreview({
      _: 'giftUpgradePreview',
      models: [{ _: 'upgradedGiftModel', name: 'Corona', rarity: { _: 'upgradedGiftAttributeRarityRare' } }],
      symbols: [], backdrops: [{ _: 'upgradedGiftBackdrop', id: 5, name: 'Noche', rarity: { _: 'upgradedGiftAttributeRarityCommon' } }],
      prices: [{ _: 'giftUpgradePrice', date: 1_700_000_000, star_count: 50 }], next_prices: [],
    }, [{ name: 'Corona', rarity: 'rare', perMille: 0 }], []))
      .toEqual({
        models: [{ name: 'Corona', rarity: 'rare', perMille: 0 }], symbols: [],
        backdrops: [{ id: 5, name: 'Noche', rarity: 'common', perMille: 0 }],
        prices: [{ date: 1_700_000_000, starCount: 50 }], nextPrices: [],
      });
  });
  it('la mejora confirmada lleva el regalo único que devolvió Telegram', () => {
    expect(giftUpgradeResult({
      _: 'upgradeGiftResult', received_gift_id: 'r9', is_saved: true, can_be_transferred: true, transfer_star_count: 100,
      gift: { _: 'upgradedGift', title: 'Oso Único' },
    }, STICKER)).toMatchObject({ id: 'r9', saved: true, canTransfer: true, transferStarCount: 100, unique: { title: 'Oso Único', sticker: STICKER } });
    expect(() => giftUpgradeResult(undefined)).toThrow(/Telegram no devolvió el regalo mejorado/);
  });
});
