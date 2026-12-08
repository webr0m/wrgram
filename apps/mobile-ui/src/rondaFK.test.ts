import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ErrorBoundary, FailedPanel } from './ErrorBoundary';

/**
 * Ronda FK: las dos deudas que la ronda FJ dejó escritas.
 *
 * **Qué faltaba.** FJ arregló la forma de `forum.topics` pero dejó dos cosas dichas en `docs/web-tdlib.md:185`. La
 * primera es la guarda `forumChat` de `NativeBridge.java:2342-2348`: el puente rechaza un chat que no es supergrupo
 * («Los temas solo existen en foros de supergrupos.») y un supergrupo sin modo foro («Este chat no es un foro.»)
 * antes de preguntar nada, y lo hacen sus ocho brazos. La rama web no rechazaba: mandaba el `getForumTopics` contra
 * la nada, TDLib contestaba su error y el `run` de la interfaz se lo tragaba. Ahora la guarda vive en
 * `web-operations.ts:5240-5247` y los ocho brazos (`:2640`, `:2851`, `:2857`, `:2866`, `:2873`, `:2881`, `:2886`,
 * `:2894`) la llaman.
 *
 * **La segunda es el borde.** `apps/mobile-ui` no tenía ninguno —el único `ErrorBoundary` del repo vivía en
 * `apps/web`— y `main.tsx` montaba `<App />` pelado, así que cualquier excepción durante el pintado desmontaba el
 * árbol y dejaba el `--canvas` de `tokens.css:1` a la vista: la pestaña en negro. `ErrorBoundary.tsx` aporta el
 * panel y la clase; `main.tsx` lo envuelve.
 *
 * **Lo que no cambia.** El guard no abre una escritura nueva: lee `chatOf` (la sesión) y `getSupergroup`, y las dos
 * negativas salen por `invalid`, es decir 400 con la frase del puente. El coste para el portón es una llamada TDLib
 * más (`806` → `807`) porque el `is_forum` no viene en el chat.
 */

const texto = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const bytes = (path: string) => readFileSync(new URL(path, import.meta.url)).length;
const veces = (fuente: string, aguja: string) => fuente.split(aguja).length - 1;
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const apiDir = '../../api/src/telegram/';

const puente = texto(`${javaDir}NativeBridge.java`).split('\n');
const operaciones = texto(`${apiDir}web-operations.ts`).split('\n');
const prueba = texto(`${apiDir}web-operations.test.ts`).split('\n');
const borde = texto('./ErrorBoundary.tsx').split('\n');
const hoja = texto('./error-boundary.css');
const arranque = texto('./main.tsx');
const porton = texto('../../../scripts/check-web-parity.mjs');
const validacion = texto('../../../docs/validation.md');
const torre = texto('../../../docs/web-tdlib.md');

const linea = (filas: string[], at: number, aguja: string) => {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  expect(fila, `el renglón ${at} dejó de decir: ${aguja}`).toContain(aguja);
  return fila;
};
const tramo = (filas: string[], desde: number, hasta: number) => filas.slice(desde - 1, hasta).join('\n');

/** Los ocho brazos del foro, en el orden en que aparecen en el archivo. */
const BRAZOS = [2640, 2851, 2857, 2866, 2873, 2881, 2886, 2894];

describe('el puente: `forumChat` es una guarda con ocho clientes', () => {
  it('el método dice las dos frases y devuelve el chat', () => {
    linea(puente, 2342, 'private TdApi.Chat forumChat(JSONObject params)throws Exception{');
    linea(puente, 2343, 'TdApi.Chat chat=target(params);');
    linea(puente, 2344, 'if(!(chat.type instanceof TdApi.ChatTypeSupergroup))throw new IllegalArgumentException("Los temas solo existen en foros de supergrupos.")');
    linea(puente, 2345, 'TdApi.Supergroup group=session.supergroup(((TdApi.ChatTypeSupergroup)chat.type).supergroupId);');
    linea(puente, 2346, 'if(group==null||!group.isForum)throw new IllegalArgumentException("Este chat no es un foro.")');
    linea(puente, 2347, 'return chat;');
    linea(puente, 2348, '}');
    expect(puente.length - 1, 'NativeBridge.java cambió de renglón').toBe(5613);
  });

  it('los ocho brazos lo llaman, y ninguno se lo salta', () => {
    for (const at of [2350, 2356, 2361, 2365, 2369, 2373, 2377, 2381]) linea(puente, at, 'forumChat(params)');
    expect(veces(puente.join('\n'), '=forumChat(params);'), 'ocho clientes, ninguna otra firma').toBe(8);
  });
});

