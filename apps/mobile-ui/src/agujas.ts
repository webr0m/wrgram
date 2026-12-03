/**
 * Agujas de recorte para las pruebas de ronda.
 *
 * Una prueba que lee un archivo y recorta entre dos anclas se fía de que las anclas estén. Cuando el
 * texto se mueve, `indexOf` devuelve `-1` y el recorte se ensancha en silencio: `x.slice(-1, y)` es
 * todo el archivo menos el último carácter, así que `toContain` sigue verde mirando otra cosa. Eso es
 * lo que pasó en `rondaBY.test.ts:299` (descubierto por la ronda FX) y lo que la ronda FY encontró en
 * `rondaBL.test.ts:258`, donde el cierre pedido era `];` y `bridge.ts` cierra su lista con ` ]);`.
 *
 * `recorte`, `indice`, `ultimo`, `ultimoDesde` e `indiceEn` convierten el ancla que falta en un error que dice
 * cuál falta. `formas`, `sinGuarda` y `cotas` censan los recortes que aún se fían de su índice; `cotasVariables`
 * ve los que lo toman de una variable definida arriba, y `ecos` y `ecoRoto` piden cuenta al peso del comentario.
 */

import { resolve } from 'node:path';

type Frontera = string | number;

function borde(texto: string, valor: Frontera, desde: number, papel: string): number {
  if (typeof valor === 'number') {
    if (valor < 0) throw new Error(`el recorte pide su ${papel} en -1`);
    return valor;
  }
  const i = texto.indexOf(valor, desde);
  if (i < 0) throw new Error(`el recorte no encuentra su ${papel}: ${JSON.stringify(valor.slice(0, 70))}`);
  return i;
}

/** El trozo de `texto` entre dos anclas, o desde un índice hasta un ancla. Sin cierre, hasta el final. */
export function recorte(texto: string, desde: Frontera, hasta?: Frontera): string {
  const i = borde(texto, desde, 0, 'arranque');
  if (hasta === undefined) return texto.slice(i);
  return texto.slice(i, borde(texto, hasta, i, 'cierre'));
}

/** El índice de un ancla, con el nombre del ancla en el error si no está. */
export function indice(texto: string, ancla: string, desde = 0, papel = 'arranque'): number {
  return borde(texto, ancla, desde, papel);
}

/** El índice de la última aparición del ancla. `lastIndexOf` con `-1` ensancha el recorte igual que `indexOf`. */
export function ultimo(texto: string, ancla: string, papel = 'cierre'): number {
  const i = texto.lastIndexOf(ancla);
  if (i < 0) throw new Error(`el recorte no encuentra su ${papel}: ${JSON.stringify(ancla.slice(0, 70))}`);
  return i;
}

/**
 * El último `ancla` que aparece **antes** de `desde`, que es la forma de dos argumentos del `lastIndexOf` y la que
 * usaba `rondaAG.test.ts:116`. Con `desde` en `-1` no busca desde el principio: busca desde ahí y no encuentra nada.
 */
export function ultimoDesde(texto: string, ancla: string, desde: number, papel = 'cierre'): number {
  if (desde < 0) throw new Error(`el recorte busca su ${papel} desde -1`);
  const i = texto.lastIndexOf(ancla, desde);
  if (i < 0) throw new Error(`el recorte no encuentra su ${papel}: ${JSON.stringify(ancla.slice(0, 70))}`);
  return i;
}

/**
 * El índice de un elemento en un arreglo de renglones. Un `-1` usado como cota de `slice` acorta el arreglo
 * desde el final, que es el mismo silencio del `indexOf` sobre cadenas: la prueba pasa mirando otra cosa.
 */
export function indiceEn<T>(lista: readonly T[], valor: T, desde = 0, papel = 'cierre'): number {
  const i = lista.indexOf(valor, desde);
  if (i < 0) throw new Error(`el recorte no encuentra su ${papel}: ${JSON.stringify(String(valor).slice(0, 70))}`);
  return i;
}

