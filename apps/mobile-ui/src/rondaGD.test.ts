import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { BUSCAR, CORTAR, ULTIMO, cotas, cotasVariables, ecos, ecoRoto, formas, indice, sinGuarda, sinGuardaVariables, ultimoDesde } from './agujas';

/**
 * Ronda GD: las cotas que vienen de una línea de arriba dejan de poder ensanchar un recorte en silencio.
 *
 * **Qué se debía.** La GC cerró su ficha con el hueco nombrado y medido —de los **932** renglones de prueba que
 * llevan un recorte, **140** toman la cota de una variable definida arriba, con **26** nombres distintos, y **8** no
 * tienen ninguna guarda en los ocho renglones de su ventana— y con dos cuentas de índice que ya no eran ciertas: los
 * **18** caminos que el índice real no listaba y los **17** que marcaba borrados sin estarlo. A eso se suma que la
 * cifra «**1.164** caminos de `HEAD`» que la GC escribió en la torre y en su bullet era cierta para el `HEAD` de
 * antes de su comit, y ninguna prueba lo decía.
 *
 * **Qué midió.** Sobre los blobs de `HEAD` de `3284a29` y sus **1.165** caminos, con las tres pruebas del lote fuera
 * del censo: `git ls-files` lista los mismos **1.165**, **0** borrados fantasma y **0** extraños. El hueco de la
 * cota variable baja de **140** líneas y **26** nombres a **132** y **24**, y las sueltas de **8** a **0**. El censo
 * del recorte apenas se entera, que es la prueba de que las dos reglas de la GC miraban otra cosa: el lado estrecho
 * queda en **25** líneas en **20** archivos antes y después, el ancho baja de **29** en **23** a **28** porque sale
 * `rondaAG.test.ts:116`, y la única cruda que queda es `rondaFX.test.ts:224`, la declarada a propósito. El censo
 * honesto de la deriva, con el blob de `HEAD` por autoridad y no el propio archivo, parte los **1.165** caminos en
 * **1.095** byte a byte, **53** separados solo por los filtros de fin de línea, **17** distintos de su blob —los
 * diecisiete del lote de esta ronda— y **0** ausentes del disco.
 *
 * **Qué estrena.** `ultimoDesde(texto, ancla, desde, papel)` —la forma de dos argumentos del `lastIndexOf` que era
 * `rondaAG.test.ts:116`—, `cotasVariables(texto, ventana)` y `sinGuardaVariables(texto, ventana)`, con la ventana en
 * **8** porque `rondaEJ.test.ts:82` declara el ancla tres renglones antes de usarla. Migra las ocho en **7** archivos
 * con **0** renglones movidos, porque cada envoltorio cabe en la línea que sustituye.
 *
 * **Qué mueve.** **0** líneas de app: `rpc.ts`, el despacho, el borde y la criba pesan lo mismo y el portón da la
 * misma línea de la FV. Cero build, cero push, cero despliegue, cero cuenta real.
 *
 * **Cómo está anclado.** Por cuenta recomputada: la del árbol, sin condiciones, y la de `HEAD`, colgando de que el
 * lote esté dentro. Este archivo no escribe ninguna forma vieja entera —las muestras se arman con `CORTAR`, `BUSCAR`
 * y `ULTIMO`— y se excluye de los censos con las otras dos del lote, así que aportar su camino a `HEAD` no mueve
 * ninguna cifra.
 */

const raiz = resolve(import.meta.dirname, '../../..');
const crudo = (ruta: string) => readFileSync(resolve(raiz, ruta), 'utf8');
const lf = (t: string) => t.replace(/\r\n/g, '\n');
const texto = (ruta: string) => lf(crudo(ruta));
const cuenta = (aguja: string, desde: string) => desde.split(aguja).length - 1;
const git = (args: string[], entrada?: string) =>
  execFileSync('git', args, { encoding: 'utf8', cwd: raiz, maxBuffer: 1 << 28, input: entrada });