describe('el gateway: la guarda portada', () => {
  it('los ocho brazos llaman a `forumChat` en lugar de a `panelChat`', () => {
    for (const at of BRAZOS) linea(operaciones, at, 'const target = await forumChat(context, params)');
    expect(veces(operaciones.join('\n'), 'await forumChat(context, params)'), 'uno por brazo').toBe(8);
    expect(veces(operaciones.join('\n'), "case 'forum."), 'los brazos del foro son ocho').toBe(8);
  });

  it('el helper vive al final y no mueve ningún renglón citado', () => {
    linea(operaciones, 5269, 'async function forumChat(context: WebOperationContext, params: TdValue): Promise<string> {');
    linea(operaciones, 5270, 'const target = panelChat(context, params);');
    linea(operaciones, 5271, 'const chat = (await context.chatOf?.(target)) ?? {};');
    linea(operaciones, 5272, "if (chat.type?._ !== 'chatTypeSupergroup') invalid('Los temas solo existen en foros de supergrupos.');");
    linea(operaciones, 5273, "{ _: 'getSupergroup', supergroup_id: String(chat.type.supergroup_id) }");
    linea(operaciones, 5274, "if (!group || group.is_forum !== true) invalid('Este chat no es un foro.');");
    linea(operaciones, 5275, 'return target;');
    linea(operaciones, 5258, '}');
    // Se escribió por debajo de la última aguja citada: ni la proyección de FJ ni `forum.open` se movieron.
    linea(operaciones, 5228, 'async function forumTopicsDto(context: WebOperationContext, result: TdValue): Promise<TdValue[]> {');
    linea(operaciones, 2905, "case 'forum.open': {");
    linea(operaciones, 3213, "case 'message.edit.media': {");
    expect(operaciones.length - 1).toBe(5542); // FL: las dos proyecciones de Premium se escribieron por debajo de `forumChat`. La FM, las cuatro del regalo por debajo de esas dos. La FO baja los dos brazos del estado emoji y de la comunidad por debajo de `giftCodeCreator`: 82 renglones y 5.260 bytes. FP: los dos brazos caben en los renglones que ya ocupaban y sus dos ayudantes bajan de `communityStatsDto`: 46 renglones y 3.919 bytes. FQ: el canje pregunta dentro de la ficha y su brazo baja dieciocho renglones nuevos (1.696 bytes) por debajo de la última aguja citada.
    expect(bytes(`${apiDir}web-operations.ts`)).toBe(374001); // FM: lo mismo en bytes. La FN delega los dos brazos de alcances en `web-scopes.ts`: 239 bytes más y ni un renglón movido. La FO baja los dos brazos del estado emoji y de la comunidad por debajo de `giftCodeCreator`: 82 renglones y 5.260 bytes. FP: lo mismo en bytes. FQ: el canje pregunta dentro de la ficha y su brazo baja dieciocho renglones nuevos (1.696 bytes) por debajo de la última aguja citada.FT: el trabajo ajeno de transferencias escribe 240 bytes encima del despacho sin abrir renglón.
  });

  it('cada frase del puente tiene su literal, uno por frase', () => {
    const cuerpo = operaciones.join('\n');
    expect(veces(cuerpo, "invalid('Los temas solo existen en foros de supergrupos.')"), 'la primera frase del puente').toBe(1);
    expect(veces(cuerpo, "invalid('Este chat no es un foro.')"), 'la segunda frase del puente').toBe(1);
    expect(veces(cuerpo, 'const chat = (await context.chatOf?.(target)) ?? {};'), 'el chat sale de la sesión, como `session.chat`').toBe(1);
  });
});

