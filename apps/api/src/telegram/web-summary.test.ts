import { describe, expect, it } from 'vitest';
import { messageRow } from '@wrgram/telegram';
import { extractContent, mapTdChat, mapTdMessage } from './tdlib';
import { contactName, summaryLine } from './web-summary';

type TdObject = Record<string, unknown>;

/**
 * La ronda EY baja a la web la línea con la que Android nombra el contenido que no tiene pie de foto. Las frases se
 * comparan letra por letra contra `MessageExtras.summary:14-35`, `NativeSnapshot.caption:487` y `TdSession.text:1406`,
 * y el recorte contra `MessageExtras.text:136`, que es `NativeSnapshot.limit:552` con su punto suspensivo.
 */

const larga = (caracter: string) => caracter.repeat(2100);
const mensaje = (content: unknown, over: Record<string, unknown> = {}): TdObject => ({
  _: 'message', id: '40', chat_id: '100', date: 1_700_000_000, is_outgoing: false,
  sender_id: { _: 'messageSenderUser', user_id: '7' }, content, ...over,
});
const fila = (content: unknown, over: Record<string, unknown> = {}) => mapTdMessage(mensaje(content, over), '9', 'Bruno');
const lista = (content: unknown) => extractContent(content as TdObject);

describe('los cuatro nombres sueltos del puente', () => {
  it('la ubicación, la en vivo y las dos historias', () => {
    expect(summaryLine({ _: 'messageLocation' })).toBe('Ubicación');
    expect(summaryLine({ _: 'messageLiveLocation' })).toBe('Ubicación en vivo');
    expect(summaryLine({ _: 'messageStory' })).toBe('Historia compartida');
    expect(summaryLine({ _: 'messageStory', via_mention: true })).toBe('Mención en una historia');
  });

  it('la palabra del regalo, sin mirar su texto', () => {
    // `NativeSnapshot.caption:487` la escribe plana, y esa es la cadena que el teléfono muestra.
    expect(summaryLine({ _: 'messageGift', text: { _: 'formattedText', text: 'Felicidades' } })).toBe('Regalo de Telegram');
  });

  it('la factura con la frase de la lista, no con la del panel', () => {
    expect(summaryLine({ _: 'messageInvoice' })).toBe('Solicitud de pago');
  });

  it('el contenido ilegible se dice como lo dice el puente', () => {
    expect(summaryLine({ _: 'messageUnsupported' })).toBe('Esta versión de TDLib no puede leer el contenido de este mensaje.');
  });
});

describe('el lugar, el contacto y el emoji animado', () => {
  it('el lugar lleva su nombre y cae a la palabra cuando no lo hay', () => {
    expect(summaryLine({ _: 'messageVenue', venue: { _: 'venue', title: 'El Prado' } })).toBe('El Prado');
    expect(summaryLine({ _: 'messageVenue', venue: { _: 'venue', title: '   ' } })).toBe('Lugar');
    expect(summaryLine({ _: 'messageVenue' })).toBe('Lugar');
  });

  it('el nombre del contacto se recorta donde el puente', () => {
    expect(summaryLine({ _: 'messageVenue', venue: { _: 'venue', title: larga('a') } })).toBe(`${'a'.repeat(2048)}…`);
    expect(contactName(undefined)).toBe('Contacto');
    expect(contactName({ _: 'contact', first_name: 'Ana', last_name: 'Ruiz' })).toBe('Ana Ruiz');
    expect(contactName({ _: 'contact', first_name: 'Ana' })).toBe('Ana');
    expect(contactName({ _: 'contact', last_name: 'Ruiz' })).toBe('Ruiz');
    expect(contactName({ _: 'contact', first_name: '  ', last_name: '' })).toBe('Contacto');
  });

  it('la línea del contacto lleva el nombre detrás de la palabra', () => {
    expect(summaryLine({ _: 'messageContact', contact: { _: 'contact', first_name: 'Ana', last_name: 'Ruiz' } })).toBe('Contacto · Ana Ruiz');
    expect(summaryLine({ _: 'messageContact' })).toBe('Contacto · Contacto');
    expect(summaryLine({ _: 'messageContact', contact: { _: 'contact', first_name: larga('b') } })).toBe(`Contacto · ${'b'.repeat(2048)}…`);
  });

  it('el emoji animado, con su nombre y con su reserva', () => {
    expect(summaryLine({ _: 'messageAnimatedEmoji', emoji: '🎉' })).toBe('🎉');
    expect(summaryLine({ _: 'messageAnimatedEmoji' })).toBe('Emoji animado');
  });
});

