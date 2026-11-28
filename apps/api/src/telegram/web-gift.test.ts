import { describe, expect, it } from 'vitest';
import { messageRow } from '@wrgram/telegram';
import { mapTdMessage } from './tdlib';
import { giftInfo } from './web-gift';

/**
 * La ronda FE proyecta la ficha del regalo: `NativeSnapshot.java:182` la escribe dentro del `if(!temporary)` de `:170`
 * con nueve marcas fijas y dos condicionales (`number` y `text`). `giftInfo` espeja el bloque entero, incluido el
 * recorte de `:552`, que cierra con punto suspensivo, y la forma que `contract.ts:125` declara para
 * `MessageContent.tsx:152`.
 */

const regalo = (over: Record<string, unknown> = {}) => giftInfo({ _: 'messageGift', ...over })!;
const mensaje = (content: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
  _: 'message', id: 71, chat_id: '100', date: 1700000000, is_outgoing: false,
  sender_id: { _: 'messageSenderUser', user_id: '9' }, content, ...extra,
});

describe('la ficha, con sus nueve claves fijas', () => {
  it('lo que no es regalo no escribe nada', () => {
    expect(giftInfo(undefined)).toBeUndefined();
    expect(giftInfo({ _: 'messageInvoice' })).toBeUndefined();
    expect(giftInfo({})).toBeUndefined();
    expect(giftInfo({ _of: 'messageGift' })).toBeUndefined();
  });

  it('sin regalo encima el precio vale cero y la chapa se apaga', () => {
    const ficha = regalo();
    expect(ficha.stars).toBe(0);
    expect(ficha.premium).toBe(false);
    // `:182` con `value==null?0:value.starCount` y `value!=null&&value.isPremium`.
    expect(Object.keys(ficha)).toEqual(['stars', 'premium', 'unique', 'saved', 'private', 'upgraded', 'converted', 'refunded', 'canUpgrade']);
  });

  it('el precio del regalo, en número', () => {
    expect(regalo({ gift: { _: 'gift', star_count: 2500 } }).stars).toBe(2500);
    expect(regalo({ gift: { _: 'gift', star_count: '750' } }).stars).toBe(750);
    expect(regalo({ gift: { _: 'gift', star_count: 'sin precio' } }).stars).toBe(0);
    expect(regalo({ gift: { _: 'gift' } }).stars).toBe(0);
  });

  it('la chapa de Premium sale del objeto del regalo', () => {
    expect(regalo({ gift: { _: 'gift', is_premium: true } }).premium).toBe(true);
    expect(regalo({ gift: { _: 'gift', is_premium: false } }).premium).toBe(false);
    expect(regalo({ gift: { _: 'gift', is_premium: 'sí' } }).premium).toBe(false);
  });

  it('las seis marcas del regalo enviado', () => {
    const ficha = regalo({
      is_saved: true, is_private: true, was_upgraded: true, was_converted: true, was_refunded: true, can_be_upgraded: true,
    });
    expect(ficha).toMatchObject({ saved: true, private: true, upgraded: true, converted: true, refunded: true, canUpgrade: true });
    const todoFalso = regalo({ is_saved: false, is_private: false, was_upgraded: false, was_converted: false, was_refunded: false, can_be_upgraded: false });
    expect(todoFalso).toMatchObject({ saved: false, private: false, upgraded: false, converted: false, refunded: false, canUpgrade: false });
  });

  it('lo que el puente deja de escribir vale falso, no vacío', () => {
    const ficha = regalo();
    for (const key of ['saved', 'private', 'upgraded', 'converted', 'refunded', 'canUpgrade'] as const) expect(ficha[key]).toBe(false);
  });
});

describe('el número y la cinta de «Único»', () => {
  it('la marca sale del mismo número que la clave', () => {
    expect(regalo({ unique_gift_number: 12 })).toMatchObject({ unique: true, number: 12 });
    expect(regalo({ unique_gift_number: 0 }).unique).toBe(false);
    expect(regalo().unique).toBe(false);
  });

  it('cero no escribe la clave, como el puente', () => {
    expect('number' in regalo()).toBe(false);
    expect('number' in regalo({ unique_gift_number: 0 })).toBe(false);
    // `TdApi.java:52418`: el número vale cero mientras Telegram no lo asigne, y la pantalla forma «Regalo único #7»
    // solo si la clave existe (`MessageContent.tsx:152`).
    expect('number' in regalo({ unique_gift_number: 1 })).toBe(true);
  });

  it('un número escrito por Telegram en texto sigue siendo número', () => {
    expect(regalo({ unique_gift_number: '7' })).toMatchObject({ unique: true, number: 7 });
    expect(regalo({ unique_gift_number: 'ninguno' })).toMatchObject({ unique: false });
    expect('number' in regalo({ unique_gift_number: 'ninguno' })).toBe(false);
  });
});