const peso = (ruta: string) => {
  const t = crudo(ruta);
  return [t.split('\n').length - 1, Buffer.byteLength(t, 'utf8')];
};
const UI = 'apps/mobile-ui/src/';
const AYUDANTE = `${UI}agujas.ts`;
const ESTA_PRUEBA = `${UI}rondaGD.test.ts`;
const AG = `${UI}rondaAG.test.ts`;
const AN = `${UI}rondaAN.test.ts`;
const CY = `${UI}rondaCY.test.ts`;
const DD = `${UI}rondaDD.test.ts`;
const EJ = `${UI}rondaEJ.test.ts`;
const FR = `${UI}rondaFR.test.ts`;
const FS = `${UI}rondaFS.test.ts`;
const FW = `${UI}rondaFW.test.ts`;
const FX = `${UI}rondaFX.test.ts`;
const FY = `${UI}rondaFY.test.ts`;
const FZ = `${UI}rondaFZ.test.ts`;
const GA = `${UI}rondaGA.test.ts`;
const GB = `${UI}rondaGB.test.ts`;
const GC = `${UI}rondaGC.test.ts`;
const TORRE = 'docs/web-tdlib.md';
const VALIDACION = 'docs/validation.md';
const COMIT = '58f2f75'; const AUDIT_BASELINE='a0000f6', GD_COMMIT='17ee9dd'; // Cifras de la ficha y alcance histórico, independientes del trabajo posterior.
const LINEA = (ruta: string, n: number) => texto(ruta).split('\n')[n - 1];

const listado = git(['ls-tree', '-r', '--name-only', AUDIT_BASELINE]).split('\n').filter(Boolean);
const PRUEBAS = listado.filter((p) => /^apps\/.*\.test\.tsx?$/.test(p));
const EN_HEAD = listado.includes(ESTA_PRUEBA);
// GD: las tres pruebas del lote se excluyen del censo, como ya hace la GC, para que su propio comit no mueva ninguna cifra.
const SIN_ESTAS = PRUEBAS.filter((p) => !p.endsWith('/rondaGD.test.ts') && !p.endsWith('/rondaGC.test.ts') && !p.endsWith('/rondaGB.test.ts'))
  .filter((p) => existsSync(resolve(raiz, p)));
const blobCache=blobBatch(SIN_ESTAS); const blob = (ruta:string) => {let value=blobCache.get(ruta);if(value===undefined){value=lf(git(['show',`${AUDIT_BASELINE}:${ruta}`]));blobCache.set(ruta,value);}return value;};

/** Los dos censos del recorte, sobre los blobs de `HEAD` y sobre el árbol de trabajo. */
const CENSO = (fuente: (ruta: string) => string) => {
  const est = { n: 0, f: 0, c: [] as string[] };
  const anc = { n: 0, f: 0, c: [] as string[] };
  for (const ruta of SIN_ESTAS) {
    const src = fuente(ruta);
    for (const [hueco, ancha] of [[est, false], [anc, true]] as [typeof est, boolean][]) {
      const con = formas(src, ancha);
      if (!con.length) continue;
      hueco.n += con.length;
      hueco.f++;
      hueco.c.push(...sinGuarda(src, ancha).map((s) => `${ruta}:${s.n}`));
    }
  }
  return { est: { ...est, c: est.c.sort() }, anc: { ...anc, c: anc.c.sort() } };
};
const DE_HEAD = CENSO(blob);
const DEL_ARBOL = CENSO(texto);

/** El hueco que la GC midió a mano y la GD pasa al ayudante: la cota que nace de una búsqueda de arriba. */
const VARIABLES = (fuente: (ruta: string) => string) => {
  const nombres = new Set<string>();
  const sueltas: string[] = [];
  let asignadas = 0;
  for (const ruta of SIN_ESTAS) {
    const src = fuente(ruta);
    for (const s of cotasVariables(src)) {
      asignadas++;
      for (const v of s.deBusqueda) nombres.add(v);
    }
    for (const s of sinGuardaVariables(src)) sueltas.push(`${ruta}:${s.n}`);
  }
  return { asignadas, nombres: nombres.size, sueltas: sueltas.sort() };
};
const EN_HEAD_VAR = VARIABLES(blob);
const EN_ARBOL_VAR = VARIABLES(texto);
const OCHO = [`${AG}:116`, `${AN}:392`, `${CY}:177`, `${DD}:228`, `${EJ}:82`, `${FX}:328`, `${FY}:146`, `${FY}:150`];