describe('el borde: lo que pinta cuando algo revienta al pintar', () => {
  it('el panel caído se nombra a sí mismo, muestra el motivo y ofrece recargar', () => {
    const html = renderToStaticMarkup(createElement(FailedPanel, { message: 'topics is not iterable' }));
    expect(html).toContain('Esta pantalla no se pudo pintar.');
    expect(html).toContain('topics is not iterable');
    expect(html).toContain('Volver a cargar');
    expect(html).toContain('role="alert"');
    expect(html).toContain('panel-fatal');
    expect(borde.join('\n')).toContain('onClick={() => window.location.reload()}');
    // Sin mensaje no se pinta el párrafo vacío: el borde puede activarse por un error sin texto.
    expect(renderToStaticMarkup(createElement(FailedPanel, { message: '' }))).not.toContain('panel-fatal-detail');
  });

  it('la clase convierte el error en estado y deja rastro en consola', () => {
    expect(ErrorBoundary.getDerivedStateFromError(new Error('topics is not iterable'))).toEqual({ message: 'topics is not iterable' });
    expect(ErrorBoundary.getDerivedStateFromError('un texto suelto')).toEqual({ message: 'un texto suelto' });
    expect(typeof ErrorBoundary.prototype.componentDidCatch).toBe('function');
    expect(borde.join('\n')).toContain("console.error('WRGram'");
    expect(borde.join('\n')).toContain('this.state.message ? <FailedPanel');
    expect(borde.length - 1, 'ErrorBoundary.tsx cambió de renglón').toBe(37);
    expect(bytes('./ErrorBoundary.tsx')).toBe(2_060);
  });

  it('`main.tsx` envuelve la aplicación y sigue instalando el puerto primero', () => {
    expect(veces(arranque, 'ErrorBoundary'), 'el import dice dos veces el nombre y el árbol, dos más').toBe(4);
    expect(arranque).toContain("import { ErrorBoundary } from './ErrorBoundary';");
    expect(arranque).toContain('<ErrorBoundary><App /></ErrorBoundary>');
    expect(arranque.indexOf("'./web-boot'")).toBeLessThan(arranque.indexOf("import { ErrorBoundary }"));
    expect(arranque).toContain('createRoot(document.getElementById(\'root\')!).render(');
    expect(veces(borde.join('\n'), "import './error-boundary.css';"), 'la hoja viaja con el componente').toBe(1);
    expect(hoja).toContain('.panel-fatal{');
    expect(hoja).toContain('background:var(--canvas)'); // el mismo lienzo que hasta FK se veía solo: negro.
    expect(bytes('./error-boundary.css')).toBe(860);
  });
});

