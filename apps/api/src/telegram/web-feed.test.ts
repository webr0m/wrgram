import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CHAT_SCAN, CHANNEL_LIMIT, FEED_ACCOUNT, PER_CHANNEL, ROW_LIMIT, ROW_TEXT, feedRow, isChannelChat, mergeFeed } from './web-feed';

const java = (ruta: string) => readFileSync(new URL(ruta, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const bridge = java('../../../mobile/android/app/src/main/java/cc/webrom/wrgram/NativeBridge.java');
const session = java('../../../mobile/android/app/src/main/java/cc/webrom/wrgram/TdSession.java');
const modulo = readFileSync(new URL('./web-feed.ts', import.meta.url), 'utf8');

/** La frase literal que una línea del puente escribe, sin copiarla a mano en la prueba. */
function frase(de: number, hasta = de): string {
  const trozo = bridge.slice(de - 1, hasta).join('\n');
  const hallada = /"([^"]*)"/.exec(trozo);
  expect(hallada, `NativeBridge.java:${de} no escribe una frase`).toBeTruthy();
  return hallada![1];
}

/**
 * Ronda DE: el módulo que arma el feed de canales, comprobado contra `feedChannels` y su recorrido
 * escalonado. Las cuatro cifras del puente (`:4313`, `:4335`, `:4322`, `:4329`), las cinco claves de la
 * fila (`:4328-4329`), el orden antes que el corte (`:4321`/`:4322`) y las dos guardas de cuenta
 * (`:4319`) se leen de las líneas que los escriben.
 */
describe('ronda DE · los topes del puente son los del módulo', () => {
  it('las cuatro cifras están en las líneas que la portada dice', () => {
    // `channels.size()>=25`, el último argumento del constructor de búsqueda, `merged.size()>80` y el `limit(...,300)`.
    expect(bridge[4312]).toContain('channels.size()>=25');
    expect(bridge[4334]).toContain(',0,0,3,new TdApi.SearchMessagesFilterEmpty());');
    expect(bridge[4321]).toContain('merged.size()>80');
    expect(bridge[4328]).toContain('NativeSnapshot.limit(TdSession.text(message),300)');
    expect([CHANNEL_LIMIT, PER_CHANNEL, ROW_LIMIT, ROW_TEXT]).toEqual([25, 3, 80, 300]);
  });

  it('la cota de 200 chats es propia de la web y la portada lo dice', () => {
    // `:4309` recorre la lista ya cargada del dispositivo; aquí hay que pedírsela a Telegram y eso necesita un tope.
    expect(bridge[4309]).toContain('session.chatList("")');
    expect(CHAT_SCAN).toBe(200);
    expect(modulo).toContain('Android recorre su lista ya cargada (`:4310`)');
  });

  it('canal es el supergrupo marcado como canal', () => {
    expect(bridge[4310]).toContain('TdApi.ChatTypeSupergroup');
    expect(bridge[4310]).toContain('.isChannel');
    expect(isChannelChat({ _: 'chat', type: { _: 'chatTypeSupergroup', is_channel: true } })).toBe(true);
  });

  it.each([
    ['privado', { _: 'chatTypePrivate', user_id: '9' }],
    ['grupo básico', { _: 'chatTypeBasicGroup', basic_group_id: '4' }],
    ['supergrupo de chat', { _: 'chatTypeSupergroup', supergroup_id: '4', is_channel: false }],
    ['lista de difusión', { _: 'chatTypeBroadcast' }],
    ['sin tipo', null],
    ['chat desconocido', undefined],
  ])('lo que es %s no entra en el feed', (_nombre, type) => {
    expect(isChannelChat(type === undefined ? undefined : { _: 'chat', id: '1', type })).toBe(false);
  });

  it('el supergrupo sin el campo decide que no es canal', () => {
    expect(isChannelChat({ _: 'chat', type: { _: 'chatTypeSupergroup' } })).toBe(false);
  });
});

