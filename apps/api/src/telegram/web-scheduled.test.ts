import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { executeWebOperation, type WebOperationContext } from './web-operations';
import type { TdValue } from './web-text';

/**
 * Ronda EU: la bandeja de programados escribe sobre la fila que ya está programada.
 *
 * **Qué faltaba.** `NativeBridge.java:204-226` hace las cuatro cosas con dos piezas: `withScheduledMessage`
 * (`:227-239`), que vuelve a leer `GetChatScheduledMessages` y solo obra sobre una fila que sigue programada en la
 * conversación abierta, y `EditMessageSchedulingState` (`:219`, `:225`), que le cambia el estado a esa fila —`null`
 * significa «envíalo ya»—. La web reprogramaba con `deleteMessages` seguido de `forwardMessages`: si el reenvío
 * fallaba, el mensaje programado ya no estaba; y `scheduled.delete` leía `params.ids`, una clave que la pantalla no
 * manda —`App.tsx:874` envía `messageId`—, así que borraba una lista vacía.
 *
 * **Qué se prueba aquí.** Las cuatro guardas de Android sobre sus renglones, el orden entre ellas (la hora se corta
 * antes de leer nada, como en `:208-210`) y la escritura única, con el identificador de la bandeja intacto. Las
 * frases se leen del java en vez de copiarse aquí: si el puente parafrasea, la prueba lo nota.
 *
 * **Lo que no viaja.** `schedule()` (`:219`, `:225`): en el aparato es el temporizador que re-ordena la bandeja
 * propia; aquí el refresco lo hacen `refreshHistory` y `refreshChat`, y el fotograma lo empuja la sesión.
 */

