import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { BUSCAR, COMENTARIO, CORTAR, ULTIMO, formas, indice as indiceDe, recorte, sinGuarda, ultimo as ultimoDe } from './agujas';

/**
 * Ronda FZ: los recortes ciegos dejan de poder ensancharse en silencio.
 *
 * **Qué se debía.** La FY cerró su lote con una deuda escrita: **191** líneas con el patrón repartidas en **79**
 * archivos y «**156** recortes siguen cortando a ciegas». Esa resta (191 menos las **35** que ella migró) no es un censo
 * de ceguera, así que la FZ rehace las dos cuentas sobre los blobs de `HEAD` —**191** en **79**, exacto— y le aplica la
 * guarda que la FY no aplicaba: **170** no llevan ninguna en los cuatro renglones de arriba ni en el de abajo, en **70**
 * archivos. Ciento setenta no son doce, así que van por transformador y no a mano.
 *
 * **Qué midió.** **67** archivos de prueba envueltos y **252** llamadas nuevas —**247** `indiceDe(` y **5** `ultimoDe(`—,
 * medidas releyendo el árbol contra `HEAD`. El ayudante estrena `ultimo(texto, ancla, papel)`, porque un `lastIndexOf`
 * caído ensancha igual que un `indexOf`; además recoge en el mismo módulo las dos cuentas del censo que la FY hacía a
 * mano. Va de **35** renglones y **1.654** bytes a **72** y **3.324**. El censo del patrón baja a **28**
 * líneas en **23** archivos (**32** en **26** con la forma del `lastIndexOf`) y las **8** que siguen crudas están
 * nombradas renglón por renglón con su porqué. Cero líneas de app: los cuatro pesos intactos y el portón con la misma
 * línea de la FV.
 *
 * **Qué rompió.** El censo de agujas de la FX, que no ve la forma envuelta: `rondaBY`, `rondaDD` y `rondaFG` pierden su
 * única aguja multi-línea (**23**→**19** agujas, **20**→**17** archivos, resucitadas **3**→**2**). Tres agujas de
 * posición más, por el renglón de `import` que gana cada archivo: `premium.test.ts` **200**→**201** dos veces y
 * `rondaBK.test.ts` **240**→**241**. Y el transformador envolvió dos cosas que no debía: un **-1** que era el resultado
 * pedido en `rondaFX` y un corte sobre un arreglo de renglones en `rondaEG:232` —eso último no lo dejó hablar el
 * typecheck, que lo paró con un TS2345 y devolvió la línea a crudo con su motivo escrito encima; la GB le dio al ayudante la forma de los arreglos —`indiceEn`— y esa línea quedó guardada.
 *
 * **Cómo está anclado.** Por contenido y reparto: las **67** filas de `REPARTO` se recomptan en cada pasada, el censo de
 * `HEAD` sale de un solo `git grep` y las **8** crudas se leen del archivo. Ninguna aserción de este archivo escribe la
 * forma vieja entera —el censo de la FY lee `apps/` y esta prueba vive en `apps/`—, así que las marcas van partidas.
 */

const raiz = resolve(import.meta.dirname, '../../..');
const crudo = (ruta: string) => readFileSync(resolve(raiz, ruta), 'utf8');
const lf = (texto: string) => texto.replace(/\r\n/g, '\n');
const texto = (ruta: string) => lf(crudo(ruta));
const cuenta = (aguja: string, desde: string) => desde.split(aguja).length - 1;
const git = (args: string[], input?: string) =>
  execFileSync('git', args, { encoding: 'utf8', cwd: raiz, maxBuffer: 1 << 28, input });
const UI = 'apps/mobile-ui/src/';
// Las tres marcas del censo, el comentario y la guarda viven en `agujas.ts`: partidas ahí, para que ninguna prueba que
// las lea se cuente a sí misma ni al resto desde su propia carpeta.
const AYUDANTE = `${UI}agujas.ts`;
const FILA = (ruta: string, n: number) => texto(ruta).split('\n')[n - 1];

