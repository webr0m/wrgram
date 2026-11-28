import { describe, expect, it, vi } from 'vitest';
import { TdlibSession, mapTdMessage } from './tdlib';
import { handleRpc, WEB_METHODS } from './rpc';
import { chatRow, messageRow } from '@wrgram/telegram';
import type { TelegramWebConfig } from './config';

function liveSession() {
  const session = new TdlibSession({ persist: false, dataDir: '.private/tests-not-opened' } as TelegramWebConfig, 'test-web-parity'); (session as unknown as { ageStore: { allowed(): boolean } }).ageStore = { allowed: () => true }; // El muro de edad lee el almacén de la sesión; el directorio de esta prueba sigue sin abrirse.
  const invoke = vi.fn(async (query: Record<string, any>): Promise<Record<string, any>> => {
    if (query._ === 'getChat') return { _: 'chat', id: '100', title: 'Ana', type: { _: 'chatTypePrivate', user_id: '9' }, permissions: { can_send_basic_messages: true }, positions: [], notification_settings: {} };
    if (query._ === 'getUser') return { _: 'user', id: '9', first_name: 'Ana', type: { _: 'userTypeRegular' } };
    if (query._ === 'getChatHistory') return { messages: [] };
    if (query._ === 'sendMessage') return { _: 'message', id: 7, chat_id: '100', content: { _: 'messageText', text: query.input_message_content.text } };
    return { _: 'ok' };
  });
  const internals = session as unknown as { client: unknown; auth: unknown; meId: string; store: { setActive(id: string): void } };
  internals.client = { invoke };
  internals.auth = { step: 'ready' };
  internals.meId = '9';
  internals.store.setActive('100');
  return { session, invoke };
}

describe('puente web integrado con la sesión TDLib', () => {
  it('un método ampliado llega desde el RPC hasta TDLib y actualiza el snapshot', async () => {
    const { session, invoke } = liveSession();
    expect(await handleRpc(session, 'chat.pin', { id: '100', value: true })).toBe(true);
    expect(invoke).toHaveBeenCalledWith({ _: 'toggleChatIsPinned', chat_id: '100', chat_list: { _: 'chatListMain' }, is_pinned: true });
    expect(WEB_METHODS).toContain('chat.pin');
  });
  it('ninguna operación ampliada salta la autenticación', async () => {
    const { session, invoke } = liveSession();
    (session as unknown as { auth: unknown }).auth = { step: 'phone' };
    await expect(handleRpc(session, 'chat.pin', { id: '100', value: true })).rejects.toThrow();
    expect(invoke).not.toHaveBeenCalled();
  });
  it('send.text no pierde entidades, respuesta ni silencio', async () => {
    const { session, invoke } = liveSession();
    await handleRpc(session, 'send.text', { text: ' Hola ', entities: [{ type: 'bold', offset: 1, length: 4 }], reply: '5', silent: true });
    expect(invoke).toHaveBeenCalledWith(expect.objectContaining({
      _: 'sendMessage', chat_id: '100', reply_to: { _: 'inputMessageReplyToMessage', message_id: 5 },
      options: expect.objectContaining({ disable_notification: true }),
      input_message_content: expect.objectContaining({ text: expect.objectContaining({ text: ' Hola ', entities: [expect.objectContaining({ offset: 1, length: 4 })] }) }),
    }));
  });
  it('proyecta ids de mensajes que los comandos de la interfaz pueden devolver al servidor', () => {
    const raw = { id: 7, chat_id: '100', date: 1700000000, is_outgoing: true, content: { _: 'messageText', text: { text: 'hola', entities: [{ offset: 0, length: 4, type: { _: 'textEntityTypeBold' } }] } }, reply_to: { _: 'messageReplyToMessage', chat_id: '100', message_id: 5 } };
    const message = messageRow(mapTdMessage(raw, '9', 'Ana'));
    expect(message).toMatchObject({ id: '7', chatId: '100', date: 1700000000, reply: 'Respuesta a otro mensaje', replyTo: { chatId: '100', messageId: '5' }, entities: [{ type: 'bold', offset: 0, length: 4 }] });
    expect(message.id).toMatch(/^\d+$/);
  });
  it('las fechas de fila y de mensajes comparten segundos, como la interfaz Android', () => {
    expect(chatRow({ id: '100', lastMessageAt: 1700000000000 } as never).date).toBe(1700000000);
    expect(messageRow({ id: '9/100/7', messageId: 7, sentAt: 1700000000000 } as never).date).toBe(1700000000);
  });
  it('no permite que un borrador de otra cuenta escriba con la cookie actual', async () => {
    const { session, invoke } = liveSession();
    await expect(handleRpc(session, 'draft.set', { accountId: 'otra-cuenta', chatId: '100', text: 'privado', entities: [] })).rejects.toThrow('La cuenta cambió');
    expect(invoke).not.toHaveBeenCalled();
  });
  it('una foto real del historial conserva miniatura, pie y tamaños al llegar al estado', async () => {
    const { session, invoke } = liveSession();
    invoke.mockImplementation(async query => {
      if (query._ === 'getChatHistory') return { messages: [{ _: 'message', id: 7, chat_id: '100', date: 1700000000, content: { _: 'messagePhoto', caption: { text: 'En la playa' }, photo: { minithumbnail: { data: '/9j/AA==' }, sizes: [{ width: 320, height: 240, photo: { id: 20, size: 512 } }] } } }] };
      if (query._ === 'getChat') return { _: 'chat', id: '100', title: 'Ana', type: { _: 'chatTypePrivate', user_id: '9' }, permissions: { can_send_basic_messages: true }, positions: [] };
      if (query._ === 'getUser') return { _: 'user', id: '9', first_name: 'Ana' };
      return { _: 'ok' };
    });
    await session.openChat('100');
    expect(session.stateSnapshot().messages[0]).toMatchObject({ id: '7', text: 'En la playa', media: { id: 20, minithumbnail: 'data:image/jpeg;base64,/9j/AA==', variants: [{ id: 20, width: 320, height: 240, size: 512 }] } });
  });
  it('al autenticar carga la lista inicial sin depender de cambiar de pestaña', async () => {
    const { session, invoke } = liveSession();
    const original = invoke.getMockImplementation()!;
    invoke.mockImplementation(async query => {
      if (query._ === 'getMe') return { _: 'user', id: '9', first_name: 'Ana' };
      if (query._ === 'getChats') return { chat_ids: ['100'] };
      return original(query);
    });
    await (session as unknown as { loadMe(): Promise<void> }).loadMe();
    expect(session.stateSnapshot()).toMatchObject({ ready: true, chatsBusy: false, chats: [{ id: '100', title: 'Mensajes guardados' }] });
    expect(invoke).toHaveBeenCalledWith(expect.objectContaining({ _: 'loadChats', chat_list: { _: 'chatListMain' } }));
  });
  it('media.load no permite descargar un id que el snapshot no concedió', async () => {
    const { session, invoke } = liveSession();
    await expect(handleRpc(session, 'media.load', { id: 20 })).rejects.toMatchObject({ statusCode: 404 });
    expect(invoke).not.toHaveBeenCalled();
  });
});
