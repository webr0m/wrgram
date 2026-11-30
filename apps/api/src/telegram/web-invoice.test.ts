import { describe, expect, it } from 'vitest';
import { messageRow } from '@wrgram/telegram';
import { mapTdMessage } from './tdlib';
import { invoiceInfo } from './web-invoice';

/**
 * La ronda FE proyecta la ficha de la factura: `NativeSnapshot.java:171` la escribe en una línea, dentro del
 * `if(!temporary)` de `:170`, con las siete claves que `contract.ts:85` declara y `MessageContent.tsx:152` pinta. El
 * precio, la moneda y las dos marcas del recibo salen del `MessageInvoice` de TDLib (`TdApi.java:49617-49645`); el
 * título y la descripción, del `ProductInfo` (`:67908-67916`) con los dos rellenos del puente.
 */

const factura = (over: Record<string, unknown> = {}) => invoiceInfo({ _: 'messageInvoice', ...over })!;
const producto = (title: unknown, description?: unknown) => ({ _: 'productInfo', ...(title === undefined ? {} : { title }), ...(description === undefined ? {} : { description }) });
const mensaje = (content: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
  _: 'message', id: 81, chat_id: '100', date: 1700000000, is_outgoing: false,
  sender_id: { _: 'messageSenderUser', user_id: '9' }, content, ...extra,
});

describe('la ficha, con sus siete claves', () => {
  it('lo que no es factura no escribe nada', () => {
    expect(invoiceInfo(undefined)).toBeUndefined();
    expect(invoiceInfo({ _: 'messageGift' })).toBeUndefined();
    expect(invoiceInfo({})).toBeUndefined();
    expect(invoiceInfo({ _of: 'messageInvoice' })).toBeUndefined();
  });

  it('siempre son siete, en el orden del puente', () => {
    expect(Object.keys(factura())).toEqual(['title', 'description', 'currency', 'amount', 'eligible', 'paid', 'test']);
  });

  it('el título: el del producto, o el relleno del puente', () => {
    expect(factura({ product_info: producto('Camiseta azul') }).title).toBe('Camiseta azul');
    expect(factura().title).toBe('Pago de Telegram');
    expect(factura({ product_info: null }).title).toBe('Pago de Telegram');
    // `:171` solo sustituye cuando el producto o el título faltan; un título vacío viaja vacío, como en el teléfono.
    expect(factura({ product_info: { _: 'productInfo' } }).title).toBe('Pago de Telegram');
    expect(factura({ product_info: producto('') }).title).toBe('');
  });

  it('el título largo se cierra con punto suspensivo', () => {
    const recortado = factura({ product_info: producto('z'.repeat(240)) }).title;
    expect(recortado).toHaveLength(181);
    expect(recortado.endsWith('…')).toBe(true);
    // `TdApi.java:67912` no impone talla; el recorte lo decide el puente en 180.
    expect(factura({ product_info: producto('y'.repeat(180)) }).title).toHaveLength(180);
  });

  it('la descripción, con sus tres ausencias', () => {
    expect(factura({ product_info: producto('x', { _: 'formattedText', text: 'Algodón orgánico' }) }).description).toBe('Algodón orgánico');
    expect(factura().description).toBe('');
    expect(factura({ product_info: producto('x') }).description).toBe('');
    expect(factura({ product_info: producto('x', { _: 'formattedText' }) }).description).toBe('');
    expect(factura({ product_info: producto('x', { _: 'formattedText', text: '' }) }).description).toBe('');
  });

  it('la descripción se recorta en seiscientas', () => {
    const larga = factura({ product_info: producto('x', { _: 'formattedText', text: 'w'.repeat(700) }) }).description;
    expect(larga).toHaveLength(601);
    expect(larga.endsWith('…')).toBe(true);
  });

  it('la moneda, en texto, y vacía si no viene', () => {
    expect(factura({ currency: 'XTR' }).currency).toBe('XTR');
    expect(factura({ currency: 'EUR' }).currency).toBe('EUR');
    expect(factura({ currency: null }).currency).toBe('');
    expect(factura().currency).toBe('');
  });

  it('el importe viaja crudo', () => {
    expect(factura({ currency: 'XTR', total_amount: 2500 }).amount).toBe(2500);
    expect(factura({ total_amount: '45000' }).amount).toBe(45000);
    expect(factura({ total_amount: 'sin importe' }).amount).toBe(0);
    expect(factura().amount).toBe(0);
    // `TdApi.java:49629` es un `long`: en `XTR` son estrellas, y en otra moneda su unidad menor.
    expect(factura({ currency: 'EUR', total_amount: 1999 }).amount).toBe(1999);
  });
});

