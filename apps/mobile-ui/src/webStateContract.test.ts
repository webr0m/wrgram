import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const contract = readFileSync(fileURLToPath(new URL('./contract.ts', import.meta.url)), 'utf8');
const state = readFileSync(fileURLToPath(new URL('../../../packages/telegram/src/web-state.ts', import.meta.url)), 'utf8');
const puerto = readFileSync(fileURLToPath(new URL('./httpPort.ts', import.meta.url)), 'utf8');

/** Comentarios tachados, no borrados: una cita `NativeSnapshot.java:22` dentro de un bloque `/** *\/` es prosa,
 *  pero el recorrido por caracteres la leía como la clave `java:` y el contrato se quejaba de un campo inexistente. */
const sinComentarios = (source: string): string =>
  source
    .replace(/\/\*[\s\S]*?\*\//g, bloque => bloque.replace(/[^\s]/g, ' '))
    .replace(/^\s*\/\/.*$/gm, linea => linea.replace(/[^\s]/g, ' '));

/** Claves de nivel cero de **todas** las apariciones de `interface X`, respetando los objetos anidados y las
 *  declaraciones que ocupan una sola línea (el `State` gordo de `contract.ts:210` es una). */
function topLevelKeys(name: string, source: string): string[] {
  const keys: string[] = [];
  const texto = sinComentarios(source);
  for (const match of texto.matchAll(new RegExp(`interface ${name} \\{`, 'g'))) {
    let index = (match.index ?? 0) + match[0].length;
    let depth = 1;
    while (index < texto.length) {
      const char = texto[index];
      if (char === '{' || char === '[' || char === '(') { depth++; index++; continue; }
      if (char === '}' || char === ']' || char === ')') {
        depth--; index++;
        if (depth === 0) break;
        continue;
      }
      if (depth > 1) { index++; continue; }
      const ident = /^([a-zA-Z_$][\w$]*)\??[:(]/.exec(texto.slice(index));
      if (ident) { keys.push(ident[1]); index += ident[0].length; continue; }
      index++;
    }
  }
  return [...new Set(keys)];
}

describe('contrato del cliente web con la interfaz', () => {
  it('no emite ninguna clave que State no declare', () => {
    const declared = new Set(topLevelKeys('State', contract));
    // FR: los dos huecos de fondo salen sueltos del fotograma de `stateSnapshot` y `contract.ts:210` los declara
    // dentro de `appearance`. Se admiten solo mientras el transporte los pliegue: la lista no es de buena fe, se
    // lee del recorte que `httpPort.ts` hace sobre el frame antes de pasárselo al puente.
    const plegadas = new Set([...puerto.matchAll(/const \{ (\w+): \w+, \.\.\.\w+ \} = frame/g)].map(match => match[1]));
    for (const key of topLevelKeys('WebState', state)) {
      if (plegadas.has(key)) {
        expect(puerto, `${key} viaja plegada pero el puerto no la mete en el aspecto`).toContain('appearance: { ...(puesto');
        continue;
      }
      expect(declared.has(key), `State no declara ${key}`).toBe(true);
    }
  });
  it('no emite ninguna clave de fila que Chat no declare', () => {
    const declared = new Set(topLevelKeys('Chat', contract));
    for (const key of topLevelKeys('WebChat', state)) expect(declared.has(key), `Chat no declara ${key}`).toBe(true);
  });
  it('no emite ninguna clave de mensaje que Message no declare', () => {
    const declared = new Set(topLevelKeys('Message', contract));
    for (const key of topLevelKeys('WebMessage', state)) expect(declared.has(key), `Message no declara ${key}`).toBe(true);
  });
});
