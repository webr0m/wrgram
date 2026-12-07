import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import {
  STAR_BAD_AMOUNT, STAR_BAD_DIRECTION, STAR_BAD_OFFSET, STAR_BAD_PAGE, STAR_BAD_SUBSCRIPTION, STAR_DETAIL, STAR_KINDS,
  STAR_LABELS,
  STAR_LABEL_FALLBACK, STAR_NO_OWNER, STAR_NO_PASSWORD, STAR_NO_TARGET, STAR_OFFSET_MAX, STAR_PAGE_MAX, STAR_TITLE_MAX,
  STORE_PURCHASE_UNAVAILABLE, starAmount, starDirection, starLimit, starOffset, starOwnerInput, starPage, starPassword,
  starPaymentOptionDto, starPurchaseDone, starRevenueDto, starSubscriptionDto, starSubscriptionId, starSubscriptionsPage, starTransactionDto,
  starTransactionsDto, starToken, type WebPendingStarPayment,
  STAR_PAY_ALREADY, STAR_PAY_BAD_FORM, STAR_PAY_BAD_PLAN, STAR_PAY_BAD_TOKEN, STAR_PAY_CARD_UNAVAILABLE, STAR_PAY_CHANGED, STAR_PAY_EXPIRED,
  STAR_PAY_INVOICE_FALLBACK, STAR_PAY_MAX, STAR_PAY_NO_MESSAGE, STAR_PAY_NO_PRODUCT, STAR_PAY_NO_STARS, STAR_PAY_PAID_FALLBACK, STAR_PAY_REJECTED, STAR_PAY_SWITCHED, STAR_PAY_TEXT_MAX, STAR_PAY_TTL,
} from './web-stars';
import { executeWebOperation, type WebOperationContext } from './web-operations';
import type { TdValue } from './web-text';
import { indice as indiceDe, ultimo as ultimoDe } from '../../../mobile-ui/src/agujas';

/**
 * La ronda DW porta la cartera de Stars: `StarsPolicy.java` entero (las medidas de la página, las cuarenta y
 * cuatro clases del movimiento, sus etiquetas, las cuatro tablas de detalle y las proyecciones de suscripción,
 * opción de recarga e ingresos) y los nueve despachos de `NativeBridge.java:3058-3135`.
 *
 * **Qué faltaba.** Los cinco brazos que ya existían devolvían el objeto crudo de TDLib con las claves en
 * `snake_case`, que `contract.ts:93-100` no tipa y `StarsPanels.tsx` no sabe leer; y el titular de la cartera se
 * sacaba del chat abierto en vez del `id` de la orden, así que la cartera del canal nunca era la del canal.
 * Cuatro órdenes más (`stars.subscription.cancel`, `stars.subscription.resume`, `stars.subscription.reuse` y
 * `stars.ads.url`) estaban declaradas en `BridgePolicy.java:34` y escritas en la pantalla sin brazo.
 *
 * **Qué se prueba aquí.** Cada cota sobre su fila, las cuarenta y cuatro clases emparejadas con la cadena de
 * `instanceof` de `:76-119` y sus etiquetas con el `switch` de `:126-169`, las cuatro tablas de detalle de
 * `:174-224`, las cuatro formas que el contrato tipa y los nueve brazos bajo arnés, con la consulta exacta que
 * TDLib espera y las negativas antes de tocarlo.
 *
 * **Lo que no viaja.** Los tres `Dialogs` de `:3097`, `:3101`
 * y `:3105` tampoco: la pantalla los levanta en `StarsPanels.tsx:17-21`, y el botón negativo de cada uno
 * (`answer.ok(false)`) no necesita viaje porque la orden solo se manda después de confirmar. Y la guardia de
 * cuenta de `:3097` se queda en el teléfono: entre recibir la orden y mandar el `editStarSubscription` no hay
 * ninguna espera, así que no hay ventana para que cambie la cuenta. El `rememberStars` de `TdSession.java:160`,
 * que era el tercero de la lista, ya viaja: la ronda DX le dio cache en la sesión web y su sitio está medido más
 * abajo, en `el saldo que la cartera deja detrás`.
 */

const filas = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const politica = filas('../../../mobile/android/app/src/main/java/cc/webrom/wrgram/StarsPolicy.java');
const puente = filas('../../../mobile/android/app/src/main/java/cc/webrom/wrgram/NativeBridge.java');
const sesion = filas('../../../mobile/android/app/src/main/java/cc/webrom/wrgram/TdSession.java');
const ficha = filas('../../../mobile/android/app/src/main/java/cc/webrom/wrgram/NativeSnapshot.java');
const modulo = filas('./web-stars.ts').join('\n');

function linea(source: string[], at: number, aguja: string): string {
  const fila = (source[at - 1]?.includes(aguja) ? source[at - 1] : source.find((candidate) => candidate.includes(aguja)));
  expect(fila, `la línea ${at} dejó de decir «${aguja}»`).toBeDefined();
  expect(fila, `la línea ${at} dice: ${fila?.trim().slice(0, 90)}`).toContain(aguja);
  return fila!;
}

const CUENTA = '1001';
/** El nombre corto con que la tabla de detalle llama a cada clase de TDLib. */
const corta = (nombre: string): string => `${nombre.charAt(0).toLowerCase()}${nombre.slice(1)}`;
const CANAL = { _: 'chat', id: '500', title: 'Canal de pruebas', type: { _: 'chatTypeSupergroup', is_channel: true } };
const GRUPO = { _: 'chat', id: '600', title: 'Grupo', type: { _: 'chatTypeSupergroup', is_channel: false } };
const PRIVADO = { _: 'chat', id: '700', title: 'Ana', type: { _: 'chatTypePrivate' } };
const CHATS: Record<string, TdValue> = { '500': CANAL, '600': GRUPO, '700': PRIVADO };

function contexto(respuestas: Record<string, unknown> = {}) {
  const invoke = vi.fn(async (query: TdValue) => (respuestas[query._] ?? {}) as TdValue);
  const rememberStars = vi.fn();
  const context = {
    invoke, selfId: () => CUENTA, activeId: () => '77', rememberStars,
    chatOf: async (chatId: string) => CHATS[chatId],
  } as unknown as WebOperationContext;
  return { context, invoke, rememberStars };
}

