import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { indice as indiceDe } from './agujas';

/**
 * Ronda II: la criba deja de cotear una lista que se mantenía a mano.
 *
 * **Qué faltaba.** `scripts/check-web-parity.mjs` tenía veinte renglones con los nombres de los archivos cuyo
 * `_:` hay que comparar con la schema de TDLib. La lista era correcta el día que se escribió y quedó incompleta
 * el día que se añadió el módulo siguiente: trece archivos del gateway escribían peticiones sin que nadie las
 * cotejara —**79** de las **798** llamadas del árbol—, y un verbo inventado allí habría salido verde del portón,
 * del despliegue y de la ficha. La criba ya no pregunta por la lista: barre `apps/api/src`, y lo que hable con
 * Telegram sin estar registrado corta el portón.
 *
 * **La mitad que no existía.** Cotear campos contra `export type X = {…}` no prueba que la orden sea una orden:
 * `{ _: 'chatPermissions' }` es un nombre válido de la schema y a la vez un método que Telegram no conoce, porque
 * los tipos y los verbos comparten apellido. Desde esta ronda el contenido de un `invoke(...)` se compara con la
 * unión `$Function` del `d.ts` —**1.076** verbos—, que es lo único que separa las dos cosas. Y el tipo cuyo cuerpo
 * no se puede recortar ya no se calla: era el camino por el que una llamada pasaba sin que nadie le mirara los
 * campos.
 */