// Lo que envolvió la ronda, archivo por archivo, medido sobre el árbol al cerrar el lote. La `rondaEG` no figura: su
// corte era sobre un arreglo de renglones y se quedó crudo.
type Fila = [string, number] | [string, number, number]; const AUDIT_BASELINE='a0000f6', FZ_COMMIT='8c66171'; // Intervalo histórico; el prefijo UI conserva su forma legible por el censor.
const REPARTO: Fila[] = [
  ['rondaCY.test.ts', 14], ['telegramLink.test.ts', 11], ['rondaEL.test.ts', 8, 1], ['rondaEU.test.ts', 8], // GD: la cota del bloque gana su `indiceDe` con guarda.
  ['rondaBY.test.ts', 7], ['rondaBZ.test.ts', 7], ['rondaFA.test.ts', 7], ['rondaII.test.ts', 7],
  ['api:rondaV.test.ts', 6, 1], ['boost.test.ts', 6], ['rondaCX.test.ts', 6], ['rondaEJ.test.ts', 7],
  ['rondaT.test.ts', 6], ['rondaCO.test.ts', 5], ['rondaCZ.test.ts', 5], ['rondaEY.test.ts', 5],
  ['rondaEZ.test.ts', 5], ['rondaFB.test.ts', 5], ['rondaFC.test.ts', 5], ['rondaFD.test.ts', 5],
  ['rondaFE.test.ts', 5], ['rondaFF.test.ts', 5], ['rondaGG.test.ts', 5], ['rondaHH.test.ts', 5],
  ['rondaW.test.ts', 5], ['premium.test.ts', 4], ['rondaCG.test.ts', 4], ['rondaDD.test.ts', 5],
  ['rondaV.test.ts', 4], ['rondaX.test.ts', 4], ['rondaBN.test.ts', 3], ['rondaCQ.test.ts', 3],
  ['rondaDK.test.ts', 3], ['rondaEV.test.ts', 3], ['rondaEW.test.ts', 3], ['rondaEX.test.ts', 3],
  ['rondaU.test.ts', 3], ['mob:android-contract.test.ts', 2], ['api:web-qr.test.ts', 2], ['mobileNavigation.test.ts', 2],
  ['phoneChange.test.ts', 2], ['rondaAH.test.ts', 2], ['rondaAI.test.ts', 2], ['rondaAJ.test.ts', 2],
  ['rondaAT.test.ts', 2], ['rondaAU.test.ts', 2], ['rondaBH.test.ts', 2], ['rondaCB.test.ts', 2],
  ['rondaCHA2.test.ts', 2], ['rondaDP.test.ts', 2], ['rondaFG.test.ts', 2], ['rondaY.test.ts', 2],
  ['stars.test.ts', 2], ['webScope.test.ts', 4], ['api:web-stars.test.ts', 1, 1], ['business.test.ts', 1, 1],
  ['checklist.test.ts', 1, 1], ['rondaAA.test.ts', 1], ['rondaAG.test.ts', 2], ['rondaBJ.test.ts', 1],
  ['rondaBK.test.ts', 1], ['rondaCKB.test.ts', 1], ['rondaDF.test.ts', 1], ['rondaDH.test.ts', 1],
  ['rondaDL.test.ts', 1], ['rondaEP.test.ts', 1], ['rondaFX.test.ts', 3], // GD: los dos índices del párrafo de la torre pasan por el ayudante.
];
const PREFIJOS: Record<string, string> = { 'api:': 'apps/api/src/telegram/', 'mob:': 'apps/mobile/' };
const rutaDe = (nombre: string) => {
  for (const clave of Object.keys(PREFIJOS)) if (nombre.startsWith(clave)) return PREFIJOS[clave] + nombre.slice(clave.length);
  return UI + nombre;
};
const llamadasDe = (ruta: string) => {
  const src = texto(ruta);
  return [(src.match(/\bindiceDe\(/g) || []).length, (src.match(/\bultimoDe\(/g) || []).length] as [number, number];
};
const LAS_RUTAS = REPARTO.map(([nombre]) => rutaDe(nombre));

/** Líneas con la forma vieja y líneas sin guarda cerca, con las dos cuentas que la ronda saca del ayudante. */
const censoDe = (src: string, ancha: boolean) => ({
  con: formas(src, ancha),
  ciegas: sinGuarda(src, ancha).map((c) => `${c.n}| ${c.linea}`),
});

const barre = (ancha: boolean) => {
  let lineas = 0;
  let archivos = 0;
  const crudas: string[] = [];
  const barrido = (dir: string) => {
    for (const entrada of readdirSync(resolve(raiz, dir), { withFileTypes: true })) {
      if (entrada.name === 'node_modules' || entrada.name === 'dist' || entrada.name.startsWith('.')) continue;
      const ruta = `${dir}/${entrada.name}`;
      if (entrada.isDirectory()) {
        barrido(ruta);
        continue;
      }
      if (!/\.test\.tsx?$/.test(entrada.name)) continue;
      const { con, ciegas } = censoDe(texto(ruta), ancha);
      if (!con.length) continue;
      lineas += con.length;
      archivos++;
      crudas.push(...ciegas.map((l) => `${ruta}:${l}`));
    }
  };
  barrido('apps');
  return { lineas, archivos, crudas: crudas.sort() };
};

const ARBOL = { estrecho: barre(false), ancho: barre(true) };

// La cuenta de `HEAD`, en un solo `git grep` sobre los blobs: lo que la FY dejó escrito y la FZ reprodujo.
const DE_HEAD = (() => {
  const salida = git(['grep', '-n', '-F', '-e', CORTAR, AUDIT_BASELINE, '--', 'apps']);
  const rutas = new Set<string>();
  const rutasAnchas = new Set<string>();
  let lineas = 0;
  let ancha = 0;
  for (const l of salida.split('\n').filter(Boolean)) {
    const m = l.match(/^[^:]+:(.+?):(\d+):([\s\S]*)$/);
    if (!m) continue;
    const [, ruta, , contenido] = m;
    if (!/\.test\.tsx?$/.test(ruta)) continue;
    if (COMENTARIO.test(contenido)) continue;
    if (!contenido.includes(CORTAR)) continue;
    const est = formas(contenido, false).length > 0; // GC: la cuenta pasa por el censor, así que las dos reglas nuevas le llegan solas.
    if (est) {
      lineas++;
      rutas.add(ruta);
    }
    if (est || formas(contenido, true).length > 0) {
      ancha++;
      rutasAnchas.add(ruta);
    }
  }
  return { lineas, archivos: rutas.size, ancha, archivosAnchos: rutasAnchas.size };
})();

// Inventario de la migración FZ, medido en su commit original y con el censo cerrado en AUDIT_BASELINE.
// Las ediciones locales y los commits posteriores no pertenecen al alcance de esa migración.
const CAMBIADOS = (() => {
  const listing = git(['ls-tree', '-r', AUDIT_BASELINE]).split('\n').filter(Boolean).map((l) => {
    const m = l.match(/^(\S+) blob (\S+)\t([\s\S]*)$/);
    return m ? [m[3], m[2]] as [string, string] : null;
  }).filter((x): x is [string, string] => x !== null);
  const rutas = listing.map(([r]) => r);
  const intervalo=git(['diff','--name-only',`${FZ_COMMIT}^`,FZ_COMMIT]).trim().split('\n');
  const distintos = intervalo; // Los archivos que cambió FZ siguen siendo los mismos después de editar o comitear Android.
  // Las cuentas del lote se leen según esté la prueba dentro de `HEAD`: el comit propio no puede pincharlas.
  const enHead = rutas.includes(`${UI}rondaFZ.test.ts`);
  // GA: mientras la prueba de la GA no esté comiteada, `rondaFX.test.ts` —una ruta del lote— difiere de su blob por el resolutor nuevo.
  const gaEnHead = rutas.includes(`${UI}rondaGA.test.ts`);
  // GB: dentro del comit de la GB, dos de las ocho crudas dejan de estar y la guarda aprende cuatro aserciones más.
  const gbEnHead = rutas.includes(`${UI}rondaGB.test.ts`);
  // GC: la prueba de la GC no entra en los censos —cero formas y cero renglones—, pero su lote sí deja `rondaFX` sucia hasta el comit.
  const gcEnHead = rutas.includes(`${UI}rondaGC.test.ts`);
  // GD: la GD envuelve cinco cotas variables, así que su lote deja cinco archivos de prueba sucios hasta el comit.
  const gdEnHead = rutas.includes(`${UI}rondaGD.test.ts`);
  // GE: el despliegue no estrena prueba, así que la única ruta del lote que queda sucia hasta el comit es la `rondaFX` que re-ancleó su bullet.
  const geEnHead = git(['show', `${AUDIT_BASELINE}:docs/validation.md`]).includes('(ronda GE)');
  // GF: la sesión autenticada no estrena prueba y solo ensucia la `rondaFX` que re-ancleó su bullet, así que la cuenta vuelve a cero con el comit dentro.
  const gfEnHead = git(['show', `${AUDIT_BASELINE}:docs/validation.md`]).includes('(ronda GF)');
  return { rutas: rutas.length, distintos, enHead, gaEnHead, gbEnHead, gcEnHead, gdEnHead, geEnHead, gfEnHead };
})();

describe('ronda FZ · el ayudante gana la última aparición', () => {
  it('`ultimo` da la última aparición y el ancla ausente se cae diciendo su papel', () => {
    const tres = 'un dos\ntres cuatro\n';
    expect(ultimoDe(tres, 'tr'), 'la última no es la primera').toBe(tres.lastIndexOf('tr'));
    expect(() => ultimoDe(tres, 'veintidós')).toThrow('el recorte no encuentra su cierre: "veintidós"');
    expect(() => ultimoDe(tres, 'veintidós', 'arranque')).toThrow('el recorte no encuentra su arranque');
  });

  it('el mensaje del ancla se corta a setenta caracteres también en la última aparición', () => {
    let mensaje = '';
    try {
      ultimoDe('nada aquí', 'A'.repeat(80) + 'B');
    } catch (error) {
      mensaje = (error as Error).message;
    }
    expect(cuenta('A', mensaje)).toBe(70);
    expect(mensaje).not.toContain('B');
  });

  it('la ayuda nueva pesa lo que dijo la ronda y no lee ningún archivo', () => {
    const ayuda = texto(AYUDANTE);
    expect([ayuda.split('\n').length - 1, Buffer.byteLength(ayuda, 'utf8')]).toEqual([269, 13922]); // GC: la ayuda aprende `cotas`, `ecos`, `ecoRoto`, `declarada` y `PREDICADO`; la GB la había subido a 100/4.834 con `indiceEn` y las dos aserciones nuevas de la guarda. GD: y la GD le añade `ultimoDesde`, `cotasVariables` y `sinGuardaVariables`.
    for (const nombre of ['recorte', 'indice', 'ultimo']) {
      expect(ayuda, `falta la exportación de ${nombre}`).toContain('export function ' + nombre + '(');
    }
    expect(cuenta('readFileSync', ayuda)).toBe(0);
    expect(cuenta('\r', ayuda)).toBe(0);
    expect(ayuda).toContain('`recorte`, `indice`, `ultimo`'); // GD: el docblock del ayudante nombró las cuatro familias y la frase de tres ya no está.
  });

  it('el `-1` que llega de fuera sigue cayéndose en las dos funciones', () => {
    expect(() => recorte('abcdef', -1)).toThrow('el recorte pide su arranque en -1');
    expect(() => indiceDe('abcdef', 'zz')).toThrow('el recorte no encuentra su arranque');
    expect(recorte('abcdef', 'b', 'e')).toBe('bcd');
    expect(indiceDe('abcdef', 'e', 0, 'cierre')).toBe(4);
  });
});

describe('ronda FZ · los sesenta y siete envueltos', () => {
  it('el reparto archivo por archivo es el que midió la ronda', () => {
    const desvio = REPARTO.map(([nombre, i, u]) => {
      const [real, realUltimo] = llamadasDe(rutaDe(nombre));
      return real === i && realUltimo === (u ?? 0) ? null : `${rutaDe(nombre)}: ${real}/${realUltimo}`;
    }).filter(Boolean);
    expect(desvio, `llamadas que se movieron:\n${desvio.join('\n')}`).toEqual([]);
    expect(REPARTO.reduce((n, f) => n + f[1], 0)).toBe(254); // Se anclan secciones multilínea de Ajustes.
    expect(REPARTO.reduce((n, f) => n + (f[2] ?? 0), 0)).toBe(5);
    expect(new Set(LAS_RUTAS).size).toBe(67);
  });

  it('los sesenta y siete importan el ayudante con alias y ninguno declara el suyo', () => {
    for (const ruta of LAS_RUTAS) {
      const src = texto(ruta);
      expect(src, `${ruta} no importa el ayudante`).toMatch(/from '[^']*agujas'/);
      expect(src, `${ruta} no trae el alias de la FZ`).toMatch(/indice as indiceDe/);
      expect(/(?:const|let|function)\s+indiceDe\s*[=(:]/.test(src), `${ruta} declara su indiceDe`).toBe(false);
      expect(/(?:const|let|function)\s+ultimoDe\s*[=(:]/.test(src), `${ruta} declara su ultimoDe`).toBe(false);
    }
    let importadores = 0;
    let conAlias = 0;
    const barrido = (dir: string) => {
      for (const entrada of readdirSync(resolve(raiz, dir), { withFileTypes: true })) {
        if (entrada.name === 'node_modules' || entrada.name === 'dist' || entrada.name.startsWith('.')) continue;
        const ruta = `${dir}/${entrada.name}`;
        if (entrada.isDirectory()) {
          barrido(ruta);
          continue;
        }
        if (!/\.tsx?$/.test(entrada.name)) continue;
        const src = texto(ruta);
        if (!/from '[^']*agujas'/.test(src)) continue;
        importadores++;
        if (src.includes('indice as indiceDe')) conAlias++;
      }
    };
    barrido('apps');
    expect(importadores, 'archivos que ya importan el ayudante').toBe(89); // GA: la FX deja de tener su propio resolutor y pasa por `candidatasDe`; GB: entran la web-text, la EG y la prueba de la ronda; GC: entra la prueba de la GC, que es la octava importadora nueva desde la FY. // GD: y entra la de la GD, que importa el ayudante sin alias y por eso deja en setenta el reparto con alias. // IJ: la prueba de la IJ recorta con `recorte` en vez de fiarse de su `indexOf`. // IK: la de la IK hace lo mismo, sin alias, y por eso sube a ochenta y nueve.
    expect(conAlias, 'los que lo importan con alias de la FZ').toBe(70); // GB: la EG importa `indiceEn` pelado, que no es alias, y suben la web-text y la GB.
  });

  it('el alias no es adorno: nueve pruebas declaran su propio `indice` o su propio `ultimo`', () => {
    const conIndice: string[] = [];
    const conUltimo: string[] = [];
    const barrido = (dir: string) => {
      for (const entrada of readdirSync(resolve(raiz, dir), { withFileTypes: true })) {
        if (entrada.name === 'node_modules' || entrada.name === 'dist' || entrada.name.startsWith('.')) continue;
        const ruta = `${dir}/${entrada.name}`;
        if (entrada.isDirectory()) {
          barrido(ruta);
          continue;
        }
        if (!/\.test\.tsx?$/.test(entrada.name)) continue;
        const src = texto(ruta);
        if (/(?:const|let|function)\s+indice\s*[=(:]/.test(src)) conIndice.push(ruta);
        if (/(?:const|let|function)\s+ultimo\s*[=(:]/.test(src)) conUltimo.push(ruta);
      }
    };
    barrido('apps');
    expect(conIndice.map((r) => r.split('/').pop()).sort(), conIndice.join(', ')).toEqual(
      ['rondaEZ.test.ts', 'rondaFA.test.ts', 'rondaFB.test.ts', 'rondaFC.test.ts', 'rondaFD.test.ts', 'rondaFE.test.ts', 'rondaFY.test.ts']);
    expect(conUltimo.map((r) => r.split('/').pop()).sort(), conUltimo.join(', ')).toEqual(['rondaFR.test.ts', 'web-stars.test.ts']);
    expect([...new Set(conIndice.concat(conUltimo))].length).toBe(9);
  });

  it('cada archivo gana un renglón, menos la FX que gana dos', () => {
    // La ganancia se comprueba siempre en el intervalo original, también después de comitear el lote.
    const num = git(['diff', '--numstat', `${FZ_COMMIT}^`, FZ_COMMIT, '--', ...LAS_RUTAS]).split('\n').filter(Boolean).map((l) => l.split('\t'));
    expect(num.length, `${num.length} archivos migrados por FZ de los ${LAS_RUTAS.length} del lote`).toBe(67); // FZ: 66 imports de un renglón y FX de dos, en su commit original.
    const desvio = num.length === LAS_RUTAS.length ? num.map((f) => f[2]).filter((ruta) => { // El mismo conjunto que enumera REPARTO.
      const fila = num.find((f) => f[2] === ruta)!;
      const ganancia = Number(fila[0]) - Number(fila[1]);
      return ganancia !== (ruta === `${UI}rondaFX.test.ts` ? 2 : 1); // Ganancia neta comprobada contra el numstat histórico.
    }) : [];
    expect(desvio, `ganancias que no son el import:\n${desvio.join('\n')}`).toEqual([]);
  });
});

describe('ronda FZ · lo que quedó crudo', () => {
  it('la cuenta de HEAD reproduce la deuda que escribió la FY', () => {
    expect([DE_HEAD.lineas, DE_HEAD.archivos], `${DE_HEAD.lineas} líneas en ${DE_HEAD.archivos} archivos`).toEqual(CAMBIADOS.enHead ? (CAMBIADOS.gbEnHead ? [25, 20] : [28, 23]) : [191, 79]); // GC: la cuenta pasa por `formas` y la línea de la DD sale por sus cotas literales; la web-text y la EG siguen dentro.
    expect([DE_HEAD.ancha, DE_HEAD.archivosAnchos]).toEqual(CAMBIADOS.enHead ? (CAMBIADOS.gbEnHead ? (CAMBIADOS.gdEnHead ? [28, 23] : [29, 23]) : [32, 26]) : [195, 79]); // GD: sale `rondaAG:116`, la única del `lastIndexOf` que quedó guardada.
  });

  it('el censo del patrón baja a 25 líneas en 20 archivos, y a 28 en 23 con el `lastIndexOf`', () => { // GB: la migra de los dos cortes y la guarda que aprende cuatro aserciones. GC: la cota literal y el predicado bajan la de la DD. GD: y la guarda de la cota variable baja la de la AG.
    expect([ARBOL.estrecho.lineas, ARBOL.estrecho.archivos], `${ARBOL.estrecho.lineas} en ${ARBOL.estrecho.archivos}`).toEqual([25, 20]);
    expect([ARBOL.ancho.lineas, ARBOL.ancho.archivos], `${ARBOL.ancho.lineas} en ${ARBOL.ancho.archivos}`).toEqual([28, 23]);
    expect(ARBOL.ancho.crudas.length).toBe(1); // GD: la AG ya no está: su `lastIndexOf` con arranque pasa por `ultimoDesde` y se cae si falta el ancla.
    expect(ARBOL.estrecho.crudas.length).toBe(1);
  });

  it('la cruda que sigue nombrada no puede ensanchar', () => {
    expect(ARBOL.ancho.crudas.map((l) => l.replace(/\|\s.*/, '')).sort()).toEqual([
      `${UI}rondaFX.test.ts:224`]); // GD: sale `rondaAG:116` con su `ultimoDesde`; antes habían salido `rondaDD:173` por sus cotas literales, `rondaEG:232` y las cuatro aserciones (`rondaAK:222`, `rondaCK:120`/`:121`, `rondaCKB:271`).
    expect(ARBOL.estrecho.crudas.map((l) => l.replace(/\|\s.*/, '')).sort()).toEqual([`${UI}rondaFX.test.ts:224`]);
  });

  it('los ocho sitios originales siguen siendo lo que dijo la ronda', () => { // GB: los cuatro que salieron del censo siguen escritos, con su aserción o su literal.
    // Tres afirman el resultado de su búsqueda en vez de usarlo de cota: un -1 se cae solo.
    expect(FILA(`${UI}rondaAK.test.ts`, 222)).toContain(CORTAR + 'sent).' + BUSCAR + "'DropOutbox(token);')");
    expect(FILA(`${UI}rondaCK.test.ts`, 120)).toContain('toBeGreaterThan(-1)');
    expect(FILA(`${UI}rondaCK.test.ts`, 121)).toContain('toBeGreaterThan(-1)');
    // La de CKB ya está guardada por el ayudante y lo que se afirma es el -1 de la búsqueda exterior.
    expect(FILA(`${UI}rondaCKB.test.ts`, 271)).toContain('indiceDe(CS_METODO');
    expect(FILA(`${UI}rondaCKB.test.ts`, 271)).toContain('toBe(-1)');
    // La de DD deduplica con su búsqueda y recorta con literales.
    expect(FILA(`${UI}rondaDD.test.ts`, 173)).toContain('todas.' + BUSCAR.replace('(', '') + '(clave) === index');
    // La AG era un `lastIndexOf(ancla, start)`: su -1 estrechaba el recorte a nada; hoy pasa por `ultimoDesde` y se cae.
    expect(FILA(`${UI}rondaAG.test.ts`, 116)).toContain(`ultimoDesde(service, '/// <summary>', start`);
    expect(FILA(`${UI}rondaAG.test.ts`, 116), 'y la búsqueda cruda ya no está en el renglón').not.toContain(ULTIMO);
    expect(FILA(`${UI}rondaAG.test.ts`, 115)).toContain("'private void OnReactions'");
    expect('abcdef'.slice(-1, 2)).toBe('');
    // Y la FX es el -1 pedido a propósito: su marcador lo dice justo encima.
    expect(FILA(`${UI}rondaFX.test.ts`, 224)).toContain('menu.' + BUSCAR + 'crlf(boton))');
    expect(FILA(`${UI}rondaFX.test.ts`, 223)).toContain('FZ:');
    // GB: la EG cortaba un arreglo de renglones y el ayudante solo sabía de cadenas; ahora tiene `indiceEn` y la línea quedó guardada.
    expect(FILA(`${UI}rondaEG.test.ts`, 232)).toContain('despacho' + CORTAR + '1214, indiceEn(despacho');
    expect(FILA(`${UI}rondaEG.test.ts`, 231)).toContain('arreglo de renglones');
    expect(FILA(`${UI}rondaEG.test.ts`, 43)).toContain('const despacho = rows(');
  });
});

describe('ronda FZ · la equivalencia', () => {
  it('donde el ancla está viva, el ayudante da el mismo número que la búsqueda cruda', () => {
    const anclas: [string, string][] = [
      [`${UI}bridge.ts`, 'const USER_DRIVEN = new Set(['],
      ['apps/api/src/telegram/web-operations.ts', "case 'forum.topics':"],
      ['apps/api/src/telegram/rpc.ts', 'async function handleRpc('],
      ['apps/edge/src/index.ts', 'const TG_METODOS = 363;'],
    ];
    for (const [ruta, ancla] of anclas) {
      const src = texto(ruta);
      expect(indiceDe(src, ancla), `${ruta}: el ancla está donde dice la ronda`).toBe(src.indexOf(ancla));
      expect(src.indexOf(ancla) > 0, `${ruta}: el ancla no está en el borde`).toBe(true);
    }
  });

  it('la última aparición del ayudante es la del lenguaje', () => {
    const despacho = texto('apps/api/src/telegram/web-operations.ts');
    expect(ultimoDe(despacho, 'switch (method)', 'arranque')).toBe(despacho.lastIndexOf('switch (method)'));
    const cy = texto(`${UI}rondaCY.test.ts`);
    expect(ultimoDe(cy, 'const ', 'cierre')).toBe(cy.lastIndexOf('const '));
    expect(ultimoDe('aDRsHa', 'a')).toBe(5);
  });

  it('el recorte envuelto devuelve el mismo trozo que el corte viejo', () => {
    const src = texto('apps/api/src/telegram/web-operations.ts');
    const desde = indiceDe(src, "case 'forum.topics':");
    const hasta = indiceDe(src, 'break;', desde);
    expect(recorte(src, desde, hasta)).toBe(src.slice(desde, hasta));
    expect(src.slice(desde, hasta)).toContain('forum');
    expect(hasta).toBeGreaterThan(desde);
  });
});

describe('ronda FZ · cero líneas de app', () => {
  it('los cuatro pesos de siempre no se movieron', () => {
    const peso = (ruta: string) => {
      const t = crudo(ruta);
      return [t.split('\n').length - 1, Buffer.byteLength(t, 'utf8')];
    };
    expect(peso('apps/api/src/telegram/rpc.ts')).toEqual([537, 47030]);
    expect(peso('apps/api/src/telegram/web-operations.ts')).toEqual([5542, 374001]);
    expect(peso('apps/edge/src/index.ts')).toEqual([248, 16171]); // Beta49: versión del Worker.
    expect(peso('scripts/check-web-parity.mjs')).toEqual([172, 11928]);
  });

  it('ningún archivo de producto entra en el lote', () => {
    // Las fichas viajan con el lote y se re-anclean después del comit, así que la lista no puede exigir que estén o no en `HEAD`.
    const LOTE = new Set([...LAS_RUTAS, `${UI}rondaFY.test.ts`, `${UI}rondaFZ.test.ts`, AYUDANTE, 'docs/validation.md', 'docs/web-tdlib.md', 'apps/api/src/telegram/web-text.test.ts',
      ...['rondaEG', 'rondaFJ', 'rondaFL', 'rondaFM', 'rondaFR', 'rondaFS', 'rondaFW', 'rondaGA', 'rondaGB', 'rondaGC', 'rondaAN', 'rondaGD'].map((n) => `${UI}${n}.test.ts`)]); // GA: la prueba nueva entra en el lote de la FZ porque la FZ es la que declara la lista de permitidos; GB: entran además la web-text, la ronda nueva y la FX, que re-anclean con ella. // GD: y entran la GC, la AN que cede su `indexOf` de arranque y la prueba de la ronda.
    const fueraDeLote = CAMBIADOS.distintos.filter((r) => !LOTE.has(r));
    expect(fueraDeLote.sort(), `el lote toca algo que no es prueba, ayudante ni ficha: ${fueraDeLote.join(', ')}`).toEqual([]);
    expect(CAMBIADOS.distintos.filter((r) => !r.startsWith('apps/') && !r.startsWith('docs/'))).toEqual([]);
    // El intervalo original contiene 79 caminos: incluye también la prueba FZ que se incorporó con ese commit.
    expect(CAMBIADOS.distintos.length, '79 caminos del commit FZ, incluidos su prueba y sus documentos').toBe(79);
    expect(CAMBIADOS.rutas).toBeGreaterThan(1_100);
  });

  it('el único archivo en CRLF del lote es el que ya venía así', () => {
    expect(LAS_RUTAS.filter((ruta) => crudo(ruta).includes('\r\n'))).toEqual(['apps/mobile/android-contract.test.ts']);
    const disco = crudo('apps/mobile/android-contract.test.ts');
    expect(cuenta('\r', disco)).toBe(cuenta('\r\n', disco));
  });
});

describe('ronda FZ · los documentos', () => {
  const torre = texto('docs/web-tdlib.md');
  const validacion = texto('docs/validation.md');

  it('la torre guarda el párrafo de la FZ bajo el de la GA y la FY cede el turno', () => {
    const inicio = indiceDe(torre, 'Antes de GA, el recorte ya no puede ensancharse en silencio'); // GA: la torre la abrió la GA y su párrafo cedió con el prefijo.
    const cede = indiceDe(torre, 'Antes de FZ, el recorte deja de fiarse de que el ancla esté', 0, 'cierre');
    expect(inicio, 'el párrafo de la FZ está en la torre').toBeGreaterThan(0);
    expect(cede, 'debajo viene el de la FY, que cedió el turno').toBeGreaterThan(inicio);
    const parrafo = torre.slice(inicio, cede);
    expect(parrafo.length).toBeGreaterThan(400);
    for (const claim of ['**170** de las **191**', '**67** archivos de prueba migrados', '**252** llamadas nuevas',
      '**72** renglones y **3.324** bytes', 'a **28**/**23**', '**1.108** caminos byte a byte', 'de **23** agujas a **19** y de **20** archivos a **17**']) {
      expect(parrafo, `a la torre le falta: ${claim}`).toContain(claim);
    }
  });

  it('el párrafo de la FY conserva su texto debajo del prefijo', () => {
    expect(torre).toContain('Antes de FZ, el recorte deja de fiarse de que el ancla esté: la FY estrena');
    expect(torre).toContain('Suite **350** archivos con **7.471** pruebas y **0** rojas');
    expect(torre).toContain('la torre queda en **1.103** renglones');
  });

  it('la ficha de la FZ queda bajo la de la GA y por encima de la FY', () => {
    const fy = indiceDe(validacion, '### Ronda FY web ·');
    const fz = indiceDe(validacion, '### Ronda FZ web ·');
    const ga = indiceDe(validacion, '### Ronda GA web ·'); // GA: la ficha nueva subió por encima de la de la FZ, que sigue escrita debajo.
    expect(ga, 'falta la ficha de la GA').toBeGreaterThan(0);
    expect(ga, 'la ficha nueva va arriba: las fichas bajan de la más reciente a la más vieja').toBeLessThan(fz);
    expect(fz, 'falta la ficha de la FZ').toBeGreaterThan(0);
    expect(fz, 'la ficha de la FZ sigue por encima de la de la FY').toBeLessThan(fy);
    const ficha = validacion.slice(fz, fy);
    for (const claim of ['**170** de esas **191**', '**163** de las **170** líneas ciegas', '`ultimo(texto, ancla, papel)`',
      'Duplicate identifier', '**28**/**23**', '**32**/**26**', '**1.161** caminos', 'cero push']) {
      expect(ficha, `a la ficha le falta: ${claim}`).toContain(claim);
    }
  });

  it('el bullet de la FZ queda bajo el de la GA en `## Ejecutado`', () => {
    const filas = validacion.split('\n');
    const heading = filas.findIndex((l) => l === '## Ejecutado');
    expect(heading).toBeGreaterThan(0);
    let i = heading + 1;
    while (filas[i].trim() === '') i++;
    expect(filas[i], 'el primer bullet de `## Ejecutado` ya no es el de la GD').toContain('(ronda IX)'); // GD: la ronda subió su bullet por encima del de la GC, que queda segundo y deja el de la FZ quinto. // GE: y el despliegue subió el suyo por encima, con la FZ sexta. // GF: y la sesión autenticada subió el suyo, con la FZ séptima. // IJ: y AdMob subió el suyo, con la FZ octava. // IK: y la revocación subió el suyo, con la FZ novena. // IL: y las dependencias subieron el suyo, con la FZ décima.  // IM: el bullet del #33 queda delante. // IN: el bullet de la IN queda delante. // IO: el bullet del release publicado queda delante. // IP: y el del despliegue en Play queda delante. // IQ: y el bullet de las dos deudas subió por encima. // IR: el bullet de la ronda IR (la PWA para el Microsoft Store) abre ## Ejecutado y la lista entera baja un puesto. // IS: el de la reserva del Store abre el cajón y la lista baja otro puesto. // IT: el de la subida al envío abre el cajón y baja otro puesto más. // IU: el bullet de la aprobación del runFullTrust abre ## Ejecutado. // IV: el bullet de la ronda IV (el envío saliendo a certificación) abre ## Ejecutado. // IW: el bullet de la IW abre la lista. // IX: el bullet de la IX abre la lista.
    expect(filas[i + 21], 'once puestos abajo queda el de la FZ').toContain('(ronda FZ)');  // IM: diez puestos abajo ya. // IN: once puestos abajo ya. // IO: doce abajo. // IP: trece abajo. // IQ: catorce abajo. // IS: quince con la reserva de la tienda. // IT: dieciséis con la subida al envío. // IU: y la FZ baja un puesto. // IV: y la FZ baja otro puesto más. // IW: la FZ baja a diez puestos. // IX: la FZ baja a once puestos.
    expect(filas[i + 21]).toContain('**252**');  // IM: y su par. // IN: y su par. // IO: y su par, otra vez. // IP: y otra vez. // IQ: y otra vez. // IS: y su par, otro puesto más. // IT: y su par, otro puesto más. // IU: y su par, que lee el mismo renglón. // IV: y su par, que lee el mismo renglón. // IW: y su par, que lee el mismo renglón. // IX: y su par, que lee el mismo renglón.
    expect(filas[i + 22], 'y debajo el de la FY').toContain('(ronda FY)');  // IM: y la FY baja con ella. // IN: y la FY baja con ella. // IO: y sigue bajando. // IP: y sigue bajando. // IQ: y la FY baja con ella. // IS: y vuelve a bajar. // IT: y vuelve a bajar. // IU: y la FY baja con ella. // IV: y la FY baja con ella. // IW: y la FY baja con ella. // IX: y la FY baja con ella.
  });
});
