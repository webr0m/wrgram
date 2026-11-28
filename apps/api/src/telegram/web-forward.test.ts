import { describe, expect, it } from 'vitest';
import { messageRow } from '@wrgram/telegram';
import { mapTdMessage } from './tdlib';
import { type TdValue } from './web-text';
import { FORWARD_KINDS, forwardNames, forwardOrigin } from './web-forward';

/**
 * La ronda FA sube al gateway la chapa de procedencia de un reenvío. Las cuatro ramas salen de
 * `ForwardOrigin.project:18-45`, los dos recortes de `text:51-53` y `signature:47-49`, el resolvedor de
 * `NativeSnapshot.forwardNames:133-142`, y la forma final es la que `contract.ts:174` declara, la que
 * `messageProvenance.ts:9` navega y la que el índice simulado ya pintaba en `preview.ts:457`.
 */

const nombres = (over: Partial<ReturnType<typeof forwardNames>> = {}) => ({
  user: (id: string) => over.user?.(id), chat: (id: string) => over.chat?.(id),
});

const mensaje = (content: unknown, over: Record<string, unknown> = {}): TdValue => ({
  _: 'message', id: '40', chat_id: '100', date: 1_700_000_000, is_outgoing: false,
  sender_id: { _: 'messageSenderUser', user_id: '7' }, content, ...over,
});
const fila = (over: Record<string, unknown> = {}) => mapTdMessage(mensaje({ _: 'messageText', text: { _: 'formattedText', text: 'El post' } }, over), '9', 'Bruno');

describe('los cuatro orígenes que el puente nombra', () => {
  it('un usuario conocido lleva su nombre y su id en texto', () => {
    expect(forwardOrigin({ origin: { _: 'messageOriginUser', sender_user_id: '41' }, date: 0 }, nombres({ user: () => 'Ana Ruiz' })))
      .toEqual({ kind: 'user', userId: '41', name: 'Ana Ruiz' });
    expect(forwardOrigin({ origin: { _: 'messageOriginUser', sender_user_id: 41 }, date: 0 }, nombres({ user: () => 'Ana' })))
      .toEqual({ kind: 'user', userId: '41', name: 'Ana' });
  });

  it('el cache no lo tiene y cae en la palabra del puente', () => {
    expect(forwardOrigin({ origin: { _: 'messageOriginUser', sender_user_id: '41' } }, nombres()))
      .toEqual({ kind: 'user', userId: '41', name: 'un usuario' });
  });

  it('un usuario en cero no es origen de ese tipo', () => {
    expect(forwardOrigin({ origin: { _: 'messageOriginUser', sender_user_id: '0' } }, nombres({ user: () => 'Ana' }))).toBeUndefined();
    expect(forwardOrigin({ origin: { _: 'messageOriginUser' } }, nombres())).toBeUndefined();
  });

  it('el oculto copia solo el nombre que Telegram dejó mostrar', () => {
    expect(forwardOrigin({ origin: { _: 'messageOriginHiddenUser', sender_name: '  El Anónimo  ' }, date: 5 }, nombres()))
      .toEqual({ kind: 'hidden', name: 'El Anónimo', date: 5 });
    expect(forwardOrigin({ origin: { _: 'messageOriginHiddenUser', sender_name: '   ' } }, nombres()))
      .toEqual({ kind: 'hidden', name: 'un usuario anónimo' });
    expect(forwardOrigin({ origin: { _: 'messageOriginHiddenUser' } }, nombres()))
      .toEqual({ kind: 'hidden', name: 'un usuario anónimo' });
  });

  it('la conversación pone su título y su firma, y solo es navegable si tiene id', () => {
    expect(forwardOrigin({ origin: { _: 'messageOriginChat', sender_chat_id: '51', author_signature: 'redacción' }, date: 0 }, nombres({ chat: () => 'El grupo' })))
      .toEqual({ kind: 'chat', name: 'El grupo', chatId: '51', signature: 'redacción' });
    expect(forwardOrigin({ origin: { _: 'messageOriginChat' }, date: 0 }, nombres({ chat: () => 'no debería leerse' })))
      .toEqual({ kind: 'chat', name: 'una conversación' });
  });

  it('el canal añade el mensaje original cuando lo hay', () => {
    expect(forwardOrigin({ origin: { _: 'messageOriginChannel', chat_id: '61', message_id: '777' }, date: 0 }, nombres({ chat: () => 'El canal' })))
      .toEqual({ kind: 'channel', name: 'El canal', chatId: '61', messageId: '777' });
    expect(forwardOrigin({ origin: { _: 'messageOriginChannel', chat_id: '61', message_id: '0' } }, nombres({ chat: () => 'El canal' })))
      .toEqual({ kind: 'channel', name: 'El canal', chatId: '61' });
    expect(forwardOrigin({ origin: { _: 'messageOriginChannel', message_id: '777' } }, nombres({ chat: () => 'X' })))
      .toEqual({ kind: 'channel', name: 'un canal' });
    expect(forwardOrigin({ origin: { _: 'messageOriginChannel', chat_id: '61', message_id: '777' } }, nombres()))
      .toEqual({ kind: 'channel', name: 'un canal', chatId: '61', messageId: '777' });
  });

  it('lo que el puente no conoce se queda sin chapa', () => {
    expect(forwardOrigin(undefined, nombres())).toBeUndefined();
    expect(forwardOrigin({}, nombres())).toBeUndefined();
    expect(forwardOrigin({ origin: { _: 'messageOriginChat' } , date: 1 }, undefined)).toBeUndefined();
    expect(forwardOrigin({ origin: { _: 'messageSecret' } }, nombres())).toBeUndefined();
    expect([...FORWARD_KINDS]).toEqual(['user', 'hidden', 'chat', 'channel']);
  });
});

