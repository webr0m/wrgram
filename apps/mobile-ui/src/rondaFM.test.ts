import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Ronda FM: tres brazos más respondían la forma de TDLib, no la de la pantalla.
 *
 * **Qué pasaba.** `apps/api/src/telegram/web-operations.ts:2679-2682` mandaba el `return result` pelado de
 * `checkPremiumGiftCode` y `PremiumPanels.tsx:110` lee `duration(info)`, que es `info.monthCount>0?…:${info.dayCount} días`:
 * con las claves en `snake_case` salía «undefined de Telegram Premium», la marca `used` se quedaba en falsa y un código
 * ya canjeado se ofrecía otra vez. `:2687-2690` devolvía `{ _: 'premiumGiftPaymentOptions', options: […] }` crudo:
 * `options?.notice` (`:117`) no existía y cada paquete pintaba vacío en `:121-124`. `:3300-3304` devolvía
 * `(result.stickers ?? []).map(s=>s)`, un arreglo de `Sticker` de TDLib, mientras `App.tsx:1329` declara
 * `{id,emoji,media}`: la fila salía sin nombre y sin media, y al pulsarla no había `id` que mandar a `emojiStatus.set`.
 * Los tres eran **frágiles**, no rotos: ninguno lanza durante el render, que es justo la palabra que usó la FK.
 * Añadido a eso, el brazo del código cribaba a **128** (`text(params.code, 128)`) cuando el puente criba a **2048**
 * (`BridgePolicy.java:61` con `NativeBridge.java:4437`) y el campo de la pantalla permite pegar los 2048
 * (`PremiumPanels.tsx:107`), así que un enlace largo se rechazaba aquí y en Android se canjea. El brazo de canje
 * (`:2684`) comparte la criba desde este lote, porque `NativeBridge.java:4442` la escribe igual que la de `:4437` y no
 * puede quedar un código que se comprueba pero no se aplica.
 *
 * **Por qué no se veía.** El andamio de `preview.ts` no tiene brazo para ninguno de los tres métodos —**0**
 * ocurrencias de `customEmoji.search`, **0** de `premium.gift`—, así que en desarrollo la pestaña de Regalos usa su
 * propio `catch` de `:87` y `:93` y dice «Telegram no reconoció ese código.», que es una respuesta plausible; y el
 * buscador de emojis simplemente mostraba filas sin etiqueta, que parece que Telegram no tiene ese emoji.
 * `premium.test.ts` mide el enrutado (`:12`, `:13`) y las frases del panel, nunca qué vuelve, y ninguno de los tres
 * brazos tenía prueba en el gateway: **cero** ocurrencias de `premium.gift.options` en `web-operations.test.ts`
 * antes de esta ronda.
 *
 * **Qué se copia.** `NativeBridge.java:4431` para la búsqueda: `BridgePolicy.text(p,"query",64)` recortado y
 * `.trim()`, la orden con `48` dentro, la fila `object("id",Long.toString(id),"emoji",…)` y `media` **solo** si
 * `dto.sticker` la da, con el `if(id<=0)continue` que cae por `customEmojiId:4992-4995`. `:4436` para el plan:
 * `{options,notice}` con las cinco claves de `StarsPolicy.premiumGiftOption:428-431`, los `option!=null` saltados y
 * el aviso de `StarsPolicy.java:14`. `:4437-4441` para el código: `StarsPolicy.giftCode:452-463` **antes** de
 * preguntar, el creador resuelto (`GetUser` para persona, `TdSession.senderName:1315` para canal, «Telegram» para lo
 * demás, nada si el `GetUser` falla) y la fila de `giftCodeInfo:442-449`, con `creator` recortado a ciento ochenta y
 * `giveawayMessageId` solo en sorteo.
 *
 * **Lo que no cambia.** Ninguna llamada nueva a Telegram: los tres verbos ya se mandaban y el `getUser` del creador
 * sale por `userOf`, la lectura de sesión de siempre (`:823-828`). El portón sigue en **807** llamadas en **41**
 * archivos. Los tres brazos mantienen su renglón exacto y las cuatro proyecciones nuevas se escribieron por debajo de
 * la última aguja citada: `forumChat`, `premiumStateDto` y `premiumStickersDto` no se movieron. `contract.ts` no se
 * toca: las formas que declara (`:106`, `:107`, `:108`) son las que ahora salen.
 */

