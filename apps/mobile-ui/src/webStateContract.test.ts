import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const contract = readFileSync(fileURLToPath(new URL('./contract.ts', import.meta.url)), 'utf8');
const state = readFileSync(fileURLToPath(new URL('../../../packages/telegram/src/web-state.ts', import.meta.url)), 'utf8');

/** Claves de nivel cero de **todas** las apariciones de `interface X`, respetando los objetos anidados y las
 *  declaraciones que ocupan una sola línea (el `State` gordo de `contract.ts:210` es una). */
function topLevelKeys(name: string, source: string): string[] {
  const keys: string[] = [];
  for (const match of source.matchAll(new RegExp(`interface ${name} \\{`, 'g'))) {
    let index = (match.index ?? 0) + match[0].length;
    let depth = 1;
    while (index < source.length) {
      const char = source[index];
      if (char === '{' || char === '[' || char === '(') { depth++; index++; continue; }
      if (char === '}' || char === ']' || char === ')') {
        depth--; index++;
        if (depth === 0) break;
        continue;
      }
      if (depth > 1) { index++; continue; }
      const ident = /^([a-zA-Z_$][\w$]*)\??[:(]/.exec(source.slice(index));
      if (ident) { keys.push(ident[1]); index += ident[0].length; continue; }
      index++;
    }
  }
  return [...new Set(keys)];
}

describe('contrato del cliente web con la interfaz', () => {
  it('no emite ninguna clave que State no declare', () => {
    const declared = new Set(topLevelKeys('State', contract));
    for (const key of topLevelKeys('WebState', state)) expect(declared.has(key), `State no declara ${key}`).toBe(true);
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