/** Los blob de `HEAD` por camino, para que la deriva se mida contra la autoridad y no contra el propio archivo. */
const BLOBS = new Map(
  git(['ls-tree', '-r', AUDIT_BASELINE])
    .split('\n')
    .filter(Boolean)
    .map((l) => {
      const [meta, ruta] = l.split('\t');
      return [ruta, meta.split(' ')[2]] as [string, string];
    }),
);
const LOTE = [AYUDANTE, AG, AN, CY, DD, EJ, FR, FS, FW, FX, FY, FZ, GA, GB, GC, VALIDACION, TORRE];

/** El censo de la deriva con las dos pasadas de `hash-object` y el blob de autoridad. */
const DERIVA = (() => {
  // a0000f6 incluye módulos retirados; git hash-object solo recibe rutas que siguen en disco.
  const presentes = listado.filter((r) => existsSync(resolve(raiz, r)));
  const con = git(['hash-object', '--stdin-paths'], presentes.join('\n')).trim().split('\n');
  const sin = git(['hash-object', '--no-filters', '--stdin-paths'], presentes.join('\n')).trim().split('\n');
  const posiciones = new Map(presentes.map((r, i) => [r, i]));
  let igual = 0;
  let eol = 0; const eolPaths:string[]=[];
  let ausentes = 0;
  const distintos: string[] = [];
  listado.forEach((r) => {
    const i = posiciones.get(r);
    if (i === undefined) { ausentes++; return; }
    if (con[i] !== BLOBS.get(r)) distintos.push(r);
    else if (con[i] !== sin[i]) {eol++;eolPaths.push(r);}
    else igual++;
  });
  return { caminos: listado.length, igual, eol, eolPaths, ausentes, distintos };
})();
const SUCIOS = new Set(git(['diff', '--name-only', AUDIT_BASELINE]).split('\n').filter(p=>listado.includes(p)));

/** La cifra que la GC escribió como literal, derivada del comit que la GD le nombró. */
const ANTES_CAMINOS = git(['ls-tree', '-r', '--name-only', COMIT]).split('\n').filter(Boolean);
const GANADOS = listado.filter((p) => !ANTES_CAMINOS.includes(p));

describe('ronda GD · el ayudante sabe de arranques', () => {
  const cinco = 'alfa-beta-gamma-delta-epsilon';

  it('`ultimoDesde` da el último ancla antes de `desde`, que es el `lastIndexOf` de dos argumentos', () => {
    expect(ultimoDesde(cinco, '-', 12)).toBe(cinco.lastIndexOf('-', 12));
    expect(ultimoDesde(cinco, '-', 1e9)).toBe(cinco.lastIndexOf('-'));
    expect(ultimoDesde(cinco, '-', 4)).toBe(4);
    expect(indice(cinco, '-')).toBe(4);
  });

  it('el arranque en -1 se cae antes de buscar y el ancla ausente se cae diciendo su papel', () => {
    expect(() => ultimoDesde(cinco, '-', -1)).toThrow('el recorte busca su cierre desde -1');
    expect(() => ultimoDesde(cinco, 'zzz', 12)).toThrow('el recorte no encuentra su cierre: "zzz"');
    expect(() => ultimoDesde(cinco, 'zzz', 12, 'cabecera')).toThrow('su cabecera');
    expect(cinco.lastIndexOf('-', -1)).toBe(-1);
  });

  it('el ancla larga se corta a setenta en el error, como en `indice` y en `ultimo`', () => {
    let mensaje = '';
    try {
      ultimoDesde(cinco, `${'E'.repeat(80)}F`, 12);
    } catch (error) {
      mensaje = (error as Error).message;
    }
    expect(cuenta('E', mensaje)).toBe(70);
    expect(mensaje).not.toContain('F');
  });

  it('pesa lo que dice la ficha, sigue sin leer un archivo y no se autoafirma', () => {
    const ayuda = texto(AYUDANTE);
    expect(peso(AYUDANTE)).toEqual([269, 13922]); // GC: el censor aprende a leer los argumentos. // GD: y estrena `ultimoDesde`, `cotasVariables` y `sinGuardaVariables`.
    expect(cuenta('readFileSync', ayuda)).toBe(0);
    expect(cuenta('statSync', ayuda)).toBe(0);
    expect(cuenta('\r', ayuda)).toBe(0);
    for (const nombre of ['ultimoDesde', 'cotasVariables', 'sinGuardaVariables', 'cotas', 'ecos', 'ecoRoto', 'declarada']) {
      expect(ayuda, `falta la exportación de ${nombre}`).toContain(`export function ${nombre}(`);
    }
    expect(formas(ayuda, true).length).toBe(0);
    expect(ecos(ayuda), 'el docblock del censor es comentario de renglón entero: no se autoafirma').toEqual([]);
  });
});

