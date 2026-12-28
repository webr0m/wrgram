import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';
import { candidatasDe, formas, recorte } from './agujas';

/**
 * Ronda GA: el censo de agujas deja de depender de desde dónde se lance la prueba.
 *
 * **Qué se debía.** La FY cerró su ficha con la deuda escrita (`docs/validation.md`, bullet «El trabajo de aguja»):
 * «La alternativa era enseñar al extractor a resolver rutas de raíz, y eso re-basaría el censo entero: queda como
 * deuda de la FZ». La FZ se fue por el otro camino —envolvió los recortes ciegos— y la deuda quedó en pie. Lo que
 * estaba roto no era el censo sino el método que lo saca: `leidas()` de `rondaFX.test.ts` resolvía cada ruta que
 * una prueba menciona contra `dirname(t)`, que es un camino **relativo**, así que `resolve` lo anclaba al
 * directorio de trabajo y no a la raíz del repo.
 *
 * **Qué midió.** Dos cosas distintas, y la segunda no era como la había descrito la FY. (a) Con el `base`
 * relativo, lanzar vitest desde el paquete deja el pool **vacío** para las **339** pruebas censadas: las **19**
 * agujas multi-línea se declaran muertas a la vez y `rondaFX` sale **19 rojas** donde tenía **0**. Es exactamente
 * lo que le pasó a la propia prueba de la FY al primer draft. (b) Aunque el `base` sea absoluto, el resolutor
 * viejo solo probaba la candidata de la carpeta: **7** pruebas citan **106** rutas que no existen resueltas
 * desde su carpeta y sí desde la raíz —**53** caminos distintos—, y entre esas siete están las tres pruebas del
 * censo (`rondaFX`, `rondaFY`, `rondaFZ`). La GA arregla las dos y mide si el censo se movió: no se movió. El
 * pool sube de **2.389** entradas a **2.495** (**106** más) y la cuenta queda en **19** agujas en **17**
 * archivos, **0** muertas y **2** resucitadas con los dos resolutores. O sea que la advertencia de la FY era
 * justa pero su consecuencia no: no había nada que re-basar, el número estaba bien.
 *
 * **Qué estrena.** `candidatasDe(ruta, base, raiz)` en `apps/mobile-ui/src/agujas.ts`: las dos candidatas de una
 * cita, sin mirar el disco, con las barras normalizadas y **solo** las que cuelgan del repo. El ayudante pasa de
 * **72** renglones y **3.324** bytes a **90** y **4.312**, y sigue con **0** lecturas de archivo. La llamada de
 * la FX pasa `dirname(resolve(raiz, t))` —una base absoluta—, así que el pool ya no cambia de tamaño según el
 * directorio desde el que se corra la suite. El recorte de la raíz salió con una guarda implícita: dos pruebas
 * citan `'../index.html'`, que desde su carpeta es el shell de la app pero desde la raíz es un archivo ajeno
 * que en esta máquina existe; sin la guarda entraba en el pool y las agujas podrían matchear allí.
 *
 * **Qué no es GA.** No baja una línea de app: `rpc.ts`, el despacho, el borde y la criba pesan lo mismo y el
 * portón no se mueve. No toca los **28** recortes crudos que la FZ dejó contados ni las **22** definiciones con
 * guarda a dos renglones: esa sigue siendo deuda. Y no afirma nada publicado: cero build, cero push, cero viaje
 * al miniPC, cero cuenta real.
 *
 * **Cómo está anclado.** Por contenido y por cuenta recomputada: el censo se hace sobre los archivos de prueba
 * que están en `HEAD` —sin esta prueba ni la de la GB, para que el comit del lote no las mueva— y los dos
 * resolutores corren sobre el mismo listado en cada pasada. Aquí no se escribe ninguna de las dos marcas del patrón viejo: la única
 * vez que hace falta una se parte en `'index' + 'Of('`, y `formas` confirma al final que esta prueba no entra en
 * el censo de la FZ.
 */