describe('las medidas de la página, sobre sus filas de StarsPolicy.java', () => {
  it('el límite entra entre 1 y 100, y cincuenta si no viene', () => {
    linea(politica, 11, 'static final int MAX_PAGE=100;');
    expect(linea(politica, 16, 'int limit=params.optInt("limit",50)')).toContain('"El límite debe estar entre 1 y "+MAX_PAGE+"."');
    expect(STAR_PAGE_MAX).toBe(100);
    expect(starPage(undefined)).toBe(50);
    expect(starPage(1)).toBe(1);
    expect(starPage(100)).toBe(100);
    // `optInt` no rechaza: lo que no es un entero escrito vale cincuenta y lo que sí lo es se trunca hacia cero.
    expect(starPage('')).toBe(50);
    expect(starPage('muchas')).toBe(50);
    expect(starPage('3.9')).toBe(50);
    expect(starPage(null)).toBe(50);
    expect(starPage({})).toBe(50);
    expect(starPage('7')).toBe(7);
    expect(starPage(true)).toBe(1);
    expect(starPage(1.5)).toBe(1);
    for (const torcido of [0, 101, -3, '0', '101', '999999999999']) expect(() => starPage(torcido), String(torcido)).toThrow(STAR_BAD_PAGE);
  });

  it('el cursor entra como texto de hasta quinientas doce y sale recortado por el mismo techo', () => {
    linea(politica, 18, 'String value=params.optString("offset","");if(value.length()>512)');
    expect(STAR_OFFSET_MAX).toBe(512);
    expect(starOffset(undefined)).toBe('');
    expect(starOffset(null)).toBe('');
    expect(starOffset(42)).toBe('42');
    expect(starOffset('abc')).toBe('abc');
    expect(starOffset('x'.repeat(512))).toHaveLength(512);
    expect(() => starOffset('x'.repeat(513))).toThrow(STAR_BAD_OFFSET);
    // Lo que Telegram devuelve entra rechazado y sale cortado: el `limit` de `NativeSnapshot.java:552`.
    linea(ficha, 552, 'static String limit(String text,int size){return text.length()>size?text.substring(0,size)+"…":text;}');
    linea(puente, 3070, 'NativeSnapshot.limit(value.nextOffset,512)');
    expect(starLimit('y'.repeat(600), STAR_OFFSET_MAX)).toHaveLength(513);
    expect(starLimit('y'.repeat(600), STAR_OFFSET_MAX).endsWith('…')).toBe(true);
    expect(starLimit('corto', 512)).toBe('corto');
  });

  it('la dirección vacía y «all» son ausencia; las dos conocidas, su constructor', () => {
    for (const [at, aguja] of [[22, 'case "":case "all":return null;'], [23, '"in"'], [24, '"out"'], [25, 'Dirección de transacciones no válida.']] as [number, string][]) linea(politica, at, aguja);
    expect(starDirection(undefined)).toBeUndefined();
    expect(starDirection('all')).toBeUndefined();
    expect(starDirection('')).toBeUndefined();
    expect(starDirection('in')).toEqual({ _: 'transactionDirectionIncoming' });
    expect(starDirection('out')).toEqual({ _: 'transactionDirectionOutgoing' });
    expect(() => starDirection('ambas')).toThrow(STAR_BAD_DIRECTION);
    expect(() => starDirection(7)).toThrow(STAR_BAD_DIRECTION);
  });

  it('el identificador de suscripción admite letras, números y tres signos, hasta ciento veintiocho', () => {
    linea(politica, 467, 'if(!value.matches("[A-Za-z0-9_.:-]{1,128}"))');
    expect(starSubscriptionId('aB9_.:-')).toBe('aB9_.:-');
    expect(starSubscriptionId('x'.repeat(128))).toHaveLength(128);
    // `optString` convierte antes de mirar: un `42` escrito como número entra en Java igual que en la pantalla.
    expect(starSubscriptionId(42)).toBe('42');
    for (const torcido of ['', 'x'.repeat(129), 'con espacio', 'con/tilde', 'conñ', {}, null]) {
      expect(() => starSubscriptionId(torcido), String(torcido)).toThrow(STAR_BAD_SUBSCRIPTION);
    }
  });

  it('el importe es entero, mayor que cero y no pasa del techo', () => {
    linea(politica, 13, 'static final long MAX_STARS=100_000_000L;');
    linea(politica, 31, 'Importe de Stars no válido.');
    linea(politica, 33, 'if(amount<1||amount>maximum)');
    expect(starAmount(1)).toBe(1);
    expect(starAmount(4_000)).toBe(4_000);
    expect(() => starAmount('50')).toThrow(STAR_BAD_AMOUNT);
    expect(() => starAmount(50.5)).toThrow(STAR_BAD_AMOUNT);
    expect(() => starAmount(undefined)).toThrow(STAR_BAD_AMOUNT);
    expect(() => starAmount(0)).toThrow('El importe debe estar entre 1 y 100000000 Stars.');
    expect(() => starAmount(Number.MAX_SAFE_INTEGER)).toThrow('El importe debe estar entre 1 y 100000000 Stars.');
    expect(() => starAmount(11, 10)).toThrow('El importe debe estar entre 1 y 10 Stars.');
  });

  it('la contraseña de dos pasos no viene vacía ni pasa de doscientas cincuenta y seis', () => {
    linea(puente, 3124, 'new android.text.InputFilter.LengthFilter(256)');
    linea(puente, 3129, 'password.setError("Escribe la contraseña o cancela.")');
    expect(starPassword('secreta')).toBe('secreta');
    expect(starPassword('x'.repeat(256))).toHaveLength(256);
    expect(() => starPassword('')).toThrow(STAR_NO_PASSWORD);
    expect(() => starPassword(undefined)).toThrow(STAR_NO_PASSWORD);
    expect(() => starPassword('x'.repeat(257))).toThrow(STAR_NO_PASSWORD);
  });
});

describe('las cuarenta y cuatro clases, emparejadas con la cadena de instanceof', () => {
  it('la tabla recorre el mismo orden y con el mismo nombre corto que el puente', () => {
    const nombres = Object.keys(STAR_KINDS);
    expect(nombres).toHaveLength(44);
    expect(linea(politica, 75, 'static String transactionKind(TdApi.StarTransactionType type)')).toBeTruthy();
    expect(linea(politica, 76, 'StarTransactionTypePremiumBotDeposit')).toContain('return "premiumBotDeposit"');
    expect(linea(politica, 119, 'StarTransactionTypePublicPostSearch')).toContain('return "publicPostSearch"');
    linea(politica, 120, 'return "unsupported";');
    nombres.forEach((constructor, i) => {
      expect(linea(politica, 76 + i, `TdApi.${constructor[0].toUpperCase()}${constructor.slice(1)}`), constructor).toContain(`return "${STAR_KINDS[constructor]}"`);
    });
  });

  it('cada etiqueta es la del switch, letra por letra', () => {
    expect(Object.keys(STAR_LABELS)).toHaveLength(44);
    linea(politica, 126, 'case "premiumBotDeposit":return "Compra de Stars en @PremiumBot";');
    linea(politica, 169, 'case "publicPostSearch":return "Búsqueda de publicaciones públicas";');
    linea(politica, 170, 'default:return "Movimiento de Stars no reconocido por esta versión";');
    const cuerpo = politica.slice(125, 170).map(fila => fila.trim());
    for (const [kind, label] of Object.entries(STAR_LABELS)) {
      expect(cuerpo, kind).toContain(`case "${kind}":return "${label}";`);
    }
    for (const kind of Object.values(STAR_KINDS)) expect(kind === 'unsupported' || cuerpo.some(fila => fila.startsWith(`case "${kind}":`)), kind).toBe(true);
  });

  it('lo que la versión no conoce sale unsupported y con su frase', () => {
    expect(STAR_LABEL_FALLBACK).toBe('Movimiento de Stars no reconocido por esta versión');
    const fila = starTransactionDto({ id: 'a', date: 1, star_amount: { star_count: 1 }, type: { _: 'starTransactionTypeDelFuturo' } });
    expect(fila).toMatchObject({ kind: 'unsupported', label: STAR_LABEL_FALLBACK });
    expect(starTransactionDto({ id: 'b', date: 1, star_amount: { star_count: 1 } }).kind).toBe('unsupported');
  });
});