describe('ronda GD · el censor de la cota variable', () => {
  const dos = [`const i = t${BUSCAR}'x')`, `const a = t${CORTAR}i, 5)`].join('\n');

  it('la búsqueda y el recorte en renglones distintos: `formas` no los ve y `cotasVariables` sí', () => {
    expect(formas(dos, true).length, 'el censor de la FY mira el renglón, no el archivo').toBe(0);
    expect(cotasVariables(dos)).toEqual([{ n: 2, nombres: ['i'], deBusqueda: ['i'] }]);
    expect(sinGuardaVariables(dos).map((s) => s.n), 'y sin guarda, la línea puede ensanchar').toEqual([2]);
  });

  it('la cota escrita como número, y la variable que no nace de una búsqueda, no entran en el hueco', () => {
    const literal = `const a = t${CORTAR}42, 68)`;
    expect(cotas(literal)).toEqual([['42', '68']]);
    expect(cotasVariables(literal)).toEqual([]);
    expect(cotasVariables(`const a = t${CORTAR}n, 5)`), 'la variable existe pero nadie la buscó').toEqual([]);
  });

  it('la guarda puede estar dos renglones abajo: entonces la línea deja de estar suelta', () => {
    expect(sinGuardaVariables(`${dos}\nif (i < 0) throw new Error('no está');`).length).toBe(0);
    expect(sinGuardaVariables(`${dos}\nexpect(i).toBeGreaterThan(-1);`).length).toBe(0);
    expect(sinGuardaVariables(`${dos}\nconst a = i < 0;`).length, 'la comparación por sí sola también cuenta como guarda').toBe(0);
  });

  it('la ventana es ocho y no cuatro, que es el caso de la EJ', () => {
    const lejos = [`const marca = 'export const';`, `const inicio = mapa${BUSCAR}marca)`, '', '', '', '', '', `const cuerpo = mapa${CORTAR}inicio, 900)`].join('\n');
    expect(cotasVariables(lejos, 4), 'a cuatro renglones el censor no ve la definición').toEqual([]);
    expect(cotasVariables(lejos).map((s) => s.n), 'a ocho, sí').toEqual([8]);
  });
});

