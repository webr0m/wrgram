import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Ronda DW: la cartera de Stars deja de ser un eco de TDLib y pasa a ser lo que Android muestra.
 *
 * **Qué faltaba.** Las nueve órdenes estaban declaradas (`BridgePolicy.java:34`), escritas en la pantalla
 * (`StarsPanels.tsx:34`, `:67`, `:116`, `:137`, `:146` y `:150`) y tipadas en `contract.ts:93-100`, pero cinco
 * brazos devolvían el objeto crudo con las claves en `snake_case` —`star_amount`, `next_offset`, `is_canceled`—
 * que ninguna pantalla sabe leer, y cuatro no tenían brazo: `stars.subscription.cancel`, `stars.subscription.resume`,
 * `stars.subscription.reuse` y `stars.ads.url` estaban en la agenda del teléfono y en el botón, y al pulsarlos el
 * gateway contestaba `«…» no tiene integración web.`. Además el titular de la cartera se sacaba del chat abierto en vez
 * del `id` de la orden, así que la cartera del canal nunca era la del canal.
 *
 * **Qué se prueba aquí.** Que las nueve ramas caen sobre su línea del puente y tienen su fila en la tabla de
 * cables; que las nueve viajan por RPC —ninguna toca el navegador— y que Windows las sigue teniendo; que el
 * `MessageSender` de `NativeBridge.java:3058` sale de `params.id` con la misma guarda de canal que su `:3061`;
 * que `StarsPolicy.java` está portado entero y medido en `web-stars.test.ts` sobre sus propias filas; que los tres
 * `Dialogs` de `NativeBridge.java:3097`, su `:3101` y su `:3105` están copiados letra por letra en la pantalla, con
 * su botón negativo que no escribe; y que el enlace de Fragment y el de la cuenta de anuncios salen como texto y
 * los abre `link.open`.
 *
 * **Lo que no viaja.** El `rememberStars` de `NativeBridge.java:3069` dejó de estar en esta lista: la ronda DX le
 * puso cache en la sesión web y su `wallet` viaja con el fotograma empujado. Lo demás sí se queda en el teléfono. Las
 * Las frases «La cuenta cambió.» de `NativeBridge.java:3097`, su `:3101`, su `:3105` y su `:3131` tampoco: entre
 * recibir la orden y mandar la escritura no hay ninguna espera en la que el gateway pueda cambiar de cuenta. El
 * `schedule()` de `NativeBridge.java:3097` y el `session.refreshChats()` de `NativeBridge.java:3105` se quedan en el
 * teléfono: el brazo web no sabe a qué chat entró la suscripción, así que la pantalla recarga su propia lista
 * (`StarsPanels.tsx:79`). Y el `answer.ok(false)` de los botones negativos no necesita viaje: la orden solo se
 * manda después de confirmar.
 */

const rows = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const text = (path: string) => rows(path).join('\n');
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const puente = rows(`${javaDir}NativeBridge.java`);
const politica = rows(`${javaDir}StarsPolicy.java`);
const sesion = rows(`${javaDir}TdSession.java`);
const declaracion = rows(`${javaDir}BridgePolicy.java`);
const agenda = rows('../../api/src/telegram/rpc.ts');
const brazos = rows('../../api/src/telegram/web-operations.ts');
const estrellas = rows('../../api/src/telegram/web-stars.ts');
const borde = rows('../../edge/src/index.ts');
const navegador = rows('./web-browser.ts');
const puenteUi = rows('./bridge.ts');
const contrato = rows('./contract.ts');
const pantalla = rows('./StarsPanels.tsx');
const panel = rows('./BoostsPanel.tsx');
const aplicacion = rows('./App.tsx');
const alcance = rows('./desktopScope.ts');
const cables = rows('./citasNativas.test.ts');
const pruebasApi = readFileSync(new URL('../../api/src/telegram/web-stars.test.ts', import.meta.url), 'utf8');

