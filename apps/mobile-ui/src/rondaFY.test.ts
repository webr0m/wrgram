import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { indice, recorte } from './agujas';

/**
 * Ronda FY: un ancla que ya no está deja de poder callar una prueba.
 *
 * **Qué se debía.** La FX cerró su lote con una deuda escrita: **16** pruebas leen archivos derivados del repo
 * con lectura cruda y aguja multi-línea, y «hoy pasan, mañana callan». Lo que la FX arregló fue la *lectura*; lo
 * que quedaba era el *recorte*: una prueba que corta con `x.slice(i, x.indexOf(ancla))` se fía de que el ancla
 * esté, y cuando no está `indexOf` devuelve `-1`, el recorte se ensancha en silencio y `toContain` sigue verde
 * mirando otra cosa. La FY cuenta cuántos de esos cortes hay, los pasa a un ayudante que lanza y mide cuáles
 * estaban caídos ya.
 *
 * **Qué midió.** **35** recortes con límite de índice en **12** de las **16** pruebas expuestas, **0** en el
 * código de las cuatro capas. De los **35**, **24** no llevaban ninguna guarda y **exactamente 1** estaba caído
 * hoy: `rondaBL.test.ts:258` pedía `];` para cerrar la lista `USER_DRIVEN` de `bridge.ts`, que la cierra con
 * `]);` —corchete, paréntesis, punto y coma—, así que el corte medía **9.025** bytes en vez de los **2.662** de
 * la región y sus dos aserciones pasaban mirando media interfaz. Los otros **34** estaban vivos: la migra no
 * cambia lo que afirman, cambia lo que pasa el día que dejen de estarlo. El censo de la forma en todo `apps/`
 * deja tras la ronda **191** líneas con el patrón repartidas en **79** archivos de prueba: esa es la deuda.
 *
 * **Qué rompió de verdad.** Tres agujas del censo de la FX: `rondaAB`, `rondaBL` y `rondaDE` tenían cada una su
 * única aguja multi-línea dentro de un `indexOf`, y el extractor de la ronda no cuenta la forma `recorte(...)`.
 * El censo baja de **26** agujas a **23** y de **23** archivos a **20**; `rondaFX.test.ts` queda re-ancleada a
 * favor de la FY, con las dos cuentas de caminos hecha condicional sobre los archivos nuevos del lote.
 *
 * **Qué no es FY.** No baja ni una línea de app: `agujas.ts` es la única ayuda nueva, no la importa ninguna
 * capa del producto y los cuatro pesos de siempre quedan intactos. No mueve el portón ni el paquete: cero build,
 * cero push, cero viaje al miniPC. Y no migra los otros **156** sitios del repo —muchos llevan ya su guarda
 * `if (end < 0) throw` de las rondas viejas—, que quedan contados aquí para la ronda que los cierre de una vez.
 *
 * **Cómo está anclado.** Por contenido y reparto: las doce pruebas nombradas una por una, sus treinta y siete
 * llamadas a los dos ayudantes contadas archivo por archivo, y el censo del resto recalculado en cada pasada.
 * Las dos marcas del censo y la cabecera de la ficha siguiente se arman por pedazos: el censo de agujas de la FX
 * resuelve las rutas que lee una prueba desde la carpeta de esa prueba, y las de aquí son relativas a la raíz, así
 * que su lista de lecturas sale vacía y toda ancla multi-línea escrita entera parecería caída. Pasó al primer draft.
 */

const raiz = resolve(import.meta.dirname, '../../..');
const crudo = (ruta: string) => readFileSync(resolve(raiz, ruta), 'utf8');
const lf = (texto: string) => texto.replace(/\r\n/g, '\n');
const texto = (ruta: string) => lf(crudo(ruta));
const cuenta = (aguja: string, desde: string) => desde.split(aguja).length - 1;
const UI = 'apps/mobile-ui/src/';
const JAVA = 'apps/mobile/android/app/src/main/java/cc/webrom/wrgram/';
const LAS_DOCE = ['gift.test.ts', 'rondaAB.test.ts', 'rondaAX.test.ts', 'rondaAY.test.ts', 'rondaAZ.test.ts', 'rondaBF.test.ts',
  'rondaBG.test.ts', 'rondaBL.test.ts', 'rondaBT.test.ts', 'rondaDA.test.ts', 'rondaDB.test.ts', 'rondaDE.test.ts'].sort();
