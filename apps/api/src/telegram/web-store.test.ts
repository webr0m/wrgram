import { describe, expect, it } from 'vitest';
import { WebChatStore } from './web-store';
import type { LiveChat, LiveMessage } from '@wrgram/telegram';

const chat = (id: string, overrides: Partial<LiveChat> = {}): LiveChat => ({
  id, accountId: '9', title: `Chat ${id}`, initials: 'C', color: 'blue', kind: 'private',
  preview: 'hola', time: '10:00', unread: 0, pinned: false, messageScope: 'global',
  lastMessageAt: 1_700_000_000, lastMessageId: 1, isSelf: false, canSendText: true,
  readOutgoingId: 0, ...overrides,
});
const message = (id: string, chatId = '123'): LiveMessage => ({
  id, chatId, text: `Texto ${id}`, sender: 'Ana', outgoing: false, time: '10:00',
  accountId: '9', messageId: Number(id), sentAt: 1_700_000_000, editedAt: 0, kind: 'text',
});

describe('acumulador de estado web', () => {
  it('proyecta un estado inicial que el puente acepta', () => {
    const store = new WebChatStore();
    store.setSelf('9', 'Webrom'); store.setAuth('ready'); store.setConnection('connected');
    store.replaceChats([chat('123')], null); store.setActive('123'); store.replaceMessages('123', [message('7')]);
    const state = store.project();
    expect(state.access).toEqual({ checked: true, allowed: true, blocked: false, expiresAt: 0 });
    expect(state.ready).toBe(true);
    expect(state.auth).toBe('ready');
    expect(state.chats.map(row => row.id)).toEqual(['123']);
    expect(state.messages.map(row => row.id)).toEqual(['7']);
    expect(state.canSend).toBe(true);
  });
  it('la ventana de mensajes es solo la del chat activo', () => {
    const store = new WebChatStore();
    store.replaceChats([chat('123'), chat('456')], null);
    store.replaceMessages('123', [message('7')]); store.replaceMessages('456', [message('8', '456')]);
    store.setActive('456');
    expect(store.project().messages.map(row => row.id)).toEqual(['8']);
  });
  it('los mensajes más antiguos se anteponen sin repetir id', () => {
    const store = new WebChatStore();
    store.setActive('123'); store.replaceMessages('123', [message('7')]);
    store.prependMessages('123', [message('5'), message('6')], null);
    expect(store.activeMessages().map(item => item.id)).toEqual(['5', '6', '7']);
    store.prependMessages('123', [message('6')], null);
    expect(store.activeMessages().map(item => item.id)).toEqual(['5', '6', '7']);
  });
  it('un mensaje nuevo del chat activo entra en la ventana y reordena la lista', () => {
    const store = new WebChatStore();
    store.replaceChats([chat('123'), chat('456')], null);
    store.setActive('456'); store.replaceMessages('456', [message('8', '456')]);
    store.upsertMessage(message('9', '456'));
    expect(store.activeMessages().map(item => item.id)).toEqual(['8', '9']);
    store.upsertChat(chat('456', { lastMessageAt: 1_800_000_000, preview: 'Texto 9' }));
    expect(store.project().chats.map(row => row.id)).toEqual(['456', '123']);
  });
  it('la paginación avanza y avisa de que se acabó', () => {
    const store = new WebChatStore();
    store.replaceChats([chat('123')], 'c1');
    expect(store.hasMoreChats()).toBe(true);
    store.appendChats([chat('456')], null);
    expect(store.chatsFor('main').map(item => item.id)).toEqual(['123', '456']);
    expect(store.hasMoreChats()).toBe(false);
  });
  it('la lista archivada deja fuera los chats principales', () => {
    const store = new WebChatStore();
    store.replaceChats([chat('123'), chat('456', { archived: true })], null);
    expect(store.chatsFor('main').map(item => item.id)).toEqual(['123']);
    expect(store.chatsFor('archive').map(item => item.id)).toEqual(['456']);
  });
  it('la ventana que carga o que falló lo dice en el estado', () => {
    const store = new WebChatStore();
    store.setActive('123');
    store.setHistoryLoading(true);
    expect(store.project().history).toMatchObject({ loading: true, error: '' });
    store.setHistoryLoading(false, 'No llegaron los mensajes anteriores');
    expect(store.project().history).toMatchObject({ loading: false, error: 'No llegaron los mensajes anteriores' });
  });
  it('un leído saliente no borra el contador de no leídos entrantes', () => {
    const store = new WebChatStore();
    store.replaceChats([chat('123', { unread: 3 })], null);
    store.markRead('123', 9, 0);
    expect(store.project().chats[0].unread).toBe(0);
    store.replaceChats([chat('123', { unread: 3 })], null);
    store.markRead('123', 12);
    expect(store.project().chats[0].unread).toBe(3);
  });
  it('el final de la lista de chats y el del historial son dos cosas distintas', () => {
    const store = new WebChatStore();
    store.replaceChats([chat('123')], 'c1');
    store.setActive('123');
    store.replaceMessages('123', [message('7')], '5');
    expect(store.project()).toMatchObject({ chatsEnd: false, history: { end: false } });
    expect(store.olderCursorOf('123')).toBe('5');
    store.prependMessages('123', [message('4')], null);
    expect(store.project()).toMatchObject({ chatsEnd: false, history: { end: true } });
    expect(store.olderCursorOf('123')).toBeNull();
  });
});

describe('el paso de acceso con el motivo que dijo Telegram', () => {
  // «unsupported» es el único paso sin formulario: sin el motivo, la pantalla se queda
  // en «Preparando conexión segura…» sin decir nunca qué pasó.
  it('lleva el motivo del paso al hueco que la pantalla lee', () => {
    const store = new WebChatStore();
    store.setAuth('unsupported', 'Esta cuenta pide una aplicación autorizada.');
    expect(store.project()).toMatchObject({ auth: 'unsupported', error: 'Esta cuenta pide una aplicación autorizada.' });
  });
  it('un paso con formulario no saca motivo ninguno', () => {
    const store = new WebChatStore();
    store.setAuth('phone', 'no toca');
    expect(store.project().error).toBe('');
  });
});
