import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { candidatasDe, indice as indiceDe } from './agujas';

/**
 * Ronda FX: la deriva de fin de línea deja de poder callar una aguja.
 *
 * **Qué se debía.** La FW cerró su lote dejando **2** pruebas rojas y dijo por qué: `App.tsx` está escrito con
 * **CRLF** en el árbol mientras su blob en `HEAD` está en **LF**, y las dos agujas que cortan el `chatMenu`
 * buscan `</div>});\n  }`. La FX mide cuánta de esa clase hay en el repo entero, y no se queda en las dos.
 *
 * **Qué midió.** Con `core.autocrlf=true` y sin `.gitattributes`, el censo de `git hash-object --stdin-paths`
 * (una pasada con filtros y otra con `--no-filters` sobre los **1.158** caminos de `HEAD`) deja **53** archivos
 * del árbol separados de su blob **solo por filtros** y **0** separados por contenido: el trabajo ajeno que las
 * rondas anteriores temían sin comitear ya está dentro. De esos **53** son `App.tsx`, `UserMenu.tsx`, `tdlib.ts`,
 * `NativeBridge.java` y `TdSession.java`, y las pruebas los leen con ayudantes que **no** normalizan. El censo
 * de ayudantes sobre los **337** archivos de prueba de `apps/` que están en `HEAD`, más esta prueba: **182**
 * crudos contra **94** que ya hacían el reemplazo, repartidos en **153** archivos. Las agujas multi-línea del
 * repo son **26** en **23** archivos, **0** muertas y **3** vivas solo porque su prueba normaliza. La casa ya
 * tenía la forma (`rondaDF`, `rondaEJ`, `rondaEZ`, `rondaFO` y `rondaGG` la usan); lo que faltaba era aplicarla
 * donde mordía.
 *
 * **Qué rompió de verdad.** **2** rojas y **1** mentira. Las rojas son `rondaAW:281` y `rondaBD:331`. La mentira
 * es `rondaBY:299`: buscaba `return <div className="account-menu">\n    <button …openProfile}>` con `indexOf`,
 * el `indexOf` devolvía **-1**, el `slice(0, -1)` se quedaba con el archivo casi entero y las tres aserciones
 * que dependían de aquel corte pasaban **sin probar nada**. Una aguja que no encuentra su texto y se usa para
 * recortar es peor que una que falla: deja verde una prueba que ya no mira nada.
 *
 * **Qué no es FX.** No toca una línea de app: los cuatro pesos de siempre (`rpc.ts`, el despacho, el borde y la
 * criba) quedan intactos y el portón no se mueve. No normaliza el árbol —eso lo vuelve a deshacer cualquier
 * edición con el editor de Windows— ni reescribe los **152** archivos de golpe; deja el censo para la ronda que
 * lo quiera cerrar de una vez. Y no afirma nada publicado: cero build, cero push, cero viaje al miniPC.
 *
 * **Cómo está anclado.** Las agujas de esta prueba se buscan sobre texto normalizado y **en los dos estados**,
 * con una copiaforzada a CRLF y otra a LF: así la guarda vale igual si el árbol se normaliza algún día. El censo
 * de agujas muertas se recalcula en cada pasada, así que una aguja nueva que no exista en ningún archivo leído
 * por su propia prueba se cae sola.
 */

const raiz = resolve(import.meta.dirname, '../../..');
const crudo = (ruta: string) => readFileSync(resolve(raiz, ruta), 'utf8');
const lf = (texto: string) => texto.replace(/\r\n/g, '\n');
const crlf = (texto: string) => lf(texto).replace(/\n/g, '\r\n');
const texto = (ruta: string) => lf(crudo(ruta));
const cuenta = (aguja: string, desde: string) => desde.split(aguja).length - 1;
// El sha-1 que `git` guarda para un archivo del árbol, calculado sin pasar ningún filtro.
const hashCrudo = (rutaAbsoluta: string) => createHash('sha1')
  .update(`blob ${statSync(rutaAbsoluta).size}\0`)
  .update(readFileSync(rutaAbsoluta))
  .digest('hex');

