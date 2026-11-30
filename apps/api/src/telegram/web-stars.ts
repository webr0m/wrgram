import { TelegramGatewayError } from './tdlib';
import type { TdValue } from './web-text';

/**
 * La cartera de Stars, proyectada como la proyecta Android. `StarsPolicy.java` es pura —ni Android ni red— y
 * decide las formas que ve la pantalla; `NativeBridge.java:3058-3120` decide qué se pide y con qué guarda. Aquí
 * viaja lo primero entero y lo segundo partido entre este módulo (lo que no necesita sesión) y los brazos de
 * `web-operations.ts` (lo que necesita chat).
 */

/** `StarsPolicy.java:11`: el techo de una página de movimientos. */
export const STAR_PAGE_MAX = 100;
/** `StarsPolicy.java:13`: cien millones de Stars; por encima, el paquete es defectuoso o hostil. */
export const STAR_MAX = 100_000_000;
/** `StarsPolicy.java:18` y `NativeSnapshot.java:552`: el cursor entra y sale medido en los mismos 512 caracteres. */
export const STAR_OFFSET_MAX = 512;
/** `StarsPolicy.java:59`: los títulos de producto y de chat se recortan a 180 caracteres. */
export const STAR_TITLE_MAX = 180;

/** Las negativas de la familia, letra por letra de su línea. */
export const STAR_BAD_PAGE = 'El límite debe estar entre 1 y 100.';   // `StarsPolicy.java:16`
export const STAR_BAD_OFFSET = 'Desplazamiento no válido.';   // `:18`
export const STAR_BAD_DIRECTION = 'Dirección de transacciones no válida.';   // `:26`
export const STAR_BAD_SUBSCRIPTION = 'Identificador de suscripción no válido.';   // `:465`
export const STAR_BAD_AMOUNT = 'Importe de Stars no válido.';   // `:31`
export const STAR_NO_OWNER = 'Solo tu cuenta o un canal pueden tener cartera de Stars.';   // `NativeBridge.java:3061`
export const STAR_NO_TARGET = 'Unknown chat';   // `NativeBridge.java:363`
export const STAR_NO_PASSWORD = 'Escribe la contraseña o cancela.';   // `:3129`
export const STAR_BAD_GIFT_CODE = 'El código de regalo de Premium debe tener entre 12 y 64 letras, números, guiones o guiones bajos.';   // `StarsPolicy.java:461`

function reject(message: string): never {
  throw new TelegramGatewayError(400, message);
}

/** El `limit` de `NativeSnapshot.java:552`: recortar y añadir la elipse cuando el texto sobrepasa el techo. */
export const starLimit = (value: string, size: number): string => (value.length > size ? `${value.slice(0, size)}…` : value);

/**
 * `JSON.toString` de Android, que es lo que hay detrás de cada `params.optString(key,"")`: la cadena se queda
 * como está, cualquier otro valor convertido por `toString` —un `42` llega como `"42"`— y lo que falta o es
 * `null` cae en el vacío. Copiar la conversión importa porque sin ella un número se leería como «sin filtro».
 */
const jsonString = (value: unknown): string => (value === undefined || value === null ? '' : String(value));

/**
 * `JSON.toInteger` de Android detrás de `params.optInt(key,fallback)`: los números se truncan hacia cero —por
 * eso `1.5` vale `1`— y las cadenas solo cuentan si son decimales enteros; todo lo demás, incluida la cadena
 * vacía, es «no hubo valor» y cae en el predeterminado.
 */
const jsonInt = (value: unknown): number | null => {
  if (typeof value === 'number') return Number.isFinite(value) ? Math.trunc(value) : value > 0 ? 2_147_483_647 : 0;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value === 'string') return /^[+-]?\d+$/.test(value) ? Number(value) : null;
  return null;
};

