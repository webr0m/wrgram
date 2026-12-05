import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Ronda FP: los dos brazos de los fondos de la cuenta, que eran el par más antiguo de la deuda.
 *
 * **Qué pasaba.** `apps/api/src/telegram/web-operations.ts:2210-2217` (como estaba antes de este lote) contestaba
 * a `backgrounds.list` un arreglo de `{name, type, isDark}` —el `type` reducido al nombre del tipo— y a
 * `background.set` llamaba `setChatBackground`, que es el fondo de **una conversación**. `CloudBackgrounds.tsx:38`
 * pide `{rows?: CloudBackground[]}`, así que `answer?.rows` (`:40`) nunca existía y la pestaña decía «No se han
 * podido leer los fondos de la cuenta.» sin que Telegram hubiera fallado nada; y la puesta, además de escribir en
 * el sitio equivocado, mandaba `background: null` con `type: null`, que TDLib rechaza, con dos campos (`dimming`,
 * `onlyForSelf`) que ninguna pantalla manda. El puente lee `GetInstalledBackgrounds` (`NativeBridge.java:5474`),
 * proyecta cada fila con `AccountBackgrounds.rows` (`:5477`) y escribe con `SetDefaultBackground` (`:5493-5512`).
 *
 * **Por qué no se veía.** `preview.ts` **sí** finge las dos ramas —`backgrounds.list` en `:2616` y el
 * `background.set` por identificador en `:2620`—, y su lectura devuelve `{rows}` con la forma del contrato
 * (`designBackgrounds:2680`), así que en desarrollo la pestaña se llenaba y el hueco estaba debajo, en el gateway.
 * Ninguno de los dos brazos tenía una sola prueba en `web-operations.test.ts`.
 *
 * **Qué se copia.** `AccountBackgrounds.java:24-214` entero: los cuatro tipos con su nombre estable (`:26-29`), las
 * tres frases (`:31-33`), el CSS de las tres formas de relleno con su giro convertido (`:51-70` y `:207-209`), la
 * fila de siete claves con el identificador en texto (`:87-97`), las dos reglas del color (`:198-204`) y la tienda
 * de los dos huecos con la dueña dentro (`:113-149`). Y los dos brazos del puente en su orden: `backgroundsList`
 * (`:5471-5480`) —modo, orden, cuenta a la vuelta, filas— y `backgroundSet` (`:5491-5513`) —identificador con
 * `InputBackgroundRemote` y `type` nulo, o colores con `fillType`, o la negación con palabra (`:5503`), y la fila
 * devuelta escrita en su hueco (`:5507-5508`)—.
 *
 * **Qué no viaja.** `NativeBridge.java:5509` llama a `schedule()` para republish del `appearance` y ese bloque, en
 * la web, lo mantiene el navegador (`web-appearance.ts:14`), que no tiene canal para recibir los dos huecos: la
 * pantalla se refresca leyendo otra vez, como ya hace `CloudBackgrounds.tsx:65`. Los dos `catch` de `:5478` y
 * `:5511` cubren fallos del `JSONObject` de Android; proyectar un objeto de JavaScript no puede fallar, así que el
 * espejo no los copia. Lo que sí puede fallar aquí —escribir la tienda— sube su propio error.
 *
 * **Cero cuenta real.** La lectura está probada contra el `invoke` falseado del archivo de prueba, y la escritura
 * también: no se abrió sesión ni se le pidió a Telegram ningún fondo ni se puso ninguno.
 */

const texto = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const bytes = (path: string) => readFileSync(new URL(path, import.meta.url)).length;
const veces = (fuente: string, aguja: string) => fuente.split(aguja).length - 1;
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const apiDir = '../../api/src/telegram/';

const puente = texto(`${javaDir}NativeBridge.java`).split('\n');
const clase = texto(`${javaDir}AccountBackgrounds.java`).split('\n');
const politica = texto(`${javaDir}BridgePolicy.java`).split('\n');
const tdapi = texto('../../mobile/android/tdlib/vendor/java/org/drinkless/tdlib/TdApi.java').split('\n');
const operaciones = texto(`${apiDir}web-operations.ts`).split('\n');
const espejo = texto(`${apiDir}web-backgrounds.ts`).split('\n');
const mapa = texto(`${apiDir}tdlib.ts`).split('\n');
const rpc = texto(`${apiDir}rpc.ts`).split('\n');
const pruebaOperaciones = texto(`${apiDir}web-operations.test.ts`).split('\n');
const criba = texto('../../../scripts/check-web-parity.mjs').split('\n');
const pantalla = texto('./CloudBackgrounds.tsx').split('\n');
const notas = texto('./cloud-backgrounds.ts').split('\n');
const andamio = texto('./preview.ts');
const validacion = texto('../../../docs/validation.md');
const torre = texto('../../../docs/web-tdlib.md');