const texto = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const bytes = (path: string) => readFileSync(new URL(path, import.meta.url)).length;
const veces = (fuente: string, aguja: string) => fuente.split(aguja).length - 1;
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const apiDir = '../../api/src/telegram/';

const puente = texto(`${javaDir}NativeBridge.java`).split('\n');
const politica = texto(`${javaDir}StarsPolicy.java`).split('\n');
const cribas = texto(`${javaDir}BridgePolicy.java`).split('\n');
const sesion = texto(`${javaDir}TdSession.java`).split('\n');
const operaciones = texto(`${apiDir}web-operations.ts`).split('\n');
const pruebaOperaciones = texto(`${apiDir}web-operations.test.ts`).split('\n');
const estrellas = texto(`${apiDir}web-stars.ts`).split('\n');
const pantalla = texto('./PremiumPanels.tsx').split('\n');
const contrato = texto('./contract.ts').split('\n');
const aplicacion = texto('./App.tsx');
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

/** Las cinco claves de `contract.ts:106`, las que arma `StarsPolicy.premiumGiftOption:428-431`. */
const PLAN_REGALO = ['currency', 'amount', 'starCount', 'monthCount', 'discountPercentage'];
/** Las siete de siempre de `contract.ts:108`, sin las dos opcionales. */
const CODIGO = ['creationDate', 'fromGiveaway', 'monthCount', 'dayCount', 'useDate', 'used', 'userId'];

