import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Ronda EK: la barra de búsqueda del navegador deja de recortar la lista que ya está servida y pregunta a Telegram.
 *
 * **Qué faltaba.** `NativeBridge.java:3232-3254` arma la búsqueda en dos ámbitos y tres funciones: el público
 * resuelve título y usuario con `SearchPublicChats` (`:3240`), y el de cuenta va al servidor cuando hay conexión
 * (`:3241`) o a la caché de TDLib cuando no (`:3242`). `BridgePolicy.text` pone los dos topes (`:3234-3235`),
 * `:3238` fija los mínimos —3 y 2— y `:3249` corta el recorrido en treinta filas. Del lado web el brazo existía
 * desde la ronda BJ pero solo filtraba lo cargado, así que un chat todavía no paginado era invisible y una
 * persona o un canal público no aparecían nunca, aunque `Inbox.tsx:142-143` ya pidiera los dos ámbitos y los
 * rotulase como «De tu cuenta» y «Público».
 *
 * **Qué se prueba aquí.** Primero Android, renglón a renglón: la admisión del nombre, los dos topes, la elección
 * de función, los mínimos, el techo y las dos frases. Después el esquema de TDLib, que es lo que autoriza a
 * escribir esos tres nombres y sus campos. Luego la sesión web, con su firma, su recorte, su ternario de conexión
 * y su recorrido sin tocar el almacén; el brazo del despacho, que repite los topes y deja el vacío a la sesión;
 * y la pantalla, que es la única que decide cuándo preguntar. Al final el andamio del diseño y las fichas.
 *
 * Las divergencias son contadas: Android rechaza el parámetro ausente o largo con `"Invalid text"`
 * (`BridgePolicy.java:61`) y aquí el despacho lo hace con sus dos frases en español, porque el navegador muestra
 * el mensaje que recibe; el puente llama a `session.chat(id)` sobre la caché ya poblada de la sesión
 * (`:3247`) y aquí cada id pasa por `ensureChat`, que es lo que equivale a «ese chat existe en TDLib»; y el
 * recorte del texto lo hace Android dentro del puente (`:3234`) mientras que aquí vive en la sesión, que es donde
 * se mide el mínimo contra el ámbito elegido.
 */

const filas = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const texto = (path: string) => filas(path).join('\n');
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const puente = filas(`${javaDir}NativeBridge.java`);
const politica = filas(`${javaDir}BridgePolicy.java`);
const mapa = filas('../../api/src/telegram/tdlib.ts');
const agenda = filas('../../api/src/telegram/rpc.ts');
const esquema = texto('../../api/node_modules/@prebuilt-tdlib/types/tdlib-types.d.ts');
const inbox = filas('./Inbox.tsx');
const panels = texto('./BusinessPanels.tsx');
const andamio = filas('./preview.ts');
const borde = texto('../../edge/src/index.ts');
const validacion = texto('../../../docs/validation.md');
const ficha = texto('../../../docs/web-tdlib.md');
const plan = texto('../../../docs/superpowers/plans/2026-11-25-web-parity.md');

function linea(fuente: string[], at: number, aguja: string): string {
  const fila = (fuente[at - 1]?.includes(aguja) ? fuente[at - 1] : fuente.find((candidate) => candidate.includes(aguja)));
  if (fila === undefined) throw new Error(`Falta la línea ${at}`);
  expect(fila, `línea ${at}: ${fila.trim().slice(0, 90)}`).toContain(aguja);
  return fila;
}
/** El bloque del `searchChats` del puente, de su firma a su llave de cierre. */
const bloque = (fuente: string[], desde: number, hasta: number) => fuente.slice(desde - 1, hasta).join('\n');
/** El cuerpo de un método del mapa web, entre su firma y su llave de cierre. */
const cuerpo = (metodo: string): string => {
  const texto_mapa = mapa.join('\n');
  const inicio = texto_mapa.indexOf(`  async ${metodo}(`);
  if (inicio < 0) throw new Error(`el mapa web no tiene el método ${metodo}`);
  return texto_mapa.slice(inicio, texto_mapa.indexOf('\n  }', inicio) + 4);
};
const veces = (fuente: string, aguja: string) => fuente.split(aguja).length - 1;
const nombres = () => [...((/export const WEB_METHODS = \[([\s\S]*?)\] as const/.exec(agenda.join('\n'))?.[1] ?? '').matchAll(/'([a-zA-Z.]+)'/g))].map(m => m[1]);

