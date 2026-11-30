import { describe, expect, it } from 'vitest';
import { messageRow } from '@wrgram/telegram';
import { mapTdMessage } from './tdlib';
import { type TdValue } from './web-text';
import {
  ALBUM_BACK, ALBUM_FAILED, ALBUM_GONE, ALBUM_MIN, ALBUM_MISSING, ALBUM_NO_ALBUM, ALBUM_PAGE, ALBUM_TEMPORAL,
  albumIdOf, albumItems, albumMembers, loadAlbum,
} from './web-album';

/**
 * La ronda FC baja al gateway la chapa del álbum: `NativeSnapshot.java:157` la escribe y `NativeBridge.java:4066-4071`
 * la responde. `albumIdOf` espeja esa línea, `albumMembers` junta las dos ventanas en el orden del `TreeMap` con el
 * filtro de `addAlbum:4072`, `albumItems` arma la pareja `object("id",String.valueOf(item.id),"text",dto.caption(item))`
 * y `loadAlbum` recorre el método entero con sus cuatro negativas.
 */

const pieza = (id: number | string, album: number | string | undefined, caption?: string, over: Record<string, unknown> = {}): TdValue => ({
  _: 'message', id, chat_id: '100', media_album_id: album,
  content: { _: 'messagePhoto', photo: { _: 'photo', id: 1 }, ...(caption === undefined ? {} : { caption: { _: 'formattedText', text: caption } }) },
  ...over,
});

const invoca = (plan: Record<string, unknown> | ((query: TdValue) => unknown)) => {
  const calls: TdValue[] = [];
  const invoke = async (query: TdValue) => {
    calls.push(query);
    const respuesta = typeof plan === 'function' ? plan(query) : query._ === 'getMessage' ? plan.getMessage : plan.getChatHistory;
    if (respuesta instanceof Error) throw respuesta;
    return (respuesta ?? {}) as TdValue;
  };
  return { invoke, calls };
};

describe('la chapa de la fila, que es `NativeSnapshot.java:157`', () => {
  it('un id de 64 bits viaja en texto, en las dos formas que trae la sesión', () => {
    expect(albumIdOf({ media_album_id: 71 })).toBe('71');
    expect(albumIdOf({ media_album_id: '9007199254740993' })).toBe('9007199254740993');
  });

  it('el cero del puente no escribe la clave', () => {
    expect(albumIdOf({ media_album_id: 0 })).toBeUndefined();
    expect(albumIdOf({ media_album_id: '0' })).toBeUndefined();
    expect(albumIdOf({})).toBeUndefined();
    expect(albumIdOf(undefined)).toBeUndefined();
  });

  it('lo que no es un id largo no se inventa', () => {
    expect(albumIdOf({ media_album_id: 9007199254740993 })).toBeUndefined();
    expect(albumIdOf({ media_album_id: -4 })).toBeUndefined();
    expect(albumIdOf({ media_album_id: 'álbum' })).toBeUndefined();
    expect(albumIdOf({ media_album_id: 4.5 })).toBeUndefined();
  });

  it('la fila real la lleva y la pantalla la lee', () => {
    const row = messageRow(mapTdMessage(pieza(5, 71, 'El pie'), '9', 'Bruno') as never);
    expect(row.albumId).toBe('71');
  });

  it('un mensaje sin chapa no la escribe, y el contenido temporal tampoco la hereda', () => {
    expect(messageRow(mapTdMessage(pieza(5, 0, 'x'), '9', 'Bruno') as never).albumId).toBeUndefined();
    expect(messageRow(mapTdMessage(pieza(5, 71, 'x', { self_destruct_type: { _: 'selfDestructTypeTimed', ttl: 5 } }), '9', 'Bruno') as never).albumId).toBeUndefined();
  });
});

describe('la junta de las dos ventanas, con su `TreeMap`', () => {
  it('mezcla las dos tandas y las ordena por id de mensaje', () => {
    const juntas = albumMembers([pieza(9, 71), pieza(7, 71)], [pieza(8, 71)], '71');
    expect(juntas.map(item => String(item.id))).toEqual(['7', '8', '9']);
  });

  it('una pieza que viene repetida en las dos ventanas cuenta una sola vez', () => {
    const doble = pieza(9, 71, 'El pie');
    expect(albumMembers([doble], [doble, pieza(10, 71)], '71').map(item => String(item.id))).toEqual(['9', '10']);
  });

  it('lo que no es de ese álbum, y los huecos, se quedan fuera', () => {
    expect(albumMembers([pieza(6, 72), pieza(7, undefined), null as never, pieza(8, 71)], undefined, '71').map(item => String(item.id))).toEqual(['8']);
    expect(albumMembers([pieza('8', '71')], [], '71').map(item => String(item.id))).toEqual(['8']);
  });

  it('una respuesta que no es lista no rompe la junta', () => {
    expect(albumMembers({} as never, 'no' as never, '71')).toEqual([]);
  });

  it('las dos ventanas del puente son de diez, retrocediendo nueve', () => {
    expect([ALBUM_BACK, ALBUM_PAGE, ALBUM_MIN]).toEqual([-9, 10, 2]);
  });
});

