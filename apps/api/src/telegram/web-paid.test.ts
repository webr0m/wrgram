import { describe, expect, it } from 'vitest';
import { messageRow } from '@wrgram/telegram';
import { mapTdMessage } from './tdlib';
import { paidMediaInfo } from './web-paid';

/**
 * La ronda FD proyecta la ficha de la multimedia de pago: `NativeSnapshot.java:172-181` la escribe con tres claves,
 * `paidMediaPiece:377-384` presta la proyección del mensaje normal para la foto y el vídeo, y `:178` quita el candado
 * solo con esas dos. `paidMediaInfo` espeja el bloque completo: el precio, el candado, la lista en el orden de TDLib,
 * las dos suertes de una pieza inservible y las cuatro formas que la pantalla sabe dibujar.
 */

const MINI = 'aGVsbG8=';
const MINI_URL = 'data:image/jpeg;base64,aGVsbG8=';

const talla = (id: number, width: number, height: number) => ({ width, height, photo: { id, size: width * height, local: { is_downloading_completed: true, path: `/f/${id}` } } });
const foto = (over: Record<string, unknown> = {}) => ({ sizes: [talla(11, 320, 240), talla(12, 1280, 960)], minithumbnail: { data: MINI }, ...over });
const video = (over: Record<string, unknown> = {}) => ({ video: { id: 21, size: 8100, local: { is_downloading_completed: false } }, mime_type: 'video/mp4', file_name: 'clip.mp4', minithumbnail: { data: MINI }, ...over });

const ficha = (media: unknown, star = 40) => paidMediaInfo({ _: 'messagePaidMedia', star_count: star, media })!;

describe('la ficha, con sus tres claves', () => {
  it('lo que no es multimedia de pago no escribe nada', () => {
    expect(paidMediaInfo(undefined)).toBeUndefined();
    expect(paidMediaInfo({ _: 'messagePhoto', photo: foto() })).toBeUndefined();
    expect(paidMediaInfo({})).toBeUndefined();
  });

  it('el precio viaja en número, y lo que no es número vale cero', () => {
    expect(ficha([{ _: 'paidMediaUnsupported' }]).starCount).toBe(40);
    expect(paidMediaInfo({ _: 'messagePaidMedia', star_count: '25' })!.starCount).toBe(25);
    expect(paidMediaInfo({ _: 'messagePaidMedia', star_count: 'cuarenta' })!.starCount).toBe(0);
    expect(paidMediaInfo({ _: 'messagePaidMedia' })!.starCount).toBe(0);
  });

  it('sin piezas el candado sigue puesto', () => {
    expect(paidMediaInfo({ _: 'messagePaidMedia' })!.locked).toBe(true);
    expect(ficha([]).locked).toBe(true);
    expect(ficha({} as never).locked).toBe(true);
    expect(ficha([]).media).toEqual([]);
  });

  it('el anticipo no abre la tarjeta; lo que no sea anticipo sí', () => {
    expect(ficha([{ _: 'paidMediaPreview', width: 400 }]).locked).toBe(true);
    // Una pieza no compatible abre: lo que pinta entonces es la nota de la carta, no un cobro repetido.
    expect(ficha([{ _: 'paidMediaUnsupported' }]).locked).toBe(false);
    expect(ficha([{ _: 'paidMediaPhoto', photo: foto() }]).locked).toBe(false);
    expect(ficha([{ _: 'paidMediaVideo', video: video() }]).locked).toBe(false);
  });

  it('una pieza nula no entra en la lista ni abre la tarjeta', () => {
    const mezcla = ficha([null, { _: 'paidMediaPreview' }, undefined]);
    expect(mezcla.media).toEqual([{ kind: 'preview' }]);
    // El puente mide `paid.media.length` en `:174` y contaría el hueco como contenido; aquí un hueco no abre nada,
    // porque no hay pieza que pintar y el panel de desbloquear es lo único que puede salir de esa fila.
    expect(mezcla.locked).toBe(true);
  });

  it('la foto abre la tarjeta aunque delante venga el anticipo', () => {
    expect(ficha([{ _: 'paidMediaPreview', width: 640 }, { _: 'paidMediaPhoto', photo: foto() }]).locked).toBe(false);
    expect(ficha([{ _: 'paidMediaPreview' }, { _: 'paidMediaPreview' }]).locked).toBe(true);
  });

  it('las piezas salen en el orden en que TDLib las devolvió', () => {
    const orden = ficha([{ _: 'paidMediaUnsupported' }, { _: 'paidMediaPreview', width: 10 }, { _: 'paidMediaPhoto', photo: foto() }]);
    expect(orden.media.map(piece => piece.kind)).toEqual(['unsupported', 'preview', 'photo']);
  });
});

