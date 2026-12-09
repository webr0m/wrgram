import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import {
  ADMIN_EVENT_ACTIONS, ADMIN_EVENT_FALLBACK, ADMIN_EVENT_LIMIT, ADMIN_FILTER_FIELDS, ADMIN_NO_CHAT,
  ADMIN_NO_SENDER, ADMIN_NO_USER, ADMIN_NOT_SUPER, ADMIN_SELF, ADMIN_TITLE_LIMIT,
  adminEventDescription, adminEventFilters, adminEventRow, adminLimit,
} from './web-adminevents';
import { executeWebOperation, type WebOperationContext } from './web-operations';

/**
 * La ronda DQ porta el registro de actividad de una comunidad: `adminEvents` de `NativeBridge.java:2301` y las
 * treinta y siete frases de `adminEventDescription` de `:2302-2341`.
 *
 * **Qué faltaba.** El brazo existía y no servía: devolvía el `chatEventLog` crudo de TDLib, mientras la pantalla
 * compartida pide `AdminEvent[]` (`App.tsx:393`) y Android le entrega un array de cuatro campos. `events.length`
 * sobre un objeto es `undefined`, así que el panel web siempre decía «Telegram no devolvió eventos recientes»
 * aunque la cuenta tuviera veinte. Y la petición estaba a merced del visitante —`params.query`, `params.from`,
 * `params.limit`— con `filters: null`, que es otra forma de no devolver nada.
 *
 * **Qué se prueba aquí.** Que las treinta y siete frases son las de sus treinta y siete filas java, en el orden en
 * que el puente las prueba, y que lo que el puente no nombra cae en su frase genérica; que las quince casillas de
 * `allEventFilters:1913` son quince y son las del constructor de `TdApi.java:15257`, en ese orden; que el techo de
 * la fila (`50`) y el del nombre (`80`, con la elipsis de `NativeSnapshot.limit:552`) están medidos; y que el brazo
 * corta por `chatTypeSupergroup` con la frase de `:2301`, no negocia la búsqueda ni el techo con quien llama, y
 * nombra al autor como lo nombra `senderName:1310-1316` —«Tú» la cuenta propia, «Usuario de Telegram» la persona que
 * no llegó al caché, «Conversación» el chat que no está, «Telegram» lo que no es ninguno de los dos—, con una
 * lectura por autor y no una por fila.
 */

const javaDir = '../../../mobile/android/app/src/main/java/cc/webrom/wrgram/';
const filas = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n');
const puente = filas(`${javaDir}NativeBridge.java`);
const ficha = filas(`${javaDir}NativeSnapshot.java`);
const sesion = filas(`${javaDir}TdSession.java`);
const schema = filas('../../../mobile/android/tdlib/vendor/java/org/drinkless/tdlib/TdApi.java');

function linea(filas: string[], n: number, aguja: string) {
  expect((filas[n - 1] ?? ''), `fila ${n}: ${aguja}`).toContain(aguja);
}

const pascal = (nombre: string) => nombre[0].toUpperCase() + nombre.slice(1);

describe('las treinta y siete frases, sobre sus treinta y siete filas de Java', () => {
  it('cada pareja cae sobre la línea que la escribe, en el orden del puente', () => {
    ADMIN_EVENT_ACTIONS.forEach(([nombre, frase], index) => {
      linea(puente, 2303 + index, `if(action instanceof TdApi.${pascal(nombre)})return "${frase}"`);
    });
    expect(ADMIN_EVENT_ACTIONS).toHaveLength(37);
  });
  it('la alternativa es la última fila del método', () => {
    linea(puente, 2340, `return "${ADMIN_EVENT_FALLBACK}"`);
    linea(puente, 2341, '}');
  });
  it('la tabla busca por el nombre de la acción y no por su forma', () => {
    expect(adminEventDescription({ _: 'chatEventTitleChanged', old_title: 'a', new_title: 'b' })).toBe('Cambió el nombre del chat');
    // Las acciones que la schema conoce y el puente no nombra, todas a la misma frase genérica.
    for (const nombre of ['chatEventSignMessagesToggled', 'chatEventBackgroundChanged', 'chatEventEmojiStatusChanged']) {
      expect(adminEventDescription({ _: nombre })).toBe(ADMIN_EVENT_FALLBACK);
    }
    expect(adminEventDescription(undefined)).toBe(ADMIN_EVENT_FALLBACK);
    expect(adminEventDescription({})).toBe(ADMIN_EVENT_FALLBACK);
  });
  it('ninguna frase se inventó aquí: todas están en el archivo de Android', () => {
    const cuerpo = puente.slice(2300, 2341).join('\n');
    for (const [, frase] of ADMIN_EVENT_ACTIONS) expect(cuerpo, frase).toContain(`"${frase}"`);
    expect(cuerpo).toContain(`"${ADMIN_NOT_SUPER}"`);
    // La otra negativa del puente es su `catch` del `JSONArray`: no tiene equivalente que proyectar aquí, y la
    // cabecera del módulo lo dice. Que siga en la fila 2301 es lo que esa nota afirma.
    expect(cuerpo).toContain('answer.fail("No se pudo preparar el registro de actividad.")');
  });
});

