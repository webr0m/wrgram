import { describe, expect, it, vi } from 'vitest';
import { executeWebOperation, type WebOperationContext } from './web-operations';
import { LIVE_ALREADY, LIVE_BAD_PERIOD, LIVE_IN_FLIGHT, LIVE_MAX_HEADING, LIVE_MAX_PERIOD, LIVE_MIN_PERIOD, LIVE_PERMANENT,
  liveExpiresAt, liveHeading, livePeriod } from './web-extras';
import { handleRpc } from './rpc';
import { WEB_METHODS } from './rpc';
import type { TdlibSession } from './tdlib';

/**
 * La ronda DN le da brazo a `location.live.start` (`NativeBridge.java:861`). La pantalla y el andamio ya hacían su
 * parte desde la CB —el menú de cuatro duraciones (`liveLocation.ts:15-20`) y la tarjeta con su cuenta atrás—, pero
 * el nombre estaba en la agenda sin línea que lo atendiera, así que compartir una ubicación en directo desde el
 * navegador no escribía nada.
 *
 * **Qué se prueba aquí.** Las tres reglas de `LiveLocationPolicy.java` que puede medir un proceso sin sensor —la
 * cota del periodo (`:61-70`), el rumbo con su cero de «no se sabe» (`:76-81`) y el instante en que deja de
 * renovarse (`:87-90`)—; el orden de las dos negativas del puente (`:4829` delante de `:4831`), que es lo que hace
 * que una petición con la compartida abierta y el periodo fuera de cota oiga «Ya estás compartiendo…» y no la cota;
 * la forma exacta del `inputMessageLiveLocation` de `:4863-4864`, con el radio de aviso a cero; que el hilo lo pone
 * la sesión y no quien llama; y que `location.live.stop` suelte la marca solo de su propia fila, como `:4921`.
 */

const ahora = Math.floor(Date.now() / 1000);

function sesion(overrides: Record<string, any> = {}) {
  const invoke = vi.fn(async (query: Record<string, any>): Promise<Record<string, any>> => {
    if (query._ === 'getChat') {
      return { _: 'chat', id: '100', title: 'Ana', type: { _: 'chatTypePrivate', user_id: '9' },
        permissions: { can_send_other_messages: true, can_send_basic_messages: true }, ...overrides.chat };
    }
    if (query._ === 'sendMessage') return { _: 'message', id: 81, chat_id: '100', date: 1_700_000_000 };
    if (query._ === 'getMessage') {
      return { _: 'message', id: Number(query.message_id ?? 81), chat_id: '100', is_outgoing: true,
        content: { _: 'messageLiveLocation', expires_in: 600, location: { _: 'liveLocation', live_period: 900,
          location: { _: 'location', latitude: 40.416775, longitude: -3.70379 } } } };
    }
    return { _: 'ok' };
  });
  const live = { chat: '', message: 0, period: 0, expiresAt: 0, pending: false };
  const context: WebOperationContext = {
    invoke, activeId: () => '100', selfId: () => '9',
    openChat: vi.fn(async () => undefined), closeChat: vi.fn(async () => undefined),
    refreshChat: vi.fn(async () => undefined), refreshHistory: vi.fn(async () => undefined),
    projectMessages: async (items: Record<string, any>[]) => items,
    live, ...overrides,
  } as WebOperationContext;
  return { context, invoke, live };
}
const pedir = (context: WebOperationContext, params: Record<string, unknown> = {}) =>
  executeWebOperation(context, 'location.live.start', { latitude: 40.416775, longitude: -3.70379, accuracy: 24, period: 900, ...params });

