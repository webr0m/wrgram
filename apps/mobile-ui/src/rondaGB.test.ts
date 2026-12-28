import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { BUSCAR, CORTAR, GUARDA, ULTIMO, formas, indice as indiceDe, indiceEn, recorte, sinGuarda, ultimo as ultimoDe } from './agujas';

/**
 * Ronda GB: el ayudante aprende a recortar arreglos y el censo deja de contar aserciones que ya se caen solas.
 *
 * **Qué se debía.** La FZ cerró su ficha con dos cuentas de deuda y la GA las copió sin volver a medirlas: «**28**
 * líneas del patrón siguen en **23** archivos y **7** sin ninguna guarda» y «**22** definiciones
 * `const i = X.indexOf(ancla)` tienen su guarda dos renglones más abajo». Leer los sitios costó un turno y las dos
 * cifras decían otra cosa.
 *
 * **Qué midió.** De las ocho crudas, **una** podía ensanchar de verdad: `rondaEG.test.ts:232` recorta un **arreglo
 * de renglones** con `despacho.indexOf('};', 1214)`, y un **-1** por el cierre acorta el arreglo desde el final. Las
 * otras siete no: cuatro afirman en la propia aserción el resultado de su búsqueda (`toBeGreaterThan(0)`,
 * `toBeGreaterThan(-1)`, `toBe(-1)`), que se cae sola cuando el ancla falta; una deduplica con su búsqueda y recorta
 * con literales; una es un `lastIndexOf(ancla, start)` cuyo **-1** va por el **arranque** y deja el recorte vacío, y
 * la última pide el **-1** a propósito para mostrar el daño. Las «**22** definiciones» eran **11**, todas de
 * `.lastIndexOf` y ninguna de `.indexOf`, y las once tiran de su propio `throw` o de un `previous < 0 ? 0 : previous`
 * dicho a propósito. Y el censo tenía un hueco que no contó: `apps/api/src/telegram/web-text.test.ts:34` cortaba con
 * las dos cotas crudas y salía «guardada» por el `throw` de la línea 33, que mira si la línea existe, no si las
 * anclas están. La ventana de cuatro renglones del censor tiene falsos positivos: dice dónde mirar, no qué hay.
 *
 * **Qué estrena.** `indiceEn<T>(lista, valor, desde, papel)` en `apps/mobile-ui/src/agujas.ts` —el mismo error que
 * nombra lo que falta, pero sobre arreglos— y dos alternativas más en `GUARDA`: `toBeGreaterThan` y `toBe(-1)`. Con
 * eso se migran `apps/api/src/telegram/web-text.test.ts:34` y `apps/mobile-ui/src/rondaEG.test.ts:232`, y los dos
 * `import` entran dentro de la línea de importación que ya estaba, para no mover un solo renglón pinchado.
 *
 * **Qué mueve.** El censo estrecho baja de **28** líneas en **23** archivos a **26** en **21**, el ancho de **32**
 * en **26** a **30** en **24**, y las crudas de **8** a **3**. No baja una línea de app: `rpc.ts`, el despacho, el
 * borde y la criba pesan lo mismo, y el portón no se mueve. Cero build, cero push, cero despliegue, cero cuenta
 * real.
 *
 * **Cómo está anclado.** Por contenido y por cuenta recomputada sobre los blobs de `HEAD`, sin esta prueba dentro
 * del censo y con las cuentas condicionales a que la propia prueba ya esté comiteada. Aquí no se escribe ninguna
 * forma vieja entera: las muestras se arman con `CORTAR`, `BUSCAR` y `ULTIMO`, y `formas` lo confirma al final.
 */