describe('el puente: la criba, el creador y las filas de búsqueda', () => {
  it('la búsqueda recorta sesenta y cuatro, pide cuarenta y ocho y arma `{id,emoji,media}`', () => {
    expect(puente.length - 1, 'NativeBridge.java cambió de renglón').toBe(5613);
    linea(puente, 4432, 'String query=BridgePolicy.text(p,"query",64).trim();');
    linea(puente, 4432, 'new TdApi.SearchStickers(new TdApi.StickerTypeCustomEmoji(),"",query,new String[0],0,48)');
    linea(puente, 4432, 'long id=customEmojiId(sticker);if(id<=0)continue;');
    linea(puente, 4432, 'JSONObject item=object("id",Long.toString(id),"emoji",sticker.emoji==null?"":sticker.emoji);');
    linea(puente, 4432, 'JSONObject media=dto.sticker(sticker);if(media!=null)item.put("media",media);');
    linea(puente, 4994, 'return sticker!=null&&sticker.fullType instanceof TdApi.StickerFullTypeCustomEmoji');
    linea(puente, 4995, '?((TdApi.StickerFullTypeCustomEmoji)sticker.fullType).customEmojiId:0;');
  });

  it('el plan de regalo sale abrazado con su aviso y sus nulos saltados', () => {
    linea(puente, 4437, 'perform(new TdApi.GetPremiumGiftPaymentOptions(),a,value->{try{JSONArray items=new JSONArray();');
    linea(puente, 4437, 'if(option!=null)items.put(StarsPolicy.premiumGiftOption(option));');
    linea(puente, 4437, 'a.ok(object("options",items,"notice",StarsPolicy.STORE_PURCHASE_UNAVAILABLE))');
    expect(politica.length - 1, 'StarsPolicy.java cambió de renglón').toBe(469);
    linea(politica, 428, 'static JSONObject premiumGiftOption(TdApi.PremiumGiftPaymentOption value)throws Exception{');
    linea(politica, 429, 'return new JSONObject().put("currency",value.currency==null?"":value.currency).put("amount",value.amount)');
    linea(politica, 430, '.put("starCount",value.starCount).put("monthCount",value.monthCount).put("discountPercentage",value.discountPercentage);');
    linea(politica, 14, 'static final String STORE_PURCHASE_UNAVAILABLE="WRGram se distribuye por Google Play');
  });

  it('el código se criba antes de preguntar y el creador lo resuelve el puente', () => {
    linea(puente, 4438, 'String code=StarsPolicy.giftCode(BridgePolicy.text(p,"code",2048));perform(new TdApi.CheckPremiumGiftCode(code),a,value->{');
    linea(puente, 4439, 'if(value.creatorId instanceof TdApi.MessageSenderUser){session.perform(new TdApi.GetUser(((TdApi.MessageSenderUser)value.creatorId).userId),user->answerGiftCode(value,(user.firstName+" "+user.lastName).trim(),a),error->answerGiftCode(value,"",a));return;}');
    linea(puente, 4440, 'answerGiftCode(value,value.creatorId instanceof TdApi.MessageSenderChat?session.senderName(value.creatorId):"Telegram",a);');
    linea(puente, 4442, 'private void answerGiftCode(TdApi.PremiumGiftCodeInfo value,String creator,Answer a){try{a.ok(StarsPolicy.giftCodeInfo(value,creator));}');
    linea(cribas, 61, 'static String text(JSONObject params,String key,int maximum){Object value=params.opt(key);if(!(value instanceof String)||((String)value).length()>maximum)');
    expect(cribas.length - 1, 'BridgePolicy.java cambió de renglón').toBe(62);
    expect(sesion.length - 1, 'TdSession.java cambió de renglón').toBe(1435);
    linea(sesion, 1321, 'if (sender instanceof TdApi.MessageSenderChat) { TdApi.Chat chat = chats.get(((TdApi.MessageSenderChat) sender).chatId); return chat == null ? "Conversación" : chat.title; }');
    linea(sesion, 1322, 'return "Telegram";');
  });

  it('`giftCodeInfo` escribe siete claves y dos más solo cuando tocan', () => {
    linea(politica, 442, 'static JSONObject giftCodeInfo(TdApi.PremiumGiftCodeInfo value,String creatorName)throws Exception{');
    linea(politica, 443, 'JSONObject item=new JSONObject().put("creationDate",value.creationDate).put("fromGiveaway",value.isFromGiveaway)');
    linea(politica, 444, '.put("monthCount",value.monthCount).put("dayCount",value.dayCount).put("useDate",value.useDate)');
    linea(politica, 445, '.put("used",value.useDate>0).put("userId",String.valueOf(value.userId));');
    linea(politica, 446, 'if(creatorName!=null&&!creatorName.isEmpty())item.put("creator",NativeSnapshot.limit(creatorName,180));');
    linea(politica, 447, 'if(value.isFromGiveaway)item.put("giveawayMessageId",String.valueOf(value.giveawayMessageId));');
    linea(politica, 461, 'if(!value.matches("[A-Za-z0-9_-]{12,64}"))throw new IllegalArgumentException("El código de regalo de Premium debe tener entre 12 y 64 letras, números, guiones o guiones bajos.");');
  });
});