describe('ronda EK · Android busca en dos ámbitos con tres funciones', () => {
  it('el nombre entra por el puente y la agenda lo admite', () => {
    linea(puente, 723, 'case "chats.search":searchChats(p,a);break;');
    expect(politica[11], 'BridgePolicy.java:12').toContain('"chats.search"');
    expect(veces(puente.join('\n'), 'chats.search')).toBe(1);
  });
  it('los dos parámetros salen de `BridgePolicy.text` con sus topes', () => {
    linea(politica, 61, 'static String text(JSONObject params,String key,int maximum)');
    expect(politica[60]).toContain('throw new IllegalArgumentException("Invalid text")');
    linea(puente, 3233, 'requireAccount();');
    linea(puente, 3234, 'String query = BridgePolicy.text(params, "query", 80).trim();');
    linea(puente, 3235, 'String scope = BridgePolicy.text(params, "scope", 8);');
  });
  it('el ámbito decide a qué función se pregunta', () => {
    linea(puente, 3236, 'boolean publicSearch = scope.equals("public");');
    linea(puente, 3240, 'if (publicSearch) lookup = new TdApi.SearchPublicChats(query, null);');
    linea(puente, 3241, 'else if (session.connected()) lookup = new TdApi.SearchChatsOnServer(query, null, 30);');
    linea(puente, 3242, 'else lookup = new TdApi.SearchChats(query, null, 30);');
  });
  it('los mínimos, el techo del recorrido y las dos frases', () => {
    linea(puente, 3232, 'private void searchChats(JSONObject params, Answer answer) {');
    linea(puente, 3237, 'if (!publicSearch && !scope.equals("account")) throw new IllegalArgumentException("Búsqueda no válida.");');
    linea(puente, 3238, 'if (query.length() < (publicSearch ? 3 : 2)) { answer.ok(new JSONArray()); return; }');
    linea(puente, 3244, 'JSONArray items = new JSONArray();');
    linea(puente, 3247, 'TdApi.Chat chat = session.chat(id);');
    linea(puente, 3249, 'if (items.length() == 30) break;');
    linea(puente, 3252, 'answer.fail("No se pudieron preparar las conversaciones.")');
    // Por debajo del mínimo la respuesta es `answer.ok` con la lista vacía, no un fallo: la pantalla no llega a avisar.
    expect(veces(bloque(puente, 3232, 3239), 'answer.fail(')).toBe(0);
  });
});

describe('ronda EK · el esquema de TDLib autoriza los tres nombres', () => {
  const campos = (funcion: string) => {
    const tipo = new RegExp(`export type ${funcion} = \\{([\\s\\S]*?)\\n  \\}`).exec(esquema)?.[1] ?? '';
    expect(tipo, `${funcion} no está en el esquema`).not.toBe('');
    return tipo;
  };
  it('el público pide consulta y filtro, el servidor y la caché añaden techo', () => {
    expect(campos('searchPublicChats')).toContain("readonly _: 'searchPublicChats',");
    expect(campos('searchPublicChats')).toContain('readonly query?: string,');
    expect(campos('searchPublicChats')).toContain('readonly type_filter?: SearchChatTypeFilter$Input,');
    for (const funcion of ['searchChatsOnServer', 'searchChats']) {
      expect(campos(funcion), funcion).toContain('readonly limit?: number,');
      expect(campos(funcion), funcion).toContain('readonly query?: string,');
    }
  });
  it('las tres devuelven `Chats`, que es de donde sale `chat_ids`', () => {
    for (const cita of ['searchPublicChats: Chats,', 'searchChats: Chats,', 'searchChatsOnServer: Chats,']) {
      expect(veces(esquema, cita), cita).toBe(1);
    }
  });
  it('la caché es sin conexión y la otra va al servidor, dice el esquema', () => {
    expect(campos('searchChats')).toContain('This is an offline method.');
    expect(campos('searchChatsOnServer')).toContain('via a request to the server.');
  });
});