// Las dos marcas se arman por pedazos: escritas enteras, esta prueba entraría en su propio censo.
const CORTAR = '.s' + 'lice(';
const BUSCAR = 'index' + 'Of';
// El censo mira código: una prosa que cite la forma vieja no es un recorte.
const COMENTARIO = /^\s*(?:\/\/|\*|\/\*)/;
// Lo que cada prueba migró, medido por la ronda al terminar la migra (`recorte(` + `indice(`).
const REPARTO: [string, number][] = [['gift', 3], ['rondaAB', 2], ['rondaAX', 4], ['rondaAY', 1], ['rondaAZ', 3],
  ['rondaBF', 2], ['rondaBG', 3], ['rondaBL', 4], ['rondaBT', 2], ['rondaDA', 9], ['rondaDB', 3], ['rondaDE', 1]];

const marcadas = (src: string) => src.split('\n').filter(l => !COMENTARIO.test(l) && l.includes(CORTAR) && l.includes(BUSCAR + '('));

describe('ronda FY · el ayudante', () => {
  it('corta entre dos anclas, y sin cierre llega hasta el final', () => {
    expect(recorte('abcdef', 'b', 'e')).toBe('bcd');
    expect(recorte('abcdef', 2)).toBe('cdef');
    expect(recorte('abcdef', 'b', 4)).toBe('bcd');
    expect(recorte('abcdef', 'b', 'b')).toBe('');
    expect(indice('abcdef', 'e')).toBe(4);
    expect(indice('abcdef', 'c', 2)).toBe(2);
  });

  it('el ancla que no está se cae diciendo cuál falta', () => {
    expect(() => recorte('abcdef', 'z')).toThrow('el recorte no encuentra su arranque: "z"');
    expect(() => recorte('abcdef', 'b', 'z')).toThrow('el recorte no encuentra su cierre: "z"');
    expect(() => indice('abcdef', 'z')).toThrow('el recorte no encuentra su arranque: "z"');
  });

  it('un `-1` que llega de fuera también falla, y no se traga el archivo', () => {
    expect(() => recorte('abcdef', -1)).toThrow('el recorte pide su arranque en -1');
    expect(() => recorte('abcdef', 1, -1)).toThrow('el recorte pide su cierre en -1');
    expect(() => recorte('abcdef', -1, 2)).toThrow('el recorte pide su arranque en -1');
  });

  it('el mensaje del ancla se corta a setenta caracteres', () => {
    let mensaje = '';
    try {
      recorte('abcdef', 'A'.repeat(80) + 'B');
    } catch (error) {
      mensaje = (error as Error).message;
    }
    expect(mensaje).toContain('A'.repeat(70));
    expect(mensaje).not.toContain('B"');
    expect(cuenta('A', mensaje)).toBe(70);
  });

  it('la ayuda nueva pesa lo que dijo la ronda y no lee ningún archivo', () => {
    const ayuda = texto(`${UI}agujas.ts`);
    expect([ayuda.split('\n').length - 1, Buffer.byteLength(ayuda, 'utf8')]).toEqual([269, 13922]); // GC: la ayuda aprende a leer los argumentos del recorte y el comentario de la aguja; la GB le había añadido `indiceEn`. // GD: y la GD le añade el `lastIndexOf` con arranque y el resolutor de la cota variable.
    expect(ayuda).toContain('export function recorte(');
    expect(ayuda).toContain('export function indice(');
    expect(ayuda).toContain('if (valor < 0) throw new Error');
    expect(cuenta('readFileSync', ayuda)).toBe(0);
    expect(cuenta('\r', ayuda)).toBe(0);
  });

  it('ninguna capa del producto importa el ayudante', () => {
    const usuarios: string[] = [];
    const barrido = (dir: string) => {
      for (const entrada of readdirSync(resolve(raiz, dir), { withFileTypes: true })) {
        if (entrada.name === 'node_modules' || entrada.name === 'dist' || entrada.name.startsWith('.')) continue;
        const ruta = `${dir}/${entrada.name}`;
        if (entrada.isDirectory()) {
          barrido(ruta);
          continue;
        }
        if (!/\.tsx?$/.test(entrada.name) || entrada.name.includes('.test.')) continue;
        if (texto(ruta).includes("from './agujas'")) usuarios.push(ruta);
      }
    };
    barrido('apps');
    expect(usuarios, `el ayudante se cuela en: ${usuarios.join(', ')}`).toEqual([]);
  });
});

