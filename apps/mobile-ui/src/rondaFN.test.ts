import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Ronda FN: los dos brazos de los alcances de notificación.
 *
 * **Qué pasaba.** `apps/api/src/telegram/web-operations.ts:3279-3286` (como estaba antes de este lote) leía solo
 * `notificationSettingsScopePrivateChats` y devolvía el `ScopeNotificationSettings` crudo de TDLib, mientras
 * `contract.ts:70-72` pide `{scopes,sounds}` con once claves por alcance: `NotificationScopesPanel.tsx:149` exige un
 * arreglo y la pantalla se caía a «No se pudieron leer los ajustes de notificación de Telegram.» sin que Telegram
 * hubiera fallado nada. La escritura era peor, y por eso este par era el único dañado de los cinco que dejó la FM: el
 * brazo leía `params.settings`, una clave que la pantalla nunca manda —`NotificationScopesPanel.tsx:177` envía
 * `patch`—, así que llegaba `{}` y `setScopeNotificationSettings` sustituye el objeto entero. Salía un alcance escrito
 * con las claves de fábrica, o un rechazo de TDLib antes de eso, y la pantalla respondía «Telegram no confirmó el
 * ajuste de notificación.» (`:180`) encima de un cambio ya intentado.
 *
 * **Por qué no se veía.** Al revés que en las rondas de formas anteriores: el andamio **sí** fingía los dos brazos
 * (`preview.ts`, `if (method === 'notify.scopes')` y `if (method === 'notify.scope.save')`), con la misma fusión
 * (`effective`), el mismo `false` al cambiar de cuenta y las mismas frases de rechazo. En desarrollo la pantalla se
 * comportaba como Android; el hueco estaba debajo, en el gateway, y `web-operations.test.ts` no tenía ni una prueba de
 * los dos brazos antes de esta ronda.
 *
 * **Qué se copia.** `ScopeSettings.java:14-242` sobre `NativeBridge.java:1462-1536`, entero, en
 * `apps/api/src/telegram/web-scopes.ts`: las tres lecturas encadenadas de `scopeStep:1467-1477`, la lista de sonidos
 * que puede faltar (`savedSounds:1479-1489`), las guardas de `saveScopeSettings:1490-1507` en su orden —cuenta,
 * alcance, parche, lectura fresca y sonidos solo si se toca un sonido—, `prepareScope:1509-1529` con su
 * `ScopeSettings.merge:99-117`, la negativa de `changes.length()==0` (`:1520`) y la fila salida de la releída
 * (`:1526`, `respondScope:1530-1536`). **La fusión es la guarda** (`ScopeSettings.java:9-12`): se parte de lo que
 * Telegram acaba de contestar y solo viaja lo tocado, y las claves del parche se rechazan (`:104-106`) en vez de
 * ignorarse.
 *
 * **Qué no viaja.** El cuadro de `confirmScope:1537-1550`, porque en la web la confirmación ya existe: el bloque
 * «Cambiará» de `NotificationScopesPanel.tsx:110-121` redacta las mismas frases con `scopeSettings.ts` y no dispara la
 * escritura si no hay nada que cambiar. Con él cae la segunda lectura de `:1522` —la que descarta el cambio si el
 * ajuste se movió mientras se leía el diálogo—, porque sin diálogo no hay delay entre leer y escribir. Lo que sí viaja
 * es el `false` de `:1493`, que la pantalla lee en `:179` como «Cancelado. En Telegram no ha cambiado ningún ajuste.».
 *
 * **Cero cuenta real.** La escritura está probada contra el `invoke` falseado del archivo de prueba; no se abrió
 * sesión ni se mandó un `setScopeNotificationSettings` a Telegram.
 */

const texto = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const bytes = (path: string) => readFileSync(new URL(path, import.meta.url)).length;
const veces = (fuente: string, aguja: string) => fuente.split(aguja).length - 1;
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const apiDir = '../../api/src/telegram/';