const raiz = resolve(import.meta.dirname, '../../..');
const texto = (ruta: string) => readFileSync(resolve(raiz, ruta), 'utf8').replace(/\r\n/g, '\n');
const veces = (fuente: string, aguja: string) => fuente.split(aguja).length - 1;
/** La misma forma de contar que la criba: `_:` admite ir pegado a la comilla. */
const llamadasDe = (fuente: string) => (fuente.match(/_:\s*'/g) ?? []).length;
const criba = texto('scripts/check-web-parity.mjs');
const schema = texto('apps/api/node_modules/@prebuilt-tdlib/types/tdlib-types.d.ts');

/** Los trece módulos que la lista de la criba no veía, con las llamadas `_:` que escribían. */
const CIEGOS: [string, number][] = [
  ['apps/api/src/telegram/tdlib.ts', 44],
  ['apps/api/src/telegram/web-stories.ts', 13],
  ['apps/api/src/telegram/web-phone.ts', 4],
  ['apps/api/src/telegram/web-stars.ts', 4],
  ['apps/api/src/telegram/web-album.ts', 3],
  ['apps/api/src/telegram/web-builtapps.ts', 2],
  ['apps/api/src/telegram/web-paid.ts', 2],
  ['apps/api/src/telegram/web-thread.ts', 2],
  ['apps/api/src/telegram/web-cache.ts', 1],
  ['apps/api/src/telegram/web-contacts.ts', 1],
  ['apps/api/src/telegram/web-joinrequests.ts', 1],
  ['apps/api/src/telegram/web-quote.ts', 1],
  ['apps/api/src/telegram/web-service.ts', 1],
];
/** La lista tal y como la dejó la ronda HH: veintiséis nombres, quince de ellos sin una sola llamada. */
const ANTES = [
  'apps/api/src/telegram/web-account-safety.ts', 'apps/api/src/telegram/web-botapi.ts', 'apps/api/src/telegram/web-bots.ts',
  'apps/api/src/telegram/web-business.ts', 'apps/api/src/telegram/web-calllog.ts', 'apps/api/src/telegram/web-catalog.ts',
  'apps/api/src/telegram/web-documents.ts', 'apps/api/src/telegram/web-downloads.ts', 'apps/api/src/telegram/web-extras.ts',
  'apps/api/src/telegram/web-feed.ts', 'apps/api/src/telegram/web-gifts.ts', 'apps/api/src/telegram/web-images.ts',
  'apps/api/src/telegram/web-invites.ts', 'apps/api/src/telegram/web-keyboard.ts', 'apps/api/src/telegram/web-links.ts',
  'apps/api/src/telegram/web-members.ts', 'apps/api/src/telegram/web-operations.ts', 'apps/api/src/telegram/web-premium.ts',
  'apps/api/src/telegram/web-report.ts', 'apps/api/src/telegram/web-safety.ts', 'apps/api/src/telegram/web-settings.ts',
  'apps/api/src/telegram/web-sponsor.ts', 'apps/api/src/telegram/web-store.ts', 'apps/api/src/telegram/web-text.ts',
  'apps/api/src/telegram/web-unsent.ts', 'apps/api/src/telegram/web-uploads.ts',
];

/** El mismo barrido que hace la criba, escrito por su cuenta para que las cifras no se copien la una a la otra. */
function barrido(dir: string, into: string[] = []): string[] {
  for (const entrada of readdirSync(resolve(raiz, dir), { withFileTypes: true })) {
    const ruta = `${dir}/${entrada.name}`;
    if (entrada.isDirectory()) barrido(ruta, into);
    else if (/\.ts$/.test(entrada.name) && !entrada.name.includes('.test.') && /_:\s*'/.test(texto(ruta))) into.push(ruta);
  }
  return into.sort();
}
const llaman = barrido('apps/api/src');
const lista = [...criba.slice(indiceDe(criba, 'const auditados = ['), indiceDe(criba, '];', indiceDe(criba, 'const auditados = ['), 'cierre')).matchAll(/"([^"]+)"/g)].map(match => match[1]);
const webs = lista.filter(ruta => /\/web-/.test(ruta)).map(ruta => ruta.split('/').pop()!);

/** El cuerpo de un tipo de la schema, medido por llaves y no por un recorte fijo de renglones. */
function camposDe(nombre: string): string[] | null {
  const cabecera = new RegExp(`export type ${nombre}\\$Input = \\{`).exec(schema) ?? new RegExp(`export type ${nombre} = \\{`).exec(schema);
  if (!cabecera) return null;
  let desde = cabecera.index + cabecera[0].length - 1, profundidad = 0;
  for (let i = desde; i < schema.length; i++) {
    if (schema[i] === '{') profundidad++;
    else if (schema[i] === '}') { profundidad--; if (!profundidad) return [...schema.slice(desde, i).matchAll(/^\s*(?:readonly\s+)?([a-z_]+)\??:/gm)].map(match => match[1]); }
  }
  return null;
}
/** La llave que abraza el `_:` de una petición, buscada hacia atrás con las mismas cuentas. */
function literal(al: string, desde: number): string {
  let profundidad = 0;
  for (let i = desde; i >= 0; i--) {
    if (al[i] === '}') profundidad++;
    else if (al[i] === '{') { profundidad--; if (profundidad < 0) {
      let dentro = 0;
      for (let j = i; j < al.length; j++) {
        if (al[j] === '{') dentro++;
        else if (al[j] === '}') { dentro--; if (!dentro) return al.slice(i, j + 1); }
      }
      return al.slice(i);
    } }
  }
  return '';
}

/** Las llaves de un nodo, contadas por profundidad: `text` de un `formattedText` anidado no es campo de `sendMessage`. */
function claves(nodo: string): string[] {
  const salida: string[] = [];
  let profundidad = 0, i = 0, antes = '{';
  while (i < nodo.length) {
    const letra = nodo[i];
    if (letra === '"' || letra === "'" || letra === '`') {
      const comilla = letra;
      let j = i + 1;
      while (j < nodo.length && nodo[j] !== comilla) j += nodo[j] === '\\' ? 2 : 1;
      // Una clave entrecomillada solo cuenta en la posición de clave: tras `{` o tras `,` del primer nivel.
      const clave = profundidad === 1 && (antes === '{' || antes === ',') ? /^['"]([A-Za-z_]\w*)['"]\s*:/.exec(nodo.slice(i, j + 2)) : null;
      if (clave) salida.push(clave[1]);
      antes = clave ? ':' : 'v';
      i = j + 1;
      continue;
    }
    if (letra === '{' || letra === '[' || letra === '(') { profundidad++; antes = letra; i++; continue; }
    if (letra === '}' || letra === ']' || letra === ')') { profundidad--; antes = letra; i++; continue; }
    if (profundidad === 1 && /[A-Za-z_]/.test(letra) && (antes === '{' || antes === ',')) {
      // Un identificador seguido de `:` dentro de una expresión (`listo ? true : falso`) no está en posición de
      // clave: lo que decide es lo que tiene delante, no lo que tiene detrás.
      const clave = /^[A-Za-z_]\w*(?=\s*:)/.exec(nodo.slice(i));
      if (clave) { salida.push(clave[0]); i += clave[0].length; antes = ':'; continue; }
    }
    if (!/\s/.test(letra)) antes = letra;
    i++;
  }
  return salida;
}
/** Cada petición del gateway, con las claves que le escribió al lado de su `_:`. */
const peticiones = (() => {
  const pares: [string, string, string[]][] = [];
  for (const ruta of lista) {
    const cuerpo = texto(ruta);
    for (const match of cuerpo.matchAll(/_:\s*'([A-Za-z0-9]+)'/g)) pares.push([ruta, match[1], claves(literal(cuerpo, match.index))]);
  }
  return pares;
})();

describe('ronda II · la lista del cotejo', () => {
  it('la criba barre el árbol y registra lo que habla con Telegram', () => {
    expect(criba).toContain('const llamantes = []');
    expect(criba).toContain("})('apps/api/src');");
    expect(criba).toContain('Módulo TDLib fuera de la lista del cotejo');
    expect(criba).toContain('const auditados = [');
  });

  it('los trece módulos ciegos están registrados y cuentan lo que contaban', () => {
    for (const [ruta, llamadas] of CIEGOS) {
      expect(lista, `${ruta} sigue fuera de la lista`).toContain(ruta);
      expect(llamadasDe(texto(ruta)), `${ruta} ya no escribe ${llamadas} llamadas`).toBe(llamadas);
    }
    expect(lista.length, 'la lista de la criba').toBe(43); // FH registró su espejo de álbumes y la FN el de los alcances. FP: la FP registra `web-backgrounds.ts`, el espejo de `AccountBackgrounds.java`.
  });

  it('el orden alfabético que exigen las rondas DD, DE y DF se conserva', () => {
    expect(lista, 'la lista no va en el orden de `Array.sort()`').toEqual([...lista].sort());
    expect(webs, 'los módulos `web-*` no van en orden').toEqual([...webs].sort());
    expect(webs.indexOf('web-feed.ts')).toBe(webs.indexOf('web-extras.ts') + 1);
  });

  it('la guarda muerde: con la lista de HH, la criba nombra exactamente los trece', () => {
    const hubieran = llaman.filter(ruta => !ANTES.includes(ruta)).sort();
    expect(hubieran).toEqual([...CIEGOS.map(([ruta]) => ruta), 'apps/api/src/telegram/web-boosts.ts', 'apps/api/src/telegram/web-albums.ts', 'apps/api/src/telegram/web-scopes.ts', 'apps/api/src/telegram/web-backgrounds.ts'].sort()); // V, FH, FN y FP sumaron sus espejos a los trece que registró II.
    expect(hubieran.length).toBe(17); // FP: el espejo de los fondos es el decimoséptimo archivo ciego que la lista ya no deja fuera.
  });

  it('el renglón que cita rpc.test.ts no se movió', () => {
    expect(criba.split('\n')[10]).toContain("const arms = [...rpc.matchAll(");
  });
});

describe('ronda II · los números que la criba ahora ve', () => {
  it('el árbol completa lo que la lista prometía', () => {
    expect(llaman.length, 'archivos del gateway con llamadas TDLib').toBe(28); // La FN registra `web-scopes.ts`, que escribe diez y deja cuatro en el puente. FP: la FP estrena `web-backgrounds.ts` con sus cuatro llamadas.
    expect(llaman.reduce((total, ruta) => total + llamadasDe(texto(ruta)), 0), 'llamadas `_:` del árbol').toBe(829); // la FK sube el `getSupergroup` de la guarda del foro. La FN sube el cotejo con los tres alcances y los sonidos. La FO sube el cotejo con las dos lecturas nuevas del estado emoji, su segunda `getCustomEmojiStickers` y los dos tipos que traen. FP: la FP suma las seis llamadas del espejo y del brazo y resta la del chat.
    for (const ruta of llaman) expect(lista, `${ruta} no está en la lista`).toContain(ruta);
  });

  it('$Function son los verbos, y son mil setenta y seis', () => {
    const renglones = schema.split('\n');
    const cabecera = renglones.findIndex(renglon => renglon.startsWith('  export type $Function ='));
    const verbos = new Set<string>();
    for (let i = cabecera + 1; i < renglones.length && /^\s*\|/.test(renglones[i]); i++) verbos.add(renglones[i].trim().slice(1).trim());
    expect(cabecera).toBeGreaterThan(-1);
    expect(verbos.size).toBe(1_076);
    expect(verbos.has('getChatMember')).toBe(true);
    expect(verbos.has('chatPermissions')).toBe(false);
  });

  it('las 283 órdenes de primer nivel son verbos de TDLib', () => {
    const escritas = new Set<string>();
    for (const ruta of lista) for (const match of texto(ruta).matchAll(/\b[\w$.]*\.?invoke\s*(?:<[^(]*)?\(\s*\{\s*_: '([A-Za-z0-9]+)'/g)) escritas.add(match[1]);
    const renglones = schema.split('\n');
    const cabecera = renglones.findIndex(renglon => renglon.startsWith('  export type $Function ='));
    const verbos = new Set<string>();
    for (let i = cabecera + 1; i < renglones.length && /^\s*\|/.test(renglones[i]); i++) verbos.add(renglones[i].trim().slice(1).trim());
    expect(escritas.size).toBe(283); // La FN aporta `getSavedNotificationSounds`, que el gateway no escribía. La FO sube el cotejo con las dos lecturas nuevas del estado emoji, su segunda `getCustomEmojiStickers` y los dos tipos que traen.
    expect([...escritas].filter(nombre => !verbos.has(nombre))).toEqual([]);
    expect(criba).toContain('Orden TDLib inexistente');
  });

  it('un tipo que existe no es una orden: las dos mitades no cotean lo mismo', () => {
    expect(schema).toContain('export type chatPermissions = {');
    expect(veces(texto('apps/api/src/telegram/web-members.ts'), "'chatPermissions'"), 'el tipo se escribe en el gateway').toBeGreaterThanOrEqual(2);
  });
});

describe('ronda II · el cotejo de campos, medido por su cuenta', () => {
  it('los 460 tipos existen y ninguno se lee por encima de su cuerpo', () => { // FP: la FP aporta cinco tipos y saca uno.
    const nombres = new Set<string>();
    for (const ruta of lista) for (const match of texto(ruta).matchAll(/_:\s*'([A-Za-z0-9]+)'/g)) nombres.add(match[1]);
    expect(nombres.size).toBe(462); // Los cuatro nuevos son los dos alcances que faltaban, `scopeNotificationSettings` y la lista de sonidos. La FO sube el cotejo con las dos lecturas nuevas del estado emoji, su segunda `getCustomEmojiStickers` y los dos tipos que traen. FP: los cinco nuevos son el relleno, su degradado, su tipo, el fondo remoto y la orden de la cuenta; sale la del chat.
    const sinCuerpo = [...nombres].filter(nombre => camposDe(nombre) === null).sort();
    expect(sinCuerpo, 'tipos cuyo cuerpo no se recorta: el cotejo de campos no se haría').toEqual([]);
    expect(criba).toContain('Tipo TDLib sin cuerpo en la schema');
  });

  it('ninguna propiedad escrita fuera de la schema en los trece módulos nuevos', () => {
    const rotos: string[] = [];
    for (const [ruta, nombre, escritas] of peticiones) {
      const campos = camposDe(nombre);
      if (!campos) continue;
      for (const clave of escritas) if (!campos.includes(clave)) rotos.push(`${ruta.split('/').pop()}:${nombre}.${clave}`);
    }
    expect(rotos, 'campos que TDLib no conoce').toEqual([]);
  });

  it('el escaneo mira de verdad: ve el campo del nodo y no el del anidado', () => {
    const ven = (nombre: string, clave: string) => peticiones.some(([ruta, tipo, escritas]) => tipo === nombre && escritas.includes(clave) && ruta.endsWith('tdlib.ts'));
    expect(ven('getChat', 'chat_id'), '`getChat` sin `chat_id` a la vista').toBe(true);
    const mensaje = peticiones.find(([, nombre]) => nombre === 'sendMessage');
    expect(mensaje, 'el gateway no escribe `sendMessage`').toBeTruthy();
    expect(mensaje![2], 'las claves del anidado se contaron como del padre').not.toContain('text');
  });
});

describe('ronda II · lo que quedó escrito', () => {
  const validacion = texto('docs/validation.md');
  const capas = texto('docs/web-tdlib.md');
  const plan = texto('docs/superpowers/plans/2026-11-25-web-parity.md');
  const ronda = validacion.slice(indiceDe(validacion, '### Ronda II web'), indiceDe(validacion, '### Despliegue de la ronda II', 0, 'cierre'));
  const viaje = validacion.slice(indiceDe(validacion, '### Despliegue de la ronda II'), indiceDe(validacion, '### Despliegue de la ronda HH', 0, 'cierre'));

  it('la ronda está escrita donde se lee', () => {
    expect(veces(validacion, '### Ronda II web ·'), 'la ficha de la ronda').toBe(1);
    expect(veces(validacion, '### Despliegue de la ronda II ·'), 'la ficha del viaje').toBe(1);
    expect(validacion).toContain('### Ronda II web · la criba mira todo el gateway · 28 de noviembre de 2026');
    expect(validacion.indexOf('### Ronda HH web')).toBeLessThan(validacion.indexOf('### Ronda II web'));
    expect(validacion.indexOf('### Ronda II web')).toBeLessThan(validacion.indexOf('### Despliegue de la ronda II'));
    expect(validacion.indexOf('### Despliegue de la ronda II')).toBeLessThan(validacion.indexOf('### Despliegue de la ronda HH'));
    expect(capas).toContain('la criba barre el árbol (ronda II)');
    expect(capas).toContain('Antes de II, el bloque más reciente');
    expect(plan).toContain('## Ampliación hasta la ronda VIII');
    expect(plan).toContain('EZ, FA, FB, FC, FD, FE, FF, GG, HH, II, III, IV, V, VI) añadieron bloques enteros');
  });

  it('la ficha de la ronda dice qué se cotejaba y qué se coteará', () => {
    for (const aguja of ['**79** llamadas', '**13** archivos', '**798**', '**447** tipos', '**1.076** verbos', '$Function', '`scripts/check-web-parity.mjs`']) {
      expect(ronda, `la ficha olvidó ${aguja}`).toContain(aguja);
    }
    expect(ronda).toContain('Nada contra una cuenta real');
    expect(ronda).toContain('0 violaciones');
  });

  it('la ficha del viaje declara que el gateway no cambió', () => {
    expect(viaje).toContain('{"files":67,"differences":[]}');
    expect(viaje).toContain('nada que subir');
    expect(viaje).toContain('"methods":354');
    expect(viaje).toContain('RPC=354, navegador=26, sesión=2, host-null=5, invocados-literales=325, pendientes=13, nombrados-sin-brazo=14');
    expect(viaje).toContain('Nada contra una cuenta real');
  });
});

describe('ronda II · la pantalla y el gateway no se tocan', () => {
  it('II escribe sobre el portón: ningún archivo desplegado cambió de renglón', () => {
    expect(texto('apps/api/src/telegram/web-operations.ts').split('\n').length - 1).toBe(5_523); // II congeló 5.181; FJ añade la lista de temas del foro al final del archivo. La FK añade `forumChat` al final. La FL, las dos proyecciones de Premium. La FM, las cuatro del regalo. La FO baja los dos brazos del estado emoji y de la comunidad por debajo de `giftCodeCreator`: 82 renglones y 5.260 bytes. FP: la FP escribe sus cuatro renglones nuevos por debajo de `communityStatsDto`. FQ: el canje pregunta dentro de la ficha y su brazo baja dieciocho renglones nuevos (1.696 bytes) por debajo de la última aguja citada.
    // II no borró nada del portón, pero III escribió veintitrés renglones de aviso de grupo encima, así que la
    // medida que conserva su sentido es el piso: el archivo no perdió ni un renglón de los que II dejó.
    expect(texto('apps/api/src/telegram/tdlib.ts').split('\n').length - 1).toBeGreaterThanOrEqual(2_362);
    expect(texto('apps/api/src/telegram/rpc.ts').split('\n').length - 1).toBe(535);
    expect(texto('apps/mobile-ui/src/App.tsx').split('\n').length - 1).toBe(1_618);
  });
});
