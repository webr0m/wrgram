import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Ronda DY: la compra con Stars deja de responder `true`.
 *
 * **Qué faltaba.** Los tres brazos de `NativeBridge.java:2934-3023` estaban declarados en la pantalla —`contract.ts:86`
 * tipa la tarjeta, `App.tsx:413` monta el diálogo y su botón, `App.tsx:1180` abre la puerta desde el mensaje bloqueado
 * y `bridge.ts:38` le da al `confirm` su plazo largo— pero en el puente web los tres casos del `switch` devolvían
 * `true` sin leer el mensaje, sin pedir el formulario y sin cobrar nada. Peor aún: `payments.stars.prepare` no estaba
 * ni en `WEB_METHODS` ni en el despacho de `rpc.ts`, así que el `true` era inalcanzable y la orden moría en el filtro
 * de métodos. Anunciar un cobro que no se mandó es el peor defecto posible en un cliente de pagos.
 *
 * **Qué se prueba aquí.** Que Android son tres métodos y un mapa (`:66` y `:117`), con sus seis negativas antes del
 * formulario, las cuatro del formulario, sus dos revalidaciones antes de escribir y sus dos comprobaciones con la
 * respuesta en la mano. Del lado web, el viaje completo: las tres claves declaradas y delegadas (`rpc.ts:15` y
 * `:488-490`), los tres brazos ya sin `true` (`web-operations.ts:2670-2678`), el vale colgado de la sesión
 * (`tdlib.ts:1889` y `:1996`) en vez de venir del visitante, y las cuatro filas de la pantalla que lo consumen.
 *
 * **Lo que no viaja.** El `AlertDialog` de `:2995-3012`, la bandera `confirmingStarsPayment` de `:2979` y el
 * `schedule()` de `:3016`: la ventana la monta `App.tsx:413` y el refresco, los avisos de TDLib. Y no viaja la cadena
 * de `:3005`, que en la web se funde con la de `:2992` porque no hay espera entre las dos revalidaciones. El andamio
 * (`preview.ts`) tampoco finge la compra: cae en su rechazo genérico de `:2571`.
 */

const rows = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');

const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const puente = rows(`${javaDir}NativeBridge.java`);
const medidas = rows(`${javaDir}BridgePolicy.java`);
const politica = rows(`${javaDir}StarsPolicy.java`);
const estrellas = rows('../../api/src/telegram/web-stars.ts');
const brazos = rows('../../api/src/telegram/web-operations.ts');
const brazo = rows('../../api/src/telegram/tdlib.ts');
const agenda = rows('../../api/src/telegram/rpc.ts');
const borde = rows('../../edge/src/index.ts');
const contrato = rows('./contract.ts');
const aplicacion = rows('./App.tsx');
const puenteUi = rows('./bridge.ts');
const simulacro = rows('./preview.ts');
const host = rows('../../desktop/src/WRGram.Desktop/TelegramService.cs');
const pruebaEstrellas = rows('../../api/src/telegram/web-stars.test.ts');
const pruebaAgenda = rows('../../api/src/telegram/rpc.test.ts');