describe('el gateway: los tres brazos delegan y las proyecciones cierran el archivo', () => {
  it('los brazos mantienen su renglón exacto', () => {
    linea(operaciones, 2693, "case 'premium.gift.check': {");
    linea(operaciones, 2695, 'return await premiumGiftCheckDto(context, params);');
    linea(operaciones, 2683, '}');
    linea(operaciones, 2701, "case 'premium.gift.options': {");
    linea(operaciones, 2703, 'return await premiumGiftOptionsDto(context);');
    linea(operaciones, 2690, '}');
    linea(operaciones, 3324, "case 'customEmoji.search': {");
    linea(operaciones, 3326, "const result = await invoke({ _: 'searchStickers', sticker_type: { _: 'stickerTypeCustomEmoji' }, emojis: '', query: text(params.query, 64, true).trim(), input_language_codes: [], offset: 0, limit: 48 });");
    linea(operaciones, 3327, 'return customEmojiSearchDto(context, result);');
    linea(operaciones, 3310, '}');
    expect(veces(operaciones.join('\n'), 'return await premiumGiftCheckDto(context, params);'), 'una sola llamada').toBe(1);
    expect(veces(operaciones.join('\n'), 'return customEmojiSearchDto(context, result);'), 'una sola llamada').toBe(1);
    expect(veces(operaciones.join('\n'), "case 'premium."), 'los brazos de Premium son siete').toBe(7);
    expect(veces(operaciones.join('\n'), "case 'customEmoji."), 'los de emoji personalizado son dos').toBe(2);
  });

  it('`customEmojiSearchDto`: la fila sale con su id de texto y la media registrada', () => {
    linea(operaciones, 5333, 'function customEmojiSearchDto(context: WebOperationContext, result: TdValue): TdValue[] {');
    linea(operaciones, 5335, 'const full = sticker?.full_type;');
    linea(operaciones, 5336, "const id = full?._ === 'stickerFullTypeCustomEmoji' ? String(full.custom_emoji_id ?? '0') : '0';");
    linea(operaciones, 5337, 'if (id === \'0\') return [];');
    linea(operaciones, 5338, "const row: TdValue = { id, emoji: String(sticker.emoji ?? '') };");
    linea(operaciones, 5340, 'if (media) row.media = media;');
    linea(operaciones, 5343, 'context.publishImages?.(items.map((row: TdValue) => row.media as WebMedia | undefined));');
    linea(operaciones, 5323, '}');
    expect(tramo(operaciones, 5328, 5340).split('\n').length).toBe(13);
  });

  it('las dos proyecciones del regalo viven por debajo de las de la FL', () => {
    linea(operaciones, 5353, 'async function premiumGiftOptionsDto(context: WebOperationContext): Promise<TdValue> {');
    linea(operaciones, 5355, 'const items = (Array.isArray(result.options) ? result.options : []).filter((option: TdValue) => option).map(premiumGiftOptionDto);');
    linea(operaciones, 5356, 'return { options: items, notice: STORE_PURCHASE_UNAVAILABLE };');
    linea(operaciones, 5367, 'async function premiumGiftCheckDto(context: WebOperationContext, params: TdValue): Promise<TdValue> {');
    linea(operaciones, 5368, "const result = await context.invoke({ _: 'checkPremiumGiftCode', code: starGiftCode(text(params.code, 2048, true)) });");
    linea(operaciones, 5369, 'return premiumGiftCodeDto(result, await giftCodeCreator(context, result.creator_id));');
    linea(operaciones, 5372, 'async function giftCodeCreator(context: WebOperationContext, sender: TdValue): Promise<string> {');
    linea(operaciones, 5356, "return user ? `${String(user.first_name ?? '')} ${String(user.last_name ?? '')}`.trim() : '';");
    linea(operaciones, 5377, "if (sender?._ === 'messageSenderChat') return String((await context.chatOf?.(String(sender.chat_id ?? '')))?.title ?? 'Conversación');");
    linea(operaciones, 5357, '}');
    expect(tramo(operaciones, 5353, 5360).split('\n').length).toBe(8);
  });

  it('la criba y las filas del regalo viven en `web-stars.ts`, junto a las de Stars', () => {
    linea(estrellas, 29, "export const STAR_BAD_GIFT_CODE = 'El código de regalo de Premium debe tener entre 12 y 64 letras, números, guiones o guiones bajos.';   // `StarsPolicy.java:461`");
    linea(estrellas, 437, 'export function starGiftCode(value: unknown): string {');
    linea(estrellas, 439, "for (const prefijo of ['https://t.me/', 't.me/', 'premium/']) if (code.startsWith(prefijo)) code = code.slice(prefijo.length);");
    linea(estrellas, 444, "if (!/^[A-Za-z0-9_-]{12,64}$/.test(code)) reject(STAR_BAD_GIFT_CODE);");
    linea(estrellas, 449, 'export const premiumGiftOptionDto = (option: TdValue): TdValue => ({');
    linea(estrellas, 462, 'export function premiumGiftCodeDto(value: TdValue, creator: string): TdValue {');
    linea(estrellas, 474, 'if (creator) info.creator = starLimit(creator, 180);   // `NativeSnapshot.limit(creatorName,180)` de `:446`');
    linea(estrellas, 475, "if (fromGiveaway) info.giveawayMessageId = String(value.giveaway_message_id ?? '');");
    linea(estrellas, 477, '}');
  });

  it('pesa lo medido y las agujas de la FK y de la FL siguen en su renglón', () => {
    expect(operaciones.length - 1).toBe(5542); // FM: las cuatro proyecciones de la búsqueda y del regalo cierran el archivo. La FO baja los dos brazos del estado emoji y de la comunidad por debajo de `giftCodeCreator`: 82 renglones y 5.260 bytes. FP: los dos brazos caben en los renglones que ya ocupaban y sus dos ayudantes bajan de `communityStatsDto`: 46 renglones y 3.919 bytes. FQ: el canje pregunta dentro de la ficha y su brazo baja dieciocho renglones nuevos (1.696 bytes) por debajo de la última aguja citada.
    expect(bytes(`${apiDir}web-operations.ts`)).toBe(374001); // FM: lo mismo en bytes. La FN delega los dos brazos de alcances en `web-scopes.ts`: 239 bytes más y ni un renglón movido. La FO baja los dos brazos del estado emoji y de la comunidad por debajo de `giftCodeCreator`: 82 renglones y 5.260 bytes. FP: lo mismo en bytes. FQ: el canje pregunta dentro de la ficha y su brazo baja dieciocho renglones nuevos (1.696 bytes) por debajo de la última aguja citada.FT: el trabajo ajeno de transferencias escribe 240 bytes encima del despacho sin abrir renglón.
    expect(estrellas.length - 1).toBe(478); // FM: la criba del código y sus dos filas cierran `web-stars.ts`
    expect(bytes(`${apiDir}web-stars.ts`)).toBe(27_278); // FM: lo mismo en bytes
    linea(operaciones, 5269, 'async function forumChat(context: WebOperationContext, params: TdValue): Promise<string> {');
    linea(operaciones, 5287, 'async function premiumStateDto(context: WebOperationContext): Promise<TdValue> {');
    linea(operaciones, 5315, 'async function premiumStickersDto(context: WebOperationContext): Promise<TdValue> {');
    linea(operaciones, 5304, '}');
    linea(operaciones, 2654, 'const target = await forumChat(context, params)'); // FK: la aguja del brazo es su delegación, no la etiqueta del `case`.
    linea(operaciones, 2905, "case 'forum.open': {");
    linea(operaciones, 3213, "case 'message.edit.media': {");
  });

  it('lo que arma es la fila del contrato compartido, ni una llave más', () => {
    const plan = tramo(estrellas, 449, 455);
    const escritas = [...new Set([...plan.matchAll(/^\s*([a-zA-Z_]+):/gm)].map(match => match[1]))];
    expect(escritas.sort(), 'las cinco del plan de regalo').toEqual([...PLAN_REGALO].sort());
    const cuerpo = tramo(estrellas, 465, 473);
    const delCodigo = [...new Set([...cuerpo.matchAll(/^\s*([a-zA-Z_]+)[:,]/gm)].map(match => match[1]))];
    expect(delCodigo.sort(), 'las siete de siempre').toEqual([...CODIGO].sort());
    expect(delCodigo.filter((clave) => clave.includes('_')), 'las siete salen en camelCase: el guion bajo es solo de lectura').toEqual([]);
    expect(veces(tramo(operaciones, 5328, 5340), 'stickers'), 'la lista de TDLib se lee dos veces y no se escribe').toBe(2);
  });
});

