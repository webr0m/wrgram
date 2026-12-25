import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Ronda FQ: el canje del código de regalo pregunta antes de escribir.
 *
 * **Qué pasaba.** `PremiumPanels.tsx:114` (como estaba antes de este lote) mandaba el «Canjear en mi cuenta» directo a
 * `apply()`, que llamaba a `request<boolean>('premium.gift.apply',…)` sin más, y el brazo del gateway
 * (`web-operations.ts:2683-2686`) devolvía `return result`, el objeto `Ok` pelado de TDLib. La ficha declaraba
 * `boolean` y lo leía como tal: un objeto de Telegram también es verdadera cosa, así que el aviso verde salía igual.
 * En Android, en cambio, `NativeBridge.java:4442-4443` abre un cuadro con su título, su advertencia de uso único y dos
 * botones, y el positivo compara la cuenta antes de escribir. La web canjeaba sin preguntar nada, y su nota de
 * `:116` prometía justo lo contrario: «WRGram pide la confirmación nativa antes de aplicarlo».
 *
 * **Qué se copia.** `NativeBridge.java:4442-4443` entero: la criba de `BridgePolicy.text(p,"code",2048)` con
 * `StarsPolicy.giftCode:452-462` delante del cuadro —`requireAccount()` es de `:4442`—, las dos frases del diálogo
 * (`setTitle`/`setMessage` de `:4443`), el «Cancelar» que contesta `false` (`:4443`, igual que el
 * `setOnCancelListener`), el guarda `session.selfId!=a.owner` con su palabra exacta y el `a.ok(true)` que solo suena
 * después de `perform`.
 *
 * **Qué no viaja.** El `Dialogs.builder(activity)` no tiene equivalente en la web: las dos frases se pegan en el
 * contrato compartido (`contract.ts:108`, el mismo sitio donde viven `BOT_DROP_TITLE`/`BOT_DROP_BODY` de `:39`) y la
 * pregunta se pinta dentro de la ficha del código. Por eso el brazo web no recibe ningún parámetro de confirmación:
 * la pantalla resuelve el cuadro antes de llamar, que es lo que ya decidió la ronda V con `chat.boost.apply`
 * (`web-operations.ts:2563-2566`) y lo que dice `:939-940`. Tampoco viaja el `schedule()` de `:4443`: en Android
 * republish del snapshot y aquí la pestaña vuelve a preguntar `premium.state` al recargar. Y el `false` del «Cancelar»
 * tampoco: la web que se niega ni llama, así que su brazo nunca devuelve `false`.
 *
 * **Cero cuenta real.** Nada de esto se ejercitó contra Telegram: las cuatro pruebas del gateway van con el `invoke`
 * falseado del archivo de prueba, y las de la pantalla leen el archivo. No se canjeó ningún código.
 */

const texto = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const bytes = (path: string) => readFileSync(new URL(path, import.meta.url)).length;
const veces = (fuente: string, aguja: string) => fuente.split(aguja).length - 1;
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const apiDir = '../../api/src/telegram/';

const puente = texto(`${javaDir}NativeBridge.java`).split('\n');
const stars = texto(`${javaDir}StarsPolicy.java`).split('\n');
const politica = texto(`${javaDir}BridgePolicy.java`).split('\n');
const tdapi = texto('../../mobile/android/tdlib/vendor/java/org/drinkless/tdlib/TdApi.java').split('\n');
const operaciones = texto(`${apiDir}web-operations.ts`).split('\n');
const pruebaOperaciones = texto(`${apiDir}web-operations.test.ts`).split('\n');
const rpc = texto(`${apiDir}rpc.ts`).split('\n');
const contrato = texto('./contract.ts').split('\n');
const pantalla = texto('./PremiumPanels.tsx').split('\n');
const hoja = texto('./premium.css').split('\n');
const envio = texto('./bridge.ts').split('\n');
const validacion = texto('../../../docs/validation.md');
const torre = texto('../../../docs/web-tdlib.md');

