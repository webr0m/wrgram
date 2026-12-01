/**
 * Agujas de recorte para las pruebas de ronda.
 *
 * Una prueba que lee un archivo y recorta entre dos anclas se fía de que las anclas estén. Cuando el
 * texto se mueve, `indexOf` devuelve `-1` y el recorte se ensancha en silencio: `x.slice(-1, y)` es
 * todo el archivo menos el último carácter, así que `toContain` sigue verde mirando otra cosa. Eso es
 * lo que pasó en `rondaBY.test.ts:299` (descubierto por la ronda FX) y lo que la ronda FY encontró en
 * `rondaBL.test.ts:258`, donde el cierre pedido era `];` y `bridge.ts` cierra su lista con ` ]);`.
 *
 * `recorte`, `indice` y `ultimo` convierten el ancla que falta en un error que dice cuál falta.
 */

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

/** Las tres marcas del patrón, partidas: escritas enteras, cualquier prueba que las leyera se contaría a sí misma. */
export const CORTAR = '.s' + 'lice(';
export const BUSCAR = 'index' + 'Of(';
export const ULTIMO = '.last' + 'IndexOf(';
export const COMENTARIO = /^\s*(?:\/\/|\*|\/\*)/;
export const GUARDA = /(?:<\s*0|>=\s*0|!==?\s*-1|===\s*-1|throw|assert)/;

/** Los renglones con el recorte de índice; con `ancha` cuenta también el `lastIndexOf`. */
export function formas(texto: string, ancha = false): string[] {
  const out: string[] = [];
  for (const l of texto.split('\n')) {
    if (COMENTARIO.test(l) || !l.includes(CORTAR)) continue;
    if (!l.includes(BUSCAR) && !(ancha && l.includes(ULTIMO))) continue;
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