describe('la nota del remitente', () => {
  it('las tres ausencias del puente', () => {
    expect('text' in regalo()).toBe(false);
    expect('text' in regalo({ text: null })).toBe(false);
    expect('text' in regalo({ text: { _: 'formattedText' } })).toBe(false);
    expect('text' in regalo({ text: { _: 'formattedText', text: '' } })).toBe(false);
  });

  it('una nota corta viaja entera', () => {
    expect(regalo({ text: { _: 'formattedText', text: 'Felicidades, es tu cumpleaños' } }).text).toBe('Felicidades, es tu cumpleaños');
  });

  it('la nota larga se cierra con punto suspensivo, como `NativeSnapshot.java:552`', () => {
    const recortada = regalo({ text: { _: 'formattedText', text: 'x'.repeat(600) } }).text!;
    expect(recortada).toHaveLength(501);
    expect(recortada.endsWith('…')).toBe(true);
    expect(recortada.startsWith('x'.repeat(500))).toBe(true);
  });

  it('quinientas caracteres caben justas', () => {
    const exacta = 'y'.repeat(500);
    expect(regalo({ text: { _: 'formattedText', text: exacta } }).text).toBe(exacta);
  });

  it('el recorte cuenta unidades UTF-16, que es lo que cuenta Java', () => {
    // `text.length()` y `substring(0,size)` del puente miden en UTF-16; un emoji vale dos. Con 501 unidades el corte
    // parte la pareja sustrogada, y parte igual en el teléfono.
    const nota = `${'a'.repeat(499)}🎁`;
    expect(nota).toHaveLength(501);
    const recortada = regalo({ text: { _: 'formattedText', text: nota } }).text!;
    expect(recortada).toHaveLength(501);
    expect(recortada.startsWith('a'.repeat(499))).toBe(true);
    expect(recortada.endsWith('…')).toBe(true);
  });
});

describe('la ficha entera', () => {
  it('once claves cuando el regalo lo trae todo', () => {
    expect(regalo({
      gift: { _: 'gift', star_count: 2500, is_premium: true },
      text: { _: 'formattedText', text: 'Felicidades' },
      unique_gift_number: 12, is_private: false, is_saved: true, can_be_upgraded: true,
      was_converted: false, was_upgraded: true, was_refunded: false,
    })).toEqual({
      stars: 2500, premium: true, unique: true, saved: true, private: false, upgraded: true,
      converted: false, refunded: false, canUpgrade: true, number: 12, text: 'Felicidades',
    });
  });

  it('nueve claves cuando no hay número ni nota', () => {
    expect(regalo({ gift: { _: 'gift', star_count: 100 } })).toEqual({
      stars: 100, premium: false, unique: false, saved: false, private: false, upgraded: false,
      converted: false, refunded: false, canUpgrade: false,
    });
  });
});

describe('la fila que ve la pantalla', () => {
  const enviado = {
    _: 'messageGift', gift: { _: 'gift', star_count: 5000, is_premium: true },
    text: { _: 'formattedText', text: 'Para ti' }, unique_gift_number: 41, is_saved: false,
  };

  it('la ficha viaja con la fila y la etiqueta sigue en el texto', () => {
    const row = messageRow(mapTdMessage(mensaje(enviado), '9', 'Bruno') as never);
    expect(row.text).toBe('Regalo de Telegram');
    expect(row.gift).toEqual({
      stars: 5000, premium: true, unique: true, saved: false, private: false, upgraded: false,
      converted: false, refunded: false, canUpgrade: false, number: 41, text: 'Para ti',
    });
  });

  it('un mensaje temporal se queda sin ficha, como el bloque del puente', () => {
    const row = messageRow(mapTdMessage(mensaje(enviado, { ephemeral_content: { business_bot_id: '7' } }), '9', 'Bruno') as never);
    expect(row.gift).toBeUndefined();
    expect(row.text).toBe('Contenido temporal: ábrelo en el cliente oficial.');
  });

  it('un mensaje que no es regalo no trae la clave', () => {
    const row = messageRow(mapTdMessage(mensaje({ _: 'messageText', text: { _: 'formattedText', text: 'Hola' } }), '9', 'Bruno') as never);
    expect(row.gift).toBeUndefined();
  });
});

describe('lo que la web no copia', () => {
  it('el catálogo de regalos vive en su propio módulo', () => {
    // `web-gifts.ts` proyecta `SentGift` y `Gift` para `GiftsPanel.tsx`; esta ficha solo mira el contenido del mensaje.
    const ficha = regalo({ gift: { _: 'gift', star_count: 100, id: 'aB3_-xyz', is_premium: false } });
    expect(ficha).toEqual({
      stars: 100, premium: false, unique: false, saved: false, private: false, upgraded: false,
      converted: false, refunded: false, canUpgrade: false,
    });
  });

  it('`canUpgrade` no se inventa: es la marca del esquema', () => {
    // `TdApi.java:52450`. La tarjeta de la fila no la lee; los botones de mejora están en `GiftsPanel.tsx:128-129`.
    expect(regalo({ can_be_upgraded: true }).canUpgrade).toBe(true);
    expect('can_be_upgraded' in regalo()).toBe(false);
  });

  it('la ficha no lee el pie del mensaje', () => {
    // `MessageGift` no trae pie en el esquema, y `:182` no lo mira: lo que hay bajo `caption` no entra en la tarjeta.
    expect(regalo({ caption: { _: 'formattedText', text: 'no' } }).text).toBeUndefined();
    expect('text' in regalo({ caption: { _: 'formattedText', text: 'no' } })).toBe(false);
  });
});