const puente = texto(`${javaDir}NativeBridge.java`).split('\n');
const alcances = texto(`${javaDir}ScopeSettings.java`).split('\n');
const tdapi = texto('../../mobile/android/tdlib/vendor/java/org/drinkless/tdlib/TdApi.java').split('\n');
const operaciones = texto(`${apiDir}web-operations.ts`).split('\n');
const espejo = texto(`${apiDir}web-scopes.ts`).split('\n');
const pruebaOperaciones = texto(`${apiDir}web-operations.test.ts`).split('\n');
const contrato = texto('./contract.ts').split('\n');
const puntero = texto('./scopeSettings.ts').split('\n');
const pantalla = texto('./NotificationScopesPanel.tsx').split('\n');
const andamio = texto('./preview.ts');
const validacion = texto('../../../docs/validation.md');
const torre = texto('../../../docs/web-tdlib.md');

const linea = (filas: string[], at: number, aguja: string) => {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  expect(fila, `el renglón ${at} dejó de decir: ${aguja}`).toContain(aguja);
  return fila!;
};
const tramo = (filas: string[], desde: number, hasta: number) => filas.slice(desde - 1, hasta).join('\n');

/** Las once claves de `contract.ts:70`, en el orden en que las escribe `ScopeSettings.java:51-61`. */
const FILA = ['scope', 'muted', 'muteFor', 'sound', 'preview', 'muteStories', 'storyDefault', 'storySound', 'storyPoster', 'quietPinned', 'quietMentions'];

