import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { BUSCAR, CORTAR, PREDICADO, ULTIMO, cotas, declarada, ecoRoto, ecos, formas, recorte, sinGuarda } from './agujas';

/**
 * Ronda GC: el censor mira los argumentos del recorte y aprende a leer el comentario que acompaña a una aguja.
 *
 * **Qué se debía.** La ficha de la GB cerró con dos huecos escritos a mano: «`GUARDA` no conoce
 * `.filter()`/`.some()`/`.every()`, así que su ventana de cuatro renglones sigue teniendo falsos positivos» y «el
 * comentario que acompaña a una aguja también es una aguja: si un `// XX:` cita un número, ese número envejece con
 * la línea que re-anclas y ningún `it` lo comprueba». Leyendo las ocho crudas que la GB nombró, la de
 * `rondaDD.test.ts:173` no estaba a salvo por su predicado sino por sus **cotas**: `slice(42, 68)` y `slice(9, -1)`
 * son números, así que ninguna búsqueda los envenena. Enseñar solo el predicado la tapaba por el motivo equivocado.
 *
 * **Qué midió.** Sobre los blobs de `HEAD` de antes del comit (`58f2f75`) y sus **1.164** caminos: **932** renglones de prueba llevan un recorte,
 * de los cuales **223** tienen todas las cotas literales, **140** toman una cota de una variable definida arriba,
 * **21** meten la búsqueda dentro de la propia llamada y **549** son otras formas o no tienen cotas. El censor
 * contaba **26** líneas en **21** archivos (estrecho) y **30** en **24** (ancho) por pura vecindad de sintaxis. Con
 * las dos reglas nuevas baja a **25** en **20** y **29** en **23**, y la única línea reclasificada en todo el árbol
 * es la de la DD: las crudas pasan de **2** a **1** y de **3** a **2**. El censor de comentarios encuentra **3**
 * renglones que afirman un peso —los dos de la ficha de la GA y el de la torre en `rondaFR.test.ts:372`— y **0** lo
 * afirman roto.
 *
 * **Qué estrena.** `cotas(linea)` —los argumentos de cada recorte, partidos por comas de nivel cero y sin tragar
 * las comas de las cadenas—, `PREDICADO`, `ecos`/`ecoRoto` (el último marcador del renglón afirma un peso de seis
 * cifras o más y el propio renglón ya no lo dice) y `declarada` (las crudas cuyo renglón de encima las declara
 * escritas a propósito). El ayudante sube de **100** renglones y **4.834** bytes a **221** y **10.933**, y sigue con
 * sus **0** lecturas de archivo.
 *
 * **Qué mueve.** **0** líneas de app: `rpc.ts`, el despacho, el borde y la criba pesan lo mismo y el portón no se
 * mueve. Cero build, cero push, cero despliegue, cero cuenta real.
 *
 * **Cómo está anclado.** Por cuenta recomputada sobre los blobs de `HEAD`, con esta prueba fuera del censo —no
 * escribe ni una forma vieja entera: las muestras se arman con `CORTAR`, `BUSCAR` y `ULTIMO`— y con las cuentas del
 * `HEAD` condicionales a que el lote de la ronda ya esté comiteado.
 */

const raiz = resolve(import.meta.dirname, '../../..');
const crudo = (ruta: string) => readFileSync(resolve(raiz, ruta), 'utf8');
const lf = (t: string) => t.replace(/\r\n/g, '\n');
const texto = (ruta: string) => lf(crudo(ruta));
const cuenta = (marca: string, donde: string) => donde.split(marca).length - 1;
const git = (args: string[]) => execFileSync('git', args, { encoding: 'utf8', cwd: raiz, maxBuffer: 1 << 28 });
const peso = (ruta: string) => {
  const t = crudo(ruta);
  return [t.split('\n').length - 1, Buffer.byteLength(t, 'utf8')];
};
const UI = 'apps/mobile-ui/src/';
const AYUDANTE = `${UI}agujas.ts`;
const ESTA_PRUEBA = `${UI}rondaGC.test.ts`; const AUDIT_BASELINE='a0000f6'; // El censo histórico conserva su revisión al añadir o comitear pruebas nuevas.
const AG = `${UI}rondaAG.test.ts`;
const DD = `${UI}rondaDD.test.ts`;
const FX = `${UI}rondaFX.test.ts`;
const FR = `${UI}rondaFR.test.ts`;
const GA = `${UI}rondaGA.test.ts`;
const TORRE = 'docs/web-tdlib.md';
const VALIDACION = 'docs/validation.md';

