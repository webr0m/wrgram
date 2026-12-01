import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FEED_CHANNELS, FEED_PER_CHANNEL, FEED_ROWS, FEED_TEXT, feedChats, feedRows, isFeedChannel } from './channelFeedModel';
import { DESKTOP_AVAILABLE, DESKTOP_PENDING } from './desktopScope';
import { recorte } from './agujas';

/**
 * Ronda DE: el feed de canales, del brazo web a la tarjeta que ya existía.
 *
 * **Qué faltaba.** La pantalla estaba escrita desde la ronda E: `ChannelFeed.tsx` pide `feed.channels` (línea 35),
 * el menú lo sigue ofreciendo (`App.tsx:1267`) y `contract.ts:203` declara la fila con sus cinco claves. Lo que no
 * existía era el brazo, así que la tarjeta respondía siempre «No se pudo cargar el feed de canales.». Android sí lo
 * arma: `NativeBridge.java:4306-4316` escoge los canales de la lista principal y `:4317-4339` recorre uno por uno,
 * tres publicaciones cada uno, y junta todo en una lista cronológica de ochenta filas.
 *
 * **Qué se prueba aquí.** Que el nombre está declarado y cableado una sola vez en las tres capas, que la forma de la
 * fila web es exactamente la que mira la pantalla, que el brazo no le pregunta al visitante qué lista de chats leer,
 * y que cada número citado de la portada señala hoy la línea java que afirma.
 */

const text = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const rows = (path: string) => text(path).split(/\r?\n/);
const javaDir = '../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const puente = rows(`${javaDir}NativeBridge.java`);
const politica = text(`${javaDir}BridgePolicy.java`);
const modulo = text('../../api/src/telegram/web-feed.ts');
const brazos = text('../../api/src/telegram/web-operations.ts');
const despacho = text('../../api/src/telegram/rpc.ts');
const borde = text('../../edge/src/index.ts');
const navegador = text('./web-browser.ts');
const criba = text('../../../scripts/check-web-parity.mjs');
const pantalla = text('./ChannelFeed.tsx');
const contrato = text('./contract.ts');
const menu = rows('./App.tsx');

const NOMBRE = 'feed.channels';
/** Las cinco claves de `NativeBridge.java:4327-4328`, que son las que lee `ChannelFeed.tsx`. */
const CLAVES = ['chatId', 'messageId', 'title', 'text', 'date'];
/** El cuerpo del brazo web, desde su `case` hasta la llave que lo cierra. */
const brazo = (() => {
  const inicio = brazos.indexOf(`    case '${NOMBRE}': {`);
  expect(inicio, 'el brazo del feed no está en web-operations.ts').toBeGreaterThan(-1);
  return recorte(brazos, inicio, '\n    }');
})();

describe('ronda DE · el nombre existe una sola vez en cada capa', () => {
  const lista = (() => {
    const bloque = /export const WEB_METHODS = \[([\s\S]*?)\] as const/.exec(despacho)?.[1] ?? '';
    return [...bloque.matchAll(/'([a-zA-Z.]+)'/g)].map(match => match[1]);
  })();

  it('está en la agenda del despacho, con un solo brazo en cada capa', () => {
    expect(lista).toContain(NOMBRE);
    expect(lista.filter(valor => valor === NOMBRE)).toHaveLength(1);
    expect(despacho.split(`case '${NOMBRE}': return session.webOperation`).length - 1).toBe(1);
    expect(brazos.split(`case '${NOMBRE}':`).length - 1).toBe(1);
  });

  it('Android lo declara y el puente lo delega', () => {
    expect(politica).toContain(`"${NOMBRE}"`);
    expect(puente[815]).toContain(`case "${NOMBRE}":feedChannels(a);break;`);
  });

  it('la criba conoce el módulo nuevo y lo tiene en su orden', () => {
    expect(criba).toContain('apps/api/src/telegram/web-feed.ts');
    // La criba barre `web-operations.ts` primero y después los módulos alfabéticos: ahí es donde tiene que caer `web-feed.ts`.
    const orden = [...criba.matchAll(/apps\/api\/src\/telegram\/(web-[a-z-]+\.ts)/g)].map(match => match[1]).filter(nombre => nombre !== 'web-operations.ts');
    expect(orden).toEqual([...orden].sort());
    expect(orden.indexOf('web-feed.ts')).toBe(orden.indexOf('web-extras.ts') + 1);
  });

  it('no es un transporte prestado: ni navegador, ni borde', () => {
    expect(navegador.includes(`'${NOMBRE}'`)).toBe(false);
    expect(borde.includes(`'${NOMBRE}'`)).toBe(false);
  });

  it('el borde promete tantos métodos RPC como la lista', () => {
    expect(Number(/const TG_METODOS = (\d+)/.exec(borde)?.[1])).toBe(lista.length);
  });
});

