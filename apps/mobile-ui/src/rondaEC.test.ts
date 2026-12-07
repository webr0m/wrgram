import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

/**
 * La ronda EC medida contra los tres archivos de Android que hacen el bloqueo y contra los cuatro de la web que ahora
 * lo hacen.
 *
 * `security.lock`, `security.timeout` y `security.lockNow` se resuelven en Android contra `AppLock.java` y
 * `AppLockScreen.java`, que delegan la credencial en el sistema (`KeyguardManager` y `BiometricPrompt`). El navegador
 * no tiene esa hoja, así que la compuerta no verifica que el código sea correcto —eso lo mide `web-security.test.ts`—
 * sino que la web copie las reglas que sí puede copiar: los cuatro plazos, el `unlocked` que el proceso pierde, el
 * plazo que corre desde la salida, la reparación del registro huérfano y las frases con las que el puente se niega.
 * Y verifica lo contrario: que en ninguna parte se afirma una autenticación del aparato que aquí nadie comprueba.
 */

const text = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const rows = (path: string) => text(path).split('\n');

const appLock = rows('../../mobile/android/app/src/main/java/cc/webrom/wrgram/AppLock.java');
const bridge = rows('../../mobile/android/app/src/main/java/cc/webrom/wrgram/NativeBridge.java');
const lockScreen = rows('../../mobile/android/app/src/main/java/cc/webrom/wrgram/AppLockScreen.java');
const snapshot = rows('../../mobile/android/app/src/main/java/cc/webrom/wrgram/NativeSnapshot.java');
const strings = rows('../../mobile/android/app/src/main/res/values/strings.xml');
const servicio = text('../../desktop/src/WRGram.Desktop/TelegramService.cs');

const puerta = rows('./web-security.ts');
const navegador = rows('./web-browser.ts');
const puerto = rows('./httpPort.ts');
const acuerdo = rows('./contract.ts');
const ajustes = rows('./SettingsPage.tsx');
const aplicacion = rows('./App.tsx');
const pantalla = rows('./AppLockScreen.tsx');
const estilos = text('./settings-tgx.css');
const alcance = text('./desktopScope.ts');

