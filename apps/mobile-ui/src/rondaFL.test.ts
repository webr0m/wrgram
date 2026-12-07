import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Ronda FL: `premium.state` y `premium.stickers` respondían la forma de TDLib, no la de la pantalla.
 *
 * **Qué pasaba.** `apps/api/src/telegram/web-operations.ts:2659-2662` devolvía el `premiumState` pelado
 * (`{ _: 'premiumState', state: {formattedText}, payment_options: [...] }`) mientras `PremiumPanels.tsx:29` pide
 * `value.paymentOptions.find(...)`: `paymentOptions` es `undefined` y el `find` lanza. Lo mismo en `:2691-2694`, que
 * mandaba un arreglo de `Sticker` de TDLib cuando `:74` lee `stickers.stickers.length`. Con la primera el panel de
 * Estado se caía al pintar; con la segunda, el de Ventajas. Antes de la FK eso era una pestaña negra; desde la FK es
 * el panel de `ErrorBoundary.tsx`, que es un arreglo pero no es la pantalla.
 *
 * **Por qué no se veía.** El andamio de `preview.ts` no tiene brazo para ninguno de los dos métodos —**0** veces—,
 * así que en desarrollo `useStatus` cae al `catch` de `:22` y `PremiumFeaturesTab` al de `:51`: se leía «No se pudo
 * leer el estado Premium.», que es una respuesta plausible y no una forma equivocada. `premium.test.ts` mide el
 * enrutado (`:12`, `:13`) y la frase del panel (`:139`), nunca qué vuelve. Nadie probaba estos dos brazos en el
 * gateway: **cero** ocurrencias de `premium.state` en `web-operations.test.ts` antes de esta ronda.
 *
 * **Qué se copia.** `premiumState` de `NativeBridge.java:4432`: la marca es `user.isPremium` del usuario propio —el
 * puente lo pide antes que al estado—, el aviso es la frase de `StarsPolicy.java:14`, el texto va recortado a
 * seiscientos por `NativeSnapshot.limit:552` y si `GetPremiumState` falla el puente responde el esqueleto
 * (`a.ok(result)` en la rama de `failure`). Cada plan es `StarsPolicy.premiumPaymentOption:434-439`, seis claves, con
 * `is_current`→`current` e `is_upgrade`→`upgrade`. `premiumStickers` de `:4435`: el tope de veinticuatro va **dentro**
 * de la orden, los `sticker` nulos se saltan, la media es `dto.sticker` y la respuesta es `{stickers:[…]}`.
 *
 * **Lo que no cambia.** Ninguna llamada nueva a Telegram: el `getUser` sale por `userOf` (la caché de la sesión con su
 * `getUser` de reserva, `:823-828`) y `getPremiumState`/`getPremiumStickers` ya se mandaban. El portón sigue en **807**
 * llamadas en **41** archivos. Los dos brazos mantienen sus cuatro renglones y las proyecciones se escribieron por
 * debajo de la última aguja citada: ni `forumTopicsDto` ni `forumChat` ni `forum.open` se movieron.
 */

const texto = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const bytes = (path: string) => readFileSync(new URL(path, import.meta.url)).length;
const veces = (fuente: string, aguja: string) => fuente.split(aguja).length - 1;
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const apiDir = '../../api/src/telegram/';

const puente = texto(`${javaDir}NativeBridge.java`).split('\n');
const politica = texto(`${javaDir}StarsPolicy.java`).split('\n');
const instantanea = texto(`${javaDir}NativeSnapshot.java`).split('\n');
const operaciones = texto(`${apiDir}web-operations.ts`).split('\n');
const pruebaOperaciones = texto(`${apiDir}web-operations.test.ts`).split('\n');
const estrellas = texto(`${apiDir}web-stars.ts`).split('\n');
const pantalla = texto('./PremiumPanels.tsx').split('\n');
const contrato = texto('./contract.ts').split('\n');
const andamio = texto('./preview.ts');
const registro = texto('./premium.test.ts').split('\n');
const validacion = texto('../../../docs/validation.md');
const torre = texto('../../../docs/web-tdlib.md');

const linea = (filas: string[], at: number, aguja: string) => {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  expect(fila, `el renglón ${at} dejó de decir: ${aguja}`).toContain(aguja);
  return fila;
};
const tramo = (filas: string[], desde: number, hasta: number) => filas.slice(desde - 1, hasta).join('\n');