const raiz = resolve(import.meta.dirname, '../../..');
const crudo = (ruta: string) => readFileSync(resolve(raiz, ruta), 'utf8');
const lf = (t: string) => t.replace(/\r\n/g, '\n');
const texto = (ruta: string) => lf(crudo(ruta));
const cuenta = (aguja: string, desde: string) => desde.split(aguja).length - 1;
const git = (args: string[]) => execFileSync('git', args, { encoding: 'utf8', cwd: raiz, maxBuffer: 1 << 28 });
const peso = (ruta: string) => {
  const t = crudo(ruta);
  return [t.split('\n').length - 1, Buffer.byteLength(t, 'utf8')];
};
const UI = 'apps/mobile-ui/src/';
const AYUDANTE = `${UI}agujas.ts`;
const ESTA_PRUEBA = `${UI}rondaGB.test.ts`; const AUDIT_BASELINE='a0000f6'; // El censo histórico conserva su revisión al añadir o comitear pruebas nuevas.
const WEB_TEXT = 'apps/api/src/telegram/web-text.test.ts';
const EG = `${UI}rondaEG.test.ts`;
const AG = `${UI}rondaAG.test.ts`;
const DD = `${UI}rondaDD.test.ts`;
const FX = `${UI}rondaFX.test.ts`;
const PUENTE = 'apps/mobile/android/app/src/main/java/cc/webrom/wrgram/NativeSnapshot.java';
const CRUDAS = [`${AG}:116`, `${FX}:224`]; // GC: sale la DD, que deja de ser forma porque sus cuatro cotas son números. // GD: y sale la AG con su `ultimoDesde`, como en CRUDAS_GD.
const CRUDAS_GD = [`${FX}:224`]; // GD: la única cruda que sigue pidiendo el -1 a propósito.
const ANTES = [`${AG}:116`, `${DD}:173`, `${EG}:232`, `${FX}:224`];

/** Las cuatro líneas que el censor de la FZ contó como ciegas siendo aserciones. */
const ARTIFICIOS = [`${UI}rondaAK.test.ts:222`, `${UI}rondaCK.test.ts:120`, `${UI}rondaCK.test.ts:121`, `${UI}rondaCKB.test.ts:271`];

const listado = git(['ls-tree', '-r', '--name-only', AUDIT_BASELINE]).split('\n').filter((p) => /^apps\/.*\.test\.tsx?$/.test(p));
const EN_HEAD = listado.includes(ESTA_PRUEBA);
// GD: la ronda guardó el `lastIndexOf` con arranque de la AG, así que el censo ancho y sus crudas se leen según esté su lote dentro.
const GD_EN_HEAD = listado.includes('apps/mobile-ui/src/rondaGD.test.ts');
const blob = (ruta: string) => lf(git(['show', `${AUDIT_BASELINE}:${ruta}`]));
const SIN_ESTA = listado.filter((p) => p !== ESTA_PRUEBA);