describe('el puente: tres lecturas seguidas, una fusión y una fila', () => {
  it('los dos nombres del despacho caen en los dos métodos de siempre', () => {
    expect(puente.length - 1, 'NativeBridge.java cambió de renglón').toBe(5613);
    linea(puente, 523, 'case "notify.scopes":scopeSettings(p,a);break;');
    linea(puente, 524, 'case "notify.scope.save":saveScopeSettings(p,a);break;');
  });

  it('la lectura encadena los tres alcances y tolera que la lista de sonidos falte', () => {
    linea(puente, 1465, 'scopeStep(a,0,new JSONArray());');
    linea(puente, 1468, 'if(index>=ScopeSettings.IDS.length){savedSounds(a,scopes);return;}');
    linea(puente, 1470, 'perform(new TdApi.GetScopeNotificationSettings(scope),a,value->{');
    linea(puente, 1473, 'if(row!=null)scopes.put(row);');
    linea(puente, 1474, '}catch(Exception invalid){a.fail("No se pudieron leer los ajustes de notificación de Telegram.");return;}');
    linea(puente, 1482, 'try{a.ok(object("scopes",scopes,"sounds",ScopeSettings.sounds(list)));}');
    linea(puente, 1486, 'try{a.ok(object("scopes",scopes,"sounds",new JSONArray()));}');
  });

  it('la escritura valida en el orden del puente: cuenta, alcance, parche, lectura y sonidos', () => {
    linea(puente, 1493, 'if(p.has("accountId")&&BridgePolicy.id(p,"accountId")!=session.selfId){a.ok(false);return;}');
    linea(puente, 1496, 'if(scope==null){a.fail("Ese tipo de chat no corresponde a ninguno de los ajustes de Telegram.");return;}');
    linea(puente, 1497, 'final JSONObject patch=p.optJSONObject("patch");');
    linea(puente, 1498, 'if(patch==null||patch.length()==0){a.fail("No hay ningún ajuste que cambiar.");return;}');
    linea(puente, 1499, 'perform(new TdApi.GetScopeNotificationSettings(scope),a,current->{');
    linea(puente, 1500, 'if(patch.has("sound")||patch.has("storySound"))session.perform(new TdApi.GetSavedNotificationSounds(),list->{');
    linea(puente, 1504, '},ignored->{a.fail("No se pudo comprobar la lista de sonidos que Telegram guarda en esta cuenta.");});');
    linea(puente, 1505, 'else prepareScope(a,scope,patch,current,new JSONArray());');
  });

  it('`prepareScope` escribe el objeto entero y la fila sale de la releída', () => {
    linea(puente, 1513, 'next=ScopeSettings.merge(current,patch,ScopeSettings.allowed(sounds));');
    linea(puente, 1520, 'if(changes.length()==0){a.fail("No hay ningún ajuste que cambiar.");return;}');
    linea(puente, 1524, 'perform(new TdApi.SetScopeNotificationSettings(scope,next),a,ignored->{');
    linea(puente, 1526, 'perform(new TdApi.GetScopeNotificationSettings(scope),a,updated->respondScope(a,scope,updated));');
    linea(puente, 1533, 'if(row==null){a.fail("No se pudieron leer los ajustes de notificación de Telegram.");return;}');
    // El diálogo es la única parte que no baja: lo hace la pantalla por su cuenta.
    linea(puente, 1543, 'Dialogs.builder(activity).setTitle("Ajustes de notificación")');
    linea(puente, 1546, '.setPositiveButton("Aplicar en Telegram",(d,w)->{');
  });

  it('`ScopeSettings.java` pone los techos, los centinelas y los tres nombres', () => {
    expect(alcances.length - 1, 'ScopeSettings.java cambió de renglón').toBe(242);
    linea(alcances, 15, 'static final int MAX_MUTE = Integer.MAX_VALUE;');
    linea(alcances, 16, 'static final long DEFAULT_SOUND = -1L;');
    linea(alcances, 17, 'static final long SILENT = 0L;');
    linea(alcances, 18, 'static final int MAX_SOUNDS = 64;');
    linea(alcances, 19, 'static final int MAX_TITLE = 64;');
    linea(alcances, 20, 'static final String[] IDS = {"private", "group", "channel"};');
    linea(alcances, 9, 'La fusión es la guarda real: `SetScopeNotificationSettings` sustituye el objeto completo, así que');
    linea(alcances, 104, '// Rechazar en vez de ignorar: una clave mal escrita no puede volverse un cambio silencioso.');
    linea(alcances, 105, 'if (!known(key)) throw new IllegalArgumentException("Ese ajuste no corresponde a ninguno de Telegram.");');
    expect(veces(puente.join('\n'), 'a.fail("No hay ningún ajuste que cambiar.")'), 'el puente niega el parche vacío y el que no cambia nada').toBe(2); // `:1498` y `:1520`
    expect(veces(alcances.join('\n'), '"No hay ningún ajuste que cambiar."'), 'la fusión niega además el objeto sin claves').toBe(1); // `:100`
    expect(veces(espejo.join('\n'), 'rechazo(SCOPE_NOTHING)'), 'el espejo cubre las tres negativas con una sola frase').toBe(3);
  });
});