const listado = git(['ls-tree', '-r', '--name-only', AUDIT_BASELINE]).split('\n').filter((p) => /^apps\/.*\.test\.tsx?$/.test(p));
const EN_HEAD = listado.includes(ESTA_PRUEBA);
// GD: la ronda envolvió cinco cotas variables, así que el hueco de abajo se lee según esté su lote dentro de `HEAD`.
const GD_EN_HEAD = listado.includes(`${UI}rondaGD.test.ts`);
// GE: la ficha del despliegue no estrena archivo, así que su lote se reconoce por lo que dice `HEAD:docs/validation.md`.
const GE_EN_HEAD = git(['show', `${AUDIT_BASELINE}:${VALIDACION}`]).includes('(ronda GE)');
const blob = (ruta: string) => lf(git(['show', `${AUDIT_BASELINE}:${ruta}`]));
const SIN_ESTA = listado.filter((p) => p !== ESTA_PRUEBA && p !== `${UI}rondaGB.test.ts` && p !== `${UI}rondaGD.test.ts`); // GD: la prueba nueva se excluye como la de la GB, para que el censo no se lea distinto antes y después de su comit.
// Los tres censos de abajo leen los mismos caminos: un `git show` por archivo, no tres.
const BLOBS = new Map(SIN_ESTA.map((ruta) => [ruta, blob(ruta)]));
// GE: el peso afirmado se lee del `HEAD` que está en pie: mientras el comit no entra, la GA aún afirma el de antes.
const GE_PESO_AFIRMADO = blob(GA).includes('2_227_501') ? 2227501 : blob(GA).includes('2_221_591') ? 2221591 : 2213514; // GF: y la sesión encadena su peso encima del que deja la GE. // IJ: y el lote de AdMob encadena el suyo encima del de la GF.

/** El censo del patrón sobre los blobs de `HEAD`, con las dos reglas nuevas del censor. */
const CENSO = (() => {
  const est = { n: 0, f: 0, c: [] as string[] };
  const anc = { n: 0, f: 0, c: [] as string[] };
  for (const ruta of SIN_ESTA) {
    const src = BLOBS.get(ruta)!;
    for (const [hueco, ancha] of [[est, false], [anc, true]] as [typeof est, boolean][]) {
      const con = formas(src, ancha);
      if (!con.length) continue;
      hueco.n += con.length;
      hueco.f++;
      hueco.c.push(...sinGuarda(src, ancha).map((s) => `${ruta}:${s.n}`));
    }
  }
  return { est: { ...est, c: est.c.sort() }, anc: { ...anc, c: anc.c.sort() } };
})();

const CRUDAS_EST = [`${FX}:224`];
const CRUDAS_ANC = [`${AG}:116`, `${FX}:224`];

/**
 * El hueco que las dos reglas nuevas no cierran: la cota llega de una variable definida arriba, así que la búsqueda
 * y el recorte no comparten renglón y `formas` no puede verlo. Se recompta aquí, con su ventana de ocho renglones,
 * para que la deuda de la GD sea una cifra y no una impresión.
 */
