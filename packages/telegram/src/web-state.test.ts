import { describe, expect, it } from 'vitest';
import { chatRow, messageRow, projectState } from './web-state';
import type { LiveChat } from './live';

const chat: LiveChat = {
  id: '123', title: 'Guardados', initials: 'G', color: 'amber', kind: 'private',
  preview: 'hola', time: '10:00', unread: 2, pinned: true,
  accountId: '9', messageScope: 'global', lastMessageAt: 1_700_000_000_000, lastMessageId: 55,
  isSelf: true, canSendText: true, readOutgoingId: 55, muted: false, archived: false,
};

describe('proyector web', () => {
  it('pasa la lista de Telegram a la fila que lee la interfaz', () => {
    expect(chatRow(chat)).toEqual({
      id: '123', title: 'Guardados', preview: 'hola', date: 1_700_000_000, unread: 2,
      marked: false, bot: false, type: 'private', pinned: true, muted: false, archived: false,
      supported: true, inList: true,
    });
  });
  it('traduce el tipo de Telegram al campo que mira la fila', () => {
    expect(chatRow({ ...chat, kind: 'bot' }).bot).toBe(true);
    expect(chatRow({ ...chat, kind: 'channel' }).type).toBe('channel');
  });
  it('lleva silencio y archivado de la lista a la fila', () => {
    expect(chatRow({ ...chat, muted: true }).muted).toBe(true);
    expect(chatRow({ ...chat, archived: true }).archived).toBe(true);
    expect(chatRow({ ...chat, muted: undefined, archived: undefined }).muted).toBe(false);
  });
  it('marca como pendiente lo que todavía no está en el servidor', () => {
    const mensaje = {
      id: '9/9/7', chatId: '9', text: 'hola', sender: 'Tú', outgoing: true, time: '10:00',
      accountId: '9', messageId: 7, sentAt: 1_700_000_000_000, editedAt: 0, kind: 'temporary',
    };
    expect(messageRow(mensaje as never)).toMatchObject({ status: 'pending', date: 1_700_000_000 });
    expect(messageRow({ ...mensaje, kind: 'text', editedAt: 1_700_000_500 } as never)).toMatchObject({ status: 'sent', edited: true });
  });
});

const base = {
  chats: [chat], messages: [], selfId: '9', name: 'Ana', active: '123', connection: 'connected',
  auth: 'ready', ready: true, busy: false, chatsBusy: false, chatsEnd: false, typing: '', error: '', notice: '',
};

describe('ventana del historial proyectada', () => {
  it('cuenta que la ventana está cargando o que falló', () => {
    expect(projectState(base).history).toMatchObject({ loading: false, error: '' });
    expect(projectState({ ...base, historyLoading: true }).history.loading).toBe(true);
    expect(projectState({ ...base, historyError: 'No llegaron los mensajes anteriores' }).history.error).toBe('No llegaron los mensajes anteriores');
  });
  it('distingue el final del historial del final de la lista de chats', () => {
    expect(projectState({ ...base, chatsEnd: true }).chatsEnd).toBe(true);
    expect(projectState({ ...base, chatsEnd: true }).history.end).toBe(false);
    expect(projectState({ ...base, historyEnd: true }).history.end).toBe(true);
  });
});

describe('el paso de acceso que la pantalla lee', () => {
  // `unsupported` no tiene formulario: la pantalla lo deja en «Preparando conexión segura…» para siempre
  // si el motivo que dijo Telegram no llega al hueco que la pantalla sí muestra.
  it('saca a la pantalla el motivo por el que Telegram no admite el acceso', () => {
    expect(projectState({ ...base, auth: 'unsupported', authReason: 'Esta cuenta pide una aplicación autorizada.' }).error).toBe('Esta cuenta pide una aplicación autorizada.');
  });
  it('no inventa un motivo donde el paso sí tiene formulario', () => {
    expect(projectState(base).error).toBe('');
    expect(projectState({ ...base, auth: 'phone', authReason: 'no toca' }).error).toBe('');
    expect(projectState({ ...base, auth: 'closed' }).error).toBe('');
  });
  // `NativeSnapshot.java:22-23`: la pista, la máscara del correo y los términos sólo existen dentro de su paso,
  // así que viajan como un bloque que la sesión pone o quita. Un `{}` no puede dejar claves huérfanas.
  it('pasa los campos del paso al estado, sólo cuando la sesión los trae', () => {
    const extras = { authHint: 'El gato', authRecoveryAvailable: true, authRecoveryPattern: 'r*_@d***.com' };
    expect(projectState({ ...base, auth: 'password', authExtras: extras })).toMatchObject({ auth: 'password', ...extras });
    expect(projectState({ ...base, auth: 'registration', authExtras: { authTerms: 'Los términos.', authMinAge: 13 } }))
      .toMatchObject({ auth: 'registration', authTerms: 'Los términos.', authMinAge: 13 });
    expect(projectState({ ...base, auth: 'password', authExtras: {} })).not.toHaveProperty('authHint');
    expect(Object.keys(projectState(base)).filter(clave => clave.startsWith('auth'))).toEqual(['auth']);
  });
  // Ronda EJ · `NativeSnapshot.java:21`: la máscara del correo y el largo del código son del paso «emailCode».
  it('el paso de correo lleva su máscara y su largo, y ninguno dos se queda solo', () => {
    const email = projectState({ ...base, auth: 'emailCode', authExtras: { authEmailPattern: 'r*_@d***.com', authCodeLength: 6 } });
    expect(email).toMatchObject({ auth: 'emailCode', authEmailPattern: 'r*_@d***.com', authCodeLength: 6 });
    expect(projectState({ ...base, auth: 'email' })).not.toHaveProperty('authEmailPattern');
    expect(projectState({ ...base, auth: 'emailCode', authExtras: { authEmailPattern: '' } })).toMatchObject({ authEmailPattern: '' });
  });
});