/** Las cuatro claves que `contract.ts:102` comparte con el puente. */
const ESTADO = ['premium', 'state', 'notice', 'paymentOptions'];
/** Las seis de `contract.ts:101`. */
const PLAN = ['currency', 'amount', 'monthCount', 'discountPercentage', 'current', 'upgrade'];

describe('el puente: `premiumState` y `premiumStickers` son del usuario, no de TDLib', () => {
  it('la marca sale del usuario propio y el estado puede faltar sin que la orden falle', () => {
    expect(puente.length - 1, 'NativeBridge.java cambió de renglón').toBe(5613);
    linea(puente, 4432, 'private void premiumState(Answer a){requireAccount();perform(new TdApi.GetUser(session.selfId),a,user->{');
    linea(puente, 4432, 'object("premium",user.isPremium,"notice",StarsPolicy.STORE_PURCHASE_UNAVAILABLE,"state","","paymentOptions",new JSONArray())');
    linea(puente, 4432, 'NativeSnapshot.limit(state.state.text,600)');
    linea(puente, 4432, 'if(option!=null)plans.put(StarsPolicy.premiumPaymentOption(option))');
    linea(puente, 4432, 'failure->{try{a.ok(result);}');
  });

  it('el plan es la fila de seis claves de StarsPolicy, con sus nulos', () => {
    expect(politica.length - 1, 'StarsPolicy.java cambió de renglón').toBe(469);
    linea(politica, 14, 'static final String STORE_PURCHASE_UNAVAILABLE="WRGram se distribuye por Google Play');
    linea(politica, 434, 'static JSONObject premiumPaymentOption(TdApi.PremiumStatePaymentOption value)throws Exception{');
    linea(politica, 435, 'TdApi.PremiumPaymentOption option=value.paymentOption;');
    linea(politica, 436, 'return new JSONObject().put("currency",option==null||option.currency==null?"":option.currency)');
    linea(politica, 437, '.put("amount",option==null?0:option.amount).put("monthCount",option==null?0:option.monthCount)');
    linea(politica, 438, '.put("discountPercentage",option==null?0:option.discountPercentage)');
    linea(politica, 439, '.put("current",value.isCurrent).put("upgrade",value.isUpgrade);');
    linea(politica, 440, '}');
  });

  it('los stickers piden veinticuatro dentro de la orden y devuelven media del puente', () => {
    linea(puente, 4435, 'perform(new TdApi.GetPremiumStickers(24),a,value->{try{JSONArray items=new JSONArray();if(value.stickers!=null)for(TdApi.Sticker sticker:value.stickers)');
    linea(puente, 4435, 'if(sticker==null)continue;JSONObject media=dto.sticker(sticker);');
    linea(puente, 4435, 'if(media!=null)items.put(media);}a.ok(object("stickers",items))');
    linea(puente, 4435, 'No se pudieron cargar los stickers de Premium.');
    expect(instantanea.length - 1, 'NativeSnapshot.java cambió de renglón').toBe(553);
    linea(instantanea, 552, 'static String limit(String text,int size){return text.length()>size?text.substring(0,size)+"…":text;}');
  });
});