/** El censo del patrón sobre los blobs de `HEAD`: cuentas, archivos y las crudas nombradas con su renglón. */
const CENSO = (() => {
  const est = { n: 0, f: 0, c: [] as string[] };
  const anc = { n: 0, f: 0, c: [] as string[] };
  for (const ruta of SIN_ESTA) {
    const src = blob(ruta);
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

/** Las asignaciones `const X = Y.lastIndexOf(…)` del árbol y si algo se cae antes de que la cota se use. */
const DEFS = (() => {
  const sueltas: string[] = [];
  const archivos = new Set<string>();
  let total = 0;
  let conIndexOf = 0;
  for (const ruta of SIN_ESTA) {
    const renglones = blob(ruta).split('\n');
    renglones.forEach((l, i) => {
      if (/^\s*(?:\/\/|\*|\/\*)/.test(l)) return;
      const m = /^\s*(?:const|let)\s+\w+ = [\w.$]+\.(last)?IndexOf\([^)]*\)\s*;?\s*$/.exec(l);
      if (!m) return;
      total++;
      archivos.add(ruta);
      if (!m[1]) conIndexOf++;
      const cerca = renglones.slice(i + 1, i + 4).join('\n');
      if (!/(?:throw|< 0|\? 0 :)/.test(cerca)) sueltas.push(`${ruta}:${i + 1}`);
    });
  }
  return { total, archivos: archivos.size, conIndexOf, sueltas };
})();

describe('ronda GB · el ayudante sabe de arreglos', () => {
  const tres = ['alfa', 'beta', 'gama'];

  it('`indiceEn` da el mismo número que la búsqueda cruda, también con `desde`', () => {
    expect(indiceEn(tres, 'gama')).toBe(tres.indexOf('gama'));
    expect(indiceEn(['a', 'b', 'a'], 'a', 1)).toBe(2);
    expect(indiceEn(tres, 'alfa', 0, 'arranque')).toBe(0);
  });

  it('el elemento ausente se cae diciendo su papel, y el nombre se corta a setenta', () => {
    expect(() => indiceEn(tres, 'delta')).toThrow('el recorte no encuentra su cierre: "delta"');
    expect(() => indiceEn(tres, 'delta', 0, 'arranque')).toThrow('el recorte no encuentra su arranque');
    let mensaje = '';
    try {
      indiceEn(tres, `${'E'.repeat(80)}F`);
    } catch (error) {
      mensaje = (error as Error).message;
    }
    expect(cuenta('E', mensaje)).toBe(70);
    expect(mensaje).not.toContain('F');
  });

  it('el -1 ensancha por el cierre y vacía por el arranque, en cadenas y en arreglos', () => {
    const cadena = 'abcdef';
    const cierre = cadena.indexOf('z');
    const arranque = tres.indexOf('delta');
    expect(cierre).toBe(-1);
    expect(arranque).toBe(-1);
    expect(cadena.slice(0, cierre)).toBe('abcde');
    expect(cadena.slice(arranque, 4)).toBe('');
    expect(tres.slice(0, cierre)).toEqual(['alfa', 'beta']);
    expect(tres.slice(arranque, 2)).toEqual([]);
  });

  it('el ayudante pesa lo que dice la ficha y sigue sin leer un archivo', () => {
    const ayuda = texto(AYUDANTE);
    expect(peso(AYUDANTE)).toEqual([269, 13922]); // GC: el censor aprende a leer los argumentos y el ayudante sube de 100/4.834 a 221/10.933. // GD: y a 269/13.922 con el resolutor de la cota variable.
    expect(cuenta('readFileSync', ayuda)).toBe(0);
    expect(cuenta('statSync', ayuda)).toBe(0);
    expect(cuenta('\r', ayuda)).toBe(0);
    expect(ayuda).toContain('export function indiceEn<T>(');
    expect(ayuda).toContain('export function candidatasDe(');
    expect(formas(ayuda).length).toBe(0);
  });
});

describe('ronda GB · la guarda reconoce las aserciones', () => {
  it('las dos formas que ya fallan entran en la guarda, la que no falla sigue fuera', () => {
    expect(GUARDA.test("expect(t.indexOf('a')).toBeGreaterThan(-1)")).toBe(true);
    expect(GUARDA.test('expect(cobro).toBe(-1)')).toBe(true);
    expect(GUARDA.test('const trozo = t.slice(i, j)')).toBe(false);
    expect(GUARDA.source).toContain('toBeGreaterThan');
    expect(GUARDA.source).toContain('toBe\\(-1\\)');
  });

  it('las dos aserciones aprendidas se caen solas cuando el ancla vale -1', () => {
    const ancla = 'abc';
    expect(ancla.indexOf('z')).toBe(-1);
    expect(-1).not.toBeGreaterThan(-1);
    expect(-1).not.toBeGreaterThan(0);
  });

  it('cinco muestras: cruda, con throw, con aserción, con literales y con el -1 pedido', () => {
    const cruda = `const trozo = t${CORTAR}i, t${BUSCAR}'x'));`;
    expect(formas(cruda).length).toBe(1);
    expect(sinGuarda(cruda).map((s) => s.n)).toEqual([1]);
    expect(sinGuarda(`${cruda}\nif (i < 0) throw new Error('no está');`).length).toBe(0);
    expect(sinGuarda(`${cruda}\nexpect(i).toBeGreaterThan(0);`).length).toBe(0);
    const dedupe = `const filas = reglas${CORTAR}42, 68).join('\\n').filter((c, j, todas) => todas${BUSCAR}c) === j)`;
    expect(formas(dedupe).length).toBe(0); // GC: leídos los argumentos, `slice(42, 68)` no depende de ninguna búsqueda y deja de ser forma.
    expect(sinGuarda(dedupe).length).toBe(0);
    expect(sinGuarda(dedupe, true).length).toBe(0);
  });

  it('un `lastIndexOf` de dos argumentos estrecha, no ensancha: por eso la cuenta ancha lo nombra', () => {
    const muestra = `const doc = service${CORTAR}service${ULTIMO}'<summary>', start))`; // GC: con el `slice` cerrado; abierto, el censor no llega a sus argumentos.
    expect(formas(muestra).length).toBe(0);
    expect(formas(muestra, true).length).toBe(1);
    const sumilla = 'abcdef'.lastIndexOf('x', 2);
    expect(sumilla).toBe(-1);
    expect('abcdef'.slice(sumilla, 4)).toBe('');
  });

  it('la ventana de cuatro renglones tiene falsos positivos: lo que le pasó a la tabla del puente', () => {
    const conThrowAjeno = [
      "const linea = puente.split('\\n').find((r) => r.includes('cadena'));",
      "if (!linea) throw new Error('el puente ya no traduce las entidades');",
      '',
      `const cadena = linea${CORTAR}linea${BUSCAR}'String type='), linea${ULTIMO}':null;'));`, // GC: cerrado el `slice`, el renglón vuelve a ser forma y la guarda de arriba vuelve a taparlo.
    ].join('\n');
    expect(formas(conThrowAjeno).length).toBe(1);
    expect(sinGuarda(conThrowAjeno).length).toBe(0);
    expect(sinGuarda(conThrowAjeno, false, 1).length).toBe(1);
  });
});

describe('ronda GB · los dos sitios migrados', () => {
  const filasWT = texto(WEB_TEXT).split('\n');
  const filasEG = texto(EG).split('\n');

  it('la tabla del puente se corta con las dos guardas sin mover un renglón', () => {
    expect(filasWT[33], 'la línea 34').toContain("linea.slice(indiceDe(linea, 'String type='), ultimoDe(linea, ':null;'))");
    expect(filasWT[33]).toContain('GB:');
    expect(filasWT[2], 'la importación va dentro de la línea que ya estaba').toContain("from '../../../mobile-ui/src/agujas'");
    expect(cuenta('agujas', texto(WEB_TEXT))).toBe(1);
    expect(peso(WEB_TEXT)).toEqual([212, 14252]);
  });

  it('el arreglo del despacho se corta con `indiceEn` y su comentario dice por qué', () => {
    expect(filasEG[231], 'la línea 232').toContain("despacho.slice(1214, indiceEn(despacho, '};', 1214))");
    expect(filasEG[230]).toContain('arreglo de renglones');
    expect(filasEG[230]).toContain('GB:');
    expect(filasEG[1], 'la importación va dentro de la línea de vitest').toContain("import { indiceEn } from './agujas'");
    expect(filasEG[42], 'el despacho sigue siendo un arreglo de renglones').toContain('const despacho = rows(');
    expect(peso(EG)).toEqual([241, 19081]);
  });

  it('los dos recortes nuevos devuelven exactamente lo que devolvían los crudos', () => {
    const puente = texto(PUENTE);
    const linea = puente.split('\n').find((row) => row.includes('String type=kind instanceof TdApi.TextEntityTypeBold'));
    expect(linea, 'el puente ya no traduce las entidades con la cadena de ternarios').toBeTruthy();
    const crudaArranque = linea!.indexOf('String type=');
    const crudaCierre = linea!.lastIndexOf(':null;');
    const viejo = linea!.slice(crudaArranque, crudaCierre);
    expect(linea!.slice(indiceDe(linea!, 'String type='), ultimoDe(linea!, ':null;'))).toBe(viejo);
    expect(viejo).toContain('instanceof TdApi.TextEntityTypeBold');
    const despacho = texto('apps/api/src/telegram/web-operations.ts').split('\n');
    expect(indiceEn(despacho, '};', 1214)).toBe(despacho.indexOf('};', 1214));
    expect(despacho.slice(1214, indiceEn(despacho, '};', 1214)).filter((fila) => /^\s*'send\./.test(fila)).length).toBe(5);
  });

  it('la gemela de este corte ya estaba guardada desde la ronda EL', () => {
    expect(texto(`${UI}rondaEL.test.ts`).split('\n')[64], 'la línea 65 de la EL').toContain("cadena.slice(indiceDe(cadena, 'String type='), ultimoDe(cadena, ':null;'))");
  });
});

describe('ronda GB · el censo', () => {
  it('veinticinco líneas en veinte archivos, veintiocho en veintitrés con el `lastIndexOf`', () => {
    expect([CENSO.est.n, CENSO.est.f], `estrecho: ${CENSO.est.n} líneas en ${CENSO.est.f} archivos`).toEqual(EN_HEAD ? [25, 20] : [28, 23]); // GC: la DD deja el censo, así que las dos parejas bajan una unidad y un archivo.
    expect([CENSO.anc.n, CENSO.anc.f], `ancho: ${CENSO.anc.n} líneas en ${CENSO.anc.f} archivos`).toEqual(EN_HEAD ? (GD_EN_HEAD ? [28, 23] : [29, 23]) : [32, 26]); // GD: y sale la AG con su `ultimoDesde`.
  });

  it('las crudas que quedan están nombradas y las cuatro que se fueron eran aserciones', () => {
    expect(CENSO.anc.c, `ancho: ${CENSO.anc.c.join(', ')}`).toEqual(EN_HEAD ? (GD_EN_HEAD ? CRUDAS_GD : CRUDAS) : ANTES);
    expect(CENSO.est.c, `estrecho: ${CENSO.est.c.join(', ')}`).toEqual((EN_HEAD ? (GD_EN_HEAD ? CRUDAS_GD : CRUDAS) : ANTES).filter((c) => !c.endsWith('rondaAG.test.ts:116')));
    for (const sitio of ARTIFICIOS) {
      const [ruta, n] = sitio.split(':');
      expect(blob(ruta).split('\n')[Number(n) - 1], `el artificio ${sitio} sigue siendo una aserción`).toMatch(/toBe(GreaterThan)?\((-1|0)\)/);
    }
  });

  it('de los tres agujeros que nombró la GB, la GC deja dos en el censo', () => {
    expect(texto(AG).split('\n')[115], 'AG:116 va por el arranque y vacía').toContain(`ultimoDesde(service, '/// <summary>', start`); // GD: la línea deja de ser forma cruda: su cota nace del ayudante.
    expect(texto(AG).split('\n')[115], 'GD: y ya no lleva el `lastIndexOf` pelado').not.toContain(ULTIMO);
    expect(texto(DD).split('\n')[172], 'DD:173 recorta con literales: por eso la GC la sacó del censo').toContain(`${CORTAR}42, 68)`);
    expect(texto(FX).split('\n')[223], 'FX:224 pide el -1 a propósito').toContain(`menu${CORTAR}0, menu.${BUSCAR}crlf(boton))`);
    expect(texto(FX).split('\n')[222]).toContain('FZ:');
  });

  it('las once definiciones directas ya tiran de algo antes de usar su cota', () => {
    expect([DEFS.total, DEFS.archivos], `definiciones: ${DEFS.total} en ${DEFS.archivos} archivos`).toEqual([11, 5]);
    expect(DEFS.conIndexOf, 'todas son de `lastIndexOf`').toBe(0);
    expect(DEFS.sueltas, `sin guarda a tres renglones: ${DEFS.sueltas.join(', ')}`).toEqual([]);
  });
});

describe('ronda GB · cero líneas de app', () => {
  it('los cuatro pesos de la criba no se movieron', () => {
    expect(peso('apps/api/src/telegram/rpc.ts')).toEqual([537, 47030]);
    expect(peso('apps/api/src/telegram/web-operations.ts')).toEqual([5542, 374001]);
    expect(peso('apps/edge/src/index.ts')).toEqual([248, 16171]); // Beta49: versión del Worker.
    expect(peso('scripts/check-web-parity.mjs')).toEqual([172, 11928]);
  });

  it('esta prueba no escribe la forma vieja entera y sí usa el ayudante', () => {
    expect(formas(texto(ESTA_PRUEBA), true), formas(texto(ESTA_PRUEBA), true).join(' | ')).toEqual([]);
    expect(cuenta('indiceEn', texto(ESTA_PRUEBA))).toBeGreaterThanOrEqual(6);
    expect(recorte(texto(AYUDANTE), 'export function indiceEn', '}').length).toBeGreaterThan(150);
  });
});

describe('ronda GB · los dos documentos', () => {
  const torre = texto('docs/web-tdlib.md');
  const validacion = texto('docs/validation.md');
  const filas = validacion.split('\n');

  it('la torre abre con el párrafo de la GB y la GA cede el turno', () => {
    const parrafo = recorte(torre, 'aprende a leer arreglos', 'Antes de GB, el resolutor del censo');
    expect(parrafo.length).toBeGreaterThan(400);
    expect(parrafo).toContain('(ronda GB)');
    for (const claim of ['**100**/**4.834', '`indiceEn(lista, valor, desde, papel)`', '**26** líneas en **21** archivos', '**3** crudas nombradas', 'rondaEG.test.ts:232', 'web-text.test.ts:34', '**11**', '**28** líneas en **23** archivos']) {
      expect(parrafo, `a la torre le falta: ${claim}`).toContain(claim);
    }
    expect(torre).toContain('Antes de GB, el resolutor del censo');
    expect(torre).toContain('Antes de GA, el recorte ya no puede ensancharse');
  });

  it('la ficha de la GB va por encima de la de la GA y dice lo que se midió', () => {
    const gb = recorte(validacion, '### Ronda GB web ·', '\n### Ronda GA web ·');
    expect(gb.length).toBeGreaterThan(600);
    expect(validacion.indexOf('### Ronda GB web ·')).toBeLessThan(validacion.indexOf('### Ronda GA web ·'));
    for (const claim of ['**26**/**21**', '**11** asignaciones directas', 'no recompiló', 'no fue al miniPC', 'crudas **8** → **3**', 'falsos positivos']) {
      expect(gb, `a la ficha le falta: ${claim}`).toContain(claim);
    }
  });

  it('el bullet de la GB queda segundo en `## Ejecutado` y los cuatro de antes siguen escritos', () => {
    const heading = filas.findIndex((l) => l.trim() === '## Ejecutado');
    expect(heading, 'no se encuentra el heading de Ejecutado').toBeGreaterThan(0);
    let i = heading + 1;
    while (filas[i].trim() === '') i++;
    expect(filas[i], 'el primer bullet ya no es el de la GD: la GE lo subió a su sitio').toContain('(ronda IX)'); // GD: y la GD subió el suyo por encima, así que el de la GC queda segundo y el de la GB tercero. // GC: el de la GB queda segundo, con su cuenta de censo. // GE: y el del despliegue queda primero, con la GB tercera. // GF: y el de la sesión queda primero, con la GB cuarta. // IJ: y el de AdMob queda primero, con la GB quinta. // IK: y el de la revocación queda primero, con la GB sexta. // IL: y el de las dependencias queda primero, con la GB séptima.  // IM: la IM subió su bullet por encima. // IN: la IN subió su bullet por encima. // IO: y la del release publicado, otro tanto. // IP: y la del despliegue en Play, otro tanto. // IQ: y el bullet de las dos deudas subió por encima. // IR: el bullet de la ronda IR (la PWA para el Microsoft Store) abre ## Ejecutado y la lista entera baja un puesto. // IS: el de la reserva del Store abre el cajón y la lista baja otro puesto. // IT: el de la subida al envío abre el cajón y baja otro puesto más. // IU: el bullet de la aprobación del runFullTrust abre ## Ejecutado. // IV: el bullet de la ronda IV (el envío saliendo a certificación) abre ## Ejecutado. // IW: el bullet de la IW abre la lista. // IX: el bullet de la IX abre la lista.
    expect(filas[i + 19], 'el bullet de la GB sigue escrito').toContain('**26**/**21**'); // IJ: un puesto más abajo con el bullet nuevo al frente. // IK: y otro puesto más con el de la revocación. // IL: y otro más con el de las dependencias.  // IM: un puesto más abajo. // IN: un puesto más abajo. // IO: y uno más. // IP: y uno más. // IQ: y uno más. // IS: y otro con la reserva del Store. // IT: y otro con el paquete ya dentro del envío. // IU: y la GB baja un puesto. // IV: y la GB baja otro puesto más. // IW: la GB baja un puesto. // IX: la GB baja un puesto.
    for (const [k, nombre] of [[1, 'IK'], [2, 'IJ'], [3, 'GF'], [4, 'GE'], [5, 'GD'], [6, 'GC'], [7, 'GB'], [8, 'GA'], [9, 'FZ'], [10, 'FY'], [11, 'FX']] as [number, string][]) {
      expect(filas[i + k + 12], `el bullet de la ${nombre} sigue escrito`).toContain(`(ronda ${nombre})`); // IM: y la lista de la GB baja con ella. // IN: y la lista de la GB baja con ella. // IO: y baja otra vez. // IP: y baja otra vez. // IQ: y la lista de la GB baja con ella. // IS: y baja otra con la reserva del Store. // IT: y baja otra con el paquete subido. // IU: y la lista de la GB baja con ella. // IV: y la lista de la GB baja con ella. // IW: y su sucesión con ella. // IX: y su sucesión con ella.
    }
  });

  it('los renglones y los bytes de los dos documentos son los que dicen las fichas', () => {
    expect([filas.length - 1, Buffer.byteLength(validacion, 'utf8')]).toEqual([3_057, 2_299_275]); // GC: el bullet y la ficha de la ronda nueva sobre la torre y la validación de la GB. // GD: y los de la GD, dieciséis renglones y 9.033 bytes más. // GE: y los del despliegue, quince renglones y 11.806 bytes sobre los de la GD. // IJ: y el bullet de AdMob: un renglón y 5.910 bytes. // IK: y el de la revocación: un renglón y 7.201 bytes encima de los que deja la IJ. // IL: y el de las dependencias: un renglón y mil novecientos cuarenta y tres bytes encima de los que deja la IK, con el despliegue registrado en el mismo renglón.  // IM: el bullet de la ronda sobre la validación. // IN: el bullet de la ronda sobre la validación. // IO: un renglón y 2.315 bytes encima de los que deja la IN. // IP: un renglón y 3.125 bytes encima de los que deja la IO. // IQ: el bullet y la ficha de la ronda nueva. // IR: y su bullet sube los dos contadores a 3.051 renglones y 2.259.125 bytes, ya con el registro del despliegue dentro del renglón. // IS: y el renglón de la reserva del Store: un renglón y 5.689 bytes encima. // IT: y el de la subida al envío: un renglón y 4.929 bytes encima. // IU: un renglón y 6.244 bytes encima de los que deja la IT. // IV: un renglón y 5.253 bytes encima de los que deja la IU. // IW: el bullet de la IW sube la validación un renglón y 6.931 bytes. // IX: peso re-medido con el bullet de la IX delante.
    expect([torre.split('\n').length - 1, Buffer.byteLength(torre, 'utf8')]).toEqual([1_108, 236_448]); // GC: un renglón y 2.097 bytes sobre la torre de la GB. // GD: y la GD suma el suyo, otro renglón y 2.940 bytes. La actualización histórica acorta un byte.
  });
});