describe('ronda DE · la fila', () => {
  const chat = { _: 'chat', id: '201', title: 'Canal de pruebas', type: { _: 'chatTypeSupergroup', is_channel: true } };
  const mensaje = (over: Record<string, any> = {}) => ({
    _: 'message', id: 11, chat_id: '201', date: 1_700_000_300,
    content: { _: 'messageText', text: { text: 'Publicación' } }, ...over,
  });

  it('son exactamente las cinco claves que arma el puente', () => {
    const clave = /object\("(\w+)"/.exec(bridge.slice(4326, 4328).join(''))![1];
    expect(clave).toBe('chatId');
    expect(Object.keys(feedRow(chat, mensaje()))).toEqual(['chatId', 'messageId', 'title', 'text', 'date']);
  });

  it('los dos identificadores viajan en texto', () => {
    // `:4327` escribe `Long.toString(...)`, igual que las Stars en `UnsentMessages.java:65`.
    expect(bridge[4327]).toContain('Long.toString(message.chatId)');
    expect(bridge[4327]).toContain('Long.toString(message.id)');
    const fila = feedRow(chat, mensaje({ chat_id: 9007199254740991, id: 9007199254740990 }));
    expect(fila.chatId).toBe('9007199254740991');
    expect(fila.messageId).toBe('9007199254740990');
  });

  it('el título sale del chat y la fecha del mensaje', () => {
    const fila = feedRow({ ...chat, title: 'Otro nombre' }, mensaje({ chat_id: '999', date: 1_600_000_000 }));
    expect(fila.title).toBe('Otro nombre');
    expect(fila.date).toBe(1_600_000_000);
    // El identificador de la fila es el del mensaje, no el del chat que se pasó: el puente pregunta `message.chatId`.
    expect(fila.chatId).toBe('999');
  });

  it('sin chat_id en el mensaje queda el del chat, y sin id el texto vacío', () => {
    expect(feedRow(chat, mensaje({ chat_id: undefined })).chatId).toBe('201');
    expect(feedRow(chat, mensaje({ id: undefined })).messageId).toBe('');
    expect(feedRow(chat, { _: 'message' }).date).toBe(0);
    expect(feedRow({ _: 'chat', id: '1' }, mensaje()).title).toBe('');
  });

  it('el texto se recorta con puntos suspensivos, como `NativeSnapshot.limit`', () => {
    expect(bridge[4328]).toContain('NativeSnapshot.limit');
    expect(feedRow(chat, mensaje({ content: { _: 'messageText', text: { text: 'x'.repeat(301) } } })).text).toBe(`${'x'.repeat(300)}…`);
    expect(feedRow(chat, mensaje({ content: { _: 'messageText', text: { text: 'x'.repeat(300) } } })).text).toHaveLength(300);
  });

  it('un canal sin publicación útil no deja la fila en blanco', () => {
    // `extractContent` traduce lo que el mensaje no dice; en Android `TdSession.text` escribe el texto tal cual.
    expect(session[1384]).toContain('return ((TdApi.MessageText) message.content).text.text;');
    expect(feedRow(chat, mensaje({ content: { _: 'messageText', text: { text: '' } } })).text).toBe('Mensaje vacío.');
    // Desde la ronda DG la lista dice lo mismo que Android (`TdSession.java:1386`): la foto se ve en la conversación,
    // así que prometer «visualización pendiente» era un hueco que no existía.
    expect(session[1385], 'TdSession.java:1386').toContain('instanceof TdApi.MessagePhoto');
    expect(session[1385]).toContain('?\"Foto\"');
    expect(feedRow(chat, mensaje({ content: { _: 'messagePhoto' } })).text).toBe('Foto');
    expect(feedRow(chat, mensaje({ content: { _: 'messagePhoto', caption: { text: { text: 'Con pie' } } } })).text).toBe('Con pie');
  });
});

describe('ronda DE · ordenar va antes que recortar', () => {
  const post = (chatId: string, id: number, date: number) => ({ _: 'message', id, chat_id: chatId, date });

  it('primero la fecha, después el corte: caen las más viejas', async () => {
    const viejas = Array.from({ length: 60 }, (_v, i) => post('1', 100 + i, 1_000 + i));
    const nuevas = Array.from({ length: 60 }, (_v, i) => post('2', 200 + i, 5_000 + i));
    const merged = mergeFeed([...viejas, ...nuevas]);
    expect(merged).toHaveLength(80);
    expect(merged[0].id).toBe(259);
    expect(merged.at(-1)!.id).toBe(140);
    // Si el corte fuera antes del orden, la lista 1 desaparecería entera: aquí pierde solo por ser más vieja.
    expect(merged.some(message => String(message.chat_id) === '1')).toBe(true);
  });

  it('el empate a fecha lo resuelve el orden de la lista, y se queda como estaba', () => {
    const merged = mergeFeed([post('2', 21, 900), post('1', 11, 900), post('3', 31, 900), post('1', 12, 950)]);
    expect(merged.map(message => message.id)).toEqual([12, 21, 11, 31]);
  });

  it('no toca el acumulador: lo que pasa el recorrido sigue en su orden', () => {
    const original = [post('1', 11, 100), post('2', 21, 900)];
    expect(mergeFeed(original).map(message => message.id)).toEqual([21, 11]);
    expect(original.map(message => message.id)).toEqual([11, 21]);
  });

  it('pocos mensajes y ninguno se pierde', () => {
    expect(mergeFeed([post('1', 11, 100)])).toHaveLength(1);
    expect(mergeFeed([])).toEqual([]);
  });
});

describe('ronda DE · la frase de la cuenta y la que no se copia', () => {
  it('el puente corta el recorrido cuando cambia la cuenta', () => {
    expect(bridge[4318]).toContain('session.selfId!=owner');
    expect(FEED_ACCOUNT).toBe(frase(4319));
  });

  it('la frase del `catch` no está copiada, y la portada dice por qué', () => {
    // `:4331` es el `catch` que en Java cubre el `JSONArray.put`; armar una fila no puede fallar aquí.
    expect(bridge[4331]).toContain('catch(Exception ignored)');
    expect(frase(4332)).toBe('No se pudo preparar el feed.');
    expect(modulo).not.toMatch(/=\s*'No se pudo preparar el feed\.'/);
    expect(modulo).toContain('no está copiada');
  });
});

describe('ronda DE · los rangos citados en la portada cierran donde dicen', () => {
  // La portada escribe el nombre del archivo una sola vez y luego abrevia con `:NNNN-HHHH`, así que los rangos se buscan sueltos.
  const rangos = [...modulo.matchAll(/(?<![\w.-])(\d{4})-(\d{4})(?!\d)/g)].map(bus => [Number(bus[1]), Number(bus[2])]);
  const metodos = rangos.filter(([de]) => de <= 4318 && de >= 4307);
  const sueltos = [...modulo.matchAll(/NativeBridge\.java:(\d+)(?![\d-])/g)].map(bus => Number(bus[1]));

  it('la portada cita dos rangos de método, tres de sentencia y tres líneas sueltas', () => {
    expect(rangos).toEqual([[4307, 4317], [4318, 4340], [4328, 4329], [4321, 4322], [4326, 4329]]);
    expect(metodos).toEqual([[4307, 4317], [4318, 4340]]);
    expect(sueltos).toEqual([4313, 4319, 4311]);
  });

  it.each(metodos)('el rango %d-%d abre en una firma y cierra en su llave', (de, hasta) => {
    expect(bridge[de - 1], `NativeBridge.java:${de}`).toMatch(/private void (feedChannels|feedChannelStep)\(/);
    expect(bridge[hasta - 1].trim(), `NativeBridge.java:${hasta} no cierra el método`).toBe('}');
  });

  it('los tres rangos de sentencia dicen lo que la portada les atribuye', () => {
    // `:4320-4321` es ordenar y luego recortar; `:4325-4328` es la fila entera, de la lectura del chat al `date`.
    expect(bridge[4327]).toContain('rows.put(object("chatId"');
    expect(bridge[4328]).toContain('"date",message.date));');
    expect(bridge[4320]).toContain('merged.sort((a,b)->Long.compare(b.date,a.date));');
    expect(bridge[4321]).toContain('merged.size()>80');
    expect(bridge[4325]).toContain('TdApi.Chat chat=session.chat(message.chatId);');
    expect(bridge[4328].trim().endsWith(');'), 'el rango de la fila cierra en su llamada').toBe(true);
  });

  it('las líneas sueltas apuntan a lo que la portada les atribuye', () => {
    const pistas = ['chatList', 'isChannel', 'channels.size()>=25', 'isEmpty', 'selfId!=owner', 'merged.sort',
      'merged.size()>80', ',0,0,3,', 'session.chat(', 'chat==null', 'object("chatId"', 'limit(TdSession.text(message),300)'];
    for (const linea of sueltos) {
      const texto = bridge[linea - 1];
      expect(texto, `NativeBridge.java:${linea} está vacía`).not.toBe('');
      expect(pistas.some(pista => texto.includes(pista)), `NativeBridge.java:${linea} no habla del feed`).toBe(true);
    }
  });
});