const CIEGO = (() => {
  const GUARDA_COTA = /(?:<\s*0|>=\s*0|!==?\s*-1|===\s*-1|throw|assert|toBeGreaterThan|toBe\(-1\))/;
  const nombres = new Set<string>();
  const sueltas: string[] = [];
  let asignadas = 0;
  for (const ruta of SIN_ESTA) {
    const filas = blob(ruta).split('\n');
    filas.forEach((l, i) => {
      if (/^\s*(?:\/\/|\*|\/\*)/.test(l) || !l.includes(CORTAR)) return;
      for (const args of cotas(l)) {
        const variables = args.filter((a) => /^[A-Za-z_$][\w$]*$/.test(a));
        if (!variables.length) continue;
        const arriba = filas.slice(Math.max(0, i - 8), i);
        const deBusqueda = variables.filter((v) => arriba.some((w) => new RegExp(`\\b${v}\\b\\s*=[^;]*index\\s*Of\\(`).test(w)));
        if (!deBusqueda.length) continue;
        asignadas++;
        for (const v of deBusqueda) nombres.add(v);
        if (!GUARDA_COTA.test(filas.slice(Math.max(0, i - 8), i + 2).join('\n'))) sueltas.push(`${ruta}:${i + 1}`);
      }
    });
  }
  return { asignadas, nombres: nombres.size, sueltas: sueltas.sort() };
})();

/** Los renglones de `HEAD` que afirman un peso en su último marcador, y los que lo afirman roto. */
const AFIRMADOS = (() => {
  const sitios: string[] = [];
  const rotos: string[] = [];
  for (const [ruta, src] of BLOBS) {
    for (const e of ecos(src)) sitios.push(`${ruta}:${e.n}→${e.citado}`);
    for (const e of ecoRoto(src)) rotos.push(`${ruta}:${e.n} cita ${e.citado} y su código dice ${e.codigo.join(',')}`);
  }
  return { sitios, rotos };
})();

describe('ronda GC · el censor lee los argumentos', () => {
  it('`cotas` parte por comas de nivel cero y respeta las comas de las cadenas', () => {
    expect(cotas("const a = t.slice(42, 68)")).toEqual([['42', '68']]);
    expect(cotas("const a = t.slice(0, 'a,b')")).toEqual([['0', "'a,b'"]]);
    expect(cotas('x.slice()')).toEqual([[]]);
    expect(cotas('x.slice(1, 2'), 'sin el cierre no hay recorte contado').toEqual([]);
    expect(cotas('const a = 1')).toEqual([]);
  });

  it('una cota con llamadas anidadas sale entera y sin partirse en sus comas', () => {
    const anid = `const a = t${CORTAR}0, m.${BUSCAR}crlf(boton)))`;
    expect(cotas(anid), anid).toEqual([['0', 'm.indexOf(crlf(boton))']]);
    expect(formas(anid).length, 'y esa cota sí es una búsqueda').toBe(1);
  });

  it('los dos recortes de la DD salen separados, con sus literales y su -1', () => {
    const linea = texto(DD).split('\n')[172];
    expect(cotas(linea)).toEqual([['42', '68'], ['9', '-1']]);
  });
});

describe('ronda GC · las dos reglas', () => {
  it('la cota escrita como número no depende de ninguna búsqueda', () => {
    const lit = `const a = t${CORTAR}42, 68).join('\\n').map((c) => c${CORTAR}9, -1))`;
    expect(formas(lit).length, lit).toBe(0);
    expect(sinGuarda(lit).length).toBe(0);
    const mixta = `const a = t${CORTAR}42, 68).join(s${BUSCAR}'x'))`;
    expect(formas(mixta).length, mixta).toBe(0);
    const cota = `const a = t${CORTAR}i, t${BUSCAR}'x'))`;
    expect(formas(cota).length, cota).toBe(1);
    expect(sinGuarda(cota).map((s) => s.n)).toEqual([1]);
  });

  it('la búsqueda que es el test de un predicado tampoco es una cota', () => {
    for (const verbo of ['filter', 'some', 'every']) expect(PREDICADO.test(`a.${verbo}(x => y)`), verbo).toBe(true);
    expect(PREDICADO.test('a.forEach(x => y)')).toBe(false);
    const dedupe = `const a = t${CORTAR}1).filter((c, j, todas) => todas${BUSCAR}c) === j)`;
    expect(formas(dedupe).length, dedupe).toBe(0);
    const antes = `const a = t${CORTAR}t${BUSCAR}'x')).filter((c) => c)`;
    expect(formas(antes).length, antes).toBe(1);
    const some = `const a = t${CORTAR}1).some((c) => c.ok) && s${BUSCAR}'x') > -1`;
    expect(formas(some).length, some).toBe(0);
  });

  it('la línea de la DD sale del censo por sus cotas: el predicado solo no la salva', () => {
    const linea = texto(DD).split('\n')[172];
    expect(formas(linea).length, 'estrecho: la DD deja de ser forma').toBe(0);
    expect(formas(linea, true).length, 'ancho: tampoco con el `lastIndexOf`').toBe(0);
    expect(sinGuarda(linea, true).length).toBe(0);
    expect(cotas(linea).every((args) => args.every((a) => /^-?\d+$/.test(a))), 'sus cuatro cotas son números').toBe(true);
    const conBusqueda = linea.replace('slice(42, 68)', 'slice(42, n.' + BUSCAR + "'x'))");
    expect(formas(conBusqueda).length, 'y con una búsqueda en la cota vuelve a ser forma').toBe(1);
  });
});

