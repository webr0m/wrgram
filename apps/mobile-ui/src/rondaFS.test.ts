import { readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { join, resolve } from 'node:path';

/**
 * Ronda FS: el portón cuenta también al revés.
 *
 * **Qué faltaba.** `scripts/check-web-parity.mjs` cortaba en las dos direcciones que miran desde la interfaz: la
 * lista RPC contra sus brazos (`:21`), cada brazo contra lo que Android declara (`:23`, «Método no declarado por
 * Android»), y dos cortes sobre lo que la interfaz escribe (`:147` los **13** que se llaman sin que nadie los
 * conteste, `:148` los **14** que se nombran sin brazo). Las dos últimas salen de `apps/mobile-ui/src`, así que un
 * nombre que Android declare y que ninguna capa de la interfaz escriba no aparecía en ninguna parte: la cuenta era
 * `14` y la realidad, `17`. `business.bot.pause`, `business.bot.remove` y `emojiStatus.state` estaban ciegos, y con
 * ellos cualquier nombre nuevo que Android añada sin que la web lo sepa.
 *
 * **Qué se mide aquí.** Que el censo sale del árbol y no de una cifra copiada: `BridgePolicy.java` declara
 * **406** nombres, `NativeBridge.java` despacha **482** y la web declara **389** brazos entre las cuatro listas que
 * los suman. Que los **17** sin brazo web son **15** métodos y dos cadenas de parámetro (`id`, `params`), el mismo
 * ruido que la línea `:18` ya descarta con `method`. Que los **15** tienen su `case` en el puente, o sea que lo que
 * falta es web y no Android. Que se parten **13** llamados + **1** nombrado (`groups.banned`) + **1** que ninguna
 * capa escribe, y que cada uno pertenece a la familia que se fija abajo.
 *
 * **Lo que no viaja.** FS no declara ningún brazo ni le pide nada nuevo a Telegram: `WEB_METHODS` sigue en **354**,
 * `HOST_ONLY_METHODS` en **5**, `rpc.ts` en **532** renglones y el cotejo TDLib en **822** llamadas sobre **43**
 * archivos. La cuenta nueva es observación, no comportamiento, y por eso el único archivo del gateway que cambia es
 * el script del portón. Nada contra una cuenta real.
 */

const raiz = resolve(import.meta.dirname, '../../..');
const texto = (ruta: string) => readFileSync(resolve(raiz, ruta), 'utf8').replace(/\r\n/g, '\n');
const filas = (ruta: string) => texto(ruta).split('\n');
const bytes = (ruta: string) => readFileSync(resolve(raiz, ruta)).length;
const java = 'apps/mobile/android/app/src/main/java/cc/webrom/wrgram/';

/** Leo la línea citada, para que un número suelto no valga como prueba. */
function linea(f: string[], at: number, aguja: string): string {
  const fila = f[at - 1];
  if (fila === undefined) throw new Error(`Falta la línea ${at}`);
  expect(fila, `línea ${at}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}

const criba = filas('scripts/check-web-parity.mjs');
const politica = filas(`${java}BridgePolicy.java`);
const puente = filas(`${java}NativeBridge.java`);
const rpc = texto('apps/api/src/telegram/rpc.ts');
const alcance = filas('apps/mobile-ui/src/desktopScope.ts');

/** Las cuatro listas que forman lo que la web sabe contestar, leídas como las lee la criba. */
const lista = (nombre: string) =>
  [...(new RegExp(`export const ${nombre} = \\[([\\s\\S]*?)\\] as const`).exec(rpc)?.[1] ?? '').matchAll(/'([a-zA-Z.]+)'/g)].map(match => match[1]);
const navegador = [...texto('apps/mobile-ui/src/web-browser.ts').matchAll(/new Set\(\[([^\]]+)\]/g)]
  .flatMap(match => [...match[1].matchAll(/'([^']+)'/g)].map(item => item[1]));
const brazosWeb = new Set<string>([...lista('WEB_METHODS'), ...lista('HOST_ONLY_METHODS'), ...navegador, 'connect', 'logout']);

const android = new Set([...texto(`${java}BridgePolicy.java`).matchAll(/"([a-z][a-zA-Z.]+)"/g)].map(match => match[1]).filter(name => name !== 'method'));
const casos = new Set([...texto(`${java}NativeBridge.java`).matchAll(/case "([a-z][a-zA-Z.]+)"/g)].map(match => match[1]));

/** Los dos cortes de la interfaz, barridos por su cuenta sobre las mismas fuentes que mira la criba. */
function fuentes(dir: string, into: string[] = []): string[] {
  for (const entrada of readdirSync(resolve(raiz, dir))) {
    const ruta = join(dir, entrada);
    if (statSync(resolve(raiz, ruta)).isDirectory()) fuentes(ruta, into);
    else if (/\.tsx?$/.test(entrada) && !entrada.includes('.test.')) into.push(ruta);
  }
  return into;
}
const llamados = new Set<string>();
const nombrados = new Set<string>();
for (const ruta of fuentes('apps/mobile-ui/src')) {
  const cuerpo = texto(ruta);
  for (const match of cuerpo.matchAll(/\b(?:request|run|sendRequest)(?:<[^(]*>)?\(\s*'([a-z][a-zA-Z0-9._]*)'/g)) llamados.add(match[1]);
  for (const match of cuerpo.matchAll(/'([a-z][a-z0-9_]*(?:\.[a-z0-9_]+)+)'/g)) nombrados.add(match[1]);
}
const pendientes = [...llamados].filter(name => !brazosWeb.has(name)).sort();
const nombradosSinBrazo = [...nombrados].filter(name => android.has(name) && !brazosWeb.has(name)).sort();

/** Los quince, agrupados por lo que son. La suma de las familias es la prueba de que no sobra ni falta ninguno. */
const FAMILIAS: Record<string, string[]> = {
  'varias cuentas en el aparato': ['accounts.add', 'accounts.remove', 'accounts.switch'],
  'llamadas': ['call.open'],
  'agenda sincronizada con el teléfono': ['contacts.sync.now', 'contacts.sync.set'],
  'WR IA y los ajustes del aparato': ['native.assistant', 'native.settings'],
  'actualización de la app': ['updates.check', 'updates.complete', 'updates.open', 'updates.start'],
  'reproducción en el visor nativo': ['media.play'],
  'lista de expulsados de una comunidad': ['groups.banned'],
  // FV: `business.bot.pause` y `business.bot.remove` ya bajan su brazo en el despacho, así que salen del censo y de las familias.
  'estado emoji, que viaja empujado': ['emojiStatus.state'], 'privacidad de la ventana Android': ['screen.context'],
};
const CIEGOS = [...android].filter(name => !brazosWeb.has(name) && name !== 'id' && name !== 'params').sort();

describe('ronda FS · el corte nuevo del portón', () => {
  it('las cinco líneas del revés caen donde se leen', () => {
    linea(criba, 149, '// El revés de la pastilla: `BridgePolicy.java` declara cuatrocientos seis nombres');
    linea(criba, 151, '`business.bot.pause` y `business.bot.remove` son el caso');
    linea(criba, 153, '// ruido que ya se descarta con `method` más arriba.');
    linea(criba, 154, "const artifacts = new Set(['id', 'params']);");
    linea(criba, 155, 'const orphan = [...android].filter(name => !all.has(name) && !artifacts.has(name)).sort();');
    linea(criba, 159, 'androidNoArm: orphan.length, androidNoArmList: orphan,');
    linea(criba, 163, 'android-sin-brazo=${report.androidNoArm}');
  });

  it('los dos cortes de antes y la guarda hacia adelante siguen en su renglón', () => {
    linea(criba, 17, 'const all = new Set([...methods, ...browser, ...sessionRoutes, ...host]);');
    linea(criba, 18, ".filter(name => name !== 'method'));");
    linea(criba, 23, 'Método no declarado por Android');
    linea(criba, 147, 'const pending = [...invoked].filter(name => !all.has(name)).sort();');
    linea(criba, 148, 'const named = [...quoted].filter(name => android.has(name) && !all.has(name)).sort();');
    // La cuenta nueva entra en el informe sin mover las claves que ya leían las rondas II, FH y FR.
    linea(criba, 158, 'invokedLiteral: invoked.size, pendingLiteral: pending.length, pending, quotedGap: named.length, quotedGapList: named,');
  });

  it('el script pesa lo que dice la ficha y no tocó nada del gateway', () => {
    expect(criba.length - 1, 'renglones del portón').toBe(168);
    expect(bytes('scripts/check-web-parity.mjs'), 'bytes del portón').toBe(11_430);
    expect(lista('WEB_METHODS').length, 'la lista RPC').toBe(356);
    expect(lista('HOST_ONLY_METHODS').length, 'la lista de host').toBe(5);
    expect(rpc.split('\n').length - 1, 'rpc.ts cambió de renglón').toBe(534);
    expect(bytes('apps/api/src/telegram/web-operations.ts'), 'el despacho no se tocó').toBe(370_115); // FT: el trabajo ajeno de transferencias escribe 240 bytes encima del despacho sin abrir renglón.
  });
});

describe('ronda FS · el censo, sacado del árbol', () => {
  it('cuatrocientos siete declarados, cuatrocientos ochenta y tres despachados, trescientos ochenta y nueve brazos web', () => {
    expect(android.size, 'nombres de `BridgePolicy.java`').toBe(407);
    expect(casos.size, 'etiquetas `case` de `NativeBridge.java`').toBe(483);
    expect(brazosWeb.size, 'nombres con brazo en la web').toBe(389); // FV: los dos brazos del bot conectado entran en `WEB_METHODS`.
    expect(navegador.length, 'el Set de `web-browser.ts`').toBe(26);
  });

  it('dieciocho sin brazo web, de los cuales dos no son métodos', () => { // FV: el censo baja de diecinueve a diecisiete con los dos brazos del bot.
    const brutos = [...android].filter(name => !brazosWeb.has(name)).sort();
    expect(brutos.length, 'sin brazo web').toBe(18);
    expect(brutos.filter(name => !casos.has(name)), '`id` y `params` son lo único que el puente tampoco despacha').toEqual(['id', 'params']);
    expect(CIEGOS).toEqual(brutos.filter(name => name !== 'id' && name !== 'params'));
  });

  it('los dieciséis son métodos de verdad: los dieciséis tienen su `case`', () => { // FV: salen del censo los dos del bot conectado.
    expect(CIEGOS).toEqual(['accounts.add', 'accounts.remove', 'accounts.switch', 'call.open',
      'contacts.sync.now', 'contacts.sync.set', 'emojiStatus.state', 'groups.banned', 'media.play', 'native.assistant', 'native.settings', 'screen.context',
      'updates.check', 'updates.complete', 'updates.open', 'updates.start']);
    for (const nombre of CIEGOS) expect(casos.has(nombre), `${nombre} no tiene brazo en Android tampoco`).toBe(true);
  });

  it('las familias salen exactas: catorce llamados, uno nombrado, uno que ninguna capa escribe', () => { // FV: los dos del bot dejan de ser hueco, así que el tercer montón queda en uno.
    const todas = Object.values(FAMILIAS).flat();
    expect(todas.length, 'una familia repite un nombre').toBe(new Set(todas).size);
    expect([...todas].sort()).toEqual(CIEGOS);
    expect(pendientes).toEqual([...todas].filter(nombre => llamados.has(nombre)).sort());
    expect(pendientes.length, 'los que la interfaz llama').toBe(14);
    expect(nombradosSinBrazo).toEqual([...pendientes, 'groups.banned'].sort());
    expect(nombradosSinBrazo.length, 'los que la interfaz nombra').toBe(15);
    for (const nombre of ['business.bot.pause', 'business.bot.remove', 'emojiStatus.state']) {
      expect(nombrados.has(nombre), `${nombre} sí lo nombra alguien`).toBe(false);
    }
  });

  it('los cuatro nombres que la interfaz no escribe están dichos donde Android los escribe', () => {
    linea(puente, 586, 'case "groups.banned":bannedMembers(p,a);break;');
    linea(puente, 657, 'case "business.bot.pause":requireAccount();perform(new TdApi.ToggleBusinessConnectedBotChatIsPaused(');
    linea(puente, 658, 'case "business.bot.remove":requireAccount();perform(new TdApi.RemoveBusinessConnectedBotFromChat(');
    linea(puente, 801, 'case "emojiStatus.state":emojiStatusState(a);break;');
    linea(politica, 25, '"groups.banned"');
    linea(politica, 27, '"emojiStatus.state"');
    linea(politica, 39, '"business.bot.pause","business.bot.remove"');
    // `groups.banned` sí tiene dónde nombrarse: el aviso de alcance del escritorio lo incluye entre lo pendiente.
    linea(alcance, 93, "'groups.banned'");
  });

  it('`emojiStatus.state` no es un hueco olvidado: está escrito por qué no se nombra', () => {
    linea(alcance, 58, '`emojiStatus.state` se queda fuera de la lista a');
    linea(alcance, 60, 'la compuerta BJ solo admite afirmar lo que la interfaz nombra');
    expect(casos.has('emojiStatus.state'), 'el puente lo despacha').toBe(true);
    expect(brazosWeb.has('emojiStatus.state'), 'y la web no lo tiene').toBe(false);
  });
});

describe('ronda FS · lo que quedó escrito', () => {
  const validacion = texto('docs/validation.md');
  const torre = texto('docs/web-tdlib.md');
  const TITULO = 'Antes de FT, el bloque más reciente no baja código al gateway: le da la vuelta al cotejo de nombres y cuenta los'; // FT: la torre cede el turno con su prefijo, como cedieron la FQ ante la FR y la FR ante la FS.

  it('la ficha está en su sitio y el bullet de «Ejecutado» también', () => {
    expect(validacion).toContain('### Ronda FS web · el portón cuenta los diecisiete nombres de Android sin brazo web · 1 de diciembre de 2026');
    expect(validacion.indexOf('### Ronda FS web')).toBeLessThan(validacion.indexOf('### Ronda FR web'));
    const ejecutado = validacion.split('## Ejecutado')[1]!.split('\n## ')[0]!;
    expect(ejecutado, 'el bullet de la ronda está en «Ejecutado»').toContain('(ronda FS)');
    expect(validacion, 'la ficha copia la línea del portón con su cifra nueva').toContain('android-sin-brazo=17');
    expect(validacion, 'sigue sin viaje al miniPC').toContain('cero viaje al miniPC');
  });

  it('la torre cede el turno y su párrafo dice lo mismo que mide esta prueba', () => {
    const filasTorre = torre.split('\n');
    expect(filasTorre.length - 1, 'la torre suma un renglón con el párrafo de la GA').toBe(1_108); // GD: y la GD añade el suyo, con la FS intacta. // GA: la ronda añade su párrafo al frente y deja el de la FS donde está. // FZ: la ronda siguiente añadió su párrafo al frente y deja el de la FS donde está. // FY: la ronda siguiente añade su párrafo al frente y deja el de la FS donde está, con el prefijo que le cedió la FT. // GB: y una más encima, con la FS intacta. // GC: y otra más, con la FS intacta.
    const actual = filasTorre.findIndex(fila => fila.startsWith(TITULO));
    const cedido = filasTorre.findIndex(fila => fila.startsWith('Antes de FS, el bloque más reciente baja al gateway el aviso del fondo por defecto'));
    expect(actual, 'el párrafo nuevo de la torre').toBeGreaterThanOrEqual(0);
    expect(cedido, 'el párrafo de la FR cede el turno').toBe(actual + 1);
    for (const aguja of ['**406** nombres', '**482**', '**387** brazos', '**19** declarados', '**13** los llama la interfaz', '**1** solo se nombra en el aviso de alcance', 'business.bot.pause', 'emojiStatus.state', 'Cero cuenta real y cero viaje al miniPC']) {
      expect(filasTorre[actual], `el párrafo de la FS olvidó ${aguja}`).toContain(aguja);
    }
    // Las tres cifras del censo no pueden decir cosas distintas en la torre y en el árbol.
    expect(filasTorre[actual]).toContain('**17** métodos');
  });
});