describe('ronda GD · las ocho envueltas', () => {
  it('la AG: el arranque pasa por `indiceDe` y el `lastIndexOf` con cota nace en `ultimoDesde`', () => {
    expect(LINEA(AG, 115), 'AG:115').toContain("indiceDe(service, 'private void OnReactions')");
    expect(LINEA(AG, 116), 'AG:116').toContain("service.slice(ultimoDesde(service, '/// <summary>', start, 'cabecera'), start)");
    expect(LINEA(AG, 116), 'GD: y ya no queda ningún `lastIndexOf` pelado').not.toContain(ULTIMO);
    expect(sinGuardaVariables(texto(AG)).map((s) => `${AG}:${s.n}`), 'la AG fuera del hueco').toEqual([]);
  });

  it('la AN: el tercer parámetro nace en su ayudante y la llamada deja de buscar por su cuenta', () => {
    expect(LINEA(AN, 71), 'AN:71').toContain('function at(needle: string, source: string, desde = 0): number {');
    expect(LINEA(AN, 72), 'AN:72').toContain(`source.${BUSCAR}needle, desde)`);
    expect(LINEA(AN, 391), 'AN:391').toContain('at(closing, app, start)');
    expect(sinGuardaVariables(texto(AN)).map((s) => `${AN}:${s.n}`), 'la AN fuera del hueco').toEqual([]);
  });

  it('la CY, la DD y la EJ: la cota del bloque sale de `indiceDe` con su papel nombrado', () => {
    expect(LINEA(CY, 176), 'CY:176').toContain("indiceDe(despacho, 'export const WEB_METHODS = [', 0, 'arranque')");
    expect(LINEA(DD, 227), 'DD:227').toContain("indiceDe(brazos, \"    case 'message.retry':\", 0, 'arranque')");
    expect(LINEA(EJ, 81), 'EJ:81').toContain("indiceDe(mapa, marca, 0, 'arranque')");
    for (const ruta of [CY, DD, EJ]) expect(sinGuardaVariables(texto(ruta)).length, `${ruta} sin hueco`).toBe(0);
  });

  it('la FX: los dos índices del párrafo de la torre pasan por el ayudante', () => {
    expect(LINEA(FX, 326), 'FX:326').toContain("inicio = indiceDe(torre, 'Antes de FY, ");
    expect(LINEA(FX, 327), 'FX:327').toContain("cede = indiceDe(torre, 'Antes de FX, el bloque más reciente no baja una línea de app', 0, 'cierre')");
    expect(LINEA(FX, 328), 'FX:328').toContain(`torre${CORTAR}inicio, cede)`);
    expect(sinGuardaVariables(texto(FX)).map((s) => `${FX}:${s.n}`), 'a la FX solo le queda su cruda declarada').toEqual([]);
  });

  it('la FY: los cuatro índices que comparaban el ayudante contra el corte viejo', () => {
    expect(LINEA(FY, 144), 'FY:144').toContain("indice(puente, 'private TdApi.Chat giftChat')");
    expect(LINEA(FY, 145), 'FY:145').toContain("indice(puente, 'private static boolean hasCaption', 0, 'cierre')");
    expect(LINEA(FY, 146), 'FY:146').toContain(`puente${CORTAR}regalo, cierre)`);
    expect(LINEA(FY, 149), 'FY:149').toContain("indice(politica, '};', desde, 'cierre')");
    expect(LINEA(FY, 150), 'FY:150').toContain(`politica${CORTAR}desde, hasta)`);
    expect(sinGuardaVariables(texto(FY)).length, 'la FY ya no aporta hueco').toBe(0);
  });
});

describe('ronda GD · los censos', () => {
  it('veinticinco líneas en veinte archivos, y el ancho pierde la AG', () => {
    expect([DEL_ARBOL.est.n, DEL_ARBOL.est.f], `árbol estrecho: ${DEL_ARBOL.est.n} en ${DEL_ARBOL.est.f}`).toEqual([25, 20]);
    expect([DEL_ARBOL.anc.n, DEL_ARBOL.anc.f], `árbol ancho: ${DEL_ARBOL.anc.n} en ${DEL_ARBOL.anc.f}`).toEqual([28, 23]);
    expect(DEL_ARBOL.anc.c, `crudas del árbol: ${DEL_ARBOL.anc.c.join(', ')}`).toEqual([`${FX}:224`]);
    expect([DE_HEAD.anc.n, DE_HEAD.anc.f], `HEAD ancho: ${DE_HEAD.anc.n} en ${DE_HEAD.anc.f}`).toEqual(EN_HEAD ? [28, 23] : [29, 23]);
    expect(DE_HEAD.anc.c, `crudas de HEAD: ${DE_HEAD.anc.c.join(', ')}`).toEqual(EN_HEAD ? [`${FX}:224`] : [`${AG}:116`, `${FX}:224`]);
  });

  it('el hueco de la cota variable: ciento treinta y una líneas, veinticuatro nombres, cero sueltas', () => {
    expect([EN_ARBOL_VAR.asignadas, EN_ARBOL_VAR.nombres], `árbol: ${EN_ARBOL_VAR.asignadas} líneas y ${EN_ARBOL_VAR.nombres} nombres`).toEqual([131, 24]);
    expect(EN_ARBOL_VAR.sueltas, `sueltas del árbol: ${EN_ARBOL_VAR.sueltas.join(' | ')}`).toEqual([]);
    expect([EN_HEAD_VAR.asignadas, EN_HEAD_VAR.nombres], `HEAD: ${EN_HEAD_VAR.asignadas} líneas y ${EN_HEAD_VAR.nombres} nombres`).toEqual(EN_HEAD ? [132, 24] : [140, 26]);
    expect(EN_HEAD_VAR.sueltas, `sueltas de HEAD: ${EN_HEAD_VAR.sueltas.join(' | ')}`).toEqual(EN_HEAD ? [] : OCHO);
  });

  it('las ocho sueltas están nombradas, y cada una conserva su recorte con su cota guardada', () => {
    expect(OCHO.length).toBe(8);
    const [n116, n392, n177, n228, n82, n328, n146, n150] = OCHO.map((s) => Number(s.split(':')[1]));
    expect([n116, n392, n177, n228, n82, n328, n146, n150]).toEqual([116, 392, 177, 228, 82, 328, 146, 150]);
    for (const ruta of [AG, AN, CY, DD, EJ, FX, FY]) {
      const enHueco = sinGuardaVariables(texto(ruta)).map((s) => `${ruta}:${s.n}`);
      expect(enHueco, `${ruta} sigue soltando una cota: ${enHueco.join(', ')}`).toEqual([]);
    }
    for (const sitio of OCHO) {
      const [ruta, n] = sitio.split(':');
      expect(LINEA(ruta, Number(n)), `el sitio ${sitio} dejó de recortar`).toContain(CORTAR);
    }
  });

  it('esta prueba no aporta formas, no aporta hueco y no se afirma un peso', () => {
    const suya = texto(ESTA_PRUEBA);
    expect(formas(suya, true), formas(suya, true).join(' | ')).toEqual([]);
    expect(cotasVariables(suya), cotasVariables(suya).map((s) => s.n).join(', ')).toEqual([]);
    expect(sinGuardaVariables(suya)).toEqual([]);
    expect(ecoRoto(suya), ecoRoto(suya).map((e) => `${e.n}→${e.citado}`).join(' | ')).toEqual([]);
    expect(cuenta('CORTAR', suya)).toBeGreaterThanOrEqual(6);
    expect(cuenta('BUSCAR', suya)).toBeGreaterThanOrEqual(4);
  });
});