describe('el espejo web: el módulo nuevo y los dos brazos que delegan', () => {
  it('`web-scopes.ts` pesa lo medido y abre con las tres importaciones de siempre', () => {
    expect(espejo.length - 1, 'web-scopes.ts cambió de renglón').toBe(241);
    expect(bytes(`${apiDir}web-scopes.ts`), 'el espejo pesa lo que dice la ficha').toBe(15_363);
    linea(espejo, 1, "import { TelegramGatewayError } from './tdlib';");
    linea(espejo, 2, "import type { TdValue } from './web-text'; import { recorta } from './web-text';");
    linea(espejo, 3, "import { ownerProblem } from './web-account-safety';");
  });

  it('las tres formas de TDLib y ninguna inventada, con su renglón en el `TdApi`', () => {
    linea(espejo, 89, "if (id === 'private') return { _: 'notificationSettingsScopePrivateChats' }; // `TdApi.java:57532`");
    linea(espejo, 90, "if (id === 'group') return { _: 'notificationSettingsScopeGroupChats' }; // `:57557`");
    linea(espejo, 91, "if (id === 'channel') return { _: 'notificationSettingsScopeChannelChats' }; // `:57582`");
    linea(tdapi, 57532, 'public static class NotificationSettingsScopePrivateChats extends NotificationSettingsScope');
    linea(tdapi, 57557, 'public static class NotificationSettingsScopeGroupChats extends NotificationSettingsScope {');
    linea(tdapi, 57582, 'public static class NotificationSettingsScopeChannelChats extends NotificationSettingsScope');
    linea(tdapi, 75627, 'public static class ScopeNotificationSettings extends Object {');
    linea(tdapi, 134028, 'public static class GetSavedNotificationSounds extends Function<NotificationSounds> {');
    linea(tdapi, 134086, 'public static class GetScopeNotificationSettings extends Function<ScopeNotificationSettings');
    linea(tdapi, 155204, 'public static class SetScopeNotificationSettings extends Function<Ok> {');
  });

  it('la fila del alcance trae las once claves del contrato, en su orden', () => {
    linea(espejo, 97, 'if (!SCOPE_IDS.includes(id as (typeof SCOPE_IDS)[number]) || !value) return undefined;');
    linea(espejo, 101, 'muted: muteFor > 0,'); // `ScopeSettings.java:52`: lo mudo sale del tiempo restante
    linea(espejo, 106, 'storyDefault: bandera(value.use_default_mute_stories),');
    const escritas = [...tramo(espejo, 99, 111).matchAll(/^\s{4}([a-zA-Z]+):/gm)].map(match => match[1]!);
    expect(escritas, 'ni una clave más ni una menos que `contract.ts:70`').toEqual(FILA);
    expect(veces(tramo(espejo, 96, 112), 'bandera('), 'los seis conmutadores salen de la misma criba').toBe(6);
  });

  it('`-1` y `0` no son candidatos, el título se poda y el tope son sesenta y cuatro', () => {
    linea(espejo, 118, 'if (!sound || rows.length >= SCOPE_SOUNDS_MAX) continue;');
    linea(espejo, 120, "if (!id || id === SCOPE_DEFAULT_SOUND || id === SCOPE_SILENT_SOUND || id.startsWith('-')) continue;");
    linea(espejo, 121, "rows.push({ id, title: recorta(typeof sound.title === 'string' ? sound.title : '', SCOPE_TITLE_MAX), duration: Math.max(0, entero(sound.duration, 0)) });");
    expect(veces(espejo.join('\n'), 'scopeSounds('), 'la lista se funde en la lectura y en la escritura').toBe(3);
    expect(veces(espejo.join('\n'), 'SCOPE_SOUNDS_MAX'), 'un solo techo de sonidos').toBe(2);
  });

  it('la fusión copia de la lectura y rechaza la clave que no es de Telegram', () => {
    linea(espejo, 165, 'for (const clave of names) if (!scopeKnown(clave)) rechazo(SCOPE_BAD_KEY); // `:104-106`');
    linea(espejo, 166, 'const muteFor = patch.muteFor !== undefined || patch.muted !== undefined ? scopeMuteFor(patch) : Math.max(0, entero(current.mute_for, 0));');
    linea(espejo, 172, 'use_default_mute_stories: bandera(current.use_default_mute_stories),'); // la clave que la pantalla no gestiona
    const cable = [...tramo(espejo, 168, 177).matchAll(/^ {4}([a-z_]+):/gm)].map(match => match[1]!);
    expect(cable, 'el marcador y los nueve campos de `TdApi.java:75627`').toEqual(['_', 'mute_for', 'sound_id', 'show_preview', 'use_default_mute_stories', 'mute_stories', 'story_sound_id', 'show_story_poster', 'disable_pinned_message_notifications', 'disable_mention_notifications']);
    expect(cable.slice(1).every((campo) => /^[a-z][a-z_]*$/.test(campo)), 'al gateway le hablan en `snake_case`').toBe(true);
  });

  it('los dos brazos delegan sin mover su renglón y el puente ya no escribe literales', () => {
    linea(operaciones, 3289, "case 'notify.scopes': {");
    linea(operaciones, 3291, 'ownerGuard(context, params); return await scopesRead(invoke);');
    linea(operaciones, 3293, "case 'notify.scope.save': {");
    linea(operaciones, 3295, 'return await scopeSave(invoke, params, context.selfId());');
    expect(veces(operaciones.join('\n'), 'return await scopesRead(invoke);'), 'una sola delegación de lectura').toBe(1);
    expect(veces(operaciones.join('\n'), 'scopeSave(invoke, params'), 'una sola delegación de escritura').toBe(1);
    expect(veces(operaciones.join('\n'), "case 'notify."), 'los brazos de avisos son dos').toBe(2);
    expect(veces(operaciones.join('\n'), 'notificationSettingsScope'), 'ningún alcance se nombra ya en el despacho').toBe(0);
    expect(veces(operaciones.join('\n'), 'params.settings'), 'la clave inventada desapareció del árbol').toBe(0);
  });

  it('pesa lo medido y las agujas de las rondas anteriores siguen en su renglón', () => {
    expect(operaciones.length - 1).toBe(5528); // FN: los dos brazos caben en los ocho renglones que ya ocupaban. La FO baja los dos brazos del estado emoji y de la comunidad por debajo de `giftCodeCreator`: 82 renglones y 5.260 bytes. FP: los dos brazos caben en los renglones que ya ocupaban y sus dos ayudantes bajan de `communityStatsDto`: 46 renglones y 3.919 bytes. FQ: el canje pregunta dentro de la ficha y su brazo baja dieciocho renglones nuevos (1.696 bytes) por debajo de la última aguja citada.
    expect(bytes(`${apiDir}web-operations.ts`)).toBe(372717); // FN: 239 bytes y ni un renglón movido. La FO baja los dos brazos del estado emoji y de la comunidad por debajo de `giftCodeCreator`: 82 renglones y 5.260 bytes. FP: lo mismo en bytes. FQ: el canje pregunta dentro de la ficha y su brazo baja dieciocho renglones nuevos (1.696 bytes) por debajo de la última aguja citada.FT: el trabajo ajeno de transferencias escribe 240 bytes encima del despacho sin abrir renglón.
    linea(operaciones, 27, "import { scopeSave, scopesRead } from './web-scopes';");
    linea(operaciones, 2640, 'const target = await forumChat(context, params)'); // FK
    linea(operaciones, 5250, 'async function forumChat(context: WebOperationContext, params: TdValue): Promise<string> {');
    linea(operaciones, 5268, 'async function premiumStateDto(context: WebOperationContext): Promise<TdValue> {');
    linea(operaciones, 5296, 'async function premiumStickersDto(context: WebOperationContext): Promise<TdValue> {');
    linea(operaciones, 5314, 'function customEmojiSearchDto(context: WebOperationContext, result: TdValue): TdValue[] {');
    linea(operaciones, 5353, 'async function giftCodeCreator(context: WebOperationContext, sender: TdValue): Promise<string> {');
    linea(operaciones, 5360, '}');
  });
});