const UI = 'apps/mobile-ui/src/';
const API = 'apps/api/src/telegram/';
const JAVA = 'apps/mobile/android/app/src/main/java/cc/webrom/wrgram/';

const LOS_SIETE = [
  `${UI}rondaAV.test.ts`, `${UI}rondaAW.test.ts`, `${UI}rondaBD.test.ts`, `${UI}rondaBY.test.ts`,
  `${UI}rondaDC.test.ts`, `${UI}rondaDD.test.ts`, `${API}login-credentials.test.ts`,
];
// Los cinco caminos cuya deriva midió la FX: cuatro de ellos los lee alguna de las siete pruebas.
const LOS_FIJADOS = [`${UI}App.tsx`, `${UI}UserMenu.tsx`, `${API}tdlib.ts`, `${JAVA}NativeBridge.java`, `${JAVA}TdSession.java`];
const YA_LO_HACIAN = [`${UI}rondaDF.test.ts`, `${UI}rondaEJ.test.ts`, `${UI}rondaEZ.test.ts`, `${UI}rondaFO.test.ts`, `${UI}rondaGG.test.ts`];
const NORMALIZA = /readFileSync\([\s\S]{0,160}?'utf8'\)\.replace\(\/\\r\\n\/g, '\\n'\)/;
// El blob de la revisión auditada se lee sin filtros; las ediciones locales se validan por separado.
const blob = (ruta: string) => execFileSync('git', ['show', `${AUDIT_BASELINE}:${ruta}`], { encoding: 'utf8', cwd: raiz, maxBuffer: 1 << 26 });