describe('ronda FY · la migra de las doce', () => {
  it('cada una de las doce importa el ayudante y ninguna recorta con índice en la misma línea', () => {
    for (const nombre of LAS_DOCE) {
      const src = texto(`${UI}${nombre}`);
      expect(src, `${nombre} no importa de './agujas'`).toContain("from './agujas'");
      expect(marcadas(src), `${nombre}: ${JSON.stringify(marcadas(src)[0]?.trim().slice(0, 90) ?? '')}`).toEqual([]);
    }
  });

  it('las treinta y siete llamadas están donde la ronda las contó', () => {
    const medidas = LAS_DOCE.map((nombre) => {
      const src = texto(`${UI}${nombre}`);
      return [nombre.replace('.test.ts', ''), cuenta('recorte(', src) + cuenta('indice(', src)] as [string, number];
    });
    expect(medidas).toEqual(REPARTO);
    expect(medidas.reduce((n, [, v]) => n + v, 0)).toBe(37);
  });

  it('donde el ancla estaba viva, el recorte da exactamente lo mismo que el corte viejo', () => {
    const puente = crudo(`${JAVA}NativeBridge.java`);
    const regalo = indice(puente, 'private TdApi.Chat giftChat'); // GD: la comparación contra el corte viejo ya no puede hacerla con dos -1 que se compensen.
    const cierre = indice(puente, 'private static boolean hasCaption', 0, 'cierre'); // GD: si falta el cierre, `slice(regalo, -1)` llegaba al final del puente y el `toBe` verde miraba otro pedazo.
    expect(recorte(puente, 'private TdApi.Chat giftChat', 'private static boolean hasCaption')).toBe(puente.slice(regalo, cierre));
    const politica = texto('apps/api/src/telegram/web-invites.ts');
    const desde = indice(politica, 'export const INVITE_PERMISSION = {'); // GD: el `toBe` de abajo compara el ayudante contra el corte viejo, y con las dos cotas en -1 las dos mitades podían fallar parejo.
    const hasta = indice(politica, '};', desde, 'cierre'); // GD: ahora falta una línea, no un archivo entero.
    expect(recorte(politica, 'export const INVITE_PERMISSION = {', '};')).toBe(politica.slice(desde, hasta));
  });
});

describe('ronda FY · el ancla muerta de `rondaBL:258`', () => {
  const puente = crudo(`${UI}bridge.ts`);
  const at = puente.indexOf('const USER_DRIVEN');

  it('el `];` pedido no existe en el archivo, y el `]);` con el que cierra sí', () => {
    expect(at, 'la lista `USER_DRIVEN` de `bridge.ts`').toBeGreaterThan(0);
    expect(puente.indexOf('];', at), 'el ancla que usaba la BL hasta la FY').toBe(-1);
    expect(puente.indexOf(']);', at), 'la lista cierra con corchete, paréntesis y punto y coma').toBeGreaterThan(at);
  });

  it('el `-1` ensanchaba el recorte hasta el final del archivo', () => {
    const ancho = puente.slice(at, -1);
    const cenido = recorte(puente, 'const USER_DRIVEN', ']);');
    expect(ancho.length).toBeGreaterThan(cenido.length);
    expect(cenido.length).toBe(2786); // IJ: la lista de persona suma el anuncio a pantalla completa. IK: y el formulario de revocación, que vive lo mismo.
    // La ceguera exacta: el recorte ancho llegaba hasta el ayudante de plazos, que ya no es la lista.
    expect(ancho).toContain('requestTimeoutMs');
    expect(cenido).not.toContain('requestTimeoutMs');
    expect(cenido.startsWith('const USER_DRIVEN = new Set([')).toBe(true);
    expect(cenido).toContain("'contacts.add'");
    expect(cenido).not.toContain("'contacts.remove'");
  });
});

