import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Ronda EB: la puerta de los complementos locales.
 *
 * **Qué faltaba.** `NativeBridge.java:880` resuelve `plugin.permission` escribiendo una preferencia del aparato y
 * `NativeSnapshot.java:40` proyecta las dos booleanas en cada fotograma; en la web el panel llevaba rondas leyendo
 * un campo que nadie escribía. Estas pruebas atan el brazo nuevo, `web-plugins.ts`, contra las líneas de Android que
 * copia y contra los tres sitios web que ya lo esperaban.
 *
 * **Qué se prueba aquí.** Los dos nombres y los veinte caracteres de la clave, que la preferencia cuelgue de la
 * cuenta, que sin cuenta no se conceda nada, que revocar sea escribir `false` y no borrar el historial, que el
 * fotograma salga por `state` y no por la llamada, y que las palabras del interruptor sean las de `MainActivity`.
 *
 * **Lo que no viaja.** `notes.read`, `notes.write` y `notes.clear` (`NativeBridge.java:881`): en la web ya resuelven
 * contra el almacén de la sesión del gateway y no ganan nada pasando por el navegador. Tampoco viaja la superficie
 * nueva alguna: sin fetch, sin rutas de disco y sin un `true` de adorno.
 */

const rows = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const text = (path: string) => rows(path).join('\n');
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const puente = rows(`${javaDir}NativeBridge.java`);
const politica = rows(`${javaDir}BridgePolicy.java`);
const cascara = rows(`${javaDir}MainActivity.java`);
const fotos = rows(`${javaDir}NativeSnapshot.java`);
const complementos = rows('./web-plugins.ts');
const navegador = rows('./web-browser.ts');
const puerto = rows('./httpPort.ts');
const tarjeta = rows('./BetaPanels.tsx');
const aplicacion = rows('./App.tsx');
const contrato = text('./contract.ts');
const operaciones = rows('../../../apps/api/src/telegram/web-operations.ts');