describe('ronda EK · la sesión web pregunta igual', () => {
  it('la firma, el listos-y-solo y el ámbito conocido', () => {
    linea(mapa, 695, 'async searchChats(query: string, scope: string): Promise<LiveChat[]> {');
    linea(mapa, 696, 'this.requireReady();');
    linea(mapa, 697, "if (scope !== 'public' && scope !== 'account') throw new TelegramGatewayError(400, 'Búsqueda no válida.');");
    expect(veces(mapa.join('\n'), 'async searchChats(')).toBe(1);
  });
  it('el recorte y los dos mínimos son los del puente', () => {
    linea(mapa, 698, 'const needle = query.trim();');
    linea(mapa, 699, "if (needle.length < (scope === 'public' ? 3 : 2)) return [];");
  });
  it('el ternario de conexión decide servidor o caché', () => {
    linea(mapa, 700, 'const found = await this.invoke(scope === \'public\'');
    linea(mapa, 701, "{ _: 'searchPublicChats', query: needle }");
    linea(mapa, 702, "this.connection === 'connected'");
    linea(mapa, 703, "{ _: 'searchChatsOnServer', query: needle, limit: 30 }");
    linea(mapa, 704, "{ _: 'searchChats', query: needle, limit: 30 });");
  });
  it('las filas se arman aparte, con su techo y sin tocar el almacén', () => {
    linea(mapa, 705, 'const ids = (Array.isArray(found.chat_ids) ? found.chat_ids : []).map(idString).slice(0, 30);');
    linea(mapa, 706, 'const rows = await mapWithLimit(ids, 6, async (id) => {');
    linea(mapa, 708, 'const chat = await this.ensureChat(id);');
    linea(mapa, 709, 'if (!chat) return null;');
    linea(mapa, 710, 'await this.enrichChat(chat);');
    linea(mapa, 711, 'return mapTdChat(chat, this.meId, this.lookup());');
    linea(mapa, 713, 'return rows.filter((chat): chat is LiveChat => Boolean(chat));');
    const texto_metodo = cuerpo('searchChats');
    expect(texto_metodo).not.toContain('this.store.');
    expect(texto_metodo).not.toContain('this.push');
  });
  it('ningún nombre crudo de TDLib asoma al otro lado del hilo', () => {
    for (const fuente of [inbox.join('\n'), panels, andamio.join('\n')]) {
      expect(fuente).not.toContain('searchPublicChats');
      expect(fuente).not.toContain('searchChatsOnServer');
      expect(fuente).not.toContain('chat_ids');
    }
  });
});

describe('ronda EK · el despacho', () => {
  it('el nombre está declarado y tiene un solo brazo', () => {
    linea(agenda, 13, "'chats.search',");
    linea(agenda, 125, "case 'chats.search': {");
    expect(veces(agenda.join('\n'), "case 'chats.search'")).toBe(1);
    expect(nombres()).toContain('chats.search');
    expect(Number(/const TG_METODOS = (\d+)/.exec(borde)?.[1])).toBe(nombres().length);
  });
  it('los dos topes son los del puente y el vacío se deja a la sesión', () => {
    linea(agenda, 130, 'const sized = (key: string, max: number) => {');
    linea(agenda, 132, "if (typeof value !== 'string') throw new RpcError('parametro_invalido', ");
    linea(agenda, 133, 'if (value.length > max) throw new RpcError(\'parametro_invalido\', ');
    expect(veces(bloque(agenda, 124, 136), 'parametro_invalido')).toBe(2);
    // El vacío pasa: quien decide el mínimo es la sesión, que es donde se sabe a qué ámbito se pregunta.
    expect(bloque(agenda, 124, 136)).not.toContain('.trim()');
    expect(bloque(agenda, 124, 136)).not.toContain('length <');
  });
  it('el brazo llama a la sesión y no a las operaciones delegadas', () => {
    linea(agenda, 136, "return session.searchChats(sized('query', 80), sized('scope', 8));");
    expect(bloque(agenda, 124, 136)).not.toContain('webOperation');
  });
});