describe('la pantalla y el contrato: once claves, nueve parches y dos centinelas', () => {
  it('el contrato compartido declara la fila, el sonido y el par', () => {
    expect(contrato.length - 1, 'contract.ts cambió de renglón').toBe(256);
    const once = [...linea(contrato, 70, 'export interface ScopeSettings {').matchAll(/([a-zA-Z]+):/g)].map(match => match[1]!);
    expect(once, 'las once del contrato son las once del espejo').toEqual(FILA);
    linea(contrato, 71, 'export interface NotificationSound { id:string; title:string; duration:number }');
    linea(contrato, 72, 'export interface NotificationScopes { scopes:ScopeSettings[]; sounds:NotificationSound[] }');
  });

  it('el cliente criba las nueve claves del parche y conoce los dos centinelas', () => {
    expect(puntero.length - 1, 'scopeSettings.ts cambió de renglón').toBe(154);
    linea(puntero, 3, 'export const INDEFINITE = 2_147_483_647;');
    linea(puntero, 4, "export const DEFAULT_SOUND = '-1';");
    linea(puntero, 5, "export const SILENT_SOUND = '0';");
    const claves = [...linea(puntero, 22, 'export const PATCH_KEYS = ').matchAll(/'([a-zA-Z]+)'/g)].map(match => match[1]!);
    const delEspejo = [...linea(espejo, 64, 'export const SCOPE_KEYS = ').matchAll(/'([a-zA-Z]+)'/g)].map(match => match[1]!);
    expect(claves, 'el panel y el gateway criban las mismas nueve').toEqual(delEspejo);
    expect(claves.includes('storyDefault'), 'la clave que la pantalla no gestiona sigue fuera del parche').toBe(false);
  });

  it('el panel manda `patch`, no `settings`, y exige la fila de su alcance', () => {
    expect(pantalla.length - 1, 'NotificationScopesPanel.tsx cambió de renglón').toBe(233);
    linea(pantalla, 147, "const result = await request<NotificationScopes>('notify.scopes', { accountId: owner.current });");
    linea(pantalla, 149, "if (!result || !Array.isArray(result.scopes) || !result.scopes.length) throw new Error('No se pudieron leer los ajustes de notificación de Telegram.');");
    linea(pantalla, 152, "if (absent.length) setError(`Telegram no devolvió los ajustes de ${absent.map(id => SCOPE_TITLES[id]).join(', ')}.`);");
    linea(pantalla, 177, "const applied = await request<ScopeSettings | false>('notify.scope.save', { scope: scope.scope, patch, accountId: owner.current });");
    linea(pantalla, 180, "if (!applied || typeof applied !== 'object' || applied.scope !== scope.scope) throw new Error('Telegram no confirmó el ajuste de notificación.');");
    expect(veces(pantalla.join('\n'), 'params.settings'), 'la clave que el puente no lee nunca estuvo en la pantalla').toBe(0);
    expect(veces(pantalla.join('\n'), "'notify.scope.save'"), 'una sola escritura por alcance').toBe(1);
  });

  it('la confirmación de Android vive en el bloque «Cambiará», que no dispara si no hay nada que cambiar', () => {
    linea(pantalla, 110, '{changes.length > 0 && <div className="scope-pending">');
    linea(pantalla, 111, "<p>{t('Cambiará')}: {changes.map(item => t(item)).join(', ')}.</p>");
    linea(pantalla, 114, 'disabled={working || !!problem} onClick={onSave}');
    linea(pantalla, 115, "<span>{t('Aplicar en Telegram')}</span>");
    expect(veces(pantalla.join('\n'), "'Aplicar en Telegram'"), 'el botón copia el rótulo del diálogo nativo').toBe(1);
  });
});