describe('la pantalla: las claves que lee son las que ahora llegan', () => {
  it('el contrato dice cinco para el plan, las dos del envoltorio y nueve para el código', () => {
    expect(contrato.length - 1, 'contract.ts cambió de renglón').toBe(256);
    linea(contrato, 106, 'export interface PremiumGiftOption {currency:string;amount:number;starCount:number;monthCount:number;discountPercentage:number}');
    linea(contrato, 107, 'export interface PremiumGiftOptions {options:PremiumGiftOption[];notice:string}');
    linea(contrato, 108, 'export interface PremiumGiftCode {creationDate:number;fromGiveaway:boolean;monthCount:number;dayCount:number;useDate:number;used:boolean;userId:string;');
    expect(veces(contrato.join('\n'), 'export interface PremiumGiftOption'), 'una sola declaración del plan').toBe(2);
    expect(veces(contrato.join('\n'), 'export interface PremiumGiftCode'), 'una sola declaración del código').toBe(1);
  });

  it('el panel pide `used`, `creator`, `notice` y los cinco números del paquete', () => {
    expect(pantalla.length - 1, 'PremiumPanels.tsx cambió de renglón').toBe(161);
    linea(pantalla, 87, "setOptions(await request<PremiumGiftOptions>('premium.gift.options'))");
    linea(pantalla, 92, "setInfo(await request<PremiumGiftCode>('premium.gift.check',{code:raw}));");
    linea(pantalla, 97, 'if(!info||info.used||working)return;');
    linea(pantalla, 107, 'maxLength={2048}');
    linea(pantalla, 110, '<strong>{duration(info)} de Telegram Premium</strong>');
    linea(pantalla, 111, '{info.creator?`Regalo de ${info.creator}`');
    linea(pantalla, 111, "{info.fromGiveaway?' · Sorteo de un canal':''}");
    linea(pantalla, 117, '<Notice text={options?.notice}/>');
    linea(pantalla, 118, '{options&&options.options.length>0&&<>');
    linea(pantalla, 123, '<small>{starCount(option.starCount)} Stars</small>');
    expect(veces(pantalla.join('\n'), 'info.'), 'la ficha del código se lee doce veces, siempre por sus claves de pantalla').toBe(12);
  });

  it('el buscador de la pantalla declara la fila de tres claves, sin tocar App.tsx', () => {
    // La numeración de `App.tsx` la mueve cada ronda de diseño —esta va por la suya—, así que la aguja es de contenido, no de renglón.
    expect(aplicacion).toContain("const value=await run<{id:string;emoji:string;media?:Media}[]>('customEmoji.search',{query:query.trim()})");
    expect(veces(aplicacion, "'customEmoji.search'"), 'una sola llamada a la búsqueda').toBe(1);
  });
});