/** `StarsPolicy.java:16`: `page(params)` —entre 1 y 100, cincuenta si no viene. */
export function starPage(value: unknown): number {
  const limit = jsonInt(value) ?? 50;
  if (limit < 1 || limit > STAR_PAGE_MAX) reject(STAR_BAD_PAGE);
  return limit;
}

/** `StarsPolicy.java:18`: `offset(params)` —cadena como mucho de 512, vacía para la primera página. */
export function starOffset(value: unknown): string {
  const raw = jsonString(value);
  if (raw.length > STAR_OFFSET_MAX) reject(STAR_BAD_OFFSET);
  return raw;
}

/**
 * `StarsPolicy.java:20-26`: `direction(params)`. Vacío y `all` son «sin filtro» y llegan como ausencia del
 * parámetro, porque TDLib no admite un `transactionDirection` nulo dentro de la consulta.
 */
export function starDirection(value: unknown): TdValue | undefined {
  const key = jsonString(value);
  if (key === '' || key === 'all') return undefined;
  if (key === 'in') return { _: 'transactionDirectionIncoming' };
  if (key === 'out') return { _: 'transactionDirectionOutgoing' };
  return reject(STAR_BAD_DIRECTION);
}

/** `StarsPolicy.java:465-469`: el id de suscripción, con sus caracteres y su techo de 128. */
export function starSubscriptionId(value: unknown): string {
  const raw = jsonString(value);
  if (!/^[A-Za-z0-9_.:-]{1,128}$/.test(raw)) reject(STAR_BAD_SUBSCRIPTION);
  return raw;
}

/**
 * `StarsPolicy.java:29-35`: `stars(params,"amount",MAX_STARS)`. Aquí el «no es entero» y el «fuera de rango»
 * comparten negativa con el puente: Android lanza la primera desde el `instanceof Number` y la segunda desde el
 * comparativo, y la pantalla solo sabe mostrar texto.
 */
export function starAmount(value: unknown, maximum = STAR_MAX): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) reject(STAR_BAD_AMOUNT);
  if (value < 1 || value > maximum) reject(`El importe debe estar entre 1 y ${maximum} Stars.`);
  return value;
}

/**
 * `StarsPolicy.java:75-121`: las cuarenta y cuatro clases que el puente sabe nombrar, más `unsupported`. Es el
 * mismo orden de la cadena de `instanceof`, y el mismo nombre corto que la pantalla usa como clave de estilo.
 */
