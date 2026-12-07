import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { indice as indiceDe } from './agujas';

/**
 * Ronda GG: las reglas con las que Android prepara una búsqueda de mensajes bajan al gateway.
 *
 * **Qué faltaba.** `NativeBridge.globalSearch:4289-4304` abre con dos guardas —`:4290` niega el filtro de menciones
 * fuera de un chat y `:4291` responde la página vacía sin preguntar a Telegram—, arma la búsqueda con `limit=50` y
 * `chatList=null` (`:4292`) y rellena como mucho **veinte** conversaciones **que la sesión aún no tiene** (`:4298`,
 * cargadas de una en una por `loadSearchChats:4305`). `messageFilter:180-196` es la tabla: once filtros, `mentions`
 * en `:193` con `SearchMessagesFilterMention` y un `default` que rechaza lo que no conoce. Y `NativeSnapshot.searchMessage:127-131`
 * escribe en cada fila el `chatTitle` de `NativeSnapshot.java:129`. La web tenía el brazo, pero su tabla llamaba «UnreadMention» a la
 * mención, ofrecía un `pinned` que el puente no conoce, no negaba nada, no cortaba el viaje vacío y no proyectaba el
 * título —que `contract.ts:171` declaraba, `App.tsx:1288` leía y `preview.ts:3258` pintaba en el andamio—.
 *
 * **Qué se prueba aquí.** La tabla del puente y sus doce casos, las cuatro líneas de `globalSearch` y su tope, la
 * fila del resultado con su título, el módulo nuevo función por función, el brazo con las guardas en su orden, el
 * registro de llamadas compartido, lo que la web no copia del teléfono y las dos fichas.
 */

const texto = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const bytes = (path: string) => readFileSync(new URL(path, import.meta.url)).length;
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const tdlibJava = '../../mobile/android/tdlib/vendor/java/org/drinkless/tdlib/TdApi.java';

const puente = texto(`${javaDir}NativeBridge.java`).split('\n');
const ficha = texto(`${javaDir}NativeSnapshot.java`).split('\n');
const esquema = texto(tdlibJava).split('\n');
const modulo = texto('../../api/src/telegram/web-search.ts').split('\n');
const pruebaModulo = texto('../../api/src/telegram/web-search.test.ts');
const operaciones = texto('../../api/src/telegram/web-operations.ts').split('\n');
const pruebaBrazo = texto('../../api/src/telegram/web-operations.test.ts');
const mapa = texto('../../api/src/telegram/tdlib.ts').split('\n');
const registro = texto('../../api/src/telegram/web-calllog.ts').split('\n');
const puerta = texto('../../api/src/telegram/rpc.ts').split('\n');
const aplicacion = texto('./App.tsx').split('\n');
const contrato = texto('./contract.ts').split('\n');
const andamio = texto('./preview.ts').split('\n');

const linea = (filas: string[], at: number, aguja: string) => {
  const fila = (filas[at - 1]?.includes(aguja) ? filas[at - 1] : filas.find((candidate) => candidate.includes(aguja)));
  expect(fila, `el renglón ${at} dejó de decir: ${aguja}`).toContain(aguja);
  return fila!;
};
const tramo = (filas: string[], desde: number, hasta: number) => filas.slice(desde - 1, hasta).join('\n');
const numero = (n: number) => n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const frase = (fila: string) => fila.match(/"([^"]+)"/g)?.at(-1)?.replace(/"/g, '') ?? '';

