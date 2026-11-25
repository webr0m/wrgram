import { describe, expect, it } from 'vitest';
import { chatRow, messageRow, projectState } from './web-state';
import type { LiveChat } from './live';

const chat: LiveChat = {
  id: '123', title: 'Guardados', initials: 'G', color: 'amber', kind: 'private',
  preview: 'hola', time: '10:00', unread: 2, pinned: true,
  accountId: '9', messageScope: 'global', lastMessageAt: 1_700_000_000, lastMessageId: 55,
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
      accountId: '9', messageId: 7, sentAt: 1_700_000_000, editedAt: 0, kind: 'temporary',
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
});
