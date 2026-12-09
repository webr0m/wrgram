import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers(); });

/** El controlador guarda su conversación en la memoria del módulo, como la hoja nativa en el proceso. */
async function carga(): Promise<typeof import('./web-assistant')> {
  vi.resetModules();
  return await import('./web-assistant');
}

type Marco = Record<string, unknown>;

/** Un `fetch` que devuelve el json que se le ponga, con el código y los bytes que hagan falta. */
function servicio(respuestas: Record<string, { body?: unknown; ok?: boolean; text?: string }>) {
  const llamadas: { url: string; init: Record<string, unknown> }[] = [];
  const transport = vi.fn(async (url: string, init: Record<string, unknown> = {}) => {
    const caja = (init.signal as AbortSignal | undefined);
    if (caja?.aborted) throw new Error('aborted');
    llamadas.push({ url, init });
    const clave = url.endsWith('/status') ? 'status' : 'chat';
    const hoja = respuestas[clave] ?? {};
    const texto = hoja.text ?? JSON.stringify(hoja.body ?? {});
    return { ok: hoja.ok ?? true, status: (hoja.ok ?? true) ? 200 : 503, arrayBuffer: async () => new Uint8Array(Buffer.from(texto)) };
  });
  vi.stubGlobal('fetch', transport);
  return { llamadas, transport };
}

const marcos = (): { list: Marco[]; notify: (state: Marco) => void } => {
  const list: Marco[] = [];
  return { list, notify: state => list.push(JSON.parse(JSON.stringify(state)) as Marco) };
};