describe('ronda GG · la tabla de filtros, donde la escribe el puente', () => {
  it('`messageFilter` conoce once filtros, el vacío y un default que corta', () => {
    linea(puente, 180, 'private static TdApi.SearchMessagesFilter messageFilter(String key){');
    linea(puente, 182, 'case "":return null;');
    linea(puente, 193, 'case "mentions":return new TdApi.SearchMessagesFilterMention();');
    linea(puente, 194, 'default:throw new IllegalArgumentException("Filtro de búsqueda no válido.");');
    expect(tramo(puente, 180, 196).split('case "').length - 1, 'once filtros, el vacío y el default').toBe(12);
    expect(tramo(puente, 180, 196), 'el puente no ofrece el filtro de anclados').not.toContain('Pinned');
  });

  it('las tres clases del esquema existen, y el puente solo usa dos de ellas', () => {
    linea(esquema, 75935, 'public abstract static class SearchMessagesFilter extends Object {');
    linea(esquema, 76304, 'class SearchMessagesFilterMention extends SearchMessagesFilter');
    linea(esquema, 76329, 'class SearchMessagesFilterUnreadMention extends SearchMessagesFilter');
    linea(esquema, 76429, 'class SearchMessagesFilterPinned extends SearchMessagesFilter');
  });

  it('la tabla web sale de la del puente: sin `UnreadMention` y sin `pinned`', () => {
    linea(operaciones, 243, 'const FILTERS: Record<string, string> = {');
    linea(operaciones, 246, "animations: 'Animation', links: 'Url', polls: 'Poll', mentions: 'Mention',");
    expect(operaciones.join('\n'), 'la clase de los no leídos ya no está en ningún renglón').not.toContain('UnreadMention');
    expect(tramo(operaciones, 243, 247), 'el filtro de anclados no se ofrece').not.toContain('pinned:');
    for (const [clave, nombre] of [['photos', 'Photo'], ['voice', 'VoiceNote'], ['links', 'Url'], ['polls', 'Poll']] as [string, string][]) {
      expect(tramo(operaciones, 243, 247), `${clave} sigue siendo ${nombre}`).toContain(`${clave}: '${nombre}'`);
    }
  });

  it('el filtro que el puente no conoce sigue rechazándose con su frase', () => {
    linea(operaciones, 250, "if (!Object.hasOwn(FILTERS, key)) invalid('Filtro de búsqueda no válido.');");
    expect(frase(linea(puente, 194, 'Filtro de búsqueda no válido.'))).toBe('Filtro de búsqueda no válido.');
  });
});

describe('ronda GG · `globalSearch`, renglón por renglón', () => {
  it('la primera guarda niega la mención fuera de un chat', () => {
    const fila = linea(puente, 4291, 'if(filter.equals("mentions"))throw new IllegalArgumentException');
    expect(linea(modulo, 37, "export const MENTIONS_OUTSIDE_CHAT = 'El filtro de menciones solo está disponible dentro de un chat.';")).toContain(frase(fila));
    linea(operaciones, 1604, 'if (params.global === true) { if (kind._ === FILTER_MENTION) invalid(MENTIONS_OUTSIDE_CHAT);');
  });

  it('la segunda no es una negativa: es la página cerrada, sin viaje', () => {
    const fila = linea(puente, 4292, 'query.trim().isEmpty()&&filter.isEmpty()');
    for (const aguja of ['new JSONObject().put("messages",new JSONArray())', 'put("nextOffset","")', 'put("total",0)']) {
      expect(fila, `:4292 dejó de escribir ${aguja}`).toContain(aguja);
    }
    expect(linea(modulo, 40, 'export const EMPTY_SEARCH')).toContain("{ messages: [], nextOffset: '', total: 0 }");
    linea(operaciones, 1605, 'if (!query.trim() && kind._ === FILTER_EMPTY) return EMPTY_SEARCH;');
  });

  it('la página son cincuenta filas sobre todas las listas', () => {
    const fila = linea(puente, 4293, 'search.limit=50');
    expect(fila).toContain('search.chatList=null');
    expect(fila).toContain('search.offset=offset==null?"":offset');
    expect(fila).toContain('search.filter=messageFilter(filter)');
    linea(modulo, 31, 'export const SEARCH_PAGE = 50;');
    expect(linea(operaciones, 1605, 'limit: SEARCH_PAGE').split('//')[0]).toContain("_: 'searchMessages'");
  });

  it('el tope son veinte conversaciones que faltan, contadas como las cuenta el puente', () => {
    const fila = linea(puente, 4299, 'session.chat(message.chatId)==null');
    expect(fila).toContain('!missing.contains(message.chatId)');
    expect(fila).toContain('missing.size()<20');
    linea(modulo, 34, 'export const SEARCH_CHAT_LIMIT = 20;');
    linea(registro, 20, 'export const CALL_LOG_CHAT_LIMIT = 20;');
    linea(modulo, 54, 'if (!chat || known(chat) || ids.includes(chat) || ids.length >= limit) continue;');
  });

  it('la tanda de cargas sigue aunque una conversación caiga', () => {
    const fila = linea(puente, 4306, 'failure->loadSearchChats(ids,index+1,done)');
    expect(fila).toContain('session.loadChat(ids.get(index)');
    linea(modulo, 70, "titles.set(chat, String((await chats.of(chat))?.title ?? ''));");
  });
});