describe('ronda GC · el censo con las dos reglas', () => {
  it('veinticinco líneas en veinte archivos, veintiocho en veintitrés con el `lastIndexOf`', () => { // GD: la guarda del arranque baja la renglón de la AG.
    expect([CENSO.est.n, CENSO.est.f], `estrecho: ${CENSO.est.n} líneas en ${CENSO.est.f} archivos`).toEqual([25, 20]);
    expect([CENSO.anc.n, CENSO.anc.f], `ancho: ${CENSO.anc.n} líneas en ${CENSO.anc.f} archivos`).toEqual(GD_EN_HEAD ? [28, 23] : [29, 23]); // GD: el censo ancho pierde la línea 116 de la AG y ningún archivo se queda sin forma.
  });

  it('la cruda que queda es una, y nombrada', () => { // GD: sale `rondaAG:116` con su `ultimoDesde`.
    expect(CENSO.est.c, `estrecho: ${CENSO.est.c.join(', ')}`).toEqual(CRUDAS_EST);
    expect(CENSO.anc.c, `ancho: ${CENSO.anc.c.join(', ')}`).toEqual(GD_EN_HEAD ? CRUDAS_ANC.filter((c) => !c.startsWith(`${AG}:`)) : CRUDAS_ANC); // GD: con la ronda dentro de `HEAD` solo queda la de la FX, que pide el -1 a propósito.
    expect(CENSO.anc.c.filter((c) => c.startsWith(DD)), 'ninguna cruda de la DD').toEqual([]);
  });

  it('las dos que quedan siguen sin poder ensanchar un recorte', () => {
    expect(texto(AG).split('\n')[115], 'AG:116 va por el arranque y vacía').toContain(`ultimoDesde(service, '/// <summary>', start`); // GD: el `lastIndexOf` con arranque ya no está crudo, así que la línea salió del censo ancho.
    expect(texto(FX).split('\n')[223], 'FX:224 pide el -1 a propósito').toContain(`menu${CORTAR}0, menu.${BUSCAR}crlf(boton))`);
    expect('abcdef'.slice(-1, 2)).toBe('');
  });

  it('la única cruda declarada a propósito lleva la marca de la ronda que la pidió', () => {
    expect(declarada(texto(FX), true), 'FX:224 declarada por su renglón de encima').toEqual([{ n: 224, marca: 'FZ' }]);
    expect(declarada(texto(AG), true), 'AG:116 no está declarada').toEqual([]);
    expect(declarada(texto(DD), true), 'la DD ya no está en el censo').toEqual([]);
    const muestra = [`// GC: este recorte se queda crudo a propósito.`, `const a = t${CORTAR}t${BUSCAR}'x'))`].join('\n');
    expect(declarada(muestra, false), muestra).toEqual([{ n: 2, marca: 'GC' }]);
  });

  it('el hueco que las dos reglas no cierran queda medido: la cota llega de una variable', () => {
    expect(CIEGO.asignadas, `${CIEGO.asignadas} recortes con cota nacida de una búsqueda arriba`).toBe(GD_EN_HEAD ? 132 : 140); // GD: las ocho sueltas pasan por el ayudante y ocho renglones salen del hueco.
    expect(CIEGO.nombres, `${CIEGO.nombres} nombres de cota distintos`).toBe(GD_EN_HEAD ? 24 : 26);
    expect(CIEGO.sueltas, `sin guarda en ocho renglones: ${CIEGO.sueltas.join(' | ')}`).toEqual(GD_EN_HEAD ? [] : [
      `${AG}:116`, `${UI}rondaAN.test.ts:392`, `${UI}rondaCY.test.ts:177`, `${DD}:228`,
      `${UI}rondaEJ.test.ts:82`, `${FX}:322`, `${UI}rondaFY.test.ts:146`, `${UI}rondaFY.test.ts:150`,
    ]); // GD: con el lote dentro, el hueco se cierra: las ocho están declaradas con su ancla en el error.
  });
});

