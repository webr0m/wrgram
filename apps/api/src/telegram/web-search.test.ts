import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  EMPTY_SEARCH, FILTER_EMPTY, FILTER_MENTION, MENTIONS_OUTSIDE_CHAT, SEARCH_CHAT_LIMIT, SEARCH_PAGE,
  missingChats, searchRow, searchTitles,
} from './web-search';

/**
 * La ronda GG espeja `NativeBridge.globalSearch:4289-4304`, su `loadSearchChats:4305` y el `searchMessage`
 * (`NativeSnapshot.java:127-131`) que baja el título de la conversación a cada fila del resultado.
 */

const java = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8').replace(/\r\n/g, '\n').split('\n');
const puente = java('../../../../apps/mobile/android/app/src/main/java/cc/webrom/wrgram/NativeBridge.java');
const ficha = java('../../../../apps/mobile/android/app/src/main/java/cc/webrom/wrgram/NativeSnapshot.java');
const md = (n: number) => puente[n - 1];

describe('las dos guardas de la entrada', () => {
  it('la frase de las menciones es letra por letra del puente', () => {
    const citada = md(4291).match(/"([^"]+)"/g)?.at(-1)?.replace(/"/g, '') ?? '';
    expect(citada, ':4291 sigue escribiendo su frase').not.toBe('');
    expect(MENTIONS_OUTSIDE_CHAT).toBe(citada);
  });

  it('el atajo vacío es la página cerrada, no un viaje de menos', () => {
    const linea = md(4292);
    expect(linea).toContain('query.trim().isEmpty()&&filter.isEmpty()');
    expect(linea).toContain('new JSONObject().put("messages",new JSONArray())');
    expect(linea).toContain('put("nextOffset","")');
    expect(linea).toContain('put("total",0)');
    expect(EMPTY_SEARCH).toEqual({ messages: [], nextOffset: '', total: 0 });
  });

  it('la página del puente son cincuenta filas', () => {
    expect(md(4293)).toContain('search.limit=50');
    expect(md(4293)).toContain('search.chatList=null');
    expect(SEARCH_PAGE).toBe(50);
  });

  it('los dos nombres de filtro salen de `messageFilter`', () => {
    expect(md(182)).toContain('case "":return null;');
    expect(md(193)).toContain('case "mentions":return new TdApi.SearchMessagesFilterMention();');
    expect(FILTER_EMPTY).toBe('searchMessagesFilterEmpty');
    expect(FILTER_MENTION).toBe('searchMessagesFilterMention');
  });
});

describe('el tope de las conversaciones que faltan', () => {
  const msg = (chatId: string) => ({ _: 'message', chat_id: chatId });

  it('`missingChats` copia las tres condiciones de `:4298`', () => {
    expect(md(4299)).toContain('session.chat(message.chatId)==null');
    expect(md(4299)).toContain('!missing.contains(message.chatId)');
    expect(md(4299)).toContain('missing.size()<20');
    expect(SEARCH_CHAT_LIMIT).toBe(20);
    const todoConocido = missingChats([msg('1'), msg('2')], () => true);
    expect(todoConocido, 'lo que ya está en el cache no cuenta').toEqual([]);
    expect(missingChats([msg('1'), msg('2'), msg('1')], () => false), 'sin repetir').toEqual(['1', '2']);
    expect(missingChats(Array.from({ length: 30 }, (_, i) => msg(String(i))), () => false).length, 'el techo').toBe(20);
  });

  it('lo que pasa del techo se queda sin nombre, como en el puente', () => {
    const filas = Array.from({ length: 25 }, (_, i) => msg(String(i)));
    const pidieron: string[] = [];
    return searchTitles(filas, {
      known: () => false,
      of: async (chatId: string) => { pidieron.push(chatId); return { _: 'chat', id: chatId, title: `Chat ${chatId}` }; },
    }).then(titles => {
      expect(pidieron.length, 'veinte viajes, ni uno más').toBe(20);
      expect(titles.size, 'la vigésimo primera fila no tiene título').toBe(20);
      expect(titles.get('24'), 'la fila fuera del tope no se nombra').toBeUndefined();
    });
  });

  it('las ya cacheadas no gastan viaje y no comen el tope', () => {
    const filas = [msg('1'), msg('2'), msg('3'), msg('4')];
    const pidieron: string[] = [];
    return searchTitles(filas, {
      known: chatId => chatId === '1' || chatId === '2',
      of: async (chatId: string) => { pidieron.push(chatId); return { _: 'chat', id: chatId, title: `Chat ${chatId}` }; },
    }).then(titles => {
      expect(pidieron, 'las dos conocidas también se leen, pero por el cache').toEqual(['1', '2', '3', '4']);
      expect([...titles.values()], 'el orden de la página es el de las filas').toEqual(['Chat 1', 'Chat 2', 'Chat 3', 'Chat 4']);
    });
  });

  it('una conversación que cae deja la fila sin nombre y sigue la tanda', async () => {
    const titles = await searchTitles([msg('1'), msg('2')], {
      known: () => false,
      of: async chatId => (chatId === '1' ? undefined : { _: 'chat', id: chatId, title: 'Dos' }),
    });
    expect(md(4306)).toContain('failure->loadSearchChats(ids,index+1,done)');
    expect(titles.get('1'), 'el puente sigue aunque un `loadChat` falle').toBe('');
    expect(titles.get('2')).toBe('Dos');
  });
});

describe('la fila del resultado', () => {
  it('lleva el título de su chat, o la cadena vacía del puente', () => {
    expect(ficha[126]).toContain('JSONObject searchMessage(TdApi.Message message)');
    expect(ficha[128]).toContain('data.put("chatTitle",chat==null?"":chat.title)');
    const titles = new Map([['100', 'Ana']]);
    expect(searchRow({ id: '11', chatId: '100' }, titles)).toEqual({ id: '11', chatId: '100', chatTitle: 'Ana' });
    expect(searchRow({ id: '12', chatId: '300' }, titles).chatTitle, 'sin chat, cadena vacía').toBe('');
  });

  it('no toca ninguna otra coma de la fila', () => {
    const antes = { id: '11', chatId: '100', text: 'hola', web: { quote: { messageId: '9' } } };
    expect(searchRow(antes, new Map([['100', 'Ana']]))).toEqual({ ...antes, chatTitle: 'Ana' });
    expect(searchRow(antes, new Map([['100', 'Ana']])) === antes, 'la fila vieja sigue intacta').toBe(false);
  });
});

describe('lo que la web no copia del puente', () => {
  it('la cuenta no cambia a mitad de la tanda, y por eso no se finge la frase', () => {
    expect(md(4296)).toContain('session.selfId!=owner');
    expect(md(4296)).toContain('"La cuenta cambió."');
    const modulo = java('./web-search.ts').filter(fila => !/^\s*(\/\/|\/?\*)/.test(fila)).join('\n');
    expect(modulo, 'aquí no hay guarda de cuenta').not.toContain('La cuenta cambió');
    expect(java('./web-search.ts').join('\n')).toContain('la sesión web muere con su cuenta');
  });

  it('el filtro vacío se pide por su nombre, no con un nulo', () => {
    const modulo = java('./web-operations.ts');
    expect(modulo[242]).toContain("const FILTERS: Record<string, string> = {");
    expect(modulo[253]).toContain("''");
    expect(FILTER_EMPTY).toBe('searchMessagesFilterEmpty');
  });
});