describe('ronda GG · el título que baja a la fila del resultado', () => {
  it('el puente lo escribe en la fila, con la cadena vacía cuando no hay chat', () => {
    linea(ficha, 127, 'searchMessage(TdApi.Message message)');
    linea(ficha, 129, 'data.put("chatTitle",chat==null?"":chat.title)');
    linea(modulo, 77, "return { ...row, chatTitle: titles.get(String(row?.chatId ?? '')) ?? '' };");
  });

  it('la pantalla, el contrato y el andamio ya lo esperaban', () => {
    linea(aplicacion, 1288, "chatTitle||'Conversación'");
    linea(contrato, 171, 'chatTitle?: string');
    linea(andamio, 3258, 'chatTitle:chat.title');
    expect(linea(operaciones, 1606, 'searchRow(row, titles)').split('//')[0]).toContain('projectMessages');
  });

  it('el chip de menciones se quita en modo global, y la guarda lo cubre igual', () => {
    linea(aplicacion, 1287, "searchMode!=='global'||key!=='mentions'");
    expect(linea(aplicacion, 88, "['mentions','Menciones']").split('//')[0]).toContain('SEARCH_FILTERS');
    linea(aplicacion, 593, "request<GlobalSearch>('messages.search',{query:searchQuery.trim(),global:true,filter:searchFilter");
  });
});

describe('ronda GG · el módulo del gateway, función por función', () => {
  it('exporta lo que el brazo necesita y nada más', () => {
    for (const aguja of ['export const SEARCH_PAGE', 'export const SEARCH_CHAT_LIMIT', 'export const MENTIONS_OUTSIDE_CHAT', 'export const EMPTY_SEARCH', 'export const FILTER_EMPTY', 'export const FILTER_MENTION', 'export type SearchChats', 'export function missingChats', 'export async function searchTitles', 'export function searchRow']) {
      expect(modulo.join('\n'), `el módulo dejó de exportar ${aguja}`).toContain(aguja);
    }
    expect(modulo.filter(f => /^\s*export/.test(f)).length, 'diez exportes').toBe(10);
  });

  it('`known` y `of` son los dos caminos del puente, no uno', () => {
    linea(modulo, 47, "export type SearchChats = { known(chatId: string): boolean; of(chatId: string): Promise<TdValue | undefined> };");
    expect(linea(modulo, 69, "if (!chat || titles.has(chat) || !chats.known(chat) && !loaded.includes(chat)) continue;"));
  });

  it('la prueba del módulo lee las líneas vivas del puente y del esquema', () => {
    expect(pruebaModulo).toContain('NativeBridge.java');
    expect(pruebaModulo).toContain('NativeSnapshot.java');
    for (const aguja of ['md(4291)', 'md(4292)', 'md(4293)', 'md(4299)', 'md(4306)', 'ficha[128]']) {
      expect(pruebaModulo, `la prueba del módulo dejó de leer ${aguja}`).toContain(aguja);
    }
  });

  it('el brazo está probado con sus siete casos', () => {
    expect(pruebaBrazo).toContain("describe('la búsqueda global, con sus dos guardas y su título de conversación'");
    for (const aguja of ['MENTIONS_OUTSIDE_CHAT', 'EMPTY_SEARCH', 'el techo son veinte cargas', "filter: 'pinned'", "filter: 'mentions'", 'chatTitle']) {
      expect(pruebaBrazo, `la prueba del brazo no menciona ${aguja}`).toContain(aguja);
    }
  });
});