describe('las parejas que recorre `App.tsx:1097`', () => {
  it('el id sale en texto y el pie tal cual lo escribe el contenido', () => {
    expect(albumItems([pieza(11, 71, 'Primer plano'), pieza('12', 71)])).toEqual([{ id: '11', text: 'Primer plano' }, { id: '12', text: '' }]);
  });

  it('un miembro en cuenta atrás presta la reserva de `caption:482`', () => {
    expect(albumItems([pieza(11, 71, 'x', { self_destruct_type: { _: 'selfDestructTypeTimed', ttl: 4 } })])[0].text).toBe(ALBUM_TEMPORAL);
    expect(albumItems([pieza(12, 71, 'x', { ephemeral_content: {} })])[0].text).toBe(ALBUM_TEMPORAL);
  });

  it('los cinco contenidos con pie del puente lo leen, y un texto no tiene ninguno', () => {
    const conPie = (kind: string) => albumItems([{ _: 'message', id: 3, media_album_id: 71, content: { _: kind, caption: { _: 'formattedText', text: 'Pie' } } }])[0].text;
    for (const kind of ['messagePhoto', 'messageVideo', 'messageAnimation', 'messageDocument', 'messageAudio']) expect(conPie(kind)).toBe('Pie');
    expect(albumItems([{ _: 'message', id: 3, media_album_id: 71, content: { _: 'messageText', text: { _: 'formattedText', text: 'No es pie' } } }])[0].text).toBe('');
  });
});

describe('la lectura, con sus cuatro negativas', () => {
  const mensajes = [pieza(20, 71, 'Uno'), pieza(21, 71, 'Dos'), pieza(22, 71)];

  it('un mensaje que ya no está se niega antes de gastar las dos ventanas', async () => {
    const { invoke, calls } = invoca({ getMessage: {} });
    await expect(loadAlbum(invoke, '100', 21)).rejects.toMatchObject({ statusCode: 404, message: ALBUM_GONE });
    expect(calls).toHaveLength(1);
  });

  it('un mensaje sin chapa se niega con su propia frase, y tampoco consulta historia', async () => {
    const { invoke, calls } = invoca({ getMessage: pieza(21, 0, 'x') });
    await expect(loadAlbum(invoke, '100', 21)).rejects.toMatchObject({ statusCode: 400, message: ALBUM_NO_ALBUM });
    expect(calls).toHaveLength(1);
  });

  it('las dos ventanas son las del puente, con el mensaje pedido como ancla', async () => {
    const { invoke, calls } = invoca({ getMessage: pieza(21, 71, 'Dos'), getChatHistory: { messages: mensajes } });
    await loadAlbum(invoke, '100', 21); expect(calls[0]).toEqual({ _: 'getMessage', chat_id: '100', message_id: 21 });
    expect(calls.slice(1)).toEqual([
      { _: 'getChatHistory', chat_id: '100', from_message_id: 21, offset: -9, limit: 10, only_local: false },
      { _: 'getChatHistory', chat_id: '100', from_message_id: 21, offset: 0, limit: 10, only_local: false },
    ]);
  });

  it('la respuesta son las parejas ordenadas, no filas proyectadas', async () => {
    const { invoke } = invoca({ getMessage: pieza(21, 71, 'Dos'), getChatHistory: { messages: [pieza(23, 71, 'Tres'), mensajes[0], mensajes[1], mensajes[2]] } });
    expect(await loadAlbum(invoke, '100', 21)).toEqual([{ id: '20', text: 'Uno' }, { id: '21', text: 'Dos' }, { id: '22', text: '' }, { id: '23', text: 'Tres' }]);
  });

  it('una junta de menos de dos piezas se niega como en Android', async () => {
    const { invoke } = invoca({ getMessage: pieza(21, 71, 'Dos'), getChatHistory: { messages: [pieza(21, 71, 'Dos')] } });
    await expect(loadAlbum(invoke, '100', 21)).rejects.toMatchObject({ statusCode: 404, message: ALBUM_MISSING });
    const vacia = invoca({ getMessage: pieza(21, 71, 'Dos'), getChatHistory: { messages: [] } });
    await expect(loadAlbum(vacia.invoke, '100', 21)).rejects.toMatchObject({ statusCode: 404, message: ALBUM_MISSING });
  });

  it('armar la lista es lo que cubre el `catch` de `:4070`', async () => {
    const roto = pieza(20, 71, 'Uno');
    Object.defineProperty(roto, 'self_destruct_type', { get() { throw new Error('TDLib devolvió otra cosa'); } });
    const { invoke } = invoca({ getMessage: pieza(21, 71, 'Dos'), getChatHistory: { messages: [roto, pieza(21, 71, 'Dos')] } });
    await expect(loadAlbum(invoke, '100', 21)).rejects.toMatchObject({ statusCode: 502, message: ALBUM_FAILED });
  });

  it('un fallo de Telegram al pedir el mensaje no se disfraza de álbum vacío', async () => {
    const { invoke } = invoca({ getMessage: new Error('MESSAGE_ID_INVALID') });
    await expect(loadAlbum(invoke, '100', 21)).rejects.toThrow('MESSAGE_ID_INVALID');
  });

  it('las cuatro frases son las del puente, letra por letra', () => {
    expect(ALBUM_GONE).toBe('El mensaje ya no está disponible.');
    expect(ALBUM_NO_ALBUM).toBe('Este mensaje no pertenece a un álbum.');
    expect(ALBUM_MISSING).toBe('No se encontraron los elementos del álbum.');
    expect(ALBUM_FAILED).toBe('No se pudo consultar el álbum.');
  });
});