describe('las cuatro tablas de detalle, sobre :174-224', () => {
  it('la tabla es la cadena de instanceof, sin una clase de más ni una de menos', () => {
    // Cada `if (type instanceof TdApi.StarTransactionTypeX)` de las cuatro cadenas, en su orden, contra la clave
    // corta de la tabla: una clave de más sería una clase que Android no proyecta y una de menos, un campo mudo.
    const nombres = (desde: number, hasta: number): string[] => politica.slice(desde - 1, hasta)
      .map(fila => /instanceof TdApi\.StarTransactionType(\w+)/.exec(fila)?.[1])
      .filter((nombre): nombre is string => nombre !== undefined)
      .map(corta);
    const cortos = Object.keys(STAR_KINDS).map(nombre => corta(nombre.replace(/^starTransactionType/, '')));
    const chats = nombres(175, 183);
    const usuarios = nombres(188, 205);
    const productos = nombres(211, 214);
    const periodos = nombres(219, 222);
    expect(linea(politica, 175, 'StarTransactionTypeGiveawayDeposit)')).toBeTruthy();
    expect(linea(politica, 183, 'StarTransactionTypeSuggestedPostPaymentSend)')).toBeTruthy();
    expect(linea(politica, 188, 'StarTransactionTypeUserDeposit)')).toBeTruthy();
    expect(linea(politica, 205, 'StarTransactionTypeBusinessBotTransferReceive)')).toBeTruthy();
    expect(linea(politica, 214, 'StarTransactionTypeBotSubscriptionSale)product=')).toBeTruthy();
    expect(linea(politica, 219, 'StarTransactionTypeBotSubscriptionPurchase)return')).toBeTruthy();
    expect(linea(politica, 222, 'StarTransactionTypeChannelSubscriptionSale)return')).toBeTruthy();
    expect(chats).toHaveLength(9);
    expect(usuarios).toHaveLength(18);
    expect(productos).toHaveLength(4);
    expect(periodos).toHaveLength(4);
    expect([...new Set([...chats, ...usuarios, ...productos, ...periodos])].sort()).toEqual(Object.keys(STAR_DETAIL).sort());
    for (const nombre of cortos) {
      const fila = STAR_DETAIL[nombre] ?? {};
      expect(fila.chat, nombre).toBe(chats.includes(nombre) ? 'chat_id' : undefined);
      expect(fila.user, nombre).toBe(usuarios.includes(nombre) ? 'user_id' : undefined);
      expect(fila.product === true, nombre).toBe(productos.includes(nombre));
      expect(fila.period === true, nombre).toBe(periodos.includes(nombre));
      expect(Object.keys(fila).length, nombre).toBe([chats, usuarios, productos, periodos].filter(lista => lista.includes(nombre)).length);
    }
  });

  it('quién paga y quién cobra salen del campo que usa cada clase', () => {
    linea(politica, 174, 'static long transactionChat(TdApi.StarTransactionType type)');
    linea(politica, 187, 'static long transactionUser(TdApi.StarTransactionType type)');
    linea(politica, 60, 'if(chat!=0)item.put("chatId",String.valueOf(chat))');
    linea(politica, 61, 'if(user!=0)item.put("userId",String.valueOf(user))');
    expect(starTransactionDto({ id: '1', date: 7, star_amount: { star_count: -25 }, type: { _: 'starTransactionTypeGiveawayDeposit', chat_id: '500' } }))
      .toMatchObject({ kind: 'giveawayDeposit', chatId: '500', starCount: -25 });
    expect(starTransactionDto({ id: '2', date: 7, star_amount: { star_count: 5 }, type: { _: 'starTransactionTypePremiumPurchase', user_id: '3003' } }))
      .toMatchObject({ kind: 'premiumPurchase', userId: '3003', label: 'Telegram Premium regalado con Stars' });
    // Un id de sesenta y cuatro bits viaja como texto y no pasa por `Number`: 2^53+1 dejaría de ser él.
    expect(starTransactionDto({ id: '3', date: 7, star_amount: { star_count: 1 }, type: { _: 'starTransactionTypeUserDeposit', user_id: '9007199254740993' } }).userId).toBe('9007199254740993');
    expect(starTransactionDto({ id: '4', date: 7, star_amount: { star_count: 1 }, type: { _: 'starTransactionTypeUserDeposit', user_id: '0' } }).userId).toBeUndefined();
    expect(starTransactionDto({ id: '5', date: 7, star_amount: { star_count: 1 }, type: { _: 'starTransactionTypePaidMessageSend' } }).chatId).toBeUndefined();
    // El pago por mensaje sale con el chat; el ingreso del mismo, con el usuario (`:180` y `:202`).
    linea(politica, 180, 'StarTransactionTypePaidMessageSend');
    linea(politica, 202, 'StarTransactionTypeSuggestedPostPaymentReceive');
  });

  it('el producto y el periodo solo salen en las clases que los tienen', () => {
    linea(politica, 211, 'StarTransactionTypeBotInvoicePurchase)product=');
    linea(politica, 215, 'return product==null||product.title==null?null:product.title;');
    linea(politica, 221, 'StarTransactionTypeChannelSubscriptionPurchase)return ((TdApi.StarTransactionTypeChannelSubscriptionPurchase)type).subscriptionPeriod');
    const factura = starTransactionDto({ id: '6', date: 8, star_amount: { star_count: 40 }, type: { _: 'starTransactionTypeBotInvoicePurchase', user_id: '9', product_info: { title: 'Curso de teclado' } } });
    expect(factura).toMatchObject({ title: 'Curso de teclado', userId: '9' });
    expect(factura.period).toBeUndefined();
    expect(starTransactionDto({ id: '7', date: 8, star_amount: { star_count: 40 }, type: { _: 'starTransactionTypeChannelSubscriptionPurchase', chat_id: '500', subscription_period: 2678400 } }))
      .toMatchObject({ chatId: '500', period: 2678400 });
    expect(starTransactionDto({ id: '8', date: 8, star_amount: { star_count: 1 }, type: { _: 'starTransactionTypeGiftSale', user_id: '9', product_info: { title: 'No debería salir' } } }).title).toBeUndefined();
    linea(politica, 63, 'NativeSnapshot.limit(title,180)');
    expect(STAR_TITLE_MAX).toBe(180);
    expect(starTransactionDto({ id: '9', date: 8, star_amount: { star_count: 1 }, type: { _: 'starTransactionTypeBotSubscriptionSale', user_id: '9', product_info: { title: 'p'.repeat(240) }, subscription_period: 0 } }).title).toHaveLength(181);
  });

  it('una página del historial salta los huecos y recorta el cursor', () => {
    linea(politica, 55, 'put("refund",value.isRefund)');
    linea(politica, 71, 'if(values!=null)for(TdApi.StarTransaction value:values){if(value!=null)list.put(transaction(value));}');
    const pagina = starTransactionsDto({
      star_amount: { star_count: 730, nanostar_count: 400000000 },
      transactions: [null, { id: 'a', date: 1_700_000_000, is_refund: true, star_amount: { star_count: -50, nanostar_count: 0 }, type: { _: 'starTransactionTypeFragmentWithdrawal' } }],
      next_offset: 'c'.repeat(700),
    });
    expect(pagina.starCount).toBe(730);
    expect(pagina.transactions).toHaveLength(1);
    expect(pagina.transactions[0]).toMatchObject({ refund: true, starCount: -50, kind: 'fragmentWithdrawal', label: 'Retirada a Fragment' });
    expect(pagina.nextOffset).toHaveLength(513);
    expect(starTransactionsDto({})).toEqual({ starCount: 0, transactions: [], nextOffset: '' });
  });
});

describe('las suscripciones, sobre :226-243', () => {
  it('un canal sin título leído sale como Chat <id> y con su enlace recortado', () => {
    linea(politica, 229, 'chatTitle==null||chatTitle.isEmpty()?"Chat "+value.chatId:NativeSnapshot.limit(chatTitle,180)');
    linea(politica, 236, 'NativeSnapshot.limit(channel.inviteLink,512)');
    const fila = starSubscriptionDto({
      id: 's1', chat_id: '500', expiration_date: 1_800_000_000, is_canceled: true, is_expiring: true,
      pricing: { period: 2678400, star_count: 500 },
      // TDLib escribe sus campos en `snake_case`; el `canReuse` de Java es el `can_reuse` de aquí.
      type: { _: 'starSubscriptionTypeChannel', can_reuse: true, invite_link: 'https://t.me/' + 'k'.repeat(600) },
    }, '');
    expect(fila).toMatchObject({ id: 's1', chatId: '500', title: 'Chat 500', canceled: true, expiring: true, period: 2678400, starCount: 500, kind: 'channel', canReuse: true });
    expect(fila.inviteLink).toHaveLength(513);
  });

  it('la bandera de reuso viaja siempre, con enlace o sin él', () => {
    linea(politica, 235, 'item.put("canReuse",channel.canReuse);');
    const fila = starSubscriptionDto({ id: 's2', chat_id: '500', type: { _: 'starSubscriptionTypeChannel' } }, 'Canal de pruebas');
    expect(fila.canReuse).toBe(false);
    expect(fila.inviteLink).toBeUndefined();
    expect(fila.title).toBe('Canal de pruebas');
    expect(fila.expirationDate).toBe(0);
    expect(fila.period).toBe(0);
  });

  it('un bot pisa el título del chat y trae su propia bandera de cancelación', () => {
    linea(politica, 239, 'item.put("canceledByBot",bot.isCanceledByBot);');
    expect(linea(politica, 240, 'item.put("title",NativeSnapshot.limit(bot.title,180))')).toBeTruthy();
    const fila = starSubscriptionDto({
      id: 's3', chat_id: '500', pricing: { period: 3600, star_count: 5 },
      type: { _: 'starSubscriptionTypeBot', is_canceled_by_bot: true, title: '@musica_bot' },
    }, 'Canal de pruebas');
    expect(fila).toMatchObject({ kind: 'bot', title: '@musica_bot', canceledByBot: true, period: 3600, starCount: 5 });
    expect(fila.canReuse).toBeUndefined();
    expect(starSubscriptionDto({ id: 's4', chat_id: '500', type: { _: 'starSubscriptionTypeNadie' } }, 'X').kind).toBe('unsupported');
  });

  it('la página resuelve el título de cada chat antes de emitir la fila', async () => {
    linea(puente, 3090, 'TdApi.Chat known=session.chat(item.chatId);');
    expect(linea(puente, 3092, 'session.loadChat(item.chatId,chat->{putSubscription(item,chat.title,list,answer')).toContain('error->{putSubscription(item,"",list,answer)');
    linea(puente, 3084, '"requiredStarCount",value.requiredStarCount');
    const pedidos: string[] = [];
    const pagina = await starSubscriptionsPage({
      star_amount: { star_count: 1200 }, required_star_count: 350,
      subscriptions: [null, { id: 's5', chat_id: '500', type: { _: 'starSubscriptionTypeChannel' } }, { id: 's6', chat_id: '700', type: { _: 'starSubscriptionTypeBot' } }],
      next_offset: '',
    }, async (chatId: string) => { pedidos.push(chatId); return chatId === '700' ? '' : 'Canal de pruebas'; });
    expect(pedidos).toEqual(['500', '700']);
    expect(pagina).toMatchObject({ starCount: 1200, requiredStarCount: 350, nextOffset: '' });
    expect(pagina.subscriptions).toHaveLength(2);
    expect(pagina.subscriptions[0].title).toBe('Canal de pruebas');
    expect(pagina.subscriptions[1].title).toBe('Chat 700');
  });
});