describe('los dos dados', () => {
  it('el normal lleva su cara y su tirada', () => {
    expect(summaryLine({ _: 'messageDice', emoji: '🎲', value: 5 })).toBe('🎲 · 5');
    expect(summaryLine({ _: 'messageDice', emoji: '⛳', value: 3 })).toBe('⛳ · 3');
    expect(summaryLine({ _: 'messageDice' })).toBe('🎲 · En curso');
  });

  it('el de apuesta conserva su etiqueta y su reserva', () => {
    expect(summaryLine({ _: 'messageStakeDice', value: 12 })).toBe('🎲 Dado con apuesta · 12');
    expect(summaryLine({ _: 'messageStakeDice', value: 0 })).toBe('🎲 Dado con apuesta · En curso');
    expect(summaryLine({ _: 'messageStakeDice' })).toBe('🎲 Dado con apuesta · En curso');
  });

  it('un valor imposible no se convierte en número', () => {
    expect(summaryLine({ _: 'messageDice', value: 'abc' })).toBe('🎲 · En curso');
    expect(summaryLine({ _: 'messageDice', value: -4 })).toBe('🎲 · En curso');
  });
});

describe('el juego, con su texto delante', () => {
  it('el texto del juego manda sobre el título', () => {
    // `NativeSnapshot.formatted:511` devuelve `game.text`, y `caption:485-486` lo enseña tal cual.
    expect(summaryLine({ _: 'messageGame', game: { _: 'game', title: 'Ajedrez', text: { _: 'formattedText', text: 'Jaque mate' } } })).toBe('Jaque mate');
  });

  it('el texto vacío no tapa el título y el título vacío cae a la palabra', () => {
    expect(summaryLine({ _: 'messageGame', game: { _: 'game', title: 'Ajedrez', text: { _: 'formattedText', text: '  ' } } })).toBe('Ajedrez');
    expect(summaryLine({ _: 'messageGame', game: { _: 'game' } })).toBe('Juego de Telegram');
    expect(summaryLine({ _: 'messageGame' })).toBe('Juego de Telegram');
  });
});

describe('la reserva y lo que el módulo no nombra', () => {
  it('un tipo sin brazo cae en la frase del puente', () => {
    expect(summaryLine({ _: 'messageAudio' })).toBe('Contenido del mensaje no disponible');
    expect(summaryLine(undefined)).toBe('Contenido del mensaje no disponible');
    expect(summaryLine({ _: 'messageText' }, 'Contenido no compatible todavía.')).toBe('Contenido no compatible todavía.');
  });
});

describe('el catálogo de la fila, con los brazos que le faltaban', () => {
  it('los cinco que caían al default salen nombrados', () => {
    expect(lista({ _: 'messageStory' })).toEqual({ text: 'Historia compartida', kind: 'unsupported' });
    expect(lista({ _: 'messageLiveLocation' })).toEqual({ text: 'Ubicación en vivo', kind: 'unsupported' });
    expect(lista({ _: 'messageAnimatedEmoji', emoji: '🎉' })).toEqual({ text: '🎉', kind: 'unsupported' });
    expect(lista({ _: 'messageStakeDice', value: 4 })).toEqual({ text: '🎲 Dado con apuesta · 4', kind: 'unsupported' });
    expect(lista({ _: 'messageGift' })).toEqual({ text: 'Regalo de Telegram', kind: 'unsupported' });
  });

  it('la multimedia de pago lleva su pie delante, como el puente', () => {
    // `NativeSnapshot.formatted:510` es el pie de `MessagePaidMedia` lo que la fila enseña primero.
    expect(lista({ _: 'messagePaidMedia', caption: { _: 'formattedText', text: 'Miálbum' } })).toEqual({ text: 'Miálbum', kind: 'unsupported' });
    expect(lista({ _: 'messagePaidMedia' })).toEqual({ text: 'Multimedia de pago', kind: 'unsupported' });
  });

  it('la ubicación, el lugar y el contacto cambian de frase, no de brazo', () => {
    expect(lista({ _: 'messageLocation' }).text).toBe('Ubicación');
    expect(lista({ _: 'messageVenue', venue: { _: 'venue', title: 'El Prado' } }).text).toBe('El Prado');
    expect(lista({ _: 'messageContact', contact: { _: 'contact', first_name: 'Ana' } }).text).toBe('Contacto · Ana');
    expect(lista({ _: 'messageDice', emoji: '🎲', value: 6 }).text).toBe('🎲 · 6');
    expect(lista({ _: 'messageGame', game: { _: 'game', title: 'Ajedrez' } }).text).toBe('Ajedrez');
    expect(lista({ _: 'messageInvoice' }).text).toBe('Solicitud de pago');
  });

  it('lo que ya tenía brazo sigue donde estaba', () => {
    expect(lista({ _: 'messageText', text: { _: 'formattedText', text: 'Hola' } })).toEqual({ text: 'Hola', kind: 'text' });
    expect(lista({ _: 'messagePhoto', caption: { _: 'formattedText', text: 'El patio' } })).toEqual({ text: 'El patio', kind: 'unsupported' });
    expect(lista({ _: 'messageVoiceNote' })).toEqual({ text: 'Nota de voz', kind: 'unsupported' });
    expect(lista({ _: 'messagePoll', poll: { _: 'poll', question: { _: 'formattedText', text: '¿Cuándo?' } } })).toEqual({ text: 'Encuesta · ¿Cuándo?', kind: 'unsupported' });
    expect(lista({ _: 'messageRichMessage' })).toEqual({ text: 'Mensaje con formato de Telegram', kind: 'text' });
  });

  it('un contenido que ninguno de los dos nombra sigue disculpándose', () => {
    expect(lista({ _: 'messageUnknown' })).toEqual({ text: 'Contenido no compatible todavía.', kind: 'unsupported' });
  });
});