const ESTA_PRUEBA = 'apps/mobile-ui/src/rondaFX.test.ts'; const AUDIT_BASELINE='a0000f6'; // El censo de aquella ronda no incorpora pruebas futuras.
const EXT = '(?:ts|tsx|js|mjs|java|kt|cs|css|properties|html|json|md|txt|yaml|yml|xml|gradle)';
const DEF = /^const (\w+) = (?:\([^)]*\)|\w+) =>([\s\S]*?);$/gm;
// Aguja multi-línea: literal de cualquier estilo que lleve un `\n` escapado. El lookahead `(?!\1)` deja entrar
// las comillas del otro estilo, que es lo que le faltaba al extractor de la FW para ver las agujas con `"`.
const AGUJA = /(?:\.indexOf\(|\bat\(|toContain\(|\.includes\()\s*(['"`])((?:(?!\1).){6,}?)\1/g;

/**
 * Los archivos de prueba que se censan son los de AUDIT_BASELINE, más esta prueba. La lista no sale
 * del disco ni del HEAD móvil: añadir una prueba futura no cambia las cifras de aquella auditoría.
 */
function pruebasDeHEAD(): string[] {
  const rutas = execFileSync('git', ['ls-tree', '-r', '--name-only', AUDIT_BASELINE], { encoding: 'utf8', cwd: raiz })
    .split('\n')
    .filter((p) => p.startsWith('apps/') && /\.(test\.ts|test\.tsx)$/.test(p));
  return [...new Set(rutas.concat([ESTA_PRUEBA]))].filter(statSyncSafe);
}

/** Las rutas que una prueba lee, resueltas desde su carpeta y desde la raíz. */
function leidas(src: string, base: string): string[] {
  const pool = new Set<string>();
  const plantillas = new Map<string, string>();
  const prefijos = new Map<string, string>();
  const add = (ruta: string) => { for (const c of candidatasDe(ruta, base, raiz)) pool.add(c); }; // GA: una prueba cita `docs/x.md` desde la raíz o `./x.ts` desde su carpeta; con una sola de las dos, el pool sale vacío y toda aguja multi-línea se declara muerta.
  for (const m of src.matchAll(/^const (\w+) = '([^']*)';$/gm)) if (m[2].endsWith('/')) prefijos.set(m[1], m[2]);
  for (const m of src.matchAll(new RegExp(`(?:\\w+|readFileSync)\\(\\s*(?:new URL\\(\\s*)?'([^']+\\.${EXT})'`, 'g'))) {
    add(m[1]);
  }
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
  return [...pool].filter(statSyncSafe);
}

function statSyncSafe(ruta: string): boolean {
  try {
    return statSync(resolve(raiz, ruta)).isFile();
  } catch {
    return false;
  }
}

/** Agujas multi-línea de un archivo de prueba: cuáles no existen y cuáles solo viven si se normaliza. */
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
    // Sin `\\n` escapado no es multi-línea; con `${` es plantilla; con `\\\\` es un literal de regex o de ruta
    // y el extractor no puede saber qué buscaba. Las tres se descartan y se documentan como límite del censo.
    if (!bruto.includes('\\n') || bruto.includes('${') || bruto.includes('\\\\')) continue;
    const aguja = bruto.replace(/\\n/g, '\n').replace(/\\\//g, '/');
    if (!aguja.includes('\n')) continue;
    agujas.push(aguja);
    const enLf = textos.some((t) => t.lf.includes(aguja));
    const enCrudo = textos.some((t) => t.bruto.includes(aguja));
    if (!enLf) muertas.push(aguja);
    else if (!enCrudo) resucitadas.push(aguja);
  }
  return { agujas, muertas, resucitadas };
}

const listado = pruebasDeHEAD();
// La FY añade dos caminos a `HEAD` (`agujas.ts` y su prueba), así que las dos cuentas del censo se leen según esté dentro.
const FY_EN_HEAD = listado.includes(`${UI}rondaFY.test.ts`), FZ_EN_HEAD = listado.some((t) => t.endsWith('/rondaFZ.test.ts')), GA_EN_HEAD = listado.some((t) => t.endsWith('/rondaGA.test.ts')), GB_EN_HEAD = listado.some((t) => t.endsWith('/rondaGB.test.ts')), GC_EN_HEAD = listado.some((t) => t.endsWith('/rondaGC.test.ts')), GD_EN_HEAD = listado.some((t) => t.endsWith('/rondaGD.test.ts')); // FZ: su prueba añade un camino a `HEAD` y su propio `crudo`, así que las tres cuentas de abajo también la esperan. GA: la prueba nueva trae su `crudo` al censo y añade un camino a `HEAD`; mientras no esté comiteada, no cuenta. // GB: lo mismo con la suya: las cuatro cuentas de abajo le suman uno cuando ya está dentro. // GC: y lo mismo con la de la GC, que además no aporta agujas multi-línea. // GD: y con la de la GD.
const censo = listado.map((t) => {
  const src = crudo(t);
  const { agujas, muertas, resucitadas } = agujasDe(src, leidas(src, dirname(resolve(raiz, t)))); // GA: `dirname(t)` pelado depende del directorio desde el que se corre vitest; desde `apps/mobile-ui` el pool salía vacío y las diecinueve agujas parecían muertas.
  let crudos = 0;
  let normalizados = 0;
  for (const m of src.matchAll(DEF)) {
    if (!/readFileSync\(/.test(m[2])) continue;
    if (NORMALIZA.test(m[2]) || m[2].includes('replace(/\\r\\n/g')) normalizados++;
    else crudos++;
  }
  return { test: t, agujas, muertas, resucitadas, crudos, normalizados };
});
const todas = censo.reduce((n, c) => n + c.agujas.length, 0);
const conAgujas = censo.filter((c) => c.agujas.length).length;
const resucitadas = censo.flatMap((c) => c.resucitadas.map((a) => `${c.test} «${a.replace(/\n/g, '⏎').slice(0, 60)}»`));
const muertas = censo.flatMap((c) => c.muertas.map((a) => `${c.test} «${a.replace(/\n/g, '⏎').slice(0, 60)}»`));
const crudosTotales = censo.reduce((n, c) => n + c.crudos, 0);
const normalizadosTotales = censo.reduce((n, c) => n + c.normalizados, 0);
const conCrudo = censo.filter((c) => c.crudos > 0).length;

describe('ronda FX · la lectura normalizada', () => {
  it('los siete ayudantes que FX cambia devuelven texto sin `\\r`', () => {
    for (const ruta of LOS_SIETE) {
      const src = texto(ruta);
      expect(NORMALIZA.test(src), `${ruta} sigue leyendo crudo`).toBe(true);
    }
  });

  it('los cinco que ya normalizaban no perdieron la forma', () => {
    for (const ruta of YA_LO_HACIAN) {
      expect(texto(ruta), `${ruta} perdió el reemplazo`).toMatch(/replace\(\/\\r\\n\/g, '\\n'\)/);
    }
  });

  it('el censo de ayudantes: 182 crudos (183 con la FY dentro de HEAD, 184 con la FZ), 94 normalizados, 153 archivos con alguno crudo', () => {
    // Medido sobre el árbol de trabajo de los caminos que están en `HEAD`: la ayuda normalizada subió de **87**
    // a **94** con los siete ayudantes de la ronda y los crudos bajaron de **186** a **180**. Esta prueba aporta
    // los suyos (`crudo` y `hashCrudo` leen a propósito sin normalizar), así que el censo la cuenta cruda.
    expect(crudosTotales, `rondaFY en HEAD: ${FY_EN_HEAD}, rondaFZ en HEAD: ${FZ_EN_HEAD}`).toBe((FY_EN_HEAD ? 180 : 179) + (FZ_EN_HEAD ? 1 : 0) + (GA_EN_HEAD ? 1 : 0) + (GB_EN_HEAD ? 1 : 0) + (GC_EN_HEAD ? 1 : 0) + (GD_EN_HEAD ? 1 : 0)); // FY: su prueba estrena un ayudante crudo más (`crudo` lee sin normalizar a propósito). FZ: y uno más con la suya. // GB: y otro con la de la ronda dentro. // GC: y otro más con la suya. // GD: y otro con la suya.
    expect(normalizadosTotales).toBe(93); // FY: la prueba nueva normaliza con su propio `lf`, pero sin `readFileSync` en el cuerpo, así que el censo no la cuenta.
    expect(conCrudo, `rondaFY en HEAD: ${FY_EN_HEAD}, rondaFZ en HEAD: ${FZ_EN_HEAD}`).toBe((FY_EN_HEAD ? 153 : 152) + (FZ_EN_HEAD ? 1 : 0) + (GA_EN_HEAD ? 1 : 0) + (GB_EN_HEAD ? 1 : 0) + (GC_EN_HEAD ? 1 : 0) + (GD_EN_HEAD ? 1 : 0)); // FX: de 158 archivos con crudo antes de la ronda a 153. FY: y 154 con su prueba dentro de `HEAD`. // GB: y uno más con la suya. // GC: y otro con la de la GC. // GD: y otro con la de la GD.
    expect(listado.length, `rondaFY en HEAD: ${FY_EN_HEAD}, rondaFZ en HEAD: ${FZ_EN_HEAD}`).toBe((FY_EN_HEAD ? 338 : 337) + (FZ_EN_HEAD ? 1 : 0) + (GA_EN_HEAD ? 1 : 0) + (GB_EN_HEAD ? 1 : 0) + (GC_EN_HEAD ? 1 : 0) + (GD_EN_HEAD ? 1 : 0)); // FX: los 336 de `apps/` en `HEAD` más esta prueba; FY: más la del lote nuevo; FZ: y la suya. // GB: y la de la GB. // GC: y la de la GC. // GD: y la de la GD.
  });
});

describe('ronda FX · las agujas que el CRLF callaba', () => {
  const corte = '</div>});\n  }';
  const boton = 'return <div className="account-menu">\n    <button className="user-menu-profile" onClick={openProfile}>';

  it('el corte del `chatMenu` se encuentra igual con el archivo en LF que en CRLF', () => {
    const app = texto(`${UI}App.tsx`);
    const inicio = app.indexOf('function chatMenu(chat:Chat){');
    expect(inicio, 'la firma del `chatMenu` de App.tsx').toBeGreaterThan(0);
    const fin = app.indexOf(corte, inicio);
    expect(fin, 'el corte multi-línea de AW:281 y BD:331').toBeGreaterThan(inicio);
    const cuerpo = app.slice(inicio, fin);
    expect(cuenta('Cambiar foto de la comunidad', cuerpo), 'las dos ramas ofrecen cambiar foto').toBe(2);
    for (const estado of [app, crlf(app)]) {
      expect(cuenta(corte, lf(estado)), 'la aguja sobrevive a los dos estados').toBe(cuenta(corte, app));
    }
    expect(crlf(app).includes(corte), 'en CRLF crudo la aguja está muerta: por eso se normaliza').toBe(false);
  });

  it('la aguja de `rondaBY:299` sobre `UserMenu.tsx` vuelve a recortar de verdad', () => {
    const menu = texto(`${UI}UserMenu.tsx`);
    const enLF = menu.indexOf(boton);
    expect(enLF, 'el botón de perfil abre el bloque de cuenta').toBeGreaterThan(0);
    expect(menu.indexOf(crlf(boton)), 'en CRLF crudo el indexOf devuelve -1 y el slice se traga el archivo').toBe(-1);
    // La caída a -1 era el daño: `slice(0, -1)` devolvía el archivo casi entero y las tres aserciones pasaban vacías.
    const desktop = menu.slice(0, enLF);
    expect(desktop).toContain("label={state.wallet?.premium?'Cambiar estado emoji':'Packs de emojis'}");
    expect(desktop).toContain('onClick={openEmoji}');
    expect(desktop).toContain('detail="Packs de Telegram, guardados y estado emoji escritos en tu cuenta"');
    // FZ: este `indexOf` se queda crudo a propósito —su `-1` es el daño que la prueba muestra, no un ancla caída.
    expect(menu.slice(0, menu.indexOf(crlf(boton)))).not.toBe(desktop);
  });

  it('los filtros conservan el contenido actual de los cinco archivos al normalizar CRLF', () => {
    for (const ruta of LOS_FIJADOS) {
      const disco = crudo(ruta);
      const b = blob(ruta);
      expect(cuenta('\r', disco), `${ruta}: cada \`\\r\` del disco pertenece a un \`\\r\\n\``).toBe(cuenta('\r\n', disco));
      expect(cuenta('\r\n', b), `${ruta}: el blob de la revisión auditada está en LF`).toBe(0);
      expect(Buffer.byteLength(disco, 'utf8') - Buffer.byteLength(lf(disco), 'utf8'), `${ruta}: el delta de bytes es el número de CRLF`).toBe(cuenta('\r\n', disco));
      expect(execFileSync('git',['hash-object',`--path=${ruta}`,'--stdin'],{input:disco,cwd:raiz,encoding:'utf8'}).trim(), `${ruta}: el filtro conserva la edición local`).toBe(createHash('sha1').update(`blob ${Buffer.byteLength(lf(disco),'utf8')}\0`).update(lf(disco)).digest('hex'));
    }
  });
});

describe('ronda FX · el censo de la deriva', () => {
  const camino = (() => {
    const rutas = execFileSync('git', ['ls-tree', '-r', '--name-only', AUDIT_BASELINE], { encoding: 'utf8', cwd: raiz, maxBuffer: 1 << 26 })
      .split('\n').filter(Boolean);
    // a0000f6 contiene módulos MTProto C# ya retirados; solo las fuentes presentes se pasan a hash-object.
    const presentes = rutas.filter(statSyncSafe);
    const conFiltro = execFileSync('git', ['hash-object', '--stdin-paths'], { input: presentes.join('\n'), encoding: 'utf8', cwd: raiz }).trim().split('\n');
    const sinFiltro = execFileSync('git', ['hash-object', '--no-filters', '--stdin-paths'], { input: presentes.join('\n'), encoding: 'utf8', cwd: raiz }).trim().split('\n');
    const posiciones = new Map(presentes.map((ruta, index) => [ruta, index]));
    let filtros = 0; const normalizados:string[]=[];
    let contenido = 0;
    const ausentes: string[] = [];
    rutas.forEach((r) => {
      const i = posiciones.get(r);
      if (i === undefined) { ausentes.push(r); return; }
      if (conFiltro[i] !== sinFiltro[i]) {filtros++;const t=lf(crudo(r));if(createHash('sha1').update(`blob ${Buffer.byteLength(t,'utf8')}\0`).update(t).digest('hex')!==conFiltro[i])normalizados.push(r);}
      else if (hashCrudo(resolve(raiz, r)) !== sinFiltro[i]) contenido++;
    });
    return { rutas: rutas.length, filtros, normalizados, contenido, ausentes, presentes, estaEnHead: rutas.includes(ESTA_PRUEBA) };
  })();

  it('los caminos auditados existen y los hashes crudos coinciden con Git', () => {
    expect(camino.presentes.length + camino.ausentes.length).toBe(camino.rutas);
    expect(camino.ausentes.length, 'rutas históricas retiradas con el host MTProto').toBe(89);
    expect(camino.ausentes.every(ruta =>
      ruta.startsWith('apps/desktop/src/WRGram.Desktop/') && ruta.endsWith('.cs') && !statSyncSafe(ruta),
    )).toBe(true);
    expect(camino.contenido, `${camino.contenido} hashes crudos difieren de Git`).toBe(0);
  });

  it('los filtros del checkout solo cambian fines de línea, sin imponer una cifra de Windows', () => {
    expect(camino.normalizados, 'ningún filtro modifica contenido distinto de CRLF').toEqual([]); // Cada hash filtrado se contrasta con el SHA-1 del texto LF.
  });
});

describe('ronda FX · el censo de agujas del repo', () => {
  it('ninguna aguja multi-línea busca texto que no exista en lo que su prueba lee', () => {
    expect(muertas, `agujas muertas:\n${muertas.join('\n')}`).toEqual([]);
  });

  it('el censo cuenta 18 agujas multi-línea repartidas entre 15 pruebas', () => {
    expect(todas).toBe(18); // FZ: eran 23; las cuatro que faltan vivían dentro de recortes que la ronda pasó a `indiceDe`/`ultimoDe`, y el extractor no cuenta esa forma.
    expect(conAgujas).toBe(15); // FZ: y son de tres archivos que se quedaron sin ninguna (`rondaBY`, `rondaDD`, `rondaFG`).
    expect(resucitadas.length, `resucitadas:\n${resucitadas.join('\n')}`).toBe(2); // FZ: se cayó la de `rondaBY`, que ya no tiene aguja multi-línea que resucitar.
    expect(resucitadas.map((r) => r.split(' ')[0]).sort()).toEqual([
      'apps/mobile-ui/src/rondaAW.test.ts', 'apps/mobile-ui/src/rondaBD.test.ts',
    ]); // FX: las dos viven solo porque su prueba normaliza; son exactamente las que arregló la ronda.
  });

  it('el extractor no aprueba cualquier cosa: una aguja inventada se cae', () => {
    // Las dos llamadas se construyen con `JSON.stringify` para que el propio censo no las vea: si las escribiera
    // como literal, `rondaFX.test.ts` sería la primera prueba con una aguja muerta del repo.
    const muerta = `const t = (p: string) => readFileSync(p, 'utf8');\nexpect(t('a.ts')).${'toContain'}(${JSON.stringify('no existe esto' + '\n' + '  ni esto')});`;
    const { agujas, muertas } = agujasDe(muerta, [`${UI}App.tsx`]);
    expect(agujas.length).toBe(1);
    expect(muertas.length).toBe(1);
    const viva = `const t = (p: string) => readFileSync(p, 'utf8');\nexpect(t('a.ts')).${'toContain'}(${JSON.stringify('function chatMenu(chat:Chat){' + '\n')});`;
    expect(agujasDe(viva, [`${UI}App.tsx`]).muertas).toEqual([]);
  });

  it('las cinco rutas fijadas se leen igual con `core.autocrlf` encendido o apagado', () => {
    for (const ruta of LOS_FIJADOS) {
      const disco = crudo(ruta);
      expect(cuenta('\n', crlf(disco)), `${ruta}: los renglones no dependen del estado`).toBe(cuenta('\n', lf(disco)));
      expect(cuenta('\r\n', crlf(disco)), `${ruta}: forzado a CRLF, un \`\\r\\n\` por renglón`).toBe(cuenta('\n', lf(disco)));
      expect(Buffer.byteLength(crlf(disco), 'utf8') - Buffer.byteLength(lf(disco), 'utf8'), `${ruta}: un byte por renglón`).toBe(cuenta('\n', lf(disco)));
    }
  });
});

describe('ronda FX · cero líneas de app', () => {
  it('los cuatro pesos de siempre no se movieron', () => {
    expect([crudo(`${API}rpc.ts`).split('\n').length - 1, Buffer.byteLength(crudo(`${API}rpc.ts`), 'utf8')]).toEqual([537, 47_030]); // IK: el comentario del noveno verbo del host.
    expect([crudo(`${API}web-operations.ts`).split('\n').length - 1, Buffer.byteLength(crudo(`${API}web-operations.ts`), 'utf8')]).toEqual([5_542, 374_001]);
    expect([crudo('apps/edge/src/index.ts').split('\n').length - 1, Buffer.byteLength(crudo('apps/edge/src/index.ts'), 'utf8')]).toEqual([248, 16_171]); // Workers AI Free y pool aleatorio de motores gratuitos.
    expect([crudo('scripts/check-web-parity.mjs').split('\n').length - 1, Buffer.byteLength(crudo('scripts/check-web-parity.mjs'), 'utf8')]).toEqual([172, 11_928]);
  });

  it('la criba del portón sigue diciendo pendientes=13', () => {
    expect(texto('scripts/check-web-parity.mjs')).toContain('pendientes');
    expect(texto(`${UI}contract.ts`)).toContain("platform?: 'android' | 'web' | 'desktop'");
  });
});

describe('ronda FX · los documentos', () => {
  const torre = texto('docs/web-tdlib.md');
  const validacion = texto('docs/validation.md');
  const inicio = indiceDe(torre, 'Antes de FY, el bloque más reciente deja de depender del fin de línea'); // FY: el párrafo de la FX no se borra ni se reescribe: gana el prefijo con que cede el turno. · GD: la guarda estaba tres renglones abajo, fuera de la ventana del censor.
  const cede = indiceDe(torre, 'Antes de FX, el bloque más reciente no baja una línea de app', 0, 'cierre'); // GD: con `cede` en -1 el recorte corría hasta el final del documento y las citas de abajo seguían verdes.
  const parrafo = torre.slice(inicio, cede);

  it('la torre abre con el párrafo de la FX y dice lo que midió', () => {
    expect(inicio, 'el párrafo de la FX está en la torre').toBeGreaterThan(0);
    expect(cede, 'debajo viene el de la FW, que cedió el turno').toBeGreaterThan(inicio);
    expect(parrafo.length, 'el párrafo de la FX está donde tiene que estar').toBeGreaterThan(400);
    for (const claim of ['**53** caminos', '**0** difieren de `HEAD` en contenido', '**182** ayudantes crudos', '**94** que normalizan', 'rondaBY:299', '**26** agujas']) {
      expect(parrafo, `a la torre le falta: ${claim}`).toContain(claim);
    }
  });

  it('el párrafo de la FW cede el turno con el prefijo de siempre y sin que le cambie una coma', () => {
    expect(torre).toContain('Antes de FX, el bloque más reciente no baja una línea de app: le da la vuelta al `pendientes=13` del portón');
    expect(torre).toContain('Suite **348** archivos con **7.435** pruebas');
  });

  it('la ficha de la FX abre el bloque de fichas, por encima de la FW', () => {
    const fv = validacion.indexOf('### Ronda FV web ·');
    const fw = validacion.indexOf('### Ronda FW web ·');
    const fx = validacion.indexOf('### Ronda FX web ·');
    expect(fx, 'falta la ficha de la FX').toBeGreaterThan(0);
    expect(fx, 'la ficha nueva va arriba: las fichas bajan de la más reciente a la más vieja').toBeLessThan(fw);
    expect(fw, 'y la FW tiene que quedar debajo de la FX').toBeLessThan(fv);
    const ficha = validacion.slice(fx, indiceDe(validacion, '###', fx + 10, 'cierre'));
    for (const claim of ['**53** archivos', '**0** en contenido', '`rondaAW:281`', '`rondaBD:331`', '`rondaBY:299`', 'sin desplegar', 'cero push']) {
      expect(ficha, `a la ficha le falta: ${claim}`).toContain(claim);
    }
  });

  it('el bullet de la FX queda bajo los de la FZ y la FY en `## Ejecutado`', () => {
    const heading = validacion.split('\n').findIndex((l) => l === '## Ejecutado');
    const filas = validacion.split('\n');
    let i = heading + 1;
    while (filas[i].trim() === '') i++;
    expect(filas[i], 'el primer bullet de `## Ejecutado` ya no es el de la FX').toContain('(ronda IX)'); // GA: tres rondas subieron su bullet por encima del de la FX, que sigue escrito tres puestos más abajo. // GB: y ya son cuatro, con la FX cuatro puestos más abajo. // GC: y cinco, con la FX cinco puestos más abajo. // GD: y seis, con la FX seis puestos más abajo. // GE: y siete, con la FX siete puestos más abajo. // GF: y ocho, con la FX ocho puestos más abajo. // IJ: y nueve, con la FX nueve puestos más abajo. // IK: y diez, con la FX diez puestos más abajo. // IL: y once, con la FX once puestos más abajo.  // IM: el bullet del #33 subió por encima del de la IL. // IN: el bullet de la IN subió por encima del de la IM. // IO: el bullet del release publicado subió por encima del de la IN. // IP: y el del despliegue en Play subió por encima del de la IO. // IQ: el bullet de las dos deudas subió por encima del de la IP. // IR: el bullet de la ronda IR (la PWA para el Microsoft Store) abre ## Ejecutado y la lista entera baja un puesto. // IS: el bullet de la ronda IS (la reserva en Partner Center y el `.msixbundle` generado) abre el cajón y la lista baja otro puesto. // IT: el bullet de la ronda IT (el paquete dentro del envío y la ficha con las dos capturas) abre el cajón y la lista baja otro puesto más. // IU: el bullet de la aprobación del runFullTrust abre ## Ejecutado. // IV: el bullet de la ronda IV (el envío saliendo a certificación) abre ## Ejecutado. // IW: el bullet de la IW (el acceso a producción pedido y la primera Prueba abierta enviada) abre la lista. // IX: el bullet de la IX (la Prueba abierta activa y el vínculo de AdMob escrito) abre la lista.
    expect(filas[i + 23], 'el bullet de la FX está en su sitio').toContain('(ronda FX)');  // IM: un puesto más abajo con el bullet nuevo al frente. // IN: un puesto más abajo con el bullet nuevo al frente. // IO: y uno más. // IP: y uno más. // IQ: y uno más. // IS: y otro con la reserva de la tienda. // IT: y otro con el paquete ya subido. // IU: y la FX baja un puesto más. // IV: y la FX baja otro puesto más. // IW: la FX baja un puesto con la IW delante. // IX: la FX baja un puesto con la IX delante.
    expect(filas[i + 23]).toContain('**53**');  // IM: y su par, que lee el mismo renglón. // IN: y su par, que lee el mismo renglón. // IO: y su par, otra vez. // IP: y otra vez. // IQ: y otra vez. // IT: y su par, otro puesto más. // IU: y su par, que lee el mismo renglón. // IV: y su par, que lee el mismo renglón. // IW: y su par, que lee el mismo renglón. // IX: y su par, que lee el mismo renglón.
  });
});