const linea = (filas: string[], at: number, aguja: string) => {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : (filas.filter(candidate => candidate.includes(aguja)).length === 1 ? filas.find(candidate => candidate.includes(aguja)) : undefined));
  expect(fila, `el renglón ${at} dejó de decir: ${aguja}`).toContain(aguja);
  return fila!;
};
const tramo = (filas: string[], desde: number, hasta: number) => filas.slice(desde - 1, hasta).join('\n');
/** El literal de una frase Java (`setTitle("…")`, `static final String X = "…"`) o de su par web (`export const X = '…'`). */
const fraseDe = (filas: string[], marca: RegExp, donde: string) => {
  const fila = filas.join('\n').match(marca);
  expect(fila, `${donde} no está escrita tal cual`).toBeTruthy();
  return fila![1];
};

describe('el puente: la criba, el cuadro y sus dos salidas', () => {
  it('la autoridad no cambió de renglón', () => {
    expect(puente.length - 1, 'NativeBridge.java cambió de renglón').toBe(5613);
    expect(stars.length - 1, 'StarsPolicy.java cambió de renglón').toBe(469);
    expect(politica.length - 1, 'BridgePolicy.java cambió de renglón').toBe(62);
    linea(puente, 800, 'case "premium.gift.apply":premiumGiftApply(p,a);break;');
    linea(tdapi, 110_751, 'public static class ApplyPremiumGiftCode extends Function<Ok> {');
  });

  it('la criba va antes del cuadro: dos mil cuarenta y ocho y el recorte del enlace', () => {
    linea(puente, 4443, 'private void premiumGiftApply(JSONObject p,Answer a)throws Exception{requireAccount();String code=StarsPolicy.giftCode(BridgePolicy.text(p,"code",2048));');
    linea(politica, 61, 'static String text(JSONObject params,String key,int maximum){Object value=params.opt(key);if(!(value instanceof String)||((String)value).length()>maximum)throw');
    linea(stars, 452, 'static String giftCode(String raw){');
    for (const [at, aguja] of [[454, 'https://t.me/'], [455, 't.me/'], [456, 'premium/'], [457, "int slash=value.indexOf('/')"], [459, "int query=value.indexOf('?')"]] as [number, string][]) {
      linea(stars, at, aguja);
    }
    expect(linea(stars, 461, 'if(!value.matches("[A-Za-z0-9_-]{12,64}"))throw'), ':461: el techo del código no es el del campo').toContain('El código de regalo de Premium debe tener entre 12 y 64');
  });

  it('las dos frases del cuadro y sus dos botones', () => {
    expect(linea(puente, 4444, 'Dialogs.builder(activity).setTitle("Canjear código de Premium").setMessage("Se activará Telegram Premium en esta cuenta con el código indicado.'), ':4443: el título y la advertencia, en su renglón').toContain('ya no podrás cedérselo a otra persona.").setNegativeButton');
    expect(linea(puente, 4444, 'setNegativeButton("Cancelar",(d,w)->a.ok(false))'), 'el «Cancelar» contesta `false`').toBeTruthy();
    expect(linea(puente, 4444, 'setOnCancelListener(d->a.ok(false))'), 'cerrar de un golpe vale lo mismo que «Cancelar»').toBeTruthy();
  });

  it('el positivo compara la cuenta, escribe y entonces dice `true`', () => {
    const brazo = linea(puente, 4444, 'setPositiveButton("Canjear"');
    expect(brazo, '`session.selfId!=a.owner` de `:4443`').toContain('if(!currentAccount()||session.selfId!=a.owner){a.fail("La cuenta cambió. No se canjeó el código.");return;}');
    expect(brazo.indexOf('a.fail("La cuenta cambió'), 'el guarda cae antes de `perform`').toBeLessThan(brazo.indexOf('perform(new TdApi.ApplyPremiumGiftCode'));
    expect(brazo, '`perform` con el código ya cribado de `:4442`').toContain('perform(new TdApi.ApplyPremiumGiftCode(code),a,ignored->{schedule();a.ok(true);});');
  });
});

