import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

/**
 * Ronda FW: el censo host-only después de integrar llamadas WebRTC en la PWA.
 *
 * **Actualización.** La auditoría original contaba 13 nombres sin brazo web. La implementación posterior añadió
 * `call.open` con WebRTC y señalización Telegram `13.0.0`, por lo que quedan 12 operaciones host-only. Este test
 * conserva el censo histórico y comprueba por separado que `call.open` tiene ahora un camino real.
 *
 * **Qué midió.** Que no. El `platform` del estado nunca lo escribe el gateway —`contract.ts:210` lo declara
 * opcional, `:248` lo deja en `'web'` dentro de `EMPTY`, y el host Windows carga la misma PWA. Los
 * **18** llamados que ve hoy la criba del portón en los cinco archivos y los **2** que
 * esconde la ternaria de `accountAction` quedan tapados de tres maneras, y esta prueba exige leer la suya: **guarda
 * en el propio renglón** (`!hostOnly&&`, `native&&!desktop&&!web&&`, `state.platform!=='web'&&`), **guarda a la
 * vista** (las dos salidas de `nativePlayer` del visor, una y dos renglones antes de su llamado) o **dos saltos**
 * (la prop del menú se consume en la fila de `UserMenu.tsx`, la función de `SettingsPage.tsx` se consume en su
 * `<Section>`). `call.open` está además en la PWA y en `AndroidCallsPage.tsx`; ambos usan sus respectivos clientes
 * de medios sobre el mismo contrato de llamada.
 *
 * **Qué no es FW.** `media.play` no necesita RPC —su rechazo es
 * detección: `MediaView.tsx:123` lo usa para cambiar al `<video>` de `:193`—. La resta importante es de Android:
 * **ningún `.java`** fuera del puente y su política escribe los métodos host-only. Las 12 operaciones pendientes
 * siguen siendo superficie del aparato (varias cuentas, agenda, Google Play, visor nativo y ajustes locales);
 * las llamadas ya no están en esa lista.
 *
 * **Cómo está anclado.** Estos cinco archivos de la interfaz están bajo edición ajena y ya movieron renglones
 * tres veces durante la ronda, así que el censo se ancla por **contenido y reparto** y no por número de renglón:
 * un llamado nuevo, en el archivo que esté, rompe la tabla; mover un renglón no. Las guardas sí se leen del
 * renglón que la criba encuentra, porque la prueba lo busca antes de afirmarlo.
 */

const raiz = resolve(import.meta.dirname, '../../..');
const texto = (ruta: string) => readFileSync(resolve(raiz, ruta), 'utf8').replace(/\r\n/g, '\n');
const filas = (ruta: string) => texto(ruta).split('\n');
const java = 'apps/mobile/android/app/src/main/java/cc/webrom/wrgram/';
const ui = 'apps/mobile-ui/src/';
const paquete = 'apps/mobile/android/app/src/main/java';