function linea(from: string[], number: number, aguja: string): string {
  const fila = (from[number - 1]?.includes(aguja) ? from[number - 1] : from.find((candidate) => candidate.includes(aguja)));
  if (!fila) throw new Error(`Falta la línea ${number}`);
  expect(fila, `línea ${number}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}

describe('ronda EC · la regla, copiada del archivo de Android', () => {
  it('los cuatro plazos y el rechazo del que no está en la lista', () => {
    linea(appLock, 12, 'DELAYS = {0, 30, 60, 300}');
    linea(appLock, 48, 'Duración de bloqueo no válida');
    linea(puerta, 37, 'const DELAYS = [0, 30, 60, 300]');
    expect(puerta.join('\n')).toContain("throw new Error('Duración de bloqueo no válida')");
    // Y el nombre del almacén dice qué dos preferencias de Android sustituye.
    linea(appLock, 13, 'PREFS = "security"');
    linea(appLock, 14, 'app_lock');
    linea(appLock, 15, 'lock_after');
    linea(puerta, 39, "'wrgram.security.v1'");
  });

  it('el proceso pierde el `unlocked` al morir, y la recarga de la página es su equivalente', () => {
    linea(appLock, 19, 'private static boolean unlocked');
    linea(puerta, 49, 'let abierto = false;');
    linea(puerta, 80, 'abierto = !guardado.enabled');
  });

  it('la salida marca el reloj y la vuelta lo mide, no el arranque de la actividad', () => {
    linea(appLock, 98, 'activityStopped');
    linea(appLock, 100, 'backgroundAt = leavingApp');
    linea(appLock, 85, 'activityStarted');
    linea(appLock, 90, '- backgroundAt >= lockAfter(context) * 1000L');
    const cuerpo = puerta.join('\n');
    expect(cuerpo).toContain('if (guardado.enabled) enSegundoPlano = Date.now();');
    expect(cuerpo).toContain('Date.now() - enSegundoPlano >= guardado.lockAfter * 1000');
    // El plazo de la vuelta solo corre si hubo una salida de verdad (`:88`).
    expect(cuerpo).toContain('const regresando = enSegundoPlano !== 0;');
  });

  it('sin preferencia escrita manda la credencial, y el registro huérfano se repara', () => {
    linea(appLock, 27, 'getBoolean(ENABLED, available(context))');
    linea(appLock, 104, 'disableIfUnavailable');
    linea(appLock, 107, 'setEnabled(context, false)');
    linea(puerta, 68, "typeof valor.enabled === 'boolean' ? valor.enabled : hash !== ''");
    expect(puerta.join('\n')).toContain('guardado = { ...guardado, enabled: false };');
    // Reparar es escribir: el almacén no puede quedarse diciendo lo que la puerta ya no cumple.
    const repara = puerta.slice(85, 93).join(' ');
    expect(repara).toContain('escribe()');
    expect(repara).toContain('abierto = true');
  });

  it('las tres claves del puente caen sobre su línea y con sus frases', () => {
    linea(bridge, 570, 'case "security.lock"');
    linea(bridge, 570, 'No se cambió el bloqueo de la app.');
    linea(bridge, 571, 'case "security.timeout"');
    linea(bridge, 571, 'AppLock.setLockAfter');
    linea(bridge, 572, 'case "security.lockNow"');
    linea(bridge, 572, 'Activa el bloqueo de la app primero.');
    linea(bridge, 572, 'Configura un PIN, patrón o contraseña en Android.');
    linea(puerta, 42, "'No se cambió el bloqueo de la app.'");
    linea(puerta, 43, "'Activa el bloqueo de la app primero.'");
  });

  it('el fotograma nativo proyecta las cuatro claves y ninguna `locked`', () => {
    linea(snapshot, 44, '"security",AppLock.status');
    for (const [at, clave] of [[117, 'enabled'], [118, 'available'], [119, 'biometric'], [120, 'lockAfter']] as const) {
      linea(appLock, at, `"${clave}"`);
    }
    expect(appLock.slice(114, 121).join(' ')).not.toContain('locked');
    // La quinta clave es del navegador: Android la resuelve con el sistema, así que no la proyecta.
    linea(acuerdo, 4, 'locked?:boolean');
    linea(acuerdo, 248, 'security:{enabled:false,available:false,biometric:false,lockAfter:0}');
  });

  it('la pantalla de Android es un muro pintado a mano, y la web copia sus tres frases y su botón', () => {
    linea(lockScreen, 54, 'overlay.setVisibility(AppLock.isUnlocked() ? View.GONE : View.VISIBLE)');
    linea(lockScreen, 98, 'app_lock_mark');
    linea(lockScreen, 105, 'app_lock_title');
    linea(lockScreen, 128, 'app_lock_unlock');
    linea(strings, 27, '>WRGram<');
    linea(strings, 28, 'WRGram está bloqueado');
    linea(strings, 35, 'No se reconoció la biometría. Inténtalo de nuevo.');
    const cuerpo = pantalla.join('\n');
    expect(cuerpo).toContain('WRGram está bloqueado');
    expect(cuerpo).toContain('Inténtalo de nuevo.');
    expect(cuerpo).toContain('<button className="primary" type="submit"');
  });
});

describe('ronda EC · el brazo del navegador', () => {
  it('los tres nombres están declarados en la lista y enrutados en el despacho', () => {
    const fila = linea(navegador, 20, "'security.lock', 'security.timeout', 'security.lockNow',");
    expect(fila).toContain("'assistant.send'"); // La misma familia de funciones del aparato, sin abrir una lista nueva.
    linea(navegador, 39, 'if (SECURITY_METHODS.has(method)) return await securityOperation(method, params, notify);');
    linea(navegador, 2, "from './web-security'");
    linea(puerta, 121, "new Set(['security.lock', 'security.timeout', 'security.lockNow'])");
  });

  it('el fotograma del puente se pega en `state` y el rpc no puede reabrir la puerta', () => {
    linea(puerto, 218, 'permissions: permissionsFor(), security: securityFrame() }');
    expect(linea(puerto, 1, "import { securityFrame, watchSecurity } from './web-security';").length).toBeGreaterThan(10);
    // El bloqueo cuelga de la ventana, no de la cuenta: se arma antes de iniciar sesión.
    linea(puerto, 49, 'let securityWatch: (() => void) | undefined;');
    linea(puerto, 196, 'securityWatch = watchSecurity(');
    expect(linea(puerto, 166, "event: 'state'")).toContain('port.onmessage');
    linea(puerto, 135, 'securityWatch?.(); securityWatch = undefined;');
  });

  it('la biometría nunca se finge: `biometric` sale falso y `available` significa «hay código»', () => {
    linea(puerta, 110, 'biometric: false,');
    linea(puerta, 109, "available: guardado.hash !== '',");
    expect(puerta.join('\n')).not.toMatch(/biometric:\s*true|navigator\.credentials|PublicKeyCredential/);
    // Y la segunda negativa del puente, la de la credencial del aparato, no se copia: no hay caso.
    const lockNow = bridge[571];
    expect(lockNow).toContain('Configura un PIN, patrón o contraseña en Android.');
    expect(puerta.join('\n')).not.toContain('Configura un PIN, patrón o contraseña en Android.');
  });

  it('el código se guarda hecho hash con su sal y se compara en tiempo constante', () => {
    const cuerpo = puerta.join('\n');
    expect(cuerpo).toContain("digest('SHA-256', datos)");
    expect(cuerpo).toContain('crypto.getRandomValues(new Uint8Array(16))');
    expect(cuerpo).toContain('diferencia |= esperado.charCodeAt(i) ^ calculado.charCodeAt(i)');
    // El texto claro no entra en el almacén: lo que se escribe son las cuatro claves del registro.
    expect(linea(puerta, 76, 'JSON.stringify(guardado)')).not.toContain('code');
  });
});

describe('ronda EC · la interfaz que lo esperaba', () => {
  it('el interruptor deja de estar soldado: la web tiene su propia puerta', () => {
    linea(ajustes, 127, '{run,status,web}:{run:Run;status:SecurityStatus;web:boolean}');
    const interruptor = linea(ajustes, 132, 'disabled={(!native&&!web)||(!available&&!web)||busy}');
    expect(interruptor).toContain("change={value=>{if(web){setCode('');setError('');setCreando(value?'on':'off');return;}");
    expect(interruptor).toContain("change('security.lock',{enabled:value})");
    linea(ajustes, 229, "<SecuritySettings run={run} status={state.security} web={state.platform==='web'}/>");
    // Y el formulario del código vive en la misma línea que el interruptor: ninguna pantalla nueva.
    expect(linea(ajustes, 132, 'lock-code-form')).toContain("change('security.lock',{enabled:creando==='on',code})");
  });

  it('las tres frases del bloqueo dicen en cada capa lo que esa capa hace', () => {
    const cuerpo = ajustes.join('\n');
    // El aviso de Android no se cuela: donde la web crea el código, lo dice.
    expect(linea(ajustes, 132, 'se guarda hecho hash en este navegador, no en un servidor')).toContain('Configura un PIN, patrón o contraseña en Android');
    expect(linea(ajustes, 138, 'almacén de este navegador')).toContain('Android pedirá el PIN, patrón o contraseña del dispositivo');
    expect(linea(ajustes, 139, 'no cifra el historial que el navegador ya descargó')).toContain('incluidas las Mini Apps y la vista nativa');
    expect(cuerpo).toContain("<Section icon={<LockKeyhole/>} title=\"Bloqueo de la app\" description={state.platform==='web'?'Bloquea la app con un código que se guarda en este navegador, no en un servidor.'");
  });

  it('la pantalla de bloqueo se monta sobre la app y no se cierra con el atrás', () => {
    linea(aplicacion, 28, "import { AppLockScreen } from './AppLockScreen';");
    linea(aplicacion, 1303, '{web&&<AppLockScreen/>}{toast&&<div className="toast"');
    const cuerpo = pantalla.join('\n');
    expect(cuerpo).toContain("import { registerOverlay } from './dialogs';");
    expect(cuerpo).toContain('const dejar = registerOverlay({ close: () => undefined });');
    expect(cuerpo).toContain('if (!locked) return null;');
    // La pantalla no habla con Telegram: llama al módulo del navegador y nada más.
    expect(cuerpo).not.toMatch(/\brun\(|from '\.\/rpc'|from '\.\/bridge'|from '\.\/httpPort'/);
    expect(cuerpo).toContain('await unlockWith(code)');
    expect(cuerpo).toContain('role="dialog" aria-modal="true"');
  });

  it('el muro tapa todo lo demás, incluso los paneles con más rango', () => {
    expect(estilos).toContain('.app-lock-web{position:fixed;inset:0;z-index:500;');
    const topes = [...text('./style.css').matchAll(/z-index:\s*(\d+)/g), ...estilos.matchAll(/z-index:\s*(\d+)/g)]
      .map(match => Number(match[1]));
    expect(Math.max(...topes)).toBe(500);
  });
});

describe('ronda EC · lo que no viaja', () => {
  it('ninguna credencial sale del navegador: aquí no hay servidor al que mandarla', () => {
    const cuerpo = puerta.join('\n');
    expect(cuerpo).not.toMatch(/fetch\(|XMLHttpRequest|indexedDB|document\.cookie|WebSocket/);
    expect(cuerpo).not.toMatch(/from '\.\/rpc'|from '\.\/httpPort'|from '\.\/bridge'/);
    expect(cuerpo).toContain("import { EMPTY } from './contract';");
    // Y el bloqueo no cuelga de la cuenta: a diferencia del permiso de los complementos, el código no lee `selfId`.
    expect(puerta.slice(33).join('\n')).not.toContain('selfId');
  });

  it('Windows sigue negando las tres, y el aviso lo dice en su contra', () => {
    for (const method of ['security.lock', 'security.timeout', 'security.lockNow']) {
      expect(servicio, method).not.toContain(`"${method}" =>`);
      expect(alcance).toContain(`'${method}'`);
    }
    expect(alcance).toContain("{ label: 'bloqueo local de la app, caché y proxies', methods: ['security.lock', 'security.timeout', 'security.lockNow',");
  });
});