describe('ronda GC · el comentario que acompaña a una aguja', () => {
  it('el censor del comentario solo mira el último marcador y solo pesos de seis cifras', () => {
    const podrida = "expect(peso(VALIDACION)).toEqual([2_984, 2_184_557]); // GC: la ficha sube la validación de 2.184.557 a 2.184.444.";
    expect(ecoRoto(podrida).map((e) => e.n), podrida).toEqual([1]);
    expect(ecoRoto(podrida)[0].citado).toBe(2_184_444);
    const sana = podrida.replace('2.184.444', '2.184.557');
    expect(ecos(sana).length, 'la sana afirma, y su afirmación está en el código').toBe(1);
    expect(ecoRoto(sana), sana).toEqual([]);
    const vieja = "expect(peso(AGUJAS)).toEqual([221, 10933]); // GC: sube de 4.834 a 10.583 bytes.";
    expect(ecos(vieja), 'cinco cifras son un delta, no un peso afirmado').toEqual([]);
  });

  it('un renglón con dos marcadores rinde cuentas por el último', () => {
    const dos = "expect(bytes('../../../docs/web-tdlib.md')).toBe(231_412); // GA: la torre sube de 226.992 a 229.122 bytes. GB: y la GB la sube a 231.412.";
    expect(ecos(dos).length).toBe(1);
    expect(ecoRoto(dos), 'el prefijo de la GA envejece y no se le pide cuenta').toEqual([]);
    const mentirosa = dos.replace('la sube a 231.412', 'la sube a 229.122');
    expect(ecoRoto(mentirosa).map((e) => e.citado), 'y el último, cuando miente, sí').toEqual([229122]);
  });

  it('el `//` de una cadena no abre un comentario', () => {
    const conResumen = `const doc = service${CORTAR}service${ULTIMO}'/// GB: 2.184.557', start));`;
    expect(ecos(conResumen), conResumen).toEqual([]);
    expect(ecoRoto(conResumen)).toEqual([]);
    expect(cotas(conResumen).length, 'una sola cota: la coma de la cadena no parte el argumento').toBe(1);
  });

  it('los tres renglones de la casa que afirman un peso lo afirman con su código', () => {
    expect(AFIRMADOS.sitios, `afirmados: ${AFIRMADOS.sitios.join(' | ')}`).toEqual(EN_HEAD ? (GD_EN_HEAD ? (GE_EN_HEAD ? [`${FR}:372→236449`, `${GA}:324→236449`, `${GA}:325→${GE_PESO_AFIRMADO}`] : [`${FR}:372→236449`, `${GA}:324→236449`, `${GA}:325→2201708`]) : [`${FR}:372→233509`, `${GA}:324→233509`, `${GA}:325→2192675`]) : [`${FR}:372→231412`, `${GA}:324→231412`, `${GA}:325→2184557`]); // GC: los tres re-ancleados con la ronda; fuera de `HEAD` aún dice los pesos de antes del comit. // GD: y vuelve a subir con el lote de la GD, que re-ancleó los tres. // GE: y el de la validación sube otra vez con el lote del despliegue, que no estrena archivo: se reconoce por su ficha y su peso se lee del `HEAD` en pie.
    expect(AFIRMADOS.rotos, `ecos rotos: ${AFIRMADOS.rotos.join(' | ')}`).toEqual([]);
  });
});