export const STAR_KINDS: Record<string, string> = {
  starTransactionTypePremiumBotDeposit: 'premiumBotDeposit',
  starTransactionTypeAppStoreDeposit: 'appStoreDeposit',
  starTransactionTypeGooglePlayDeposit: 'googlePlayDeposit',
  starTransactionTypeFragmentDeposit: 'fragmentDeposit',
  starTransactionTypeUserDeposit: 'userDeposit',
  starTransactionTypeGiveawayDeposit: 'giveawayDeposit',
  starTransactionTypeFragmentWithdrawal: 'fragmentWithdrawal',
  starTransactionTypeTelegramAdsWithdrawal: 'adsWithdrawal',
  starTransactionTypeTelegramApiUsage: 'apiUsage',
  starTransactionTypeBotPaidMediaPurchase: 'botPaidMediaPurchase',
  starTransactionTypeBotPaidMediaSale: 'botPaidMediaSale',
  starTransactionTypeChannelPaidMediaPurchase: 'channelPaidMediaPurchase',
  starTransactionTypeChannelPaidMediaSale: 'channelPaidMediaSale',
  starTransactionTypeBotInvoicePurchase: 'botInvoicePurchase',
  starTransactionTypeBotInvoiceSale: 'botInvoiceSale',
  starTransactionTypeBotSubscriptionPurchase: 'botSubscriptionPurchase',
  starTransactionTypeBotSubscriptionSale: 'botSubscriptionSale',
  starTransactionTypeChannelSubscriptionPurchase: 'channelSubscriptionPurchase',
  starTransactionTypeChannelSubscriptionSale: 'channelSubscriptionSale',
  starTransactionTypeGiftAuctionBid: 'giftAuctionBid',
  starTransactionTypeGiftPurchase: 'giftPurchase',
  starTransactionTypeGiftPurchaseOffer: 'giftPurchaseOffer',
  starTransactionTypeGiftTransfer: 'giftTransfer',
  starTransactionTypeGiftOriginalDetailsDrop: 'giftOriginalDetailsDrop',
  starTransactionTypeGiftSale: 'giftSale',
  starTransactionTypeGiftUpgrade: 'giftUpgrade',
  starTransactionTypeGiftUpgradePurchase: 'giftUpgradePurchase',
  starTransactionTypeUpgradedGiftPurchase: 'upgradedGiftPurchase',
  starTransactionTypeUpgradedGiftSale: 'upgradedGiftSale',
  starTransactionTypeChannelPaidReactionSend: 'paidReactionSend',
  starTransactionTypeChannelPaidReactionReceive: 'paidReactionReceive',
  starTransactionTypeAffiliateProgramCommission: 'affiliateCommission',
  starTransactionTypePaidMessageSend: 'paidMessageSend',
  starTransactionTypePaidMessageReceive: 'paidMessageReceive',
  starTransactionTypePaidGroupCallMessageSend: 'paidGroupCallMessageSend',
  starTransactionTypePaidGroupCallMessageReceive: 'paidGroupCallMessageReceive',
  starTransactionTypePaidGroupCallReactionSend: 'paidGroupCallReactionSend',
  starTransactionTypePaidGroupCallReactionReceive: 'paidGroupCallReactionReceive',
  starTransactionTypeSuggestedPostPaymentSend: 'suggestedPostSend',
  starTransactionTypeSuggestedPostPaymentReceive: 'suggestedPostReceive',
  starTransactionTypePremiumPurchase: 'premiumPurchase',
  starTransactionTypeBusinessBotTransferSend: 'businessBotTransferSend',
  starTransactionTypeBusinessBotTransferReceive: 'businessBotTransferReceive',
  starTransactionTypePublicPostSearch: 'publicPostSearch',
};

/** `StarsPolicy.java:123-172`: la etiqueta en español, incluida la del tipo que esta versión no conoce. */
export const STAR_LABELS: Record<string, string> = {
  premiumBotDeposit: 'Compra de Stars en @PremiumBot',
  appStoreDeposit: 'Compra de Stars en App Store',
  googlePlayDeposit: 'Compra de Stars en Google Play',
  fragmentDeposit: 'Compra de Stars en Fragment',
  userDeposit: 'Stars regalados por un usuario',
  giveawayDeposit: 'Stars de un sorteo',
  fragmentWithdrawal: 'Retirada a Fragment',
  adsWithdrawal: 'Retirada de ingresos de Telegram Ads',
  apiUsage: 'Uso de la API de Telegram',
  botPaidMediaPurchase: 'Contenido de pago comprado a un bot',
  botPaidMediaSale: 'Contenido de pago vendido por tu bot',
  channelPaidMediaPurchase: 'Contenido de pago comprado a un canal',
  channelPaidMediaSale: 'Contenido de pago vendido por tu canal',
  botInvoicePurchase: 'Factura pagada a un bot',
  botInvoiceSale: 'Factura cobrada por tu bot',
  botSubscriptionPurchase: 'Suscripción pagada a un bot',
  botSubscriptionSale: 'Suscripción cobrada por tu bot',
  channelSubscriptionPurchase: 'Suscripción pagada a un canal',
  channelSubscriptionSale: 'Suscripción cobrada por tu canal',
  giftAuctionBid: 'Puja en una subasta de regalos',
  giftPurchase: 'Compra de un regalo',
  giftPurchaseOffer: 'Oferta de compra de un regalo',
  giftTransfer: 'Transferencia de un regalo',
  giftOriginalDetailsDrop: 'Retirada de los datos originales de un regalo',
  giftSale: 'Venta de un regalo',
  giftUpgrade: 'Mejora de un regalo',
  giftUpgradePurchase: 'Compra de la mejora de un regalo',
  upgradedGiftPurchase: 'Compra de un regalo mejorado',
  upgradedGiftSale: 'Venta de un regalo mejorado',
  paidReactionSend: 'Reacción de pago enviada',
  paidReactionReceive: 'Reacción de pago recibida',
  affiliateCommission: 'Comisión de programa de afiliados',
  paidMessageSend: 'Mensajes de pago enviados',
  paidMessageReceive: 'Mensajes de pago recibidos',
  paidGroupCallMessageSend: 'Mensajes de pago en un grupo de voz',
  paidGroupCallMessageReceive: 'Ingresos de mensajes en un grupo de voz',
  paidGroupCallReactionSend: 'Reacciones de pago en un grupo de voz',
  paidGroupCallReactionReceive: 'Ingresos de reacciones en un grupo de voz',
  suggestedPostSend: 'Publicación sugerida pagada',
  suggestedPostReceive: 'Publicación sugerida cobrada',
  premiumPurchase: 'Telegram Premium regalado con Stars',
  businessBotTransferSend: 'Transferencia a un bot de negocio',
  businessBotTransferReceive: 'Transferencia de un bot de negocio',
  publicPostSearch: 'Búsqueda de publicaciones públicas',
};
export const STAR_LABEL_FALLBACK = 'Movimiento de Stars no reconocido por esta versión';   // `StarsPolicy.java:171`