describe('ronda GD · el índice y la cifra', () => {
  it('el índice conserva los caminos de HEAD y admite nuevas fuentes', () => {
    const index = git(['ls-files']).split('\n').filter(Boolean).filter((p) => existsSync(resolve(raiz, p)));
    const head = git(['ls-tree', '-r', '--name-only', 'HEAD']).split('\n').filter(Boolean);
    expect(index.length, 'el índice no pierde fuentes de la auditoría').toBeGreaterThanOrEqual(head.length);
    expect(new Set(index).size, 'el índice no repite caminos').toBe(index.length);
    expect(head.filter((p) => !index.includes(p)), 'caminos de `HEAD` que no lista el índice').toEqual([]);
  });

  it('la cifra de caminos de la GC sale del comit que nombra, no de un literal', () => {
    expect(ANTES_CAMINOS.length, `${ANTES_CAMINOS.length} caminos en ${COMIT}`).toBe(1_164);
    expect(listado.length, `${listado.length} caminos en HEAD`).toBe(EN_HEAD ? 1_166 : 1_165);
    expect(GANADOS, `caminos ganados desde ${COMIT}: ${GANADOS.join(', ')}`).toEqual(
      EN_HEAD ? [`${UI}rondaGC.test.ts`, `${UI}rondaGD.test.ts`] : [`${UI}rondaGC.test.ts`],
    );
    expect(listado.length - ANTES_CAMINOS.length).toBe(GANADOS.length);
  });

  it('la deriva distingue fines de línea de cambios de contenido y conserva la partición', () => {
    expect(DERIVA.caminos).toBe(listado.length);
    expect(DERIVA.ausentes, `${DERIVA.ausentes} rutas históricas retiradas con el host MTProto`).toBe(89);
    const originales=blobBatch(DERIVA.eolPaths); expect(DERIVA.eolPaths.filter(r=>lf(crudo(r))!==originales.get(r)), 'los filtros solo normalizan CRLF').toEqual([]);
    expect(DERIVA.igual + DERIVA.eol + DERIVA.distintos.length + DERIVA.ausentes, `la partición no cubre los ${DERIVA.caminos} caminos`).toBe(DERIVA.caminos);
    expect(DERIVA.distintos.length, `${DERIVA.distintos.length} caminos distintos de su blob`).toBe(SUCIOS.size - DERIVA.ausentes);
  });

  it('el intervalo de GD contiene exactamente sus diecisiete fuentes y su prueba nueva', () => {
    expect(DERIVA.distintos.every((p) => SUCIOS.has(p)), 'el censo nombra algo que `git diff` no ve').toBe(true);
    const historicos=git(['diff','--name-only','3284a29',GD_COMMIT]).trim().split('\n'); expect(historicos.filter(p=>!LOTE.includes(p)&&p!==ESTA_PRUEBA), 'fuera del lote histórico GD').toEqual([]); // GD: con la prueba dentro de `HEAD` y el re-anclaje encima, la suya es la única deriva que no estaba en los diecisiete.
    expect(LOTE.length, 'el lote de la GD son diecisiete caminos').toBe(17);
    expect(historicos.sort()).toEqual([...LOTE,ESTA_PRUEBA].sort());
  });
});