describe('las tres marcas de la factura', () => {
  it('`eligible` son las tres condiciones del puente, y ninguna sobra', () => {
    expect(factura({ currency: 'XTR' }).eligible).toBe(true);
    expect(factura({ currency: 'USD' }).eligible).toBe(false);
    expect(factura({ currency: 'XTR', need_shipping_address: true }).eligible).toBe(false);
    expect(factura({ currency: 'XTR', receipt_message_id: 91 }).eligible).toBe(false);
    // El mismo criterio con el que el gateway rechaza el cobro (`web-operations.ts:4952`).
    expect(factura({ currency: 'XTR', need_shipping_address: false, receipt_message_id: 0 }).eligible).toBe(true);
  });

  it('sin moneda no hay Stars', () => {
    expect(factura().eligible).toBe(false);
  });

  it('`paid` es la mitad contraria del mismo recibo', () => {
    expect(factura({ currency: 'XTR', receipt_message_id: 91 }).paid).toBe(true);
    expect(factura({ currency: 'XTR' }).paid).toBe(false);
    expect(factura({ currency: 'XTR', receipt_message_id: '91' }).paid).toBe(true);
    const pagada = factura({ currency: 'XTR', receipt_message_id: 91 });
    expect(pagada.eligible && pagada.paid).toBe(false);
  });

  it('`test` sale de `is_test`', () => {
    expect(factura({ is_test: true }).test).toBe(true);
    expect(factura({ is_test: false }).test).toBe(false);
    expect(factura().test).toBe(false);
    expect(factura({ is_test: 'sí' }).test).toBe(false);
  });
});

describe('la ficha entera', () => {
  it('una factura de prueba pagada, con producto y con recibo', () => {
    expect(factura({
      product_info: producto('Suscripción anual', { _: 'formattedText', text: 'Doce meses de servicio' }),
      currency: 'XTR', total_amount: 1200, is_test: true, need_shipping_address: false, receipt_message_id: 402,
    })).toEqual({
      title: 'Suscripción anual', description: 'Doce meses de servicio', currency: 'XTR', amount: 1200,
      eligible: false, paid: true, test: true,
    });
  });

  it('una factura recién enviada', () => {
    expect(factura({ product_info: producto('Curso', { _: 'formattedText', text: 'Ocho lecciones' }), currency: 'XTR', total_amount: 500 }))
      .toEqual({ title: 'Curso', description: 'Ocho lecciones', currency: 'XTR', amount: 500, eligible: true, paid: false, test: false });
  });
});

describe('la fila que ve la pantalla', () => {
  const enviada = { product_info: producto('Camiseta', { _: 'formattedText', text: 'Talla M' }), currency: 'XTR', total_amount: 1500 };

  it('la ficha viaja con la fila y la etiqueta sigue en el texto', () => {
    const row = messageRow(mapTdMessage(mensaje({ _: 'messageInvoice', ...enviada }), '9', 'Bruno') as never);
    expect(row.text).toBe('Solicitud de pago');
    expect(row.invoice).toEqual({
      title: 'Camiseta', description: 'Talla M', currency: 'XTR', amount: 1500, eligible: true, paid: false, test: false,
    });
  });

  it('un mensaje temporal se queda sin ficha, como el bloque del puente', () => {
    const row = messageRow(mapTdMessage(mensaje({ _: 'messageInvoice', ...enviada }, { self_destruct_in: 5 }), '9', 'Bruno') as never);
    expect(row.invoice).toBeUndefined();
    expect(row.text).toBe('Contenido temporal: ábrelo en el cliente oficial.');
  });

  it('un mensaje que no es factura no trae la clave', () => {
    const row = messageRow(mapTdMessage(mensaje({ _: 'messageText', text: { _: 'formattedText', text: 'Hola' } }), '9', 'Bruno') as never);
    expect(row.invoice).toBeUndefined();
  });
});

describe('lo que la web no copia', () => {
  it('la foto del producto no la pinta el puente', () => {
    // `TdApi.java:67920`, nullable según su propio comentario (`:67918`); `:171` no la mira, y la ficha tampoco.
    const ficha = factura({ product_info: { ...producto('x'), photo: { _: 'photo', sizes: [] } } });
    expect(Object.keys(ficha)).toHaveLength(7);
    expect('photo' in ficha).toBe(false);
  });

  it('la ficha no cobra: el cobro vuelve a leer el mensaje', () => {
    // `prepareStarsPayment` (`web-operations.ts:4970-4978`) pide el mensaje a Telegram y decide ahí; las claves de la
    // ficha solo pintan la tarjeta que abre ese diálogo (`App.tsx:413`).
    const ficha = factura({ currency: 'XTR', total_amount: 20 });
    expect(ficha.eligible).toBe(true);
    expect(ficha).not.toHaveProperty('token');
    expect(ficha).not.toHaveProperty('url');
  });

  it('las dos claves del `MessageInvoice` que el puente ignora no salen', () => {
    // `startParameter` (`TdApi.java:49633`) y el `paidMedia` nullable de la factura (`:49649`).
    const ficha = factura({ currency: 'XTR', start_parameter: 'suscripcion-anual', paid_media: { _: 'paidMediaPreview', width: 640 } });
    expect(ficha).toEqual({ title: 'Pago de Telegram', description: '', currency: 'XTR', amount: 0, eligible: true, paid: false, test: false });
  });
});