describe('ronda GC · el ayudante', () => {
  it('pesa lo que dice la ficha y sigue sin leer un archivo', () => {
    const ayuda = texto(AYUDANTE);
    expect(peso(AYUDANTE)).toEqual([269, 13922]); // GD: `ultimoDesde`, `cotasVariables` y `sinGuardaVariables` suben el ayudante de 221/10.933 a 269/13.922.
    expect(cuenta('readFileSync', ayuda)).toBe(0);
    expect(cuenta('statSync', ayuda)).toBe(0);
    expect(cuenta('\r', ayuda)).toBe(0);
    for (const nombre of ['cotas', 'ecos', 'ecoRoto', 'declarada', 'formas', 'sinGuarda']) expect(ayuda, `falta la exportación de ${nombre}`).toContain('export function ' + nombre + '(');
    expect(ayuda).toContain('export const PREDICADO = ');
    expect(formas(ayuda, true).length).toBe(0);
    expect(ecos(ayuda), 'el docblock del censor es comentario de renglón entero: no se autoafirma').toEqual([]);
  });
});

describe('ronda GC · cero líneas de app', () => {
  const torre = texto(TORRE);
  const validacion = texto(VALIDACION);
  const filas = validacion.split('\n');

  it('los cuatro pesos de la criba no se movieron', () => {
    expect(peso('apps/api/src/telegram/rpc.ts')).toEqual([537, 47030]);
    expect(peso('apps/api/src/telegram/web-operations.ts')).toEqual([5542, 374001]);
    expect(peso('apps/edge/src/index.ts')).toEqual([248, 16171]); // Beta49: versión del Worker.
    expect(peso('scripts/check-web-parity.mjs')).toEqual([172, 11928]);
  });

  it('la torre abre con el párrafo de la GC y la GB cede el turno', () => {
    const parrafo = recorte(torre, 'Antes de GD, el censor del recorte deja de fiarse de la sintaxis compartida', 'Antes de GC, '); // GD: el párrafo cede el frente con su prefijo, que ahora forma parte del arranque; el cierre sigue siendo el párrafo de abajo.
    expect(parrafo.length).toBeGreaterThan(400);
    expect(parrafo).toContain('(ronda GC)');
    for (const claim of ['**25** líneas en **20** archivos', '**932** renglones', '**223**', '**140**', '`cotas(linea)`', '`ecos`', '**3** renglones', '**1.164** caminos de `HEAD` —`58f2f75`']) { // GD: la cifra va con su comit escrito, que era la deuda de honestidad; `rondaGD` recomputa el número.
      expect(parrafo, `a la torre le falta: ${claim}`).toContain(claim);
    }
    expect(torre).toContain('Antes de GC, el ayudante del recorte aprende a leer arreglos');
    expect(torre).toContain('Antes de GB, el resolutor del censo');
  });

  it('la ficha de la GC va por encima de la de la GB y dice lo que se midió', () => {
    const gc = recorte(validacion, '### Ronda GC web ·', '\n### Ronda GB web ·');
    expect(gc.length).toBeGreaterThan(600);
    expect(validacion.indexOf('### Ronda GC web ·')).toBeLessThan(validacion.indexOf('### Ronda GB web ·'));
    for (const claim of ['**25** líneas en **20** archivos', '**29** en **23** archivos', 'crudas **3** → **2**', 'no recompiló', 'no fue al miniPC', '**8** caminos con cota variable']) {
      expect(gc, `a la ficha le falta: ${claim}`).toContain(claim);
    }
  });

  it('el bullet de la GC abre `## Ejecutado` y los seis de antes siguen escritos', () => {
    const heading = filas.findIndex((l) => l.trim() === '## Ejecutado');
    expect(heading, 'no se encuentra el heading de Ejecutado').toBeGreaterThan(0);
    let i = heading + 1;
    while (filas[i].trim() === '') i++;
    expect(filas[i], 'el primer bullet ya no es el de la GD').toContain('(ronda IX)'); // GD: la ronda subió su bullet por encima del de la GC, que queda segundo. // GE: y el despliegue subió el suyo por encima, con la GD segunda y la GC tercera. // GF: y la sesión autenticada subió el suyo, con la GD tercera y la GC cuarta. // IJ: y AdMob subió el suyo, con la GC quinta. // IK: y la revocación subió el suyo, con la GC sexta. // IL: y las dependencias subieron el suyo, con la GC séptima.  // IM: la IM subió su bullet por encima. // IN: la IN subió su bullet por encima. // IO: y la del release publicado, otro tanto. // IP: y la del despliegue en Play, otro tanto. // IQ: y el de las dos deudas por encima. // IR: el bullet de la ronda IR (la PWA para el Microsoft Store) abre ## Ejecutado y la lista entera baja un puesto. // IS: el de la reserva del Store abre el cajón y la lista baja otro puesto. // IT: el de la subida al envío abre el cajón y baja otro puesto más. // IU: el bullet de la aprobación del runFullTrust abre ## Ejecutado. // IV: el bullet de la ronda IV (el envío saliendo a certificación) abre ## Ejecutado. // IW: el bullet de la IW abre la lista. // IX: el bullet de la IX abre la lista.
    for (const [k, nombre] of [[1, 'IK'], [2, 'IJ'], [3, 'GF'], [4, 'GE'], [5, 'GD'], [6, 'GC'], [7, 'GB'], [8, 'GA'], [9, 'FZ'], [10, 'FY'], [11, 'FX'], [12, 'FW']] as [number, string][]) {
      expect(filas[i + k + 12], `el bullet de la ${nombre} sigue escrito`).toContain(`(ronda ${nombre})`); // IM: y la de la GC. // IN: y la de la GC. // IO: y baja otra vez. // IP: y baja otra vez. // IQ: y baja otra vez. // IS: y baja otra con la reserva del Store. // IT: y baja otra con el paquete subido. // IU: y la lista de la GC baja con ella. // IV: y la lista de la GC baja con ella. // IW: y su sucesión baja un puesto. // IX: y su sucesión baja un puesto.
    }
  });

  it('los renglones y los bytes de los dos documentos son los que dicen las fichas', () => {
    expect([filas.length - 1, Buffer.byteLength(validacion, 'utf8')]).toEqual([3_057, 2_298_768]); // GC: el párrafo de la torre, el bullet y la ficha de la ronda. // GD: y los de la GD, dieciséis renglones y 9.033 bytes más. // GE: y los del despliegue, quince renglones y 11.806 bytes más. // IJ: y el bullet de AdMob, un renglón y 5.910 bytes más. // IK: y el de la revocación, un renglón y 7.201 bytes más. // IL: y el de las dependencias, un renglón y mil novecientos cuarenta y tres bytes más.  // IM: el bullet de la ronda. // IN: el bullet de la ronda. // IO: un renglón y 2.315 bytes más. // IP: un renglón y 3.125 bytes más. // IQ: el bullet y la ficha de la ronda nueva. // IR: y su bullet sube los dos contadores a 3.051 renglones y 2.259.125 bytes, ya con el registro del despliegue dentro del renglón. // IS: y el renglón de la reserva: un renglón y 5.689 bytes más. // IT: y el de la subida al envío: un renglón y 4.929 bytes más. // IU: un renglón y 6.244 bytes encima de los que deja la IT. // IV: un renglón y 5.253 bytes encima de los que deja la IU. // IW: el bullet de la IW sube la validación un renglón y 6.931 bytes. // IX: peso re-medido con el bullet de la IX delante.
    expect([torre.split('\n').length - 1, Buffer.byteLength(torre, 'utf8')]).toEqual([1_108, 236_448]); // GC: un renglón y 2.097 bytes sobre la torre de la GB. // GD: y la GD suma el suyo: otro renglón y 2.940 bytes. La actualización histórica acorta un byte.
  });

  it('esta prueba no escribe la forma vieja entera ni se afirma un peso', () => {
    const suya = texto(ESTA_PRUEBA);
    expect(formas(suya, true), formas(suya, true).join(' | ')).toEqual([]);
    expect(sinGuarda(suya, true)).toEqual([]);
    expect(ecoRoto(suya)).toEqual([]);
    expect(cuenta('CORTAR', suya)).toBeGreaterThanOrEqual(6);
    expect(cuenta('BUSCAR', suya)).toBeGreaterThanOrEqual(6);
    expect(cuenta('ULTIMO', suya)).toBeGreaterThanOrEqual(3);
  });
});