describe('el andamio y su prueba: por qué esto no se vio nunca en desarrollo', () => {
  it('`preview.ts` no tiene brazo para ninguno de los tres métodos', () => {
    expect(veces(andamio, "'customEmoji.search'"), 'el andamio no finge la búsqueda').toBe(0);
    expect(veces(andamio, "'premium.gift.options'"), 'ni el plan de regalo').toBe(0);
    expect(veces(andamio, "'premium.gift.check'"), 'ni la comprobación del código').toBe(0);
    expect(andamio).toContain("if (method === 'forum.topics') return params.page ?"); // la FJ: el andamio sí fingía la lista del foro
  });

  it('`premium.test.ts` mide el enrutado y la frase del panel, nunca la forma', () => {
    expect(registro.length - 1, 'premium.test.ts cambió de renglón').toBe(201); // FZ: el premium.test.ts gana el renglón del import del ayudante.
    linea(registro, 13, "const METHODS = ['premium.state', 'premium.features', 'premium.limit', 'premium.stickers',"); // FZ: el import del ayudante sube el registro un renglón.
    linea(registro, 14, "const READ_ONLY = ['premium.state', 'premium.features', 'premium.limit', 'premium.stickers',");
    expect(tramo(registro, 13, 14)).toContain("'premium.gift.options'");
    expect(tramo(registro, 13, 14)).toContain("'premium.gift.check'");
  });
});

