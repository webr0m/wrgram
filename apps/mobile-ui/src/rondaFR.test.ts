import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { createHttpPort, type UpdateSource } from './httpPort';
import { storedAppearance } from './web-appearance';

/**
 * Ronda FR: el aviso del fondo por defecto de la cuenta llega hasta el lienzo.
 *
 * **Qué pasaba.** La FP espejó los dos brazos y su tienda (`web-backgrounds.ts`) y dejó escritas dos carreras sin
 * cerrar: `slots()` no tenía consumidor web —el fotograma del gateway no llevaba los huecos, así que
 * `App.tsx:468` leía `state.appearance.accountBackgrounds` solo en el andamio (`preview.ts:2674`)—, y el aviso
 * `UpdateDefaultBackground` (`TdSession.java:318`) seguía sin caso en el mapa de avisos, uno de los ocho que la IV
 * midió sin proyección. El resultado medido: un fondo puesto desde otro aparato, o cambiado con WRGram cerrado, no
 * aparecía nunca en el lienzo de la web, y uno puesto desde WRGram solo se veía porque la pantalla vuelve a
 * preguntar la lista al terminar el `background.set` (`CloudBackgrounds.tsx:65`).
 *
 * **Qué se copia.** El camino entero de Android: `TdSession.java:318` guarda la fila oída por el aviso y emite
 * `appearance`; `NativeBridge.java:127` oye ese aviso, llama a `rememberCloudBackgrounds()` (`:5447-5458`) y cierra
 * con un `schedule()` sin condición; la tienda escribe el hueco con `AccountBackgrounds.putSlot` (`:113-125`)
 * después de compararlo con el texto guardado (`slot`, `:128-131`); y `NativeSnapshot.java:545` publica
 * `AccountBackgrounds.slots(...)` **dentro** del bloque `appearance`.
 *
 * **Qué no viaja.** El `changed("appearance")` del puente no tiene nombre propio aquí: el aviso entra por el caso del
 * mapa de avisos (`tdlib.ts:1434`) y su `schedule()` es el `pushState()` que recibe la tienda en su constructor. Los
 * huecos salen del gateway como clave suelta del fotograma —el resto del aspecto lo guarda el navegador,
 * `web-appearance.ts`— y es el puerto (`httpPort.ts`) quien los mete dentro del bloque antes de entregárselo al
 * puente, que mezcla el parche de un golpe (`bridge.ts:97`). Tampoco viaja el `try` de `NativeBridge.java:5457`:
 * proyectar un objeto de JavaScript no puede fallar, así que lo único que se traga aquí es la escritura del archivo.
 *
 * **Cero cuenta real.** Nada se pidió a Telegram: las pruebas del almacén van sobre un archivo temporal y las del
 * puerto sobre un `fetch` y un `EventSource` falseados.
 */

const texto = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const bytes = (path: string) => readFileSync(new URL(path, import.meta.url)).length;
const veces = (fuente: string, aguja: string) => fuente.split(aguja).length - 1;
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const apiDir = '../../api/src/telegram/';

const sesion = texto(`${javaDir}TdSession.java`).split('\n');
const puente = texto(`${javaDir}NativeBridge.java`).split('\n');
const fondos = texto(`${javaDir}AccountBackgrounds.java`).split('\n');
const retrato = texto(`${javaDir}NativeSnapshot.java`).split('\n');
const tdapi = texto('../../mobile/android/tdlib/vendor/java/org/drinkless/tdlib/TdApi.java').split('\n');
const mapa = texto(`${apiDir}tdlib.ts`).split('\n');
const tienda = texto(`${apiDir}web-backgrounds.ts`).split('\n');
const pruebaTienda = texto(`${apiDir}web-backgrounds.test.ts`).split('\n');
const estado = texto('../../../packages/telegram/src/web-state.ts').split('\n');
const puerto = texto('./httpPort.ts').split('\n');
const contrato = texto('./contract.ts').split('\n');
const pantalla = texto('./App.tsx').split('\n');
const envio = texto('./bridge.ts').split('\n');
const andamio = texto('./preview.ts').split('\n');
const criba = texto('./webStateContract.test.ts').split('\n');
const validacion = texto('../../../docs/validation.md');
const torre = texto('../../../docs/web-tdlib.md');

const linea = (filas: string[], at: number, aguja: string) => {
  const fila = filas[at - 1];
  expect(fila, `el renglón ${at} dejó de decir: ${aguja}`).toContain(aguja);
  return fila;
};
const tramo = (filas: string[], desde: number, hasta: number) => filas.slice(desde - 1, hasta).join('\n');