describe('ronda FY · el censo del resto', () => {
  const censo = (() => {
    let lineas = 0;
    let archivos = 0;
    let app = 0;
    let appArchivos = 0;
    const barrido = (dir: string) => {
      for (const entrada of readdirSync(resolve(raiz, dir), { withFileTypes: true })) {
        if (entrada.name === 'node_modules' || entrada.name === 'dist' || entrada.name.startsWith('.')) continue;
        const ruta = `${dir}/${entrada.name}`;
        if (entrada.isDirectory()) {
          barrido(ruta);
          continue;
        }
        if (!/\.tsx?$/.test(entrada.name)) continue;
        const n = marcadas(texto(ruta)).length;
        if (!n) continue;
        if (entrada.name.includes('.test.')) {
          lineas += n;
          archivos++;
        } else {
          app += n;
          appArchivos++;
        }
      }
    };
    barrido('apps');
    return { lineas, archivos, app, appArchivos };
  })();

  it('cero recortes con índice crudo en el código de las cuatro capas', () => {
    expect(marcadas('x ' + CORTAR + ' y ' + BUSCAR + '(z)').length, 'el censo sabe reconocer las dos marcas').toBe(1);
    expect(censo.app, `${censo.app} líneas en ${censo.appArchivos} archivos de app`).toBe(0);
  });

  it('la deuda del resto de la suite: 26 líneas en 21 archivos de prueba', () => {
    expect(censo.lineas, `${censo.lineas} líneas en ${censo.archivos} archivos`).toBe(26); // FZ: eran 191; la ronda envolvió 163 de las 170 que no llevaban guarda. // GB: la ronda migró la web-text y la EG y bajó las dos cuentas.
    expect(censo.archivos).toBe(21); // FZ: y eran 79 archivos, 56 de los cuales se quedaron sin ninguna línea del patrón. // GB: los dos archivos migrados eran las dos rutas que salieron del censo.
  });
});

describe('ronda FY · cero líneas de app', () => {
  it('los cuatro pesos de siempre no se movieron', () => {
    const peso = (ruta: string) => {
      const t = crudo(ruta);
      return [t.split('\n').length - 1, Buffer.byteLength(t, 'utf8')];
    };
    expect(peso('apps/api/src/telegram/rpc.ts')).toEqual([537, 47030]);
    expect(peso('apps/api/src/telegram/web-operations.ts')).toEqual([5542, 374001]);
    expect(peso('apps/edge/src/index.ts')).toEqual([248, 16171]); // Beta49: versión del Worker.
    expect(peso('scripts/check-web-parity.mjs')).toEqual([172, 11928]);
  });

  it('la criba del portón sigue diciendo pendientes=13', () => {
    expect(texto('scripts/check-web-parity.mjs')).toContain('pendientes');
    expect(texto(`${UI}contract.ts`)).toContain("platform?: 'android' | 'web' | 'desktop'");
  });
});