/**
 * `StarsPolicy.java:174-224`: los cuatro interruptores de detalle. Cada clase de TDLib guarda a quién se le pagó
 * en un campo distinto —`chatId`, `userId`, `productInfo`, `subscriptionPeriod`— y la tabla los recoge en el
 * orden exacto en que Android los encadena; una clave repetida sería un `if instanceof` de más.
 */
export const STAR_DETAIL: Record<string, { chat?: string; user?: string; product?: boolean; period?: boolean }> = {
  giveawayDeposit: { chat: 'chat_id' },
  channelPaidMediaPurchase: { chat: 'chat_id' },
  channelSubscriptionPurchase: { chat: 'chat_id', period: true },
  channelPaidReactionSend: { chat: 'chat_id' },
  affiliateProgramCommission: { chat: 'chat_id' },
  paidMessageSend: { chat: 'chat_id' },
  paidGroupCallMessageSend: { chat: 'chat_id' },
  paidGroupCallReactionSend: { chat: 'chat_id' },
  suggestedPostPaymentSend: { chat: 'chat_id' },
  userDeposit: { user: 'user_id' },
  botPaidMediaPurchase: { user: 'user_id' },
  botPaidMediaSale: { user: 'user_id' },
  channelPaidMediaSale: { user: 'user_id' },
  botInvoicePurchase: { user: 'user_id', product: true },
  botInvoiceSale: { user: 'user_id', product: true },
  botSubscriptionPurchase: { user: 'user_id', product: true, period: true },
  botSubscriptionSale: { user: 'user_id', product: true, period: true },
  channelSubscriptionSale: { user: 'user_id', period: true },
  giftSale: { user: 'user_id' },
  giftUpgrade: { user: 'user_id' },
  upgradedGiftPurchase: { user: 'user_id' },
  upgradedGiftSale: { user: 'user_id' },
  channelPaidReactionReceive: { user: 'user_id' },
  suggestedPostPaymentReceive: { user: 'user_id' },
  premiumPurchase: { user: 'user_id' },
  businessBotTransferSend: { user: 'user_id' },
  businessBotTransferReceive: { user: 'user_id' },
};