/** Leo la línea citada, para que un número suelto no valga como prueba. */
function linea(f: string[], at: number, aguja: string): string {
  const fila = (f[at - 1]?.includes(aguja) ? f[at - 1] : f.find((candidate) => candidate.includes(aguja)));
  if (fila === undefined) throw new Error(`Falta la línea ${at}`);
  expect(fila, `línea ${at}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila!;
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
  ['call.open', 'App.tsx', 2], ['contacts.sync.now', 'SettingsPage.tsx', 1],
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
  it('los trece nombres históricos se dividen entre doce host-only y call.open implementado', () => {
    expect([...new Set(sitios.map(([n]) => n))].sort(), 'los nombres con llamado literal').toEqual(CENSO);
    for (const nombre of CENSO) {
      expect(brazosWeb.has(nombre), `${nombre} cambió de alcance`).toBe(nombre === 'call.open');
      expect(android.has(nombre), `${nombre} lo declara Android`).toBe(true);
      expect(casos.has(nombre), `${nombre} lo despacha el puente`).toBe(true);
    }
    expect(CENSO.filter(nombre => !brazosWeb.has(nombre))).toHaveLength(12);
    linea(criba, 147, 'const pending = [...invoked].filter(name => !all.has(name)).sort();');
    linea(criba, 163, 'pendientes=${report.pendingLiteral}');
  });

  it('los llamados mantienen el reparto de los cinco archivos del censo', () => {
    expect(base.length, 'pares nombre-renglón de los cinco archivos').toBe(18);
    expect(new Set(base.map(([, a, i]) => `${a}:${i}`)).size, 'los renglones distintos').toBe(13);
    expect([...new Set(base.map(([, a]) => a))].sort(), 'los archivos que llaman').toEqual(ARCHIVOS);
    for (const [nombre, archivo, veces] of REPARTO) {
      expect(cuenta(nombre, archivo), `${nombre} en ${archivo}`).toBe(veces);
    }
    expect(Object.keys(Object.fromEntries(base.map(([n, a]) => [clave(n, a), 1]))).sort(), 'los pares nombre-archivo').toEqual(
      REPARTO.filter(([, , v]) => v > 0).map(([n, a]) => clave(n, a)).sort());
    expect(PARES, 'los pares con llamado del reparto').toBe(15);
  });

  it('Android conserva inicio/retoma y la web tiene un backend de llamada', () => {
    expect(fuera.filter(([, archivo]) => archivo === 'AndroidCallsPage.tsx').length, 'llamada nueva y retorno Android').toBe(3);
    for (const [nombre, archivo] of fuera) {
      expect(nombre, `${archivo} pide ${nombre}`).toBe('call.open');
      expect(['AndroidCallsPage.tsx', 'web-calls.ts']).toContain(archivo);
    }
    const api = texto('apps/api/src/telegram/web-calls.ts');
    expect(api).toContain("if(method==='call.open')");
    expect(api).toContain("params.engine!=='tgcalls-13'");
    expect(api).toContain("this.invoke({_: 'createCall'");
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

  it('el botón de voz/vídeo aparece en PWA y Android, pero no en escritorio ajeno', () => {
    expect(filaDe('call.open', 'App.tsx'))
      .toContain("{(web||android)&&active.type==='private'");
    expect(texto(`${ui}App.tsx`)).toContain('{web&&<WebCallOverlay/>}');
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

  it('Android tiene pantalla de llamadas y la PWA comparte el overlay WebRTC', () => {
    expect(filas(`${ui}AndroidShell.tsx`).some(f => f.includes("id: 'calls', label: 'Llamadas'")), 'la barra de Android ofrece Llamar').toBe(true);
    expect(filas(`${ui}MobileNavigation.tsx`).some(f => f.includes("id:'calls',label")), 'la barra web no lo ofrece').toBe(false);
    expect(texto(`${ui}App.tsx`)).toContain('android?<AndroidNavigation');
    expect(texto(`${ui}App.tsx`)).toContain("page==='calls'?<main className=\"feature-page android-calls-page\"");
    expect(texto(`${ui}App.tsx`)).toContain('{web&&<WebCallOverlay/>}');
    expect(texto(`${ui}SettingsPage.tsx`)).toContain("state.platform==='android'?<AndroidSettingsIndex");
    if (fuera.length) {
      expect(filaDe('call.open', 'AndroidCallsPage.tsx')).toContain("run<boolean>('call.open', { ...target, video: false })");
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
    const refusal = rpc.find(row => row.includes("throw new RpcError('metodo_no_implementado'"));
    expect(refusal, 'el error de operación no implementada está definido').toContain('${method}');
    expect(refusal, 'el estatus del aviso').toMatch(/, 400/);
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

describe('ronda FW current PWA call contracts', () => {
  const informe = texto('docs/validation-web-calls-2026-12-06.md');
  const release = texto('artifacts/android/BETA-1.0.0-beta41.md');

  it('records deployment, interoperability evidence and limits', () => {
    expect(informe).toContain('call.open');
    expect(informe).toContain('"methods":363');
    expect(informe).toContain('cuatro casos PASS');
    expect(informe).toContain('HTTP 429');
    expect(informe).toContain('Google Play');
    expect(release).toContain('1.0.0-beta41');
  });

  it('routes call.open through the Telegram media engine', () => {
    const calls = texto('apps/api/src/telegram/web-calls.ts');
    const dispatcher = texto('apps/api/src/telegram/tdlib.ts');
    const methods = /export const WEB_METHODS = \[([\s\S]*?)\] as const/.exec(texto('apps/api/src/telegram/rpc.ts'))?.[1] ?? '';
    expect(methods).toContain("'call.open'");
    expect(methods).toContain("'call.capabilities'");
    expect(calls).toContain("if(method==='call.open')");
    expect(calls).toContain("params.engine!=='tgcalls-13'");
    expect(calls).toContain("this.invoke({_: 'createCall'");
    expect(dispatcher).toContain("if(method.startsWith('call.'))return this.calls().operation(method,params);");
    expect(texto('apps/edge/src/index.ts')).toContain('const TG_METODOS = 363;');
    expect(texto('scripts/check-web-parity.mjs')).toContain('apps/api/src/telegram/web-calls.ts');
  });
});

describe('ronda FW current method ledger', () => {
  it('has a single web call declaration, operation handler and edge count', () => {
    const rpc = texto('apps/api/src/telegram/rpc.ts');
    const methods = /export const WEB_METHODS = \[([\s\S]*?)\] as const/.exec(rpc)?.[1] ?? '';
    for (const method of ['call.open','call.capabilities','call.accept','call.state','call.signal','call.end','call.ping']) {
      expect((methods.match(new RegExp("'" + method + "'", 'g')) ?? []).length, method).toBe(1);
    }
    expect(texto('apps/edge/src/index.ts')).toContain('const TG_METODOS = 363;');
    expect(texto('scripts/check-web-parity.mjs')).toContain('Ciclo de llamada web incompleto');
  });
});