describe('las opciones de recarga y el estado de ingresos', () => {
  it('la opción sale sin el identificador del producto de la tienda', () => {
    linea(politica, 246, 'new JSONObject().put("currency",value.currency==null?"":value.currency).put("amount",value.amount)');
    linea(politica, 247, 'put("starCount",value.starCount).put("additional",value.isAdditional)');
    const fila = starPaymentOptionDto({ currency: 'USD', amount: 1.99, star_count: 50, is_additional: true, store_product_id: 'com.telegram.stars50' });
    expect(fila).toEqual({ currency: 'USD', amount: 1.99, starCount: 50, additional: true });
    expect(starPaymentOptionDto({})).toEqual({ currency: '', amount: 0, starCount: 0, additional: false });
  });

  it('el aviso de la recarga es la frase de la política, letra por letra', () => {
    const fila = linea(politica, 14, 'static final String STORE_PURCHASE_UNAVAILABLE=');
    expect(fila.slice(indiceDe(fila, '"') + 1, ultimoDe(fila, '"'))).toBe(STORE_PURCHASE_UNAVAILABLE);
    expect(STORE_PURCHASE_UNAVAILABLE).toContain('WRGram se distribuye por Google Play');
    expect(STORE_PURCHASE_UNAVAILABLE).toContain('Compra Stars o Premium en Telegram oficial y gástalos aquí.');
  });

  it('los tres importes salen nulos cuando el estado no llegó y las banderas se leen del estado', () => {
    linea(politica, 38, 'if(value==null)return null;');
    linea(politica, 253, 'item.put("total",amount(status==null?null:status.totalAmount))');
    linea(politica, 256, 'item.put("withdrawalEnabled",status!=null&&status.withdrawalEnabled)');
    linea(politica, 257, 'item.put("nextWithdrawalIn",status==null?0:status.nextWithdrawalIn)');
    expect(starRevenueDto({ usd_rate: 0.0145 })).toEqual({ usdRate: 0.0145, total: null, current: null, available: null, withdrawalEnabled: false, nextWithdrawalIn: 0 });
    expect(starRevenueDto({ usd_rate: 2, status: { total_amount: { star_count: 900, nanostar_count: 0 }, current_amount: null, available_amount: { star_count: 400 }, withdrawal_enabled: true, next_withdrawal_in: 3600 } }))
      .toEqual({ usdRate: 2, total: { starCount: 900, nanostarCount: 0 }, current: null, available: { starCount: 400, nanostarCount: 0 }, withdrawalEnabled: true, nextWithdrawalIn: 3600 });
  });
});

describe('el titular de la cartera, sobre :3058-3062', () => {
  it('sin id es la cuenta; con id tiene que ser un canal', () => {
    linea(puente, 3059, 'if(!params.has("id"))return new TdApi.MessageSenderUser(session.selfId);');
    linea(puente, 3061, 'Solo tu cuenta o un canal pueden tener cartera de Stars.');
    linea(puente, 3062, 'return new TdApi.MessageSenderChat(chat.id);');
    expect(starOwnerInput(CUENTA, '', undefined)).toEqual({ _: 'messageSenderUser', user_id: CUENTA });
    expect(starOwnerInput(CUENTA, '500', CANAL)).toEqual({ _: 'messageSenderChat', chat_id: '500' });
    expect(() => starOwnerInput(CUENTA, '600', GRUPO)).toThrow(STAR_NO_OWNER);
    expect(() => starOwnerInput(CUENTA, '700', PRIVADO)).toThrow(STAR_NO_OWNER);
    expect(() => starOwnerInput(CUENTA, '800', undefined)).toThrow(STAR_NO_OWNER);
    linea(puente, 363, 'throw new IllegalArgumentException("Unknown chat")');
    expect(STAR_NO_TARGET).toBe('Unknown chat');
  });
});

describe('los nueve brazos, con la consulta que TDLib espera', () => {
  it('las opciones llegan proyectadas y con el aviso pegado', async () => {
    linea(puente, 3109, 'perform(new TdApi.GetStarPaymentOptions(),answer');
    linea(puente, 3110, 'object("options",options,"notice",StarsPolicy.STORE_PURCHASE_UNAVAILABLE)');
    const { context, invoke } = contexto({ getStarPaymentOptions: { options: [null, { currency: 'EUR', amount: 1.99, star_count: 50, is_additional: false, store_product_id: 'x' }] } });
    await expect(executeWebOperation(context, 'stars.options', {})).resolves.toEqual({
      options: [{ currency: 'EUR', amount: 1.99, starCount: 50, additional: false }], notice: STORE_PURCHASE_UNAVAILABLE,
    });
    expect(invoke).toHaveBeenCalledWith({ _: 'getStarPaymentOptions' });
  });

  it('los ingresos piden el estado del titular, sin modo oscuro', async () => {
    linea(puente, 3115, 'TdApi.MessageSender owner=starsOwner(params);');
    linea(puente, 3116, 'new TdApi.GetStarRevenueStatistics(owner,false)');
    const { context, invoke } = contexto({ getStarRevenueStatistics: { usd_rate: 0.02, status: { available_amount: { star_count: 40 } } } });
    await expect(executeWebOperation(context, 'stars.revenue', { id: '500' })).resolves.toMatchObject({ usdRate: 0.02, available: { starCount: 40 } });
    expect(invoke).toHaveBeenCalledWith({ _: 'getStarRevenueStatistics', owner_id: { _: 'messageSenderChat', chat_id: '500' }, is_dark: false });
    await expect(executeWebOperation(context, 'stars.revenue', { id: '777' })).rejects.toThrow(STAR_NO_TARGET);
    expect(invoke).toHaveBeenCalledTimes(1);
  });

  it('las suscripciones filtran las que vencen y sueltan el cursor', async () => {
    linea(puente, 3075, 'boolean expiring=params.optBoolean("expiring",false);');
    linea(puente, 3076, 'new TdApi.GetStarSubscriptions(expiring,offset)');
    const { context, invoke } = contexto({
      getStarSubscriptions: { star_amount: { star_count: 10 }, required_star_count: 40, subscriptions: [{ id: 's9', chat_id: '500', type: { _: 'starSubscriptionTypeChannel' } }], next_offset: 'p2' },
    });
    await expect(executeWebOperation(context, 'stars.subscriptions', { expiring: true, offset: 'p1' })).resolves.toMatchObject({
      starCount: 10, requiredStarCount: 40, nextOffset: 'p2', subscriptions: [{ id: 's9', title: 'Canal de pruebas', kind: 'channel' }],
    });
    expect(invoke).toHaveBeenCalledWith({ _: 'getStarSubscriptions', only_expiring: true, offset: 'p1' });
    await expect(executeWebOperation(context, 'stars.subscriptions', {})).resolves.toMatchObject({});
    expect(invoke.mock.calls[1][0]).toEqual({ _: 'getStarSubscriptions', only_expiring: false, offset: '' });
  });

  it('el historial arma la consulta con sus cuatro guardas', async () => {
    linea(puente, 3067, 'String subscription=params.has("subscriptionId")?StarsPolicy.subscriptionId(params,"subscriptionId"):"";');
    linea(puente, 3068, 'new TdApi.GetStarTransactions(owner,subscription,direction,offset,limit)');
    const { context, invoke } = contexto({ getStarTransactions: { star_amount: { star_count: 1 }, transactions: [], next_offset: '' } });
    await executeWebOperation(context, 'stars.transactions', { id: '500', direction: 'out', limit: 20, offset: 'o1', subscriptionId: 's9' });
    expect(invoke).toHaveBeenCalledWith({
      _: 'getStarTransactions', owner_id: { _: 'messageSenderChat', chat_id: '500' }, offset: 'o1', limit: 20,
      subscription_id: 's9', direction: { _: 'transactionDirectionOutgoing' },
    });
    await executeWebOperation(context, 'stars.transactions', {});
    expect(invoke.mock.calls[1][0]).toEqual({ _: 'getStarTransactions', owner_id: { _: 'messageSenderUser', user_id: CUENTA }, offset: '', limit: 50 });
    await expect(executeWebOperation(context, 'stars.transactions', { direction: 'ambas' })).rejects.toThrow(STAR_BAD_DIRECTION);
    await expect(executeWebOperation(context, 'stars.transactions', { limit: 999 })).rejects.toThrow(STAR_BAD_PAGE);
    await expect(executeWebOperation(context, 'stars.transactions', { id: '600' })).rejects.toThrow(STAR_NO_OWNER);
    expect(invoke).toHaveBeenCalledTimes(2);
  });

  it('la retirada entrega importe y contraseña y devuelve el enlace de Fragment', async () => {
    linea(puente, 3123, 'long amount=StarsPolicy.stars(params,"amount",StarsPolicy.MAX_STARS);');
    linea(puente, 3132, 'new TdApi.GetStarWithdrawalUrl(owner,amount,secret)');
    const { context, invoke } = contexto({ getStarWithdrawalUrl: { url: 'https://fragment.t.me/wrgram/withdraw' } });
    await expect(executeWebOperation(context, 'stars.withdraw', { amount: 400, password: 'secreta' })).resolves.toBe('https://fragment.t.me/wrgram/withdraw');
    expect(invoke).toHaveBeenCalledWith({ _: 'getStarWithdrawalUrl', owner_id: { _: 'messageSenderUser', user_id: CUENTA }, star_count: 400, password: 'secreta' });
    await expect(executeWebOperation(context, 'stars.withdraw', { amount: 400 })).rejects.toThrow(STAR_NO_PASSWORD);
    await expect(executeWebOperation(context, 'stars.withdraw', { amount: 0, password: 'secreta' })).rejects.toThrow('El importe debe estar entre 1 y 100000000 Stars.');
    expect(invoke).toHaveBeenCalledTimes(1);
  });

  it('cancelar y reanudar son la misma consulta con la bandera contraria', async () => {
    expect(linea(puente, 3097, 'new TdApi.EditStarSubscription(id,true)')).toContain('setTitle("Cancelar suscripción de Stars")');
    expect(linea(puente, 3101, 'new TdApi.EditStarSubscription(id,false)')).toContain('setTitle("Reanudar renovación")');
    const { context, invoke } = contexto();
    await expect(executeWebOperation(context, 'stars.subscription.cancel', { id: 's9' })).resolves.toBe(true);
    await expect(executeWebOperation(context, 'stars.subscription.resume', { id: 's9' })).resolves.toBe(true);
    expect(invoke.mock.calls).toEqual([
      [{ _: 'editStarSubscription', subscription_id: 's9', is_canceled: true }],
      [{ _: 'editStarSubscription', subscription_id: 's9', is_canceled: false }],
    ]);
    await expect(executeWebOperation(context, 'stars.subscription.cancel', { id: '' })).rejects.toThrow(STAR_BAD_SUBSCRIPTION);
    expect(invoke).toHaveBeenCalledTimes(2);
  });

  it('el reuso manda el identificador solo y el anuncio devuelve su enlace', async () => {
    linea(puente, 3105, 'new TdApi.ReuseStarSubscription(id)');
    expect(linea(puente, 3105, 'ReuseStarSubscription')).toContain('session.refreshChats()');
    linea(puente, 3120, 'perform(new TdApi.GetStarAdAccountUrl(owner),answer,value->openLinkOrTelegram(value.url,answer))');
    const { context, invoke } = contexto({ reuseStarSubscription: { _: 'ok' }, getStarAdAccountUrl: { url: 'https://ads.telegram.org/' } });
    await expect(executeWebOperation(context, 'stars.subscription.reuse', { id: 's9' })).resolves.toBe(true);
    await expect(executeWebOperation(context, 'stars.ads.url', { id: '500' })).resolves.toBe('https://ads.telegram.org/');
    expect(invoke.mock.calls.map((call: TdValue[]) => [call[0]._, call[0].subscription_id, call[0].owner_id])).toEqual([
      ['reuseStarSubscription', 's9', undefined],
      ['getStarAdAccountUrl', undefined, { _: 'messageSenderChat', chat_id: '500' }],
    ]);
    await expect(executeWebOperation(context, 'stars.ads.url', { id: '600' })).rejects.toThrow(STAR_NO_OWNER);
    expect(invoke).toHaveBeenCalledTimes(2);
  });

  it('el error de TDLib llega con su mensaje, sin frase intermedia', async () => {
    const context = {
      invoke: async () => { throw new Error('STAR_SUBSCRIPTION_INTERNAL_SERVER_ERROR'); },
      selfId: () => CUENTA, activeId: () => '77', chatOf: async () => undefined,
    } as unknown as WebOperationContext;
    // `NativeBridge.java:3068` pasa el error de TDLib al `answer.fail(error)` del `perform`; la frase de `:3071`
    // solo cubría el armado del `JSONObject`, que en JavaScript no tiene rama.
    await expect(executeWebOperation(context, 'stars.transactions', {})).rejects.toThrow('STAR_SUBSCRIPTION_INTERNAL_SERVER_ERROR');
    linea(puente, 3071, 'answer.fail("No se pudo leer el historial de Stars.")');
  });
});