describe('ronda DE · la fila web es la fila que pinta la pantalla', () => {
  const declaradas = (fuente: string, nombre: string): string[] => {
    const cuerpo = new RegExp(`export (?:type|interface) ${nombre}[^{]*\\{([^}]*)\\}`).exec(fuente)?.[1] ?? '';
    return [...cuerpo.matchAll(/([a-zA-Z]+)\s*:/g)].map(match => match[1]);
  };

  it('las cinco claves son las mismas en Java, en el módulo, en el contrato y en la tarjeta', () => {
    expect(CLAVES).toEqual(['chatId', 'messageId', 'title', 'text', 'date']);
    expect(declaradas(modulo, 'FeedRow')).toEqual(CLAVES);
    expect(declaradas(contrato, 'FeedEntry')).toEqual(CLAVES);
    expect(contrato.split(/\r?\n/)[202]).toContain('export type FeedEntry');
    expect(puente[4326]).toContain('object("chatId"');
    expect(puente[4327]).toContain('"date",message.date));');
  });

  it('la tarjeta mira exactamente esas claves y ninguna cruda de TDLib', () => {
    for (const clave of CLAVES) expect(pantalla, clave).toContain(`.${clave}`);
    expect(pantalla).not.toMatch(/chat_id|message_id|sending_state/);
    expect(pantalla).toContain(`request.current<FeedEntry[]>('${NOMBRE}')`);
  });

  it('el brazo tampoco asoma claves crudas al navegador', () => {
    expect(brazo).toContain('feedRow(chat, message)');
    expect(brazo).not.toMatch(/return \{ _:/);
    expect(brazo).not.toContain('chat_id: params');
  });
});

describe('ronda DE · el visitante no decide qué se lee', () => {
  it('el brazo no lee parámetro alguno: la lista es la principal y el tope es del puente', () => {
    // `NativeBridge.java:4309` recorre `session.chatList("")`, la principal, pase lo que se esté mirando.
    expect(puente[4308]).toContain('session.chatList("")');
    expect(brazo).not.toContain('params');
    expect(brazo).toContain("chat_list: { _: 'chatListMain' }");
    expect(brazo.match(/chat_list: \{ _: 'chatListMain' \}/g)).toHaveLength(2);
    expect(brazo).toContain('limit: CHAT_SCAN');
    expect(modulo).toContain('export const CHAT_SCAN = 200;');
  });

  it('la búsqueda va sin texto, sin remitente y con el filtro vacío de Android', () => {
    expect(puente[4333]).toContain('new TdApi.SearchChatMessages(channels.get(index).id,null,"",null,0,0,3,new TdApi.SearchMessagesFilterEmpty());');
    expect(brazo).toContain("_: 'searchChatMessages', chat_id: chat, query: '', sender_id: null, topic_id: null,");
    expect(brazo).toContain('from_message_id: 0, offset: 0, limit: PER_CHANNEL, filter: { _: \'searchMessagesFilterEmpty\' }');
  });

  it('el canal que falla no tumba el feed, como en el `failure` de Android', () => {
    expect(puente[4337]).toContain('failure->feedChannelStep(channels,index+1,merged,owner,answer)');
    expect(brazo).toContain('}).catch(() => undefined);');
    expect(brazo).toContain('for (const message of found?.messages ?? [])');
  });

  it('la cuenta que cambia a mitad del corte se niega con la frase del puente', () => {
    expect(puente[4317]).toContain('if(!currentAccount()||session.selfId!=owner){answer.fail("La cuenta cambió.");return;}');
    expect(modulo).toContain("export const FEED_ACCOUNT = 'La cuenta cambió.';");
    expect(brazo).toContain('if (context.selfId() !== owner) invalid(FEED_ACCOUNT);');
  });

  it('sin canales la respuesta es una lista vacía, no un error', () => {
    expect(puente[4313]).toContain('if(channels.isEmpty()){answer.ok(new JSONArray());return;}');
    expect(brazo).toContain('if (channels.size === 0) return [];');
  });
});

describe('ronda DE · cada número citado señala hoy la línea que afirma', () => {
  const anchors: Record<string, string> = {
    'NativeBridge.java:816': 'case "feed.channels":feedChannels(a);break;',
    'NativeBridge.java:4306': 'private void feedChannels(Answer answer){',
    'NativeBridge.java:4309': 'for(TdApi.Chat chat:session.chatList("")){',
    'NativeBridge.java:4310': '!((TdApi.ChatTypeSupergroup)chat.type).isChannel',
    'NativeBridge.java:4312': 'if(channels.size()>=25)break;',
    'NativeBridge.java:4314': 'if(channels.isEmpty()){answer.ok(new JSONArray());return;}',
    'NativeBridge.java:4315': 'feedChannelStep(channels,0,new ArrayList<>(),session.selfId,answer);',
    'NativeBridge.java:4317': 'private void feedChannelStep(',
    'NativeBridge.java:4318': 'if(!currentAccount()||session.selfId!=owner){answer.fail("La cuenta cambió.");return;}',
    'NativeBridge.java:4320': 'merged.sort((a,b)->Long.compare(b.date,a.date));',
    'NativeBridge.java:4321': 'if(merged.size()>80)merged.subList(80,merged.size()).clear();',
    'NativeBridge.java:4325': 'TdApi.Chat chat=session.chat(message.chatId);',
    'NativeBridge.java:4326': 'if(chat==null)continue;',
    'NativeBridge.java:4327': 'rows.put(object("chatId",Long.toString(message.chatId),"messageId",Long.toString(message.id),"title",chat.title,',
    'NativeBridge.java:4328': '"text",NativeSnapshot.limit(TdSession.text(message),300),"date",message.date));',
    'NativeBridge.java:4334': 'TdApi.SearchChatMessages search=new TdApi.SearchChatMessages(channels.get(index).id,null,"",null,0,0,3,new TdApi.SearchMessagesFilterEmpty());',
    'NativeBridge.java:4338': '},failure->feedChannelStep(channels,index+1,merged,owner,answer));',
  };

  it.each(Object.entries(anchors))('%s', (cita, aguja) => {
    expect(puente[Number(cita.split(':')[1]) - 1], cita).toContain(aguja);
  });

  it('las citas del lado web apuntan a lo que hoy afirman', () => {
    expect(rows('../../api/src/telegram/rpc.ts')[13]).toContain(`'${NOMBRE}'`);
    expect(rows('../../api/src/telegram/rpc.ts')[192]).toContain(`case '${NOMBRE}': return session.webOperation(method, params);`);
    expect(rows('../../api/src/telegram/web-operations.ts')[2446]).toContain(`case '${NOMBRE}': {`);
    expect(rows('./ChannelFeed.tsx')[34]).toContain(`('${NOMBRE}')`);
    expect(menu[1269]).toContain('label="Feed de canales"');
    expect(contrato.split(/\r?\n/)[202]).toContain('export type FeedEntry = { chatId:string; messageId:string; title:string; text:string; date:number }');
  });

  it('los dos rangos java del feed abren en su firma y cierran en su llave', () => {
    for (const [de, hasta] of [[4306, 4316], [4317, 4339]]) {
      expect(puente[de - 1], `NativeBridge.java:${de}`).toMatch(/private void (feedChannels|feedChannelStep)\(/);
      expect(puente[hasta - 1], `NativeBridge.java:${hasta}`).toBeDefined();
      expect(puente[hasta - 1].trim(), `NativeBridge.java:${hasta} no cierra el método`).toBe('}');
    }
    // La portada del módulo cita esos dos rangos: si el puente se mueve, se mueve la cita con él.
    expect(modulo).toContain('`feedChannels` (`NativeBridge.java:4306-4316`)');
    expect(modulo).toContain('`feedChannelStep` (`:4317-4339`)');
  });
});

describe('ronda DE · el espejo del andamio lleva las mismas cifras', () => {
  const canal = (id: string, over: Record<string, unknown> = {}) => ({ id, title: `Canal ${id}`, type: 'channel', ...over });
  const publicacion = (id: string, date: number, text = `Publicación ${id}`) => ({ messageId: id, text, date });

  it('los cuatro números son los del puente, leídos de su línea', () => {
    expect(puente[4311]).toContain('if(channels.size()>=25)break;');
    expect(puente[4320]).toContain('merged.size()>80');
    expect(puente[4327]).toContain(',300)');
    expect(puente[4333]).toContain(',0,0,3,new TdApi.SearchMessagesFilterEmpty());');
    expect([FEED_CHANNELS, FEED_ROWS, FEED_TEXT, FEED_PER_CHANNEL]).toEqual([25, 80, 300, 3]);
  });

  it('canal es lo que la bandeja llama canal, y se recorre en su orden', () => {
    // `:4310` mira `ChatTypeSupergroup.isChannel`, que en la fila de la interfaz llega como `type`.
    expect(isFeedChannel(canal('22') as never)).toBe(true);
    expect(isFeedChannel({ id: '12', title: 'Grupo', type: 'group' } as never)).toBe(false);
    expect(isFeedChannel({ id: '11', title: 'Ana', type: 'private' } as never)).toBe(false);
    const bandeja = [canal('22'), { id: '12', title: 'Grupo', type: 'group' }, canal('25')];
    expect(feedChats(bandeja as never).map(chat => chat.id)).toEqual(['22', '25']);
  });

  it('el tope de 25 canales se corta al recorrer, no después', () => {
    const muchos = Array.from({ length: 40 }, (_v, i) => canal(String(300 + i)));
    expect(feedChats(muchos as never)).toHaveLength(FEED_CHANNELS);
  });

  it('tres publicaciones por canal, y la cuarta se queda fuera', () => {
    const posts = { '22': [publicacion('1', 30), publicacion('2', 20), publicacion('3', 10), publicacion('4', 5)] };
    const filas = feedRows([canal('22')] as never, posts);
    expect(filas.map(fila => fila.messageId)).toEqual(['1', '2', '3']);
  });

  it('la publicación de un chat que no está en la bandeja no pinta fila', () => {
    // `:4325-4326`: el título se pide al chat, y sin chat no hay fila.
    expect(feedRows([], { '22': [publicacion('1', 30)] })).toEqual([]);
  });

  it('la fila tiene las cinco claves y los identificadores en texto', () => {
    const [fila] = feedRows([canal('22')] as never, { '22': [publicacion('9101', 30)] });
    expect(Object.keys(fila)).toEqual(CLAVES);
    expect(fila).toEqual({ chatId: '22', messageId: '9101', title: 'Canal 22', text: 'Publicación 9101', date: 30 });
  });

  it('el texto largo sale recortado a 300 con puntos suspensivos', () => {
    const [fila] = feedRows([canal('22')] as never, { '22': [publicacion('1', 30, 'q'.repeat(301))] });
    expect(fila.text).toBe(`${'q'.repeat(FEED_TEXT)}…`);
  });

  it('ordena por fecha sin importar el canal, y deja dicho que el corte de 80 no muerde', () => {
    const posts: Record<string, { messageId: string; text: string; date: number }[]> = {
      '22': Array.from({ length: 60 }, (_v, i) => publicacion(`a${59 - i}`, 1_059 - i)),
      '25': Array.from({ length: 60 }, (_v, i) => publicacion(`b${59 - i}`, 5_059 - i)),
    };
    const filas = feedRows([canal('22'), canal('25')] as never, posts);
    // La búsqueda devuelve lo más nuevo primero, y `:4334` se queda con las tres primeras: así lo copia el espejo.
    expect(filas).toHaveLength(6);
    expect(filas[0].messageId).toBe('b59');
    expect(filas.map(fila => fila.chatId)).toEqual(['25', '25', '25', '22', '22', '22']);
    expect(FEED_CHANNELS * FEED_PER_CHANNEL).toBeLessThan(FEED_ROWS);
  });
});

describe('ronda DE · el andamio enseña la tarjeta y el escritorio la niega', () => {
  type DesignCall = (method: string, params?: Record<string, unknown>) => Promise<unknown>;
  let call: DesignCall = async () => undefined;
  let aceptar: (next: never) => void = () => undefined;
  let bandeja: Record<string, unknown> = {};

  beforeEach(async () => {
    vi.stubGlobal('window', {});
    vi.resetModules();
    const andamio = await import('./preview');
    const transporte = await import('./bridge');
    aceptar = transporte.acceptState as typeof aceptar;
    bandeja = andamio.fixture as unknown as Record<string, unknown>;
    call = andamio.designRequest as DesignCall;
  });

  const en = (plataforma: string, over: Record<string, unknown> = {}) =>
    aceptar({ ...bandeja, platform: plataforma, ...over } as never);

  it('las tres publicaciones del canal de la bandeja salen con su forma', async () => {
    en('android');
    const filas = await call('feed.channels') as Record<string, unknown>[];
    expect(filas.map(fila => fila.messageId)).toEqual(['9101', '9102', '9103']);
    expect(filas.every(fila => fila.chatId === '22' && fila.title === 'WRGram · Novedades')).toBe(true);
    expect(Object.keys(filas[0])).toEqual(CLAVES);
    expect(filas.map(fila => fila.date)).toEqual([...filas.map(fila => Number(fila.date))].sort((a, b) => b - a));
  });

  it('un canal que no está en la bandeja no deja fila: la tarjeta muestra su vacío', async () => {
    en('android', { chats: (bandeja.chats as { id: string }[]).filter(chat => chat.id !== '22') });
    expect(await call('feed.channels')).toEqual([]);
  });

  it('en escritorio la niega la puerta de BK con la frase del host', async () => {
    en('desktop');
    await expect(call('feed.channels')).rejects.toThrow('No disponible en escritorio (beta): feed.channels');
  });

  it('el aviso de alcance la declara pendiente, que es lo que mide el host', () => {
    const claim = DESKTOP_PENDING.find(item => item.methods.includes('feed.channels'));
    expect(claim?.label).toBe('el feed de últimas publicaciones de tus canales');
    expect(DESKTOP_AVAILABLE.flatMap(item => item.methods)).not.toContain('feed.channels');
  });

  it('el puente le da plazo de recorrido, no el de tres segundos de siempre', async () => {
    const { requestTimeoutMs } = await import('./bridge');
    // Hasta 25 búsquedas encadenadas: 35 s se quedaban cortos y la tarjeta enseñaba su aviso de error.
    expect(requestTimeoutMs('feed.channels')).toBe(120000);
    expect(requestTimeoutMs('messages.search')).toBe(35000);
  });
});