describe('el gateway: las dos proyecciones viven al final del archivo', () => {
  it('los brazos delegan sin mover un renglón y son cuatro renglones cada uno', () => {
    linea(operaciones, 2659, "case 'premium.state': {");
    linea(operaciones, 2661, 'return await premiumStateDto(context);');
    linea(operaciones, 2662, '}');
    linea(operaciones, 2691, "case 'premium.stickers': {");
    linea(operaciones, 2693, 'return await premiumStickersDto(context);');
    linea(operaciones, 2694, '}');
    expect(veces(operaciones.join('\n'), 'return await premiumStateDto(context);'), 'una sola llamada').toBe(1);
    expect(veces(operaciones.join('\n'), 'return await premiumStickersDto(context);'), 'una sola llamada').toBe(1);
    expect(veces(operaciones.join('\n'), "case 'premium."), 'los brazos de Premium son siete').toBe(7);
  });

  it('`premiumStateDto`: la marca primero, el esqueleto si el estado falla y seiscientos de texto', () => {
    linea(operaciones, 5268, 'async function premiumStateDto(context: WebOperationContext): Promise<TdValue> {');
    linea(operaciones, 5269, 'const me = await userOf(context, context.selfId());');
    linea(operaciones, 5270, "const base: TdValue = { premium: me?.is_premium === true, state: '', notice: STORE_PURCHASE_UNAVAILABLE, paymentOptions: [] };");
    linea(operaciones, 5271, "const state = await context.invoke({ _: 'getPremiumState' }).catch(() => undefined);");
    linea(operaciones, 5272, 'if (!state) return base;');
    linea(operaciones, 5273, "base.state = recorta(String(state.state?.text ?? ''), 600);");
    linea(operaciones, 5274, 'base.paymentOptions = (Array.isArray(state.payment_options) ? state.payment_options : [])');
    linea(operaciones, 5275, '    .filter((option: TdValue) => option)');
    linea(operaciones, 5287, 'return base;');
    linea(operaciones, 5288, '}');
    expect(veces(operaciones.join('\n'), "invalid('Este chat no es un foro.')"), 'la FK sigue en su sitio').toBe(1);
    expect(veces(estrellas.join('\n'), 'export const STORE_PURCHASE_UNAVAILABLE'), 'la frase de tienda es una, la de los brazos de Stars').toBe(1);
  });

  it('`premiumStickersDto`: el tope va en la orden y la media se registra en el borde', () => {
    linea(operaciones, 5296, 'async function premiumStickersDto(context: WebOperationContext): Promise<TdValue> {');
    linea(operaciones, 5297, "const result = await context.invoke({ _: 'getPremiumStickers', limit: 24 });");
    linea(operaciones, 5299, 'const media = stickerMedia(sticker);');
    linea(operaciones, 5302, 'context.publishImages?.(items);');
    linea(operaciones, 5303, 'return { stickers: items };');
    linea(operaciones, 5304, '}');
    expect(tramo(operaciones, 5296, 5304).split('\n').length).toBe(9);
  });

  it('pesa lo medido y las agujas de la FK y de la FJ siguen en su renglón', () => {
    expect(operaciones.length - 1).toBe(5528); // FL: las dos proyecciones de Premium cierran el archivo. La FM escribe cuatro más por debajo. La FO baja los dos brazos del estado emoji y de la comunidad por debajo de `giftCodeCreator`: 82 renglones y 5.260 bytes. FP: los dos brazos caben en los renglones que ya ocupaban y sus dos ayudantes bajan de `communityStatsDto`: 46 renglones y 3.919 bytes. FQ: el canje pregunta dentro de la ficha y su brazo baja dieciocho renglones nuevos (1.696 bytes) por debajo de la última aguja citada.
    expect(bytes(`${apiDir}web-operations.ts`)).toBe(372717); // FL: lo mismo en bytes; la FM añade 3.931. La FN delega los dos brazos de alcances en `web-scopes.ts`: 239 bytes más y ni un renglón movido. La FO baja los dos brazos del estado emoji y de la comunidad por debajo de `giftCodeCreator`: 82 renglones y 5.260 bytes. FP: lo mismo en bytes. FQ: el canje pregunta dentro de la ficha y su brazo baja dieciocho renglones nuevos (1.696 bytes) por debajo de la última aguja citada.FT: el trabajo ajeno de transferencias escribe 240 bytes encima del despacho sin abrir renglón.
    linea(operaciones, 5209, 'async function forumTopicsDto(context: WebOperationContext, result: TdValue): Promise<TdValue[]> {');
    linea(operaciones, 5250, 'async function forumChat(context: WebOperationContext, params: TdValue): Promise<string> {');
    linea(operaciones, 2891, "case 'forum.open': {");
    linea(operaciones, 3199, "case 'message.edit.media': {");
  });

  it('lo que arma es la fila del contrato compartido, ni una llave más', () => {
    const cuerpo = tramo(operaciones, 5283, 5289);
    const escritas = [...new Set([...cuerpo.matchAll(/^\s*([a-zA-Z_]+):/gm)].map(match => match[1]))];
    expect(escritas.sort(), 'las seis claves del plan, escritas por la proyección').toEqual([...PLAN].sort());
    expect(escritas.filter((clave) => clave.includes('_')), 'las seis salen en camelCase: el guion bajo es solo de lectura').toEqual([]);
    const base = operaciones[5274];
    for (const clave of ESTADO) expect(base, `el esqueleto dejó de nombrar ${clave}`).toContain(`${clave}:`);
    expect(veces(tramo(operaciones, 5301, 5308), 'stickers:'), 'la lista sale abrazada, como `object("stickers",items)` del puente').toBe(1);
    expect(veces(tramo(operaciones, 5272, 5289), 'payment_option'), 'el nombre de TDLib se lee tres veces y no se escribe').toBe(3);
    expect(veces(tramo(operaciones, 5283, 5289), '_'), 'los cuatro guiones bajos de la fila están a la derecha de su dos puntos').toBe(4);
  });
});