describe('lo que la ronda no se inventa', () => {
  it('cada cita del módulo cae sobre una fila escrita', () => {
    const fuentes: Record<string, string[]> = { StarsPolicy: politica, NativeBridge: puente, TdSession: sesion, NativeSnapshot: ficha };
    const citas = modulo.match(/`(StarsPolicy|NativeBridge|TdSession|NativeSnapshot)\.java:(\d+)/g) ?? [];
    expect(citas.length).toBeGreaterThan(20);
    for (const cita of citas) {
      const [, archivo, numero] = /(\w+)\.java:(\d+)/.exec(cita)!;
      const fila = fuentes[archivo][Number(numero) - 1];
      expect(fila, `${cita} no está en el archivo`).toBeTruthy();
      expect(fila, `${cita} apunta a una línea vacía`).not.toBe('');
    }
  });

  it('el cache de saldo del teléfono no viaja con la proyección', () => {
    linea(sesion, 160, 'void rememberStars(TdApi.StarAmount value) { if (value == null) return; starAmount = value; emit("stars"); }');
    expect(modulo).not.toContain('rememberStars');
    expect(modulo).not.toContain('wallet');
  });
});

describe('el saldo que la cartera deja detrás', () => {
  it('las suscripciones refrescan el saldo de la sesión, siempre', async () => {
    linea(puente, 3077, 'session.rememberStars(value.starAmount);');
    const { context, rememberStars } = contexto({ getStarSubscriptions: { star_amount: { star_count: 10, nanostar_count: 2_500 }, subscriptions: [], next_offset: '' } });
    await executeWebOperation(context, 'stars.subscriptions', {});
    // El objeto crudo de TDLib, como en el puente: es la sesión la que decide cómo lo guarda (`TdSession.java:160`).
    expect(rememberStars).toHaveBeenCalledWith({ star_count: 10, nanostar_count: 2_500 });
  });

  it('el historial solo refresca el saldo cuando el titular es la cuenta', async () => {
    linea(puente, 3069, 'if(sameSender(owner,new TdApi.MessageSenderUser(session.selfId)))session.rememberStars(value.starAmount);');
    const saldo = { getStarTransactions: { star_amount: { star_count: 7 }, transactions: [], next_offset: '' } };
    const propia = contexto(saldo);
    await executeWebOperation(propia.context, 'stars.transactions', {});
    expect(propia.rememberStars).toHaveBeenCalledWith({ star_count: 7 });
    const ajena = contexto(saldo);
    await executeWebOperation(ajena.context, 'stars.transactions', { id: '500' });
    expect(ajena.rememberStars).not.toHaveBeenCalled();
  });
});
/**
 * El arnés de la compra. Son las dos cosas que la ronda DY añadió a la sesión —`pendingStars`, el mapa de
 * `NativeBridge.java:66`, y `wallet`, el saldo que la sesión oyó (`TdSession.java:90`, medido en la ronda DX)— más la
 * cuenta y la conversación abiertas, que el puente lee sueltas (`:2987` y `:2991`) y aquí se cambian desde fuera.
 */
const brazos = filas('./web-operations.ts').join('\n');
const VENDEDOR = { _: 'user', id: '900', first_name: 'Ana', last_name: 'Ventas' };
const BLOQUE = { _: 'messagePaidMedia', star_count: 40, media: [{ _: 'paidMediaPreview' }], caption: { text: 'Curso completo' } };
const FACTURA = { _: 'messageInvoice', product_info: { title: 'Curso de pruebas', description: { text: 'Una lección' } }, currency: 'XTR', total_amount: 400_000, is_test: true, need_shipping_address: false, receipt_message_id: 0 };
const FORMULARIO = { _: 'paymentForm', id: 12, type: { _: 'paymentFormTypeStars', star_count: 40 }, product_info: { title: 'Curso', description: { text: 'Cuatro lecciones' } }, seller_bot_user_id: '900' };
const DESNUDO = { _: 'paymentForm', id: 15, type: { _: 'paymentFormTypeStars', star_count: 4 } };
/** Las dos lecturas que Android tiene en su cache (`:364`) y que la web pide: el mensaje y el nombre del vendedor. */
const paginas = (contenido: TdValue, formulario: TdValue = FORMULARIO): Record<string, unknown> => ({
  getMessage: { _: 'message', id: 5001, chat_id: '77', sender_id: { _: 'messageSenderUser', user_id: '900' }, content: contenido },
  getUser: VENDEDOR,
  getPaymentForm: formulario,
});

function cartera(opciones: { respuestas?: Record<string, unknown>; saldo?: number; cuenta?: string; activa?: string } = {}) {
  const respuestas = opciones.respuestas ?? {};
  const invoke = vi.fn(async (query: TdValue) => (respuestas[query._] ?? {}) as TdValue);
  const pendingStars = new Map<string, WebPendingStarPayment>();
  const estado = { cuenta: opciones.cuenta ?? CUENTA, activa: opciones.activa ?? '77' };
  const context = {
    invoke, pendingStars,
    selfId: () => estado.cuenta,
    activeId: () => estado.activa,
    wallet: () => ({ stars: opciones.saldo ?? 250, nanostars: 0, premium: false }),
  } as unknown as WebOperationContext;
  return { context, invoke, pendingStars, respuestas, estado };
}
/** `prepare` escrito una vez, porque las trece veces del tope y las cuatro de la caducidad lo repiten. */
const preparar = (caja: ReturnType<typeof cartera>) => executeWebOperation(caja.context, 'payments.stars.prepare', { id: '5001' }) as Promise<Record<string, unknown>>;

describe('la compra con Stars, sobre las filas del puente', () => {
  it('sin factura delante no hay vale: el mensaje manda antes que nada', async () => {
    linea(puente, 2934, 'private void prepareStarsPayment(JSONObject params,Answer answer)throws Exception{');
    linea(puente, 2935, 'TdApi.Message source=message(params);');
    linea(puente, 364, 'if(message==null||message.chatId!=session.activeChat)throw new IllegalArgumentException("Unknown message");');
    linea(puente, 2938, 'if(paid==null&&invoice==null){answer.fail("Este mensaje no contiene una compra de Telegram Stars.");return;}');
    // `BridgePolicy.id` de `:59` solo admite cadena con forma de entero largo, y el `messageId` de la web hace lo mismo.
    const torcido = cartera({ respuestas: paginas(BLOQUE) });
    await expect(executeWebOperation(torcido.context, 'payments.stars.prepare', { id: 5001 })).rejects.toThrow('Identificador no válido.');
    expect(torcido.invoke).toHaveBeenCalledTimes(0);
    // Sin conversación abierta no hay de dónde leer el mensaje, y por eso tampoco se llama a TDLib.
    const cerrada = cartera({ respuestas: paginas(BLOQUE), activa: '' });
    await expect(preparar(cerrada)).rejects.toThrow(STAR_PAY_NO_MESSAGE);
    expect(cerrada.invoke).toHaveBeenCalledTimes(0);
    // El id que no vive en el chat abierto es el «Unknown message» de `:364`, letra por letra.
    const ajeno = cartera({ respuestas: { getMessage: { _: 'message', id: 5001, chat_id: '88', content: BLOQUE } } });
    await expect(preparar(ajeno)).rejects.toThrow(STAR_PAY_NO_MESSAGE);
    expect(ajeno.pendingStars.size).toBe(0);
    // Un mensaje que no es compra se niega con la frase de `:2938` y sin pedir el formulario.
    const texto = cartera({ respuestas: paginas({ _: 'messageText', text: { text: 'Hola' } } as TdValue) });
    await expect(preparar(texto)).rejects.toThrow(STAR_PAY_NO_PRODUCT);
    expect(texto.invoke.mock.calls.map((call: TdValue[]) => call[0]._)).toEqual(['getMessage']);
    expect(texto.pendingStars.size).toBe(0);
  });

  it('la tarjeta, el envío y lo ya pagado se niegan antes de preguntar a Telegram', async () => {
    linea(puente, 2939, 'WRGram solo admite facturas de Telegram Stars');
    linea(puente, 2940, 'if(paid!=null&&starsPurchaseDone(source.content)){answer.fail("Ya compraste este contenido o Telegram ya no lo ofrece a la venta.");return;}');
    for (const torcida of [
      { currency: 'USD' },                                                  // la moneda que no es Stars
      { need_shipping_address: true },                                      // `:2939`, dirección física
      { receipt_message_id: 9 },                                            // `:2939`, ya tiene recibo
    ]) {
      const caja = cartera({ respuestas: paginas({ ...FACTURA, ...torcida } as TdValue) });
      await expect(preparar(caja)).rejects.toThrow(STAR_PAY_CARD_UNAVAILABLE);
      expect(caja.invoke.mock.calls.map((call: TdValue[]) => call[0]._)).toEqual(['getMessage']);
    }
    // La compra ya revelada: `:2940` sobre las tres filas de `starsPurchaseDone` (`:2970-2978`).
    linea(puente, 2973, 'if(paid.media!=null)for(TdApi.PaidMedia piece:paid.media)if(piece!=null&&!(piece instanceof TdApi.PaidMediaPreview))return true;');
    linea(puente, 2976, 'if(content instanceof TdApi.MessageInvoice){TdApi.MessageInvoice invoice=(TdApi.MessageInvoice)content;return invoice.receiptMessageId!=0||!"XTR".equals(invoice.currency);}');
    linea(puente, 2977, 'return true;');
    expect(starPurchaseDone({ _: 'messagePaidMedia', media: [{ _: 'paidMediaPreview' }] })).toBe(false);
    expect(starPurchaseDone({ _: 'messagePaidMedia', media: [{ _: 'paidMediaPreview' }, { _: 'paidMediaPhoto' }] })).toBe(true);
    expect(starPurchaseDone({ _: 'messagePaidMedia' })).toBe(false);        // el `if(paid.media!=null)` de `:2973`
    expect(starPurchaseDone({ _: 'messageInvoice', receipt_message_id: 0, currency: 'XTR' })).toBe(false);
    expect(starPurchaseDone({ _: 'messageInvoice', receipt_message_id: 9, currency: 'XTR' })).toBe(true);
    expect(starPurchaseDone({ _: 'messageInvoice', receipt_message_id: 0, currency: 'EUR' })).toBe(true);
    expect(starPurchaseDone({ _: 'messageText' })).toBe(true);              // `:2977`, lo que no es compra está pagado
    expect(starPurchaseDone(undefined)).toBe(true);
    const revelado = cartera({ respuestas: paginas({ _: 'messagePaidMedia', star_count: 40, media: [{ _: 'paidMediaPhoto' }] } as TdValue) });
    await expect(preparar(revelado)).rejects.toThrow(STAR_PAY_ALREADY);
    expect(revelado.invoke.mock.calls.map((call: TdValue[]) => call[0]._)).toEqual(['getMessage']);
  });

  it('el importe lo dice Telegram, y sus cuatro formas se niegan cada una por su frase', async () => {
    for (const [at, aguja] of [
      [2946, 'if(form.type instanceof TdApi.PaymentFormTypeStars)amount=((TdApi.PaymentFormTypeStars)form.type).starCount;'],
      [2949, 'if(pricing==null||pricing.starCount<=0){answer.fail("Telegram devolvió un plan de suscripción no válido.");return;}'],
      [2951, 'else{answer.fail("Esta compra no se puede pagar con Telegram Stars.");return;}'],
      [2952, 'if(amount<=0){answer.fail("Telegram devolvió un importe de Stars no válido.");return;}'],
    ] as [number, string][]) linea(puente, at, aguja);
    const plan = (type: TdValue) => cartera({ respuestas: paginas(BLOQUE, { _: 'paymentForm', id: 12, type } as TdValue) });
    await expect(preparar(plan({ _: 'paymentFormTypeStarSubscription' }))).rejects.toThrow(STAR_PAY_BAD_PLAN);
    await expect(preparar(plan({ _: 'paymentFormTypeStarSubscription', pricing: { period: 86_400, star_count: 0 } }))).rejects.toThrow(STAR_PAY_BAD_PLAN);
    await expect(preparar(plan({}))).rejects.toThrow(STAR_PAY_NO_STARS);
    await expect(preparar(plan({ _: 'paymentFormTypeStars', star_count: 0 }))).rejects.toThrow(STAR_PAY_BAD_FORM);
    await expect(preparar(plan({ _: 'paymentFormTypeStars', star_count: -5 }))).rejects.toThrow(STAR_PAY_BAD_FORM);
    // La suscripción buena sale con su plan, y el `period` de `:2950` viaja aunque Telegram lo deje sin escribir.
    linea(puente, 2950, 'amount=pricing.starCount;subscription=true;period=pricing.period;');
    const periodicidad = plan({ _: 'paymentFormTypeStarSubscription', pricing: { period: 0, star_count: 25 } });
    expect(await preparar(periodicidad)).toMatchObject({ amount: 25, subscription: true, period: 0 });
  });

  it('la tarjeta que pinta la pantalla sale con las cotas y los rellenos del puente', async () => {
    linea(puente, 2954, 'if(paid!=null){');
    linea(puente, 2955, 'title=form.productInfo!=null&&form.productInfo.title!=null?form.productInfo.title:"Contenido multimedia de pago";');
    linea(puente, 2956, 'description=paid.caption==null||paid.caption.text==null?"":paid.caption.text;');
    linea(puente, 2959, 'title=form.productInfo==null||form.productInfo.title==null?invoice.productInfo==null||invoice.productInfo.title==null?"Producto de Telegram"');
    linea(puente, 2960, 'description=form.productInfo==null||form.productInfo.description==null||form.productInfo.description.text==null?"":form.productInfo.description.text;');
    linea(puente, 2964, 'starsPayments.put(token,new PendingStarsPayment(answer.owner,source.chatId,source.id,form.id,amount,NativeSnapshot.limit(title,180),NativeSnapshot.limit(description,600),NativeSnapshot.limit(session.senderName(source.senderId),80),test,subscription,period));');
    linea(puente, 2966, 'balance",StarsPolicy.wholeStars(session.starAmount)');
    linea(politica, 42, 'static long wholeStars(TdApi.StarAmount value){return value==null?0:value.starCount;}');
    const caja = cartera({ respuestas: paginas({ ...BLOQUE, caption: { text: 'c'.repeat(700) } } as TdValue) });
    const vale = await preparar(caja);
    // Las nueve claves de `contract.ts:91` y ninguna más: la pantalla no sabe leer una tarjeta distinta.
    expect(Object.keys(vale).sort()).toEqual(['amount', 'balance', 'description', 'period', 'seller', 'subscription', 'test', 'title', 'token']);
    expect(String(vale.token)).toMatch(/^[0-9a-f-]{36}$/);                   // `UUID.randomUUID()` de `:2963`
    expect(vale).toMatchObject({ title: 'Curso', description: `${'c'.repeat(STAR_PAY_TEXT_MAX)}…`, amount: 40, seller: 'Ana Ventas', test: false, subscription: false, period: 0, balance: 250 });
    // El formulario se pide por el mensaje de la conversación abierta, igual que `TdApi.InputInvoiceMessage` de `:2941`.
    linea(puente, 2941, 'TdApi.InputInvoice input=new TdApi.InputInvoiceMessage(source.chatId,source.id);');
    expect(caja.invoke.mock.calls.map((call: TdValue[]) => call[0]._)).toEqual(['getMessage', 'getPaymentForm', 'getUser']);
    expect(caja.invoke.mock.calls[1]?.[0]).toEqual({ _: 'getPaymentForm', input_invoice: { _: 'inputInvoiceMessage', chat_id: '77', message_id: 5001 } });
    // Lo que el puente recuerda es lo que la web recuerda, con su dueño y su plazo de `:117`.
    linea(puente, 117, 'class PendingStarsPayment');
    linea(puente, 66, 'Map<String,PendingStarsPayment> starsPayments=new HashMap<>();');
    const guardado = caja.pendingStars.get(String(vale.token));
    expect(guardado).toMatchObject({ owner: CUENTA, chatId: '77', messageId: '5001', formId: '12', amount: 40, title: 'Curso', test: false, subscription: false, period: 0 });
    expect(guardado!.expiresAt).toBeGreaterThan(Date.now() + STAR_PAY_TTL - 1_000);
    // El relleno de `:2955` cuando el formulario no trae título, y el de `:2959` en la factura sin ninguno de los dos.
    const hueso = cartera({ respuestas: paginas(BLOQUE, DESNUDO as TdValue) });
    expect(await preparar(hueso)).toMatchObject({ title: STAR_PAY_PAID_FALLBACK, description: 'Curso completo', test: false });
    const sucia = cartera({ respuestas: paginas({ ...BLOQUE, caption: undefined } as TdValue) });
    expect(await preparar(sucia)).toMatchObject({ description: '' });
    const factura = cartera({ respuestas: paginas(FACTURA as TdValue) });
    expect(await preparar(factura)).toMatchObject({ title: 'Curso', description: 'Cuatro lecciones', test: true });
    const suelta = cartera({ respuestas: paginas({ ...FACTURA, product_info: { title: 'Solo de la factura' } } as TdValue, DESNUDO as TdValue) });
    expect(await preparar(suelta)).toMatchObject({ title: 'Solo de la factura', description: '' });
    const mudo = cartera({ respuestas: paginas({ ...FACTURA, product_info: {} } as TdValue, DESNUDO as TdValue) });
    expect(await preparar(mudo)).toMatchObject({ title: STAR_PAY_INVOICE_FALLBACK });
    // El saldo es el que la sesión oyó, no una consulta: con el cache vacío la tarjeta sale con ceros.
    const sinSaldo = cartera({ respuestas: paginas(BLOQUE), saldo: 0 });
    expect(await preparar(sinSaldo)).toMatchObject({ balance: 0 });
    expect(sinSaldo.invoke.mock.calls.map((call: TdValue[]) => call[0]._)).toEqual(['getMessage', 'getPaymentForm', 'getUser']);
  });

  it('doce facturas caben y la decimotercera desaloja la más antigua', async () => {
    linea(puente, 2965, 'while(starsPayments.size()>12)starsPayments.remove(starsPayments.keySet().iterator().next());');
    const caja = cartera({ respuestas: paginas(BLOQUE) });
    const fichas: string[] = [];
    for (let intento = 0; intento < STAR_PAY_MAX + 1; intento += 1) fichas.push(String((await preparar(caja)).token));
    expect(caja.pendingStars.size).toBe(STAR_PAY_MAX);
    expect(caja.pendingStars.has(fichas[0]!)).toBe(false);
    expect(caja.pendingStars.has(fichas[1]!)).toBe(true);
    expect(caja.pendingStars.has(fichas[12]!)).toBe(true);
  });

  it('el token entra por la medida de BridgePolicy y el vale se gasta al leerse', async () => {
    linea(puente, 2983, 'try{token=BridgePolicy.text(params,"token",80);}');
    linea(puente, 2984, 'catch(Exception ignored){answer.fail("Solicitud de pago inválida.");return;}');
    linea(puente, 2986, 'PendingStarsPayment payment=starsPayments.remove(token);');
    linea(puente, 2987, 'if(payment==null||payment.owner!=session.selfId||payment.expiresAt<SystemClock.elapsedRealtime()){');
    linea(puente, 2988, 'answer.fail("La confirmación de pago venció. Vuelve a abrir la factura.");return;');
    expect(starToken('x'.repeat(80))).toBe('x'.repeat(80));
    expect(starToken('')).toBe('');                                          // `text` de `BridgePolicy.java:61` admite la cadena vacía
    expect(starToken('x'.repeat(81))).toBeNull();
    expect(starToken(5)).toBeNull();
    expect(starToken(undefined)).toBeNull();
    const caja = cartera({ respuestas: paginas(BLOQUE) });
    await expect(executeWebOperation(caja.context, 'payments.stars.confirm', { token: 'x'.repeat(81) })).rejects.toThrow(STAR_PAY_BAD_TOKEN);
    await expect(executeWebOperation(caja.context, 'payments.stars.confirm', {})).rejects.toThrow(STAR_PAY_BAD_TOKEN);
    expect(caja.invoke).toHaveBeenCalledTimes(0);
    // `:2986` es un `remove` a secas: que el vale desaparezca no depende de que el pago salga bien.
    const token = String((await preparar(caja)).token);
    expect(caja.pendingStars.size).toBe(1);
    await expect(executeWebOperation(caja.context, 'payments.stars.confirm', { token })).rejects.toThrow(STAR_PAY_REJECTED);
    expect(caja.pendingStars.size).toBe(0);
    await expect(executeWebOperation(caja.context, 'payments.stars.confirm', { token })).rejects.toThrow(STAR_PAY_EXPIRED);
    // El dueño y el plazo, las otras dos mitades de `:2987`.
    const prestado = cartera({ respuestas: paginas(BLOQUE) });
    const suyo = String((await preparar(prestado)).token);
    prestado.estado.cuenta = '1002';
    await expect(executeWebOperation(prestado.context, 'payments.stars.confirm', { token: suyo })).rejects.toThrow(STAR_PAY_EXPIRED);
    expect(prestado.pendingStars.size).toBe(0);
    const caduco = cartera({ respuestas: paginas(BLOQUE) });
    const viejo = String((await preparar(caduco)).token);
    caduco.pendingStars.set(viejo, { ...caduco.pendingStars.get(viejo)!, expiresAt: Date.now() - 1 });
    await expect(executeWebOperation(caduco.context, 'payments.stars.confirm', { token: viejo })).rejects.toThrow(STAR_PAY_EXPIRED);
  });

  it('antes de cobrar se vuelve a mirar el mensaje, y no se manda nada si cambió', async () => {
    linea(puente, 2990, 'TdApi.Message message=session.message(payment.messageId);');
    linea(puente, 2991, 'if(session.activeChat!=payment.chatId||message==null||starsPurchaseDone(message.content)){');
    linea(puente, 2992, 'answer.fail("La factura cambió o ya se pagó. No se envió ningún pago.");return;');
    linea(puente, 3004, 'if(destroyed||!currentAccount()||session.selfId!=payment.owner||session.activeChat!=payment.chatId||current==null||starsPurchaseDone(current.content)){');
    linea(puente, 3005, 'dialog.dismiss();answer.fail("La cuenta, conversación o compra cambió. No se envió el pago.");return;');
    const caja = cartera({ respuestas: paginas(BLOQUE) });
    // La conversación dejó de ser la de la factura: primera condición de `:2991` y de `:3004`.
    const primero = String((await preparar(caja)).token);
    caja.estado.activa = '88';
    await expect(executeWebOperation(caja.context, 'payments.stars.confirm', { token: primero })).rejects.toThrow(STAR_PAY_CHANGED);
    caja.estado.activa = '77';
    // El mensaje desapareció del cache de Android, que aquí es que TDLib ya no lo devuelva.
    const segundo = String((await preparar(caja)).token);
    caja.respuestas.getMessage = undefined;
    await expect(executeWebOperation(caja.context, 'payments.stars.confirm', { token: segundo })).rejects.toThrow(STAR_PAY_CHANGED);
    // Y el que vuelve ya está pagado: la tercera condición del mismo `if`.
    caja.respuestas.getMessage = { _: 'message', id: 5001, chat_id: '77', content: { _: 'messagePaidMedia', media: [{ _: 'paidMediaPhoto' }] } };
    const caja2 = cartera({ respuestas: paginas(BLOQUE) });
    const tercero = String((await preparar(caja2)).token);
    caja2.respuestas.getMessage = { _: 'message', id: 5001, chat_id: '77', content: { _: 'messagePaidMedia', media: [{ _: 'paidMediaPhoto' }] } };
    await expect(executeWebOperation(caja2.context, 'payments.stars.confirm', { token: tercero })).rejects.toThrow(STAR_PAY_CHANGED);
    // En Android la unión se comprueba dos veces porque media una ventana; aquí no, y la cadena que sale es la de `:2992`.
    expect(caja.invoke.mock.calls.map((call: TdValue[]) => call[0]._)).not.toContain('sendPaymentForm');
    expect(caja2.invoke.mock.calls.map((call: TdValue[]) => call[0]._)).not.toContain('sendPaymentForm');
    expect(caja.pendingStars.size).toBe(0);
    expect(caja2.pendingStars.size).toBe(0);
  });

  it('el cobro sale a TDLib con las formas de su `:3013` y solo entonces vale true', async () => {
    linea(puente, 3013, 'session.perform(new TdApi.SendPaymentForm(new TdApi.InputInvoiceMessage(payment.chatId,payment.messageId),payment.formId,"","",null,0),result->{');
    linea(puente, 3015, 'if(!currentAccount()||session.selfId!=payment.owner){answer.fail("La cuenta cambió durante el pago. Revisa la factura antes de reintentar.");return;}');
    linea(puente, 3016, 'if(result.success){schedule();answer.ok(true);}');
    linea(puente, 3017, 'else answer.fail("Telegram no confirmó el pago. Revisa el estado de la factura antes de reintentar.");');
    linea(puente, 3018, '},error->{dialog.dismiss();answer.fail(error);});');
    const caja = cartera({ respuestas: { ...paginas(BLOQUE), sendPaymentForm: { success: true } } });
    await expect(executeWebOperation(caja.context, 'payments.stars.confirm', { token: String((await preparar(caja)).token) })).resolves.toBe(true);
    expect(caja.invoke.mock.calls.find((call: TdValue[]) => call[0]._ === 'sendPaymentForm')?.[0]).toEqual({
      _: 'sendPaymentForm', input_invoice: { _: 'inputInvoiceMessage', chat_id: '77', message_id: 5001 },
      payment_form_id: 12, order_info_id: '', shipping_option_id: '', credentials: null, tip_amount: 0,
    });
    // `success` es lo único que da el pago por bueno: sin la clave, con `false` o con un texto, la negativa es la de `:3017`.
    for (const flojo of [{ }, { success: false }, { success: 'si' }] as TdValue[]) {
      const otra = cartera({ respuestas: { ...paginas(BLOQUE), sendPaymentForm: flojo } });
      await expect(executeWebOperation(otra.context, 'payments.stars.confirm', { token: String((await preparar(otra)).token) })).rejects.toThrow(STAR_PAY_REJECTED);
    }
    // La cuenta cambió mientras Telegram cobraba (`:3015`): el dinero pudo salir, el `true` no.
    const vuelta = cartera({ respuestas: paginas(BLOQUE) });
    const ultimo = String((await preparar(vuelta)).token);
    vuelta.respuestas.sendPaymentForm = Promise.resolve().then(() => { vuelta.estado.cuenta = '1002'; return { success: true }; });
    await expect(executeWebOperation(vuelta.context, 'payments.stars.confirm', { token: ultimo })).rejects.toThrow(STAR_PAY_SWITCHED);
    // El error de TDLib llega con su mensaje, como el `answer.fail(error)` del `:3018`.
    const roto = cartera({ respuestas: { ...paginas(BLOQUE), sendPaymentForm: Promise.reject(new Error('PAYMENT_FAILED')) } });
    await expect(executeWebOperation(roto.context, 'payments.stars.confirm', { token: String((await preparar(roto)).token) })).rejects.toThrow('PAYMENT_FAILED');
  });

  it('cancelar retira el vale y no cobra nada', async () => {
    linea(puente, 3023, 'private void cancelStarsPayment(JSONObject params,Answer answer){try{starsPayments.remove(BridgePolicy.text(params,"token",80));answer.ok(true);}catch(Exception ignored){answer.ok(false);}}');
    const caja = cartera({ respuestas: paginas(BLOQUE) });
    const token = String((await preparar(caja)).token);
    await expect(executeWebOperation(caja.context, 'payments.stars.cancel', { token })).resolves.toBe(true);
    expect(caja.pendingStars.size).toBe(0);
    // Android ignora lo que devolvió `remove`: un vale que no estaba también sale `true` (`:3023`).
    await expect(executeWebOperation(caja.context, 'payments.stars.cancel', { token: 'no-existe' })).resolves.toBe(true);
    // El `false` es solo para el texto que no pasa la medida de `BridgePolicy.java:61` y cae en su `catch`.
    await expect(executeWebOperation(caja.context, 'payments.stars.cancel', { token: 'x'.repeat(81) })).resolves.toBe(false);
    await expect(executeWebOperation(caja.context, 'payments.stars.cancel', {})).resolves.toBe(false);
    // Ninguna de las cuatro llega a TDLib: cancelar es borrar una fila del mapa.
    expect(caja.invoke.mock.calls.map((call: TdValue[]) => call[0]._)).toEqual(['getMessage', 'getPaymentForm', 'getUser']);
  });

  it('lo que Android hace por tener ventana y la web no finge', () => {
    linea(puente, 2979, 'private boolean confirmingStarsPayment;');
    linea(puente, 3021, 'confirmingStarsPayment=true;');
    linea(puente, 3016, 'schedule();');
    // La bandera existe porque Android apila diálogos y el refresco porque el puente pinta su propia lista. Ninguna
    // de las dos viaja: lo que se comprueba aquí es que el puente web no las cite como si fueran suyas.
    expect(modulo).not.toContain('confirmingStarsPayment');
    expect(brazos).not.toContain('STAR_PAY_BUSY');
    expect(brazos).toContain('sin ventana nativa no hay dos');
    // Y el `true` con que los tres brazos respondían antes de la ronda DY no queda en ningún camino de la compra.
    expect(brazos).not.toMatch(/case 'payments\.stars\.[a-z]+':\s*\{\s*return true;/);
    expect(modulo).toContain('anunciar un cobro que no se mandó');
  });
});