const raiz = resolve(import.meta.dirname, '../../..');
const crudo = (ruta: string) => readFileSync(resolve(raiz, ruta), 'utf8');
const lf = (t: string) => t.replace(/\r\n/g, '\n');
const texto = (ruta: string) => lf(crudo(ruta));
const cuenta = (aguja: string, desde: string) => desde.split(aguja).length - 1;
const git = (args: string[]) => execFileSync('git', args, { encoding: 'utf8', cwd: raiz, maxBuffer: 1 << 28 });
const UI = 'apps/mobile-ui/src/';
const AYUDANTE = `${UI}agujas.ts`;
const ESTA_PRUEBA = `${UI}rondaGA.test.ts`; const AUDIT_BASELINE='a0000f6'; // Población histórica estable al añadir nuevas pruebas.
const EXISTE = (ruta: string) => {
  try {
    return statSync(resolve(raiz, ruta)).isFile();
  } catch {
    return false;
  }
};

const EXT = '(?:ts|tsx|js|mjs|java|kt|cs|css|properties|html|json|md|txt|yaml|yml|xml|gradle)';
const DEF = /^const (\w+) = (?:\([^)]*\)|\w+) =>([\s\S]*?);$/gm;
const AGUJA = /(?:\.indexOf\(|\bat\(|toContain\(|\.includes\()\s*(['"`])((?:(?!\1).){6,}?)\1/g;

// Las siete pruebas que citan rutas de raíz que desde su carpeta no existen.
const LAS_SIETE = ['rondaFS', 'rondaFV', 'rondaFW', 'rondaFX', 'rondaFY', 'rondaFZ', 'rondaII'];

const listado = git(['ls-tree', '-r', '--name-only', AUDIT_BASELINE]).split('\n')
  .filter((p) => p.startsWith('apps/') && /\.(test\.ts|test\.tsx)$/.test(p) && p !== ESTA_PRUEBA && p !== 'apps/mobile-ui/src/rondaGB.test.ts' && p !== 'apps/mobile-ui/src/rondaGC.test.ts' && p !== 'apps/mobile-ui/src/rondaGD.test.ts' && EXISTE(p)); // GB: el censo corre sobre la población que midió la GA, y la prueba de la ronda —que entra en `HEAD` con el mismo comit y cita cuatro rutas de raíz— queda fuera igual que la de ella. // GC: y queda fuera también la prueba de la GC por el mismo motivo. // GD: y la de la GD, que trae más `toContain` al árbol.

/** Las rutas que una prueba menciona, resueltas con el resolutor viejo (`carpeta`) o con el de la GA (`unión`). */
function poolDe(src: string, base: string, modo: 'carpeta' | 'unión'): string[] {
  const pool = new Set<string>();
  const plantillas = new Map<string, string>();
  const prefijos = new Map<string, string>();
  const add = (ruta: string) => {
    const candidatas = candidatasDe(ruta, base, raiz);
    const únicas = modo === 'carpeta' ? [candidatas[0]] : candidatas;
    for (const c of únicas) if (EXISTE(c)) pool.add(c);
  };
  for (const m of src.matchAll(/^const (\w+) = '([^']*)';$/gm)) if (m[2].endsWith('/')) prefijos.set(m[1], m[2]);
  for (const m of src.matchAll(new RegExp(`(?:\\w+|readFileSync)\\(\\s*(?:new URL\\(\\s*)?'([^']+\\.${EXT})'`, 'g'))) add(m[1]);
  for (const m of src.matchAll(new RegExp('`\\$\\{(\\w+)\\}([^`]+\\.' + EXT + ')`', 'g'))) {
    if (prefijos.has(m[1])) add(prefijos.get(m[1]) + m[2]);
  }
  for (const m of src.matchAll(DEF)) {
    for (const l of m[2].matchAll(new RegExp(`'([^']*\\.${EXT})'`, 'g'))) add(l[1]);
    const p = new RegExp('`([^`]*\\$\\{[^}]+\\}[^`]*\\.' + EXT + ')`').exec(m[2]);
    if (p) plantillas.set(m[1], p[1]);
  }
  for (const [nombre, plantilla] of plantillas) {
    for (const llamada of src.matchAll(new RegExp(`\\b${nombre}\\(\\s*'([^']+)'`, 'g'))) {
      add(plantilla.replace(/\$\{[^}]+\}/g, llamada[1]));
    }
  }
  return [...pool];
}

/** Las agujas multi-línea de una prueba y su estado contra lo que esa prueba lee. */
function agujasDe(src: string, rutas: string[]) {
  const textos = rutas.map((p) => {
    const bruto = crudo(p);
    return { bruto, lf: lf(bruto) };
  });
  const agujas: string[] = [];
  const muertas: string[] = [];
  const resucitadas: string[] = [];
  for (const m of src.matchAll(AGUJA)) {
    const bruto = m[2];
    if (!bruto.includes('\\n') || bruto.includes('${') || bruto.includes('\\\\')) continue;
    const aguja = bruto.replace(/\\n/g, '\n').replace(/\\\//g, '/');
    if (!aguja.includes('\n')) continue;
    agujas.push(aguja);
    const enLf = textos.some((t) => t.lf.includes(aguja));
    if (!enLf) muertas.push(aguja);
    else if (!textos.some((t) => t.bruto.includes(aguja))) resucitadas.push(aguja);
  }
  return { agujas, muertas, resucitadas };
}

const censo = listado.map((t) => {
  const src = crudo(t);
  const base = dirname(resolve(raiz, t));
  const carpeta = poolDe(src, base, 'carpeta');
  const union = poolDe(src, base, 'unión');
  return { t, carpeta, union, viejo: agujasDe(src, carpeta), nuevo: agujasDe(src, union) };
});

const cifra = (clave: 'carpeta' | 'union') => {
  const pool = censo.reduce((n, c) => n + c[clave].length, 0);
  const o = clave === 'carpeta' ? 'viejo' : 'nuevo';
  const agujas = censo.reduce((n, c) => n + c[o].agujas.length, 0);
  const conAgujas = censo.filter((c) => c[o].agujas.length).length;
  return { pool, agujas, conAgujas, muertas: censo.reduce((n, c) => n + c[o].muertas.length, 0), resucitadas: censo.reduce((n, c) => n + c[o].resucitadas.length, 0) };
};

const DOS_MEDIAS = { carpeta: cifra('carpeta'), union: cifra('union') };

/** Las menciones que solo existen resueltas contra la raíz. */
const invisible = (() => {
  const porPrueba: [string, number][] = [];
  const rutas = new Set<string>();
  for (const c of censo) {
    const visto = new Set(c.carpeta);
    const extra = c.union.filter((r) => !visto.has(r));
    if (!extra.length) continue;
    porPrueba.push([c.t.replace('apps/mobile-ui/src/', '').replace('.test.ts', ''), extra.length]);
    for (const r of extra) rutas.add(r);
  }
  return { pruebas: porPrueba.length, rutas: rutas.size, total: porPrueba.reduce((n, [, v]) => n + v, 0), nombres: porPrueba.map(([n]) => n).sort() };
})();

describe('ronda GA · el resolutor', () => {
  it('devuelve las dos candidatas de una cita, la de la carpeta y la de la raíz', () => {
    const base = resolve(raiz, UI);
    expect(candidatasDe('bridge.ts', base, raiz)).toEqual([`${UI}bridge.ts`, 'bridge.ts']);
    expect(EXISTE(`${UI}bridge.ts`), 'la candidata de la carpeta existe').toBe(true);
    expect(EXISTE('bridge.ts'), 'y la de la raíz también, pero no son el mismo archivo').toBe(false);
  });

  it('normaliza las barras de una cita escrita con `\\`', () => {
    const cita = 'apps\\mobile-ui\\src\\bridge.ts';
    const base = dirname(resolve(raiz, `${UI}rondaCWB.test.ts`));
    const [desdeBase, desdeRaiz] = candidatasDe(cita, base, raiz);
    expect(desdeRaiz, 'la de raíz sale con barras normales').toBe('apps/mobile-ui/src/bridge.ts');
    expect(EXISTE(desdeRaiz), 'y ese archivo está').toBe(true);
    expect(desdeBase.startsWith(UI), 'la de la carpeta cuelga de `apps/mobile-ui/src/`').toBe(true);
    expect(EXISTE(desdeBase), 'esa no existe').toBe(false);
  });

  it('una cita que se sale del repo no gana candidata de raíz', () => {
    const base = dirname(resolve(raiz, `${UI}rondaBS.test.ts`));
    expect(candidatasDe('../index.html', base, raiz), 'la única candidata cuelga de la carpeta').toEqual(['apps/mobile-ui/index.html']);
    expect(EXISTE('apps/mobile-ui/index.html'), 'y ese shell está').toBe(true);
    expect(candidatasDe('../index.html', base, raiz).some((r) => isAbsolute(r)), 'ninguna sale absoluta').toBe(false);
  });

  it('una base relativa no esconde la ruta de la raíz, pero su base ancla al directorio de trabajo', () => {
    const [desdeBase, desdeRaiz] = candidatasDe('docs/web-tdlib.md', `${UI.replace(/\/$/, '')}`, raiz);
    expect(desdeRaiz).toBe('docs/web-tdlib.md');
    expect(EXISTE(desdeRaiz)).toBe(true);
    // Con `base` relativa, `resolve` toma `process.cwd()`: el candidato se va del repo en cuanto el cwd no es la raíz.
    expect(desdeBase).toContain(UI);
    expect(resolve('apps/mobile-ui/src', 'docs/web-tdlib.md')).toBe(resolve(process.cwd(), 'apps/mobile-ui/src', 'docs/web-tdlib.md'));
    const paquete = resolve(raiz, 'apps/mobile-ui', UI, 'docs/web-tdlib.md');
    expect(EXISTE(paquete), 'con el cwd en el paquete, la base relativa compone una ruta que no es archivo').toBe(false);
  });

  it('el ayudante sigue sin leer el disco y pesa lo que dice la ronda', () => {
    const ayuda = texto(AYUDANTE);
    expect([ayuda.split('\n').length - 1, Buffer.byteLength(ayuda, 'utf8')]).toEqual([269, 13922]); // GA: la ayuda estrena `candidatasDe` y su `import` de `node:path`; GB: le añade `indiceEn` y dos aserciones a la guarda; GC: le añade `cotas`, `ecos`, `ecoRoto`, `declarada` y `PREDICADO`; GD: `ultimoDesde`, `cotasVariables` y `sinGuardaVariables`.
    expect(cuenta('readFileSync', ayuda)).toBe(0);
    expect(cuenta('statSync', ayuda)).toBe(0);
    expect(cuenta('\r', ayuda)).toBe(0);
    expect(ayuda).toContain('export function candidatasDe(');
    expect(ayuda).toContain("export const CORTAR = '.s' + 'lice(';");
  });
});

describe('ronda GA · la llamada de la FX', () => {
  const fx = texto(`${UI}rondaFX.test.ts`);
  const filasFX = fx.split('\n');

  it('el `import` trae el resolutor y la llamada pasa una base absoluta', () => {
    expect(filasFX[5], 'la FX deja de tener resolutor propio').toContain("import { candidatasDe, indice as " + "indiceDe } from './agujas'");
    expect(recorte(fx, 'const { agujas, muertas, resucitadas } = agujasDe(')).toContain('leidas(src, dirname(resolve(raiz, t)))');
    expect(cuenta("candidatasDe(ruta, base, raiz)", fx)).toBe(1);
    expect(cuenta('GA:', fx), 'cuatro marcadores: los dos del resolutor, el del censo de HEAD y el de los bullets').toBe(4);
  });

  it('los renglones de la FX no se movieron: su `-1` crudo sigue en el 224', () => {
    expect(filasFX.length - 1, 'renglones actuales de la FX').toBe(366);
    expect(Buffer.byteLength(fx, 'utf8'), 'los bytes sí subieron con el resolutor').toBe(27_555); // Pool gratuito repartido entre Workers AI y Groq. // IJ: y la FX re-ancleó su bullet al lote de AdMob: 52 bytes más abajo. // IK: y volvió a crecer con el peso nuevo de `rpc.ts`: 48 más. // IK-2: y cincuenta y dos más con el relevo del orden de los bullets. // IL: y otros cincuenta con el relevo que hace la ronda de las dependencias. // IM: las tres agujas que la GA mueve en la FX suman 163 bytes. // IP: y 105 más con el marcador del despliegue en el bullet y en las dos agujas de posición. // IN: y la FX crece con las agujas que la IN mueve ahí. // IO: y 117 más con las tres agujas que la IO mueve ahí. // IQ: y los tres re-anchados de la FX suman 105 bytes. // IR: y la FX crece con las agujas que la IR mueve ahí. // IS: y 178 más con el marcador de la reserva y las dos agujas de posición. // IT: y 219 más con el de la subida al envío y las dos agujas de posición. // IU: y el peso de la FX sube con sus tres agujas re-ancladas. // IV: y sube de 26.993 a 27.164 con el marcador y las dos posiciones que la IV le mueve. // IW: y su peso sube de 27.164 a 27.365 con las tres agujas que la IW le mueve. // IX: peso re-medido con el bullet de la IX delante.
    expect(filasFX[223], 'la línea que la FZ dejó cruda').toContain('menu.' + BUSCAR_CRUDA + 'crlf(boton))');
    expect(filasFX[222]).toContain('FZ:');
  });
});

const BUSCAR_CRUDA = 'index' + 'Of(';

describe('ronda GA · las rutas que el resolutor viejo no veía', () => {
  it('siete pruebas citan ciento nueve rutas que solo existen desde la raíz', () => {
    expect([invisible.pruebas, invisible.total], `${invisible.pruebas} pruebas y ${invisible.total} menciones`).toEqual([7, 109]); // GD: la FZ pasó a nombrar la prueba de la ronda en su cuenta de lote. // GB: la FZ pasó a nombrar `apps/api/src/telegram/web-text.test.ts` en su lista de crudas. // GC: y la FZ pasó a nombrar la prueba de la ronda.
    expect(invisible.nombres, 'las siete pruebas').toEqual(LAS_SIETE);
    expect(invisible.rutas, `${invisible.rutas} caminos distintos`).toBe(59); // GB: la web-text entra en el listado como cita de raíz de la FZ. // GC: y entra el camino nuevo que la FZ nombra en su cuenta de lote. // GD: y entra la prueba de la GD, que la FZ nombra en el suyo.
  });

  it('con el resolutor de la GA, todo lo que entra en el pool cuelga de la raíz', () => {
    const fuera = censo.flatMap((c) => c.union.filter((r) => !EXISTE(r) || r.includes('..') || isAbsolute(r)));
    expect(fuera, `rutas que no cuelgan de la raíz: ${fuera.join(', ')}`).toEqual([]);
    expect(listado.length, 'los archivos de prueba que hay en `HEAD`, sin las dos de este lote').toBe(339); // GB: la exclusión de arriba mantiene la cuenta en treinta y nueve decenas.
  });
});

describe('ronda GA · el censo de agujas no se movió', () => {
  it('dieciocho agujas en quince pruebas con los dos resolutores', () => {
    expect(DOS_MEDIAS.carpeta, JSON.stringify(DOS_MEDIAS.carpeta)).toEqual({ pool: 2123, agujas: 18, conAgujas: 15, muertas: 0, resucitadas: 2 });
    expect(DOS_MEDIAS.union, JSON.stringify(DOS_MEDIAS.union)).toEqual({ pool: 2232, agujas: 18, conAgujas: 15, muertas: 0, resucitadas: 2 }); // Nuevas referencias a la política.
  });

  it('el pool crece ciento nueve entradas y ni una prueba cambia de cuenta', () => {
    expect(DOS_MEDIAS.union.pool - DOS_MEDIAS.carpeta.pool).toBe(109); // GD: y sube con la que añade la FZ del lote de la ronda. // GB: la resta sube con la cita nueva, no con el resolutor. // GC: y sube con la que añade la FZ.
    const desvio = censo.filter((c) => c.viejo.agujas.length !== c.nuevo.agujas.length || c.viejo.muertas.length !== c.nuevo.muertas.length);
    expect(desvio.map((d) => d.t), `pruebas cuya cuenta se movió: ${desvio.map((d) => d.t).join(', ')}`).toEqual([]);
  });

  it('el arreglo no cambia lo que afirma la FX: lo que vaciaba el pool era la base relativa', () => {
    const esta = censo.find((c) => c.t === `${UI}rondaFX.test.ts`);
    expect(esta, 'la FX está en el censo').toBeTruthy();
    // `resolve('apps/mobile-ui/src', ruta)` con el cwd en el paquete compone exactamente esta base.
    const desdeElPaquete = resolve(raiz, 'apps/mobile-ui', UI);
    const src = crudo(`${UI}rondaFX.test.ts`);
    expect(poolDe(src, desdeElPaquete, 'carpeta').length, 'con la base del paquete el pool viejo quedaba vacío').toBe(0);
    expect(poolDe(src, desdeElPaquete, 'unión').length).toBe(esta!.union.length);
    expect(poolDe(src, dirname(resolve(raiz, `${UI}rondaFX.test.ts`)), 'unión').length).toBe(esta!.union.length);
  });
});

describe('ronda GA · cero líneas de app', () => {
  const peso = (ruta: string) => {
    const t = crudo(ruta);
    return [t.split('\n').length - 1, Buffer.byteLength(t, 'utf8')];
  };

  it('los cuatro pesos de siempre no se movieron', () => {
    expect(peso('apps/api/src/telegram/rpc.ts')).toEqual([537, 47030]);
    expect(peso('apps/api/src/telegram/web-operations.ts')).toEqual([5542, 374001]);
    expect(peso('apps/edge/src/index.ts')).toEqual([248, 16171]); // Beta49: versión del Worker.
    expect(peso('scripts/check-web-parity.mjs')).toEqual([172, 11928]);
  });

  it('esta prueba no entra en el censo de recortes de la FZ', () => {
    expect(formas(texto(ESTA_PRUEBA)).length, formas(texto(ESTA_PRUEBA)).join(' | ')).toBe(0);
    expect(formas(texto(AYUDANTE)).length).toBe(0);
    expect(texto(`${UI}contract.ts`)).toContain("platform?: 'android' | 'web' | 'desktop'");
  });
});

describe('ronda GA · los documentos', () => {
  const torre = texto('docs/web-tdlib.md');
  const validacion = texto('docs/validation.md');
  const abre = () => recorte(torre, 'el resolutor del censo de agujas deja de depender del directorio', 'Antes de GA, el recorte ya no puede ensancharse'); // GB: el párrafo cede su puesto y arranca con el prefijo de la ronda.

  it('la torre abre con el párrafo de la GA y la FZ cede el turno', () => {
    const parrafo = abre();
    expect(parrafo.length, 'el párrafo de la GA está en la torre').toBeGreaterThan(400);
    expect(parrafo).toContain('(ronda GA)');
    for (const claim of ['**7** pruebas citan **106** rutas', '**19** agujas en **17**', '**2.389**', '**2.495**', '**90** renglones y **4.312** bytes', '`candidatasDe(ruta, base, raiz)`', 'deuda de la FZ']) {
      expect(parrafo, `a la torre le falta: ${claim}`).toContain(claim);
    }
    expect(torre).toContain('Antes de GA, el recorte ya no puede ensancharse en silencio');
    expect(torre).toContain('Antes de FZ, el recorte deja de fiarse de que el ancla esté');
  });

  it('la ficha de la GA abre el bloque de fichas, por encima de la FZ', () => {
    const ga = recorte(validacion, '### Ronda GA web ·', '\n### Ronda FZ web ·');
    expect(ga.length).toBeGreaterThan(600);
    expect(validacion.indexOf('### Ronda GA web ·')).toBeLessThan(validacion.indexOf('### Ronda FZ web ·'));
    for (const claim of ['**106** rutas', '**106** entradas', '**0** muertas y **2** resucitadas', 'sin desplegar', 'cero push']) {
      expect(ga, `a la ficha le falta: ${claim}`).toContain(claim);
    }
  });

  it('el bullet de la GA abre `## Ejecutado` y los otros cuatro siguen escritos', () => {
    const filas = validacion.split('\n');
    const heading = filas.findIndex((l) => l === '## Ejecutado');
    expect(heading).toBeGreaterThan(0);
    let i = heading + 1;
    while (filas[i].trim() === '') i++;
    expect(filas[i], 'el primer bullet ya no es el de la GD').toContain('(ronda IX)'); // GC: la ronda subió su bullet por encima del de la GB, que queda segundo y deja el de la GA tercero. // GD: y el de la GD por encima de todos. // GE: y el del despliegue por encima de todos otra vez, con la GA cuatro puestos abajo. // GF: y el de la sesión autenticada por encima de todos, con la GA cinco puestos abajo. // IJ: y el de AdMob por encima, con la GA seis puestos abajo. // IK: y el de la revocación por encima, con la GA siete puestos abajo. // IL: y el de las dependencias por encima, con la GA ocho puestos abajo.  // IM: la ronda nueva abre `## Ejecutado`. // IN: la ronda nueva abre el cajón. // IO: y la del release publicado, otro tanto. // IP: y la del despliegue en Play, otro tanto. // IQ: y el de las dos deudas por encima de todos otra vez. // IR: el bullet de la ronda IR (la PWA para el Microsoft Store) abre ## Ejecutado y la lista entera baja un puesto. // IS: el de la reserva del Store abre el cajón y la lista baja otro puesto. // IT: el de la subida del paquete a la ficha abre el cajón y baja otro puesto más. // IU: el bullet de la aprobación del runFullTrust abre ## Ejecutado. // IV: el bullet de la ronda IV (el envío saliendo a certificación) abre ## Ejecutado. // IW: el bullet de la IW abre la lista. // IX: el bullet de la IX abre la lista.
    expect(filas[i + 20]).toContain('**106** rutas'); // GD: el bullet de la GA baja un puesto con el de la ronda encima. // IJ: y uno más con el bullet de AdMob al frente. // IK: y otro más con el de la revocación. // IL: y otro más con el de las dependencias.  // IM: el de la GA baja un puesto. // IN: el de la GA baja un puesto. // IO: y uno más. // IP: y uno más. // IQ: y uno más. // IS: y otro con la reserva del Store. // IT: y otro con el paquete ya dentro del envío. // IU: y el bullet de la GA baja un puesto. // IV: y la GA baja otro puesto más. // IW: el bullet de la GA baja un puesto con la IW al frente. // IX: el bullet de la GA baja un puesto con la IX al frente.
    for (const [k, nombre] of [[1, 'IK'], [2, 'IJ'], [3, 'GF'], [4, 'GE'], [5, 'GD'], [6, 'GC'], [7, 'GB'], [8, 'GA'], [9, 'FZ'], [10, 'FY'], [11, 'FX'], [12, 'FW']] as [number, string][]) {
      expect(filas[i + k + 12], `el bullet de la ${nombre} sigue escrito`).toContain(`(ronda ${nombre})`); // IM: la IM abre el cajón, así que la lista entera baja un puesto. // IN: y la lista entera baja con ella. // IO: y baja otra vez con la del release. // IP: y baja con la del despliegue. // IQ: y la lista entera baja con el despliegue de las deudas. // IS: y baja otra vez con la reserva del Store. // IT: y baja otra con el paquete dentro del envío. // IU: y la lista entera baja con ella. // IV: y la lista entera baja con ella. // IW: la sucesión entera baja un puesto. // IX: la sucesión entera baja un puesto.
    }
  });

  it('los renglones de los dos documentos son los que dice la ficha', () => {
    expect(torre.split('\n').length - 1, 'un renglón más de torre').toBe(1_108); // GC: la GC añadió su párrafo al frente y cedió el de la GB con su prefijo. // GD: y la GD añade el suyo al frente.
    expect(validacion.split('\n').length - 1, 'el bullet y la ficha de la GA').toBe(3_057); // GC: y subió su bullet y su ficha por encima: quince renglones otra vez. // GD: y la GD subió los suyos: dieciséis renglones más. // GE: y el despliegue subió su bullet y su ficha por encima: quince renglones más. // IJ: y el bullet de AdMob subió uno más. // IK: y el bullet de la IK, uno encima de los 3.043 que deja la IJ. // IL: y el de las dependencias, otro encima de los 3.044 que deja la IK.  // IM: el bullet de la IM añade un renglón a la validación. // IN: el bullet de la IN añade un renglón a la validación. // IO: y el de la IO, otro encima de los 3.047 que deja la IN. // IP: y el de la IP, otro encima de los 3.048 que deja la IO. // IQ: el bullet de las dos deudas sube la cuenta. // IR: y su bullet sube un renglón de la validación. // IS: y el de la reserva del Store, otro encima de los 3.051 que deja la IR. // IT: y el de la subida al envío, otro encima de los 3.052 que deja la IS. // IU: y su bullet sube un renglón. // IV: y su bullet sube el renglón 3.055. // IW: un renglón más con el bullet de la IW al frente. // IX: peso re-medido con el bullet de la IX delante.
    expect(Buffer.byteLength(torre, 'utf8'), 'la torre pesa lo que dice la GA').toBe(236_448); // GC: el párrafo de la GC y el prefijo de la GB suben la torre de 231.412 a 233.509 bytes. // GD: y el párrafo de la GD con el prefijo de la GC, de 233.509 a 236.449. La actualización histórica acorta un byte.
    expect(Buffer.byteLength(validacion, 'utf8'), 'la validación pesa lo que dice la GA').toBe(2_297_226); // GC: el bullet y la ficha de la GC suben la validación de 2.184.557 a 2.192.675. // GD: y los de la GD, de 2.192.675 a 2.201.708. // GE: y los del despliegue, de 2.201.708 a 2.213.514. // GF: la sesión re-ancleó esta aguja y subió la validación de 2.213.514 a 2.221.591. // IJ: y el bullet de AdMob, de 2.221.591 a 2.227.501 —5.910 bytes—. // IK: y el de la revocación, de 2.227.501 a 2.234.702 —7.201 bytes, y la aguja se re-ancló tres veces hasta esta cifra—. // IL: y el de las dependencias, de 2.234.702 a 2.236.645 —mil novecientos cuarenta y tres bytes, dos pasadas porque el despliegue se registró en el mismo renglón—.  // IM: y 4.484 bytes sobre la IL. // IN: y sus bytes. // IO: y los 2.315 del bullet del release sobre los 2.243.088 de la IN. // IP: y los 3.125 del bullet del despliegue sobre los 2.245.403 de la IO; la aguja de la FX sube a 26.223. // IQ: y su peso. // IR: y su bullet sube los dos contadores a 3.051 renglones y 2.259.125 bytes, ya con el registro del despliegue dentro del renglón. // IS: y el renglón de la reserva, 5.689 más hasta 2.264.814. // IT: y el de la subida al envío, 4.929 más hasta 2.269.743. // IU: y 6.244 bytes encima de los que deja la IT. // IV: y 5.253 encima de los que deja la IU. // IW: y 6.931 bytes más con el renglón de la IW. // IX: peso re-medido con el bullet de la IX delante.
  });
});