describe('la petición, medida sobre la fila del puente', () => {
  it('el techo de filas es el del `GetChatEventLog`', () => {
    linea(puente, 2301, `new TdApi.GetChatEventLog(chat.id,"",0,${ADMIN_EVENT_LIMIT},allEventFilters(),new long[0])`);
  });
  it('las quince casillas son las del constructor, en su orden', () => {
    linea(puente, 1913, `new TdApi.ChatEventLogFilters(${ADMIN_FILTER_FIELDS.map(() => 'true').join(',')})`);
    expect(ADMIN_FILTER_FIELDS).toHaveLength(15);
    const firma = schema[16215] ?? '';
    const parametros = [...firma.matchAll(/boolean ([a-zA-Z]+)/g)].map(match => match[1]);
    expect(parametros).toHaveLength(15);
    expect(parametros.map(nombre => nombre.replace(/[A-Z]/g, letra => `_${letra.toLowerCase()}`))).toEqual([...ADMIN_FILTER_FIELDS]);
  });
  it('el objeto no añade ni deja fuera ninguna', () => {
    const filtros = adminEventFilters();
    expect(Object.keys(filtros)).toEqual([...ADMIN_FILTER_FIELDS]);
    expect(Object.values(filtros).every(valor => valor === true)).toBe(true);
  });
  it('el nombre del autor se corta como lo corta el puente', () => {
    linea(puente, 2301, `NativeSnapshot.limit(actor,${ADMIN_TITLE_LIMIT})`);
    linea(ficha, 552, 'static String limit(String text,int size){return text.length()>size?text.substring(0,size)+"…":text;}');
    expect(adminLimit('x'.repeat(80))).toBe('x'.repeat(80));
    expect(adminLimit('x'.repeat(81))).toBe(`${'x'.repeat(80)}…`);
    expect(adminLimit('corto')).toBe('corto');
  });
});

