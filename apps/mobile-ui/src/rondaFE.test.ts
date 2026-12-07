import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { indice as indiceDe } from './agujas';

/**
 * Ronda FE: las dos fichas que cerraban el fotograma bajan al gateway.
 *
 * **Qué faltaba.** `NativeSnapshot.java:171` escribe `invoice` y `:182` escribe `gift`, las dos dentro del
 * `if(!temporary){` de `:170`, que no cierra hasta `:220`. `contract.ts:85` con `:117` y `:125` con `:126` declaran las
 * dos fichas y `MessageContent.tsx:152` sabe dibujar las dos tarjetas, pero `apps/api/src/telegram/tdlib.ts` nunca las
 * escribía y `packages/telegram/src/web-state.ts` no las declaraba: con sesión real la burbuja se quedaba en el resumen
 * de `tdlib.ts:185` y `:191`, sin cinta y sin botón de pago.
 *
 * **Qué se prueba aquí.** Las dos líneas físicas del puente, clave por clave; las dieciséis declaraciones del esquema;
 * los dos módulos nuevos, función por función; la fila que ahora lleva las fichas y la pantalla que ya las pedía. Y lo
 * que la web no copia del teléfono: el número que no es cero, el regalo sin ficha, el recorte con punto suspensivo, la
 * `canUpgrade` que ningún píxel de la fila mira y las tres claves de la factura que el renglón del puente deja fuera.
 */

const texto = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const bytes = (path: string) => readFileSync(new URL(path, import.meta.url)).length;
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const tdlibJava = '../../mobile/android/tdlib/vendor/java/org/drinkless/tdlib/TdApi.java';

const ficha = texto(`${javaDir}NativeSnapshot.java`).split('\n');
const sesion = texto(`${javaDir}TdSession.java`).split('\n');
const esquema = texto(tdlibJava).split('\n');
const regalo = texto('../../api/src/telegram/web-gift.ts').split('\n');
const factura = texto('../../api/src/telegram/web-invoice.ts').split('\n');
const mapa = texto('../../api/src/telegram/tdlib.ts').split('\n');
const estado = texto('../../../packages/telegram/src/web-state.ts').split('\n');
const operaciones = texto('../../api/src/telegram/web-operations.ts').split('\n');
const stars = texto('../../api/src/telegram/web-stars.ts').split('\n');
const regalos = texto('../../api/src/telegram/web-gifts.ts').split('\n');
const multimedia = texto('../../../packages/telegram/src/web-media.ts').split('\n');
const puerta = texto('../../api/src/telegram/rpc.ts').split('\n');
const tarjeta = texto('./MessageContent.tsx').split('\n');
const aplicacion = texto('./App.tsx').split('\n');
const contrato = texto('./contract.ts').split('\n');
const indice = texto('./preview.ts').split('\n');
const panel = texto('./GiftsPanel.tsx').split('\n');
const pruebaRegalo = texto('../../api/src/telegram/web-gift.test.ts');
const pruebaFactura = texto('../../api/src/telegram/web-invoice.test.ts');

const linea = (filas: string[], at: number, aguja: string) => {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  expect(fila, `el renglón ${at} dejó de decir: ${aguja}`).toContain(aguja);
  return fila!;
};
const tramo = (filas: string[], desde: number, hasta: number) => filas.slice(desde - 1, hasta).join('\n');
const sangria = (filas: string[], at: number) => (filas[at - 1].match(/^ */)?.[0].length ?? -1);
const numero = (n: number) => n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');

describe('el bloque del puente, con sus dos vecinas de la factura y el regalo', () => {
  it('la guarda abre en 170 y las dos fichas viven dentro', () => {
    linea(ficha, 170, 'if(!temporary){');
    expect(linea(ficha, 171, 'data.put("invoice"').trimStart().startsWith('if(message.content instanceof TdApi.MessageInvoice)')).toBe(true);
    expect(linea(ficha, 182, 'data.put("gift",item);').trimStart().startsWith('if(message.content instanceof TdApi.MessageGift)')).toBe(true);
  });

  it('el bloque no se cierra hasta la línea 220', () => {
    // FD midió la profundidad de llaves: 2 antes de `:170`, 3 en todo el cuerpo, 2 al cerrar `:220`.
    expect(tramo(ficha, 171, 219)).toContain('data.put("invoice"');
    expect(tramo(ficha, 171, 219)).toContain('data.put("gift",item);');
    expect(tramo(ficha, 171, 219)).toContain('data.put("paidMedia"');
    expect(linea(ficha, 220, '}').trim()).toBe('}');
    expect(tramo(ficha, 221, 221)).toContain('if(!temporary&&chat!=null');
  });

  it('el puente no sangró la línea de la factura', () => {
    // `:170` y `:171` van a nueve espacios; desde `:172` el cuerpo del bloque baja a ocho.
    expect(sangria(ficha, 170)).toBe(9);
    expect(sangria(ficha, 171)).toBe(9);
    expect(sangria(ficha, 172)).toBe(8);
    expect(sangria(ficha, 182)).toBe(8);
    expect(sangria(ficha, 220)).toBe(8);
  });

  it('cada ficha es una sola línea física, abierta y cerrada en el mismo renglón', () => {
    expect(ficha[170].trim().startsWith('if(message.content instanceof TdApi.MessageInvoice){')).toBe(true);
    expect(ficha[170].trim().endsWith('}')).toBe(true);
    expect(ficha[181].trim().endsWith('data.put("gift",item);}')).toBe(true);
  });

  it('el recorte del puente cierra con punto suspensivo', () => {
    linea(ficha, 552, 'static String limit(String text,int size){return text.length()>size?text.substring(0,size)+"…":text;}');
  });
});