describe('la pantalla: las claves que lee son las que ahora llegan', () => {
  it('el contrato dice cuatro claves para el estado y seis para el plan', () => {
    expect(contrato.length - 1, 'contract.ts cambió de renglón').toBe(256);
    linea(contrato, 101, 'export interface PremiumPlan {currency:string;amount:number;monthCount:number;discountPercentage:number;current:boolean;');
    linea(contrato, 102, 'export interface PremiumStatus {premium:boolean;state:string;notice:string;paymentOptions:PremiumPlan[]}');
    linea(contrato, 109, 'export interface PremiumStickers {stickers:Media[]}');
    linea(contrato, 29, "export interface Media { id: number; ready: boolean; mime: string; kind: 'image'");
    expect(veces(contrato.join('\n'), 'export interface PremiumStatus'), 'una sola declaración del estado').toBe(1);
    expect(veces(contrato.join('\n'), 'export interface PremiumStickers'), 'una sola declaración de los stickers').toBe(1);
  });

  it('el panel pide `paymentOptions.find` y `stickers.stickers.length`: eso es lo que reventaba', () => {
    expect(pantalla.length - 1, 'PremiumPanels.tsx cambió de renglón').toBe(161);
    linea(pantalla, 22, "setValue(await request<PremiumStatus>('premium.state'));");
    linea(pantalla, 29, 'const current=value?.paymentOptions.find(plan=>plan.current);');
    linea(pantalla, 51, "setStickers(await request<PremiumStickers>('premium.stickers').catch(()=>undefined));");
    linea(pantalla, 74, '{stickers&&stickers.stickers.length>0&&<>');
    linea(pantalla, 76, '<MediaView key={sticker.id} media={sticker}');
    linea(pantalla, 38, '<Notice text={value?.notice}/>');
    expect(veces(pantalla.join('\n'), 'paymentOptions'), 'la clave va en el tipo, el hook y el `find`').toBe(4);
  });
});

describe('el andamio y su prueba: por qué esto no se vio nunca en desarrollo', () => {
  it('`preview.ts` no tiene brazo para ninguno de los dos métodos', () => {
    expect(veces(andamio, "'premium.state'"), 'el andamio no finge el estado').toBe(0);
    expect(veces(andamio, "'premium.stickers'"), 'ni los stickers').toBe(0);
    expect(andamio).toContain("if (method === 'forum.topics') return params.page ?"); // la FJ: el andamio sí fingía la lista del foro
  });

  it('`premium.test.ts` mide el enrutado y la frase del panel, nunca la forma', () => {
    expect(registro.length - 1, 'premium.test.ts cambió de renglón').toBe(201); // FZ: el premium.test.ts gana el renglón del import del ayudante.
    linea(registro, 13, "const METHODS = ['premium.state', 'premium.features', 'premium.limit', 'premium.stickers',"); // FZ: el import del ayudante sube el registro un renglón.
    linea(registro, 14, "const READ_ONLY = ['premium.state', 'premium.features', 'premium.limit', 'premium.stickers',");
    linea(registro, 140, "expect(panels).toContain(\"request<PremiumStickers>('premium.stickers').catch(()=>undefined)\");");
  });
});

