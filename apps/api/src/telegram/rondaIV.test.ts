import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { executeWebOperation, type WebOperationContext } from './web-operations';

/**
 * La ronda IV mira el fijado de mensajes. `NativeBridge.java:4690-4695` pide `GetMessageProperties` antes de
 * fijar y solo fija `if (props.canBePinned)`; `:3876-3882`, el desfijado, no pregunta nada fuera de un foro y
 * dentro de uno vuelve a buscar el fijado del tema antes de limpiarlo con `UnpinAllForumTopicMessages`. El
 * puente web hacía las dos cosas a ciegas: fijaba lo que Telegram no admitía —el error venía crudo— y leía el
 * fijado del chat aunque la pantalla estuviera dentro de un tema.
 */

const puente = readFileSync(fileURLToPath(new URL('./web-operations.ts', import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
const NO = 'Telegram no permite esta acción sobre el mensaje.';

type Tramas = {
  pinned?: boolean;
  fijadoDelTema?: unknown[];
  ventana?: { active: string; self: string; topic: number };
};

function contexto(tramas: Tramas = {}) {
  const estado = { active: tramas.ventana?.active ?? '77', topic: tramas.ventana?.topic ?? 0 };
  const llamadas = vi.fn(async (query: Record<string, any>): Promise<Record<string, any>> => {
    if (query._ === 'getMessageProperties') return { _: 'messageProperties', can_be_pinned: tramas.pinned !== false };
    if (query._ === 'searchChatMessages') return { _: 'chatMessages', messages: tramas.fijadoDelTema ?? [], total_count: (tramas.fijadoDelTema ?? []).length };
    return { _: 'ok' };
  });
  const context = {
    invoke: llamadas,
    activeId: () => estado.active,
    selfId: () => tramas.ventana?.self ?? '9',
    topicOf: () => estado.topic,
    refreshHistory: async () => undefined,
    projectMessages: (items: Record<string, any>[]) => items.map(item => ({ id: String(item.id) })),
  } as unknown as WebOperationContext;
  return { context, llamadas, estado };
}

const pedidas = (mock: ReturnType<typeof vi.fn>, nombre: string) =>
  mock.mock.calls.map(call => call[0] as Record<string, any>).filter(query => query._ === nombre);

describe('la guarda de `can_be_pinned`, como el puente', () => {
  it('Telegram no lo permite: la negativa es la frase del puente y no se escribe nada', async () => {
    const { context, llamadas } = contexto({ pinned: false });
    await expect(executeWebOperation(context, 'message.pin', { id: '101' })).rejects.toThrow(NO);
    expect(pedidas(llamadas, 'pinChatMessage')).toEqual([]);
  });

  it('lo permite: la orden es la de `PinChatMessage(chatId, messageId, true, true)`', async () => {
    const { context, llamadas } = contexto();
    expect(await executeWebOperation(context, 'message.pin', { id: '101' })).toBe(true);
    expect(pedidas(llamadas, 'getMessageProperties')).toEqual([{ _: 'getMessageProperties', chat_id: '77', message_id: 101 }]);
    expect(pedidas(llamadas, 'pinChatMessage')).toEqual([{
      _: 'pinChatMessage', chat_id: '77', message_id: 101, disable_notification: true, only_for_self: true,
    }]);
  });

  it('desfijar fuera de un tema no pregunta propiedades: `:3880` va directo', async () => {
    const { context, llamadas } = contexto();
    expect(await executeWebOperation(context, 'message.pin', { id: '101', value: false })).toBe(true);
    expect(pedidas(llamadas, 'getMessageProperties')).toEqual([]);
    expect(pedidas(llamadas, 'unpinChatMessage')).toEqual([{ _: 'unpinChatMessage', chat_id: '77', message_id: 101 }]);
    expect(pedidas(llamadas, 'searchChatMessages')).toEqual([]);
  });
});

describe('el desfijado dentro de un tema abierto', () => {
  it('busca el fijado del tema antes de tocar nada', async () => {
    const { context, llamadas } = contexto({ ventana: { active: '77', self: '9', topic: 7 }, fijadoDelTema: [{ _: 'message', id: 101 }] });
    expect(await executeWebOperation(context, 'message.pin', { id: '101', value: false })).toBe(true);
    expect(pedidas(llamadas, 'searchChatMessages')).toEqual([{
      _: 'searchChatMessages', chat_id: '77', query: '', from_message_id: 0, offset: 0, limit: 1,
      filter: { _: 'searchMessagesFilterPinned' }, topic_id: { _: 'messageTopicForum', forum_topic_id: 7 },
    }]);
    expect(pedidas(llamadas, 'unpinAllForumTopicMessages')).toEqual([{ _: 'unpinAllForumTopicMessages', chat_id: '77', forum_topic_id: 7 }]);
    // El tema se despeja con su propia orden: `unpinChatMessage` limpiaría el fijado de todo el foro.
    expect(pedidas(llamadas, 'unpinChatMessage')).toEqual([]);
  });

  it('el mensaje de la pantalla ya no es el fijado del tema: no se escribe', async () => {
    const { context, llamadas } = contexto({ ventana: { active: '77', self: '9', topic: 7 }, fijadoDelTema: [{ _: 'message', id: 555 }] });
    await expect(executeWebOperation(context, 'message.pin', { id: '101', value: false })).rejects.toThrow('Ese mensaje ya no está fijado.');
    expect(pedidas(llamadas, 'unpinAllForumTopicMessages')).toEqual([]);
  });

  it('un tema sin fijado tampoco se despeja', async () => {
    const { context, llamadas } = contexto({ ventana: { active: '77', self: '9', topic: 7 }, fijadoDelTema: [] });
    await expect(executeWebOperation(context, 'message.pin', { id: '101', value: false })).rejects.toThrow('Ese mensaje ya no está fijado.');
    expect(pedidas(llamadas, 'unpinChatMessage')).toEqual([]);
  });

  it('la conversación cambió mientras viajaba la lectura: se aborta, como en `:3880`', async () => {
    const { context, llamadas, estado } = contexto({ ventana: { active: '77', self: '9', topic: 7 }, fijadoDelTema: [{ _: 'message', id: 101 }] });
    const burla = context.invoke as unknown as ReturnType<typeof vi.fn>;
    const original = burla.getMockImplementation() as unknown as (query: Record<string, any>) => Promise<Record<string, any>>;
    burla.mockImplementation(async (query: Record<string, any>) => {
      const answer = await original(query);
      if (query._ === 'searchChatMessages') estado.topic = 8;
      return answer;
    });
    await expect(executeWebOperation(context, 'message.pin', { id: '101', value: false })).rejects.toThrow('La conversación cambió.');
    expect(pedidas(llamadas, 'unpinAllForumTopicMessages')).toEqual([]);
  });

  it('otro chat no arrastra el tema de la ventana', async () => {
    const { context, llamadas } = contexto({ ventana: { active: '77', self: '9', topic: 7 } });
    await executeWebOperation(context, 'message.pin', { id: '101', value: false, chatId: '88' });
    expect(pedidas(llamadas, 'unpinChatMessage')).toEqual([{ _: 'unpinChatMessage', chat_id: '88', message_id: 101 }]);
    expect(pedidas(llamadas, 'searchChatMessages')).toEqual([]);
  });
});

describe('la barra de fijados, leída dentro del tema', () => {
  it('`chat.pinned` viaja con el tema abierto', async () => {
    const { context, llamadas } = contexto({ ventana: { active: '77', self: '9', topic: 7 }, fijadoDelTema: [{ _: 'message', id: 101 }] });
    await executeWebOperation(context, 'chat.pinned', {});
    const [query] = pedidas(llamadas, 'searchChatMessages');
    expect(query.topic_id).toEqual({ _: 'messageTopicForum', forum_topic_id: 7 });
    expect(query.limit).toBe(1);
  });

  it('`pinned.list` viaja con el tema abierto y su techo de cien', async () => {
    const { context, llamadas } = contexto({ ventana: { active: '77', self: '9', topic: 7 }, fijadoDelTema: [{ _: 'message', id: 101 }] });
    await executeWebOperation(context, 'pinned.list', {});
    const [query] = pedidas(llamadas, 'searchChatMessages');
    expect(query.topic_id).toEqual({ _: 'messageTopicForum', forum_topic_id: 7 });
    expect(query.limit).toBe(100);
  });

  it('sin tema abierto, la búsqueda es la del chat (`topic_id: null`)', async () => {
    const { context, llamadas } = contexto();
    await executeWebOperation(context, 'chat.pinned', {});
    expect(pedidas(llamadas, 'searchChatMessages')[0].topic_id).toBeNull();
  });
});

describe('lo que el puente oye y la web deja de oír, medido', () => {
  const java = (file: string) => readFileSync(fileURLToPath(new URL(`../../../../apps/mobile/android/app/src/main/java/cc/webrom/wrgram/${file}`, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
  const tdlib = readFileSync(fileURLToPath(new URL('./tdlib.ts', import.meta.url)), 'utf8').replace(/\r\n/g, '\n');

  it('Android fija solo en privados con `onlyForSelf`, y la web pasa el mismo par', () => {
    // `NativeBridge.java:4695`, los cuatro argumentos del constructor de `TdApi.java:139915-139931`.
    expect(java('NativeBridge.java')).toContain('else if(method.equals("message.pin")&&props.canBePinned)perform(new TdApi.PinChatMessage(message.chatId,message.id,true,true)');
    expect(puente).toContain("_: 'pinChatMessage', chat_id: target, message_id, disable_notification: true, only_for_self: true");
  });

  it('los siete avisos que Android oye y el puente no, siguen sin proyección web', () => {
    // No es un olvido: ninguno de los siete tiene una clave en el estado web que repintar. La FR cerró el octavo,
    // el del fondo por defecto de la cuenta, porque ese sí tenía qué repintar: los dos huecos del lienzo.
    for (const nombre of ['updateCall', 'updateNewCallSignalingData', 'updateFileAddedToDownloads', 'updateFileDownload', 'updateFileRemovedFromDownloads', 'updateChatMessageAutoDeleteTime']) {
      expect(tdlib).not.toContain(`case '${nombre}'`);
    }
    expect(tdlib).toContain("case 'updateFileDownloads'");
    expect(tdlib).toContain("case 'updateFile'");
    // El recuento de la ficha, sacado de los dos archivos y no de la memoria: cuántos brazos abre el puente y cuántos no tienen caso.
    const brazos = [...new Set([...java('TdSession.java').matchAll(/instanceof TdApi\.(Update[A-Za-z0-9_]+)/g)].map(match => match[1]))];
    expect(brazos.length).toBe(50);
    const sinCaso = brazos.filter(nombre => !tdlib.includes(`case '${nombre[0].toLowerCase()}${nombre.slice(1)}'`));
    expect(sinCaso.map(nombre => nombre[0].toLowerCase() + nombre.slice(1)).sort()).toEqual(
      ['updateCall', 'updateChatMessageAutoDeleteTime', 'updateFileAddedToDownloads', 'updateFileDownload', 'updateFileRemovedFromDownloads', 'updateMessageIsPinned', 'updateNewCallSignalingData'],
    );
  });

  it('el desfijado del puente web está en su propio auxilio, con sus dos frases', () => {
    expect(puente).toContain('async function unpinMessage(context: WebOperationContext, target: string, message_id: number): Promise<void>');
    expect(puente).toContain("invalid('Ese mensaje ya no está fijado.');");
    expect(puente).toContain("invalid('La conversación cambió.');");
  });
});

describe('ronda IV · la documentación, medida contra el archivo que describe', () => {
  const torre = readFileSync(fileURLToPath(new URL('../../../../docs/web-tdlib.md', import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
  const plan = readFileSync(fileURLToPath(new URL('../../../../docs/superpowers/plans/2026-11-25-web-parity.md', import.meta.url)), 'utf8');
  const valid = readFileSync(fileURLToPath(new URL('../../../../docs/validation.md', import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
  const java = readFileSync(fileURLToPath(new URL('../../../../apps/mobile/android/app/src/main/java/cc/webrom/wrgram/NativeBridge.java', import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
  const puenteFilas = puente.split('\n');
  const javaFilas = java.split('\n');
  const TDSession = readFileSync(fileURLToPath(new URL('../../../../apps/mobile/android/app/src/main/java/cc/webrom/wrgram/TdSession.java', import.meta.url)), 'utf8').replace(/\r\n/g, '\n').split('\n');

  it('la torre cuenta las dos guardas y le cede el turno a la ronda anterior', () => {
    expect(torre).toContain('Antes de V, el bloque más reciente sube al gateway las dos guardas con las que Android deja el fijado en mano (ronda IV).');
    expect(torre).toContain('Antes de IV, el bloque más reciente sube al gateway el repintado de la fila cuando cambia el grupo al que mira (ronda III).');
    expect(torre).toContain('Antes de II, el bloque más reciente no toca el gateway: la criba barre el árbol (ronda II).');
    expect(plan).toContain('## Ampliación hasta la ronda VIII');
    expect(plan).toContain('HH, II, III, IV, V, VI) añadieron bloques enteros');
    expect(valid).toContain('### Ronda IV web · el fijado, con las dos guardas del puente · 28 de noviembre de 2026');
    expect(valid).toContain('### Despliegue de la ronda IV · las dos guardas suben al gateway · 28 de noviembre de 2026');
  });

  it('las dos fichas están donde se leen, sin duplicado y en su orden', () => {
    const veces = (aguja: string) => valid.split(aguja).length - 1;
    expect(veces('### Ronda IV web ·'), 'la ficha de la ronda').toBe(1);
    expect(veces('### Despliegue de la ronda IV ·'), 'la ficha del viaje').toBe(1);
    expect(valid.indexOf('### Ronda III web')).toBeLessThan(valid.indexOf('### Ronda IV web'));
    expect(valid.indexOf('### Ronda IV web')).toBeLessThan(valid.indexOf('### Despliegue de la ronda IV'));
    // Importa el ` ·` final: sin él, el encabezado de IV casa también con el de III y el orden se finge.
    expect(valid.indexOf('### Despliegue de la ronda IV')).toBeLessThan(valid.indexOf('### Despliegue de la ronda III ·'));
    expect(valid.indexOf('### Despliegue de la ronda III ·')).toBeLessThan(valid.indexOf('### Despliegue de la ronda II ·'));
  });

  it('los renglones del puente que nombra la torre son los que la torre dice', () => {
    // Cada rango se comprueba abriendo el rango: la primera línea es la que se nombra y la última cierra el bloque.
    expect(puenteFilas[413]).toContain('const topicFor = (context: WebOperationContext, target: string)');
    expect(puenteFilas[418]).toBe('};');
    expect(puenteFilas[426]).toContain('async function unpinMessage(');
    expect(puenteFilas[434]).toBe('}');
    expect(puenteFilas[1514]).toContain("case 'message.pin'");
    expect(puenteFilas[1520]).toContain("_: 'getMessageProperties'");
    expect(puenteFilas[1521]).toContain('can_be_pinned !== true');
    expect(puenteFilas[1522]).toContain("_: 'pinChatMessage'");
    expect(puenteFilas[1524]).toBe('    }');
    expect(puenteFilas[1588]).toContain("case 'chat.pinned'");
    expect(puenteFilas[1589]).toContain("case 'pinned.list'");
    expect(puenteFilas[1594]).toContain('topic_id: topicFor(context, target)');
    expect(puenteFilas[1597]).toBe('    }');
    // Las trece llamadas de `topicFor` que cuenta la torre, contadas aquí.
    expect((puente.match(/topicFor\(context, /g) ?? []).length).toBe(13);
  });

  it('las líneas de Android que cita la torre siguen diciendo lo que dijo el puente', () => {
    expect(javaFilas[4689]).toContain('perform(new TdApi.GetMessageProperties');
    expect(javaFilas[4694]).toContain('else if(method.equals("message.pin")&&props.canBePinned)');
    expect(javaFilas[4696]).toContain('a.fail("Telegram no permite esta acción sobre el mensaje.")');
    expect(javaFilas[3875]).toContain('private void unpin(long id,Answer a)');
    expect(javaFilas[3878]).toContain('new TdApi.MessageTopicForum(topic)');
    expect(javaFilas[3878]).toContain('SearchMessagesFilterPinned');
    expect(javaFilas[3879]).toContain('perform(new TdApi.UnpinChatMessage(chat,id)');
    // `TdApi.java:139929`: el `onlyForSelf` es de privados, y el puente lo pasa igual.
    expect(readFileSync(fileURLToPath(new URL('../../../../apps/mobile/android/tdlib/vendor/java/org/drinkless/tdlib/TdApi.java', import.meta.url)), 'utf8')).toContain('Pass true to pin the message only for self; private chats only.');
    // El aviso que ER decidió no oír, citado por la torre con su renglón de `TdSession.java`.
    expect(TDSession[461]).toContain('UpdateMessageIsPinned');
    expect(TDSession[463]).toContain('if (value.chatId == activeChat) emit("messages")');
    expect(readFileSync(fileURLToPath(new URL('../../../../apps/mobile-ui/src/rondaES.test.ts', import.meta.url)), 'utf8')).toContain("expect(texto).not.toMatch(/case 'updateMessageIsPinned'/)");
  });

  it('la línea del portón que copia la torre es la que el portón imprime', () => {
    const salida = execFileSync(process.execPath, [fileURLToPath(new URL('../../../../scripts/check-web-parity.mjs', import.meta.url))], { encoding: 'utf8' });
    const [linea] = salida.split('\n').filter(l => l.startsWith('Paridad web:'));
    expect(linea).toContain('RPC=356, navegador=26, sesión=2, host-null=5, invocados-literales=325, pendientes=13, nombrados-sin-brazo=14');
    expect(linea).toContain('824 llamadas en 43 archivos (460 tipos, 283 verbos de 1076)'); // FK: el `getSupergroup` de la guarda del foro. La FN sube el cotejo con los tres alcances y los sonidos. La FO sube el cotejo con las dos lecturas nuevas del estado emoji, su segunda `getCustomEmojiStickers` y los dos tipos que traen. FP: el cotejo sube a 822 llamadas en 43 archivos: cuatro del espejo, dos del brazo, y se cae la `setChatBackground`.
    expect(torre).toContain('**RPC=354** con **325** verbos literales');
    expect(torre).toContain('**803 llamadas en 39 archivos (448 tipos, 278 verbos de 1076)**');
    expect(torre).toContain('**798** con **447** tipos y **275** verbos');
  });

  it('la ficha de la ronda trae sus dos medidas y su frase de cuenta real', () => {
    const [ficha] = valid.split('### Ronda IV web ·')[1].split('### Despliegue de la ronda IV ·');
    for (const aguja of ['**5.167**', '**344.939**', '**5.141**', '**342.490**', '803 llamadas en 39 archivos (448 tipos, 278 verbos de 1076)', 'Nada contra una cuenta real', 'rondaIV.test.ts']) {
      expect(ficha, `la ficha olvidó ${aguja}`).toContain(aguja);
    }
    const [viaje] = valid.split('### Despliegue de la ronda IV ·')[1].split('\n### ');
    for (const aguja of ['{"files":67,"differences":[]}', '"methods":354', 'Nada contra una cuenta real', 'pre-deploy-IV-']) {
      expect(viaje, `la ficha del viaje olvidó ${aguja}`).toContain(aguja);
    }
  });
});