/** Leo la línea citada, para que un número suelto no valga como prueba. */
function linea(filas: string[], at: number, aguja: string): string {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  if (fila === undefined) throw new Error(`Falta la línea ${at}`);
  expect(fila, `línea ${at}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}

describe('las nueve órdenes, sobre su fila del puente', () => {
  it('los nueve `case` y su declaración caen sobre su línea', () => {
    linea(puente, 663, 'case "stars.transactions":starsTransactions(p,a);break;');
    linea(puente, 664, 'case "stars.subscriptions":starsSubscriptions(p,a);break;');
    linea(puente, 665, 'case "stars.subscription.cancel":starsSubscriptionCancel(p,a);break;');
    linea(puente, 666, 'case "stars.subscription.resume":starsSubscriptionResume(p,a);break;');
    linea(puente, 667, 'case "stars.subscription.reuse":starsSubscriptionReuse(p,a);break;');
    linea(puente, 668, 'case "stars.options":starsOptions(a);break;');
    linea(puente, 669, 'case "stars.revenue":starsRevenue(p,a);break;');
    linea(puente, 670, 'case "stars.ads.url":starsAdsUrl(p,a);break;');
    linea(puente, 671, 'case "stars.withdraw":starsWithdraw(p,a);break;');
    linea(declaracion, 34, '"stars.transactions","stars.subscriptions","stars.subscription.cancel","stars.subscription.resume"');
    linea(cables, 102, "665: ['stars.subscription.cancel'],");
    linea(cables, 107, "670: ['stars.ads.url'],");
  });

  it('están en la agenda, en el despacho del gateway y en su brazo', () => {
    linea(agenda, 16, "'stars.subscription.cancel', 'stars.subscription.resume', 'stars.subscription.reuse', 'stars.ads.url', 'payments.stars.prepare', 'payments.stars.confirm', 'payments.stars.cancel', 'notifications.status', 'notifications.enable', 'notifications.disable', 'share.import', ] as const;");
    linea(agenda, 408, "case 'stars.subscription.cancel': return session.webOperation(method, params);");
    linea(agenda, 409, "case 'stars.subscription.resume': return session.webOperation(method, params);");
    linea(agenda, 410, "case 'stars.subscription.reuse': return session.webOperation(method, params);");
    linea(agenda, 411, "case 'stars.ads.url': return session.webOperation(method, params);");
    linea(brazos, 2798, "case 'stars.options': {");
    linea(brazos, 2804, "case 'stars.revenue': {");
    linea(brazos, 2808, "case 'stars.subscriptions': {");
    linea(brazos, 2812, "case 'stars.transactions': {");
    linea(brazos, 2822, "case 'stars.withdraw': {");
    linea(brazos, 2830, "case 'stars.subscription.cancel': return await starSubscriptionEdit(invoke, params, true);");
    linea(brazos, 2831, "case 'stars.subscription.resume': return await starSubscriptionEdit(invoke, params, false);");
    linea(brazos, 2832, "case 'stars.subscription.reuse': {");
    linea(brazos, 2839, "case 'stars.ads.url': {");
  });

  it('viajan por RPC y el navegador no las nombra', () => {
    // Lo que se lee y se escribe está en la sesión del miniPC; del navegador solo sale el enlace ya resuelto.
    expect(navegador.join('\n')).not.toContain('stars.');
    expect(text('../../api/src/telegram/rpc.test.ts')).toContain('expect(WEB_METHODS).toHaveLength(363);');
    linea(borde, 117, 'const TG_METODOS = 363;');
    // Las cinco que escriben van en la lista de plazo largo, porque su respuesta llega tras la confirmación.
    linea(puenteUi, 40, "'stars.subscription.cancel', 'stars.subscription.resume', 'stars.subscription.reuse', 'stars.withdraw', 'stars.ads.url',");
  });

  it('Windows tiene la familia entera y la lista lo dice por su nombre', () => {
    linea(alcance, 50, "'stars.options', 'stars.revenue', 'stars.transactions', 'stars.withdraw', 'stars.subscriptions', 'stars.subscription.cancel', 'stars.subscription.resume'");
    expect(alcance.join('\n')).toContain("'stars.ads.url'");
  });
});

describe('el titular de la cartera, sobre :3058-3062', () => {
  it('sin id es la cuenta; con id tiene que ser un canal', () => {
    linea(puente, 3058, 'private TdApi.MessageSender starsOwner(JSONObject params)throws Exception{');
    linea(puente, 3059, 'if(!params.has("id"))return new TdApi.MessageSenderUser(session.selfId);');
    linea(puente, 3060, 'TdApi.Chat chat=target(params);');
    linea(puente, 3061, 'Solo tu cuenta o un canal pueden tener cartera de Stars.');
    linea(puente, 3062, 'return new TdApi.MessageSenderChat(chat.id);');
    linea(brazos, 4983, 'async function starOwner(context: WebOperationContext, params: TdValue): Promise<TdValue> {');
    linea(brazos, 4985, 'const chat = asked ? await context.chatOf?.(asked) : undefined;');
    linea(brazos, 4986, 'if (asked && !chat) invalid(STAR_NO_TARGET);');
    linea(brazos, 4987, 'return starOwnerInput(context.selfId(), asked, chat);');
    // El `target(params)` del puente ya negaba con `Unknown chat` antes de mirar el tipo (`:363`); aquí, igual.
    linea(puente, 363, 'throw new IllegalArgumentException("Unknown chat")');
    expect(estrellas.join('\n')).toContain('export const STAR_NO_TARGET');
  });

  it('el brazo del historial es el que arma la consulta con sus cuatro guardas', () => {
    linea(puente, 3065, 'requireAccount();TdApi.MessageSender owner=starsOwner(params);int limit=StarsPolicy.page(params)');
    linea(puente, 3066, 'StarsPolicy.direction(params.optString("direction",""));');
    linea(puente, 3067, 'String subscription=params.has("subscriptionId")?StarsPolicy.subscriptionId(params,"subscriptionId"):"";');
    linea(puente, 3068, 'perform(new TdApi.GetStarTransactions(owner,subscription,direction,offset,limit)');
    linea(brazos, 2816, 'const direction = starDirection(params.direction);');
    linea(brazos, 2817, 'const query: TdValue = { _: \'getStarTransactions\', owner_id: ownerId, offset: starOffset(params.offset), limit: starPage(params.limit) };');
    linea(brazos, 2818, 'if (params.subscriptionId !== undefined) query.subscription_id = starSubscriptionId(params.subscriptionId);');
    linea(brazos, 2820, 'return starTransactionsDto(result);');
    // El `subscription_id` solo se manda si viene: TDLib no admite una cadena vacía en ese campo.
    expect(brazos.slice(2812, 2819).join('\n')).toContain('!== undefined');
  });
});

describe('lo que proyecta cada brazo', () => {
  it('el historial, las suscripciones y las opciones salen con las claves de la pantalla', () => {
    linea(brazos, 2802, 'notice: STORE_PURCHASE_UNAVAILABLE };');
    linea(brazos, 2810, 'return await starSubscriptionsPage(result, async (chat: string) => String((await context.chatOf?.(chat))?.title ?? \'\'));');
    expect(estrellas.join('\n')).toContain("nextOffset: starLimit(String(result.next_offset ?? ''), STAR_OFFSET_MAX)");
    expect(estrellas.join('\n')).toContain('requiredStarCount: Number(result.required_star_count) || 0,');
    // El `snake_case` de TDLib no puede asomar: lo que lee `StarsPanels.tsx` es lo que proyecta `StarsPolicy.java`.
    for (const clave of ['star_amount', 'next_offset', 'is_canceled', 'required_star_count']) {
      expect(pantalla.join('\n'), clave).not.toContain(clave);
    }
  });

  it('los cuatro caminos de escritura contestan `true` y la pantalla recarga', () => {
    linea(brazos, 4998, "await invoke({ _: 'editStarSubscription', subscription_id: starSubscriptionId(params.id), is_canceled: canceled });");
    linea(brazos, 4999, 'return true;');
    linea(brazos, 2837, 'return true;');
    // `request<boolean>` + `if (await ...) await load(true)`: el refresco va detrás de la escritura, como el `schedule()`.
    linea(pantalla, 79, 'if(await request<boolean>(method,{id:item.id}))await load(true);');
  });

  it('el enlace de Fragment y el de anuncios salen como texto y los abre el navegador', () => {
    linea(puente, 3132, 'new TdApi.GetStarWithdrawalUrl(owner,amount,secret),value->{dialog.dismiss();openLinkOrTelegram(value.url,answer);');
    linea(puente, 3120, 'perform(new TdApi.GetStarAdAccountUrl(owner),answer,value->openLinkOrTelegram(value.url,answer))');
    linea(brazos, 2827, "const result = await invoke({ _: 'getStarWithdrawalUrl', owner_id: ownerId, star_count: starAmount(params.amount), password: starPassword(params.password) });");
    linea(brazos, 2828, "return String(result.url ?? '');");
    linea(brazos, 2842, "const result = await invoke({ _: 'getStarAdAccountUrl', owner_id: await starOwner(context, params) });");
    // El `openLinkOrTelegram` del puente tiene su equivalente exacto en el cuadro «Abrir enlace web» de la interfaz.
    linea(navegador, 6, "'link.open', 'clipboard.copy', 'media.export',");
    linea(navegador, 40, "if (method === 'link.open') {");
    linea(aplicacion, 702, "function openUrl(url:string){void run<TelegramLinkResult|boolean>('link.open',{url})");
    linea(pantalla, 146, "const url=await request<string|boolean>('stars.withdraw',asksPassword?{...owner,amount:parsed,password}:{...owner,amount:parsed})");
    linea(pantalla, 150, "const url=await request<string|boolean>('stars.ads.url',owner);if(typeof url==='string'&&url)openUrl?.(url);");
  });

  it('la ficha del canal lleva su cartera, con el enlace ya cableado', () => {
    // Sin este cable el botón de la pestaña «Ingresos del canal» pedía la orden y no abría nada.
    linea(panel, 166, '<StarsRevenue chatId={chat.id} openUrl={openUrl}/>}');
    linea(panel, 155, 'export function BoostsPanel({ chat, chats = [], openUrl }: { chat: Chat; chats?: Chat[]; openUrl?(url: string): void }) {');
    linea(aplicacion, 318, 'body:<BoostsPanel chat={chat} chats={state.chats} openUrl={openUrl}/>}');
    linea(pantalla, 130, 'export function StarsRevenue({chatId,openUrl}:{chatId?:string;openUrl?(url:string):void}){');
    linea(pantalla, 172, 'export function StarsWallet({state,openUrl}:{state:State;openUrl?(url:string):void}){');
  });
});

describe('los tres cuadros, letra por letra', () => {
  const DIALOGOS: [string, number][] = [['cancel', 3097], ['resume', 3101], ['reuse', 3105]];
  it('cada frase del `Dialogs` está escrita en la pantalla', () => {
    const cuerpo = pantalla.join('\n');
    for (const [accion, at] of DIALOGOS) {
      linea(pantalla, 17, "const CONFIRM:Record<'cancel'|'resume'|'reuse',{title:string;body:string;no:string;yes:string}>={");
      const fila = puente[at - 1];
      const frases = [...fila.matchAll(/set(?:Title|Message|NegativeButton|PositiveButton)\("([^"]*)"/g)].map(m => m[1]);
      expect(frases.length, `:${at}`).toBe(4);
      for (const frase of frases) expect(cuerpo, `${accion} · ${frase.slice(0, 40)}`).toContain(`'${frase}'`);
    }
  });

  it('el botón negativo y el gesto de salir no escriben nada', () => {
    for (const [, at] of DIALOGOS) {
      const fila = puente[at - 1];
      // `answer.ok(false)` dos veces por cuadro: el negativo y el `setOnCancelListener`.
      expect([...(fila.match(/answer\.ok\(false\)/g) ?? [])].length, `:${at}`).toBe(2);
      expect(fila, `:${at}`).toContain('perform(new TdApi.');
    }
    // En la pantalla el equivalente es cerrar la pregunta sin mandar la orden.
    linea(pantalla, 85, 'setAsk({id:item.id,action});');
    expect(linea(pantalla, 102, 'onClick={()=>setAsk(null)}')).toContain('CONFIRM[ask.action].no');
  });

  it('la contraseña de dos pasos la recoge el teléfono en su cuadro y la web en su campo', () => {
    linea(puente, 3124, 'new android.text.InputFilter.LengthFilter(256)');
    linea(puente, 3129, 'password.setError("Escribe la contraseña o cancela.")');
    linea(pantalla, 133, 'Android recoge la contraseña de dos pasos en su `EditText` (`NativeBridge.java:3124`)');
    linea(pantalla, 135, "const asksPassword=desktop||snapshot().platform==='web';");
    linea(pantalla, 162, '<label className="field-label">Contraseña de dos pasos<input type="password"');
    // El botón queda ciego mientras falte la contraseña, que es lo que el `setError` de `:3129` hace en Android.
    expect(linea(pantalla, 163, '(asksPassword&&!password)')).toContain('Retirar a Fragment');
  });
});

describe('las formas que la pantalla consume', () => {
  it('el contrato tipa las siete y el panel las llama', () => {
    linea(contrato, 93, 'export interface StarAmount {starCount:number;nanostarCount:number}');
    linea(contrato, 94, 'export interface StarTransaction {id:string;date:number;refund:boolean;starCount:number;nanostarCount:number;kind:string;label:string');
    linea(contrato, 95, 'export interface StarTransactions {starCount:number;transactions:StarTransaction[];nextOffset:string}');
    linea(contrato, 96, "export interface StarSubscription {id:string;chatId:string;title:string;expirationDate:number;canceled:boolean;expiring:boolean;period:number;starCount:number;kind:'channel'|'bot'|'unsupported'");
    linea(contrato, 97, 'export interface StarSubscriptions {starCount:number;requiredStarCount:number;subscriptions:StarSubscription[];nextOffset:string}');
    linea(contrato, 98, 'export interface StarPaymentOption {currency:string;amount:number;starCount:number;additional:boolean}');
    linea(contrato, 99, 'export interface StarPaymentOptions {options:StarPaymentOption[];notice:string}');
    linea(contrato, 100, 'export interface StarRevenue {usdRate:number;total:StarAmount|null;current:StarAmount|null;available:StarAmount|null;withdrawalEnabled:boolean;nextWithdrawalIn:number}');
    linea(pantalla, 34, "const page=await request<StarTransactions>('stars.transactions',{direction:filter,offset:reset?'':offset,limit:50});");
    linea(pantalla, 67, "const page=await request<StarSubscriptions>('stars.subscriptions',{offset:reset?'':offset,expiring:onlyExpiring});");
    linea(pantalla, 116, "setValue(await request<StarPaymentOptions>('stars.options'))");
    linea(pantalla, 137, "const result=await request<StarRevenue>('stars.revenue',owner);");
  });

  it('cada forma está medida sobre su línea java', () => {
    expect(pruebasApi).toContain("linea(politica, 55, 'put(\"refund\",value.isRefund)');");
    expect(pruebasApi).toContain("linea(politica, 229, 'chatTitle==null||chatTitle.isEmpty()?\"Chat \"+value.chatId");
    expect(pruebasApi).toContain("linea(politica, 236, 'NativeSnapshot.limit(channel.inviteLink,512)');");
    expect(pruebasApi).toContain("linea(politica, 253, 'item.put(\"total\",amount(status==null?null:status.totalAmount))');");
    expect(pruebasApi).toContain("linea(puente, 3120, 'perform(new TdApi.GetStarAdAccountUrl(owner)");
    // Las cuarenta y cuatro clases y sus etiquetas se emparejan con la cadena de `instanceof`, no a ojo.
    expect(pruebasApi).toContain('expect(nombres).toHaveLength(44);');
    expect(pruebasApi).toContain('expect(Object.keys(STAR_LABELS)).toHaveLength(44);');
    expect(pruebasApi).toContain('expect(chats).toHaveLength(9);');
    expect(pruebasApi).toContain('expect(usuarios).toHaveLength(18);');
  });

  it('el aviso de la recarga viaja pegado, porque la pantalla no lo sabe inventar', () => {
    linea(politica, 14, 'static final String STORE_PURCHASE_UNAVAILABLE="WRGram se distribuye por Google Play');
    linea(puente, 3110, 'object("options",options,"notice",StarsPolicy.STORE_PURCHASE_UNAVAILABLE)');
    linea(brazos, 2802, 'notice: STORE_PURCHASE_UNAVAILABLE };');
    linea(estrellas, 340, 'STORE_PURCHASE_UNAVAILABLE'); // FM: la frase del código de regalo entra encima y la sube un renglón
    linea(pantalla, 120, '{value?.notice&&<p className="stars-warning" role="status">');
  });
});

describe('lo que no viaja, dicho donde ocurre', () => {
  it('el cache de saldo del teléfono no tiene gemelo en la sesión web', () => {
    linea(puente, 3069, 'if(sameSender(owner,new TdApi.MessageSenderUser(session.selfId)))session.rememberStars(value.starAmount);');
    linea(sesion, 160, 'void rememberStars(TdApi.StarAmount value)');
    expect(estrellas.join('\n')).not.toContain('rememberStars');
    // La cabecera lee `state.wallet`, que es lo que la ronda DX todavía no rellena en el navegador.
    linea(pantalla, 177, '{starCount(wallet?.stars||0)} Stars');
  });

  it('la cuenta que cambió a mitad de cuadro es un caso que aquí no existe', () => {
    for (const [at, frase] of [[3097, 'La cuenta cambió. No se canceló la suscripción.'], [3101, 'La cuenta cambió. No se reanudó la suscripción.'], [3105, 'La cuenta cambió. No se abrió el canal.'], [3131, 'La cuenta cambió. No se solicitó la retirada.']] as [number, string][]) {
      linea(puente, at, frase);
      // En el gateway la frase solo existe como prosa del comentario que la explica: ningún brazo la lanza.
      const donde = brazos.map((fila, i) => [fila.includes(frase), i + 1] as [boolean, number]).filter(([si]) => si);
      expect(donde.length, frase).toBeLessThanOrEqual(1);
      for (const [, numero] of donde) expect(brazos[numero - 1].trim(), `${frase} en ${numero}`).toMatch(/^(\/\/|\*|\/\*)/);
    }
    linea(brazos, 4995, 'ninguna espera en la que el puente pueda haber cambiado de cuenta');
  });

  it('el refresco de bandeja se queda en el teléfono y la pantalla recarga la suya', () => {
    expect(linea(puente, 3097, 'EditStarSubscription(id,true)')).toContain('schedule()');
    expect(linea(puente, 3105, 'ReuseStarSubscription(id)')).toContain('session.refreshChats()');
    linea(brazos, 2835, 'la pantalla recarga su propia lista (`StarsPanels.tsx:79`)');
    linea(pantalla, 73, 'useEffect(()=>{void load(true);},[]);');
  });

  it('las frases de `catch` que en Java cubren el armado del JSON no tienen rama aquí', () => {
    linea(puente, 3071, 'answer.fail("No se pudo leer el historial de Stars.")');
    linea(puente, 3094, 'answer.fail("No se pudieron leer las suscripciones de Stars.")');
    linea(puente, 3111, 'answer.fail("No se pudieron leer las opciones de recarga de Stars.")');
    // Quedan en la pantalla como texto de último recurso, y el error de TDLib viaja entero desde el `perform`.
    linea(pantalla, 37, "setError(failure(caught,'No se pudo leer el historial de Stars.'));");
    linea(pantalla, 70, "setError(failure(caught,'No se pudieron leer las suscripciones de Stars.'));");
    linea(pantalla, 116, "setError(failure(caught,'No se pudieron leer las opciones de recarga de Stars.'));");
    linea(brazos, 2813, 'el `catch` de `:3071` envuelve el armado del `JSONObject`, que aquí no tiene rama');
  });
});