describe('WR IA en el navegador', () => {
  it('la pantalla recibe el motor seleccionado además de los seis campos originales', async () => {
    const asistente = await carga();
    expect(Object.keys(asistente.assistantFrame()).sort()).toEqual(['busy', 'consent', 'error', 'option', 'ready', 'state', 'turns']);
    expect(asistente.assistantFrame().state).toBe('Sin comprobar');
    expect(asistente.assistantFrame().turns).toEqual([]);
  });

  it('el estado viaja por HTTP propio: sin cookie, sin redirección y con la cabecera del servicio', async () => {
    const asistente = await carga();
    const red = servicio({ status: { body: { state: 'ready', provider: 'groq', model: 'openai/gpt-oss-20b', pricing: 'free-tier' } } });
    const { list, notify } = marcos();
    expect(await asistente.assistantOperation('assistant.status', {}, notify)).toBe(true);
    expect(list[0]).toEqual({ assistant: { state: 'Sin comprobar', ready: false, busy: true, consent: false, error: '', turns: [], option: 'primary' } });
    await vi.waitFor(() => expect(list.at(-1)?.assistant).toMatchObject({ state: 'Proveedor Groq disponible', ready: true }));
    expect(red.llamadas[0].url).toBe('/api/v1/assistant/status');
    expect(red.llamadas[0].init).toMatchObject({ method: 'GET', credentials: 'omit', redirect: 'error' });
    expect(red.llamadas[0].init.headers).toMatchObject({ accept: 'application/json', 'cache-control': 'no-store' });
  });

  it.each([
    ['not-configured', 'WR IA todavía no está configurada', false],
    ['model-missing', 'Proveedor no disponible', false],
    ['offline', 'Proveedor no disponible', false],
    ['ready', 'Proveedor Groq disponible', true],
  ])('el proveedor responde %s y la pantalla lo dice con su frase', async (state, frase, listo) => {
    const asistente = await carga();
    servicio({ status: { body: { state, provider: 'groq', model: 'gpt', pricing: 'free-tier' } } });
    const { list, notify } = marcos();
    await asistente.assistantOperation('assistant.status', {}, notify);
    await vi.waitFor(() => expect(list.at(-1)?.assistant).toMatchObject({ state: frase, busy: false }));
    expect(list.at(-1)?.assistant).toMatchObject({ state: frase, busy: false, error: '' });
    expect((list.at(-1)?.assistant as { ready: boolean }).ready).toBe(listo);
  });

  it('un estado que el servicio no sabe decir es conexión perdida, no un proveedor raro', async () => {
    const asistente = await carga();
    servicio({ status: { body: { state: 'magic', provider: 'groq', model: 'gpt', pricing: 'free-tier' } } });
    const { list, notify } = marcos();
    await asistente.assistantOperation('assistant.status', {}, notify);
    await vi.waitFor(() => expect(list.at(-1)?.assistant).toMatchObject({ state: 'Sin conexión al servicio de IA' }));
    expect(list.at(-1)?.assistant).toMatchObject({ ready: false, busy: false, error: 'No se pudo comprobar el servicio. Puedes volver a intentarlo.' });
  });

  it('un proveedor que ya no es Groq, un modelo larguísimo o un 503 tiran la comprobación', async () => {
    const casos = [
      { state: 'ready', provider: 'ollama', model: 'llama', pricing: 'local' },
      { state: 'ready', provider: 'groq', model: 'x'.repeat(201), pricing: 'free-tier' },
    ];
    for (const body of casos) {
      const asistente = await carga();
      servicio({ status: { body } });
      const { list, notify } = marcos();
      await asistente.assistantOperation('assistant.status', {}, notify);
      await vi.waitFor(() => expect(list.at(-1)?.assistant).toMatchObject({ state: 'Sin conexión al servicio de IA' }));
    }
    const asistente = await carga();
    servicio({ status: { ok: false, body: { message: 'WR IA no está habilitada en esta instalación.' } } });
    const { list, notify } = marcos();
    await asistente.assistantOperation('assistant.status', {}, notify);
    await vi.waitFor(() => expect(list.at(-1)?.assistant).toMatchObject({ error: 'No se pudo comprobar el servicio. Puedes volver a intentarlo.' }));
    expect(list.at(-1)?.assistant).not.toMatchObject({ error: expect.stringContaining('habilitada') });
  });

  it('un cuerpo de más de ciento noventa y seis kilobytes no se lee', async () => {
    const asistente = await carga();
    servicio({ status: { text: JSON.stringify({ state: 'ready', provider: 'groq', model: 'g'.repeat(200), pricing: 'free-tier' }) + 'x'.repeat(196609) } });
    const { list, notify } = marcos();
    await asistente.assistantOperation('assistant.status', {}, notify);
    await vi.waitFor(() => expect(list.at(-1)?.assistant).toMatchObject({ state: 'Sin conexión al servicio de IA' }));
  });

  it('el consentimiento se acepta y se revoca, y revocar borra la conversación', async () => {
    const asistente = await carga();
    servicio({
      status: { body: { state: 'ready', provider: 'groq', model: 'gpt', pricing: 'free-tier' } },
      chat: { body: { message: 'Una idea.', provider: 'groq', model: 'gpt', proposals: [] } },
    });
    const { list, notify } = marcos();
    await asistente.assistantOperation('assistant.status', {}, notify);
    await vi.waitFor(() => expect(list.at(-1)?.assistant).toMatchObject({ ready: true }));
    expect(await asistente.assistantOperation('assistant.consent', { value: true }, notify)).toBe(true);
    expect(list.at(-1)?.assistant).toMatchObject({ consent: true });
    expect(await asistente.assistantOperation('assistant.send', { text: 'Organiza mi idea' }, notify)).toBe(true);
    await vi.waitFor(() => expect(list.at(-1)?.assistant).toMatchObject({ turns: [{ role: 'user', content: 'Organiza mi idea' }, { role: 'assistant', content: 'Una idea.' }] }));
    expect(await asistente.assistantOperation('assistant.consent', { value: false }, notify)).toBe(true);
    expect(list.at(-1)?.assistant).toMatchObject({ consent: false, turns: [], busy: false, error: '' });
  });

  it('la casilla sin valor cuenta como negativa, que es lo que hace `getBoolean` del puente', async () => {
    const asistente = await carga();
    const { list, notify } = marcos();
    await asistente.assistantOperation('assistant.consent', { value: true }, notify);
    await asistente.assistantOperation('assistant.consent', {}, notify);
    expect(list.at(-1)?.assistant).toMatchObject({ consent: false });
  });

  it('sin proveedor comprobado o sin consentimiento no sale ni un byte', async () => {
    const asistente = await carga();
    const red = servicio({ chat: { body: { message: 'no', provider: 'groq', proposals: [] } } });
    const { notify } = marcos();
    expect(await asistente.assistantOperation('assistant.send', { text: 'hola' }, notify)).toBe(false);
    await asistente.assistantOperation('assistant.consent', { value: true }, notify);
    expect(await asistente.assistantOperation('assistant.send', { text: 'hola' }, notify)).toBe(false);
    expect(red.llamadas).toEqual([]);
  });

  it('un texto vacío, de más de cuatro mil o que no sea texto no se envían', async () => {
    const asistente = await carga();
    const red = servicio({
      status: { body: { state: 'ready', provider: 'groq', model: 'gpt', pricing: 'free-tier' } },
      chat: { body: { message: 'vale', provider: 'groq', proposals: [] } },
    });
    const { notify } = marcos();
    await asistente.assistantOperation('assistant.status', {}, notify);
    await vi.waitFor(() => expect(asistente.assistantFrame().ready).toBe(true));
    await asistente.assistantOperation('assistant.consent', { value: true }, notify);
    expect(await asistente.assistantOperation('assistant.send', { text: '   ' }, notify)).toBe(false);
    await expect(asistente.assistantOperation('assistant.send', { text: 'x'.repeat(4001) }, notify)).rejects.toThrow('Solicitud no válida o función no disponible.');
    await expect(asistente.assistantOperation('assistant.send', {}, notify)).rejects.toThrow('Solicitud no válida o función no disponible.');
    expect(chats(red)).toBe(0);
  });

  it('del historial solo viajan los ocho últimos turnos y lo que se escribe ahora', async () => {
    const asistente = await carga();
    const red = servicio({
      status: { body: { state: 'ready', provider: 'groq', model: 'gpt', pricing: 'free-tier' } },
      chat: { body: { message: 'uno', provider: 'groq', model: 'gpt', proposals: [] } },
    });
    const { notify } = marcos();
    await asistente.assistantOperation('assistant.status', {}, notify);
    await vi.waitFor(() => expect(asistente.assistantFrame().ready).toBe(true));
    await asistente.assistantOperation('assistant.consent', { value: true }, notify);
    for (let vuelta = 0; vuelta < 7; vuelta += 1) {
      await asistente.assistantOperation('assistant.send', { text: `paso ${vuelta}` }, notify);
      // La puerta de `busy` hace devolver `false` sin tocar la red mientras el viaje anterior no cierra, así que la
      // vuelta espera por la llamada y por el cierre, no solo por el conteo.
      await vi.waitFor(() => expect([chats(red), asistente.assistantFrame().busy]).toEqual([vuelta + 1, false]));
    }
    // `AssistantController.java:77`: `turns.clear()` antes de reescribir la ventana, que por eso no pasa de diez.
    expect(asistente.assistantFrame().turns.length).toBe(10);
    const mensajes = red.llamadas.filter(llamada => llamada.url.endsWith('/chat'))
      .map(llamada => JSON.parse(String(llamada.init.body)) as { messages: { role: string; content: string }[]; consent: boolean; provider: string });
    expect(mensajes.at(-1)?.consent).toBe(true);
    expect(mensajes.at(-1)?.provider).toBe('groq');
    expect(mensajes.at(-1)?.messages.length).toBeLessThanOrEqual(10);
    expect(mensajes.at(-1)?.messages.at(-1)).toEqual({ role: 'user', content: 'paso 6' });
    expect(mensajes.at(-1)?.messages.length).toBe(9);
    // La ventana corta por la cabecera: lo que la persona escribió la primera vez ya no viaja.
    expect(mensajes.at(-1)?.messages.some(turno => turno.content === 'paso 0')).toBe(false);
    expect(mensajes[0]?.messages).toEqual([{ role: 'user', content: 'paso 0' }]);
  });

  it('la respuesta solo es válida si repite proveedor, trae texto y su lista de propuestas', async () => {
    for (const body of [
      { message: 'algo', provider: 'ollama', model: 'gpt', proposals: [] },
      { message: 'x'.repeat(12001), provider: 'groq', model: 'gpt', proposals: [] },
      { message: 'algo', provider: 'groq', model: 'gpt' },
      { message: '   ', provider: 'groq', model: 'gpt', proposals: [] },
    ]) {
      const asistente = await carga();
      servicio({
        status: { body: { state: 'ready', provider: 'groq', model: 'gpt', pricing: 'free-tier' } },
        chat: { body },
      });
      const { list, notify } = marcos();
      await asistente.assistantOperation('assistant.status', {}, notify);
      await vi.waitFor(() => expect(asistente.assistantFrame().ready).toBe(true));
      await asistente.assistantOperation('assistant.consent', { value: true }, notify);
      expect(await asistente.assistantOperation('assistant.send', { text: 'piensa' }, notify)).toBe(true);
      await vi.waitFor(() => expect(list.at(-1)?.assistant).toMatchObject({ error: 'La generación no se confirmó. Tu instrucción no se ha borrado; no se reintentó ni se cambió de proveedor automáticamente.' }));
      expect(list.at(-1)?.assistant).toMatchObject({ busy: false, turns: [] });
    }
  });

  it('una propuesta de nota vale aunque el texto llegue vacío, y la pantalla no la recibe', async () => {
    const asistente = await carga();
    servicio({
      status: { body: { state: 'ready', provider: 'groq', model: 'gpt', pricing: 'free-tier' } },
      chat: { body: { message: '', provider: 'groq', model: 'gpt', proposals: [
        { type: 'prepare_personal_note', title: '  Idea  ', text: '  cuerpo  ' },
        { type: 'prepare_personal_note', title: '', text: 'sin título no' },
        { type: 'prepare_channel_note', title: 'no', text: 'no' },
        { type: 'prepare_personal_note', title: 'x'.repeat(81), text: 'larga' },
      ] } },
    });
    const { list, notify } = marcos();
    await asistente.assistantOperation('assistant.status', {}, notify);
    await vi.waitFor(() => expect(asistente.assistantFrame().ready).toBe(true));
    await asistente.assistantOperation('assistant.consent', { value: true }, notify);
    await asistente.assistantOperation('assistant.send', { text: 'dame notas' }, notify);
    await vi.waitFor(() => expect(list.at(-1)?.assistant).toMatchObject({ busy: false }));
    expect(list.at(-1)?.assistant).toMatchObject({ turns: [{ role: 'user', content: 'dame notas' }], error: '' });
    expect(Object.keys(list.at(-1)!.assistant as Record<string, unknown>).sort()).toEqual(['busy', 'consent', 'error', 'option', 'ready', 'state', 'turns']);
  });

  it('a los veinte segundos se corta la espera y se dice, sin reintentar', async () => {
    vi.useFakeTimers();
    const asistente = await carga();
    let abortado = false;
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: Record<string, unknown> = {}) => new Promise((_resolve, reject) => {
      (init.signal as AbortSignal).addEventListener('abort', () => { abortado = true; reject(new Error('aborted')); });
    })));
    const { list, notify } = marcos();
    await asistente.assistantOperation('assistant.consent', { value: true }, notify);
    // Sin proveedor comprobado `send` no sale: se comprueba primero y esa comprobación es la que se corta.
    const aceptado = await asistente.assistantOperation('assistant.status', {}, notify);
    expect(aceptado).toBe(true);
    expect(list.at(-1)?.assistant).toMatchObject({ busy: true });
    await vi.advanceTimersByTimeAsync(20_000);
    expect(abortado).toBe(true);
    expect(list.at(-1)?.assistant).toMatchObject({
      busy: false, state: 'Sin comprobar', error: 'El servicio de IA tardó demasiado. Se canceló la espera y no se reintentó automáticamente.',
    });
    vi.useRealTimers();
  });

  it('una revocación en mitad del viaje tira la respuesta que llegue después', async () => {
    const asistente = await carga();
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: Record<string, unknown> = {}) => new Promise((resolver, rechazo) => {
      (init.signal as AbortSignal).addEventListener('abort', () => rechazo(new Error('aborted')));
      setTimeout(() => resolver({
        ok: true, status: 200,
        arrayBuffer: async () => new Uint8Array(Buffer.from(JSON.stringify({ state: 'ready', provider: 'groq', model: 'gpt', pricing: 'free-tier' }))),
      }), 20);
    })));
    const { notify } = marcos();
    await asistente.assistantOperation('assistant.status', {}, notify);
    await asistente.assistantOperation('assistant.consent', { value: true }, notify);
    expect(asistente.assistantFrame().busy).toBe(true);
    await asistente.assistantOperation('assistant.consent', { value: false }, notify);
    expect(asistente.assistantFrame().busy).toBe(false);
    await new Promise(resolver => setTimeout(resolver, 60));
    expect(asistente.assistantFrame()).toMatchObject({ state: 'Sin comprobar', ready: false, busy: false, consent: false, error: '' });
  });

  it('el puerto pega el asistente al fotograma de estado y lo suelta al cerrar sesión', async () => {
    vi.resetModules();
    const { createHttpPort } = await import('./httpPort');
    const asistente = await import('./web-assistant');
    servicio({ status: { body: { state: 'ready', provider: 'groq', model: 'gpt', pricing: 'free-tier' } } });
    const fetchImpl = vi.fn(async (url: string, init: Record<string, unknown> = {}) => {
      if (String(url).endsWith('/session')) return { json: async () => ({ enabled: true, active: true, access: { checked: true, allowed: true, blocked: false, expiresAt: 0 } }) };
      if (String(url).endsWith('/session/logout')) return { json: async () => ({ ok: true }) };
      if (String(init.method) === 'POST') return { json: async () => ({ id: init.body ? JSON.parse(String(init.body)).id : '1', result: { selfId: '7', chats: [] } }) };
      return { json: async () => ({ enabled: true, active: true }) };
    });
    const port = createHttpPort({ fetchImpl });
    const heard: Record<string, unknown>[] = [];
    port.onmessage = event => heard.push(JSON.parse(event.data) as Record<string, unknown>);
    await port.postMessage(JSON.stringify({ id: '1', method: 'state', params: {} }));
    await vi.waitFor(() => expect(heard.at(-1)).toMatchObject({ id: '1' }));
    expect(heard.at(-1)!.result).toMatchObject({ assistant: { state: 'Sin comprobar', turns: [] } });
    const { notify } = marcos();
    await asistente.assistantOperation('assistant.status', {}, notify);
    await asistente.assistantOperation('assistant.consent', { value: true }, notify);
    await vi.waitFor(() => expect(asistente.assistantFrame().ready).toBe(true));
    await port.postMessage(JSON.stringify({ id: '2', method: 'state', params: {} }));
    await vi.waitFor(() => expect(heard.at(-1)).toMatchObject({ id: '2' }));
    expect(heard.at(-1)!.result).toMatchObject({ assistant: { state: 'Proveedor Groq disponible', ready: true } });
    await port.postMessage(JSON.stringify({ id: '3', method: 'logout', params: {} }));
    await vi.waitFor(() => expect(heard.some(frame => frame.id === '3' && frame.result === true)).toBe(true));
    expect(asistente.assistantFrame()).toMatchObject({ state: 'Proveedor Groq disponible', ready: true, turns: [], consent: false, busy: false });
  });
});