const linea = (filas: string[], at: number, aguja: string) => {
  const fila = filas[at - 1];
  expect(fila, `el renglón ${at} dejó de decir: ${aguja}`).toContain(aguja);
  return fila;
};
const tramo = (filas: string[], desde: number, hasta: number) => filas.slice(desde - 1, hasta).join('\n');
/** El literal de una frase Java (`static final String X = "…"`) o de su par web (`export const X = '…'`). */
const fraseDe = (filas: string[], nombre: string, java: boolean) => {
  const marca = java ? `static final String ${nombre} = ` : `export const ${nombre} = `;
  const fila = filas.find(l => l.includes(marca));
  expect(fila, `${nombre} no está declarada`).toBeTruthy();
  return (java ? /"(.+)";/.exec(fila!) : /'(.+)';/.exec(fila!))![1];
};

/** Las siete claves de `AccountBackgrounds.java:90-96`, en el orden en que el puente las escribe. */
const FILA = ['id', 'name', 'dark', 'stock', 'selected', 'kind', 'css'];

describe('el puente: la clase que decide qué se pinta y los dos brazos', () => {
  it('los dos archivos de la autoridad no cambiaron de renglón', () => {
    expect(clase.length - 1, 'AccountBackgrounds.java cambió de renglón').toBe(214);
    expect(puente.length - 1, 'NativeBridge.java cambió de renglón').toBe(5601);
    linea(puente, 757, 'case "backgrounds.list":backgroundsList(p,a);break;');
    linea(puente, 758, 'case "background.set":backgroundSet(p,a);break;');
    linea(puente, 5437, 'private String cloudStore(){return prefs.getString("accountBackgrounds","");}');
    linea(puente, 5439, 'private String chosenBackground(boolean dark){return AccountBackgrounds.chosenId(cloudStore(),String.valueOf(session.selfId),dark);}');
    linea(politica, 56, 'static { METHODS.addAll(Arrays.asList("backgrounds.list","background.set",');
  });

  it('los cuatro tipos y las tres negaciones son literales de la clase', () => {
    for (const [at, nombre, valor] of [[26, 'FILL', 'fill'], [27, 'WALLPAPER', 'wallpaper'], [28, 'PATTERN', 'pattern'], [29, 'CHAT_THEME', 'chatTheme']] as [number, string, string][]) {
      expect(linea(clase, at, `static final String ${nombre} =`).trim(), "`:26-29`: la pantalla no adivina el tipo").toContain(`"${valor}";`);
    }
    for (const [at, nombre] of [[31, 'BAD_COLOR'], [32, 'BAD_ANGLE'], [33, 'NOTHING']] as [number, string][]) linea(clase, at, `static final String ${nombre} = "`);
    linea(clase, 38, 'static String kindOf(TdApi.BackgroundType type) {');
    expect(linea(clase, 43, 'return "";'), 'lo que Telegram no conoce sale con cadena vacía').toBeTruthy();
  });

  it('la fila del listado son las siete claves, con el identificador en texto', () => {
    expect(clase[86].trim(), '`AccountBackgrounds.java:87`').toBe('static JSONObject row(TdApi.Background background, String chosen) throws Exception {');
    linea(clase, 89, 'String id = String.valueOf(background.id);');
    for (const [at, aguja] of [[90, '"id", id'], [91, '"name", background.name == null ? "" : background.name'], [92, '"dark", background.isDark'], [93, '"stock", background.isDefault'], [94, '"selected", id.equals(chosen)'], [95, '"kind", kindOf(background.type)'], [96, '"css", paint == null ? JSONObject.NULL : paint']] as [number, string][]) {
      expect(linea(clase, at, aguja), `la clave ${aguja}`).toBeTruthy();
    }
    linea(clase, 88, 'String paint = css(background.type);');
    expect(veces(tramo(clase, 90, 96), '.put("'), 'siete claves, ninguna de más').toBe(7);
    linea(clase, 99, 'static JSONArray rows(TdApi.Background[] backgrounds, String chosen) throws Exception {');
    expect(linea(clase, 101, 'if (backgrounds == null) return result;'), 'sin lista, lista vacía y ninguna fila inventada').toBeTruthy();
    expect(linea(clase, 102, 'for (TdApi.Background background : backgrounds) if (background != null)'), 'la fila nula se salta, las demás conservan su orden').toContain('result.put(row(background, chosen));');
  });

  it('la tienda son dos huecos con la dueña delante, y sin hueco no hay marca', () => {
    linea(clase, 113, 'static String putSlot(String stored, String owner, boolean dark, String row) {');
    expect(linea(clase, 114, 'if (owner == null || owner.isEmpty()) return stored;'), 'sin dueña no se escribe').toBeTruthy();
    for (const [at, aguja] of [[118, 'if (row == null) store.remove(key);'], [120, 'store.put("owner", owner);']] as [number, string][]) linea(clase, at, aguja);
    linea(clase, 134, 'static String chosenId(String stored, String owner, boolean dark) {');
    expect(linea(clase, 135, 'if (owner == null || owner.isEmpty() || !owner.equals(parse(stored).optString("owner"))) return "";'), 'la cuenta guardada manda: si no es esta, nadie está elegido').toBeTruthy();
    linea(clase, 141, 'static JSONObject slots(String stored, String owner) throws Exception {');
    expect(linea(clase, 153, 'return new JSONObject(json == null ? "" : json);'), 'un archivo ilegible se lee como si no hubiera nada puesto').toBeTruthy();
  });

  it('el relleno se arma con los colores de la pantalla y el giro solo rige en el degradado', () => {
    linea(clase, 165, 'static TdApi.BackgroundType fillType(String top, String bottom, int rotation) {');
    expect(linea(clase, 167, 'if (bottom == null || bottom.isEmpty() || bottom.equals(top)) return wrap(solid(first));'), 'un color solo: relleno liso, y el giro ni se mira').toBeTruthy();
    expect(linea(clase, 168, 'if (rotation % 45 != 0 || rotation < 0 || rotation > 359) throw new IllegalArgumentException(BAD_ANGLE);'), 'dos colores: múltiplo de 45 o nada').toBeTruthy();
    linea(clase, 177, 'static int angleOf(String value) {');
    expect(linea(clase, 181, 'throw new IllegalArgumentException(BAD_ANGLE);'), 'lo que no es un entero se rechaza con la palabra del ángulo').toBeTruthy();
    expect(linea(clase, 198, 'private static final String HEX = ').trim(), ':197: los dos formatos, siempre con almohadilla').toContain('"#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{8})"');
    expect(linea(clase, 202, 'if (!hex.matches(HEX)) throw new IllegalArgumentException(BAD_COLOR);'), '`Palette.parse` perdona el hex desnudo; aquí no').toBeTruthy();
    linea(clase, 203, 'return Palette.parse(hex) & 0xffffff;');
    expect(linea(clase, 208, 'return (180 + Math.floorMod(rotation, 360)) % 360;'), 'CSS mide desde abajo y Telegram desde la vertical').toBeTruthy();
  });

  it('el brazo de lectura pide, compara la cuenta a la vuelta y proyecta', () => {
    const brazo = tramo(puente, 5471, 5480);
    expect(brazo, 'el modo pedido sale de `optBoolean`, no de un texto').toContain('boolean dark=p.optBoolean("dark")');
    expect(brazo, 'la dueña se pilla antes de preguntar').toContain('long owner=session.selfId;');
    expect(brazo, 'una sola orden, con su modo').toContain('TdApi.GetInstalledBackgrounds request=new TdApi.GetInstalledBackgrounds();request.forDarkTheme=dark;');
    expect(brazo, 'la cuenta se compara a la vuelta').toContain('if(destroyed||!currentAccount()||session.selfId!=owner){a.fail("La cuenta cambió.");return;}');
    expect(brazo, 'la respuesta es un objeto con `rows`, no un arreglo pelado').toContain('a.ok(new JSONObject().put("rows",AccountBackgrounds.rows(result.backgrounds,chosenBackground(dark))))');
    expect(brazo.indexOf('boolean dark'), 'el modo se lee antes de preguntar').toBeLessThan(brazo.indexOf('chosenBackground'));
  });

  it('el brazo de puesta elige el verbo de la cuenta y escribe su hueco', () => {
    const brazo = tramo(puente, 5491, 5513);
    expect(brazo, '`SetDefaultBackground`, no `SetChatBackground`').toContain('TdApi.SetDefaultBackground set=new TdApi.SetDefaultBackground();set.forDarkTheme=p.optBoolean("dark");');
    expect(brazo, 'las dos llaves que la pantalla manda').toContain('String id=p.optString("id","").trim();String top=p.optString("top","").trim();');
    expect(brazo, 'con identificador: remoto y sin tipo').toContain('remote.backgroundId=BridgePolicy.id(p,"id");');
    expect(brazo, 'sin identificador: relleno nuevo a partir de los colores').toContain('set.type=AccountBackgrounds.fillType(top,p.optString("bottom","").trim(),AccountBackgrounds.angleOf(p.optString("angle","0")));');
    expect(brazo, 'y sin ninguna de las dos, la palabra de la clase').toContain('a.fail(AccountBackgrounds.NOTHING)');
    expect(brazo, 'la fila devuelta se marca con su propio identificador').toContain('JSONObject row=AccountBackgrounds.row(result,String.valueOf(result.id));');
    expect(brazo, 'se guarda en el hueco del modo pedido').toContain('AccountBackgrounds.putSlot(cloudStore(),String.valueOf(session.selfId),set.forDarkTheme,row.toString())');
    expect(brazo, 'y eso es lo que responde').toContain('a.ok(row);');
  });

  it('ningún verbo se inventa: los cuatro están en el `TdApi` con su firma', () => {
    linea(tdapi, 128958, 'public static class GetInstalledBackgrounds extends Function<Backgrounds> {');
    linea(tdapi, 152518, 'public static class SetDefaultBackground extends Function<Background> {');
    linea(tdapi, 32667, 'public static class InputBackgroundRemote extends InputBackground {');
    linea(tdapi, 99598, 'public static class UpdateDefaultBackground extends Update {');
    linea(tdapi, 5335, 'public static class BackgroundTypeFill extends BackgroundType {');
    linea(tdapi, 5279, 'public static class BackgroundTypePattern extends BackgroundType {');
    linea(tdapi, 5373, 'public static class BackgroundTypeChatTheme extends BackgroundType {');
    linea(tdapi, 5167, 'public static class BackgroundFillFreeformGradient extends BackgroundFill {');
    linea(tdapi, 5079, 'public static class BackgroundFillSolid extends BackgroundFill {');
  });
});

