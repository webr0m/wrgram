import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

/**
 * Ronda FW: los trece llamados de la interfaz que el gateway no sabe contestar.
 *
 * **Qué se debía.** La FS abrió el censo al revés (Android nombra, la web no contesta) y la FV bajó los dos brazos
 * que eran código. Quedaba el otro número del portón, el que mira hacia adelante: `pendientes=13`, los nombres que
 * **la propia interfaz** pide y que ningún brazo del gateway sabe responder. Parecían trece botones muertos, y esta
 * ronda los lee renglón por renglón para ver si lo son.
 *
 * **Qué midió.** Que no. El `platform` del estado nunca lo escribe el gateway —`contract.ts:210` lo declara
 * opcional, `:248` lo deja en `'web'` dentro de `EMPTY`, y el único host que lo pone es Android
 * (`NativeSnapshot.java:20`)—, así que en `/app` servido `state.platform==='web'` siempre vale. Con eso, los
 * **17** llamados que ve la criba del portón (sobre **13** renglones de **5** archivos comiteados) y los **2** que
 * esconde la ternaria de `accountAction` quedan tapados de tres maneras, y esta prueba exige leer la suya: **guarda
 * en el propio renglón** (`!hostOnly&&`, `native&&!desktop&&!web&&`, `state.platform!=='web'&&`), **guarda a la
 * vista** (las dos salidas de `nativePlayer` del visor, una y dos renglones antes de su llamado) o **dos saltos**
 * (la prop del menú se consume en la fila de `UserMenu.tsx`, la función de `SettingsPage.tsx` se consume en su
 * `<Section>`). Fuera de esos cinco archivos hay **un** llamado más, el `call.open` de `AndroidCallsPage.tsx`:
 * nace sin comitear en el lote ajeno, así que va aparte y se tapa en el montaje (`page==='calls'` solo lo ofrece
 * `AndroidShell.tsx`, que se renderiza bajo `android`). Cero de los trece sale a la red en la web hosted.
 *
 * **Qué no es FW.** No estrena brazo: ninguno de los trece lo gana, y `media.play` no lo necesita —su rechazo es
 * detección: `MediaView.tsx:123` lo usa para cambiar al `<video>` de `:193`—. La resta importante es de Android:
 * **ningún `.java`** del paquete, fuera del puente y su política, escribe estos trece nombres, y en el fuente de
 * Android no hay ni un `.kt`; el que los llama es el mismo React empaquetado. Así que `pendientes=13` no describe
 * doce funciones que falten en el gateway: describe superficie del aparato (varias cuentas, llamadas, agenda,
 * Google Play, visor nativo, ajustes locales). Cero cuenta real, cero build, cero viaje al miniPC.
 *
 * **Cómo está anclado.** Estos cinco archivos de la interfaz están bajo edición ajena y ya movieron renglones
 * tres veces durante la ronda, así que el censo se ancla por **contenido y reparto** y no por número de renglón:
 * un llamado nuevo, en el archivo que esté, rompe la tabla; mover un renglón no. Las guardas sí se leen del
 * renglón que la criba encuentra, porque la prueba lo busca antes de afirmarlo.
 */

const raiz = resolve(import.meta.dirname, '../../..');
const texto = (ruta: string) => readFileSync(resolve(raiz, ruta), 'utf8').replace(/\r\n/g, '\n');
const filas = (ruta: string) => texto(ruta).split('\n');
const peso = (ruta: string) => readFileSync(resolve(raiz, ruta)).length;
const java = 'apps/mobile/android/app/src/main/java/cc/webrom/wrgram/';
const ui = 'apps/mobile-ui/src/';
const paquete = 'apps/mobile/android/app/src/main/java';