describe('el andamio: por qué esto se veía perfecto en desarrollo', () => {
  it('`preview.ts` ya fingía los dos brazos con la fusión de Java', () => {
    expect(veces(andamio, "if (method === 'notify.scopes') {"), 'el andamio finge la lectura').toBe(1);
    expect(veces(andamio, "if (method === 'notify.scope.save') {"), 'y la escritura').toBe(1);
    expect(andamio).toContain("if (!current) throw new Error('Ese tipo de chat no corresponde a ninguno de los ajustes de Telegram.');");
    expect(andamio).toContain("if (String(params.accountId ?? '') !== state.selfId) return false;");
    expect(andamio).toContain("if (!pendingChanges(current, patch, savedSounds).length) throw new Error('No hay ningún ajuste que cambiar.');");
    expect(andamio).toContain('const next = effective(current, patch);'); // `ScopeSettings.merge`, escrita en TypeScript
    // La numeración de `preview.ts` la mueve cada ronda de interfaz, así que las agujas son de contenido.
  });
});

describe('la prueba del gateway: nueve casos bajo el bloque de la FM', () => {
  it('`web-operations.test.ts` cubre la pareja en nueve pruebas', () => {
    expect(pruebaOperaciones.length - 1).toBe(5497); // FN: nueve casos nuevos por debajo del bloque de la FM, que sigue en 4.918-5.037. La FO escribe nueve pruebas de la pareja por debajo del bloque de la FN: 142 renglones y 14.132 bytes. FP: la FP añade su bloque de nueve casos: 125 renglones; FP: la FP une su import en el renglón de arriba y baja un renglón. FQ: las cuatro pruebas del canje, por debajo del bloque de la FP: 30 renglones y 2.273 bytes.
    expect(bytes(`${apiDir}web-operations.test.ts`)).toBe(402663); // FN: lo mismo en bytes. La FO escribe nueve pruebas de la pareja por debajo del bloque de la FN: 142 renglones y 14.132 bytes. FP: lo mismo en bytes: 12.213. FQ: las cuatro pruebas del canje, por debajo del bloque de la FP: 30 renglones y 2.273 bytes.FT: el trabajo ajeno añade dos bytes a la prueba del despacho.
    linea(pruebaOperaciones, 5051, "describe('ronda FN · los ajustes que Telegram guarda por tipo de chat', () => {");
    const bloque = tramo(pruebaOperaciones, 5051, 5_170);
    expect(veces(bloque, '  it('), 'nueve pruebas').toBe(9);
    expect(bloque).toContain("expect(Object.keys(answer.scopes[0]), 'ni una clave más que las once del contrato').toEqual(FILA);");
    expect(bloque).toContain("'notificationSettingsScopePrivateChats', 'notificationSettingsScopeGroupChats', 'notificationSettingsScopeChannelChats',");
    expect(bloque).toContain("expect(limpia.sounds.length, 'sesenta y cuatro y ni uno más').toBe(64);");
    expect(bloque).toContain("expect(aplicar.mock.calls.map(([q]) => q._), 'leer, escribir y releer (`NativeBridge.java:1499-1526`)').toEqual(['getScopeNotificationSettings', 'setScopeNotificationSettings', 'getScopeNotificationSettings']);");
    expect(bloque).toContain("expect(veces(aplicar, 'setScopeNotificationSettings'), '`NativeBridge.java:1520`: sin diferencia no hay orden que mandar').toBe(0);");
    expect(bloque).toContain("expect(veces(aplicar, 'getScopeNotificationSettings'), '`ScopeSettings.java:23-29`: un alcance inventado no llega a preguntarse').toBe(1);");
  });

  it('los bloques de la FK, la FL y la FM no se movieron', () => {
    linea(pruebaOperaciones, 4818, "describe('la guarda del foro es la del puente', () => {");
    linea(pruebaOperaciones, 4856, "describe('los dos brazos de Premium salen con la forma que pinta la pantalla', () => {");
    linea(pruebaOperaciones, 4930, "describe('la búsqueda de emojis y el plan de regalo salen con la forma de la pantalla', () => {");
    expect(veces(pruebaOperaciones.join('\n'), "'notify.scope.save'"), 'la escritura, en seis casos').toBe(12);
    expect(veces(pruebaOperaciones.join('\n'), "'notify.scopes'"), 'la lectura, en cuatro').toBe(5);
  });
});