describe('la prueba del gateway: forma, criba y creador', () => {
  it('`web-operations.test.ts` cubre los cuatro brazos en siete pruebas', () => {
    expect(pruebaOperaciones.length - 1).toBe(5497); // FM: los siete casos de la búsqueda y del regalo, por debajo del bloque de la FL. La FN escribe nueve pruebas de la pareja por debajo del bloque de la FM. La FO escribe nueve pruebas de la pareja por debajo del bloque de la FN: 142 renglones y 14.132 bytes. FP: la FP añade su bloque de nueve casos: 125 renglones; FP: la FP une su import en el renglón de arriba y baja un renglón. FQ: las cuatro pruebas del canje, por debajo del bloque de la FP: 30 renglones y 2.273 bytes.
    expect(bytes(`${apiDir}web-operations.test.ts`)).toBe(402663); // FM: lo mismo en bytes. La FN escribe nueve pruebas de la pareja por debajo del bloque de la FM. La FO escribe nueve pruebas de la pareja por debajo del bloque de la FN: 142 renglones y 14.132 bytes. FP: lo mismo en bytes: 12.213. FQ: las cuatro pruebas del canje, por debajo del bloque de la FP: 30 renglones y 2.273 bytes.FT: el trabajo ajeno añade dos bytes a la prueba del despacho.
    linea(pruebaOperaciones, 4930, "describe('la búsqueda de emojis y el plan de regalo salen con la forma de la pantalla', () => {");
    expect(tramo(pruebaOperaciones, 4930, 5_049)).toContain("expect(sent(leer, 'getPremiumGiftPaymentOptions'), 'la orden del puente no lleva parámetros').toEqual({ _: 'getPremiumGiftPaymentOptions' });");
    expect(tramo(pruebaOperaciones, 4930, 5_049)).toContain("expect(sent(limpiar, 'checkPremiumGiftCode'), 'la criba quita el enlace y deja las doce y más letras').toEqual({ _: 'checkPremiumGiftCode', code: 'AAAA-BBBB_CCCC' });");
    expect(tramo(pruebaOperaciones, 4930, 5_049)).toContain("expect(veces(malo, 'checkPremiumGiftCode'), 'ningún código dudoso llega a Telegram').toBe(0);");
    expect(tramo(pruebaOperaciones, 4930, 5_049)).toContain("expect(value.map((row: Record<string, any>) => row.id), 'el `id` es texto, como `Long.toString` del puente').toEqual(['106455274147020814', '12345678901234567']);");
    expect(tramo(pruebaOperaciones, 4930, 5_049)).toContain("expect(Object.keys(value), 'el `answerGiftCode(value,\"\",…)` del puente no deja clave vacía').toEqual(['creationDate', 'fromGiveaway', 'monthCount', 'dayCount', 'useDate', 'used', 'userId']);");
    expect(tramo(pruebaOperaciones, 4930, 5_049)).toContain("expect(sent(aplicar, 'applyPremiumGiftCode')");
  });

  it('los bloques de la FK y de la FL no se movieron', () => {
    linea(pruebaOperaciones, 4818, "describe('la guarda del foro es la del puente', () => {");
    linea(pruebaOperaciones, 4856, "describe('los dos brazos de Premium salen con la forma que pinta la pantalla', () => {");
    expect(veces(pruebaOperaciones.join('\n'), "'premium.gift.options'"), 'el brazo se prueba en sus dos casos').toBe(2);
    expect(veces(pruebaOperaciones.join('\n'), "'customEmoji.search'"), 'la búsqueda, en tres').toBe(3);
    expect(veces(pruebaOperaciones.join('\n'), "'premium.gift.check'"), 'la comprobación, en nueve').toBe(9);
    expect(veces(pruebaOperaciones.join('\n'), "'premium.gift.apply'"), 'el canje, en los dos casos de la criba y los cuatro de la pregunta').toBe(6); // FQ: su bloque añade cuatro llamadas al mismo brazo, todas con `accountId`.
  });
});