/** Leo la línea citada, para que un número suelto no valga como prueba. */
function linea(filas: string[], at: number, aguja: string): string {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  if (fila === undefined) throw new Error(`Falta la línea ${at}`);
  expect(fila, `línea ${at}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}

/** El brazo entero: desde su firma hasta la firma siguiente, sin los comentarios de doc del camino. */
function cuerpo(nombre: string): string {
  const inicio = brazos.findIndex(fila => fila.includes(`function ${nombre}(`));
  // La FP mete dos ayudantes al final del despacho: llegar «hasta el final del archivo» volvía a medir código ajeno al brazo.
  const hasta = brazos.findIndex((fila, i) => i > inicio && /^(?:async )?function /.test(fila));
  return brazos.slice(inicio, hasta < 0 ? brazos.length : hasta).filter(fila => !/^\s*(\/\/|\*|\/\*)/.test(fila)).join('\n'); /** Sin los comentarios de doc: lo que se mide es el código. */
}

describe('Android, línea por línea', () => {
  it('la compra son tres métodos, un mapa y una fila de cache', () => {
    linea(puente, 66, 'Map<String,PendingStarsPayment> starsPayments=new HashMap<>();');
    linea(puente, 117, 'class PendingStarsPayment');
    linea(puente, 2934, 'private void prepareStarsPayment(JSONObject params,Answer answer)throws Exception{');
    linea(puente, 2980, 'private void confirmStarsPayment(JSONObject params,Answer answer){');
    linea(puente, 3023, 'private void cancelStarsPayment(JSONObject params,Answer answer){');
    // Y las tres existen porque el puente las declara: `BridgePolicy.java` es la lista que filtra el cable.
    const declaradas = medidas.join('\n');
    for (const orden of ['payments.stars.prepare', 'payments.stars.confirm', 'payments.stars.cancel']) {
      expect(declaradas, `Android no declara ${orden}`).toContain(`"${orden}"`);
    }
  });

  it('el mensaje manda, y sus seis negativas van antes del formulario', () => {
    linea(puente, 364, 'throw new IllegalArgumentException("Unknown message")');
    for (const [at, aguja] of [
      [2938, 'Este mensaje no contiene una compra de Telegram Stars.'],
      [2939, 'WRGram solo admite facturas de Telegram Stars'],
      [2940, 'Ya compraste este contenido o Telegram ya no lo ofrece a la venta.'],
      [2949, 'Telegram devolvió un plan de suscripción no válido.'],
      [2951, 'Esta compra no se puede pagar con Telegram Stars.'],
      [2952, 'Telegram devolvió un importe de Stars no válido.'],
    ] as [number, string][]) linea(puente, at, aguja);
    // `:2941-2942`: el formulario se pide por el mensaje de la conversación abierta, nunca por un id suelto.
    linea(puente, 2941, 'new TdApi.InputInvoiceMessage(source.chatId,source.id)');
    linea(puente, 2942, 'perform(new TdApi.GetPaymentForm(input,null),answer,form->{');
  });

  it('la tarjeta que devuelve el puente sale con sus cotas y sus rellenos', () => {
    linea(puente, 2955, 'form.productInfo.title!=null?form.productInfo.title:"Contenido multimedia de pago"');
    linea(puente, 2956, 'description=paid.caption==null||paid.caption.text==null?"":paid.caption.text');
    linea(puente, 2959, '"Producto de Telegram"');
    linea(puente, 2960, 'form.productInfo.description.text==null?"":form.productInfo.description.text');
    linea(puente, 2964, 'NativeSnapshot.limit(title,180),NativeSnapshot.limit(description,600),NativeSnapshot.limit(session.senderName(source.senderId),80)');
    linea(puente, 2965, 'while(starsPayments.size()>12)');
    linea(puente, 2966, 'balance",StarsPolicy.wholeStars(session.starAmount)');
    linea(politica, 42, 'wholeStars(TdApi.StarAmount value){return value==null?0:value.starCount;}');
    // El token es un `UUID` del puente (`:2963`), no un identificador de Telegram: nada que el visitante pueda elegir.
    linea(puente, 2963, 'String token=UUID.randomUUID().toString();');
  });

  it('confirm vuelve a mirar dos veces, cobra una y solo da el `true` Telegram', () => {
    linea(puente, 2983, 'BridgePolicy.text(params,"token",80)');
    for (const [at, aguja] of [
      [2984, 'answer.fail("Solicitud de pago inválida.");'],
      [2988, 'La confirmación de pago venció. Vuelve a abrir la factura.'],
      [2992, 'La factura cambió o ya se pagó. No se envió ningún pago.'],
      [3005, 'La cuenta, conversación o compra cambió. No se envió el pago.'],
      [3008, 'La confirmación de pago venció. Vuelve a abrir la factura.'],
      [3015, 'La cuenta cambió durante el pago. Revisa la factura antes de reintentar.'],
      [3017, 'Telegram no confirmó el pago. Revisa el estado de la factura antes de reintentar.'],
    ] as [number, string][]) linea(puente, at, aguja);
    linea(puente, 2986, 'PendingStarsPayment payment=starsPayments.remove(token);');
    linea(puente, 2987, 'if(payment==null||payment.owner!=session.selfId||payment.expiresAt<SystemClock.elapsedRealtime()){');
    linea(puente, 2991, 'if(session.activeChat!=payment.chatId||message==null||starsPurchaseDone(message.content)){');
    linea(puente, 3004, 'if(destroyed||!currentAccount()||session.selfId!=payment.owner||session.activeChat!=payment.chatId||current==null||starsPurchaseDone(current.content)){');
    linea(puente, 3013, 'new TdApi.SendPaymentForm(new TdApi.InputInvoiceMessage(payment.chatId,payment.messageId),payment.formId,"","",null,0)');
    linea(puente, 3016, 'if(result.success){schedule();answer.ok(true);}');
    linea(puente, 3018, 'error->{dialog.dismiss();answer.fail(error);}');
  });
});

describe('la web, brazo por brazo', () => {
  it('las tres órdenes están declaradas, delegadas y sin el `true` de antes', () => {
    linea(agenda, 16, "'payments.stars.prepare', 'payments.stars.confirm', 'payments.stars.cancel'");
    for (const at of [519, 520, 521]) linea(agenda, at, 'return session.webOperation(method, params);');
    linea(brazos, 2836, "case 'payments.stars.prepare': {");
    linea(brazos, 2839, "case 'payments.stars.confirm': {");
    linea(brazos, 2842, "case 'payments.stars.cancel': {");
    linea(brazos, 2837, 'return await prepareStarsPayment(context, params);');
    linea(brazos, 2840, 'return await confirmStarsPayment(context, params);');
    linea(brazos, 2843, 'return cancelStarsPayment(context, params);');
    // La promesa que se quitó: ningún caso responde nada sin haber leído el mensaje, el vale o TDLib.
    expect(brazos.slice(2762, 2771).join('\n')).not.toMatch(/return true;/);
  });

  it('el vale vive en la sesión y el visitante solo trae su token', () => {
    linea(brazo, 2118, 'private webPendingStars = new Map<string, WebPendingStarPayment>();');
    linea(brazo, 2257, 'pendingStars: this.webPendingStars,');
    linea(brazos, 102, 'pendingStars?: Map<string, WebPendingStarPayment>;');
    // Ni el chat, ni el mensaje, ni el importe salen del pedido: todo eso lo puso el puente dentro del vale.
    const confirmar = cuerpo('confirmStarsPayment');
    for (const dato of ['payment.chatId', 'payment.messageId', 'payment.formId', 'payment.owner', 'payment.expiresAt']) {
      expect(confirmar, `el brazo no lee ${dato} del vale`).toContain(dato);
    }
    expect(confirmar).not.toMatch(/params\.(chatId|messageId|amount|formId|expiresAt)/);
    expect(cuerpo('prepareStarsPayment')).toContain('context.activeId()');
    expect(cuerpo('cancelStarsPayment')).not.toMatch(/params\.(chatId|amount|id)/);
    // El token es lo único que entra, y entra por la medida de `BridgePolicy.java:61` con su techo de ochenta.
    linea(medidas, 61, 'static String text(JSONObject params,String key,int maximum)');
    expect(cuerpo('confirmStarsPayment')).toContain('starToken(params.token)');
    expect(estrellas.join('\n')).toContain('value.length <= STAR_PAY_TOKEN_MAX');
  });

  it('el saldo de la tarjeta sale del cache de la sesión, no de una consulta', () => {
    // `StarsPolicy.wholeStars(session.starAmount)` de `:2966` es el mismo cache que midió la ronda DX.
    linea(brazos, 197, 'wallet?: () => WebWallet;');
    linea(brazo, 2252, 'wallet: () => this.wallet(),');
    expect(cuerpo('prepareStarsPayment')).toContain('balance: context.wallet?.().stars ?? 0');
    expect(cuerpo('prepareStarsPayment')).not.toMatch(/getOwnedStarCount|getStarTransactions|getBalance/);
  });

  it('el cobro reproduce las formas de su `:3013`', () => {
    const confirmar = cuerpo('confirmStarsPayment');
    expect(confirmar).toContain("order_info_id: '', shipping_option_id: '', credentials: null, tip_amount: 0");
    expect(confirmar).toContain("_: 'inputInvoiceMessage', chat_id: payment.chatId, message_id: at");
    // El `true` solo existe después de que TDLib lo diga, y antes no se manda ninguna escritura.
    expect(confirmar).toMatch(/if \(result\.success !== true\)[\s\S]*return true;/);
    expect(confirmar).toMatch(/invalid\(STAR_PAY_CHANGED\)[\s\S]*_: 'sendPaymentForm'/);
  });

  it('las negativas de la web son las cadenas de Android, letra por letra', () => {
    const cuerpoWeb = estrellas.join('\n');
    for (const frase of [
      'Este mensaje no contiene una compra de Telegram Stars.',
      'WRGram solo admite facturas de Telegram Stars. Los pagos con tarjeta u otras monedas necesitan la tokenización del proveedor y no están disponibles.',
      'Ya compraste este contenido o Telegram ya no lo ofrece a la venta.',
      'Telegram devolvió un plan de suscripción no válido.',
      'Esta compra no se puede pagar con Telegram Stars.',
      'Telegram devolvió un importe de Stars no válido.',
      'Solicitud de pago inválida.',
      'La confirmación de pago venció. Vuelve a abrir la factura.',
      'La factura cambió o ya se pagó. No se envió ningún pago.',
      'La cuenta cambió durante el pago. Revisa la factura antes de reintentar.',
      'Telegram no confirmó el pago. Revisa el estado de la factura antes de reintentar.',
      'Contenido multimedia de pago',
      'Producto de Telegram',
    ]) expect(cuerpoWeb, `falta la cadena de Android: ${frase}`).toContain(`'${frase}'`);
    // Cada una tiene su fila en el puente, y el puente no inventa ninguna.
    for (const [aguja, at] of [['Este mensaje no contiene una compra', 2938], ['Solo tu cuenta', 3061], ['Unknown message', 364]] as [string, number][]) {
      expect(puente[at - 1], `la fila ${at} ya no dice «${aguja}»`).toContain(aguja);
    }
  });
});

describe('la pantalla ya esperaba estas filas', () => {
  it('la tarjeta que tipa el contrato es la que arma el brazo', () => {
    linea(contrato, 86, 'export interface StarsPayment {token:string;title:string;description:string;amount:number;seller:string;test:boolean;subscription:boolean;period:number;balance:number}');
    const claves = [...(contrato[85].match(/\{([^}]*)\}/)?.[1] ?? '').matchAll(/([a-z]+):/g)].map(match => match[1]);
    expect(claves).toEqual(['token', 'title', 'description', 'amount', 'seller', 'test', 'subscription', 'period', 'balance']);
    const fila = brazos.find(lineaWeb => lineaWeb.includes('return { token, title, description, amount, seller, test, subscription, period, balance:'));
    expect(fila, 'el brazo no devuelve las nueve claves del contrato').toBeTruthy();
  });

  it('el diálogo, su botón y su cancelación piden las tres órdenes', () => {
    linea(aplicacion, 414, "run<StarsPayment>('payments.stars.prepare',{id:message.id})");
    expect(aplicacion[412]).toContain("run<boolean>('payments.stars.confirm',{token:payment.token})");
    expect(aplicacion[412]).toContain("run('payments.stars.cancel',{token:payment.token})");
    expect(aplicacion[412]).toContain('Telegram solicita {payment.amount} Stars');
    expect(aplicacion[412]).toContain('Este importe supera tu saldo');
    expect(aplicacion[412]).toContain('No se inicia el cargo hasta que confirmes');
    // La puerta: el mensaje bloqueado del carrete, que es el único sitio que llama a `startStarsPayment`.
    linea(aplicacion, 1184, 'startStarsPayment(message)');
    expect(linea(aplicacion, 1184, 'Desbloquear por')).toContain('message.paidMedia?.locked');
  });

  it('el pulsado entra en la lista de órdenes lentas y la lectura no', () => {
    linea(puenteUi, 39, "'payments.stars.confirm'");
    // `confirm` es el clic de un diálogo que la persona pudo dejar abierto; `prepare` son tres lecturas y se queda
    // con el plazo corto, que es lo que Android también hace al no dar plazo ninguno a su `perform`.
    expect(puenteUi[37]).not.toContain('payments.stars.prepare');
    expect(puenteUi.join('\n')).toMatch(/USER_DRIVEN[\s\S]*'payments\.stars\.confirm'/);
  });
});

describe('lo que no viaja', () => {
  it('la ventana nativa, su bandera y su refresco se quedan en el teléfono', () => {
    linea(puente, 2979, 'private boolean confirmingStarsPayment;');
    linea(puente, 2995, 'AlertDialog dialog=Dialogs.builder(activity)');
    linea(puente, 3021, 'confirmingStarsPayment=true;');
    const tres = ['prepareStarsPayment', 'confirmStarsPayment', 'cancelStarsPayment'].map(cuerpo).join('\n');
    expect(tres).not.toMatch(/AlertDialog|confirmingStarsPayment|schedule\(\)/);
    // La cota de doce y el plazo de dos minutos sí viajan; la bandera de la ventana no, y por eso no tiene nombre.
    expect(estrellas.join('\n')).not.toContain('STAR_PAY_BUSY');
    expect(estrellas.join('\n')).toContain('export const STAR_PAY_MAX = 12;');
    expect(estrellas.join('\n')).toContain('export const STAR_PAY_TTL = 120_000;');
    // La segunda revalidación existe, pero fundida: su cadena (`:3005`) no viaja y el comentario lo dice.
    expect(brazos.join('\n')).toContain('La cuenta, conversación o compra cambió');
  });

  it('el andamio no finge el cobro: cae en su rechazo genérico', () => {
    linea(simulacro, 2628, "throw new Error('Vista sintética: esta acción requiere una cuenta real en Android. No se ha enviado nada.');");
    expect(simulacro.join('\n')).not.toContain('payments.stars.');
  });

  it('Windows no tiene brazo de compra y no lo declara', () => {
    expect(host.join('\n')).not.toContain('payments.stars');
    expect(host.join('\n')).toContain('No disponible en escritorio (beta)');
  });
});

describe('la cadena queda medida', () => {
  it('el contrato del worker subió con los tres brazos', () => {
    linea(borde, 117, 'const TG_METODOS = 363;');
    linea(pruebaAgenda, 74, 'toHaveLength(363)'); // FS: el fix ajeno recorta el bloque de la agenda en `rpc.test.ts` y la cifra sube un renglón; la lista sigue en 354.
    expect(pruebaAgenda.join('\n')).toContain("'payments.stars.prepare', 'payments.stars.confirm', 'payments.stars.cancel'");
  });

  it('las pruebas de la compra viven junto a las de la cartera', () => {
    const escrito = pruebaEstrellas.join('\n');
    expect(escrito).toContain("describe('la compra con Stars, sobre las filas del puente'");
    for (const frase of [
      'sin factura delante no hay vale',
      'la tarjeta, el envío y lo ya pagado',
      'el importe lo dice Telegram',
      'doce facturas caben',
      'el vale se gasta al leerse',
      'antes de cobrar se vuelve a mirar',
      'solo entonces vale true',
      'cancelar retira el vale',
    ]) expect(escrito, `falta la prueba ${frase}`).toContain(frase);
  });
});