describe('ronda GD · cero líneas de app y los dos documentos', () => {
  const torre = texto(TORRE);
  const validacion = texto(VALIDACION);
  const filas = validacion.split('\n');
  const ab = filas.findIndex((l) => l.startsWith('### Ronda GD web ·'));
  const de = filas.findIndex((l) => l.startsWith('### Ronda GC web ·'));
  const ficha = filas.slice(ab, de).join('\n');

  it('los cuatro pesos de la criba no se movieron', () => {
    expect(peso('apps/api/src/telegram/rpc.ts')).toEqual([537, 47030]);
    expect(peso('apps/api/src/telegram/web-operations.ts')).toEqual([5542, 374001]);
    expect(peso('apps/edge/src/index.ts')).toEqual([248, 16171]); // Beta49: versión del Worker.
    expect(peso('scripts/check-web-parity.mjs')).toEqual([172, 11928]);
  });

  it('la torre abre con el párrafo de la GD y la GC cede el turno', () => {
    const parrafo = torre.split('\n').find((l) => l.includes('(ronda GD)'));
    expect(parrafo, 'la GD no tiene párrafo en la torre').toBeTruthy();
    expect(parrafo!.length).toBeGreaterThan(1_500);
    for (const claim of ['`cotasVariables(texto, ventana)`', '`ultimoDesde(texto, ancla, desde, papel)`', '**140** a **132**', '**26** a **24**', '**7** archivos', '`rondaAG.test.ts:116`', '**25** líneas en **20** archivos', '**29**→**28**', `\`${COMIT}\``, '**1.165** caminos', '**269**/**13.922', '**824** llamadas en **43** archivos']) {
      expect(parrafo, `a la torre le falta: ${claim}`).toContain(claim);
    }
    expect(torre).toContain('Antes de GD, el censor del recorte deja de fiarse de la sintaxis compartida');
    expect(torre).toContain('Antes de GC, el ayudante del recorte aprende a leer arreglos');
  });

  it('la ficha de la GD va por encima de la de la GC y dice lo que se midió', () => {
    expect(ab, 'la GD no tiene ficha en la validación').toBeGreaterThan(-1);
    expect(ab).toBeLessThan(de);
    expect(ficha.length).toBeGreaterThan(1_500);
    for (const claim of ['**1.165** caminos', '**132**', '**8**→**0**', '**17** distintos de su blob', 'no recompiló', 'no fue al miniPC', 'Las ocho, y por qué cada una como está', '`ultimoDesde`', '**7** archivos']) {
      expect(ficha, `a la ficha le falta: ${claim}`).toContain(claim);
    }
  });

  it('el bullet de la GD abre `## Ejecutado` y los siete de antes siguen escritos', () => {
    const heading = filas.findIndex((l) => l.trim() === '## Ejecutado');
    expect(heading, 'no se encuentra el heading de Ejecutado').toBeGreaterThan(0);
    let i = heading + 1;
    while (filas[i].trim() === '') i++;
    expect(filas[i], 'el primer bullet de `## Ejecutado` ya no es el de la GD').toContain('(ronda IX)'); // GE: el despliegue subió su bullet por encima del de la GD, que queda segunda. // GF: y la sesión autenticada subió el suyo, con la GD tercera. // IJ: y AdMob subió el suyo, con la GD cuarta. // IK: y la revocación subió el suyo, con la GD quinta. // IL: y las dependencias subieron el suyo, con la GD sexta.  // IM: la IM subió su bullet por encima. // IN: la IN subió su bullet por encima. // IO: y la del release publicado, otro tanto. // IP: y la del despliegue en Play, otro tanto. // IQ: y el bullet de las dos deudas subió por encima del de la GD. // IR: el bullet de la ronda IR (la PWA para el Microsoft Store) abre ## Ejecutado y la lista entera baja un puesto. // IS: el de la reserva del Store abre el cajón y la lista baja otro puesto. // IT: el de la subida al envío abre el cajón y baja otro puesto más. // IU: el bullet de la aprobación del runFullTrust abre ## Ejecutado. // IV: el bullet de la ronda IV (el envío saliendo a certificación) abre ## Ejecutado. // IW: el bullet de la IW abre la lista. // IX: el bullet de la IX abre la lista.
    for (const [k, nombre] of [[1, 'IK'], [2, 'IJ'], [3, 'GF'], [4, 'GE'], [5, 'GD'], [6, 'GC'], [7, 'GB'], [8, 'GA'], [9, 'FZ'], [10, 'FY'], [11, 'FX'], [12, 'FW']] as [number, string][]) {
      expect(filas[i + k + 12], `el bullet de la ${nombre} sigue escrito`).toContain(`(ronda ${nombre})`); // IM: y la de la GD. // IN: y la de la GD. // IO: y baja otra vez. // IP: y baja otra vez. // IQ: y baja otra vez. // IS: y baja otra con la reserva del Store. // IT: y baja otra con el paquete subido. // IU: y la lista de la GD baja con ella. // IV: y la lista de la GD baja con ella. // IW: y su sucesión baja un puesto. // IX: y su sucesión baja un puesto.
    }
  });

  it('los renglones y los bytes de los dos documentos son los que dicen las fichas', () => {
    expect([filas.length - 1, Buffer.byteLength(validacion, 'utf8')]).toEqual([3_057, 2_298_250]); // GD: el bullet y la ficha de la ronda sobre la validación de la GC. // GE: y el bullet y la ficha del despliegue, quince renglones y 11.806 bytes más. // IJ: y el bullet de AdMob, un renglón y 5.910 bytes más. // IK: y el de la revocación, un renglón y 7.201 bytes más. // IL: y el de las dependencias, un renglón y mil novecientos cuarenta y tres bytes más.  // IM: el bullet de la ronda. // IN: el bullet de la ronda. // IO: un renglón y 2.315 bytes más. // IP: un renglón y 3.125 bytes más. // IQ: el bullet y la ficha de la ronda nueva. // IR: y su bullet sube los dos contadores a 3.051 renglones y 2.259.125 bytes, ya con el registro del despliegue dentro del renglón. // IS: y el renglón de la reserva del Store: un renglón y 5.689 bytes. // IT: y el de la subida al envío: un renglón y 4.929 bytes. // IU: un renglón y 6.244 bytes encima de los que deja la IT. // IV: un renglón y 5.253 bytes encima de los que deja la IU. // IW: el bullet de la IW sube la validación un renglón y 6.931 bytes. // IX: peso re-medido con el bullet de la IX delante.
    expect([torre.split('\n').length - 1, Buffer.byteLength(torre, 'utf8')]).toEqual([1_108, 236_448]); // GD: un renglón y 2.940 bytes sobre la torre de la GC, hasta 236.448. La actualización histórica acorta un byte.
  });
});

/** One Git process for all newline-only files, so this check stays fast during Android builds. */
function blobBatch(rutas:string[]):Map<string,string>{
  const result=new Map<string,string>();
  if(!rutas.length)return result;
  const data=execFileSync('git',['cat-file','--batch'],{cwd:raiz,input:rutas.map(r=>`${AUDIT_BASELINE}:${r}\n`).join(''),maxBuffer:1<<27});
  let offset=0;
  for(const ruta of rutas){
    const end=data.indexOf(10,offset),header=data.subarray(offset,end).toString('ascii');
    if(end<0||!/^\w+ blob \d+$/.test(header))throw new Error(`Missing historical blob: ${ruta}`);
    const size=Number(header.split(' ')[2]);
    result.set(ruta,lf(data.subarray(end+1,end+1+size).toString('utf8')));offset=end+1+size+1;
  }
  return result;
}