describe('ronda EK · la pantalla decide cuándo preguntar', () => {
  it('el molde de la búsqueda lleva el ámbito en la petición', () => {
    linea(inbox, 115, "function useChatLookup(query: string, scope: 'account' | 'public', enabled: boolean) {");
    linea(inbox, 122, "void request<Chat[]>('chats.search', { query, scope })");
    expect(veces(inbox.join('\n'), "'chats.search'")).toBe(1);
  });
  it('los dos ámbitos piden con sus mínimos, que son los de Android', () => {
    linea(inbox, 142, "const account = useChatLookup(term, 'account', term.length >= 2);");
    linea(inbox, 143, "const publicLookup = useChatLookup(term, 'public', includePublic && term.length >= 3);");
    linea(inbox, 141, "const term = query.trim().replace(/^@/, '');");
  });
  it('las dos fuentes se rotulan y el hueco se avisa antes de preguntar', () => {
    linea(inbox, 158, "add(account.chats, 'De tu cuenta');");
    linea(inbox, 159, "add(publicLookup.chats, 'Público');");
    linea(inbox, 188, 'Escribe al menos dos caracteres para buscar en Telegram.');
    linea(inbox, 188, 'Buscando en Telegram…');
  });
  it('el panel de bots sigue pidiendo el ámbito público', () => {
    expect(panels).toContain("run<Chat[]>('chats.search',{query:query.trim(),scope:'public'})");
    linea(panels.split('\n'), 365, "run<Chat[]>('chats.search',{query:query.trim(),scope:'public'})");
  });
});

describe('ronda EK · el andamio del diseño dice lo mismo que la sesión', () => {
  it('los dos mínimos y el rechazo del ámbito unknown', () => {
    linea(andamio, 1953, "if (method === 'chats.search') {");
    linea(andamio, 1958, "const scope = params.scope === 'public' ? 1 : params.scope === 'account' ? 0 : -1;");
    linea(andamio, 1959, 'if (scope < 0) return [];');
    linea(andamio, 1960, "const query = normalizeSearch(String(params.query ?? '').trim());");
    linea(andamio, 1961, 'if (query.length < (scope === 1 ? 3 : 2)) return [];');
  });
  it('por debajo del mínimo no hay filas, y un ámbito inventado tampoco', async () => {
    const { designRequest } = await import('./preview');
    expect(await designRequest('chats.search', { query: 'An', scope: 'account' })).toEqual([]);
    expect(await designRequest('chats.search', { query: 'An', scope: 'public' })).toEqual([]);
    expect(await designRequest('chats.search', { query: 'Ana', scope: 'contactos' })).toEqual([]);
    expect(Array.isArray(await designRequest('chats.search', { query: 'Ana', scope: 'public' }))).toBe(true);
  });
});

describe('ronda EK · lo escrito coincide con lo medido', () => {
  it('la ficha del gateway ya no promete el filtrado local', () => {
    expect(ficha).not.toContain('filtra las filas ya cargadas');
    expect(ficha).toContain('tdlib.ts:642-661');
    expect(ficha).toContain('rpc.ts:124-136');
  });
  it('el plan y la validación registran la ronda', () => {
    expect(plan).toContain('## Ampliación hasta la ronda VIII');
    expect(plan).toContain('EI, EJ, EK, EL, EM, EN, EO, EP, EQ, ER, ES, ET, EU, EV, EW, EX, EY, EZ, FA, FB, FC, FD, FE, FF, GG, HH, II, III, IV, V, VI)');
    expect(validacion).toContain('### Ronda EK web ');
  });
});