describe('la factura, escrita clave por clave en su renglón', () => {
  it('las siete claves salen en el orden del `data.put`', () => {
    const orden = (ficha[170].match(/\.put\("([a-zA-Z]+)"/g) ?? []).map((c) => c.slice(6, -1));
    expect(orden.slice(1)).toEqual(['title', 'description', 'currency', 'amount', 'eligible', 'paid', 'test']);
  });

  it('el título se rellena cuando falta el producto o falta el título', () => {
    linea(ficha, 171, 'product==null||product.title==null?"Pago de Telegram":limit(product.title,180)');
    expect(ficha[170]).toContain('TdApi.ProductInfo product=invoice.productInfo;');
  });

  it('la descripción se rellena en tres pasos y se corta en 600', () => {
    linea(ficha, 171, 'product==null||product.description==null||product.description.text==null?"":limit(product.description.text,600)');
  });

  it('la moneda nula sale cadena vacía y el importe viaja crudo', () => {
    expect(linea(ficha, 171, 'invoice.currency==null?"":invoice.currency')).toContain('.put("amount",invoice.totalAmount)');
  });

  it('la `eligible` son tres condiciones, no una promesa de cobro', () => {
    linea(ficha, 171, '"XTR".equals(invoice.currency)&&!invoice.needShippingAddress&&invoice.receiptMessageId==0');
    expect(ficha[170].match(/eligible/g)?.length).toBe(1);
  });

  it('el mismo recibo arma `paid`, al otro lado de la variable', () => {
    linea(ficha, 171, '.put("paid",invoice.receiptMessageId>0).put("test",invoice.isTest)');
  });
});

describe('el regalo, escrito clave por clave en su renglón', () => {
  it('las nueve fijas salen primero, en su orden', () => {
    const orden = (ficha[181].match(/\.put\("([a-zA-Z]+)"/g) ?? []).map((c) => c.slice(6, -1));
    expect(orden.slice(0, 9)).toEqual(['stars', 'premium', 'unique', 'saved', 'private', 'upgraded', 'converted', 'refunded', 'canUpgrade']);
  });

  it('el precio y la chapa salen del objeto, sin fiarse de que venga', () => {
    linea(ficha, 182, 'value==null?0:value.starCount');
    expect(ficha[181]).toContain('value!=null&&value.isPremium');
    expect(ficha[181]).toContain('TdApi.Gift value=gift.gift;');
  });

  it('la cinta se deduce de un número, no de un campo', () => {
    linea(ficha, 182, '"unique",gift.uniqueGiftNumber>0');
    expect(ficha[181]).toContain('if(gift.uniqueGiftNumber>0)item.put("number",gift.uniqueGiftNumber);');
  });

  it('la nota solo viaja si viene, si trae texto y si no está vacía', () => {
    linea(ficha, 182, 'if(gift.text!=null&&gift.text.text!=null&&!gift.text.text.isEmpty())item.put("text",limit(gift.text.text,500));');
  });
});

describe('el esquema de las dos fichas', () => {
  it('la factura anuncia producto, moneda e importe', () => {
    linea(esquema, 49617, 'public static class MessageInvoice extends MessageContent {');
    linea(esquema, 49621, 'public ProductInfo productInfo;');
    linea(esquema, 49625, 'public String currency;');
    linea(esquema, 49629, 'public long totalAmount;');
  });

  it('el producto y sus dos campos que el puente rellena', () => {
    linea(esquema, 67908, 'public static class ProductInfo extends Object {');
    linea(esquema, 67912, 'public String title;');
    linea(esquema, 67916, 'public FormattedText description;');
  });

  it('las tres condiciones de la `eligible` son tres renglones del esquema', () => {
    linea(esquema, 49637, 'public boolean isTest;');
    linea(esquema, 49641, 'public boolean needShippingAddress;');
    linea(esquema, 49645, 'public long receiptMessageId;');
  });

  it('el regalo trae su objeto, su número y su nota', () => {
    linea(esquema, 52394, 'public static class MessageGift extends MessageContent {');
    linea(esquema, 52398, 'public Gift gift;');
    linea(esquema, 52414, 'public FormattedText text;');
    linea(esquema, 52418, 'public int uniqueGiftNumber;');
  });

  it('las cinco marcas y la de mejora', () => {
    linea(esquema, 52438, 'public boolean isPrivate;');
    linea(esquema, 52442, 'public boolean isSaved;');
    linea(esquema, 52450, 'public boolean canBeUpgraded;');
    linea(esquema, 52458, 'public boolean wasConverted;');
    linea(esquema, 52462, 'public boolean wasUpgraded;');
    linea(esquema, 52466, 'public boolean wasRefunded;');
  });

  it('el objeto `Gift` vive en su clase, con precio y chapa', () => {
    linea(esquema, 27587, 'public static class Gift extends Object {');
    linea(esquema, 27603, 'public long starCount;');
    linea(esquema, 27627, 'public boolean isPremium;');
  });
});

describe('los dos módulos nuevos', () => {
  it('solo existe ficha si el contenido es lo que dice ser', () => {
    linea(regalo, 49, 'export function giftInfo(content: TdValue | undefined): WebGift | undefined {');
    linea(regalo, 50, "if (content?._ !== 'messageGift') return undefined;");
    linea(factura, 48, 'export function invoiceInfo(content: TdValue | undefined): WebInvoice | undefined {');
    linea(factura, 49, "if (content?._ !== 'messageInvoice') return undefined;");
    expect(tramo(regalo, 49, 68).match(/return undefined/g)?.length).toBe(1);
    expect(tramo(factura, 48, 62).match(/return undefined/g)?.length).toBe(1);
  });

  it('las dos interfaces, con sus claves condicionales', () => {
    linea(regalo, 38, 'export interface WebGift {');
    expect(tramo(regalo, 38, 42)).toContain('number?: number; text?: string;');
    linea(factura, 39, 'export interface WebInvoice {');
    expect(tramo(factura, 39, 42)).toContain('eligible: boolean; paid: boolean; test: boolean;');
  });

  it('los dos módulos traen su recorte con punto suspensivo', () => {
    linea(regalo, 35, "const limit = (value: string, size: number): string => (value.length > size ? `${value.slice(0, size)}…` : value);");
    linea(factura, 36, "const limit = (value: string, size: number): string => (value.length > size ? `${value.slice(0, size)}…` : value);");
    linea(stars, 36, 'export const starLimit = (value: string, size: number): string => (value.length > size ? `${value.slice(0, size)}…` : value);'); // FM: la criba del código de regalo entra encima y la sube un renglón
  });

  it('el regalo lee el JSON en snake_case, no los nombres de Java', () => {
    for (const aguja of ['content.unique_gift_number', 'content.is_saved', 'content.is_private', 'content.was_upgraded', 'content.was_converted', 'content.was_refunded', 'content.can_be_upgraded']) {
      expect(tramo(regalo, 49, 68), `el módulo dejó de leer ${aguja}`).toContain(aguja);
    }
    expect(tramo(regalo, 49, 68)).not.toContain('uniqueGiftNumber');
  });

  it('el número viaja ausente, nunca en cero', () => {
    linea(regalo, 53, 'const number = Number(content.unique_gift_number) || 0;');
    linea(regalo, 65, '...(number > 0 ? { number } : {}),');
    expect(tramo(regalo, 55, 67)).not.toContain('number: 0');
  });

  it('la factura lee las cinco claves del esquema que le corresponden', () => {
    linea(factura, 50, 'const product = content.product_info;');
    expect(linea(factura, 51, 'const receipt = Number(content.receipt_message_id) || 0;')).toContain('receipt_message_id');
    expect(linea(factura, 52, "const currency = String(content.currency ?? '');")).toContain('??');
    expect(linea(factura, 57, 'amount: Number(content.total_amount) || 0,')).toContain('total_amount');
  });

  it('ninguno de los dos módulos guarda nada ni pregunta a Telegram', () => {
    for (const [nombre, filas] of [['web-gift.ts', regalo], ['web-invoice.ts', factura]] as [string, string[]][]) {
      expect(filas.filter((fila) => /^let |^var |^const CACHE|globalThis/.test(fila)), nombre).toEqual([]);
      expect(filas.join('\n'), nombre).not.toContain('fetch(');
      expect(filas.join('\n'), nombre).not.toContain('sendRequest');
      expect(filas.join('\n'), nombre).not.toContain('invoke(');
    }
  });
});

describe('la fila y la pantalla', () => {
  it('tdlib lee las dos fichas y las vuelca dentro del bolso web', () => {
    expect(linea(mapa, 21, "import { giftInfo } from './web-gift';")).toContain("import { invoiceInfo } from './web-invoice';");
    expect(linea(mapa, 21, "import { paidMediaInfo } from './web-paid';")).toContain('// la ronda FA baja la chapa');
    linea(mapa, 314, 'const gift = temporal ? undefined : giftInfo(message.content);');
    linea(mapa, 314, 'const invoice = temporal ? undefined : invoiceInfo(message.content);');
    const emision = linea(mapa, 345, '...(gift ? { gift } : {})');
    expect(emision).toContain('...(invoice ? { invoice } : {})');
    expect(emision).toContain('web: temporal ? {} :');
  });

  it('las dos lecturas esperan la misma guarda que el puente', () => {
    for (const aguja of ['giftInfo(message.content)', 'invoiceInfo(message.content)', 'paidMediaInfo(message.content)']) {
      expect(linea(mapa, 314, aguja), aguja).toContain('temporal ? undefined');
    }
    expect(linea(mapa, 314, 'const album = albumIdOf(message);')).toBeTruthy();
  });

  it('la carta declara las dos interfaces y las dos claves del mensaje', () => {
    linea(contrato, 85, 'export interface StarsInvoice {title:string;description:string;currency:string;amount:number;eligible:boolean;paid:boolean;test:boolean}');
    linea(contrato, 117, 'export interface Message {invoice?:StarsInvoice}');
    linea(contrato, 125, 'export interface GiftInfo { stars:number;premium:boolean;unique:boolean;saved:boolean;private:boolean;upgraded:boolean;converted:boolean;refunded:boolean;canUpgrade:boolean;');
    linea(contrato, 126, 'export interface Message { gift?:GiftInfo }');
  });

  it('la tarjeta del regalo sale de la clave, no del tipo de contenido', () => {
    const fila = linea(tarjeta, 152, 'message.gift&&<section className={`gift-card');
    expect(fila).toContain("message.gift.unique?'Único':message.gift.premium?'Premium':'Regalo'");
    expect(fila).toContain('Convertido a Stars');
    expect(fila).toContain('{message.gift.text&&<p>{message.gift.text}</p>}');
  });

  it('la tarjeta de la factura tiene su rótulo, su precio y su botón', () => {
    const fila = linea(tarjeta, 152, 'message.invoice&&<section className="invoice-card">');
    expect(fila).toContain("message.invoice.test?'Factura de prueba':'Factura de Telegram'");
    expect(fila).toContain("`${message.invoice.amount} ⭐ Telegram Stars`");
    expect(fila).toContain('Este tipo de pago no está disponible en esta beta.');
    expect(fila).toContain('onClick={payStars}');
  });

  it('el botón de pago ya tenía a dónde caer', () => {
    expect(linea(aplicacion, 413, "run<StarsPayment>('payments.stars.prepare',{id:message.id})")).toContain('startStarsPayment');
    linea(puerta, 519, "case 'payments.stars.prepare': return session.webOperation(method, params);");
    expect(linea(operaciones, 2836, "case 'payments.stars.prepare': {")).toBeTruthy();
  });

  it('el catálogo ya nombraba los dos contenidos, y los dos como no compatible', () => {
    linea(mapa, 185, "case 'messageInvoice': return { text: summaryLine(content), kind: 'unsupported' };");
    expect(linea(mapa, 191, "case 'messageGift': return { text: summaryLine(content), kind: 'unsupported' };")).toContain("case 'messagePaidMedia': return shown('Multimedia de pago', content.caption);");
    linea(sesion, 1406, 'if (message.content instanceof TdApi.MessageInvoice) return "Solicitud de pago";');
  });

  it('el índice simulado no modelaba ninguna de las dos fichas', () => {
    expect(tramo(indice, 3300, 3304), 'el único regalo del índice es un mensaje de servicio').toContain("'gift'");
    expect(indice.join('\n')).not.toContain('invoice: {');
    expect(indice.join('\n')).not.toContain('gift: {');
  });

  it('la fila copia el bolso entero, sin campo nuevo en `messageRow`', () => {
    linea(estado, 129, 'gift?: { stars: number; premium: boolean; unique: boolean;');
    linea(estado, 129, 'invoice?: { title: string; description: string; currency: string;');
    expect(tramo(estado, 235, 242)).toContain('...message.web');
    expect(tramo(estado, 235, 242)).not.toContain('invoice');
  });
});

describe('lo que la web no copia del teléfono', () => {
  it('`unique` no es un campo de TDLib: es un número que llegó', () => {
    linea(esquema, 52418, 'public int uniqueGiftNumber;');
    expect(linea(regalo, 58, "unique: number > 0,")).toContain('number > 0');
    expect(tramo(regalo, 49, 68)).not.toContain('content.unique;');
    expect(tramo(regalo, 49, 68)).toContain('content.unique_gift_number');
  });

  it('un regalo sin ficha sigue siendo un regalo', () => {
    linea(regalo, 56, 'stars: Number(value?.star_count) || 0,');
    expect(linea(regalo, 57, "premium: value?.is_premium === true,")).toContain('=== true');
    // Con `gift` ausente el puente saca ficha igual (precio cero y cinta «Regalo»); aquí también.
    expect(tramo(regalo, 51, 68)).not.toContain('return undefined');
  });

  it('la nota del remitente viaja recortada con punto, y solo si trae texto', () => {
    linea(regalo, 66, "...(typeof text === 'string' && text !== '' ? { text: limit(text, 500) } : {}),");
    expect(linea(ficha, 552, 'text.substring(0,size)+"…"')).toBeTruthy();
    expect(tramo(regalo, 55, 67)).not.toContain("text: ''");
  });

  it('la `canUpgrade` viaja, pero ningún píxel de la fila la mira', () => {
    linea(regalo, 64, "canUpgrade: content.can_be_upgraded === true,");
    expect(tramo(tarjeta, 139, 160)).not.toContain('gift.canUpgrade');
    linea(panel, 128, 'item.canUpgrade && <button type="button" className="secondary"');
    linea(panel, 129, 'item.canUpgrade && <button type="button" className="primary"');
    expect(regalos.join('\n')).toContain('canUpgrade');
  });

  it('la `eligible` de la ficha es el criterio con el que el gateway rechaza el cobro', () => {
    linea(factura, 58, "eligible: currency === 'XTR' && content.need_shipping_address !== true && receipt === 0,");
    linea(operaciones, 5002, "if (invoice && (invoice.currency !== 'XTR' || invoice.need_shipping_address === true || Number(invoice.receipt_message_id) !== 0)) invalid(STAR_PAY_CARD_UNAVAILABLE);");
    expect(tramo(operaciones, 4996, 5007)).toContain('content');
  });

  it('una moneda que no son Stars no se inventa', () => {
    expect(tramo(tarjeta, 152, 152)).toContain("'Pago con esta moneda no disponible'");
    expect(linea(factura, 57, 'amount: Number(content.total_amount) || 0,')).not.toContain('XTR');
  });

  it('las tres claves de la factura que el renglón del puente deja fuera', () => {
    linea(esquema, 67920, '@Nullable public Photo photo;');
    linea(esquema, 49633, 'public String startParameter;');
    linea(esquema, 49649, '@Nullable public PaidMedia paidMedia;');
    for (const aguja of ['photo', 'startParameter', 'paidMedia']) expect(ficha[170], `el puente escribió ${aguja}`).not.toContain(aguja);
    // La cabecera del módulo nombra las tres para decir que no bajan; el cuerpo del `return` no las escribe.
    for (const aguja of ['photo', 'start', 'paidMedia']) expect(tramo(factura, 53, 61), `la ficha baja ${aguja}`).not.toContain(aguja);
  });

  it('el nombre del archivo de foto es el del puente desde la ronda FF', () => {
    // El puente registra la talla elegida como «Foto» y la pequeña como «Miniatura de foto»; «Foto de Telegram»
    // queda solo en la caída sin tamaños (`NativeSnapshot.java:398`). La web copiaba el segundo nombre en las dos
    // suertes hasta FF, que separó las dos ramas: con tallas «Foto», sin ellas «Foto de Telegram».
    linea(multimedia, 222, "name: sizes.length ? 'Foto' : 'Foto de Telegram',");
    linea(multimedia, 227, "thumbnail: mediaName('Miniatura de foto', smallest)");
    expect(ficha[397]).toContain('media.register(best.photo,"image/jpeg","image","Foto")');
    expect(ficha[397]).toContain('"name","Foto de Telegram"');
  });

  it('el recorte con punto es el de la sesión, no el de los demás módulos', () => {
    linea(mapa, 126, 'return value.length > size ? `${value.slice(0, size)}…` : value;');
    expect(tramo(mapa, 124, 125)).toContain('NativeSnapshot.java:552');
    expect(regalos[13]).toContain('value.slice(0, size)');
    expect(regalos[13]).not.toContain('…');
  });
});

describe('ronda FE · las fichas', () => {
  it('los renglones y bytes que viajan al gateway', () => {
    // Los renglones se cuentan sobre el texto normalizado; los bytes, sobre el archivo tal como sube el zip.
    const medidas: [string, string, string[], number, number][] = [
      ['web-gift.ts', '../../api/src/telegram/web-gift.ts', regalo, 68, 4429],
      ['web-gift.test.ts', '../../api/src/telegram/web-gift.test.ts', pruebaRegalo.split('\n'), 190, 9369],
      ['web-invoice.ts', '../../api/src/telegram/web-invoice.ts', factura, 62, 4316],
      ['web-invoice.test.ts', '../../api/src/telegram/web-invoice.test.ts', pruebaFactura.split('\n'), 172, 9107],
      ['tdlib.ts', '../../api/src/telegram/tdlib.ts', mapa, 2393, 155757], // FR: la FR publica los huecos en el fotograma y oye el aviso: 888 bytes y ni un renglón. FS: el fix ajeno de tópicos y acceso reescribe tres renglones del mapa sin abrir uno y le suma trece bytes. FT: el trabajo ajeno del premium oye `updateOption` y `updateUser` y escribe 829 bytes encima del mapa sin abrir renglón.
      ['web-state.ts', '../../../packages/telegram/src/web-state.ts', estado, 326, 27305],
    ];
    for (const [nombre, ruta, filas, renglones, peso] of medidas) {
      expect(filas.length - 1, nombre).toBe(renglones);
      expect(bytes(ruta), `${nombre} en bytes`).toBe(peso);
    }
    expect(numero(4429)).toBe('4.429');
    expect(numero(151580)).toBe('151.580');
    expect(numero(27014)).toBe('27.014');
    // El brazo del cobro no se tocó en la ronda: sigue en su renglón de siempre. FJ: el archivo creció por detrás, con la lista de temas del foro.
    expect(operaciones.length - 1, 'web-operations.ts').toBe(5528); // la FK escribe la guarda del foro por debajo, la FL las dos proyecciones de Premium y la FM las cuatro del regalo. La FO baja los dos brazos del estado emoji y de la comunidad por debajo de `giftCodeCreator`: 82 renglones y 5.260 bytes. FP: los dos brazos caben en los renglones que ya ocupaban y sus dos ayudantes bajan de `communityStatsDto`: 46 renglones y 3.919 bytes. FQ: el canje pregunta dentro de la ficha y su brazo baja dieciocho renglones nuevos (1.696 bytes) por debajo de la última aguja citada.
    expect(bytes('../../api/src/telegram/web-operations.ts'), 'web-operations.ts en bytes').toBe(372717); // FL: la FK añade la guarda del foro y la FL 2.742 bytes de Premium; la FM, 3.931 del regalo. La FN delega los dos brazos de alcances en `web-scopes.ts`: 239 bytes más y ni un renglón movido. La FO baja los dos brazos del estado emoji y de la comunidad por debajo de `giftCodeCreator`: 82 renglones y 5.260 bytes. FP: lo mismo en bytes. FQ: el canje pregunta dentro de la ficha y su brazo baja dieciocho renglones nuevos (1.696 bytes) por debajo de la última aguja citada.FT: el trabajo ajeno de transferencias escribe 240 bytes encima del despacho sin abrir renglón.
  });

  it('las seis claves que dejó la ronda EZ bajan todas', () => {
    const interfaz = tramo(estado, 100, 130);
    const emision = linea(mapa, 345, '...(gift ? { gift } : {})');
    for (const aguja of ['...(thread ? { thread } : {})', '...(forward ? { forward } : {})', '...(preview ? { preview } : {})', '...(album ? { albumId: album } : {})', '...(paid ? { paidMedia: paid } : {})', '...(gift ? { gift } : {})', '...(invoice ? { invoice } : {})']) {
      expect(emision, `la fila dejó de volcar ${aguja}`).toContain(aguja);
      const clave = /(\w+) \? \{/.exec(aguja)?.[1];
      if (clave && clave !== 'album' && clave !== 'paid') {
        expect(interfaz, `${clave} se declara en WebMessage`).toContain(`${clave === 'albumId' ? 'albumId' : clave}?:`);
      }
    }
    expect(tramo(estado, 100, 130)).toContain('albumId?: string;');
    expect(linea(estado, 129, 'gift?:')).toContain('NativeSnapshot.java:182');
    expect(linea(estado, 129, 'invoice?:')).toContain('NativeSnapshot.java:171');
  });

  it('la prueba de cada módulo existe y cubre lo suyo', () => {
    expect(pruebaRegalo).toContain("describe('la ficha, con sus nueve claves fijas'");
    expect(pruebaRegalo).toContain("describe('el número y la cinta de «Único»'");
    expect(pruebaRegalo).toContain("describe('la nota del remitente'");
    expect(pruebaRegalo).toContain("describe('la ficha entera'");
    expect(pruebaRegalo).toContain("describe('la fila que ve la pantalla'");
    expect(pruebaRegalo).toContain("describe('lo que la web no copia'");
    expect(pruebaFactura).toContain("describe('la ficha, con sus siete claves'");
    expect(pruebaFactura).toContain("describe('las tres marcas de la factura'");
    expect(pruebaFactura).toContain("describe('la ficha entera'");
    expect(pruebaFactura).toContain("describe('lo que la web no copia'");
    expect(pruebaRegalo).toContain("giftInfo({ _: 'messageGift', ...over })");
    expect(pruebaFactura).toContain("invoiceInfo({ _: 'messageInvoice', ...over })");
  });
});

describe('ronda FE · lo que quedó escrito', () => {
  const validacion = texto('../../../docs/validation.md');
  const capas = texto('../../../docs/web-tdlib.md');
  const plan = texto('../../../docs/superpowers/plans/2026-11-25-web-parity.md');
  const cuenta = (fuente: string, aguja: string) => fuente.split(aguja).length - 1;
  const viaje = validacion.slice(indiceDe(validacion, '### Despliegue de la ronda FE'), indiceDe(validacion, '### Despliegue de la ronda FD', 0, 'cierre'));
  const ronda = validacion.slice(indiceDe(validacion, '### Ronda FE web'), indiceDe(validacion, '### Despliegue de la ronda FE', 0, 'cierre'));

  it('la ronda está escrita donde se lee', () => {
    expect(cuenta(validacion, '### Ronda FE web ·'), 'la ficha de la ronda').toBe(1);
    expect(validacion).toContain('### Ronda FE web · las dos fichas que cerraban el fotograma, bajadas al gateway · 28 de noviembre de 2026');
    expect(validacion.indexOf('### Ronda FD web')).toBeLessThan(validacion.indexOf('### Ronda FE web'));
    expect(validacion.indexOf('### Ronda FE web')).toBeLessThan(validacion.indexOf('### Despliegue de la ronda FE'));
    expect(validacion.indexOf('### Despliegue de la ronda FE')).toBeLessThan(validacion.indexOf('### Despliegue de la ronda FD'));
    // FF subió delante de FE en la misma ficha de capas: la frase de FE gana su prefijo, no se borra.
    expect(capas).toContain('Antes de FF, el bloque más reciente sube al gateway las dos fichas que cerraban el fotograma (ronda FE):');
    expect(capas).toContain('Antes de FE, el bloque más reciente sube al gateway la ficha de la multimedia de pago (ronda FD):');
    expect(plan).toContain('## Ampliación hasta la ronda VIII');
    expect(plan).toContain('EZ, FA, FB, FC, FD, FE, FF, GG, HH, II, III, IV, V, VI) añadieron bloques enteros');
    expect(plan).toContain('FE baja al gateway las dos fichas que quedaban en el fotograma, `gift` e `invoice`.');
  });

  it('la ficha de la ronda mide lo que había antes de tocarlo', () => {
    for (const aguja of ['**una sola línea física**', 'el puente no sangró la línea de la factura', 'product==null||product.title==null?"Pago de Telegram"', 'limit(gift.text.text,500)', '`tdlib.ts:185` ya nombraba `messageInvoice`']) {
      expect(ronda, `la ficha olvidó ${aguja}`).toContain(aguja);
    }
    for (const medida of ['**68** renglones, **4.429** bytes', '**62** renglones, **4.316** bytes', '**190** renglones, **9.369** bytes', '**172** renglones, **9.107** bytes', '`giftInfo:49-68`', '`invoiceInfo:48-62`']) {
      expect(ronda, `la ficha dejó de medir ${medida}`).toContain(medida);
    }
    expect(ronda).toContain('Cerradas las seis claves que dejó EZ');
    expect(ronda).toContain('Nada contra una cuenta real');
    expect(ronda).toContain('las cuatro guardas de `MessageMediaEdit.java:81-91`');
    expect(ronda).toContain('los botones de mejora viven en `GiftsPanel.tsx:128` y `:129`');
  });

  it('la ficha del viaje mide los cuatro archivos que subieron', () => {
    expect(cuenta(validacion, '### Despliegue de la ronda FE ·'), 'la ficha del viaje').toBe(1);
    const bloques: [string, string, number, number, number?][] = [
      ['apps/api/src/telegram/web-gift.ts', '../../api/src/telegram/web-gift.ts', 68, 4_429],
      ['apps/api/src/telegram/web-invoice.ts', '../../api/src/telegram/web-invoice.ts', 62, 4_316],
      ['apps/api/src/telegram/tdlib.ts', '../../api/src/telegram/tdlib.ts', 2_362, 149_929, 155_757], // FR: el aviso oído y su publicación escriben encima de `:652`, `:1434` y `:2113`: 888 bytes y ni un renglón. FS: el fix ajeno suma trece bytes al mapa sin abrirle renglón. FT: el trabajo ajeno del premium oye `updateOption` y `updateUser` y escribe 829 bytes encima del mapa sin abrir renglón.
      ['packages/telegram/src/web-state.ts', '../../../packages/telegram/src/web-state.ts', 326, 27_014, 27_305], // FR: la FR declara los huecos junto a `notifications`: 291 bytes y ni un renglón.
    ];
    for (const [nombre, ruta, renglones, peso, despues] of bloques) {
      const i = viaje.indexOf(nombre);
      expect(i, `${nombre} nombrado en la ficha del viaje`).toBeGreaterThan(-1);
      const tramoNombre = viaje.slice(i, indiceDe(viaje, '—', i, 'cierre'));
      expect(tramoNombre, `${nombre} medido en renglones`).toContain(`**${numero(renglones)}**`);
      expect(tramoNombre, `${nombre} medido en bytes`).toContain(`**${numero(peso)}**`);
      expect(tramoNombre, `${nombre} con su SHA-256`).toMatch(/`[0-9a-f]{64}`/);
      expect(viaje, `${nombre} medido del lado del servidor`).toContain(`**${renglones}/${peso}**`);
      expect(texto(ruta).split('\n').length - 1, `${nombre} conserva sus renglones`).toBeGreaterThanOrEqual(renglones);
      // GG escribió su aguja `chatKnown` en `:2266` encima de la que dejó FE: los renglones siguen y el peso de
      // la ficha queda intacto; lo que se re-ancla es el peso del árbol.
      expect(bytes(ruta), `${nombre} pesa lo que midió ${despues ? 'la ronda más reciente' : 'su viaje'}`).toBe(despues ?? peso);
    }
    // El estado que dejó FD, leído del propio respaldo, y lo que no existía antes del viaje.
    expect(viaje).toContain('no hay que recordarlo de memoria');
    expect(viaje).toContain('**149.443**');
    expect(viaje).toContain('**6.421**');
    expect(viaje).toContain('**26.302**');
    expect(viaje).toContain('**no existe** ningún `web-gift.ts` ni `web-invoice.ts`');
    expect(viaje).toContain('**5.141** renglones y **339.971** bytes');
  });

  it('la ficha del viaje dice lo que subió, lo que no y cómo se midió', () => {
    expect(viaje).toContain('{"files":65,"differences":[]}');
    expect(viaje).toContain('**65** barridos');
    expect(viaje).toContain('pre-deploy-FE-20261128-084104.zip');
    expect(viaje).toContain('**662.653**');
    expect(viaje).toContain('77897fb21237aa1734dae7f578166e76c6aa9648f268d8f39b8beb9d4d6130a4');
    expect(viaje).toContain('1f939a95a2b621f5456b57e65a9245ebbaac036504fc25d27863f6d7b82ec1bd');
    expect(viaje).toContain('e9d74e7975c81777c7381094a665624f797edf9d2004f7a5b95587911180efa6');
    expect(viaje).toContain('51fa55da737c68c6c93fa3a4787aff79f082db2ed01d18fcac6c4bd310daebc7');
    expect(viaje).toContain('e4c0c64c39af71991528503753df88447b09b7df77851ccdb1b21ad07cde3459');
    expect(viaje).toContain('88834bac550fc8d300d5368b78c2a46801077547fdcd0e9bd66a9fbb7d68dddc');
    // La única corrección del viaje fue una frase del comentario: la aguja citaba el nombre del JSON.
    expect(viaje).toContain('un retrabajo, de comentario y no de código');
    expect(viaje).toContain('**4.274**');
    expect(viaje).toContain('**14352** y **4192**');
    expect(viaje).toContain('**7348** y **17824**');
    expect(viaje).toContain('127.0.0.1:8788');
    expect(viaje).toContain('{"status":"ok","service":"wrgram-api","version":"0.1.0"}');
    expect(viaje).toContain('"methods":354');
    expect(viaje).toContain('No hubo nada que publicar');
    expect(viaje).toContain('sin `wrangler`');
    expect(viaje).toContain('index-YTcU7r8g.js');
  });
});