describe('ronda FY · los documentos', () => {
  const torre = texto('docs/web-tdlib.md');
  const validacion = texto('docs/validation.md');

  it('la torre guarda el párrafo de la FY intacto, debajo del de la FZ', () => {
    const abre = torre.indexOf('Antes de GA, el recorte ya no puede ensancharse en silencio'); // GA: la ronda siguiente abrió la torre y el párrafo de la FZ cedió con su prefijo.
    const inicio = torre.indexOf('Antes de FZ, el recorte deja de fiarse de que el ancla esté');
    const cede = torre.indexOf('Antes de FY, el bloque más reciente deja de depender del fin de línea');
    expect(abre, 'el párrafo de la FZ está por encima').toBeGreaterThan(0);
    expect(inicio, 'el párrafo de la FY está en la torre').toBeGreaterThan(abre);
    expect(cede, 'debajo viene el de la FX, que cedió su turno hace dos rondas').toBeGreaterThan(inicio);
    const parrafo = torre.slice(inicio, cede);
    expect(parrafo.length).toBeGreaterThan(400);
    for (const claim of ['**35** recortes', '**12** de las **16**', '`rondaBL.test.ts:258`', '**9.025**', '**2.662**', '**191** líneas', '**23** agujas']) {
      expect(parrafo, `a la torre le falta: ${claim}`).toContain(claim);
    }
  });

  it('la ficha de la FY queda bajo la de la FZ y por encima de la FX', () => {
    const fv = validacion.indexOf('### Ronda FV web ·');
    const fw = validacion.indexOf('### Ronda FW web ·');
    const fx = validacion.indexOf('### Ronda FX web ·');
    const fy = validacion.indexOf('### Ronda FY web ·');
    const fz = validacion.indexOf('### Ronda FZ web ·'); // FZ: la ficha nueva subió por encima de la de la FY, que sigue escrita debajo.
    expect(fy, 'falta la ficha de la FY').toBeGreaterThan(0);
    expect(fz, 'falta la ficha de la FZ').toBeLessThan(fy);
    expect(fy, 'las fichas bajan de la más reciente a la más vieja').toBeLessThan(fx);
    expect(fx).toBeLessThan(fw);
    expect(fw).toBeLessThan(fv);
    // La cabecera de la ficha siguiente se arma por pedazos: el censo de la FX resuelve las lecturas de cada prueba
    // desde su propia carpeta, y como las de esta prueba son de raíz el pool sale vacío y llamaría caída a la ancla.
    const hasta = validacion.indexOf('\n' + '### ', fy + 10);
    const ficha = validacion.slice(fy, hasta);
    for (const claim of ['**35** recortes', '**1** ancla caída', '`rondaFY.test.ts`', '**191** líneas', 'sin desplegar', 'cero push']) {
      expect(ficha, `a la ficha le falta: ${claim}`).toContain(claim);
    }
  });

  it('el bullet de la FY queda bajo el de la FZ en `## Ejecutado`', () => {
    const filas = validacion.split('\n');
    const heading = filas.findIndex(l => l === '## Ejecutado');
    expect(heading).toBeGreaterThan(0);
    let i = heading + 1;
    while (filas[i].trim() === '') i++;
    expect(filas[i], 'el primer bullet de `## Ejecutado` ya no es el de la FY').toContain('(ronda IX)'); // GA: la ronda subió su bullet por encima, y el de la FZ queda en medio del de la GA y del de la FY. // GB: y la GB subió el suyo por encima de todos. // GC: y la GC otro tanto, cuatro puestos más arriba del de la FY. // GD: y la GD otro tanto más, cinco puestos arriba. // GE: y el despliegue otro tanto más, con la FY seis puestos abajo. // GF: y la sesión autenticada otro tanto más, con la FY siete puestos abajo. // IJ: y AdMob otro tanto más, con la FY ocho puestos abajo. // IK: y la revocación otro tanto más, con la FY nueve puestos abajo. // IL: y las dependencias otro tanto más, con la FY diez puestos abajo.  // IM: la ronda subió su bullet por encima. // IN: la ronda subió su bullet por encima. // IO: y el del release publicado, otro tanto. // IP: y el del despliegue en Play, otro tanto. // IQ: la ronda de las dos deudas subió su bullet por encima. // IR: el bullet de la ronda IR (la PWA para el Microsoft Store) abre ## Ejecutado y la lista entera baja un puesto. // IS: el de la ronda IS (la reserva y el paquete del Store) abre el cajón y la lista baja otro puesto. // IT: el de la ronda IT (el paquete subido y la ficha con capturas) abre el cajón y baja otro puesto más. // IU: el bullet de la aprobación del runFullTrust abre ## Ejecutado. // IV: el bullet de la ronda IV (el envío saliendo a certificación) abre ## Ejecutado. // IW: el bullet de la IW abre la lista y la FY queda un puesto más abajo. // IX: el bullet de la IX abre la lista y la FY queda un puesto más abajo.
    expect(filas[i + 22], 'el bullet de la FY está en su sitio').toContain('(ronda FY)');  // IM: un puesto más abajo. // IN: un puesto más abajo. // IO: y uno más. // IP: y uno más. // IQ: y uno más. // IS: y otro con la reserva de la tienda. // IT: y otro con el paquete ya subido. // IU: y la FY baja un puesto. // IV: y la FY baja otro puesto más. // IW: la FY baja un puesto. // IX: la FY baja un puesto.
    expect(filas[i + 22]).toContain('**35**');  // IM: y su par. // IN: y su par. // IO: y su par, otra vez. // IP: y otra vez. // IQ: y otra vez. // IS: y su par, otro puesto más. // IT: y su par, otro puesto más. // IU: y su par, que lee el mismo renglón. // IV: y su par, que lee el mismo renglón. // IW: y su par, que lee el mismo renglón. // IX: y su par, que lee el mismo renglón.
  });
});