/** Leo la línea citada, para que un número suelto no valga como prueba. */
function linea(f: string[], at: number, aguja: string): string {
  const fila = f[at - 1];
  if (fila === undefined) throw new Error(`Falta la línea ${at}`);
  expect(fila, `línea ${at}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}

function walk(dir: string, extension: RegExp, into: string[] = []): string[] {
  for (const entrada of readdirSync(resolve(raiz, dir))) {
    const ruta = join(dir, entrada);
    if (statSync(resolve(raiz, ruta)).isDirectory()) walk(ruta, extension, into);
    else if (extension.test(entrada) && !entrada.includes('.test.')) into.push(ruta);
  }
  return into;
}

const rpc = filas('apps/api/src/telegram/rpc.ts');
const rpcTexto = texto('apps/api/src/telegram/rpc.ts');
const criba = filas('scripts/check-web-parity.mjs');

const lista = [...(new RegExp('export const WEB_METHODS = \\[([\\s\\S]*?)\\] as const').exec(rpcTexto)?.[1] ?? '').matchAll(/'([a-zA-Z.]+)'/g)].map(m => m[1]);
const host = [...(new RegExp('export const HOST_ONLY_METHODS = \\[([\\s\\S]*?)\\] as const').exec(rpcTexto)?.[1] ?? '').matchAll(/'([a-zA-Z.]+)'/g)].map(m => m[1]);
const brazosWeb = new Set<string>([...lista, ...host, 'connect', 'logout']);
const android = new Set([...texto(`${java}BridgePolicy.java`).matchAll(/"([a-z][a-zA-Z.]+)"/g)].map(m => m[1]).filter(n => n !== 'method'));
const casos = new Set([...texto(`${java}NativeBridge.java`).matchAll(/case "([a-z][a-zA-Z.]+)"/g)].map(m => m[1]));

const CENSO = ['accounts.add', 'accounts.remove', 'accounts.switch', 'call.open', 'contacts.sync.now',
  'contacts.sync.set', 'media.play', 'native.assistant', 'native.settings', 'updates.check',
  'updates.complete', 'updates.open', 'updates.start'];
const ARCHIVOS = ['App.tsx', 'MediaView.tsx', 'Panels.tsx', 'SettingsPage.tsx', 'ShareInboxPanel.tsx'];
const REPARTO: [string, string, number][] = [
  ['accounts.add', 'App.tsx', 1], ['accounts.add', 'SettingsPage.tsx', 0],
  ['accounts.remove', 'SettingsPage.tsx', 1], ['accounts.switch', 'App.tsx', 1],
  ['accounts.switch', 'SettingsPage.tsx', 0], ['accounts.switch', 'ShareInboxPanel.tsx', 1],
  ['call.open', 'App.tsx', 1], ['contacts.sync.now', 'SettingsPage.tsx', 1],
  ['contacts.sync.set', 'SettingsPage.tsx', 1], ['media.play', 'MediaView.tsx', 2],
  ['native.assistant', 'Panels.tsx', 1], ['native.settings', 'App.tsx', 1],
  ['native.settings', 'SettingsPage.tsx', 2], ['updates.check', 'SettingsPage.tsx', 1],
  ['updates.complete', 'SettingsPage.tsx', 1], ['updates.open', 'SettingsPage.tsx', 1],
  ['updates.start', 'SettingsPage.tsx', 1],
];
const PARES = REPARTO.filter(([, , v]) => v > 0).length;

/** La criba exacta del portón: `run`/`request`/`sendRequest` seguido de literal. */
const EXACTA = String.raw`\b(?:request|run|sendRequest)(?:<[^(]*)?\(\s*'([a-z][a-zA-Z0-9._]*)'`;
const TERNARIA = String.raw`\b(?:request|run|sendRequest)(?:<[^(]*)?\(\s*[A-Za-z_$][\w$.?]*\?\s*'([a-z][a-zA-Z0-9._]*)'\s*:\s*'([a-z][a-zA-Z0-9._]*)'`;

function barrer(regex: string): [string, string, number][] {
  const salen: [string, string, number][] = [];
  for (const ruta of walk(ui, /\.tsx?$/)) {
    filas(ruta).forEach((fila, i) => {
      const limpio = fila.trimStart();
      if (limpio.startsWith('//') || limpio.startsWith('*')) return;
      for (const m of fila.matchAll(new RegExp(regex, 'g'))) {
        for (const nombre of [m[1], m[2]]) if (nombre && CENSO.includes(nombre)) salen.push([nombre, ruta.replaceAll('\\', '/').replace(ui, ''), i + 1]);
      }
    });
  }
  return salen.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]) || a[2] - b[2]);
}

const sitios = barrer(EXACTA);
const ternarias = barrer(TERNARIA);
const base = sitios.filter(([, a]) => ARCHIVOS.includes(a));
const fuera = sitios.filter(([, a]) => !ARCHIVOS.includes(a));
const clave = (a: string, b: string) => `${a}@${b}`;
const cuenta = (nombre: string, archivo: string) => sitios.filter(([n, a]) => n === nombre && a === archivo).length;

/** El renglón —hallado, no memorizado— donde un nombre se pide dentro de un archivo. */
function renglones(nombre: string, archivo: string): number[] {
  return sitios.filter(([n, a]) => n === nombre && a === archivo).map(([, , i]) => i);
}
function renglon(nombre: string, archivo: string): number {
  const [primero] = renglones(nombre, archivo);
  if (primero === undefined) throw new Error(`${nombre} no se pide en ${archivo}`);
  return primero;
}
function filaDe(nombre: string, archivo: string): string {
  return filas(`${ui}${archivo}`)[renglon(nombre, archivo) - 1];
}

describe('ronda FW · el censo de los trece', () => {
  it('los trece son los que cuenta el portón y ninguno ganó brazo', () => {
    expect([...new Set(sitios.map(([n]) => n))].sort(), 'los nombres con llamado literal').toEqual(CENSO);
    for (const nombre of CENSO) {
      expect(brazosWeb.has(nombre), `${nombre} sigue sin brazo web`).toBe(false);
      expect(android.has(nombre), `${nombre} lo declara Android`).toBe(true);
      expect(casos.has(nombre), `${nombre} lo despacha el puente`).toBe(true);
    }
    linea(criba, 147, 'const pending = [...invoked].filter(name => !all.has(name)).sort();');
    linea(criba, 163, 'pendientes=${report.pendingLiteral}');
  });

  it('diecisiete llamados sobre trece renglones de cinco archivos', () => {
    expect(base.length, 'los pares nombre-renglón del censo comiteado').toBe(17);
    expect(new Set(base.map(([, a, i]) => `${a}:${i}`)).size, 'los renglones distintos').toBe(13);
    expect([...new Set(base.map(([, a]) => a))].sort(), 'los archivos que llaman').toEqual(ARCHIVOS);
    for (const [nombre, archivo, veces] of REPARTO) {
      expect(cuenta(nombre, archivo), `${nombre} en ${archivo}`).toBe(veces);
    }
    expect(Object.keys(Object.fromEntries(base.map(([n, a]) => [clave(n, a), 1]))).sort(), 'los pares nombre-archivo').toEqual(
      REPARTO.filter(([, , v]) => v > 0).map(([n, a]) => clave(n, a)).sort());
    expect(PARES, 'los pares con llamado del reparto').toBe(15);
  });

  it('lo que el árbol ajeno sumó fuera de los cinco, es un solo llamado y de Android', () => {
    expect(fuera.length, 'los llamados fuera de los cinco comiteados').toBeLessThanOrEqual(1);
    for (const [nombre, archivo] of fuera) {
      expect(nombre, `${archivo} pide ${nombre}`).toBe('call.open');
      expect(archivo, `${nombre} viene de una pantalla nueva`).toBe('AndroidCallsPage.tsx');
    }
  });

  it('la criba del portón no ve la ternaria de `accountAction`', () => {
    expect([...new Set(ternarias.map(([n]) => n))].sort(), 'los nombres que se piden por ternaria').toEqual(['accounts.add', 'accounts.switch']);
    expect(ternarias.length, 'la ternaria es una sola').toBe(2);
    expect(cuenta('accounts.add', 'SettingsPage.tsx'), 'el portón no ve el de la ternaria').toBe(0);
    expect(cuenta('accounts.switch', 'SettingsPage.tsx'), 'ni el otro lado de la misma ternaria').toBe(0);
    expect(filas(`${ui}SettingsPage.tsx`).some(fila => fila.includes("run(slot?'accounts.switch':'accounts.add'")), 'la ternaria está dicha').toBe(true);
  });
});

describe('ronda FW · qué guarda tapa cada renglón', () => {
  it('los seis renglones de SettingsPage caen bajo el mismo `hostOnly`', () => {
    const pagina = filas(`${ui}SettingsPage.tsx`);
    linea(pagina, 174, "const hostOnly=state.platform==='web';");
    expect(filaDe('native.settings', 'SettingsPage.tsx')).toContain('!hostOnly&&<button className="secondary" disabled={!native}');
    for (const nombre of ['updates.check', 'updates.start', 'updates.complete', 'updates.open']) {
      expect(filaDe(nombre, 'SettingsPage.tsx'), `${nombre} sin guarda`).toContain('!hostOnly&&<Section icon={<RefreshCw/>} title="Google Play"');
    }
    for (const [aguja, seccion] of [
      ['onClick={()=>accountAction(account.slot)}', '{!hostOnly&&<Section icon={<Users/>} title="Sesiones de Telegram"'],
      ['onClick={()=>removeAccount(account.slot)}', '{!hostOnly&&<Section icon={<Users/>} title="Sesiones de Telegram"'],
      ['change={contactSyncAction}', '{!hostOnly&&<Section icon={<Users/>} title="Sincronización de la agenda"'],
      ['onClick={contactSyncRun}', '{!hostOnly&&<Section icon={<Users/>} title="Sincronización de la agenda"'],
    ]) {
      const llamador = pagina.filter(fila => fila.includes(aguja));
      expect(llamador.length, `${aguja} tiene un solo llamador`).toBe(1);
      expect(llamador[0], `${aguja} está fuera de !hostOnly`).toContain(seccion);
    }
  });

  it('el renglón de llamar lo tapan las tres plataformas a la vez', () => {
    expect(filaDe('call.open', 'App.tsx'))
      .toContain('native&&!desktop&&!web&&active.type===\'private\'&&!active.bot&&active.id!==state.selfId&&<IconButton label="Llamar"');
  });

  it('las notas personales se tapan con la plataforma leída', () => {
    expect(filaDe('native.assistant', 'Panels.tsx'))
      .toContain("{state.platform!=='web'&&<button className=\"text-button\" onClick={()=>void run('native.assistant')}");
  });

  it('el visor nativo decide a la vista del llamado', () => {
    const visor = filas(`${ui}MediaView.tsx`);
    linea(visor, 34, "const nativePlayer=native&&state.platform!=='desktop'&&state.platform!=='web';");
    expect(renglones('media.play', 'MediaView.tsx').length, 'los dos llamados del visor').toBe(2);
    for (const at of renglones('media.play', 'MediaView.tsx')) {
      expect(visor.slice(Math.max(0, at - 5), at - 1).join('\n'), `el llamado de ${at} no está guardado por la salida de nativePlayer`)
        .toMatch(/if\(!pendingPlayer\|\|!nativePlayer\|\|!ready\)return;|if\(!nativePlayer\)return;/);
    }
    linea(visor, 193, 'if(!nativePlayer||nativePlayback)return <video');  });

  it('la pantalla de llamadas del lote ajeno solo se monta desde Android', () => {
    expect(filas(`${ui}AndroidShell.tsx`).some(f => f.includes("id: 'calls', label: 'Llamadas'")), 'la barra de Android ofrece Llamar').toBe(true);
    expect(filas(`${ui}MobileNavigation.tsx`).some(f => f.includes("id:'calls',label")), 'la barra web no lo ofrece').toBe(false);
    expect(texto(`${ui}App.tsx`)).toContain('android?<AndroidNavigation');
    expect(texto(`${ui}App.tsx`)).toContain("page==='calls'?<main className=\"feature-page android-calls-page\"");
    expect(texto(`${ui}SettingsPage.tsx`)).toContain("state.platform==='android'?<AndroidSettingsIndex");
    if (fuera.length) {
      expect(filaDe('call.open', 'AndroidCallsPage.tsx')).toContain("await run<boolean>('call.open', target)");
    }
  });

  it('las dos filas del menú de usuario se consumen tapadas en su propia pantalla', () => {
    const menu = filas(`${ui}UserMenu.tsx`);
    const escritorio = menu.findIndex(fila => fila.trimStart().startsWith('if(desktop) return'));
    expect(escritorio, 'la rama de escritorio no está').toBeGreaterThan(0);
    const carpeta = menu.filter(fila => fila.includes('onClick={openDataFolder}'));
    expect(carpeta.length, 'la fila de la carpeta de datos').toBe(1);
    expect(carpeta[0]).toContain('{openDataFolder&&<Row icon={<Link2/>}');
    expect(menu.indexOf(carpeta[0]), 'la carpeta de datos vive en la rama de escritorio').toBeGreaterThan(escritorio);
    const anadir = menu.filter(fila => fila.includes('onClick={addAccount}'));
    expect(anadir.length, 'la fila de añadir cuenta').toBe(1);
    expect(anadir[0]).toContain("state.platform!=='web'&&<Row icon={<Plus/>}");
  });

  it('cambiar de cuenta no llega sin el listado, que es de host', () => {
    expect(host).toContain('accounts.list');
    linea(rpc, 105, 'if (HOST_ONLY.has(method)) return null;');
    const app = texto(`${ui}App.tsx`);
    expect(app).toContain("run<{slot:string;name:string;ready:boolean;active:boolean}[]>('accounts.list').then(value=>value&&setAccounts(value))");
    expect(app).toContain('const previous=accounts.find(account=>account.ready&&!account.active);');
    expect(filaDe('accounts.switch', 'App.tsx')).toContain('{previous&&<button type="button" className="auth-close"');
    const compartir = texto(`${ui}ShareInboxPanel.tsx`);
    expect(compartir).toContain("run<Account[]>('accounts.list')");
    expect(compartir).toContain('if(switched===undefined)return;');
    expect(compartir).toContain('ready.length>1&&');
    expect(filaDe('accounts.switch', 'ShareInboxPanel.tsx')).toContain('const switched=await run(');
  });

  it('en web, ajustes del aparato contesta `access.privacy` y se va', () => {
    const pagina = filas(`${ui}SettingsPage.tsx`);
    const [encadenado] = renglones('native.settings', 'SettingsPage.tsx').filter(at => pagina[at - 1].includes("'access.privacy'"));
    expect(encadenado, 'el segundo native.settings no se apaga con access.privacy').toBeGreaterThan(0);
    linea(pagina, encadenado, "if(hostOnly){void run<{action?:string;url?:string}>('access.privacy')");
    linea(pagina, encadenado, 'return;}void run(\'native.settings\')');
    linea(rpc, 504, "case 'access.privacy':");
  });
});

describe('ronda FW · por qué el navegador es `web` siempre', () => {
  it('el contrato declara la clave opcional y la deja en web', () => {
    linea(filas(`${ui}contract.ts`), 210, "platform?: 'android' | 'web' | 'desktop' }");
    linea(filas(`${ui}contract.ts`), 248, "platform:'web' };");
  });

  it('el gateway no escribe platform y Android sí', () => {
    expect(texto('apps/api/src/telegram/tdlib.ts'), 'el snapshot web no pinta platform').not.toMatch(/\bplatform:/);
    expect(texto('packages/telegram/src/web-state.ts'), 'y la tienda tampoco').not.toMatch(/\bplatform:/);
    linea(filas(`${java}NativeSnapshot.java`), 20, '"platform","android"');
  });

  it('el aviso de actualización sólo lo enciende un host que lo emite', () => {
    expect(texto(`${ui}contract.ts`)).toContain('update?:PlayUpdateStatus');
    expect(texto(`${ui}App.tsx`)).toContain("if(native&&state.platform!=='web'&&state.access.allowed&&update?.available");
  });
});

describe('ronda FW · si aun así se pide', () => {
  it('el gateway responde con la frase de plataforma', () => {
    linea(rpc, 106, 'if (!IMPLEMENTED.has(method)) {');
    linea(rpc, 107, '«${method}» no está disponible en el cliente web.');
    expect(rpc[106], 'el aviso sale del mismo nombre que se pidió').toContain('${method}');
    expect(rpc[106], 'el estatus del aviso').toMatch(/, 400/);
  });

  it('la interfaz traga el error y lo pinta en un toast', () => {
    expect(texto(`${ui}App.tsx`)).toContain('catch(error){report(error);return undefined;}');
  });
});

describe('ronda FW · Android tampoco los escribe', () => {
  it('ningún .java del paquete, fuera del puente y su política, nombra los trece', () => {
    const leidos = walk(paquete, /\.java$/)
      .filter(ruta => !/[\\/](NativeBridge|BridgePolicy)\.java$/.test(ruta))
      .map(ruta => [ruta, texto(ruta)] as [string, string]);
    expect(leidos.length, 'los .java leídos menos el puente').toBeGreaterThan(90);
    for (const nombre of CENSO) {
      const culpables = leidos.filter(([, cuerpo]) => cuerpo.includes(`"${nombre}"`)).map(([ruta]) => ruta.split(/[\\/]/).pop());
      expect(culpables, `${nombre} lo escribe algún archivo de Android`).toEqual([]);
    }
  });

  it('en el fuente de Android no hay ni un .kt', () => {
    expect(walk('apps/mobile/android/app/src', /\.kt$/), 'los .kt del árbol de Android').toEqual([]);
  });

  it('y la pantalla web del bot sigue sin escribir los dos brazos de la FV', () => {
    const paneles = texto(`${ui}BusinessPanels.tsx`);
    expect(paneles).not.toContain("'business.bot.pause'");
    expect(paneles).not.toContain("'business.bot.remove'");
  });
});

describe('ronda FW · la torre y la ficha dicen lo que mide esta prueba', () => {
  const torre = filas('docs/web-tdlib.md');
  const frente = torre.findIndex(f => f.startsWith('Antes de FX, el bloque más reciente no baja una línea de app: le da la vuelta al')); // FX: el párrafo de la FW no se borra ni se reescribe: gana el prefijo con que cede el turno, como cedió el de la FV ante él.

  it('el párrafo de la FW queda bajo el de la FX y los dos de abajo ceden', () => {
    expect(torre.length - 1, 'la torre suma un renglón con el párrafo de la GA').toBe(1_108); // GD: y la GD, seis párrafos al frente y la FW sigue palabra por palabra. // GA: tres rondas añadieron su párrafo al frente y ninguna le quitó una palabra a la FW. // FZ: dos rondas añadieron su párrafo al frente y ninguna le quitó una palabra a la FW. // FY: la ronda siguiente añadió su párrafo y no le quitó una palabra a la FW. // GB: cuatro párrafos al frente y la FW sigue palabra por palabra. // GC: cinco párrafos al frente y la FW sigue palabra por palabra.
    expect(frente, 'el párrafo de la FW baja un puesto en el bloque').toBe(286); // GA: un párrafo más abre la torre, el de la FW baja del 282 al 283 y no le cambia una palabra. // GB: otro párrafo más y baja al 284. // GC: y otro más, al 285. // GD: y otro más, al 286, palabra por palabra.
    expect(torre[frente + 1], 'la FV cede el turno con su prefijo').toContain('Antes de FW, el bloque más reciente baja al gateway los dos brazos del bot conectado');
    expect(torre[frente + 2], 'la FU se pone al día del turno que la FV no le cedió').toContain('Antes de FV, el bloque más reciente no baja una línea de app: reescribe las');
    const parrafo = torre[frente];
    expect(parrafo, 'la torre dice cuántos pares hay').toContain(`**${base.length}** pares nombre-renglón`);
    expect(parrafo, 'la torre dice cuántos renglones').toContain(`**${new Set(base.map(([, a, i]) => `${a}:${i}`)).size}** renglones de **5** archivos`);
    expect(parrafo, 'la torre dice cuántos pares nombre-archivo').toContain(`**${PARES}** pares nombre-archivo`);
    expect(parrafo, 'la torre nombra los trece').toContain('`pendientes=13`');
    expect(parrafo, 'la torre cita la ternaria que la criba no ve').toContain("run(slot?'accounts.switch':'accounts.add'");
    expect(parrafo, 'la torre dice cuántos .java se barrieron').toContain('**111** `.java`');
    expect(parrafo, 'la torre cierra con el viaje').toContain('Cero cuenta real, cero viaje al miniPC, cero push');
  });

  it('la ficha de validación está en su sitio y no contradice el censo', () => {
    const validacion = filas('docs/validation.md');
    expect(validacion.length - 1, 'la validación suma el bullet y la ficha de la GA').toBe(3_042); // GD: y la GD subió el suyo y su ficha: dieciséis renglones más. // GA: la ronda subió su bullet al frente y su ficha por encima de la de la FZ: 15 renglones más. // FZ: la ronda siguiente subió su bullet al frente y su ficha por encima de la de la FY: 19 renglones más. // FY: la ronda siguiente subió su bullet al frente de «Ejecutado» y su ficha por encima de la de la FX. // GB: la ronda subió su bullet al frente y su ficha por encima de la de la GA: 15 renglones más. // GC: el suyo sube por encima del de la GB y su ficha, por encima de la de ella. // GE: el despliegue subió su bullet al frente y su ficha por encima de la de la GD: quince renglones más.
    const cabecera = validacion.findIndex(f => f.startsWith('### Ronda FW web ·'));
    const fv = validacion.findIndex(f => f.startsWith('### Ronda FV web ·'));
    expect(cabecera, 'la ficha de la FW está escrita').toBeGreaterThan(0);
    expect(fv, 'y va por encima de la de la FV').toBeGreaterThan(cabecera);
    const ejecutado = texto('docs/validation.md').split('## Ejecutado')[1]!.split('\n## ')[0]!;
    const bullets = ejecutado.trim().split('\n');
    expect(bullets[0], 'la GF subió su bullet al frente de «Ejecutado»').toContain('(ronda GF)'); // GA: tres rondas subieron sus bullets por encima: la FZ segunda, la FY tercera, la FX cuarta y el de la FW quinto, ninguno se borra. // GB: y todos bajan un puesto, con el de la GB primero. // GC: y bajan otro puesto, con el de la GC primero y el de la FW séptimo. // GD: y bajan otro más, con el de la GD primero y el de la FW octavo. // GE: y bajan otro más todavía, con el del despliegue primero y el de la FW noveno. // GF: y la sesión autenticada otro puesto más, con el de la FW décimo.
    expect(bullets[8], 'el bullet de la FX sigue escrito').toContain('(ronda FX)');
    expect(bullets[9], 'el bullet de la FW está en su sitio').toContain('(ronda FW)');
    const ficha = validacion.slice(cabecera, fv).join('\n');
    expect(ficha, 'la ficha dice los pares que mide la prueba').toContain(`**${base.length}** pares nombre-renglón sobre **13** renglones`);
    expect(ficha, 'la ficha dice los renglones de SettingsPage').toContain('**15** pares nombre-archivo');
    expect(ficha, 'la ficha copia la línea del portón').toContain('invocados-literales=325, pendientes=13, nombrados-sin-brazo=14, android-sin-brazo=15');
    expect(ficha, 'la ficha dice que no hubo build').toContain('index-CgbCcfu2.js');
    expect(ficha, 'la ficha nombra el llamado ajeno').toContain('AndroidCallsPage.tsx');
  });
});

describe('ronda FW · lo que pesa', () => {
  it('cero líneas de app: los cuatro archivos del gateway y del borde, intactos', () => {
    expect(filas('apps/api/src/telegram/rpc.ts').length - 1, 'renglones de rpc.ts').toBe(534);
    expect(peso('apps/api/src/telegram/rpc.ts'), 'rpc.ts').toBe(46_367);
    expect(filas('apps/api/src/telegram/web-operations.ts').length - 1, 'renglones del despacho').toBe(5_506);
    expect(peso('apps/api/src/telegram/web-operations.ts'), 'el despacho').toBe(370_115);
    expect(filas('apps/edge/src/index.ts').length - 1, 'renglones del borde').toBe(228);
    expect(peso('apps/edge/src/index.ts'), 'el borde').toBe(15_111);
    expect(criba.length - 1, 'renglones del portón').toBe(168);
    expect(peso('scripts/check-web-parity.mjs'), 'el portón').toBe(11_430);
  });
});