/** Leo la línea citada, para que un número suelto no valga como prueba. */
function linea(filas: string[], at: number, aguja: string): string {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  if (fila === undefined) throw new Error(`Falta la línea ${at}`);
  expect(fila, `línea ${at}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}

describe('la regla, copiada del archivo de Android', () => {
  it('el caso del despacho cae sobre su línea y es el único que escribe la preferencia', () => {
    linea(puente, 880, 'case "plugin.permission":requireAccount();String plugin=BridgePolicy.text(p,"plugin",20);');
    linea(puente, 880, 'prefs.edit().putBoolean("plugin."+session.selfId+"."+plugin,p.getBoolean("value")).apply();schedule();a.ok(true);break;');
    linea(puente, 881, 'case "notes.read":case "notes.write":case "notes.clear":notes(method,p,a);break;');
    // `requireAccount()` está en la orden: sin sesión no hay clave donde guardar el permiso.
    expect(puente[879], puente[879].trim().slice(0, 80)).toContain('requireAccount()');
  });

  it('los dos nombres y los veinte caracteres son los de la política, también en el navegador', () => {
    linea(politica, 12, '"plugin.permission"');
    linea(politica, 61, 'static String text(JSONObject params,String key,int maximum){Object value=params.opt(key);if(!(value instanceof String)||((String)value).length()>maximum)throw new IllegalArgumentException("Invalid text");');
    linea(complementos, 28, "const COMPLEMENTOS = ['notes', 'replies'];");
    linea(complementos, 29, 'const CLAVE_MAX = 20;');
    expect(politica[11]).not.toContain('"plugin.listar"');
  });

  it('la preferencia cuelga de la cuenta, no del navegador entero', () => {
    linea(cascara, 485, 'private String grantKey(String plugin, long account) { return "plugin." + account + "." + plugin; }');
    linea(fotos, 85, 'boolean granted(String plugin){return session.selfId>0&&prefs.getBoolean("plugin."+session.selfId+"."+plugin,false);}');
    // El mapa del navegador tiene la cuenta por dentro, que es lo que el nombre de la clave hace en Android.
    linea(complementos, 53, "if (!/^\\d+$/.test(clave) || clave === '0' || !valor || typeof valor !== 'object') continue;");
    linea(complementos, 99, 'todo[cuenta] = despues;');
  });

  it('sin cuenta no se concede nada, en los dos lados', () => {
    linea(cascara, 488, 'long account = telegram.selfId; if (account <= 0) { showInfo("Espera a que tu cuenta termine de conectar para conceder permisos."); return; }');
    linea(complementos, 76, "if (cuenta === SIN_CUENTA) return { notes: false, replies: false };");
    linea(complementos, 93, "if (method !== 'plugin.permission' || cuenta === SIN_CUENTA) throw new Error(RECHAZO);");
    // El rechazo es el texto genérico del puente, no uno inventado para la ocasión.
    linea(complementos, 33, "const RECHAZO = 'Solicitud no válida o función no disponible.';");
  });
});

describe('el brazo del navegador', () => {
  it('la orden se declara de navegador y sale en el despacho de `web-browser`', () => {
    const bloque = navegador.slice(4, 21).join('');
    expect(bloque, bloque.slice(0, 80)).toContain("'plugin.permission',");
    linea(navegador, 2, "import { PLUGIN_METHODS, pluginOperation } from './web-plugins';");
    linea(navegador, 39, 'if (PLUGIN_METHODS.has(method)) return await pluginOperation(method, params, notify);');
    linea(complementos, 81, "export const PLUGIN_METHODS = new Set(['plugin.permission']);");
    // El miniPC no la conoce: no está en el rpc ni en las operaciones de la sesión.
    expect(operaciones.join('\n')).not.toContain("'plugin.permission'");
  });

  it('escribe, avisa y responde `true`, en el orden del puente', () => {
    // Android: `putBoolean(...).apply()` → `schedule()` → `a.ok(true)`.
    linea(complementos, 101, 'escribe(todo);');
    const cuerpo = complementos.slice(95, 104).join(' ');
    expect([cuerpo.indexOf('escribe(todo);') < cuerpo.indexOf('notify?.({'), cuerpo.indexOf('notify?.({') < cuerpo.indexOf('return true;')]).toEqual([true, true]);
    linea(complementos, 102, 'notify?.({ permissions: despues });');
    linea(complementos, 103, 'return true;');
  });

  it('revocar es escribir `false`, no tirar lo que ya hay guardado', () => {
    linea(puente, 880, 'p.getBoolean("value")');
    linea(cascara, 504, 'preferences.edit().putBoolean(grantKey(id, telegram.selfId), false).apply(); showToast("Permiso revocado. Los datos locales se conservan.");');
    // Lo que no es `true` a secas cuenta como revocar, igual que `getBoolean` sin valor por defecto.
    linea(complementos, 98, "const despues: Permisos = { ...antes, [plugin]: params.value === true };");
  });

  it('el archivo se lee una vez y si no cabe el permiso manda igual', () => {
    linea(complementos, 77, 'if (!concedido) concedido = leido()[cuenta] ?? { notes: false, replies: false };');
    linea(complementos, 64, 'try { almacén()?.setItem(ALMACEN, JSON.stringify(todo)); } catch { /* Cuota llena: el permiso manda igual durante esta visita. */ }');
    linea(complementos, 61, 'function concede(permisos: Permisos): void { concedido = permisos; }');
  });
});

describe('la interfaz que lo esperaba', () => {
  it('el fotograma completo lleva las dos booleanas y la cuenta se la presta él mismo', () => {
    linea(fotos, 40, 'data.put("permissions",new JSONObject().put("notes",granted("notes")).put("replies",granted("replies")));');
    linea(puerto, 218, "if (method === 'state' && !answer.error && answer.result && typeof answer.result === 'object') { pluginAccount(String((answer.result as Record<string, unknown>).selfId ?? ''));");
    expect(linea(puerto, 218, 'permissions: permissionsFor(),')).toContain('assistant: assistantFrame()');
    expect(contrato).toContain('permissions: { notes: boolean; replies: boolean }');
    expect(contrato).toContain('permissions: { notes: false, replies: false }');
  });

  it('el panel lee el estado y la aplicación confirma antes de mandar la orden', () => {
    linea(tarjeta, 26, "disabled={!state.ready} onClick={()=>grant(item.id,!state.permissions[item.id as 'notes'|'replies'])}");
    // Las dos palabras del botón son las de la tarjeta de Android.
    linea(cascara, 503, 'body.addView(button(granted(id) ? "Revocar acceso" : "Activar con permisos", !granted(id), () -> {');
    linea(cascara, 502, 'granted(id) ? " · Activo" : " · Inactivo"');
    expect(aplicacion[1299]).toContain("grant={(plugin,value)=>confirm(value?'Activar complemento':'Revocar permiso'");
    expect(aplicacion[1299]).toContain("void run('plugin.permission',{plugin,value})");
  });

  it('el permiso manda antes de dejar entrar a lo que protege', () => {
    // Las dos consultas de Android son la razón de que la puerta exista: sin ella ni notas ni borradores.
    linea(cascara, 514, 'if (!granted("notes")) { permission("notes", this::note); return; }');
    linea(cascara, 530, 'if (!granted("replies")) { permission("replies", this::quickReply); return; }');
    // Android vuelve a consultar la puerta después de leer, con la cuenta y el chat por delante (`:517`).
    linea(cascara, 517, '!granted("notes")) return;');
    // La web no finge la consulta: lo que proyecta el fotograma es lo que el panel lee, sin brazos escondidos.
    expect(tarjeta[25]).toContain('state.permissions[item.id');
    expect(complementos.join('\n')).not.toMatch(/granted\(|['"]notes\.(read|write|clear)['"]/);
  });

  it('cerrar sesión deja la puerta cerrada, no borrada', () => {
    linea(puerto, 104, "probe = null; clearAssistant(); clearPushNote(); pluginAccount('');");
    linea(complementos, 70, 'if (siguiente !== cuenta) concedido = null;');
    // En Android la preferencia sobrevive al cierre: lo que se cae es el `selfId > 0` de `granted`.
    expect(puerto[77]).not.toContain('removeItem');
  });
});

describe('lo que no viaja', () => {
  it('las notas siguen resueltas por el gateway', () => {
    linea(operaciones, 2016, "case 'notes.read':");
    linea(operaciones, 2021, "case 'notes.write':");
    linea(operaciones, 2026, "case 'notes.clear':");
    const brazo = text('./web-plugins.ts');
    expect(brazo).not.toContain('notes.read\'');
    expect(brazo).not.toMatch(/fetch\(/);
    expect(brazo).not.toMatch(/indexedDB|document\.cookie|XMLHttpRequest/);
  });

  it('el brazo no llama a la red ni conoce rutas del aparato', () => {
    const archivo = text('./web-plugins.ts');
    expect(archivo).not.toMatch(/httpPort|web-operations|rpc|localStorage\.key\(/);
    // Solo se toca el espejo del aparato por las dos funciones de siempre, y nunca el almacén de la ventana.
    expect(archivo.match(/getItem|setItem/g)?.length).toBeGreaterThanOrEqual(2);
    expect(linea(complementos, 40, 'return deviceStore')).toContain('deviceStore.ts');
    expect(linea(complementos, 39, 'function almacén(): Espejo | null {')).not.toMatch(/localStorage|sessionStorage/);
  });
});