describe('la fila y la lista de chats', () => {
  it('la fila del mensaje lleva la línea del puente', () => {
    expect(fila({ _: 'messageStory', story_poster_chat_id: '300', story_id: 41, via_mention: false }).text).toBe('Historia compartida');
    expect(fila({ _: 'messageStakeDice', value: 5 }).text).toBe('🎲 Dado con apuesta · 5');
    expect(fila({ _: 'messageLiveLocation', location: { _: 'location', latitude: 40.4, longitude: -3.7, live_period: 3600 }, expires_in: 300 }).text).toBe('Ubicación en vivo');
  });

  it('la línea viaja hasta la fila del fotograma por el puente de siempre', () => {
    const row = messageRow(fila({ _: 'messageGift' }) as never);
    expect(row.text).toBe('Regalo de Telegram');
    // `messageRow` convierte el `kind` en estado, pero el bloque `web` del mapa llega después y gana: un mensaje
    // entrante normal se queda en la cadena vacía de `tdlib.ts:345`, que es la que el fotograma pinta.
    expect(row.status).toBe('');
  });

  it('la previsualización de la lista lee la misma frase', () => {
    const chat = mapTdChat({
      _: 'chat', id: '100', type: { _: 'chatTypePrivate', user_id: '9' }, title: 'Ana',
      permissions: { _: 'chatPermissions', can_send_basic_messages: true },
      last_message: mensaje({ _: 'messageStory', via_mention: true }),
    }, '9', { user: () => undefined, supergroup: () => undefined, basicGroup: () => undefined, secret: () => undefined });
    expect(chat.preview).toBe('Mención en una historia');
  });

  it('el contenido temporal caducado sigue mandando sobre la línea', () => {
    // `NativeSnapshot.caption:482` corta antes que nada; la frase de la web es la suya, y no se toca en esta ronda.
    expect(fila({ _: 'messageStory' }, { self_destruct_type: { _: 'selfDestructTypeTimed' } }).text).toBe('Contenido temporal: ábrelo en el cliente oficial.');
  });

  it('el pie del puente por fin se lee en la fila', () => {
    // `NativeSnapshot.formatted:505-510` entrega el `FormattedText` del pie, cuya `text` es la cadena pelada.
    expect(lista({ _: 'messagePhoto', caption: { _: 'formattedText', text: 'El patio' } })).toEqual({ text: 'El patio', kind: 'unsupported' });
    expect(lista({ _: 'messageDocument', caption: { _: 'formattedText', text: 'El informe' } })).toEqual({ text: 'El informe', kind: 'unsupported' });
    expect(fila({ _: 'messageVideo', caption: { _: 'formattedText', text: 'La graduación' } }).text).toBe('La graduación');
    expect(fila({ _: 'messageAudio', caption: { _: 'formattedText', text: 'La pista' } }).text).toBe('La pista');
    // El documento tiene dos nombres y el del pie va delante (`formatted:508`); sin pie queda el del archivo.
    expect(lista({ _: 'messageDocument', document: { _: 'document', file_name: 'temario.pdf' }, caption: { _: 'formattedText', text: 'El temario' } })).toEqual({ text: 'El temario', kind: 'unsupported' });
    expect(lista({ _: 'messageDocument', document: { _: 'document', file_name: 'temario.pdf' } })).toEqual({ text: 'temario.pdf', kind: 'unsupported' });
    // El sticker no pasa por `formatted`, así que su emoji se lee aunque traiga pie.
    expect(lista({ _: 'messageSticker', sticker: { _: 'sticker', emoji: '🐺' }, caption: { _: 'formattedText', text: 'Ignorado' } })).toEqual({ text: '🐺', kind: 'unsupported' });
  });
});