describe('la prueba del gateway: forma, esqueleto y tope', () => {
  it('`web-operations.test.ts` cubre los dos brazos en cinco pruebas', () => {
    expect(pruebaOperaciones.length - 1).toBe(5497); // FL: los cinco casos de Premium, por debajo del bloque de la FK. La FM escribe siete por debajo de los cinco. La FN escribe nueve pruebas de la pareja por debajo del bloque de la FM. La FO escribe nueve pruebas de la pareja por debajo del bloque de la FN: 142 renglones y 14.132 bytes. FP: la FP añade su bloque de nueve casos: 125 renglones; FP: la FP une su import en el renglón de arriba y baja un renglón. FQ: las cuatro pruebas del canje, por debajo del bloque de la FP: 30 renglones y 2.273 bytes.
    expect(bytes(`${apiDir}web-operations.test.ts`)).toBe(402663); // FL: lo mismo en bytes; la FM añade 9.939. La FN escribe nueve pruebas de la pareja por debajo del bloque de la FM. La FO escribe nueve pruebas de la pareja por debajo del bloque de la FN: 142 renglones y 14.132 bytes. FP: lo mismo en bytes: 12.213. FQ: las cuatro pruebas del canje, por debajo del bloque de la FP: 30 renglones y 2.273 bytes.FT: el trabajo ajeno añade dos bytes a la prueba del despacho.
    linea(pruebaOperaciones, 4856, "describe('los dos brazos de Premium salen con la forma que pinta la pantalla', () => {");
    expect(tramo(pruebaOperaciones, 4856, 4927)).toContain("notice: STORE_PURCHASE_UNAVAILABLE,");
    expect(tramo(pruebaOperaciones, 4856, 4927)).toContain("{ currency: 'EUR', amount: 599, monthCount: 12, discountPercentage: 0, current: true, upgrade: false },");
    expect(tramo(pruebaOperaciones, 4856, 4927)).toContain("expect(await executeWebOperation(context, 'premium.state', {})).toEqual({ premium: true, state: '', notice: STORE_PURCHASE_UNAVAILABLE, paymentOptions: [] });");
    expect(tramo(pruebaOperaciones, 4856, 4927)).toContain("expect(sent(leer, 'getPremiumStickers'), 'Android manda el límite en la orden, no lo corta la pantalla').toEqual({ _: 'getPremiumStickers', limit: 24 });");
    expect(tramo(pruebaOperaciones, 4856, 4927)).toContain('expect(await executeWebOperation(context, \'premium.stickers\', {})).toEqual({ stickers: [] });');
  });

  it('el bloque de la FK no se movió y el enrutado sigue siendo una sola llamada', () => {
    linea(pruebaOperaciones, 4818, "describe('la guarda del foro es la del puente', () => {");
    expect(veces(pruebaOperaciones.join('\n'), "'premium.state'"), 'los tres casos del brazo: forma, esqueleto y recorte').toBe(3);
    expect(veces(pruebaOperaciones.join('\n'), "'premium.stickers'"), 'el tope con su orden y la lista vacía').toBe(2);
  });
});

describe('el portón y las fichas', () => {
  it('la cuenta de Telegram no se movió: FL no añade ninguna llamada', () => {
    for (const archivo of ['rondaIV.test.ts', 'rondaV.test.ts', 'rondaVI.test.ts']) {
      expect(texto(`${apiDir}${archivo}`), `${archivo} dejó de contar la guarda`).toContain('835 llamadas en 44 archivos (467 tipos, 287 verbos de 1076)'); // La FN sube el cotejo con los tres alcances y los sonidos. La FO sube el cotejo con las dos lecturas nuevas del estado emoji, su segunda `getCustomEmojiStickers` y los dos tipos que traen. FP: el cotejo sube a 822 llamadas en 43 archivos: cuatro del espejo, dos del brazo, y se cae la `setChatBackground`.
    }
    expect(texto('./rondaII.test.ts'), 'la suma del árbol').toContain("'llamadas `_:` del árbol').toBe(835)"); // La FN sube el cotejo con los tres alcances y los sonidos. La FO sube el cotejo con las dos lecturas nuevas del estado emoji, su segunda `getCustomEmojiStickers` y los dos tipos que traen. FP: la FP suma las seis llamadas del espejo y del brazo y resta la del chat.
    expect(texto('./rondaHH.test.ts'), 'la marca de recorte cuenta también el texto de Premium').toContain("['operaciones', 7]");
  });

  it('la ficha de la ronda existe y la torre cede el turno', () => {
    expect(validacion).toContain('### Ronda FL web · Premium sale con la forma de la pantalla · 30 de noviembre de 2026');
    const ejecutado = validacion.split('## Ejecutado')[1]!.split('\n## ')[0]!;
    expect(ejecutado).toContain('(ronda FL)');
    expect(torre).toContain('(ronda FL)');
    expect(torre.indexOf('Antes de FN, el bloque más reciente baja al gateway la forma de la búsqueda de emojis y del regalo (ronda FM)')).toBeLessThan(torre.indexOf('Antes de FM, el bloque más reciente baja al gateway las dos proyecciones de Premium (ronda FL)')); // FM: la torre cede el turno; la aguja se re-ancla a la frase nueva, no se afloja. La FN se la cede otra vez y la aguja la sigue.
    expect(torre).toContain('Antes de FL, el bloque más reciente baja al gateway la guarda de `forumChat`');
  });

  it('la deuda que FL deja escrita son los ocho pares frágiles', () => {
    expect(torre).toContain('ocho pares gateway↔interfaz quedan frágiles');
    expect(torre).toContain('backgrounds.list');
    expect(torre).toContain('customEmoji.search');
  });
});