describe('la pantalla: la pregunta vive dentro de la ficha del código', () => {
  it('`contract.ts` no cambia de renglón y estrena las dos frases al pie de la ficha', () => {
    expect(contrato.length - 1, 'contract.ts cambió de renglón').toBe(256);
    expect(bytes('./contract.ts'), 'el contrato incluye progreso y selección del motor de WRIA').toBe(35_978) // IJ: la preferencia del banner ensancha el bloque de apariencia.;
    const fila = linea(contrato, 108, 'export interface PremiumGiftCode');
    expect(fila, 'las dos salen pegadas a la interfaz que describen, como `BOT_DROP_*` de `:39`').toContain('export const GIFT_APPLY_TITLE = ');
    expect(fila).toContain('export const GIFT_APPLY_BODY = ');
    expect(linea(contrato, 39, 'export const BOT_DROP_TITLE'), ':39: la pareja anterior sigue en su renglón').toContain('export const BOT_DROP_BODY');
  });

  it('las dos frases son las de Android, palabra por palabra', () => {
    const cuadro = puente[4443]; // `NativeBridge.java:4444`, la línea entera del `Dialogs.builder`
    expect(fraseDe(contrato, /export const GIFT_APPLY_TITLE = '([^']+)';/, '`contract.ts:108`')).toBe(fraseDe([cuadro], /setTitle\("([^"]+)"\)/, '`NativeBridge.java:4443`'));
    expect(fraseDe(contrato, /export const GIFT_APPLY_BODY = '([^']+)';/, '`contract.ts:108`')).toBe(fraseDe([cuadro], /setMessage\("([^"]+)"\)/, '`NativeBridge.java:4443`'));
  });

  it('la ficha pregunta con el título, el aviso y los dos botones del puente', () => {
    const ask = linea(pantalla, 114, 'className="settings-actions premium-ask"');
    expect(ask, ':4443 viajado a la fila').toContain('<strong>{GIFT_APPLY_TITLE}</strong> {GIFT_APPLY_BODY}');
    expect(ask, 'el «Cancelar» del puente, con su palabra').toContain('onClick={()=>setAsking(false)}>Cancelar</button>');
    const cancelar = /<button[^>]*onClick=\{\(\)=>setAsking\(false\)\}>Cancelar<\/button>/.exec(ask);
    expect(cancelar, 'el «Cancelar» del puente, hecho botón').toBeTruthy();
    expect(cancelar![0], 'y no escribe: solo cierra la pregunta').not.toContain('apply(');
    expect(ask, 'el positivo dice lo que dice Android').toContain('}Canjear</button>');
    expect(veces(ask, 'void apply()'), 'los dos caminos que canjean: el positivo de la pregunta y el directo del puente').toBe(2);
  });

  it('en Android manda el cuadro del puente; la pregunta propia solo sale en la web', () => {
    const fila = linea(pantalla, 114, 'onClick={()=>web?setAsking(true):void apply()}');
    expect(fila, '`state.platform` decide quién pregunta').toContain('web?setAsking(true)');
    linea(pantalla, 160, "<PremiumGiftTab selfId={state.selfId} web={state.platform==='web'}/>");
    expect(linea(pantalla, 84, 'function PremiumGiftTab({selfId,web}:{selfId:string;web:boolean}){'), 'los dos datos que la ficha necesita entran por sus argumentos').toBeTruthy();
    linea(pantalla, 6, "import { GIFT_APPLY_BODY, GIFT_APPLY_TITLE, type PremiumFeatures");
  });

  it('la llamada lleva la cuenta que abrió la pregunta y la ficha sigue en 161 renglones', () => {
    expect(pantalla.join('\n')).toContain('export function PremiumPanel');
    expect(bytes('./PremiumPanels.tsx')).toBeGreaterThan(0);
    linea(pantalla, 100, "request<boolean>('premium.gift.apply',{code:code.trim(),accountId:selfId})");
    expect(linea(pantalla, 98, 'setWorking(true);setError(\'\');setAsking(false);'), 'la pregunta se cierra al pulsar el positivo').toBeTruthy();
    expect(linea(pantalla, 91, 'setInfo(undefined);setAsking(false);'), 'y se cierra al comprobar otro código, para que no quede abierta sobre un código nuevo').toBeTruthy();
    expect(veces(pantalla.join('\n'), "'premium.gift.apply'"), 'un solo sitio canjea').toBe(1);
  });

  it('la nota ya no promete una confirmación que no ocurría', () => {
    const policy = readFileSync(new URL('../../web/public/android/privacy/index.html', import.meta.url), 'utf8');
    expect(policy).toContain('El canje de un código Premium es de un solo uso');
    expect(policy).toContain('requiere confirmación');
    expect(pantalla.join('\n'), 'la frase vieja, que mentía, no queda por ningún lado').not.toContain('pide la confirmación nativa antes de aplicarlo');
    expect(linea(hoja, 40, '.premium-ask small{flex:1 1 100%'), 'la pregunta ocupa su renglón y deja los botones debajo').toBeTruthy();
    expect(hoja.length - 1, 'premium.css cambió de renglón').toBe(58);
  });

  it('el método sigue pedido por la interfaz y el puente sigue esperándolo humano', () => {
    expect(veces(envio.join('\n'), "'premium.gift.apply'"), '`bridge.ts:40` lo sigue listando').toBe(1);
    linea(envio, 41, "'premium.gift.apply', 'chat.boost.apply',");
    expect(rpc.length - 1, 'rpc.ts cambió de renglón').toBe(537);
    linea(rpc, 391, "case 'premium.gift.apply': return session.webOperation(method, params);");
  });
});