describe('la foto y el vídeo, que piden prestada la proyección de la fila', () => {
  it('la foto paga baja como foto de la fila, con su escalera de tallas', () => {
    const pieza = ficha([{ _: 'paidMediaPhoto', photo: foto() }]).media[0];
    expect(pieza.kind).toBe('photo');
    expect(pieza.media).toMatchObject({ id: 12, kind: 'image', mime: 'image/jpeg', name: 'Foto', ready: true, size: 1228800, downloadLimit: 8 * 1024 * 1024 }); // con tallas, el puente la registra como «Foto» (`NativeSnapshot.java:398`)
    expect(pieza.media!.variants).toEqual([{ id: 11, width: 320, height: 240, size: 76800 }, { id: 12, width: 1280, height: 960, size: 1228800 }]);
  });

  it('la miniatura viaja dentro de la multimedia y en la pieza, que es donde la mira la tarjeta cerrada', () => {
    const pieza = ficha([{ _: 'paidMediaVideo', video: video() }]).media[0];
    expect(pieza.media!.minithumbnail).toBe(MINI_URL);
    expect(pieza.minithumbnail).toBe(MINI_URL);
  });

  it('el vídeo paga llama al archivo como lo llama Telegram', () => {
    const pieza = ficha([{ _: 'paidMediaVideo', video: video() }]).media[0];
    expect(pieza.kind).toBe('video');
    expect(pieza.media).toMatchObject({ id: 21, kind: 'video', mime: 'video/mp4', name: 'clip.mp4', ready: false, size: 8100 });
    const sinDatos = ficha([{ _: 'paidMediaVideo', video: { video: { id: 22, size: 10 } } }]).media[0];
    expect(sinDatos.media).toMatchObject({ name: 'Vídeo de Telegram', mime: 'application/octet-stream' });
  });

  it('el sufijo del nombre manda cuando el mime viene vacío', () => {
    const pieza = ficha([{ _: 'paidMediaVideo', video: video({ mime_type: '' }) }]).media[0];
    expect(pieza.media!.mime).toBe('video/mp4');
  });

  it('una foto o un vídeo sin objeto es la pieza no compatible del puente', () => {
    expect(ficha([{ _: 'paidMediaPhoto' }]).media).toEqual([{ kind: 'unsupported' }]);
    expect(ficha([{ _: 'paidMediaVideo' }]).media).toEqual([{ kind: 'unsupported' }]);
    expect(ficha([{ _: 'paidMediaPhoto' }]).locked).toBe(false);
  });

  it('la foto sin tallas ni miniatura se cae de la lista, pero el candado ya está abierto', () => {
    const vacia = ficha([{ _: 'paidMediaPhoto', photo: { sizes: [] } }]);
    expect(vacia.media).toEqual([]);
    expect(vacia.locked).toBe(false);
    expect(ficha([{ _: 'paidMediaVideo', video: { file_name: 'sin-archivo.mp4' } }]).media).toEqual([]);
  });

  it('la foto con solo miniatura anuncia un archivo que todavía no existe', () => {
    const pieza = ficha([{ _: 'paidMediaPhoto', photo: { sizes: [], minithumbnail: { data: MINI } } }]).media[0];
    expect(pieza.kind).toBe('photo');
    expect(pieza.media).toMatchObject({ id: 0, ready: false, mime: 'image/jpeg', name: 'Foto de Telegram', size: 0 });
    expect(pieza.minithumbnail).toBe(MINI_URL);
  });
});