describe('las tres reglas de la librería, medidas sobre `LiveLocationPolicy.java`', () => {
  it('el periodo vale entre el minuto y el día, o el valor de «sin límite»', () => {
    expect([LIVE_MIN_PERIOD, LIVE_MAX_PERIOD, LIVE_PERMANENT]).toEqual([60, 86_400, 2147483647]);
    for (const period of [60, 120, 3600, 86_400, LIVE_PERMANENT]) expect(livePeriod(period), `${period}`).toBe(period);
    for (const period of [0, 59, 86_401, -60, 1.5, 'novecientos', undefined, null]) {
      expect(livePeriod(period), `${period}`).toBe(LIVE_BAD_PERIOD);
    }
    expect(LIVE_BAD_PERIOD).toBe('Elige una duración entre 1 minuto y 24 horas.');
  });
  it('el rumbo que no se conoce es cero, y el que se pasa se queda en 360', () => {
    expect(liveHeading(null)).toBe(0);
    expect(liveHeading(undefined)).toBe(0);
    expect(liveHeading(Number.NaN)).toBe(0);
    expect(liveHeading(-90)).toBe(0);
    expect(liveHeading(45.4)).toBe(45);
    expect(liveHeading(361)).toBe(LIVE_MAX_HEADING);
  });
  it('con permanente no hay cuenta atrás, y la pantalla pinta cero', () => {
    expect(liveExpiresAt(1_700_000_000, LIVE_PERMANENT)).toBe(0);
    expect(liveExpiresAt(1_700_000_000, 0)).toBe(0);
    expect(liveExpiresAt(1_700_000_000, 900)).toBe(1_700_000_900);
  });
});

describe('el brazo escribe la ubicación en directo con la forma del puente', () => {
  it('manda el `liveLocation` de `:4863`, con el radio de aviso a cero', async () => {
    const { context, invoke } = sesion();
    await pedir(context);
    expect(invoke).toHaveBeenCalledWith(expect.objectContaining({
      _: 'sendMessage', chat_id: '100',
      input_message_content: {
        _: 'inputMessageLiveLocation',
        location: { _: 'liveLocation', location: { _: 'location', latitude: 40.416775, longitude: -3.70379, horizontal_accuracy: 24 },
          heading: 0, live_period: 900, proximity_alert_radius: 0 },
      },
    }));
  });
  it('el rumbo y la precisión llegan medidos por las reglas, no por quien llama', async () => {
    const { context, invoke } = sesion();
    await pedir(context, { heading: 412.6, accuracy: 9_000 });
    const enviado = invoke.mock.calls.find(([query]) => query._ === 'sendMessage')![0];
    expect(enviado.input_message_content.location.heading).toBe(LIVE_MAX_HEADING);
    expect(enviado.input_message_content.location.location.horizontal_accuracy).toBeLessThanOrEqual(500);
  });
  it('contesta la fila y el instante, como `:4867`, y se queda con la marca', async () => {
    const { context, live } = sesion();
    expect(await pedir(context)).toEqual({ id: '81', chatId: '100', expiresAt: 1_700_000_900 });
    expect(live).toMatchObject({ chat: '100', message: 81, period: 900, expiresAt: 1_700_000_900, pending: false });
  });
  it('el hilo lo pone la sesión, no la pantalla', async () => {
    const { context, invoke } = sesion({ topicOf: () => 7 });
    await pedir(context);
    expect(invoke).toHaveBeenCalledWith(expect.objectContaining({
      topic_id: { _: 'messageTopicForum', forum_topic_id: 7 },
    }));
  });
  it('un chat que no permite otros mensajes no comparte ubicación', async () => {
    const { context, invoke } = sesion({ chat: { permissions: { can_send_other_messages: false } } });
    await expect(pedir(context)).rejects.toThrow('Este chat no permite compartir ubicaciones.');
    expect(invoke.mock.calls.some(([query]) => query._ === 'sendMessage')).toBe(false);
  });
  it('la coordenada imposible no se escribe', async () => {
    for (const params of [{ latitude: 91 }, { longitude: 181 }, { latitude: 'nope' }, { latitude: undefined }]) {
      const { context, invoke } = sesion();
      await expect(pedir(context, params)).rejects.toThrow();
      expect(invoke.mock.calls.some(([query]) => query._ === 'sendMessage'), JSON.stringify(params)).toBe(false);
    }
  });
  it('si Telegram no devuelve la fila, no queda compartida abierta', async () => {
    const { context, live } = sesion();
    (context.invoke as ReturnType<typeof vi.fn>).mockImplementation(async (query: Record<string, any>) =>
      (query._ === 'sendMessage' ? { _: 'error', message: 'x' } : query._ === 'getChat'
        ? { _: 'chat', id: '100', permissions: { can_send_other_messages: true } } : { _: 'ok' }));
    await expect(pedir(context)).rejects.toThrow('Telegram no confirmó el envío. Comprueba el chat antes de repetirlo.');
    expect(live).toMatchObject({ message: 0, pending: false });
  });
});