const java = readFileSync(new URL('../../../../apps/mobile/android/app/src/main/java/cc/webrom/wrgram/NativeBridge.java', import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');

/** La frase literal de un renglón del puente, leída en lugar de transcrita. */
function fraseJava(alineacion: number, capta: RegExp): string {
  const fila = java[alineacion - 1];
  const m = capta.exec(fila ?? '');
  if (!m) throw new Error(`el renglón ${alineacion} del puente no dice lo que la ronda espera: ${fila}`);
  return m[1];
}
const CAMBIO = fraseJava(228, /a\.fail\("([^"]+)"\)/);
const VENTANA = fraseJava(209, /IllegalArgumentException\("([^"]+)"\)/);
const RECURRENT = fraseJava(214, /a\.fail\("([^"]+)"\)/);
const PERDIDA = fraseJava(237, /a\.fail\("([^"]+)"\)/);

const hoy = Math.floor(Date.now() / 1000);
const fila = (overrides: Partial<TdValue> = {}) => ({ _: 'message', id: 9001, chat_id: 77, date: hoy, scheduling_state: { _: 'messageSchedulingStateSendAtDate', send_date: hoy + 3600, repeat_period: 0 }, ...overrides });

function arnnes(filas: TdValue[], alLeer?: () => void) {
  const invoke = vi.fn(async (query: TdValue) => {
    if (query._ === 'getChatScheduledMessages') { alLeer?.(); return { _: 'messages', messages: filas }; }
    return { _: 'ok' };
  });
  const refreshHistory = vi.fn(async () => []);
  const refreshChat = vi.fn(async () => {});
  const projectMessages = vi.fn(async (items: TdValue[]) => items.map(item => ({ id: String(item.id), web: { ...(item.scheduling_state ? { scheduledAt: hoy + 3600 } : {}) } })));
  const context = { invoke, selfId: () => '1', activeId: () => '77', refreshHistory, refreshChat, projectMessages } as unknown as WebOperationContext;
  return { context, invoke, refreshHistory, refreshChat, projectMessages };
}
const pedir = (context: WebOperationContext, method: string, params: TdValue = {}) =>
  executeWebOperation(context, method, params as never).catch((error: Error) => error.message);
const orden = (invoke: { mock: { calls: unknown[][] } }, nombre: string) =>
  invoke.mock.calls.some(call => (call[0] as TdValue)._ === nombre);

describe('ronda EU · leer la bandeja', () => {
  it('pregunta por la del panel y proyecta sus filas', async () => {
    const { context, invoke, projectMessages } = arnnes([fila()]);
    const rows = await executeWebOperation(context, 'scheduled.list', { id: '77' } as never);
    expect(invoke).toHaveBeenCalledWith({ _: 'getChatScheduledMessages', chat_id: '77' });
    expect(projectMessages).toHaveBeenCalledOnce();
    expect((rows as Array<Record<string, unknown>>)[0]).toMatchObject({ id: '9001', web: { scheduledAt: hoy + 3600 } });
  });

  it('el chat que no está delante no se lee', async () => {
    const invoke = vi.fn(async () => ({ _: 'ok' }));
    const context = { invoke, selfId: () => '1', activeId: () => '88' } as unknown as WebOperationContext;
    expect(await pedir(context, 'scheduled.delete', { id: '77', messageId: '9001' })).toBe(CAMBIO);
    expect(invoke).not.toHaveBeenCalled();
  });

  it('la fila que ya no está programada se dice con la frase del puente', async () => {
    const { context } = arnnes([{ _: 'message', id: 9002, chat_id: 77 }]);
    expect(await pedir(context, 'scheduled.delete', { id: '77', messageId: '9001' })).toBe(PERDIDA);
  });

  it('un mensaje de otro chat no vale, aunque el número coincida', async () => {
    const { context, invoke } = arnnes([fila({ chat_id: 78 })]);
    expect(await pedir(context, 'scheduled.sendNow', { id: '77', messageId: '9001' })).toBe(PERDIDA);
    expect(orden(invoke, 'editMessageSchedulingState')).toBe(false);
  });

  it('la conversación cambia mientras se lee y la escritura no llega', async () => {
    let activo = '77';
    const invoke = vi.fn(async (query: TdValue) => {
      if (query._ === 'getChatScheduledMessages') { activo = '99'; return { _: 'messages', messages: [fila()] }; }
      return { _: 'ok' };
    });
    const context = { invoke, selfId: () => '1', activeId: () => activo, refreshHistory: async () => [], refreshChat: async () => {} } as unknown as WebOperationContext;
    expect(await pedir(context, 'scheduled.reschedule', { id: '77', messageId: '9001', at: hoy + 7200 })).toBe(CAMBIO);
    expect(orden(invoke, 'editMessageSchedulingState')).toBe(false);
  });
});

describe('ronda EU · las dos escrituras cambian el estado, no la fila', () => {
  it('reprogramar escribe la nueva hora sobre el mismo identificador', async () => {
    const { context, invoke, refreshHistory, refreshChat } = arnnes([fila()]);
    expect(await pedir(context, 'scheduled.reschedule', { id: '77', messageId: '9001', at: hoy + 7200 })).toBe(true);
    expect(invoke).toHaveBeenCalledWith({ _: 'editMessageSchedulingState', chat_id: '77', message_id: 9001, scheduling_state: { _: 'messageSchedulingStateSendAtDate', send_date: hoy + 7200 } });
    expect(orden(invoke, 'deleteMessages')).toBe(false);
    expect(orden(invoke, 'forwardMessages')).toBe(false);
    expect(refreshHistory).toHaveBeenCalledOnce();
    expect(refreshChat).toHaveBeenCalledWith('77');
  });

  it('«cuando se conecte» escribe su estado, que en Windows no existe', async () => {
    const { context, invoke } = arnnes([fila()]);
    expect(await pedir(context, 'scheduled.reschedule', { id: '77', messageId: '9001', online: true })).toBe(true);
    expect(invoke).toHaveBeenCalledWith({ _: 'editMessageSchedulingState', chat_id: '77', message_id: 9001, scheduling_state: { _: 'messageSchedulingStateSendWhenOnline' } });
  });

  it('enviar ya es el estado nulo, no un contenido nuevo', async () => {
    const { context, invoke } = arnnes([fila()]);
    expect(await pedir(context, 'scheduled.sendNow', { id: '77', messageId: '9001' })).toBe(true);
    expect(invoke).toHaveBeenCalledWith({ _: 'editMessageSchedulingState', chat_id: '77', message_id: 9001, scheduling_state: null });
    expect(orden(invoke, 'sendMessage')).toBe(false);
  });

  it('la ventana se corta antes de leer la bandeja', async () => {
    for (const at of [hoy + 1, hoy + 368 * 86400, 0]) {
      const { context, invoke } = arnnes([fila()]);
      expect(await pedir(context, 'scheduled.reschedule', { id: '77', messageId: '9001', at }), String(at)).toBe(VENTANA);
      expect(invoke).not.toHaveBeenCalled();
    }
  });

  it('el recurrente no se reprograma ni se envía, pero sí se borra', async () => {
    const periodic = [fila({ scheduling_state: { _: 'messageSchedulingStateSendAtDate', send_date: hoy + 3600, repeat_period: 86400 } })];
    expect(await pedir(arnnes(periodic).context, 'scheduled.reschedule', { id: '77', messageId: '9001', at: hoy + 7200 })).toBe(RECURRENT);
    expect(await pedir(arnnes(periodic).context, 'scheduled.sendNow', { id: '77', messageId: '9001' })).toBe(RECURRENT);
    const { context, invoke } = arnnes(periodic);
    expect(await pedir(context, 'scheduled.delete', { id: '77', messageId: '9001' })).toBe(true);
    expect(invoke).toHaveBeenCalledWith({ _: 'deleteMessages', chat_id: '77', message_ids: [9001], revoke: true });
  });

  it('el identificador raro se niega antes de tocar la bandeja', async () => {
    for (const messageId of ['0', 'abc', '', '-4']) {
      const { context, invoke } = arnnes([fila()]);
      expect(await pedir(context, 'scheduled.delete', { id: '77', messageId })).not.toBe(true);
      expect(orden(invoke, 'deleteMessages'), messageId).toBe(false);
    }
  });
});