describe('el portón y las fichas', () => {
  it('el cotejo sube lo que sube: diez llamadas nuevas del espejo y cuatro que deja el puente', () => {
    for (const archivo of ['rondaIV.test.ts', 'rondaV.test.ts', 'rondaVI.test.ts']) {
      expect(texto(`${apiDir}${archivo}`), `${archivo} dejó de contar los alcances`).toContain('835 llamadas en 44 archivos (467 tipos, 287 verbos de 1076)'); // La FO sube el cotejo con las dos lecturas nuevas del estado emoji, su segunda `getCustomEmojiStickers` y los dos tipos que traen. FP: el cotejo sube a 822 llamadas en 43 archivos: cuatro del espejo, dos del brazo, y se cae la `setChatBackground`.
    }
    expect(texto('./rondaII.test.ts'), 'la suma del árbol').toContain("'llamadas `_:` del árbol').toBe(835)"); // La FO sube el cotejo con las dos lecturas nuevas del estado emoji, su segunda `getCustomEmojiStickers` y los dos tipos que traen. FP: la FP suma las seis llamadas del espejo y del brazo y resta la del chat.
    expect(texto('./rondaII.test.ts'), 'el archivo nuevo está registrado').toContain("'archivos del gateway con llamadas TDLib').toBe(29)"); // FP: la FP estrena `web-backgrounds.ts`, que escribe cuatro.
    expect(texto('./rondaII.test.ts'), 'la lista de la criba cuenta el espejo').toContain("'la lista de la criba incluye el módulo WebRTC').toBe(44)"); // FP: la criba registra el espejo de los fondos.
    expect((espejo.join('\n').match(/_:\s*'/g) ?? []).length, 'el espejo escribe diez llamadas').toBe(10);
    expect(texto('./rondaFM.test.ts'), 'la FM sigue midiendo su propio bloque').toContain('835 llamadas en 44 archivos (467 tipos, 287 verbos de 1076)'); // La FO sube el cotejo con las dos lecturas nuevas del estado emoji, su segunda `getCustomEmojiStickers` y los dos tipos que traen. FP: el cotejo sube a 822 llamadas en 43 archivos: cuatro del espejo, dos del brazo, y se cae la `setChatBackground`.
  });

  it('la ficha de la ronda existe y la torre cede el turno', () => {
    expect(validacion).toContain('### Ronda FN web · los dos brazos de los alcances salen con la forma del panel · 30 de noviembre de 2026');
    const ejecutado = validacion.split('## Ejecutado')[1]!.split('\n## ')[0]!;
    expect(ejecutado).toContain('(ronda FN)');
    const nuevo = torre.indexOf('Antes de FO, el bloque más reciente baja al gateway los dos brazos de los alcances de notificación (ronda FN)'); // FO: el párrafo cede el turno y baja a su renglón histórico.
    const cedido = torre.indexOf('Antes de FN, el bloque más reciente baja al gateway la forma de la búsqueda de emojis y del regalo (ronda FM)');
    expect(nuevo, 'el párrafo nuevo de la torre').toBeGreaterThanOrEqual(0);
    expect(cedido, 'el párrafo de la FM cede el turno').toBeGreaterThan(nuevo);
  });

  it('la deuda que FN deja escrita son los cuatro pares frágiles que quedan', () => {
    const parrafo = torre.split('\n').find(fila => fila.startsWith('Antes de FO, el bloque más reciente baja al gateway los dos brazos de los alcances de notificación (ronda FN)')); // FO: el mismo párrafo, ya con el turno cedido.
    expect(parrafo, 'el párrafo de la FN').toBeTruthy();
    for (const par of ['groups.stats', 'premium.gift.apply', 'backgrounds.list', 'emojiStatus.options']) {
      expect(parrafo!, `la deuda de ${par} sigue nombrada`).toContain(par);
    }
    expect(parrafo!, 'los alcances ya no son deuda').toContain('cuatro pares gateway↔interfaz siguen frágiles');
    expect(veces(parrafo!, 'siguen frágiles** —'), 'cuatro, no cinco').toBe(1);
    expect(torre).toContain('cinco pares gateway↔interfaz siguen frágiles'); // FM: su frase se queda en su párrafo histórico
  });
});
