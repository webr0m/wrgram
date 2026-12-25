import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { storedAppearance } from './web-appearance';

/**
 * Ronda DS: el panel de aspecto por fin manda en el navegador.
 *
 * **Qué faltaba.** `NativeBridge.java:692-693` resuelve `appearance` y `appearance.systemPalette` escribiendo en
 * `SharedPreferences` (`:3137`) y leyendo los recursos de Material You (`:3188-3196`); `:750` encima niega el
 * estado de escritura cuando el ajuste está apagado. La pantalla existe desde hace rondas —`AppearanceSettings.tsx`
 * llama a los dos nombres— y Windows tiene quien los atienda (`desktopScope.ts:54`), pero en la web no los
 * resolvía nadie: el `POST /v1/telegram/rpc` no los conoce y el puente devolvía el despacho vacío, así que ningún
 * tema, ningún tamaño de letra y ningún fondo se aplicaban. Medido antes de esta ronda: los dos nombres estaban
 * entre las treinta invocaciones literales fuera de todo transporte.
 *
 * **Qué se prueba aquí.** Que las veinte claves de `Palette.IDS`, los doce a veinticuatro de letra, los cuatro
 * caracteres de la navegación, las seis acciones de gesto, los cien chats con sus ocho mil bytes y los veinte
 * temas con sus treinta y dos kilobytes son los mismos números en los dos lados; que los valores con los que
 * arranca la web son los que proyecta `NativeSnapshot.java:540`; que `state` sale del puerto con el aspecto
 * pegado, que `typing` se corta antes de subir y que apagarlo corta el que estaba en vuelo, como `:3185`.
 *
 * **Lo que no viaja.** `applyThemeBars()` (`:3186` y `ShellActivity.java:399`), que en Android pinta la barra de
 * estado y la de navegación: el navegador no tiene barras que pintar y el tema ya se aplica solo sobre el
 * documento (`App.tsx:468`). `accountBackgrounds` (`NativeSnapshot.java:545`), que son los fondos en la nube de la
 * cuenta y ya viajan con sus propios verbos, no con las preferencias del aparato. El `SDK_INT<31` de `:3189`: aquí
 * la negativa es no conocer `AccentColor`, y sale con su propia frase. Y el tono `system_accent2_700`, que en CSS
 * no existe: la burbuja propia se mezcla con `blend`, la misma derivación de los temas personalizados.
 */

const rows = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const text = (path: string) => rows(path).join('\n');
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const puente = rows(`${javaDir}NativeBridge.java`);
const fotos = rows(`${javaDir}NativeSnapshot.java`);
const politica = rows(`${javaDir}BridgePolicy.java`);
const paleta = rows(`${javaDir}Palette.java`);
const cascara = rows(`${javaDir}ShellActivity.java`);
const listado = rows(`${javaDir}MainActivity.java`);
const aspecto = rows('./web-appearance.ts');
const navegador = rows('./web-browser.ts');
const puerto = rows('./httpPort.ts');
const contrato = text('./contract.ts');
const pantalla = text('./AppearanceSettings.tsx');
const aplicacion = rows('./App.tsx');
const alcance = text('./desktopScope.ts');