describe('el anticipo y lo no compatible', () => {
  it('el anticipo dice lo que tiene, y calla lo que no', () => {
    expect(ficha([{ _: 'paidMediaPreview' }]).media[0]).toEqual({ kind: 'preview' });
    expect(ficha([{ _: 'paidMediaPreview', width: 0, height: 0, duration: 0 }]).media[0]).toEqual({ kind: 'preview' });
    expect(ficha([{ _: 'paidMediaPreview', width: 640, height: 480, duration: 12, minithumbnail: { data: MINI } }]).media[0])
      .toEqual({ kind: 'preview', width: 640, height: 480, duration: 12, minithumbnail: MINI_URL });
  });

  it('una miniatura de anticipo demasiado grande no se arrastra', () => {
    const pieza = ficha([{ _: 'paidMediaPreview', minithumbnail: { data: 'A'.repeat(22004) } }]).media[0];
    expect(pieza).toEqual({ kind: 'preview' });
  });

  it('el anticipado tampoco abre el candado aunque traiga medidas', () => {
    const avance = ficha([{ _: 'paidMediaPreview', width: 640, height: 480, minithumbnail: { data: MINI } }]);
    expect(avance.locked).toBe(true);
    expect(avance.media[0].minithumbnail).toBe(MINI_URL);
  });

  it('lo que TDLib no conoce es una pieza no compatible', () => {
    expect(ficha([{ _: 'paidMediaUnsupported' }]).media).toEqual([{ kind: 'unsupported' }]);
    expect(ficha([{ _: 'paidMediaOtraCosa', peso: 3 }]).media).toEqual([{ kind: 'unsupported' }]);
    expect(ficha([{ _: 'paidMediaUnsupported' }]).locked).toBe(false);
  });

  it('romperse al proyectar una pieza no rompe la ficha', () => {
    const rota = { _: 'paidMediaPhoto', photo: foto() };
    Object.defineProperty(rota, 'photo', { get() { throw new Error('TDLib devolvió otra cosa'); } });
    const mezcla = ficha([rota, { _: 'paidMediaPhoto', photo: foto() }]);
    expect(mezcla.media.map(piece => piece.kind)).toEqual(['unsupported', 'photo']);
    expect(mezcla.locked).toBe(false);
  });
});

describe('la fila que ve la pantalla', () => {
  const pagada = { _: 'messagePaidMedia', star_count: 40, media: [{ _: 'paidMediaPhoto', photo: foto() }], caption: { _: 'formattedText', text: 'Curso completo' } };
  const mensaje = (content: Record<string, unknown>, over: Record<string, unknown> = {}) => ({
    _: 'message', id: 61, chat_id: '100', date: 1700000000, is_outgoing: false,
    sender_id: { _: 'messageSenderUser', user_id: '9' }, content, ...over,
  });

  it('la ficha viaja con la fila y el pie manda sobre la etiqueta', () => {
    const row = messageRow(mapTdMessage(mensaje(pagada), '9', 'Bruno') as never);
    expect(row.text).toBe('Curso completo');
    expect(row.paidMedia).toMatchObject({ starCount: 40, locked: false });
    expect(row.paidMedia!.media[0]).toMatchObject({ kind: 'photo', minithumbnail: MINI_URL });
  });

  it('un mensaje sin pagar lista su etiqueta y trae la tarjeta cerrada', () => {
    const antes = mensaje({ _: 'messagePaidMedia', star_count: 25, media: [{ _: 'paidMediaPreview', width: 640, height: 480, minithumbnail: { data: MINI } }] });
    const row = messageRow(mapTdMessage(antes, '9', 'Bruno') as never);
    expect(row.text).toBe('Multimedia de pago');
    expect(row.paidMedia).toEqual({ starCount: 25, locked: true, media: [{ kind: 'preview', width: 640, height: 480, minithumbnail: MINI_URL }] });
  });

  it('un mensaje temporal se queda sin ficha, como el bloque del puente', () => {
    const rota = mensaje({ ...pagada, media: [{ _: 'paidMediaPreview' }] }, { self_destruct_type: { _: 'selfDestructTypeTimed', ttl: 5 } });
    const row = messageRow(mapTdMessage(rota, '9', 'Bruno') as never);
    expect(row.paidMedia).toBeUndefined();
    expect(row.text).toBe('Contenido temporal: ábrelo en el cliente oficial.');
  });
});