describe('los dos recortes y la fecha', () => {
  it('el nombre se corta en 120 sin punto suspensivo', () => {
    const largo = forwardOrigin({ origin: { _: 'messageOriginHiddenUser', sender_name: 'a'.repeat(210) } }, nombres());
    expect(largo?.name).toBe('a'.repeat(120));
  });

  it('la firma se corta en 80 y una firma en blanco no escribe la clave', () => {
    expect(forwardOrigin({ origin: { _: 'messageOriginChat', sender_chat_id: '51', author_signature: 'b'.repeat(140) } }, nombres({ chat: () => 'C' }))?.signature).toBe('b'.repeat(80));
    expect(forwardOrigin({ origin: { _: 'messageOriginChat', sender_chat_id: '51', author_signature: '   ' } }, nombres({ chat: () => 'C' }))).toEqual({ kind: 'chat', name: 'C', chatId: '51' });
  });

  it('la fecha del reenvío solo viaja cuando existe', () => {
    expect(forwardOrigin({ origin: { _: 'messageOriginHiddenUser', sender_name: 'X' }, date: 0 }, nombres())).toEqual({ kind: 'hidden', name: 'X' });
    expect(forwardOrigin({ origin: { _: 'messageOriginHiddenUser', sender_name: 'X' }, date: '1600' }, nombres())).toEqual({ kind: 'hidden', name: 'X', date: 1600 });
  });
});

describe('el resolvedor de nombres, leído del cache', () => {
  const users = new Map<string, TdValue>([['7', { _: 'user', id: '7', first_name: 'Ana', last_name: 'Ruiz' }], ['8', { _: 'user', id: '8', first_name: '  Solo  ' }], ['9', { _: 'user', id: '9', first_name: ' ', last_name: '' }]]);
  const chats = new Map<string, TdValue>([['21', { _: 'chat', id: '21', title: 'El grupo' }], ['22', { _: 'chat', id: '22', title: '   ' }]]);
  const res = forwardNames(users, chats);

  it('el nombre suelto se suelda y se recorta donde el puente', () => {
    expect(res.user('7')).toBe('Ana Ruiz');
    expect(res.user('8')).toBe('Solo');
  });

  it('un hueco del cache o un nombre en blanco devuelven nulo, no una cadena', () => {
    expect(res.user('9')).toBeUndefined();
    expect(res.user('70')).toBeUndefined();
    expect(res.chat('22')).toBeUndefined();
    expect(res.chat('21')).toBe('El grupo');
    expect(res.chat('99')).toBeUndefined();
  });

  it('la chapa se queda con la reserva cuando el resolvedor no sabe', () => {
    expect(forwardOrigin({ origin: { _: 'messageOriginUser', sender_user_id: '9' } }, forwardNames(users, chats)))
      .toEqual({ kind: 'user', userId: '9', name: 'un usuario' });
    expect(forwardOrigin({ origin: { _: 'messageOriginChannel', chat_id: '22' } }, forwardNames(users, chats))?.chatId).toBe('22');
  });
});

describe('la fila del fotograma', () => {
  it('la chapa viaja hasta `messageRow` y la pantalla la navega', () => {
    const origin = { _: 'messageForwardInfo', origin: { _: 'messageOriginChannel', chat_id: '61', message_id: '777', author_signature: 'Ana' }, date: 1_690_000_000 };
    const row = messageRow(fila({ forward_info: origin }) as never);
    expect(row.forward).toBeUndefined(); // sin resolvedor no hay nombres que leer, y el puente tampoco arma la chapa
    const con = messageRow(mapTdMessage(mensaje({ _: 'messageText', text: { _: 'formattedText', text: 'x' } }, { forward_info: origin }), '9', 'Bruno', undefined, undefined, undefined, undefined, forwardNames(new Map(), new Map([['61', { _: 'chat', id: '61', title: 'El canal' }]]))) as never);
    expect(con.forward).toEqual({ kind: 'channel', name: 'El canal', chatId: '61', messageId: '777', signature: 'Ana', date: 1_690_000_000 });
  });

  it('el contenido temporal se queda sin chapa, como el `if(!temporary)` del puente', () => {
    const origin = { _: 'messageForwardInfo', origin: { _: 'messageOriginHiddenUser', sender_name: 'X' }, date: 1_690_000_000 };
    const efimero = messageRow(mapTdMessage(mensaje({ _: 'messageText', text: { _: 'formattedText', text: 'x' } }, { forward_info: origin, self_destruct_type: { _: 'selfDestructTypeTimed', ttl: 10 } }), '9', 'Bruno', undefined, undefined, undefined, undefined, forwardNames(new Map(), new Map())) as never);
    expect(efimero.forward).toBeUndefined();
  });
});