describe('ronda DD · la marca de sin enviar cruza la proyección', () => {
  const aviso = {
    pending: false, code: 420, telegram: 'Flood wait 30s', canRetry: true, anotherSender: false,
    otherQuote: false, dropsReply: true, stars: '3', wait: 13,
  };
  const mensaje = {
    id: '9/9/7', chatId: '9', text: 'hola', sender: 'Tú', outgoing: true, time: '10:00',
    accountId: '9', messageId: 7, sentAt: 1_700_000_000_000, editedAt: 0, kind: 'text',
  };

  it('lo que el contenido efímero no proyecta, la fila de web sí lo lleva', () => {
    expect(messageRow({ ...mensaje, web: { unsent: aviso } } as never)).toMatchObject({ unsent: aviso });
    expect(messageRow(mensaje as never)).not.toHaveProperty('unsent');
    expect(messageRow({ ...mensaje, web: {} } as never)).not.toHaveProperty('unsent');
  });

  it('las nueve claves del aviso son las que mira la interfaz', () => {
    const fila = messageRow({ ...mensaje, web: { unsent: aviso } } as never);
    expect(Object.keys(fila.unsent ?? {})).toEqual(['pending', 'code', 'telegram', 'canRetry', 'anotherSender', 'otherQuote', 'dropsReply', 'stars', 'wait']);
  });
});

describe('la cartera del fotograma', () => {
  it('sin saldo oído, los mismos ceros que escribe el puente', () => {
    // `NativeSnapshot.java:51`: `amount==null?0` no es un hueco que la pantalla tenga que adivinar, es el valor
    // que Android pinta en la cabecera mientras la sesión no haya oído `UpdateOwnedStarCount`.
    expect(projectState(base).wallet).toEqual({ stars: 0, nanostars: 0, premium: false });
  });
  it('la sesión manda el saldo y el Premium, y la proyección no los toca', () => {
    const estado = projectState({ ...base, wallet: { stars: 42, nanostars: 500, premium: true } });
    expect(estado.wallet).toEqual({ stars: 42, nanostars: 500, premium: true });
    expect(estado.wallet?.premium).toBe(true);
  });
});

/**
 * Ronda DZ: la fila de la bandeja dice si el chat es secreto con la misma clave con la que la pantalla decide su
 * cuadro de seguridad. `chatRow` escribe `type: chat.kind` y después abre `...chat.web`, así que el `type` de la
 * proyección gana: `mapTdChat` (`tdlib.ts:420`) manda `type: 'secret'` sobre un `kind` que en TDLib es privado.
 */
describe('ronda DZ · la fila secreta cruza la proyección', () => {
  const secreto: LiveChat = {
    ...chat, id: '26', title: 'Irene Català', kind: 'private', isSelf: false,
    web: { type: 'secret', secretState: 'ready', fingerprint: '00 01 02 03' },
  };

  it('el tipo proyectado manda sobre el de la lista', () => {
    expect(chatRow(secreto).type).toBe('secret');
    expect(chatRow(secreto).bot).toBe(false);
    expect(chatRow(secreto).secretState).toBe('ready');
    expect(chatRow(secreto).fingerprint).toBe('00 01 02 03');
  });

  it('un chat privado no recibe claves de secreto', () => {
    const fila = chatRow(chat);
    expect(fila.type).toBe('private');
    expect(fila).not.toHaveProperty('secretState');
    expect(fila).not.toHaveProperty('fingerprint');
  });

  it('el fotograma lleva la fila secreta a la pantalla sin inventar teclado', () => {
    const estado = projectState({ ...base, chats: [secreto], active: '26' });
    expect(estado.chats[0].type).toBe('secret');
    expect(estado.chats[0].secretState).toBe('ready');
    expect(estado.botKeyboard).toBeNull();
  });
});