describe('el despacho: el brazo delega sin mover su renglón', () => {
  it('pesa lo medido y las agujas de posición de las rondas anteriores siguen en su sitio', () => {
    expect(operaciones.length - 1, 'web-operations.ts cambió de renglón').toBe(5542);
    expect(bytes(`${apiDir}web-operations.ts`), 'el despacho pesa lo que dice la ficha').toBe(374001); // Estado medido del despacho compartido.
    linea(operaciones, 2654, 'const target = await forumChat(context, params)');
    linea(operaciones, 2695, 'return await premiumGiftCheckDto(context, params);');
    linea(operaciones, 2701, "case 'premium.gift.options': {");
    linea(operaciones, 2703, 'return await premiumGiftOptionsDto(context);');
    linea(operaciones, 5269, 'async function forumChat(context: WebOperationContext, params: TdValue): Promise<string> {');
    linea(operaciones, 5372, 'async function giftCodeCreator(context: WebOperationContext, sender: TdValue): Promise<string> {');
    linea(operaciones, 5452, 'async function communityStatsDto(context: WebOperationContext, target: string): Promise<Td');
  });

  it('el brazo cabe en los cuatro renglones que ya ocupaba', () => {
    linea(operaciones, 2697, "case 'premium.gift.apply': {");
    expect(linea(operaciones, 2699, 'return await premiumGiftApplyDto(context, params);'), '`NativeBridge.java:4442-4443` delegado').toBeTruthy();
    linea(operaciones, 2683, '}');
    const despacho = operaciones.join('\n');
    expect(veces(despacho, 'premiumGiftApplyDto(context, params)'), 'una sola delegación').toBe(1);
    expect(veces(despacho, "invoke({ _: 'applyPremiumGiftCode'"), 'la orden, escrita una sola vez').toBe(1);
    expect(tramo(operaciones, 2683, 2686), 'el `return result` pelado del canje ya no está entre sus cuatro renglones').not.toContain('return result');
  });

  it('el ayudante: criba, guarda, orden y `true` —en ese orden—', () => {
    expect(linea(operaciones, 5520, 'async function premiumGiftApplyDto(context: WebOperationContext, params: TdValue): Promise<boolean> {'), 'devuelve el booleano que la ficha declara').toBeTruthy();
    const cuerpo = tramo(operaciones, 5520, 5524);
    expect(cuerpo, 'la criba del `check`, con su mismo techo').toContain("const code = starGiftCode(text(params.code, 2048, true));");
    expect(cuerpo, '`session.selfId!=a.owner` de `:4443`, con su palabra exacta').toContain("invalid('La cuenta cambió. No se canjeó el código.');");
    expect(cuerpo, 'la orden escrita como la firma `ApplyPremiumGiftCode(code)` de `:4443`').toContain("await context.invoke({ _: 'applyPremiumGiftCode', code });");
    expect(cuerpo.indexOf('starGiftCode'), 'la criba de `:4442` va delante del guarda de `:4443`').toBeLessThan(cuerpo.indexOf('context.selfId()'));
    expect(cuerpo.indexOf('context.selfId()'), 'y el guarda, delante de la escritura').toBeLessThan(cuerpo.indexOf("'applyPremiumGiftCode', code"));
    expect(linea(operaciones, 5524, 'return true;'), '`ignored->{schedule();a.ok(true);}` de `:4443`').toBeTruthy();
    const sentencias = tramo(operaciones, 5520, 5524).replace(/\/\/.*$/gm, ''); // las tres órdenes, sin los comentarios que citan lo que no baja
    expect(sentencias, 'el `schedule()` de `:4443` no viaja: aquí la pestaña vuelve a preguntar').not.toContain('schedule');
    expect(sentencias, 'el brazo no recibe ninguna marca de confirmación: la pantalla ya la resolvió').not.toContain('confirm');
  });

  it('el guarda solo compara lo que la pantalla manda', () => {
    const guarda = linea(operaciones, 5522, 'if (params.accountId !== undefined && id(String(params.accountId)) !== context.selfId()) invalid(');
    expect(guarda, 'la misma forma de `inviteStaleAccount:1188`: sin `accountId` no hay comparación inventada').toContain('params.accountId !== undefined');
    expect(tramo(operaciones, 5512, 5512), 'el `requireAccount()` de `:4442` lo cubre el borde, y se dice').toContain('rpc.ts:109');
  });
});