describe('la compartida abierta, con el orden de `:4829-4830`', () => {
  it('la segunda se niega antes de mirar el periodo', async () => {
    const { context, invoke } = sesion({ live: { chat: '100', message: 81, period: 900, expiresAt: ahora + 600, pending: false } });
    await expect(pedir(context, { period: 30 })).rejects.toThrow(LIVE_ALREADY);
    expect(invoke.mock.calls.some(([query]) => query._ === 'sendMessage')).toBe(false);
  });
  it('la cuenta atrás vencida libera el hueco, que es lo que hace el reloj de `:4911`', async () => {
    const { context, invoke } = sesion({ live: { chat: '100', message: 81, period: 900, expiresAt: ahora - 1, pending: false } });
    await pedir(context, { period: 3600 });
    expect(invoke.mock.calls.some(([query]) => query._ === 'sendMessage')).toBe(true);
  });
  it('el «sin límite» no se libera solo: hay que detenerlo', async () => {
    const { context } = sesion({ live: { chat: '100', message: 81, period: LIVE_PERMANENT, expiresAt: 0, pending: false } });
    await expect(pedir(context)).rejects.toThrow(LIVE_ALREADY);
  });
  it('una solicitud en curso se niega con su frase y se suelta aunque falle', async () => {
    const { context, live } = sesion();
    live.pending = true;
    await expect(pedir(context)).rejects.toThrow(LIVE_IN_FLIGHT);
    live.pending = false;
    (context.invoke as ReturnType<typeof vi.fn>).mockImplementation(async (query: Record<string, any>) => {
      if (query._ === 'getChat') return { _: 'chat', id: '100', permissions: { can_send_other_messages: true } };
      if (query._ === 'sendMessage') throw new Error('se cayó');
      return { _: 'ok' };
    });
    await expect(pedir(context)).rejects.toThrow('se cayó');
    expect(live.pending).toBe(false);
  });
  it('la marca de otra fila no impide apagar la que se abrió', async () => {
    const { context, live, invoke } = sesion();
    await pedir(context);
    expect(live.message).toBe(81);
    // `NativeBridge.java:4921`: `if (liveMessage == id) stopLiveTracking()` —otra fila no suelta la marca—.
    await executeWebOperation(context, 'location.live.stop', { id: '55' });
    expect(live.message).toBe(81);
    expect(invoke.mock.calls.some(([query]) => query._ === 'editMessageLiveLocation')).toBe(true);
    await executeWebOperation(context, 'location.live.stop', { id: '81' });
    expect(live).toMatchObject({ chat: '', message: 0, period: 0, expiresAt: 0 });
  });
});

describe('la orden entra por el despacho y sigue siendo una escritura', () => {
  it('el rpc conoce el nombre y lo manda a las operaciones', async () => {
    expect(WEB_METHODS).toContain('location.live.start');
    const session = { webOperation: vi.fn(async () => ({ id: '81', chatId: '100', expiresAt: 1_700_000_900 })), age: () => ({ allowed: () => true }) } as unknown as
      Record<string, any> & TdlibSession;
    expect(await handleRpc(session, 'location.live.start', { period: 900 })).toEqual({ id: '81', chatId: '100', expiresAt: 1_700_000_900 });
    expect(session.webOperation).toHaveBeenCalledWith('location.live.start', { period: 900 });
  });
  it('no devuelve un `true` cuando lo que el puente contesta es un objeto', async () => {
    const { context } = sesion();
    expect(typeof await pedir(context)).toBe('object');
  });
});