describe('selección independiente del motor alternativo', () => {
  it('borra historial y consentimiento al cambiar y nunca envía consultas alternativas a Groq', async () => {
    const assistant = await carga();
    const calls: { url: string; body?: Record<string, unknown> }[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
      const provider = url.includes('/qoder/') ? 'qoder' : 'groq';
      calls.push({ url, body: init.body ? JSON.parse(String(init.body)) : undefined });
      const body = url.endsWith('/status') ? { state: 'ready', provider, model: 'specific-model' } : { provider, message: 'Respuesta', proposals: [] };
      return { ok: true, arrayBuffer: async () => new Uint8Array(Buffer.from(JSON.stringify(body))) };
    }));
    await assistant.assistantOperation('assistant.status', {});
    await vi.waitFor(() => expect(assistant.assistantFrame().ready).toBe(true));
    await assistant.assistantOperation('assistant.consent', { value: true });
    await assistant.assistantOperation('assistant.send', { text: 'Solo principal' });
    await vi.waitFor(() => expect(assistant.assistantFrame().turns.length).toBe(2));
    await assistant.assistantOperation('assistant.status', { option: 'qoder' });
    expect(assistant.assistantFrame()).toMatchObject({ option: 'qoder', turns: [], consent: false });
    expect(await assistant.assistantOperation('assistant.send', { text: 'Sin consentimiento' })).toBe(false);
    await vi.waitFor(() => expect(assistant.assistantFrame().ready).toBe(true));
    await assistant.assistantOperation('assistant.consent', { value: true });
    await assistant.assistantOperation('assistant.send', { text: 'Solo alternativo' });
    await vi.waitFor(() => expect(assistant.assistantFrame().busy).toBe(false));
    expect(calls.at(-1)).toEqual({ url: '/api/v1/assistant/qoder/chat', body: { provider: 'qoder', consent: true, messages: [{ role: 'user', content: 'Solo alternativo' }] } });
    await assistant.assistantOperation('assistant.status', { option: 'qoder-efficient' });
    expect(assistant.assistantFrame()).toMatchObject({ turns: [], consent: false, option: 'qoder-efficient' });
    expect(await assistant.assistantOperation('assistant.send', { text: 'Sin consentimiento eficiente' })).toBe(false);
    await vi.waitFor(() => expect(assistant.assistantFrame().ready).toBe(true));
    await assistant.assistantOperation('assistant.consent', { value: true });
    await assistant.assistantOperation('assistant.send', { text: 'Solo eficiente' });
    await vi.waitFor(() => expect(assistant.assistantFrame().busy).toBe(false));
    expect(calls.at(-1)).toEqual({ url: '/api/v1/assistant/qoder/efficient/chat', body: { provider: 'qoder', consent: true, messages: [{ role: 'user', content: 'Solo eficiente' }] } });
    await assistant.assistantOperation('assistant.status', { option: 'primary' });
    expect(assistant.assistantFrame()).toMatchObject({ turns: [], consent: false, option: 'primary' });
  });
  it('selecciona el conjunto gratuito por su ruta propia y no cambia a Groq si no está habilitado', async () => {
    const assistant = await carga();
    const calls: { url: string; body?: Record<string, unknown> }[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
      calls.push({ url, body: init.body ? JSON.parse(String(init.body)) : undefined });
      if (url.endsWith('/status')) return { ok: true, arrayBuffer: async () => new Uint8Array(Buffer.from(JSON.stringify({ state: 'not-configured', provider: 'wria-free-pool', model: 'Groq + GLM-4.7 Flash', pricing: 'free-tier' }))) };
      return { ok: false, arrayBuffer: async () => new Uint8Array(Buffer.from(JSON.stringify({ message: 'No habilitado' }))) };
    }));
    await assistant.assistantOperation('assistant.status', { option: 'free-pool' });
    await vi.waitFor(() => expect(assistant.assistantFrame()).toMatchObject({ option: 'free-pool', ready: false, state: 'WR IA todavía no está configurada' }));
    await assistant.assistantOperation('assistant.consent', { value: true });
    expect(await assistant.assistantOperation('assistant.send', { text: 'Una idea propia' })).toBe(false);
    expect(calls.map(call => call.url)).toEqual(['/api/v1/assistant/free-pool/status']);
    expect(calls.some(call => call.url.includes('/chat'))).toBe(false);
    expect(assistant.assistantFrame()).toMatchObject({ option: 'free-pool', ready: false, consent: true });
  });
  it('rechaza opciones desconocidas antes de consultar la red', async () => {
    const assistant = await carga();
    const network = vi.fn(); vi.stubGlobal('fetch', network);
    await expect(assistant.assistantOperation('assistant.status', { option: 'unknown' })).rejects.toThrow();
    expect(network).not.toHaveBeenCalled();
  });
});

/** Cuántas peticiones de generación salieron de verdad. */
const chats = (red: { llamadas: { url: string }[] }): number => red.llamadas.filter(llamada => llamada.url.endsWith('/chat')).length;