/** Las tres marcas del patrón, partidas: escritas enteras, cualquier prueba que las leyera se contaría a sí misma. */
export const CORTAR = '.s' + 'lice(';
export const BUSCAR = 'index' + 'Of(';
export const ULTIMO = '.last' + 'IndexOf(';
export const COMENTARIO = /^\s*(?:\/\/|\*|\/\*)/;
export const GUARDA = /(?:<\s*0|>=\s*0|!==?\s*-1|===\s*-1|throw|assert|toBeGreaterThan|toBe\(-1\))/;
/** Los tres predicados de arreglo: su búsqueda es un test sobre cada elemento, no la cota de un recorte. */
export const PREDICADO = /\.(?:filter|some|every)\(/;

const LITERAL = /^-?\d+$/;
const IDENTIFICADOR = /^[A-Za-z_$][\w$]*$/;
const MARCA = /(?:^|\s)([A-Z][A-Z0-9]{1,4}(?:-[A-Z0-9]+)?):\s/g;
const DIGITOS = /\d[\d._]*/g;

/** El cierre de la cadena que arranca en `k`, o `k` si ahí no abre ninguna. */
function cadena(linea: string, k: number): number {
  const q = linea[k];
  if (q !== '"' && q !== "'" && q !== '`') return k;
  let m = k + 1;
  while (m < linea.length && linea[m] !== q) m += linea[m] === '\\' ? 2 : 1;
  return m;
}

/** El índice del `//` que abre el comentario de renglón, saltándose las cadenas: `'/// <summary>'` no abre uno. */
function apertura(linea: string): number {
  for (let k = 0; k < linea.length - 1;) {
    const q = cadena(linea, k);
    if (q > k) { k = q + 1; continue; }
    if (linea[k] === '/' && linea[k + 1] === '/') return k;
    k++;
  }
  return -1;
}

/** Las cotas de cada recorte del renglón, partidas por comas de nivel cero y sin tragar las comas de las cadenas. */
export function cotas(linea: string): string[][] {
  const out: string[][] = [];
  for (let s = linea.indexOf(CORTAR); s >= 0; s = linea.indexOf(CORTAR, s + 1)) {
    let j = s + CORTAR.length, prof = 0, trozo = '', args: string[] = [];
    for (; j < linea.length;) {
      const q = cadena(linea, j);
      if (q > j) { trozo += linea.slice(j, q + 1); j = q + 1; continue; }
      const c = linea[j];
      if ('([{'.includes(c)) prof++;
      else if (')]}'.includes(c)) { if (prof === 0) { out.push(args.concat(trozo)); args = []; break; } prof--; }
      else if (c === ',' && prof === 0) { args = args.concat(trozo); trozo = ''; j++; continue; }
      trozo += c;
      j++;
    }
  }
  return out.map((args) => args.map((a) => a.trim()).filter((a) => a !== ''));
}

/** Todas las búsquedas del renglón caen dentro del predicado que las precede: ninguna es una cota. */
function soloPredicado(linea: string, ancha: boolean): boolean {
  const p = linea.search(PREDICADO);
  if (p < 0) return false;
  const posiciones: number[] = [];
  for (let i = linea.indexOf(BUSCAR); i >= 0; i = linea.indexOf(BUSCAR, i + 1)) posiciones.push(i);
  if (ancha) for (let i = linea.indexOf(ULTIMO); i >= 0; i = linea.indexOf(ULTIMO, i + 1)) posiciones.push(i);
  return posiciones.length > 0 && posiciones.every((i) => i > p);
}

/**
 * Si alguna cota de algún recorte del renglón depende de una búsqueda, que es lo único que puede ensanchar.
 * Dos cosas no lo son: las cotas escritas como números (`slice(42, 68)`, `slice(9, -1)`) y las búsquedas que son
 * el test de un predicado (`filter((c, j, todas) => todas.indexOf(c) === j)`). Las dos contaban como forma desde
 * la FY porque el censor miraba la línea entera y no los argumentos; `rondaDD.test.ts:173` es el caso.
 */
function cotaDeBusqueda(linea: string, ancha: boolean): boolean {
  for (const args of cotas(linea)) {
    if (!args.length || args.every((a) => LITERAL.test(a))) continue;
    if (args.some((a) => a.includes(BUSCAR) || (ancha && a.includes(ULTIMO)))) return true;
    if (soloPredicado(linea, ancha)) continue;
    return true;
  }
  return false;
}

/**
 * Los renglones con el recorte de índice; con `ancha` cuenta también el `lastIndexOf`. Una línea solo cuenta si
 * alguna de sus cotas sale de una búsqueda: la cuenta es de riesgo, no de sintaxis compartida.
 */
export function formas(texto: string, ancha = false): string[] {
  const out: string[] = [];
  for (const l of texto.split('\n')) {
    if (COMENTARIO.test(l) || !l.includes(CORTAR)) continue;
    if (!l.includes(BUSCAR) && !(ancha && l.includes(ULTIMO))) continue;
    if (!cotaDeBusqueda(l, ancha)) continue;
    out.push(l.trim());
  }
  return out;
}

/** Las formas que no llevan guarda en la ventana de arriba ni en el propio renglón: las que pueden ensanchar. */
export function sinGuarda(texto: string, ancha = false, ventana = 4): { n: number; linea: string }[] {
  const filas = texto.split('\n');
  const out: { n: number; linea: string }[] = [];
  filas.forEach((l, i) => {
    if (!formas(l, ancha).length) return;
    if (GUARDA.test(filas.slice(Math.max(0, i - ventana), i + 2).join('\n'))) return;
    out.push({ n: i + 1, linea: l.trim() });
  });
  return out;
}

/** Las crudas cuyo renglón de encima es un marcador que las declara escritas a propósito. */
export function declarada(texto: string, ancha = false): { n: number; marca: string }[] {
  const filas = texto.split('\n');
  return sinGuarda(texto, ancha)
    .map(({ n }) => {
      const arriba = filas[n - 2] ?? '';
      const m = /^\s*\/\/\s*([A-Z][A-Z0-9]{1,4}(?:-[A-Z0-9]+)?)\s*:/.exec(arriba);
      return m && /a propósito/.test(arriba) ? { n, marca: m[1] } : null;
    })
    .filter((x): x is { n: number; marca: string } => x !== null);
}

/**
 * El censor de la cota que no está escrita en el renglón. La GC aprendió a leer los argumentos del recorte y con
 * eso cerró el bando de las **25** líneas en **20** archivos, pero dejó fuera lo que midió como ciego:
 * `const inicio = t.indexOf(ancla)` dos renglones más arriba y `t.slice(inicio, fin)` abajo. La búsqueda y el recorte no comparten renglón, así que ninguna regla
 * de sintaxis los ve juntos. `cotasVariables` lista los renglones cuya cota es una variable nacida de una búsqueda
 * en las `ventana` líneas de encima, con los nombres en juego; `sinGuardaVariables` deja las que además no tienen
 * guarda cerca, que son las que pueden ensanchar. La ventana es **8** y no **4** porque la definición y su guarda no
 * tienen por qué pegarse: `rondaEJ.test.ts:82` declara el ancla tres renglones antes de usarla.
 */
export function cotasVariables(texto: string, ventana = 8): { n: number; nombres: string[]; deBusqueda: string[] }[] {
  const filas = texto.split('\n');
  const out: { n: number; nombres: string[]; deBusqueda: string[] }[] = [];
  filas.forEach((l, i) => {
    if (COMENTARIO.test(l) || !l.includes(CORTAR)) return;
    const cs = cotas(l);
    if (!cs.length) return;
    const nombres = [...new Set(cs.flat().filter((a) => IDENTIFICADOR.test(a)))];
    if (!nombres.length) return;
    const arriba = filas.slice(Math.max(0, i - ventana), i);
    const deBusqueda = nombres.filter((v) => arriba.some((w) => new RegExp(`\\b${v}\\b\\s*=[^;]*index\\s*Of\\(`).test(w)));
    if (!deBusqueda.length) return;
    out.push({ n: i + 1, nombres, deBusqueda });
  });
  return out;
}

/** Las cotas variables cuyo `-1` no se cae solo: sin guarda en la ventana de arriba ni en el propio renglón. */
export function sinGuardaVariables(texto: string, ventana = 8): { n: number; linea: string; nombres: string[] }[] {
  const filas = texto.split('\n');
  return cotasVariables(texto, ventana)
    .filter(({ n }) => !GUARDA.test(filas.slice(Math.max(0, n - 1 - ventana), n + 1).join('\n')))
    .map(({ n, nombres }) => ({ n, nombres, linea: filas[n - 1].trim() }));
}

/**
 * El censor del comentario que acompaña a una aguja. La casa ancla cantidades en la prosa del marcador
 * (`// GB: suben la validación de 2.175.766 a 2.184.557`) y ninguna prueba lee esa prosa: la ronda GB encontró a
 * mano que el número final de un marcador había envejecido mientras el `toBe` de al lado seguía verde. Aquí solo
 * se mira el **último** marcador del renglón —los anteriores cuentan historia de rondas, y una misma línea puede
 * llevar varios, con o sin sus barras— y solo cantidades de seis cifras o más, que son los bytes de un archivo o
 * de un documento: lo que una aguja afirma. Por debajo de eso un número de comentario es un delta o un conteo de
 * renglones y la gramática no lo separa del valor afirmado, así que el censor lo deja en paz en vez de inventar.
 * `ecos` lista lo que cada renglón afirma en su prosa; `ecoRoto`, lo que afirma y ya no dice su código.
 */
export function ecos(texto: string): { n: number; citado: number; codigo: number[]; roto: boolean }[] {
  const num = (s: string) => s.replace(/[._]/g, '').replace(/^0+(?=\d)/, '');
  const out: { n: number; citado: number; codigo: number[]; roto: boolean }[] = [];
  texto.split('\n').forEach((l, i) => {
    if (COMENTARIO.test(l)) return;
    const k = apertura(l);
    if (k < 0) return;
    const comentario = l.slice(k);
    const marca = [...comentario.matchAll(MARCA)].pop();
    if (!marca) return;
    const pesos = [...comentario.slice((marca.index ?? 0) + marca[0].length).matchAll(DIGITOS)].map((m) => num(m[0])).filter((d) => d.length >= 6);
    if (!pesos.length) return;
    const cod = [...new Set([...l.slice(0, k).matchAll(/\d[\d_]*/g)].map((m) => num(m[0])))].map(Number);
    const citado = Number(pesos[pesos.length - 1]);
    out.push({ n: i + 1, citado, codigo: cod, roto: !cod.includes(citado) });
  });
  return out;
}

/** Los renglones cuyo último marcador afirma un peso que el propio renglón ya no tiene. */
export function ecoRoto(texto: string): { n: number; citado: number; codigo: number[] }[] {
  return ecos(texto).filter((e) => e.roto).map(({ n, citado, codigo }) => ({ n, citado, codigo }));
}

/**
 * Las dos formas en que una prueba puede citar un archivo: relativo a su carpeta o relativo a la raíz.
 * Devuelve candidatas sin mirar el disco, todas colgando del repo; quien llama descarta las que no existan.
 * `base` tiene que venir absoluto: si llega relativo, `resolve` lo ancla al directorio de trabajo y el censo
 * cambia de tamaño según desde dónde se corra vitest. Una cita que se sale de la raíz (`../index.html`) no
 * gana candidata: fuera del repo hay archivos que existen y no son lo que la prueba quería leer.
 */
export function candidatasDe(ruta: string, base: string, raiz: string): string[] {
  const prefijo = raiz.replace(/\\/g, '/').replace(/\/+$/, '') + '/';
  const dentro = (r: string) => {
    const p = r.replace(/\\/g, '/');
    return p.startsWith(prefijo) ? p.slice(prefijo.length) : null;
  };
  return [dentro(resolve(base, ruta)), dentro(resolve(raiz, ruta))].filter((r): r is string => r !== null);
}