/** `StarsPolicy.java:54-67`: una fila del historial, con el signo que TDLib ya trae dentro de `starAmount`. */
export function starTransactionDto(value: TdValue): TdValue {
  const type = (value.type ?? {}) as TdValue;
  const kind = STAR_KINDS[String(type._ ?? '')] ?? 'unsupported';
  // La tabla va por el nombre corto (`giveawayDeposit`), y al quitarle el prefijo a TDLib queda en mayúscula.
  const corta = String(type._ ?? '').replace(/^starTransactionType/, '');
  const detail = STAR_DETAIL[`${corta.charAt(0).toLowerCase()}${corta.slice(1)}`] ?? {};
  const row: TdValue = {
    id: String(value.id ?? ''), date: Number(value.date) || 0, refund: value.is_refund === true,
    starCount: Number(value.star_amount?.star_count) || 0, nanostarCount: Number(value.star_amount?.nanostar_count) || 0,
    kind, label: STAR_LABELS[kind] ?? STAR_LABEL_FALLBACK,
  };
  const chat = detail.chat ? type[detail.chat] : undefined;
  if (chat !== undefined && Number(chat) !== 0) row.chatId = String(chat);
  const user = detail.user ? type[detail.user] : undefined;
  if (user !== undefined && Number(user) !== 0) row.userId = String(user);
  const title = detail.product ? String(type.product_info?.title ?? '') : '';
  if (title) row.title = starLimit(title, STAR_TITLE_MAX);
  const period = detail.period ? Number(type.subscription_period) || 0 : 0;
  if (period > 0) row.period = period;
  return row;
}

/** `StarsPolicy.java:69-73`: la lista, saltándose los huecos que TDLib pueda dejar en el array. */
export const starTransactionsDto = (result: TdValue): TdValue => ({
  starCount: Number(result.star_amount?.star_count) || 0,
  transactions: (Array.isArray(result.transactions) ? result.transactions : []).filter((item: TdValue) => item).map(starTransactionDto),
  nextOffset: starLimit(String(result.next_offset ?? ''), STAR_OFFSET_MAX),
});

/**
 * `StarsPolicy.java:226-243`: la suscripción. Sin título de chat —el `loadChat` de `NativeBridge.java:3092` no
 * llegó o el chat ya no existe— Android escribe `Chat <id>`; un bot con nombre propio pisa ese título, y el
 * enlace de invitación solo viaja si lo devolvió Telegram.
 */
export function starSubscriptionDto(item: TdValue, chatTitle: string): TdValue {
  const type = (item.type ?? {}) as TdValue;
  const kind = String(type._ ?? '') === 'starSubscriptionTypeChannel' ? 'channel' : String(type._ ?? '') === 'starSubscriptionTypeBot' ? 'bot' : 'unsupported';
  const row: TdValue = {
    id: String(item.id ?? ''), chatId: String(item.chat_id ?? '0'),
    title: chatTitle ? starLimit(chatTitle, STAR_TITLE_MAX) : `Chat ${item.chat_id ?? '0'}`,
    expirationDate: Number(item.expiration_date) || 0, canceled: item.is_canceled === true, expiring: item.is_expiring === true,
    period: Number(item.pricing?.period) || 0, starCount: Number(item.pricing?.star_count) || 0, kind,
  };
  if (kind === 'channel') {
    row.canReuse = type.can_reuse === true;
    const link = String(type.invite_link ?? '');
    if (link) row.inviteLink = starLimit(link, STAR_OFFSET_MAX);
  } else if (kind === 'bot') {
    row.canceledByBot = type.is_canceled_by_bot === true;
    const named = String(type.title ?? '');
    if (named) row.title = starLimit(named, STAR_TITLE_MAX);
  }
  return row;
}

/**
 * `NativeBridge.java:3081-3094`: la página, con el título de cada chat resuelto por la sesión antes de emitir la
 * fila. Android lo hace con su caché y con `loadChat` si falta; aquí `titleOf` es ese par de caminos, y el
 * tercero —el chat no aparece— deja el título vacío, que es lo que `subscription` convierte en `Chat <id>`.
 */