describe('ronda GG · el brazo y su sesión', () => {
  it('la puerta ya despachaba el método y no hubo que abrirla', () => {
    linea(puerta, 209, "case 'messages.search': return session.webOperation(method, params);");
    expect(puerta.join('\n')).toContain("'messages.search.more'");
  });

  it('la import viaja al final del renglón que ya era de FF', () => {
    const fila = linea(operaciones, 39, "from './web-search';");
    expect(fila).toContain('currentKindOf, mediaEditProblem');
    expect(fila).toContain('searchTitles');
  });

  it('el contexto declara las dos mitades y el mapa las responde', () => {
    linea(operaciones, 174, 'chatOf?(chatId: string): Promise<TdValue | undefined>; chatKnown?(chatId: string): boolean;');
    linea(mapa, 2289, 'chatOf: chatId => this.ensureChat(chatId), chatKnown: chatId => this.chats.has(chatId),');
  });

  it('el registro de llamadas comparte el tope y deja de pedir `getChat` por fila', () => {
    linea(operaciones, 3329, 'const titles = await searchTitles(found, { known: chat => context.chatKnown?.(chat) === true');
    expect(linea(operaciones, 3329, 'CALL_LOG_CHAT_LIMIT').split('//')[0]).toContain('of: chat => context.chatOf?.(chat)');
    expect(tramo(operaciones, 3296, 3317), 'ningún `getChat` suelto queda en el brazo').not.toContain("'getChat'");
    expect(linea(operaciones, 3336, "const title = titles.get(String(message.chat_id)) ?? '';"));
  });
});

describe('ronda GG · lo que la web no copia del teléfono', () => {
  it('la cuenta no cambia a mitad de una sesión web, y la frase no se finge', () => {
    const fila = linea(puente, 4296, 'session.selfId!=owner');
    expect(fila).toContain('"La cuenta cambió."');
    const vivo = modulo.filter(fila => !/^\s*(\/\/|\/?\*)/.test(fila)).join('\n');
    expect(vivo, 'el módulo no devuelve esa frase nunca').not.toContain('La cuenta cambió');
    expect(modulo.join('\n')).toContain('la sesión web muere con su cuenta');
  });

  it('el filtro vacío se pide por su nombre, no con un nulo', () => {
    linea(puente, 182, 'case "":return null;');
    expect(linea(modulo, 43, "export const FILTER_EMPTY = 'searchMessagesFilterEmpty';"));
    expect(linea(operaciones, 244, "'': 'Empty', photos: 'Photo'"));
  });

  it('la pantalla no se toca: GG es servidor', () => {
    expect(aplicacion.length - 1, 'App.tsx no cambió de renglón').toBe(1620);
    expect(contrato.length - 1, 'contract.ts no cambió de renglón').toBe(256);
  });
});

describe('ronda GG · las fichas', () => {
  it('los renglones y bytes que viajan al gateway', () => {
    // Los renglones se cuentan sobre el texto normalizado; los bytes, sobre el archivo tal como sube el zip.
    const medidas: [string, string, string[], number, number][] = [
      ['web-search.ts', '../../api/src/telegram/web-search.ts', modulo, 78, 5182],
      ['web-search.test.ts', '../../api/src/telegram/web-search.test.ts', pruebaModulo.split('\n'), 130, 6653],
      ['web-operations.ts', '../../api/src/telegram/web-operations.ts', operaciones, 5528, 372717], // FJ: la proyección de los temas del foro cierra el archivo. La FK escribe la guarda del foro por debajo. La FL escribe los dos brazos de Premium debajo. La FM escribe las cuatro del regalo debajo. La FN delega los dos brazos de alcances en `web-scopes.ts`: 239 bytes más y ni un renglón movido. La FO baja los dos brazos del estado emoji y de la comunidad por debajo de `giftCodeCreator`: 82 renglones y 5.260 bytes. FP: la FP baja los dos brazos y sus dos ayudantes: 46 renglones y 3.919 bytes. FQ: el canje pregunta dentro de la ficha y su brazo baja dieciocho renglones nuevos (1.696 bytes) por debajo de la última aguja citada.FT: el trabajo ajeno de transferencias escribe 240 bytes encima del despacho sin abrir renglón.
      ['web-operations.test.ts', '../../api/src/telegram/web-operations.test.ts', pruebaBrazo.split('\n'), 5497, 402663], // FI: la historia de vídeo se abre, la prueba cambia de número. FJ: la lista de temas se prueba por debajo. La FK prueba la guarda tres veces. La FL añade los cinco casos de Premium. La FM, siete del regalo. La FN escribe nueve pruebas de la pareja por debajo del bloque de la FM. La FO escribe nueve pruebas de la pareja por debajo del bloque de la FN: 142 renglones y 14.132 bytes. FP: la FP añade su bloque de nueve casos: 125 renglones y 12.213 bytes. FQ: las cuatro pruebas del canje, por debajo del bloque de la FP: 30 renglones y 2.273 bytes.FT: el trabajo ajeno añade dos bytes a la prueba del despacho.
      ['tdlib.ts', '../../api/src/telegram/tdlib.ts', mapa, 2393, 155757], // FR: la FR publica los huecos en el fotograma y oye el aviso: 888 bytes y ni un renglón. FS: el fix ajeno de tópicos y acceso reescribe tres renglones del mapa sin abrir uno y le suma trece bytes. FT: el trabajo ajeno del premium oye `updateOption` y `updateUser` y escribe 829 bytes encima del mapa sin abrir renglón.
      ['web-media-edit.ts', '../../api/src/telegram/web-media-edit.ts', [], 95, 7021],
      ['web-state.ts', '../../../packages/telegram/src/web-state.ts', [], 326, 27305],
    ];
    for (const [nombre, ruta, filas, renglones, peso] of medidas) {
      if (filas.length) expect(filas.length - 1, nombre).toBe(renglones);
      expect(bytes(ruta), `${nombre} en bytes`).toBe(peso);
    }
    expect(numero(5182)).toBe('5.182');
    expect(numero(342181)).toBe('342.181');
    expect(numero(151580)).toBe('151.580');
    // GG escribió sus cuatro agujas encima de renglones que ya estaban: ni uno cambió de número.
    expect(linea(operaciones, 246, "mentions: 'Mention',").length, 'el renglón 246 sigue siendo la tabla').toBeGreaterThan(80);
  });
});