describe('el brazo proyecta la fila que espera la pantalla', () => {
  const comunidad = { _: 'chat', id: '77', title: 'Comunidad 77', type: { _: 'chatTypeSupergroup', supergroup_id: '5' } };
  const log = (events: unknown[]) => ({ _: 'chatEventLog', events, count: events.length });
  type Tramas = { log?: unknown; usuarios?: Record<string, unknown>; chats?: Record<string, unknown> };

  function contexto(chat: unknown = comunidad, tramas: Tramas = {}, ventana = { active: '77', self: '9' }) {
    const invoke = vi.fn(async (query: Record<string, any>): Promise<Record<string, any>> => {
      if (query._ === 'getChat') {
        const clave = String(query.chat_id);
        if (tramas.chats && Object.hasOwn(tramas.chats, clave)) {
          if (tramas.chats[clave] === null) throw new Error('fuera del caché');
          return tramas.chats[clave] as Record<string, any>;
        }
        return chat as Record<string, any>;
      }
      if (query._ === 'getChatEventLog') return (tramas.log ?? log([])) as Record<string, any>;
      if (query._ === 'getUser') {
        const clave = String(query.user_id);
        if (tramas.usuarios && Object.hasOwn(tramas.usuarios, clave)) {
          if (tramas.usuarios[clave] === null) throw new Error('fuera del caché');
          return tramas.usuarios[clave] as Record<string, any>;
        }
        return { _: 'user', id: clave, first_name: `Persona ${clave}` };
      }
      return { _: 'ok' };
    });
    const context = { invoke, activeId: () => ventana.active, selfId: () => ventana.self } as unknown as WebOperationContext;
    return { context, invoke };
  }

  it('un chat que no es supergrupo se niega con la frase del puente y sin preguntar el registro', async () => {
    const { context, invoke } = contexto({ _: 'chat', id: '77', type: { _: 'chatTypeBasicGroup', basic_group_id: '3' } });
    await expect(executeWebOperation(context, 'groups.events', {})).rejects.toThrow(ADMIN_NOT_SUPER);
    expect(llamadas(invoke, 'getChatEventLog')).toHaveLength(0);
  });
  it('la petición es la de `:2301`: el chat de la ventana y nada negociado con quien llama', async () => {
    const { context, invoke } = contexto();
    await executeWebOperation(context, 'groups.events', { id: '88', query: 'borrado', limit: 900, from: 40 });
    expect(llamadas(invoke, 'getChatEventLog')).toEqual([{
      _: 'getChatEventLog', chat_id: '88', query: '', from_event_id: 0, limit: ADMIN_EVENT_LIMIT,
      filters: adminEventFilters(), user_ids: [],
    }]);
  });
  it('la fila sale con los cuatro campos que lee la pantalla', async () => {
    const { context } = contexto(comunidad, {
      log: log([
        { id: 12, date: 1_700_000_000, member_id: { _: 'messageSenderUser', user_id: '4' }, action: { _: 'chatEventMemberPromoted' } },
        { id: 13, date: 1_700_000_500, member_id: { _: 'messageSenderChat', chat_id: '77' }, action: { _: 'chatEventSlowModeDelayChanged' } },
      ]),
    });
    await expect(executeWebOperation(context, 'groups.events', {})).resolves.toEqual([
      { id: '12', date: 1_700_000_000, title: 'Persona 4', description: 'Cambió el rol de administrador de un miembro' },
      { id: '13', date: 1_700_000_500, title: 'Comunidad 77', description: 'Cambió el modo lento' },
    ]);
  });
  it('los cuatro nombres de `senderName`, cada uno sobre su fila', () => {
    linea(sesion, 1316, 'String senderName(TdApi.MessageSender sender)');
    linea(sesion, 1318, 'if (id == selfId)');
    linea(sesion, 1318, `return "${ADMIN_SELF}"`);
    linea(sesion, 1319, `return name == null ? "${ADMIN_NO_USER}" : name`);
    linea(sesion, 1321, `return chat == null ? "${ADMIN_NO_CHAT}" : chat.title`);
    linea(sesion, 1322, `return "${ADMIN_NO_SENDER}"`);
    expect(adminEventRow({ id: 1, date: 2 }, ADMIN_SELF)).toEqual({ id: '1', date: 2, title: ADMIN_SELF, description: ADMIN_EVENT_FALLBACK });
  });
  it('la cuenta propia se nombra sola y lo que no llegó al caché, por lo que falta', async () => {
    const { context, invoke } = contexto(comunidad, {
      log: log([
        { id: 1, date: 10, member_id: { _: 'messageSenderUser', user_id: '9' }, action: { _: 'chatEventMessageEdited' } },
        { id: 2, date: 11, member_id: { _: 'messageSenderUser', user_id: '404' }, action: { _: 'chatEventMessageDeleted' } },
        { id: 3, date: 12, member_id: { _: 'messageSenderChat', chat_id: '405' }, action: { _: 'chatEventPhotoChanged' } },
        { id: 4, date: 13, member_id: undefined, action: { _: 'chatEventPollStopped' } },
      ]),
      usuarios: { '404': null },
      chats: { '405': null },
    });
    const filas = await executeWebOperation(context, 'groups.events', {}) as Record<string, unknown>[];
    expect(filas.map(row => row.title)).toEqual([ADMIN_SELF, ADMIN_NO_USER, ADMIN_NO_CHAT, ADMIN_NO_SENDER]);
    // La cuenta propia no cuesta un `getUser`, y el chat de la comunidad tampoco se vuelve a pedir.
    expect(llamadas(invoke, 'getUser').map(query => query.user_id)).toEqual(['404']);
    expect(llamadas(invoke, 'getChat').map(query => query.chat_id)).toEqual(['77', '405']);
  });
  it('un autor que aparece en tres filas se lee una vez', async () => {
    const { context, invoke } = contexto(comunidad, {
      log: log([1, 2, 3].map(n => ({ id: n, date: n, member_id: { _: 'messageSenderUser', user_id: '4' }, action: { _: 'chatEventMemberLeft' } }))),
    });
    await expect(executeWebOperation(context, 'groups.events', {})).resolves.toHaveLength(3);
    expect(llamadas(invoke, 'getUser')).toHaveLength(1);
  });
  it('un nombre largo llega cortado con su elipsis', async () => {
    const { context } = contexto(comunidad, {
      log: log([{ id: 1, date: 1, member_id: { _: 'messageSenderUser', user_id: '4' }, action: { _: 'chatEventMemberJoined' } }]),
      usuarios: { '4': { _: 'user', id: '4', first_name: 'N'.repeat(90) } },
    });
    const [fila] = await executeWebOperation(context, 'groups.events', {}) as Record<string, unknown>[];
    expect(fila.title).toBe(`${'N'.repeat(ADMIN_TITLE_LIMIT)}…`);
  });
  it('un registro sin eventos responde una lista vacía, no un objeto', async () => {
    const { context } = contexto(comunidad, { log: { _: 'chatEventLog', count: 0 } });
    await expect(executeWebOperation(context, 'groups.events', {})).resolves.toEqual([]);
  });
});

function llamadas(invoke: ReturnType<typeof vi.fn>, nombre: string): Record<string, any>[] {
  return (invoke.mock.calls as [Record<string, any>][]).filter(([query]) => query._ === nombre).map(([query]) => query);
}