describe('el espejo web: `web-backgrounds.ts`', () => {
  it('pesa lo medido, habla con TDLib cuatro veces y abre con la importación de siempre', () => {
    expect(espejo.length - 1, 'web-backgrounds.ts cambió de renglón').toBe(300); // FR: la FR le da orejas y voz al espejo: 75 renglones escritos al final.
    expect(bytes(`${apiDir}web-backgrounds.ts`), 'el espejo pesa lo que dice la ficha').toBe(16_032);
    linea(espejo, 1, "import { mkdir, readFile, writeFile } from 'node:fs/promises';");
    linea(espejo, 3, "import { TelegramGatewayError } from './tdlib';");
    expect((espejo.join('\n').match(/_:\s*'/g) ?? []).length, 'las cuatro literales que el portón le cuenta al árbol').toBe(4);
    expect(veces(espejo.join('\n'), "'backgroundTypeFill'"), 'el relleno que se lee y los dos que se escriben').toBe(4);
  });

  it('las cinco frases son las de Android, palabra por palabra', () => {
    const delEspejo = ['BG_BAD_COLOR', 'BG_BAD_ANGLE', 'BG_NOTHING'].map(nombre => fraseDe(espejo, nombre, false));
    const delPuente = ['BAD_COLOR', 'BAD_ANGLE', 'NOTHING'].map(nombre => fraseDe(clase, nombre, true));
    expect(delEspejo, 'mismo orden y mismo texto').toEqual(delPuente);
    expect(fraseDe(espejo, 'BG_ACCOUNT', false), '`NativeBridge.java:5476`').toBe('La cuenta cambió.');
    expect(fraseDe(espejo, 'BG_BAD_ID', false), '`NativeBridge.java:5499`').toBe('El identificador del fondo no vale.');
    expect(tramo(puente, 5476, 5476).concat(tramo(puente, 5499, 5499)), 'las dos las escribe el puente, no la clase').toContain('a.fail("La cuenta cambió.");');
  });

  it('los cuatro tipos del espejo son los cinco nombres que la pantalla sabe notar', () => {
    const delEspejo = ['BG_FILL', 'BG_WALLPAPER', 'BG_PATTERN', 'BG_CHAT_THEME'].map(nombre => fraseDe(espejo, nombre, false));
    const deLaClase = ['FILL', 'WALLPAPER', 'PATTERN', 'CHAT_THEME'].map(nombre => fraseDe(clase, nombre, true));
    expect(delEspejo, ':26-29 viajado tal cual').toEqual(deLaClase);
    const notadas = [...tramo(notas, 22, 28).matchAll(/^ {2}'?([a-zA-Z]*)'?:/gm)].map(match => match[1]);
    expect([...notadas].sort(), 'las cuatro notas de `cloud-backgrounds.ts:23-27`').toEqual([...delEspejo, ''].sort());
  });

  it('el CSS: liso, degradado con el giro girado y libre de tres o cuatro colores', () => {
    linea(espejo, 53, "if (type?._ === 'backgroundTypeFill') return BG_FILL;");
    linea(espejo, 62, "if (type?._ === 'backgroundTypeFill') return type.fill;");
    expect(linea(espejo, 64, 'return undefined;'), ':75: el tema y el tapiz no traen relleno').toBeTruthy();
    linea(espejo, 75, "if (fill?._ === 'backgroundFillSolid') return bgHex(fill.color);");
    expect(linea(espejo, 77, 'linear-gradient(${bgCssAngle(fill.rotation_angle)}deg,').trim(), ':56-57: el giro convertido, no el de Telegram').toContain('top_color)}, ${bgHex(fill.bottom_color)})');
    expect(linea(espejo, 81, "if (colors.length < 3 || colors.length > 4) return undefined;"), ':61: un libre de dos o de cinco no se pinta').toContain('`:61`');
    expect(linea(espejo, 82, 'linear-gradient(180deg,').trim(), ':67: y los que caben conservan su orden').toContain('join(\', \')');
    expect(linea(espejo, 141, 'return (180 + (((value % 360) + 360) % 360)) % 360;'), ':208: `Math.floorMod` hecho con la aritmética de JavaScript').toBeTruthy();
  });

  it('el color entra con almohadilla y sale con seis dígitos; el octeto final se descarta', () => {
    expect(linea(espejo, 118, 'const HEX = ').trim(), ':198: los dos formatos de Telegram').toContain('^#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$');
    linea(espejo, 128, 'if (!HEX.test(hex)) rechazo(BG_BAD_COLOR);');
    expect(linea(espejo, 129, "Number.parseInt(hex.length === 7 ? hex.slice(1) : hex.slice(1, 7), 16)"), ':203: con ocho dígitos los dos últimos se quedan fuera').toContain('slice(1, 7)');
    linea(espejo, 134, 'const rgb = (Number(color) || 0) & 0xffffff;');
    expect(linea(espejo, 135, "return `#${rgb.toString(16).padStart(6, '0')}`;"), ':212: `#%06x`').toBeTruthy();
    expect(linea(espejo, 151, "if (!/^-?\\d{1,9}$/.test(raw)) rechazo(BG_BAD_ANGLE);"), ':179: `Integer.parseInt` con su palabra').toBeTruthy();
    expect(linea(espejo, 150, "const raw = value === undefined ? '0' : String(value).trim();"), '`NativeBridge.java:5501` llama sobre `optString("angle","0")`').toContain("'0'");
  });

  it('la tienda escribe en el directorio privado de la sesión y nombra a su dueña', () => {
    expect(espejo.length - 1, 'el almacén cierra el archivo, como en las otras rondas').toBe(300);
    linea(espejo, 174, 'export class WebBackgroundSlotStore {');
    linea(espejo, 196, "if (!owner || store.owner !== owner) return '';");
    expect(linea(espejo, 203, 'if (!owner) return;'), ':114').toContain('`:114`');
    expect(linea(espejo, 206, 'if (row === null) delete store[key];'), ':118: poner `null` deja el hueco libre').toContain('`:118`');
    linea(espejo, 208, 'store.owner = owner;');
    linea(espejo, 210, 'await mkdir(dirname(this.file), { recursive: true, mode: 0o700 });');
    expect(linea(espejo, 211, 'await writeFile(this.file, JSON.stringify(store), { mode: 0o600 });'), 'el JSON de los dos huecos, solo legible por el dueño del proceso').toContain('0o600');
    expect(veces(espejo.join('\n'), 'store.owner !== owner'), 'elegido y huecos publicados pasan por la dueña').toBe(2);
    expect(linea(mapa, 2113, "backgrounds(): WebBackgroundSlotStore { return this.backgroundStore ??= new WebBackgroundSlotStore(join(this.dir, 'backgrounds.json'), () => this.pushState()); }"), 'la ruta vive dentro del directorio de la sesión').toContain('backgrounds.json'); // FR: la aguja gana el segundo argumento, que es el `schedule()` de `NativeBridge.java:127`
  });
});

describe('el despacho: los dos brazos delegan sin mover su renglón', () => {
  it('pesa lo medido y las agujas de posición de las rondas anteriores siguen en su sitio', () => {
    expect(operaciones.length - 1).toBe(5506); // FQ: el canje pregunta dentro de la ficha y su brazo baja dieciocho renglones nuevos (1.696 bytes) por debajo de la última aguja citada.
    expect(bytes(`${apiDir}web-operations.ts`)).toBe(370_413); // FQ: el canje pregunta dentro de la ficha y su brazo baja dieciocho renglones nuevos (1.696 bytes) por debajo de la última aguja citada.FT: el trabajo ajeno de transferencias escribe 240 bytes encima del despacho sin abrir renglón.
    linea(operaciones, 10, "from './web-backgrounds'");
    linea(operaciones, 197, 'backgrounds?: () => WebBackgroundSlotStore;');
    linea(operaciones, 2640, 'const target = await forumChat(context, params)');
    linea(operaciones, 5250, 'async function forumChat(context: WebOperationContext, params: TdValue): Promise<string> {');
    linea(operaciones, 5353, 'async function giftCodeCreator(context: WebOperationContext, sender: TdValue): Promise<string> {');
    linea(operaciones, 5433, 'async function communityStatsDto(context: WebOperationContext, target: string): Promise<Td');
  });

  it('los dos brazos caben en los renglones que ya ocupaban', () => {
    linea(operaciones, 2210, "case 'backgrounds.list': {");
    expect(linea(operaciones, 2212, 'return await backgroundsListDto(context, params);'), '`NativeBridge.java:5471-5480` delegado').toBeTruthy();
    linea(operaciones, 2214, "case 'background.set': {");
    expect(linea(operaciones, 2217, 'return await backgroundSetDto(context, params);'), '`NativeBridge.java:5491-5513` delegado').toBeTruthy();
    const despacho = operaciones.join('\n');
    expect(veces(despacho, 'backgroundsListDto(context, params)'), 'una sola delegación de lectura').toBe(1);
    expect(veces(despacho, 'backgroundSetDto(context, params)'), 'una sola delegación de puesta').toBe(1);
    expect(veces(despacho, "invoke({ _: 'setChatBackground'"), 'el fondo de una conversación ya no se toca desde aquí').toBe(0);
    expect(veces(despacho, "invoke({ _: 'setDefaultBackground'"), 'el verbo de la cuenta, escrito en las dos ramas').toBe(2);
    expect(veces(despacho, 'dimming'), 'los dos campos que ninguna pantalla mandaba').toBe(0);
  });

  it('la lectura: la dueña y el elegido antes de preguntar, la cuenta a la vuelta', () => {
    const cuerpo = tramo(operaciones, 5451, 5459);
    expect(cuerpo, 'el modo es el de `optBoolean`: lo que no es `true` vale `false`').toContain("const dark = params.dark === true;");
    expect(cuerpo.indexOf('chosenId'), 'el elegido sale de la tienda antes de gastar la orden').toBeLessThan(cuerpo.indexOf("'getInstalledBackgrounds'"));
    expect(cuerpo.indexOf("'getInstalledBackgrounds'"), 'y la cuenta se compara a la vuelta').toBeLessThan(cuerpo.indexOf('BG_ACCOUNT'));
    expect(linea(operaciones, 5456, "const result = await context.invoke({ _: 'getInstalledBackgrounds', for_dark_theme: dark });"), ':5474').toContain('for_dark_theme');
    expect(linea(operaciones, 5458, 'return { rows: backgroundRows(result?.backgrounds, elegido) };'), '`a.ok(new JSONObject().put("rows",…))` de `:5477`').toContain('rows');
  });

  it('la puesta: identificador remoto sin tipo, o relleno nuevo, o la palabra de la clase', () => {
    const cuerpo = tramo(operaciones, 5472, 5488);
    expect(linea(operaciones, 5479, 'if (!/^-?(?:0|[1-9]\\d{0,18})$/.test(elegido)) invalid(BG_BAD_ID);'), '`BridgePolicy.id:59` viajado tal cual').toContain('0|[1-9]');
    expect(linea(operaciones, 5480, "crudo = await context.invoke({ _: 'setDefaultBackground', for_dark_theme: dark, background: { _: 'inputBackgroundRemote', background_id: elegido } });"), ':5496-5497').not.toContain('type:');
    expect(linea(operaciones, 5482, "crudo = await context.invoke({ _: 'setDefaultBackground', for_dark_theme: dark, type: bgFillType(").trim(), ':5501').toContain('bgAngleOf(params.angle)');
    expect(linea(operaciones, 5483, 'else invalid(BG_NOTHING);'), ':5503').toContain('`:5503`');
    expect(linea(operaciones, 5484, 'const row = backgroundRow(crudo ?? {}, String(crudo?.id ?? \'\'));'), ':5506: marcada con su propio identificador').toContain('`AccountBackgrounds.java:89`');
    expect(linea(operaciones, 5486, 'if (store) await store.put(owner, dark, row);'), ':5507-5508').toContain('`:5507-5508`');
    expect(cuerpo.indexOf('store.put'), 'la fila se guarda antes de contestar').toBeLessThan(cuerpo.lastIndexOf('return row;'));
    expect(cuerpo, 'el `schedule()` de `:5509` no sale del brazo: lo da la tienda, que es donde vive el archivo').not.toContain('schedule');
  });
});

describe('la sesión y el despacho de métodos: la pareja ya estaba declarada', () => {
  it('`tdlib.ts` no cambia de renglón y estrena los cuatro trozos escritos encima', () => {
    expect(mapa.length - 1, 'tdlib.ts cambió de renglón').toBe(2385);
    expect(bytes(`${apiDir}tdlib.ts`)).toBe(154_110); // R: la FR publica los huecos en el fotograma y oye el aviso: 888 bytes y ni un renglón. FS: el fix ajeno de tópicos y acceso reescribe tres renglones del mapa sin abrir uno y le suma trece bytes. FT: el trabajo ajeno del premium oye `updateOption` y `updateUser` y escribe 829 bytes encima del mapa sin abrir renglón.
    linea(mapa, 21, "import { WebBackgroundSlotStore } from './web-backgrounds';");
    linea(mapa, 2111, 'private backgroundStore?: WebBackgroundSlotStore;');
    linea(mapa, 2113, "'backgrounds.json'");
    expect(linea(mapa, 2292, 'backgrounds: () => this.backgrounds(),'), 'el brazo del contexto recibe su tienda').toBeTruthy();
    expect(veces(mapa.join('\n'), 'backgroundStore'), 'el campo, su reserva perezosa y su getter').toBe(2);
  });

  it('`rpc.ts` delega las dos y sigue siendo el mismo archivo', () => {
    expect(rpc.length - 1, 'rpc.ts cambió de renglón').toBe(534);
    expect(bytes(`${apiDir}rpc.ts`)).toBe(46_367);
    linea(rpc, 253, "case 'backgrounds.list': return session.webOperation(method, params);");
    expect(linea(rpc, 254, "case 'background.set': return session.webOperation(method, params);"), 'los dos nombres ya pasaban por aquí').toBeTruthy();
  });
});

describe('la pantalla: lo que ya sabía pedir', () => {
  it('`CloudBackgrounds.tsx` no cambió de renglón y pide las dos con sus parámetros', () => {
    expect(pantalla.length - 1, 'CloudBackgrounds.tsx cambió de renglón').toBe(143);
    expect(bytes('./CloudBackgrounds.tsx')).toBe(8_203);
    linea(pantalla, 38, "run<{ rows?: CloudBackground[] }>('backgrounds.list', { dark })");
    linea(pantalla, 40, 'if (answer?.rows) setRows(answer.rows); else setError(\'No se han podido leer los fondos de la cuenta.\');');
    linea(pantalla, 62, "run<CloudBackground>('background.set', { id: row.id, dark })");
    expect(linea(pantalla, 83, "run<CloudBackground>('background.set', { ...params })"), 'la rama de colores manda `top`, `bottom` y `angle`').toContain('params');
    expect(veces(pantalla.join('\n'), "'background.set'"), 'las dos ramas de puesta salen de la misma lectura').toBe(2);
  });

  it('la fila que pinta es la que proyecta el espejo, y lo no pintable se dice en vez de ocultarse', () => {
    const claves = espejo.slice(95, 104).map(fila => /^\s{4}(\w+):/.exec(fila)?.[1]).filter(Boolean);
    expect(claves, '`AccountBackgrounds.java:90-96`: las siete claves, en su orden').toEqual(FILA);
    expect(linea(notas, 27, "'': 'Telegram no ha dicho qué tipo de fondo es.'"), 'el tipo vacío tiene su nota, así que la fila no se oculta').toBeTruthy();
    expect(linea(espejo, 103, 'css: paint === undefined ? null : paint,'), ':96: `JSONObject.NULL` es `null` en JSON').toContain('null');
  });
});

describe('el andamio: por qué esto no se veía roto en desarrollo', () => {
  it('las dos ramas están fingidas con la forma del contrato', () => {
    expect(veces(andamio, "if (method === 'backgrounds.list')"), 'la lectura tiene andamio').toBe(1);
    expect(andamio).toContain("if (method === 'background.set' && !designCloudColors(params)) return designBackgroundSet(params, state);");
    expect(andamio).toContain('function designBackgrounds(params: Record<string, unknown>, state: State): { rows: CloudBackground[] } {');
    expect(veces(andamio, 'CLOUD_REFUSALS'), 'y hasta sus negaciones tienen nombre').toBeGreaterThan(1);
    // La numeración de `preview.ts` la mueve cada ronda de interfaz, así que las agujas son de contenido.
  });
});

describe('la prueba del gateway, el portón y las fichas', () => {
  it('`web-operations.test.ts` cubre la pareja en nueve pruebas', () => {
    expect(pruebaOperaciones.length - 1).toBe(5_466); // FQ: las cuatro pruebas del canje, por debajo del bloque de la FP: 30 renglones y 2.273 bytes.
    expect(bytes(`${apiDir}web-operations.test.ts`)).toBe(400_059); // FQ: las cuatro pruebas del canje, por debajo del bloque de la FP: 30 renglones y 2.273 bytes.FT: el trabajo ajeno añade dos bytes a la prueba del despacho.
    linea(pruebaOperaciones, 5313, "describe('ronda FP · los fondos de la cuenta se leen proyectados y se ponen en el modo que toca', () => {");
    const bloque = tramo(pruebaOperaciones, 5313, 5_436);
    expect(veces(bloque, '  it('), 'nueve pruebas').toBe(9);
    expect(bloque).toContain("expect(Object.keys(answer.rows[0]), '`AccountBackgrounds.java:90-96`: id, nombre, modo, serie, elegido, tipo y CSS, en este orden')");
    expect(bloque).toContain("expect(sent(flojo, 'getInstalledBackgrounds').for_dark_theme, '`p.optBoolean(\"dark\")` de `:5473`: un texto no es un booleano y Android lo lee como `false`').toBe(false);");
    expect(bloque).toContain("expect(veces(intacta, 'setChatBackground'), '`NativeBridge.java:5491-5513` escribe con `setDefaultBackground`: el de la cuenta, no el de un chat').toBe(0);");
    expect(bloque).toContain("expect(tienda.crudo.owner, '`:120`: sin dueña en la tienda, la siguiente cuenta heredaría este fondo').toBe('9');");
    expect(bloque).toContain("expect(answer.selected, '`AccountBackgrounds.java:89`: la fila que devuelve Telegram se marca con su propio identificador').toBe(true);");
  });

  it('los bloques de la FN y de la FO no se movieron', () => {
    linea(pruebaOperaciones, 5051, "describe('ronda FN · los ajustes que Telegram guarda por tipo de chat', () => {");
    linea(pruebaOperaciones, 5171, "describe('ronda FO · los estados emoji que la cuenta puede ponerse y las estadísticas de la comunidad', () => {");
    expect(tramo(pruebaOperaciones, 5051, 5_169).split('\n').length, 'el bloque de la FN sigue en sus ciento diecinueve renglones').toBe(119);
  });

  it('la criba registra el módulo nuevo y su lista sigue en orden', () => {
    expect(criba.length - 1, 'check-web-parity.mjs cambió de renglón').toBe(168); // FS: el portón aprende a contar los nombres de Android sin brazo web; ocho renglones suyos, ninguno de ellos una lista a mano.
    linea(criba, 41, 'const auditados = [');
    expect(linea(criba, 46, '"apps/api/src/telegram/web-backgrounds.ts"'), 'el espejo entra en el cotejo por su nombre').toContain('AccountBackgrounds.java');
    const lista = [...criba.slice(40, criba.findIndex(l => l.trim() === '];')).join('\n').matchAll(/"([^"]+\.ts)"/g)].map(match => match[1]);
    expect(lista, 'la lista sigue en el orden de `Array.sort()`').toEqual([...lista].sort());
    expect(lista.length, '43 archivos registrados').toBe(43);
  });

  it('el cotejo sube lo que sube: seis llamadas, cuatro tipos y el verbo de la cuenta', () => {
    for (const archivo of ['rondaIV.test.ts', 'rondaV.test.ts', 'rondaVI.test.ts']) {
      expect(texto(`${apiDir}${archivo}`), `${archivo} dejó de contar los fondos`).toContain('824 llamadas en 43 archivos (460 tipos, 283 verbos de 1076)');
    }
    expect(texto('./rondaII.test.ts'), 'la suma del árbol').toContain("'llamadas `_:` del árbol').toBe(824)");
    expect(texto('./rondaII.test.ts'), 'el espejo estrena archivo porque escribe literales').toContain("'archivos del gateway con llamadas TDLib').toBe(28)");
    expect(texto('./rondaII.test.ts'), 'la lista de la criba').toContain("'la lista de la criba').toBe(43)");
    expect(texto('./rondaII.test.ts'), 'los verbos con brazo').toContain('las 283 órdenes de primer nivel');
    expect(texto('./rondaII.test.ts'), 'los tipos').toContain('los 460 tipos existen');
    expect(linea(pruebaOperaciones, 6, "import { BG_ACCOUNT, BG_BAD_ANGLE, BG_BAD_COLOR, BG_BAD_ID, BG_NOTHING } from './web-backgrounds';"), 'las cinco frases entran pegadas al renglón sexto: la FP no le movió ni una línea al archivo de prueba').toContain('la FP corta el fondo');
  });

  it('la ficha de la ronda existe y la torre cede el turno', () => {
    expect(validacion).toContain('### Ronda FP web · los dos brazos de los fondos salen con la forma de la cuenta · 1 de diciembre de 2026');
    const ejecutado = validacion.split('## Ejecutado')[1]!.split('\n## ')[0]!;
    expect(ejecutado).toContain('(ronda FP)');
    const nuevo = torre.indexOf('Antes de FQ, el bloque más reciente baja al gateway los dos brazos de los fondos de la cuenta (ronda FP)'); // FQ: la torre cede el turno y la aguja sigue la frase nueva.
    const cedido = torre.indexOf('Antes de FP, el bloque más reciente baja al gateway los dos brazos de lectura que quedaban frágiles (ronda FO)');
    expect(nuevo, 'el párrafo nuevo de la torre').toBeGreaterThanOrEqual(0);
    expect(cedido, 'el párrafo de la FO cede el turno').toBeGreaterThan(nuevo);
  });

  it('la deuda que FP deja escrita es el par del regalo', () => {
    const parrafo = torre.split('\n').find(fila => fila.startsWith('Antes de FQ, el bloque más reciente baja al gateway los dos brazos de los fondos de la cuenta (ronda FP)')); // FQ: su párrafo histórico conserva las dos frases, solo cambió el arranque.
    expect(parrafo, 'el párrafo de la FP').toBeTruthy();
    expect(parrafo!, 'un par, no dos').toContain('un par gateway↔interfaz sigue frágil');
    expect(parrafo!, 'el que queda nombrado').toContain('premium.gift.apply');
    expect(parrafo!, 'la escritura del fondo queda cerrada').toContain('backgrounds.list');
    expect(torre).toContain('dos pares gateway↔interfaz siguen frágiles'); // FO: su frase se queda en su párrafo histórico
  });
});