export async function starSubscriptionsPage(result: TdValue, titleOf: (chatId: string) => Promise<string>): Promise<TdValue> {
  const rows: TdValue[] = [];
  for (const item of Array.isArray(result.subscriptions) ? result.subscriptions : []) {
    if (!item) continue;
    rows.push(starSubscriptionDto(item, await titleOf(String(item.chat_id ?? '0'))));
  }
  return {
    starCount: Number(result.star_amount?.star_count) || 0,
    requiredStarCount: Number(result.required_star_count) || 0,
    subscriptions: rows,
    nextOffset: starLimit(String(result.next_offset ?? ''), STAR_OFFSET_MAX),
  };
}

/**
 * `StarsPolicy.java:245-249`: la opción de recarga. Viaja sin `store_product_id` —`StarsPolicy` tampoco lo
 * proyecta— porque identificar el producto de la tienda sería prometer una compra que este cliente no puede hacer.
 */
export const starPaymentOptionDto = (option: TdValue): TdValue => ({
  currency: String(option.currency ?? ''), amount: Number(option.amount) || 0,
  starCount: Number(option.star_count) || 0, additional: option.is_additional === true,
});

/**
 * `StarsPolicy.java:250-259`: los tres importes del estado de ingresos y sus dos banderas de plazo. Cada importe
 * pasa por el `amount(StarAmount)` de `:37-40`, que devuelve `null` tanto si el estado no vino como si el campo
 * venir vacío —la pantalla distingue «cero Stars» de «Telegram no lo dijo»—, y las banderas se leen del estado,
 * no de un objeto fabricado.
 */
export const starRevenueDto = (value: TdValue): TdValue => {
  const status = value.status as TdValue | undefined;
  const amount = (key: string): TdValue | null => {
    const star = status?.[key] as TdValue | undefined;
    return star ? { starCount: Number(star.star_count) || 0, nanostarCount: Number(star.nanostar_count) || 0 } : null;
  };
  return {
    usdRate: Number(value.usd_rate) || 0, total: amount('total_amount'), current: amount('current_amount'),
    available: amount('available_amount'), withdrawalEnabled: status?.withdrawal_enabled === true,
    nextWithdrawalIn: Number(status?.next_withdrawal_in) || 0,
  };
};

/** `StarsPolicy.java:14`, letra por letra: la razón por la que la recarga se compra fuera de WRGram. */
export const STORE_PURCHASE_UNAVAILABLE = 'WRGram se distribuye por Google Play, así que no puede iniciar el cobro: TDLib reserva InputInvoiceTelegram a clientes fuera de tienda y CanPurchaseFromStore a las apps oficiales. Compra Stars o Premium en Telegram oficial y gástalos aquí.';

/** `NativeBridge.java:3124`: el `LengthFilter(256)` del campo de contraseña. */
export const STAR_PASSWORD_MAX = 256;

/**
 * `NativeBridge.java:3127-3129`: el diálogo de la retirada no deja pulsar «Continuar» con el campo vacío y borra
 * el texto en cuanto se cierra. El puente nunca ve una contraseña vacía, así que el brazo la rechaza con la frase
 * que Android le enseña a quien intenta salirse del diálogo sin escribir.
 */
export function starPassword(value: unknown): string {
  const raw = typeof value === 'string' ? value : '';
  if (!raw || raw.length > STAR_PASSWORD_MAX) reject(STAR_NO_PASSWORD);
  return raw;
}

/**
 * `NativeBridge.java:3058-3062`: el titular de la cartera. Sin `id` es la cuenta; con `id` tiene que ser un
 * canal, y ni los grupos ni los privados tienen saldo que leer.
 */
export function starOwnerInput(selfId: string, asked: string, chat: TdValue | undefined): TdValue {
  if (!asked) return { _: 'messageSenderUser', user_id: selfId };
  if (chat?.type?._ !== 'chatTypeSupergroup' || chat.type.is_channel !== true) reject(STAR_NO_OWNER);
  return { _: 'messageSenderChat', chat_id: asked };
}