/** El `EventSource` del puerto: lo que la FR necesita es emitir fotogramas y contar los que salieron. */
class FalsoStream implements UpdateSource {
  static abiertos: FalsoStream[] = [];
  listener: ((event: { data: string }) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  readyState = 0;
  closed = false;
  constructor(readonly url: string, readonly init: { withCredentials: boolean }) { FalsoStream.abiertos.push(this); }
  addEventListener(_type: 'message', listener: (event: { data: string }) => void) { this.listener = listener; }
  close() { this.closed = true; }
  emite(data: unknown) { this.listener?.({ data: JSON.stringify(data) }); }
}

const respuesta = (body: unknown) => ({ json: async () => body });
const sesionViva = (url: string, body: unknown) => respuesta(url === '/api/v1/telegram/session'
  ? { enabled: true, active: true, auth: { enabled: true, active: true, step: 'phone' } }
  : body);
const puertoDe = (body: unknown, oido: string[]) => {
  const port = createHttpPort({ fetchImpl: vi.fn(async (url: string) => sesionViva(url, body)), SourceImpl: FalsoStream });
  port.onmessage = event => oido.push(event.data);
  return port;
};
const HUECO = { dark: { id: '7', name: 'Fondo', type: 'backgroundTypeFillGradient' } };

describe('la autoridad: el aviso oído, pasado a la tienda y publicado dentro del aspecto', () => {
  it('los cuatro archivos del puente y su clase no cambiaron de renglón', () => {
    expect(sesion.length - 1, 'TdSession.java cambió de renglón').toBe(1_429);
    expect(puente.length - 1, 'NativeBridge.java cambió de renglón').toBe(5_601);
    expect(fondos.length - 1, 'AccountBackgrounds.java cambió de renglón').toBe(214);
    expect(retrato.length - 1, 'NativeSnapshot.java cambió de renglón').toBe(553);
    linea(tdapi, 99_598, 'public static class UpdateDefaultBackground extends Update {');
    linea(fondos, 108, '`UpdateDefaultBackground` (TdApi.java:99598)');
  });

  it('el aviso guarda la fila del modo que dice `for_dark_theme` y emite el aspecto', () => {
    const fila = linea(sesion, 318, 'else if(object instanceof TdApi.UpdateDefaultBackground)');
    expect(fila, ':318: la nula se guarda como centinela, no como ausencia').toContain('defaultBackgrounds.put(update.forDarkTheme,update.background==null?NO_DEFAULT_BACKGROUND:update.background)');
    expect(fila, ':318: el aviso del fondo es un aviso de aspecto').toContain('emit("appearance");');
    linea(sesion, 54, 'private final Map<Boolean,TdApi.Background> defaultBackgrounds=new java.util.concurrent.ConcurrentHashMap<>();');
    linea(sesion, 55, 'private static final TdApi.Background NO_DEFAULT_BACKGROUND=new TdApi.Background();');
    expect(linea(sesion, 158, 'TdApi.Background defaultBackground(boolean dark){'), ':158: el centinela se devuelve como nulo').toContain('return value==NO_DEFAULT_BACKGROUND?null:value;');
    expect(linea(sesion, 1412, 'boolean defaultBackgroundKnown(boolean dark){return defaultBackgrounds.containsKey(dark);}'), ':1412: «no lo sé» es la llave ausente').toBeTruthy();
  });

  it('quien oye el aspecto pasa lo oído a la tienda y republica sin condición', () => {
    const fila = linea(puente, 127, 'if(kind.equals("appearance"))rememberCloudBackgrounds();schedule();}');
    expect(fila, ':127: el `schedule()` es el último, fuera del `if`').toContain('if(kind.equals("chats"))chatsDirty=true;');
    expect(fila.indexOf('rememberCloudBackgrounds'), 'primero se pasa a la tienda').toBeLessThan(fila.lastIndexOf('schedule();'));
    linea(puente, 5437, 'private String cloudStore(){return prefs.getString("accountBackgrounds","");}');
  });

  it('`rememberCloudBackgrounds` compara antes de escribir y nombra a la dueña', () => {
    for (const [at, aguja] of [
      [5_448, 'if(!currentAccount())return;'],
      [5_449, 'String owner=String.valueOf(session.selfId);String stored=cloudStore();String next=stored;'],
      [5_451, 'for(boolean dark:new boolean[]{false,true}){if(!session.defaultBackgroundKnown(dark))continue;'],
      [5_452, 'TdApi.Background live=session.defaultBackground(dark);'],
      [5_453, 'String row=live==null?"":AccountBackgrounds.row(live,String.valueOf(live.id)).toString();'],
      [5_454, 'if(row.equals(AccountBackgrounds.slot(stored,dark)))continue;'],
      [5_455, 'next=AccountBackgrounds.putSlot(next,owner,dark,row.isEmpty()?null:row);'],
      [5_458, 'if(!next.equals(stored))prefs.edit().putString("accountBackgrounds",next).apply();'],
    ] as [number, string][]) linea(puente, at, aguja);
    const cuerpo = tramo(puente, 5_447, 5_459);
    expect(cuerpo.indexOf('defaultBackgroundKnown'), ':5451: de lo no oído no se toca el hueco').toBeLessThan(cuerpo.indexOf('putSlot'));
    expect(cuerpo.indexOf('slot(stored,dark)'), ':5454: se compara contra lo que había al entrar').toBeLessThan(cuerpo.indexOf('putSlot'));
    expect(veces(puente.join('\n'), '"accountBackgrounds"'), 'la clave del archivo de preferencias es la misma en los tres sitios').toBe(3);
  });

  it('la puesta escribe la fila y republica antes de contestarla; los huecos salen dentro del aspecto', () => {
    linea(puente, 5_508, 'prefs.edit().putString("accountBackgrounds",next).apply();');
    linea(puente, 5_509, 'schedule();');
    linea(puente, 5_510, 'a.ok(row);');
    linea(retrato, 545, 'value.put("accountBackgrounds",AccountBackgrounds.slots(prefs.getString("accountBackgrounds",""),account));');
    for (const [at, aguja] of [
      [113, 'static String putSlot(String stored, String owner, boolean dark, String row) {'],
      [114, 'if (owner == null || owner.isEmpty()) return stored;'],
      [117, 'String key = dark ? "dark" : "light";'],
      [118, 'if (row == null) store.remove(key);'],
      [120, 'store.put("owner", owner);'],
      [128, 'static String slot(String stored, boolean dark) {'],
      [129, 'JSONObject row = parse(stored).optJSONObject(dark ? "dark" : "light");'],
      [130, 'return row == null ? "" : row.toString();'],
      [141, 'static JSONObject slots(String stored, String owner) throws Exception {'],
    ] as [number, string][]) linea(fondos, at, aguja);
  });
});

describe('la tienda del gateway: oye, absorbe y publica', () => {
  it('pesa lo medido y estrena las piezas del aviso sin comprarle llamadas al portón', () => {
    expect(tienda.length - 1, 'web-backgrounds.ts cambió de renglón').toBe(300);
    expect(bytes(`${apiDir}web-backgrounds.ts`), 'el espejo pesa lo que dice la ficha').toBe(16_032);
    expect(veces(tienda.join('\n'), 'this.heard.set'), 'el aviso se oye en un solo sitio').toBe(1);
    expect(veces(tienda.join('\n'), 'async absorb'), 'y se pasa a la tienda en uno solo').toBe(1);
    expect((tienda.join('\n').match(/_:\s*'/g) ?? []).length, 'la FR no le añade ni un literal `_: ` al espejo').toBe(4);
    expect(veces(tienda.join('\n'), 'this.schedule?.()'), 'el `schedule()` se llama en los dos sitios del puente').toBe(2);
  });

  it('lo oído vive en un mapa con su centinela, como el de `TdSession.java:54-55`', () => {
    expect(linea(tienda, 175, 'private readonly heard = new Map<boolean, TdValue | null>();'), ':175: se declara junto al `cached` y el `warming`').toContain('`TdSession.java:54-55`');
    expect(linea(tienda, 177, 'constructor(private readonly file: string, private readonly schedule?: () => void) {}'), ':177: la tienda recibe el `schedule()` del puente').toContain('`NativeBridge.java:5437`');
  });

  it('el aviso se proyecta al oírse y el nulo se guarda como «sin fondo»', () => {
    expect(linea(tienda, 245, 'note(update: TdValue): void {'), ':245: la cita de la autoridad va en su docblock').toBeTruthy();
    expect(linea(tienda, 240, 'TdSession.java:318'), '`TdSession.java:318` se cita donde se copia').toBeTruthy();
    expect(linea(tienda, 246, 'this.heard.set(update.for_dark_theme === true,'), ':318: el `background` nulo es el centinela, no un hueco vacío').toContain('update.background && typeof update.background === \'object\' ? update.background : null');
    linea(tienda, 249, '`TdSession.java:1412` (`defaultBackgroundKnown`)');
    linea(tienda, 250, 'known(dark: boolean): boolean { return this.heard.has(dark); }');
  });

  it('la absorción copia el orden del puente: oído, proyectado, comparado, escrito', () => {
    linea(tienda, 253, '`NativeBridge.java:5447-5458`: lo que el aviso dejó oído');
    expect(linea(tienda, 260, 'async absorb(owner: string): Promise<boolean> {'), ':5447').toBeTruthy();
    expect(linea(tienda, 261, 'if (!owner) return false;'), ':5448: la cuenta que cambió no escribe').toContain('`:5448`');
    const cuerpo = tramo(tienda, 262, 281);
    expect(cuerpo, ':5451: los dos modos, en el orden del puente').toContain('for (const dark of [false, true]) {');
    expect(cuerpo).toContain('if (!this.known(dark)) continue;');
    expect(cuerpo, ':5453: la fila se proyecta al oírla').toContain("const row = live ? JSON.stringify(backgroundRow(live, String(live.id ?? ''))) : '';");
    expect(cuerpo, ':5454: se compara con lo guardado al entrar').toContain('if (row === this.slotOf(stored, dark)) continue;');
    expect(cuerpo, ':5455: la cadena vacía es la que deja el hueco libre').toContain("next = this.putSlot(next, owner, dark, row === '' ? null : JSON.parse(row));");
    expect(linea(tienda, 273, 'if (!tocado) return false;'), ':5458: lo igual no se reescribe').toContain('`:5458`');
    expect(cuerpo.indexOf('this.known'), ':5451 va delante de todo lo demás').toBeLessThan(cuerpo.indexOf('slotOf'));
    expect(cuerpo.indexOf('slotOf'), ':5454 va delante de la escritura').toBeLessThan(cuerpo.indexOf('putSlot'));
    expect(cuerpo.indexOf('putSlot'), 'y el `writeFile`, detrás').toBeLessThan(cuerpo.indexOf('writeFile'));
  });

  it('el hueco leído y el hueco escrito son los dos auxilios de `AccountBackgrounds.java`', () => {
    linea(tienda, 284, '`AccountBackgrounds.java:128-131`: el texto del hueco de un modo');
    expect(linea(tienda, 285, 'private slotOf(store: TdValue, dark: boolean): string {'), ':128-131: la firma').toBeTruthy();
    expect(linea(tienda, 286, "const row = store[dark ? 'dark' : 'light'];"), ':129: el mismo modo elige la misma clave').toBeTruthy();
    linea(tienda, 290, '`AccountBackgrounds.java:113-125`: escribe un hueco sin tocar el otro');
    expect(linea(tienda, 291, 'private putSlot(store: TdValue, owner: string, dark: boolean, row: TdValue | null): TdValue {'), ':113-125: la firma').toBeTruthy();
    expect(linea(tienda, 292, 'if (!owner) return store;'), ':114').toContain('`:114`');
    expect(linea(tienda, 295, 'if (row === null) delete next[key];'), ':118: nulo es dejarlo libre').toContain('`:118`');
    linea(tienda, 297, 'next.owner = owner;');
  });

  it('la publicación es síncrona, se calienta sola y avisa una vez', () => {
    expect(tramo(tienda, 214, 220), ':545: el aspecto de Android no espera a nadie, y se dice').toContain('`NativeSnapshot.java:545`');
    expect(tramo(tienda, 214, 220), 'el porqué de lo síncrono está escrito donde se produce').toContain('NativeBridge.java:127');
    linea(tienda, 221, 'slots(owner: string): TdValue {');
    expect(linea(tienda, 226, 'void this.read().finally(() => { this.warming = false; this.schedule?.(); });'), ':226: la primera lectura empuja el fotograma').toBeTruthy();
    linea(tienda, 231, 'if (!owner || store.owner !== owner) return result;');
    expect(linea(tienda, 211, 'this.schedule?.();'), '`NativeBridge.java:5509`').toContain('`:5509`');
  });

  it('el archivo de prueba del almacén cubre el aviso, la absorción y la publicación', () => {
    expect(pruebaTienda.length - 1, 'web-backgrounds.test.ts cambió de renglón').toBe(166);
    expect(bytes(`${apiDir}web-backgrounds.test.ts`), 'su prueba pesa lo que dice la ficha').toBe(9_205);
    linea(pruebaTienda, 37, "describe('el aviso oído: `TdSession.java:318`'");
    linea(pruebaTienda, 64, "describe('lo oído pasado a la tienda: `NativeBridge.java:5447-5458`'");
    linea(pruebaTienda, 106, "describe('los huecos publicados: `NativeSnapshot.java:545`'");
    expect(veces(pruebaTienda.join('\n'), '  it('), 'doce pruebas').toBe(12);
    expect(veces(pruebaTienda.join('\n'), 'mkdtemp'), 'todo sobre un archivo temporal: cero cuenta real').toBeGreaterThan(0);
  });
});

describe('el fotograma: entra el aviso y salen los huecos', () => {
  it('`tdlib.ts` no cambia de renglón y estrena el caso del aviso', () => {
    expect(mapa.length - 1, 'tdlib.ts cambió de renglón').toBe(2_385);
    expect(bytes(`${apiDir}tdlib.ts`), 'el mapa pesa lo que mide el árbol hoy').toBe(154_110); // FS: el fix ajeno reescribió tres renglones del mapa sin abrir uno —`ageGranted` y `ageStateOf` entran en el `import` de `:21`, `:608` y `:2122`— y trece bytes suben sobre lo que midió la ficha de la FR, que queda con su **153.268** histórico. FT: el trabajo ajeno del premium oye `updateOption` y `updateUser` y escribe 829 bytes encima del mapa sin abrir renglón.
    expect(veces(mapa.join('\n'), "case 'updateDefaultBackground'"), 'un solo caso para un solo aviso').toBe(1);
    const fila = linea(mapa, 1_434, "case 'updateDefaultBackground': this.backgrounds().note(update); void this.backgrounds().absorb(this.meId).then(() => this.pushState()); break;");
    expect(fila, ':318: el aviso entra por el mapa de avisos').toContain('`TdSession.java:318`');
    expect(fila, ':127: el republish es la salida del caso, no de la tienda').toContain('`:5447-5458`');
    expect(fila.indexOf('note(update)'), 'se oye antes de absorber').toBeLessThan(fila.indexOf('absorb'));
    expect(fila.indexOf('absorb'), 'se absorbe antes de republicar').toBeLessThan(fila.indexOf('pushState'));
    linea(mapa, 1_435, 'default: break;');
    expect(linea(mapa, 2_113, "new WebBackgroundSlotStore(join(this.dir, 'backgrounds.json'), () => this.pushState());"), ':2113: la tienda nace con su `schedule()`').toContain('`NativeBridge.java:127`');
  });

  it('los huecos viajan con el fotograma y el estado compartido los declara', () => {
    expect(linea(mapa, 652, 'accountBackgrounds: this.backgrounds().slots(this.meId)'), '`stateSnapshot` los publica').toContain('`NativeSnapshot.java:545`');
    expect(veces(mapa.join('\n'), 'accountBackgrounds'), 'el fotograma los lleva una sola vez').toBe(1);
    expect(estado.length - 1, 'web-state.ts cambió de renglón').toBe(326);
    expect(bytes('../../../packages/telegram/src/web-state.ts'), 'el estado compartido pesa lo que dice la ficha').toBe(27_305);
    expect(linea(estado, 210, 'accountBackgrounds?: { light?: Record<string, unknown>; dark?: Record<string, unknown> };'), ':210: se declaran junto a `notifications`').toContain('`NativeSnapshot.java:545`');
  });

  it('la interfaz no se movió: ya los leía donde el contrato los declara', () => {
    expect(contrato.length - 1, 'contract.ts cambió de renglón').toBe(256);
    expect(bytes('./contract.ts'), 'la FR no toca el contrato').toBe(35_784);
    linea(contrato, 210, 'accountBackgrounds?: CloudBackgroundSlots;');
    expect(pantalla.length - 1, 'App.tsx cambió de renglón').toBe(1_618);
    expect(linea(pantalla, 468, 'state.appearance.accountBackgrounds'), ':468: el lienzo los pinta desde el bloque').toContain('--cloud-background');
  });
});

describe('el puerto: los huecos se pliegan dentro del aspecto', () => {
  it('pesa lo medido y pliega en los dos caminos del fotograma', () => {
    expect(puerto.length - 1, 'httpPort.ts cambió de renglón').toBe(249);
    expect(bytes('./httpPort.ts'), 'el puerto pesa lo que mide el árbol hoy').toBe(18_290); // FS: el `logout` del puerto lleva ahora el cuerpo `{onlyPending}` del acceso pendiente, ciento dieciocho bytes más sobre el peso que midió la FR y los mismos **249** renglones.
    expect(veces(puerto.join('\n'), 'withHuecos('), 'el pliegue se llama en el rpc y en el stream, y se define una vez').toBe(3);
    expect(linea(puerto, 167, 'state: withHuecos(event.state) }) });'), ':167: el fotograma del stream pasa por el pliegue').toContain('event.snapshot === true');
    expect(linea(puerto, 203, 'result: withHuecos({ ...(answer.result as Record<string, unknown>), appearance: storedAppearance() }) });'), ':203: el de `state` se pliega después de pegar el aspecto del navegador').toBeTruthy();
    linea(puerto, 243, 'function withHuecos(frame: unknown): unknown {');
    expect(linea(puerto, 246, "if (!huecos || typeof huecos !== 'object') return frame;"), ':246: un fotograma sin huecos no se toca').toBeTruthy();
    expect(tramo(puerto, 235, 242), 'el porqué del pliegue está escrito encima de la función').toContain('NativeSnapshot.java:545');
    expect(tramo(puerto, 235, 242)).toContain('bridge.ts:97');
  });

  it('la criba del contrato conoce el pliegue: la clave suelta no se cuela como campo del estado', () => {
    expect(veces(criba.join('\n'), "'appearance: { ...(puesto'"), 'la criba se deriva del propio puerto, no de una lista a mano').toBe(1);
    expect(criba.join('\n'), 'y sigue exigiendo que todo lo demás esté declarado').toContain('State no declara');
  });

  it('el puente sigue mezclando el parche de un golpe, que es por lo que el pliegue va en el puerto', () => {
    expect(envio.length - 1, 'bridge.ts cambió de renglón').toBe(137); // FT: el trabajo ajeno añade `WEB_TRANSFERS` y su puerta de 24 h: un renglón más.
    expect(linea(envio, 98, 'acceptState({ ...base, ...next, startupError: undefined });'), ':97: un parche con solo los huecos borraría el tema').toContain('...next');
  });

  it('el `state` del rpc sale con los huecos dentro de `appearance` y sin la clave suelta', async () => {
    const oido: string[] = [];
    const port = puertoDe({ id: '1', result: { ready: true, accountBackgrounds: HUECO } }, oido);
    await port.postMessage(JSON.stringify({ id: '1', method: 'state', params: {} }));
    const entregado = JSON.parse(oido[0]);
    expect(entregado.result.accountBackgrounds, 'la clave suelta no llega al puente').toBeUndefined();
    expect(entregado.result.appearance).toEqual({ ...storedAppearance(), accountBackgrounds: HUECO });
    port.close();
  });

  it('un fotograma del stream se pliega igual y conserva su marca de snapshot', async () => {
    const oido: string[] = [];
    const antes = FalsoStream.abiertos.length;
    const port = puertoDe({ id: '1', result: { ready: true } }, oido);
    await port.postMessage(JSON.stringify({ id: '1', method: 'connect', params: {} }));
    expect(FalsoStream.abiertos).toHaveLength(antes + 1);
    FalsoStream.abiertos[antes].emite({ type: 'state', snapshot: true, state: { chats: [], accountBackgrounds: HUECO } });
    const ultimo = JSON.parse(oido[oido.length - 1]);
    expect(ultimo.snapshot, 'la marca de snapshot viaja con el pliegue').toBe(true);
    expect(ultimo.state.chats, 'lo demás del fotograma se queda').toEqual([]);
    expect(ultimo.state.accountBackgrounds, 'la clave suelta no llega al puente').toBeUndefined();
    expect(ultimo.state.appearance, 'un fotograma sin aspecto propio se pliega sobre el del navegador').toEqual({ ...storedAppearance(), accountBackgrounds: HUECO });
    port.close();
    expect(FalsoStream.abiertos[antes].closed, 'cerrar el puerto cierra el flujo').toBe(true);
  });

  it('el aspecto del propio fotograma manda sobre el del navegador, y el hueco se le añade', async () => {
    const oido: string[] = [];
    const antes = FalsoStream.abiertos.length;
    const port = puertoDe({ id: '1', result: { ready: true } }, oido);
    await port.postMessage(JSON.stringify({ id: '1', method: 'connect', params: {} }));
    FalsoStream.abiertos[antes].emite({ type: 'state', state: { appearance: { theme: 'ocean', font: 15 }, accountBackgrounds: HUECO } });
    expect(JSON.parse(oido[oido.length - 1]).state.appearance).toEqual({ theme: 'ocean', font: 15, accountBackgrounds: HUECO });
    port.close();
  });

  it('un fotograma sin huecos no se toca: los parches de autenticación siguen igual', async () => {
    const oido: string[] = [];
    const antes = FalsoStream.abiertos.length;
    const port = puertoDe({ id: '1', result: { ready: true } }, oido);
    await port.postMessage(JSON.stringify({ id: '1', method: 'connect', params: {} }));
    FalsoStream.abiertos[antes].emite({ type: 'state', state: { ready: true } });
    expect(JSON.parse(oido[oido.length - 1])).toEqual({ event: 'state', state: { ready: true } });
    FalsoStream.abiertos[antes].emite({ type: 'auth', auth: { step: 'code' } });
    expect(JSON.parse(oido[oido.length - 1])).toEqual({ event: 'state', state: { auth: 'code', qrImage: '' } });
    port.close();
  });

  it('unos huecos que no son un objeto no borran el aspecto del aparato', async () => {
    const oido: string[] = [];
    const port = puertoDe({ id: '1', result: { ready: true, accountBackgrounds: null } }, oido);
    await port.postMessage(JSON.stringify({ id: '1', method: 'state', params: {} }));
    const entregado = JSON.parse(oido[0]);
    expect(entregado.result.appearance, 'un `null` donde no hay objeto no es un hueco').toEqual(storedAppearance());
    expect(entregado.result.accountBackgrounds, 'el puerto no inventa un objeto donde no lo hay').toBeNull();
    port.close();
  });
});

describe('el portón, los pesos y las fichas', () => {
  it('la criba no cobra ni una llamada ni un archivo: la FR no habla con TDLib', () => {
    expect(texto('../../../scripts/check-web-parity.mjs').split('\n').length - 1, 'check-web-parity.mjs cambió de renglón').toBe(168); // FS: la FS le añade el inventario de Android sin brazo web; ocho renglones, ninguna lista a mano.
    for (const archivo of ['rondaIV.test.ts', 'rondaV.test.ts', 'rondaVI.test.ts']) {
      expect(texto(`${apiDir}${archivo}`), `${archivo} dejó de contar los huecos`).toContain('824 llamadas en 43 archivos (460 tipos, 283 verbos de 1076)');
    }
    expect(texto('./rondaII.test.ts'), 'la suma del árbol no sube: no hay literal `_: ` nuevo').toContain("'llamadas `_:` del árbol').toBe(824)");
    expect(texto('./rondaII.test.ts'), 'la lista de la criba no crece: la FR no estrena archivo en el gateway').toContain("'la lista de la criba').toBe(43)");
  });

  it('la IV baja de ocho avisos sin proyección a siete y la III ya sabe que este tiene caso', () => {
    const cuatro = texto(`${apiDir}rondaIV.test.ts`);
    expect(cuatro, 'el aviso del fondo sale de la lista de la IV').toContain('los siete avisos que Android oye y el puente no');
    expect(cuatro.split('\n')[149], 'la prueba sigue en su renglón').toContain("it('los siete avisos que Android oye y el puente no, siguen sin proyección web'");
    expect(cuatro.split('\n')[149]).not.toContain('updateDefaultBackground');
    expect(cuatro, 'y su nombre no queda en la lista de los sin caso').not.toContain("'updateDefaultBackground'");
    const tres = texto(`${apiDir}rondaIII.test.ts`);
    expect(tres, 'la III conserva su negación de siempre').toContain('updateChatMessageAutoDeleteTime');
    expect(tres, 'y sabe que el del fondo ya tiene caso').toContain("case 'updateDefaultBackground': this.backgrounds().note(update);");
  });

  it('el despacho de la FP no tocó un byte y el andamio seguía fingiendo lo que el gateway no publicaba', () => {
    expect(bytes(`${apiDir}web-operations.ts`), 'el despacho no cambia con la FR').toBe(370_115); // FT: el trabajo ajeno de transferencias escribe 240 bytes encima del despacho sin abrir renglón.
    expect(texto(`${apiDir}web-operations.ts`).split('\n').length - 1, 'web-operations.ts cambió de renglón').toBe(5_506);
    expect(veces(andamio.join('\n'), 'accountBackgrounds'), '`preview.ts` los escribe una sola vez, dentro del aspecto').toBe(1);
    linea(andamio, 2_674, 'accountBackgrounds: { light: rows.find(row => row.selected && !row.dark), dark: rows.find(row => row.selected && row.dark) },');
  });

  it('la torre cede el turno y la ficha del lote está escrita', () => {
    expect(validacion).toContain('### Ronda FR web · el aviso del fondo por defecto baja al lienzo · 1 de diciembre de 2026');
    const ejecutado = validacion.split('## Ejecutado')[1]!.split('\n## ')[0]!;
    expect(ejecutado, 'el bullet de la ronda está en «Ejecutado»').toContain('(ronda FR)');
    const nuevo = torre.indexOf('Antes de FT, el bloque más reciente no baja código al gateway: le da la vuelta al cotejo de nombres y cuenta los'); // FT: el párrafo de la FS no se borra ni se reescribe: gana el prefijo con que cede el turno, como cedió el de la FR ante él.
    const cedido = torre.indexOf('Antes de FR, el bloque más reciente baja a la interfaz y al gateway la pregunta del canje (ronda FQ)');
    expect(nuevo, 'el párrafo nuevo de la torre').toBeGreaterThanOrEqual(0);
    expect(cedido, 'el párrafo de la FQ cede el turno').toBeGreaterThan(nuevo);
    expect(torre.split('\n').length - 1, 'la torre suma un renglón con el párrafo de la GA').toBe(1_108); // GA: la ronda añadió su párrafo al frente y cedió el de la FZ con su prefijo, sin borrar una palabra. // FZ: la ronda siguiente añadió su párrafo al frente y cedió el de la FY con su prefijo, sin borrar una palabra. // GB: y la GB añadió el suyo, también sin borrar una palabra. // GC: y la GC añadió el suyo, otro renglón y sin borrar una palabra. // GD: y la GD subió el suyo al frente, otro renglón.
    expect(bytes('../../../docs/web-tdlib.md'), 'la torre pesa lo que dice la ficha').toBe(236_449); // GA: el párrafo de la GA y el prefijo con que la FZ cede el turno suben la torre de 226.992 a 229.122 bytes. // GB: el párrafo de la GB la sube a 231.412. // GC: y el de la GC, con el prefijo con que la GB cede el turno, la sube de 231.412 a 233.509. // GD: y el de la GD, con el de la GC cediéndolo, de 233.509 a 236.449.
  });

  it('las dos carreras que la FP nombró quedan cerradas y se dice dónde', () => {
    const actual = torre.split('\n').find(fila => fila.startsWith('Antes de FS, el bloque más reciente baja al gateway el aviso del fondo por defecto')); // FT: el párrafo de la FR no cambió con la ronda: sigue cedido ante la FS, que a su vez cedió ante la FT.
    expect(actual, 'el párrafo de la FR').toBeTruthy();
    expect(actual!, 'la primera carrera: `slots()` sin consumidor').toContain('`slots()` ya tiene consumidor');
    expect(actual!, 'la segunda: el aviso sin caso').toContain('`UpdateDefaultBackground` ya tiene caso');
    expect(actual!, 'ningún par gateway↔interfaz queda frágil').toContain('ningún par gateway↔interfaz queda frágil');
    const historico = torre.split('\n').find(fila => fila.startsWith('Antes de FR, el bloque más reciente baja a la interfaz y al gateway la pregunta del canje (ronda FQ)'));
    expect(historico!, 'la frase de la FQ se queda en su párrafo histórico').toContain('siguen abiertas las dos carreras que la FP nombró');
    const fp = torre.split('\n').find(fila => fila.startsWith('Antes de FQ, el bloque más reciente baja al gateway los dos brazos de los fondos de la cuenta (ronda FP)'));
    expect(fp!, 'y la de la FP, en el suyo').toContain('las dos carreras que este lote deja nombradas sin cerrar');
  });

  it('los pesos nuevos y el paquete quedan escritos en la ficha', () => {
    for (const cifra of ['**16.032**', '**153.268**', '**27.305**', '**18.172**', '**9.205**']) {
      expect(validacion, `la ficha no registra ${cifra}`).toContain(cifra);
    }
    expect(validacion, 'la ficha nombra el bundle del corte').toContain('index-');
    expect(validacion, 'sigue sin viaje al miniPC: la FR no está desplegada').toContain('cero viaje al miniPC');
  });
});