describe('el portón y las fichas', () => {
  it('la cuenta de Telegram no se movió: FM no añade ninguna llamada', () => {
    for (const archivo of ['rondaIV.test.ts', 'rondaV.test.ts', 'rondaVI.test.ts']) {
      expect(texto(`${apiDir}${archivo}`), `${archivo} dejó de contar la guarda`).toContain('840 llamadas en 44 archivos (467 tipos, 287 verbos de 1076)'); // La FN sube el cotejo con los tres alcances y los sonidos. La FO sube el cotejo con las dos lecturas nuevas del estado emoji, su segunda `getCustomEmojiStickers` y los dos tipos que traen. FP: el cotejo sube a 822 llamadas en 43 archivos: cuatro del espejo, dos del brazo, y se cae la `setChatBackground`.
    }
    expect(texto('./rondaII.test.ts'), 'la suma del árbol').toContain("'llamadas `_:` del árbol').toBe(840)"); // La FN sube el cotejo con los tres alcances y los sonidos. La FO sube el cotejo con las dos lecturas nuevas del estado emoji, su segunda `getCustomEmojiStickers` y los dos tipos que traen. FP: la FP suma las seis llamadas del espejo y del brazo y resta la del chat.
    expect(texto('./rondaII.test.ts'), 'web-stars no estrena ninguna llamada').toContain("['apps/api/src/telegram/web-stars.ts', 4]");
    expect(texto('./rondaHH.test.ts'), 'la marca de recorte sigue contando siete').toContain("['operaciones', 7]");
  });

  it('la ficha de la ronda existe y la torre cede el turno', () => {
    expect(validacion).toContain('### Ronda FM web · la búsqueda de emojis y el plan de regalo salen con forma · 30 de noviembre de 2026');
    const ejecutado = validacion.split('## Ejecutado')[1]!.split('\n## ')[0]!;
    expect(ejecutado).toContain('(ronda FM)');
    expect(torre).toContain('(ronda FM)');
    expect(torre.indexOf('Antes de FN, el bloque más reciente baja al gateway la forma de la búsqueda de emojis y del regalo (ronda FM)')).toBeLessThan(torre.indexOf('Antes de FM, el bloque más reciente baja al gateway las dos proyecciones de Premium (ronda FL)')); // FN: la FM cede el turno y su aguja se re-ancla a la frase nueva, como hizo con la de la FL.
    expect(torre).toContain('Antes de FM, el bloque más reciente baja al gateway las dos proyecciones de Premium (ronda FL)');
  });

  it('la deuda que FM deja escrita son los cinco pares frágiles que quedan', () => {
    const parrafo = torre.split('\n').find(fila => fila.startsWith('Antes de FN, el bloque más reciente baja al gateway la forma de la búsqueda de emojis y del regalo (ronda FM)')); // FN: el párrafo gana su prefijo y la aguja lo busca por él; la deuda que nombra es la que FM escribió.
    expect(parrafo, 'el párrafo nuevo de la torre').toBeTruthy();
    for (const par of ['backgrounds.list', 'notify.scopes', 'groups.stats', 'premium.gift.apply', 'emojiStatus.options']) {
      expect(parrafo!, `la deuda de ${par} sigue nombrada`).toContain(par);
    }
    expect(veces(parrafo!, 'siguen frágiles** —'), 'cinco, no ocho').toBe(1);
    expect(torre).toContain('ocho pares gateway↔interfaz quedan frágiles'); // FL: la frase histórica de su párrafo sigue en su sitio
  });
});