describe('ronda GG · lo que quedó escrito', () => {
  const validacion = texto('../../../docs/validation.md');
  const capas = texto('../../../docs/web-tdlib.md');
  const plan = texto('../../../docs/superpowers/plans/2026-11-25-web-parity.md');
  const cuenta = (fuente: string, aguja: string) => fuente.split(aguja).length - 1;
  const viaje = validacion.slice(indiceDe(validacion, '### Despliegue de la ronda GG'), indiceDe(validacion, '### Despliegue de la ronda FF', 0, 'cierre'));
  const ronda = validacion.slice(indiceDe(validacion, '### Ronda GG web'), indiceDe(validacion, '### Despliegue de la ronda GG', 0, 'cierre'));

  it('la ronda está escrita donde se lee', () => {
    expect(cuenta(validacion, '### Ronda GG web ·'), 'la ficha de la ronda').toBe(1);
    expect(cuenta(validacion, '### Despliegue de la ronda GG ·'), 'la ficha del viaje').toBe(1);
    expect(validacion).toContain('### Ronda GG web · las reglas de la búsqueda, bajadas al gateway · 28 de noviembre de 2026');
    // Las rondas suben y los despliegues bajan: GG va detrás de FF y delante de su viaje.
    expect(validacion.indexOf('### Ronda FF web')).toBeLessThan(validacion.indexOf('### Ronda GG web'));
    expect(validacion.indexOf('### Ronda GG web')).toBeLessThan(validacion.indexOf('### Despliegue de la ronda GG'));
    expect(validacion.indexOf('### Despliegue de la ronda GG')).toBeLessThan(validacion.indexOf('### Despliegue de la ronda FF'));
    expect(validacion.indexOf('### Despliegue de la ronda FF')).toBeLessThan(validacion.indexOf('### Despliegue de la ronda FE'));
    expect(capas).toContain('las reglas de la búsqueda (ronda GG)');
    expect(capas).toContain('Antes de GG, el bloque más reciente');
    expect(plan).toContain('## Ampliación hasta la ronda VIII');
    expect(plan).toContain('EZ, FA, FB, FC, FD, FE, FF, GG, HH, II, III, IV, V, VI) añadieron bloques enteros');
  });

  it('la ficha de la ronda mide lo que había antes de tocarlo', () => {
    for (const aguja of ['leía `searchMessages`', 'su tabla llamaba', 'no negaba nada', 'el andamio mentía', '`NativeSnapshot.java:129`', 'las veinte primeras de la página']) {
      expect(ronda, `la ficha olvidó ${aguja}`).toContain(aguja);
    }
    for (const medida of ['**78** renglones, **5.182** bytes', '**5.141** renglones y **340.746** bytes', '**2.362 / 149.929**', 'once filtros', 'GG no busca en una cuenta ajena']) {
      expect(ronda, `la ficha dejó de medir ${medida}`).toContain(medida);
    }
    expect(ronda).toContain('Nada contra una cuenta real');
    expect(ronda).toContain('chatTitle');
    expect(ronda).toContain('searchMessagesFilterUnreadMention');
  });

  it('la ficha del viaje mide los tres archivos que subieron', () => {
    const bloques: [string, string, number, number, number?, number?][] = [
      ['apps/api/src/telegram/web-search.ts', '../../api/src/telegram/web-search.ts', 78, 5_182],
      ['apps/api/src/telegram/web-operations.ts', '../../api/src/telegram/web-operations.ts', 5_141, 342_181, 340_746, 372717], // FH volvió a escribir encima, sin mover un renglón; FJ añade los temas del foro al final. La FK añade la guarda del foro. La FL, las dos proyecciones de Premium. La FM, las cuatro del regalo. La FN delega los dos brazos de alcances en `web-scopes.ts`: 239 bytes más y ni un renglón movido. La FO baja los dos brazos del estado emoji y de la comunidad por debajo de `giftCodeCreator`: 82 renglones y 5.260 bytes. FP: la FP baja los dos brazos de los fondos y sus dos ayudantes bajo el umbral: 46 renglones y 3.919 bytes. FQ: el canje pregunta dentro de la ficha y su brazo baja dieciocho renglones nuevos (1.696 bytes) por debajo de la última aguja citada.FT: el trabajo ajeno de transferencias escribe 240 bytes encima del despacho sin abrir renglón.
      // III añadió veintitrés renglones de aviso de grupo encima de la aguja `chatKnown`: lo que subió GG queda
      // congelado en su ficha y la sexta columna es el peso del árbol hoy.
      ['apps/api/src/telegram/tdlib.ts', '../../api/src/telegram/tdlib.ts', 2_362, 150_072, 149_929, 155_757], // FR: el aviso oído y su publicación escriben encima de `:652`, `:1434` y `:2113`: 888 bytes y ni un renglón. FS: el fix ajeno suma trece bytes al mapa sin abrirle renglón. FT: el trabajo ajeno del premium oye `updateOption` y `updateUser` y escribe 829 bytes encima del mapa sin abrir renglón.
    ];
    for (const [nombre, ruta, renglones, peso, antes, despues] of bloques) {
      const i = viaje.indexOf(nombre);
      expect(i, `${nombre} nombrado en la ficha del viaje`).toBeGreaterThan(-1);
      const tramoNombre = viaje.slice(i, indiceDe(viaje, '—', i, 'cierre'));
      expect(tramoNombre, `${nombre} medido en renglones`).toContain(`**${numero(renglones)}**`);
      expect(tramoNombre, `${nombre} medido en bytes`).toContain(`**${numero(peso)}**`);
      expect(tramoNombre, `${nombre} con su SHA-256`).toMatch(/`[0-9a-f]{64}`/);
      // La misma medida, escrita sin puntos porque es la que devolvió el servidor renglón por renglón.
      expect(viaje, `${nombre} medido del lado del servidor`).toContain(`**${renglones}/${peso}**`);
      expect(texto(ruta).split('\n').length - 1, `${nombre} conserva sus renglones`).toBeGreaterThanOrEqual(renglones);
      expect(bytes(ruta), `${nombre} pesa lo que ${despues ? 'mide el árbol hoy' : 'subió'}`).toBe(despues ?? peso);
      if (antes) {
        expect(viaje, `${nombre} medido antes de subir`).toContain(`**${numero(antes)}**`);
        expect(antes, `${nombre} creció sobre lo que había`).toBeLessThan(peso);
      } else {
        expect(viaje, `${nombre} no existía en el servidor`).toContain('no existía');
      }
    }
  });

  it('la ficha del viaje dice qué puerta no se abrió y qué no subió', () => {
    expect(viaje).toContain('{"files":67,"differences":[]}');
    expect(viaje).toContain('**67** barridos');
    expect(viaje).toContain('pre-deploy-GG-');
    expect(viaje).toContain('las sesiones web caen con el reinicio');
    expect(viaje).toContain('No hubo nada que publicar');
    expect(viaje).toContain('index-YTcU7r8g.js');
    expect(viaje).toContain('"methods":354');
    expect(viaje).toContain('RPC=354, navegador=26, sesión=2, host-null=5, invocados-literales=325, pendientes=13, nombrados-sin-brazo=14');
    expect(viaje).toContain('Nada contra una cuenta real');
  });
});