/** Leo la línea citada, para que un número suelto no valga como prueba. */
function linea(filas: string[], at: number, aguja: string): string {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  if (fila === undefined) throw new Error(`Falta la línea ${at}`);
  expect(fila, `línea ${at}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}

describe('la regla, copiada del archivo de Android', () => {
  it('los tres casos del despacho caen sobre su línea', () => {
    linea(puente, 692, 'case "appearance":appearance(p);schedule();a.ok(true);break;');
    linea(puente, 693, 'case "appearance.systemPalette":systemPalette(p,a);break;');
    linea(puente, 750, 'case "typing":if(prefs.getBoolean("typing",true))session.typing(p.getBoolean("active"));a.ok(true);break;');
    linea(politica, 17, 'METHODS.add("appearance.systemPalette");');
    expect(politica[11]).toContain('"appearance"');
    // El archivo de preferencias se llama igual en los dos lados del puente.
    linea(listado, 100, 'getSharedPreferences("appearance", MODE_PRIVATE)');
    linea(puente, 3137, 'SharedPreferences.Editor edit=prefs.edit();');
  });

  it('los veinte nombres de tema son los mismos, sin inventar ni perder ninguno', () => {
    const java = paleta.slice(9, 14).join(' ');
    const ids = [...java.matchAll(/"([a-z0-9-]+)"/g)].map(match => match[1]);
    expect(ids, 'Palette.java:10-14').toHaveLength(20);
    linea(puente, 3138, 'if(p.has("theme")){String theme=BridgePolicy.text(p,"theme",20);if(!Arrays.asList(Palette.IDS).contains(theme))');
    linea(politica, 61, 'static String text(JSONObject params,String key,int maximum)');
    const web = text('./themes.ts');
    const preselecciones = [...web.matchAll(/^  preset\('([a-z0-9-]+)'/gm)].map(match => match[1]);
    expect([...preselecciones, 'custom'].sort()).toEqual([...ids].sort());
    linea(aspecto, 17, "const isTheme = (id: unknown): boolean => id === 'custom' || presetById(id) !== undefined;");
  });

  it('las cuatro listas cortas y los dos topes de letra', () => {
    linea(puente, 3139, 'if(p.has("font")){int font=p.getInt("font");if(font<12||font>24)');
    linea(puente, 3140, 'if(!Arrays.asList("system","serif","mono","rounded").contains(family))');
    linea(puente, 3141, 'if(!Arrays.asList("none","dots","grid","aurora").contains(wallpaper))');
    linea(puente, 3142, 'throw new IllegalArgumentException("Navegación no válida.")');
    linea(puente, 3143, 'for(String key:new String[]{"compact","typing","enter","auto","adsBanner"})');
    linea(aspecto, 23, 'const FONT_MIN = 12;');
    linea(aspecto, 24, 'const FONT_MAX = 24;');
    linea(aspecto, 18, "const FONT_FAMILIES = ['system', 'serif', 'mono', 'rounded'];");
    linea(aspecto, 19, "const WALLPAPERS = ['none', 'dots', 'grid', 'aurora'];");
    linea(aspecto, 137, "if (navigation !== 'bar' && navigation !== 'side') throw new Error('Navegación no válida.');");
    linea(aspecto, 140, "for (const key of ['compact', 'typing', 'enter', 'auto'] as const) {");
  });

  it('los gestos, el mapa por chat y los temas guardados, con sus cifras', () => {
    linea(puente, 3151, 'if(!side.matches("left|right")||!gestures.optString(side,"").matches("none|reply|menu|copy|forward|select")');
    linea(puente, 3160, 'if(chats.length()>100||chats.toString().length()>8192)');
    linea(puente, 3164, 'if(chat.isEmpty()||chat.length()>24||theme.isEmpty()||theme.length()>64)');
    linea(puente, 3172, 'if(!Palette.valid(json))');
    linea(puente, 3179, 'if(themes.length()>20||themes.toString().length()>32768)');
    linea(paleta, 78, 'json.length() > 16384');
    linea(aspecto, 25, 'const CHAT_ID_MAX = 24;');
    linea(aspecto, 26, 'const CHAT_THEME_MAX = 64;');
    linea(aspecto, 27, 'const CHAT_THEMES = 100;');
    linea(aspecto, 28, 'const CHAT_THEMES_BYTES = 8192;');
    linea(aspecto, 29, 'const CUSTOM_BYTES = 16384;');
    linea(aspecto, 30, 'const CUSTOM_THEMES_BYTES = 32768;');
    // El tope de veinte no se copia: se toma de la misma constante que ya usa el administrador de temas.
    expect(text('./themes.ts')).toContain('export const MAX_CUSTOM_THEMES = 20;');
    linea(aspecto, 69, 'function gestureSides(value: unknown): { left: string; right: string } | null {');
    linea(aspecto, 58, 'function chatThemeMap(value: unknown): Record<string, string> {');
  });

  it('lo que se borra se borra, como los `edit.remove` del puente', () => {
    linea(puente, 3146, 'if(raw==null||raw==JSONObject.NULL)edit.remove("gestures");');
    linea(puente, 3157, 'if(map==null||map==JSONObject.NULL)edit.remove("chatThemes");');
    linea(puente, 3171, 'if(custom==null||custom==JSONObject.NULL)edit.remove("customTheme");');
    linea(puente, 3176, 'if(list==null||list==JSONObject.NULL)edit.remove("customThemes");');
    linea(aspecto, 143, "if ('gestures' in params) {");
    linea(aspecto, 147, "if ('chatThemes' in params) {");
    linea(aspecto, 155, "if ('customThemes' in params) {");
    expect(text('./web-appearance.ts')).toContain('delete next.gestures');
    expect(text('./web-appearance.ts')).toContain('delete next.custom');
  });
});

describe('la proyección y el transporte web', () => {
  it('la web arranca con los valores que Android proyecta', () => {
    linea(fotos, 539, 'static JSONObject appearanceDto(SharedPreferences prefs,Context context,String account)');
    linea(fotos, 540, 'new JSONObject().put("theme",prefs.getString("theme","gold")).put("font",prefs.getInt("font",16))');
    expect(fotos[539]).toContain('put("typing",prefs.getBoolean("typing",true))');
    expect(fotos[539]).toContain('"side".equals(prefs.getString("navigation","bar"))?"side":"bar"');
    expect(fotos[539]).toContain('put("systemDark",Palette.systemDark(context))');
    const defaults = storedAppearance();
    expect(defaults).toMatchObject({ theme: 'gold', font: 16, compact: false, typing: true, enter: false, fontFamily: 'system', wallpaper: 'none', auto: false, navigation: 'bar', systemDark: false });
    expect(defaults.custom).toBeUndefined();
    expect(defaults.gestures).toBeUndefined();
    // `NativeSnapshot.java:547` y `:550`: las dos listas salen aunque no haya nada guardado.
    expect(defaults.customThemes).toEqual([]);
    expect(defaults.chatThemes).toEqual({});
    expect(contrato).toContain("appearance: { theme: 'gold', font: 16, compact: false, typing: true, enter: false, fontFamily: 'system', wallpaper: 'none', auto: false, customThemes: [], chatThemes: {}, systemDark: false }");
  });

  it('los dos nombres viajan con el resto de las funciones del navegador', () => {
    linea(navegador, 17, "  'appearance', 'appearance.systemPalette',");
    linea(navegador, 38, 'if (APPEARANCE_METHODS.has(method)) return await appearanceOperation(method, params, notify);');
    linea(aspecto, 13, "export const APPEARANCE_METHODS = new Set(['appearance', 'appearance.systemPalette']);");
    linea(aspecto, 14, "const STORE_KEY = 'wrgram.appearance.v1';");
    // Windows sigue atendiéndolo en su casa: lo que se añade es el transporte del navegador, no el del host.
    expect(alcance).toContain("methods: ['appearance']");
    expect(text('./web-appearance.ts')).not.toMatch(/fetch\(|\/rpc|XMLHttpRequest/);
  });

  it('el fotograma de arranque lleva el aspecto y el `typing` se corta antes de subir', () => {
    linea(puerto, 115, 'if (session.active !== true) { deliver({ id: request.id, result: { ...WELCOME, appearance: storedAppearance() } }); return; }');
    linea(puerto, 124, "if (request.method === 'typing' && storedAppearance().typing === false) { deliver({ id: request.id, result: true }); return; }");
    linea(puerto, 130, 'deliver(withAppearance(request.method, await completeBrowserResult(');
    linea(puerto, 213, 'const withAppearance = (method: string, answer: Record<string, unknown>) =>');
    // `NativeBridge.java:3185`: apagar el ajuste corta el estado que estaba en vuelo.
    linea(puerto, 64, "if (request.method === 'appearance' && request.params.typing === false) void rpc(request.id, 'typing', { active: false }).catch(() => undefined);");
    linea(puerto, 210, '// El aspecto no cabía en el protocolo');
  });

  it('el modo oscuro lo escucha el navegador y la pantalla no lo recalcula', () => {
    linea(cascara, 399, 'applyThemeBars();if(bridge!=null)bridge.changed("appearance");');
    linea(puerto, 166, 'themeWatch ??= watchSystemTheme(state => port.onmessage?.({ data: JSON.stringify({ event: \'state\', state }) }));');
    linea(aspecto, 179, 'export function watchSystemTheme(deliver: (state: Record<string, unknown>) => void): () => void {');
    expect(aplicacion[220]).toContain('if(state.appearance.systemDark!==undefined)setSystemDark(state.appearance.systemDark);');
    expect(aplicacion[223]).toContain("const themeId=autoTheme?(systemDark?'night':'day'):state.appearance.theme;");
  });

  it('la pantalla sigue pidiendo los dos nombres, sin cambios', () => {
    expect(pantalla).toContain("run<SystemPalette>('appearance.systemPalette')");
    expect(pantalla).toContain("void run('appearance', { theme: 'custom', custom: theme, auto: false,");
    expect(pantalla).toContain("<Toggle label=\"Seguir al sistema\"");
    expect(pantalla).toContain("description={state.platform==='web'?'Usa Día u Noche según el modo oscuro de tu sistema'");
  });
});