/**
 * La compra con Stars, tal como la porta el puente. `NativeBridge.java:2934-3023` son tres métodos —preparar,
 * confirmar y cancelar— que en Android terminan en un `AlertDialog` y aquí terminan en el diálogo que la pantalla ya
 * monta (`App.tsx:411`). Viaja lo que el puente decide: qué mensaje es comprable, qué importe anunció Telegram, qué
 * se recuerda mientras la persona mira la factura y qué se manda a TDLib cuando pulsa «Continuar». Lo que no viaja
 * es el `true` con que el brazo web respondía antes de la ronda DY: anunciar un cobro que no se mandó es lo peor
 * que puede hacer un cliente de pagos.
 */

/** `NativeBridge.java:2965`: doce facturas abiertas caben en el mapa, y la decimotercera desaloja la más antigua. */
export const STAR_PAY_MAX = 12;
/** `PendingStarsPayment` (`NativeBridge.java:117`): `SystemClock.elapsedRealtime() + 120_000`, el plazo del vale. */
export const STAR_PAY_TTL = 120_000;
/** `BridgePolicy.text(params,"token",80)` de `:2983` y de `:3023`, con su techo de ochenta caracteres. */
export const STAR_PAY_TOKEN_MAX = 80;
/** `NativeSnapshot.limit(description,600)` de `:2964` y `:2966`: el cuerpo de la factura, recortado por el puente. */
export const STAR_PAY_TEXT_MAX = 600;

/** Las negativas, letra por letra de su fila. */
export const STAR_PAY_NO_PRODUCT = 'Este mensaje no contiene una compra de Telegram Stars.';   // `NativeBridge.java:2938`
export const STAR_PAY_CARD_UNAVAILABLE = 'WRGram solo admite facturas de Telegram Stars. Los pagos con tarjeta u otras monedas necesitan la tokenización del proveedor y no están disponibles.';   // `:2939`
export const STAR_PAY_ALREADY = 'Ya compraste este contenido o Telegram ya no lo ofrece a la venta.';   // `:2940`
export const STAR_PAY_BAD_PLAN = 'Telegram devolvió un plan de suscripción no válido.';   // `:2949`
export const STAR_PAY_NO_STARS = 'Esta compra no se puede pagar con Telegram Stars.';   // `:2951`
export const STAR_PAY_BAD_FORM = 'Telegram devolvió un importe de Stars no válido.';   // `:2952`
export const STAR_PAY_NO_MESSAGE = 'Unknown message';   // `NativeBridge.java:364`, cuando el mensaje no está en la conversación abierta.
export const STAR_PAY_BAD_TOKEN = 'Solicitud de pago inválida.';   // `:2984`
export const STAR_PAY_EXPIRED = 'La confirmación de pago venció. Vuelve a abrir la factura.';   // `:2988` y `:3008`
export const STAR_PAY_CHANGED = 'La factura cambió o ya se pagó. No se envió ningún pago.';   // `:2992`
export const STAR_PAY_SWITCHED = 'La cuenta cambió durante el pago. Revisa la factura antes de reintentar.';   // `:3015`
export const STAR_PAY_REJECTED = 'Telegram no confirmó el pago. Revisa el estado de la factura antes de reintentar.';   // `:3017`
/** Los dos títulos de relleno de `:2955` y de `:2959`, cuando Telegram no escribió ninguno. */
export const STAR_PAY_PAID_FALLBACK = 'Contenido multimedia de pago';
export const STAR_PAY_INVOICE_FALLBACK = 'Producto de Telegram';

/** `PendingStarsPayment` (`NativeBridge.java:117`): lo que el puente recuerda entre la factura y el clic. */
export interface WebPendingStarPayment {
  owner: string; chatId: string; messageId: string; formId: string; amount: number; expiresAt: number;
  title: string; description: string; seller: string; test: boolean; subscription: boolean; period: number;
}