describe('la prueba del gateway: las dos negativas y el paso', () => {
  it('`web-operations.test.ts` cubre los tres casos de la guarda', () => {
    linea(prueba, 4818, "describe('la guarda del foro es la del puente', () => {");
    expect(tramo(prueba, 4818, 4855)).toContain('Los temas solo existen en foros de supergrupos');
    expect(tramo(prueba, 4818, 4855)).toContain("expect(veces(invoke, 'getSupergroup'), 'el supergrupo ni se pregunta si el chat ya no lo es').toBe(0);");
    expect(tramo(prueba, 4818, 4855)).toContain("expect(veces(invoke, verbo), `${verbo} no puede escribirse fuera de un foro`).toBe(0);");
    expect(tramo(prueba, 4818, 4855)).toContain("expect(veces(invoke, 'createForumTopic')).toBe(0);");
    expect(tramo(prueba, 4818, 4855)).toContain("orden.indexOf('getSupergroup'), 'la guarda va delante del tema'");
    expect(prueba.length - 1).toBe(5497); // FL: el bloque de Premium entra por debajo del de la guarda. La FM entra otro por debajo, con siete pruebas. La FN escribe nueve pruebas de la pareja por debajo del bloque de la FM. La FO escribe nueve pruebas de la pareja por debajo del bloque de la FN: 142 renglones y 14.132 bytes. FP: la FP añade su bloque de nueve casos: 125 renglones; FP: la FP une su import en el renglón de arriba y baja un renglón. FQ: las cuatro pruebas del canje, por debajo del bloque de la FP: 30 renglones y 2.273 bytes.
    expect(bytes(`${apiDir}web-operations.test.ts`)).toBe(402663); // FM: lo mismo en bytes. La FN escribe nueve pruebas de la pareja por debajo del bloque de la FM. La FO escribe nueve pruebas de la pareja por debajo del bloque de la FN: 142 renglones y 14.132 bytes. FP: lo mismo en bytes: 12.213. FQ: las cuatro pruebas del canje, por debajo del bloque de la FP: 30 renglones y 2.273 bytes.FT: el trabajo ajeno añade dos bytes a la prueba del despacho.
  });

  it('la lista del foro ya no se prueba a ciegas: el enrutado sigue siendo una llamada', () => {
    expect(veces(prueba.join('\n'), "'forum.topics'"), 'enrutado, forma, vacío, la guarda en su lista y su negativa').toBe(7);
    for (const at of [956, 3_213, 3_593, 3_611, 3_624, 4784]) expect(prueba[at - 1], `la aguja posicional de :${at} se movió`).toBeTruthy();
  });
});

describe('el portón y las fichas', () => {
  it('la llamada nueva está contada en la paridad', () => {
    expect(veces(porton, "'getSupergroup'"), 'el portón no lista verbos, los cuenta del archivo').toBe(0);
    for (const archivo of ['rondaIV.test.ts', 'rondaV.test.ts', 'rondaVI.test.ts']) {
      expect(texto(`${apiDir}${archivo}`), `${archivo} dejó de contar la guarda`).toContain('840 llamadas en 44 archivos (467 tipos, 287 verbos de 1076)'); // La FN sube el cotejo con los tres alcances y los sonidos. La FO sube el cotejo con las dos lecturas nuevas del estado emoji, su segunda `getCustomEmojiStickers` y los dos tipos que traen. FP: el cotejo sube a 822 llamadas en 43 archivos: cuatro del espejo, dos del brazo, y se cae la `setChatBackground`.
    }
    // La redondez del árbol se mide aparte: `rondaII` suma las llamadas `_:` de los archivos que las tienen.
    expect(texto('./rondaII.test.ts'), 'la suma del árbol dejó de contar la guarda').toContain("'llamadas `_:` del árbol').toBe(840)"); // La FN sube el cotejo con los tres alcances y los sonidos. La FO sube el cotejo con las dos lecturas nuevas del estado emoji, su segunda `getCustomEmojiStickers` y los dos tipos que traen. FP: la FP suma las seis llamadas del espejo y del brazo y resta la del chat.
  });

  it('la ficha de la ronda existe y la deuda queda cerrada', () => {
    expect(validacion).toContain('### Ronda FK web · la guarda del foro y el borde negro · 30 de noviembre de 2026');
    const ejecutado = validacion.split('## Ejecutado')[1]!.split('\n## ')[0]!;
    expect(ejecutado).toContain('(ronda FK)');
    expect(torre).toContain('(ronda FK)');
    expect(torre.indexOf('Antes de FL, el bloque más reciente baja al gateway la guarda de `forumChat` y el borde de error de la interfaz (ronda FK)')).toBeLessThan(torre.indexOf('Antes de FK, el bloque más reciente baja al gateway la proyección de la lista de temas del foro (ronda FJ)')); // FL: la guarda cede el turno; la aguja se re-ancla a la frase nueva, no se afloja.
    // La hoja de deudas deja de prometerlas: la frase con que FJ abrió su bullet ya no está.
    expect(torre).toContain('sus dos deudas quedan cerradas con la FK');
    expect(veces(torre, 'dos deudas siguen escritas'), 'la deuda no sigue escrita').toBe(0);
    expect(torre).toContain('diez** pares gateway↔interfaz que no coinciden');
  });
});