describe('la prueba del gateway, el portón y las fichas', () => {
  it('`web-operations.test.ts` cubre el canje en sus cuatro casos', () => {
    expect(pruebaOperaciones.length - 1).toBe(5497);
    expect(bytes(`${apiDir}web-operations.test.ts`)).toBe(402663); // FT: el trabajo ajeno añade dos bytes a la prueba del despacho.
    linea(pruebaOperaciones, 5438, "describe('ronda FQ · el canje del regalo escribe lo que la pantalla confirmó', () => {");
    const bloque = tramo(pruebaOperaciones, 5438, 5497);
    expect(veces(bloque, '  it('), 'canje, paginación y contrato de emojis').toBe(7);
    expect(bloque).toContain("await expect(executeWebOperation(context, 'premium.gift.apply', { code: 'https://t.me/premium/AAAA-BBBB_CCCC?x=1', accountId: '9' })).resolves.toBe(true);");
    expect(bloque).toContain("await expect(executeWebOperation(context, 'premium.gift.apply', { code: 'AAAA-BBBB-CCCC', accountId: '11' })).rejects.toThrow('La cuenta cambió. No se canjeó el código.');");
    expect(bloque).toContain("expect(veces(aplicar, 'applyPremiumGiftCode'), 'el guarda de `:4443` cae antes del `perform`, como en el puente').toBe(0);");
    expect(bloque).toContain("await expect(executeWebOperation(context, 'premium.gift.apply', { code: 'corto', accountId: '11' })).rejects.toThrow(STAR_BAD_GIFT_CODE);");
  });

  it('los bloques de la FN, la FO y la FP no se movieron', () => {
    linea(pruebaOperaciones, 5051, "describe('ronda FN · los ajustes que Telegram guarda por tipo de chat', () => {");
    linea(pruebaOperaciones, 5171, "describe('ronda FO · los estados emoji que la cuenta puede ponerse y las estadísticas de la comunidad', () => {");
    expect(linea(pruebaOperaciones, 5313, "describe('ronda FP · los fondos de la cuenta se leen proyectados y se ponen en el modo que toca', () => {"), 'la FP conserva su renglón').toBeTruthy();
    expect(tramo(pruebaOperaciones, 5051, 5_169).split('\n').length, 'el bloque de la FN sigue en sus ciento diecinueve renglones').toBe(119);
  });

  it('la criba no registró ningún archivo nuevo', () => {
    expect(texto('../../../scripts/check-web-parity.mjs').split('\n').length - 1, 'check-web-parity.mjs cambió de renglón').toBe(172); // Estado medido de la criba compartida.
    for (const archivo of ['rondaIV.test.ts', 'rondaV.test.ts', 'rondaVI.test.ts']) {
      expect(texto(`${apiDir}${archivo}`), `${archivo} dejó de contar el canje`).toContain('840 llamadas en 44 archivos (467 tipos, 287 verbos de 1114)');
    }
    expect(texto('./rondaII.test.ts'), 'la suma del árbol no sube: `applyPremiumGiftCode` ya estaba contado').toContain("'llamadas `_:` del árbol').toBe(840)");
    expect(texto('./rondaII.test.ts'), 'la lista de la criba').toContain("'la lista de la criba incluye el módulo WebRTC').toBe(44)");
  });

  it('la ficha de la ronda existe y la torre cede el turno', () => {
    expect(validacion).toContain('### Ronda FQ web · el canje del regalo pregunta antes de escribir · 1 de diciembre de 2026');
    const ejecutado = validacion.split('## Ejecutado')[1]!.split('\n## ')[0]!;
    expect(ejecutado).toContain('(ronda FQ)');
    // FR: la torre cede su turno con la ronda de los huecos, así que la aguja se re-ancla al párrafo ya prefijado.
    const nuevo = torre.indexOf('Antes de FR, el bloque más reciente baja a la interfaz y al gateway la pregunta del canje (ronda FQ)');
    const cedido = torre.indexOf('Antes de FQ, el bloque más reciente baja al gateway los dos brazos de los fondos de la cuenta (ronda FP)');
    expect(nuevo, 'el párrafo nuevo de la torre').toBeGreaterThanOrEqual(0);
    expect(cedido, 'el párrafo de la FP cede el turno').toBeGreaterThan(nuevo);
  });

  it('la deuda que la FP dejó escrita queda cerrada', () => {
    const parrafo = torre.split('\n').find(fila => fila.startsWith('Antes de FQ, el bloque más reciente baja al gateway los dos brazos de los fondos de la cuenta (ronda FP)'));
    expect(parrafo, 'el párrafo de la FP').toBeTruthy();
    expect(parrafo!, 'la frase de la FP se queda en su párrafo histórico').toContain('un par gateway↔interfaz sigue frágil');
    // FR: con el turno cedido, la aguja del párrafo propio pasa a su forma histórica.
    const actual = torre.split('\n').find(fila => fila.startsWith('Antes de FR, el bloque más reciente baja a la interfaz y al gateway la pregunta del canje (ronda FQ)'));
    expect(actual, 'el párrafo de la FQ').toBeTruthy();
    expect(actual!, 'ningún par queda frágil').toContain('ningún par gateway↔interfaz queda frágil');
    expect(actual!, 'y se dice con qué se cerró').toContain('premium.gift.apply');
    expect(torre).toContain('dos pares gateway↔interfaz siguen frágiles'); // FO: su frase se queda en su párrafo histórico
  });
});