/**
 * `NativeBridge.java:2970-2978`: la compra ya no se puede repetir. En el contenido de pago basta con que haya una
 * pieza que no sea el anticipo —el `PaidMediaPreview` es lo único que se ve antes de pagar—; en la factura cuentan
 * tanto el recibo ya emitido como la moneda que no es Stars, y lo que no es ninguna de las dos clases cae del lado
 * de «no se puede repetir», que es como Android cierra el `if` de `:2977`.
 */
export function starPurchaseDone(content: TdValue | undefined): boolean {
  if (content?._ === 'messagePaidMedia') {
    for (const piece of Array.isArray(content.media) ? content.media : []) if (piece && piece._ !== 'paidMediaPreview') return true;
    return false;
  }
  if (content?._ === 'messageInvoice') return Number(content.receipt_message_id) !== 0 || content.currency !== 'XTR';
  return true;
}

/**
 * `BridgePolicy.java:61` es la medida que el puente usa con el token en `NativeBridge.java:2983` y en su cancelación de `NativeBridge.java:3023`.
 * Cadena de hasta ochenta, vacía admitida; `null` es el lanzamiento que el puente no llega a atrapar.
 */
export function starToken(value: unknown): string | null {
  return typeof value === 'string' && value.length <= STAR_PAY_TOKEN_MAX ? value : null;
}

/**
 * `StarsPolicy.java:452-463`: el pegamento del enlace. `https://t.me/premium/XXXX` se queda con el código igual
 * que en Android —los tres prefijos se quitan en ese orden, y lo que sigue a la primera barra o al primer signo de
 * interrogación no existe— y la forma admitida es la del `matches` de `:461`: doce a sesenta y cuatro entre letras,
 * números, guion y guion bajo. Nada más llega a `checkPremiumGiftCode`, así que un pegado con espacios o con el
 * `?startapp` del bot se criba aquí y no en Telegram.
 */
export function starGiftCode(value: unknown): string {
  let code = jsonString(value).trim();
  for (const prefijo of ['https://t.me/', 't.me/', 'premium/']) if (code.startsWith(prefijo)) code = code.slice(prefijo.length);
  const barra = code.indexOf('/');
  if (barra >= 0) code = code.slice(0, barra);
  const interrogacion = code.indexOf('?');
  if (interrogacion >= 0) code = code.slice(0, interrogacion);
  if (!/^[A-Za-z0-9_-]{12,64}$/.test(code)) reject(STAR_BAD_GIFT_CODE);
  return code;
}

/** `StarsPolicy.java:428-431`: la fila de cinco del plan de regalo, la que declara `contract.ts:106`. */
export const premiumGiftOptionDto = (option: TdValue): TdValue => ({
  currency: String(option.currency ?? ''),
  amount: Number(option.amount) || 0,
  starCount: Number(option.star_count) || 0,
  monthCount: Number(option.month_count) || 0,
  discountPercentage: Number(option.discount_percentage) || 0,
});

/**
 * `StarsPolicy.java:442-449`: la información del código. Las siete claves de siempre van siempre, el `creator` solo
 * si el puente lo consiguió (`if(creatorName!=null&&!creatorName.isEmpty())` de `:446`) recortado a los ciento
 * ochenta de `NativeSnapshot.limit`, y el `giveawayMessageId` solo si el código salió de un sorteo (`:447`).
 */
export function premiumGiftCodeDto(value: TdValue, creator: string): TdValue {
  const fromGiveaway = value.is_from_giveaway === true;
  const useDate = Number(value.use_date) || 0;
  const info: TdValue = {
    creationDate: Number(value.creation_date) || 0,
    fromGiveaway,
    monthCount: Number(value.month_count) || 0,
    dayCount: Number(value.day_count) || 0,
    useDate,
    used: useDate > 0,
    userId: String(value.user_id ?? ''),
  };
  if (creator) info.creator = starLimit(creator, 180);   // `NativeSnapshot.limit(creatorName,180)` de `:446`
  if (fromGiveaway) info.giveawayMessageId = String(value.giveaway_message_id ?? '');
  return info;
}

