import { describe, expect, it, vi } from 'vitest';
import { createHttpPort, shouldInstallHttpPort } from './httpPort';
import { storedAppearance } from './web-appearance'; import { securityFrame } from './web-security'; import { buildTag } from './web-build';

const answer = (body: unknown) => ({ ok: true, json: async () => body });

class FakeSource {
  static opened: FakeSource[] = [];
  listener: ((event: { data: string }) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  readyState = 0;
  closed = false;
  constructor(readonly url: string, readonly init: { withCredentials: boolean }) { FakeSource.opened.push(this); }
  addEventListener(_type: 'message', listener: (event: { data: string }) => void) { this.listener = listener; }
  close() { this.closed = true; }
  emit(data: string) { this.listener?.({ data }); }
}

describe('puerto http', () => {
  it('marca el cambio de método para conservar cualquier sesión que ya esté autenticada', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(answer({ message: 'La sesión ya no es un acceso pendiente.' }));
    const port = createHttpPort({ fetchImpl, SourceImpl: FakeSource });
    const heard = vi.fn(); port.onmessage = heard;
    await port.postMessage(JSON.stringify({ id: 'switch', method: 'logout', params: { onlyPending: true } }));
    expect(fetchImpl).toHaveBeenCalledWith('/api/v1/telegram/session/logout', expect.objectContaining({ body: '{"onlyPending":true}', credentials: 'same-origin' }));
    expect(JSON.parse(heard.mock.calls[0][0].data)).toMatchObject({ id: 'switch', error: 'La sesión ya no es un acceso pendiente.' });
    port.close();
  });
  it('envuelve la petición con el id del puente y devuelve el resultado al oyente', async () => {
    const heard: string[] = [];
    const fetchImpl = vi.fn().mockResolvedValue(answer({ id: '1', result: { ok: true } }));
    const port = createHttpPort({ fetchImpl, SourceImpl: FakeSource });
    port.onmessage = event => heard.push(event.data);
    await port.postMessage(JSON.stringify({ id: '1', method: 'send.text', params: { text: 'hola' } }));
    expect(fetchImpl).toHaveBeenCalledWith('/api/v1/telegram/rpc',
      expect.objectContaining({
        method: 'POST', credentials: 'same-origin',
        headers: { 'content-type': 'application/json', 'x-wrgram-client': 'web', 'x-wrgram-build': buildTag() },
      }));
    expect(JSON.parse(heard[0]).result).toEqual({ ok: true });
    port.close();
  });
  it('reenvía el error con su nombre para que la interfaz distinga la negativa', async () => {
    const heard: string[] = [];
    const fetchImpl = vi.fn().mockResolvedValue(answer({ id: '2', error: 'no está disponible', name: 'metodo_no_implementado' }));
    const port = createHttpPort({ fetchImpl, SourceImpl: FakeSource });
    port.onmessage = event => heard.push(event.data);
    await port.postMessage(JSON.stringify({ id: '2', method: 'gifts.catalog', params: {} }));
    expect(JSON.parse(heard[0])).toEqual({ id: '2', error: 'no está disponible', name: 'metodo_no_implementado' });
  });
  it('entrega al puente los errores HTTP que el gateway devuelve sin id', async () => {
    const port = createHttpPort({
      fetchImpl: vi.fn().mockResolvedValue(answer({ message: 'No hay una sesión web activa.' })),
      SourceImpl: FakeSource,
    });
    const heard = vi.fn();
    port.onmessage = heard;
    await port.postMessage(JSON.stringify({ id: '2', method: 'chats.list', params: {} }));
    expect(heard).toHaveBeenCalledWith({ data: JSON.stringify({ id: '2', error: 'No hay una sesión web activa.' }) });
    port.close();
  });
  it('convierte el state del SSE en el evento que aplica el puente', async () => {
    const heard: string[] = [];
    const fetchImpl = vi.fn(async () => answer({ enabled: true, active: true, auth: { step: 'phone' } }));
    const port = createHttpPort({ fetchImpl, SourceImpl: FakeSource });
    port.onmessage = event => heard.push(event.data);
    await port.postMessage(JSON.stringify({ id: '1', method: 'connect', params: {} }));
    const antes = FakeSource.opened.length;
    FakeSource.opened[antes - 1].emit(JSON.stringify({ type: 'state', state: { ready: true } }));
    expect(JSON.parse(heard[heard.length - 1])).toEqual({ event: 'state', state: { ready: true } });
    FakeSource.opened[antes - 1].emit(JSON.stringify({ type: 'state', snapshot: true, state: { ready: true, chats: [] } }));
    expect(JSON.parse(heard[heard.length - 1])).toEqual({ event: 'state', snapshot: true, state: { ready: true, chats: [] } });
    port.close();
  });
  it('avisa en español si el servidor no responde', async () => {
    const heard: string[] = [];
    const port = createHttpPort({ fetchImpl: vi.fn().mockRejectedValue(new Error('offline')), SourceImpl: FakeSource });
    port.onmessage = event => heard.push(event.data);
    await port.postMessage(JSON.stringify({ id: '3', method: 'chats.list', params: {} }));
    expect(JSON.parse(heard[0])).toEqual({ id: '3', error: 'El servidor web no respondió. Comprueba tu conexión.' });
  });
  it('no instala el puerto donde ya manda el nativo', () => {
    expect(shouldInstallHttpPort({ hasNative: true, pathname: '/app/', search: '' })).toBe(false);
    expect(shouldInstallHttpPort({ hasNative: false, pathname: '/app/', search: '?preview=1' })).toBe(false);
    expect(shouldInstallHttpPort({ hasNative: false, pathname: '/app/', search: '' })).toBe(true);
    expect(shouldInstallHttpPort({ hasNative: false, pathname: '/', search: '' })).toBe(false);
  });
});

describe('la sesión de la pantalla de acceso', () => {
  const WELCOME = { consent: false, auth: 'welcome', access: { checked: true, allowed: true, blocked: false, expiresAt: 0 } };
  // `/v1/telegram/rpc` responde 401 antes de mirar el método cuando no hay cookie de sesión, así que
  // preguntar por el rpc dejaría el arranque colgado hasta el plazo de 8 s del puente.
  it('sin sesión no llama al rpc: entrega la pantalla de acceso', async () => {
    const heard: string[] = [];
    const fetchImpl = vi.fn(async (url: string) => answer(url === '/api/v1/telegram/session'
      ? { enabled: true, active: false }
      : { id: '9', result: { ready: true } }));
    const port = createHttpPort({ fetchImpl, SourceImpl: FakeSource });
    port.onmessage = event => heard.push(event.data);
    await port.postMessage(JSON.stringify({ id: '1', method: 'state', params: {} }));
    expect(fetchImpl).toHaveBeenCalledWith('/api/v1/telegram/session', expect.objectContaining({ method: 'GET', credentials: 'same-origin' }));
    expect(JSON.parse(heard[0])).toEqual({ id: '1', result: { ...WELCOME, appearance: storedAppearance() } });
    expect(fetchImpl.mock.calls.filter(call => call[0] === '/api/v1/telegram/rpc')).toHaveLength(0);
    port.close();
  });
  it('con sesión activa el estado sigue viniendo del rpc y la sonda no se repite', async () => {
    const heard: string[] = [];
    const fetchImpl = vi.fn(async (url: string, init?: Record<string, unknown>) => answer(url === '/api/v1/telegram/session'
      ? { enabled: true, active: true, auth: { enabled: true, active: true, step: 'code' } }
      : { id: JSON.parse(String(init?.body)).id, result: { ready: true, auth: 'code' } }));
    const port = createHttpPort({ fetchImpl, SourceImpl: FakeSource });
    port.onmessage = event => heard.push(event.data);
    await port.postMessage(JSON.stringify({ id: '2', method: 'state', params: {} }));
    await port.postMessage(JSON.stringify({ id: '3', method: 'state', params: {} }));
    expect(fetchImpl.mock.calls.filter(call => call[0] === '/api/v1/telegram/session')).toHaveLength(1);
    // `NativeSnapshot.java:42`: el fotograma de estado lleva también WR IA, que en el navegador arranca sin comprobar y la puerta de los complementos, que en el navegador cuelga de la cuenta; el bloqueo, medido en `rondaEC.test.ts`, es del aparato y pisa lo que venga del rpc.
    expect(JSON.parse(heard[1]).result).toEqual({ ready: true, auth: 'code', appearance: storedAppearance(), permissions: { notes: false, replies: false }, security: securityFrame(), assistant: { state: 'Sin comprobar', ready: false, busy: false, consent: false, error: '', turns: [], option: 'primary' } });
    port.close();
  });
  it('«connect» abre la sesión y enseña el paso que Telegram está pidiendo', async () => {
    const heard: string[] = [];
    const fetchImpl = vi.fn(async (url: string) => answer(url === '/api/v1/telegram/session'
      ? { enabled: true, active: true, auth: { enabled: true, active: true, step: 'phone' } }
      : { id: '4', result: {} }));
    const port = createHttpPort({ fetchImpl, SourceImpl: FakeSource });
    port.onmessage = event => heard.push(event.data);
    await port.postMessage(JSON.stringify({ id: '4', method: 'connect', params: {} }));
    expect(fetchImpl).toHaveBeenCalledWith('/api/v1/telegram/session', expect.objectContaining({
      method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-wrgram-client': 'web', 'x-wrgram-build': buildTag() },
    }));
    expect(JSON.parse(heard[0])).toEqual({ id: '4', result: true });
    expect(JSON.parse(heard[1])).toEqual({ event: 'state', state: { consent: true, auth: 'phone' } });
    port.close();
  });
  it('muestra el límite del gateway sin abrir el flujo ni simular la creación de una sesión', async () => {
    const before = FakeSource.opened.length;
    const port = createHttpPort({
      fetchImpl: vi.fn().mockResolvedValue(answer({ message: 'Hay demasiadas sesiones web activas.' })),
      SourceImpl: FakeSource,
    });
    const heard = vi.fn();
    port.onmessage = heard;
    await port.postMessage(JSON.stringify({ id: '6', method: 'connect', params: {} }));
    expect(heard).toHaveBeenCalledExactlyOnceWith({ data: JSON.stringify({ id: '6', error: 'Hay demasiadas sesiones web activas.' }) });
    expect(FakeSource.opened).toHaveLength(before);
    port.close();
  });
  it('«connect» enseña la puerta de edad cuando el servidor trae el recibo cerrado', async () => {
    // `NativeBridge.java:166` corta el puente antes de escribir un número; en la web lo dice `/session`,
    // que es la única ruta que existe cuando todavía no hay nada que el muro pueda proteger.
    const heard: string[] = [];
    const fetchImpl = vi.fn(async () => answer({ enabled: true, active: true, auth: { enabled: true, active: true, step: 'phone' },
      access: { checked: true, allowed: false, blocked: false, expiresAt: 0 } }));
    const port = createHttpPort({ fetchImpl, SourceImpl: FakeSource });
    port.onmessage = event => heard.push(event.data);
    await port.postMessage(JSON.stringify({ id: '4', method: 'connect', params: {} }));
    expect(JSON.parse(heard[1])).toEqual({ event: 'state', state: { consent: true, auth: 'phone', access: { checked: true, allowed: false, blocked: false, expiresAt: 0 } } });
    // Un cuerpo que no trae el recibo no lo inventa: la pantalla se queda con el marco que ya tenía.
    const oido: string[] = [];
    const sinRecibo = createHttpPort({ fetchImpl: vi.fn(async () => answer({ enabled: true, active: true, auth: { step: 'phone' }, access: { allowed: 'sí' } })), SourceImpl: FakeSource });
    sinRecibo.onmessage = event => oido.push(event.data);
    await sinRecibo.postMessage(JSON.stringify({ id: '5', method: 'connect', params: {} }));
    expect(JSON.parse(oido[1])).toEqual({ event: 'state', state: { consent: true, auth: 'phone' } });
    port.close(); sinRecibo.close();
  });
  it('«logout» cierra la sesión y devuelve la pantalla de acceso', async () => {
    const heard: string[] = [];
    const fetchImpl = vi.fn(async (url: string) => answer(url === '/api/v1/telegram/session/logout' ? { ok: true } : { id: '5', result: {} }));
    const port = createHttpPort({ fetchImpl, SourceImpl: FakeSource });
    port.onmessage = event => heard.push(event.data);
    await port.postMessage(JSON.stringify({ id: '5', method: 'logout', params: {} }));
    expect(fetchImpl).toHaveBeenCalledWith('/api/v1/telegram/session/logout', expect.objectContaining({ method: 'POST' }));
    expect(JSON.parse(heard[0])).toEqual({ id: '5', result: true });
    expect(JSON.parse(heard[1])).toEqual({ event: 'state', state: { ...WELCOME, selfId: '0' } });
    port.close();
  });
  // El navegador no puede inventar una sesión: si el servidor la tiene apagada, lo honesto es decir por qué.
  it('avisa del motivo cuando el servidor tiene el gateway apagado', async () => {
    const heard: string[] = [];
    const fetchImpl = vi.fn(async () => answer({ enabled: false, reason: 'El cliente web TDLib está desactivado en este servidor.' }));
    const port = createHttpPort({ fetchImpl, SourceImpl: FakeSource });
    port.onmessage = event => heard.push(event.data);
    await port.postMessage(JSON.stringify({ id: '6', method: 'connect', params: {} }));
    expect(JSON.parse(heard[0])).toEqual({ id: '6', error: 'El cliente web TDLib está desactivado en este servidor.' });
    expect(heard).toHaveLength(1);
    port.close();
  });
  it('«authenticate» viaja por el rpc como cualquier otro verbo, con el valor tal cual', async () => {
    const heard: string[] = [];
    const fetchImpl = vi.fn(async (_url: string, _init?: Record<string, unknown>) => answer({ id: '7', result: { ready: true } }));
    const port = createHttpPort({ fetchImpl, SourceImpl: FakeSource });
    port.onmessage = event => heard.push(event.data);
    await port.postMessage(JSON.stringify({ id: '7', method: 'authenticate', params: { value: '+34600111222' } }));
    expect(JSON.parse(String(fetchImpl.mock.calls[0][1]?.body))).toEqual({ id: '7', method: 'authenticate', params: { value: '+34600111222' } });
    expect(heard).toHaveLength(1);
    port.close();
  });
});

// El navegador no reabre un `EventSource` que el servidor rechazó con 401: lo da por muerto para toda
// la vida de la página. Abrir el stream en el arranque —cuando todavía no hay cookie— dejaba al cliente
// web sin otro canal que el primer frame de `connect`, que llega con el paso `starting` y nunca avanza.
describe('el stream de avisos vive con la sesión', () => {
  it('un 401 terminal comprueba la sesión y deja de reconectar si ya caducó',async()=>{
    vi.useFakeTimers();const before=FakeSource.opened.length;
    const fetchImpl=vi.fn().mockResolvedValueOnce(answer({enabled:true,active:true,auth:{step:'phone'}})).mockResolvedValue(answer({enabled:true,active:false}));
    const port=createHttpPort({fetchImpl,SourceImpl:FakeSource}),heard=vi.fn();port.onmessage=heard;
    try{
      await port.postMessage(JSON.stringify({id:'1',method:'connect',params:{}}));
      const stream=FakeSource.opened[before];stream.readyState=2;stream.onerror?.(new Event('error'));
      await vi.advanceTimersByTimeAsync(120000);
      expect(FakeSource.opened).toHaveLength(before+1);expect(stream.closed).toBe(true);
      expect(fetchImpl).toHaveBeenCalledTimes(2);expect(JSON.parse(heard.mock.calls.at(-1)![0].data)).toMatchObject({event:'state',state:{ready:false,auth:'welcome',selfId:'0'}});
    }finally{port.close();vi.useRealTimers();}
  });
  it('coalesce una lectura preservando el id de cada consumidor',async()=>{
    const fetchImpl=vi.fn().mockResolvedValue(answer({id:'1',result:{media:{id:42}}})),heard=vi.fn();
    const port=createHttpPort({fetchImpl,SourceImpl:FakeSource});port.onmessage=heard;
    try{
      await Promise.all(['1','2'].map(id=>port.postMessage(JSON.stringify({id,method:'customEmoji.get',params:{id:'42'}}))));
      expect(fetchImpl).toHaveBeenCalledOnce();expect(heard.mock.calls.map(call=>JSON.parse(call[0].data).id)).toEqual(['1','2']);
    }finally{port.close();}
  });
  const session = (active: boolean) => vi.fn(async (url: string) => answer(url === '/api/v1/telegram/session'
    ? { enabled: true, active, ...(active ? { auth: { enabled: true, active: true, step: 'phone' } } : {}) }
    : { id: '1', result: { ready: true, auth: 'phone' } }));

  it('no abre el stream mientras el servidor no confirma una sesión', async () => {
    const sin = FakeSource.opened.length;
    const port = createHttpPort({ fetchImpl: session(false), SourceImpl: FakeSource });
    port.onmessage = () => undefined;
    await port.postMessage(JSON.stringify({ id: '1', method: 'state', params: {} }));
    expect(FakeSource.opened).toHaveLength(sin);
    port.close();
  });
  it('«connect» abre el stream con la cookie de sesión puesta', async () => {
    const antes = FakeSource.opened.length;
    const port = createHttpPort({ fetchImpl: session(true), SourceImpl: FakeSource });
    port.onmessage = () => undefined;
    await port.postMessage(JSON.stringify({ id: '1', method: 'connect', params: {} }));
    const abierto = FakeSource.opened[antes];
    expect(abierto.url).toBe(`/api/v1/telegram/updates?b=${encodeURIComponent(buildTag())}`);
    expect(abierto.init.withCredentials).toBe(true);
    port.close();
  });
  it('una recarga con sesión viva también abre el stream', async () => {
    const antes = FakeSource.opened.length;
    const port = createHttpPort({ fetchImpl: session(true), SourceImpl: FakeSource });
    port.onmessage = () => undefined;
    await port.postMessage(JSON.stringify({ id: '1', method: 'state', params: {} }));
    expect(FakeSource.opened).toHaveLength(antes + 1);
    port.close();
  });

  it('espera la declaración aprobada antes de abrir el flujo protegido', async () => {
    const before = FakeSource.opened.length;
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(answer({ enabled: true, active: true, access: { allowed: false } }))
      .mockResolvedValueOnce(answer({ id: '2', result: { allowed: false } }))
      .mockResolvedValueOnce(answer({ id: '3', result: { allowed: true } }));
    const port = createHttpPort({ fetchImpl, SourceImpl: FakeSource });
    await port.postMessage(JSON.stringify({ id: '1', method: 'connect', params: {} }));
    await port.postMessage(JSON.stringify({ id: '2', method: 'access.declare', params: {} }));
    expect(FakeSource.opened).toHaveLength(before);
    await port.postMessage(JSON.stringify({ id: '3', method: 'access.declare', params: {} }));
    expect(FakeSource.opened).toHaveLength(before + 1);
    port.close();
  });

  it('recupera el snapshot tras un cierre terminal y cancela el reintento al cerrar el puerto', async () => {
    vi.useFakeTimers();
    const before = FakeSource.opened.length;
    const port = createHttpPort({ fetchImpl: session(true), SourceImpl: FakeSource });
    const heard = vi.fn();
    port.onmessage = heard;
    try {
      await port.postMessage(JSON.stringify({ id: '1', method: 'connect', params: {} }));
      const initial = FakeSource.opened[before];
      initial.onerror?.(new Event('error'));
      await vi.advanceTimersByTimeAsync(2_000);
      expect(FakeSource.opened).toHaveLength(before + 1);
      initial.readyState = 2;
      initial.onerror?.(new Event('error'));
      await vi.advanceTimersByTimeAsync(2_000);
      const recovered = FakeSource.opened[before + 1];
      expect(recovered).toBeDefined();
      recovered.emit(JSON.stringify({ type: 'state', snapshot: true, state: { mediaReady: [21] } }));
      expect(heard).toHaveBeenLastCalledWith({ data: JSON.stringify({ event: 'state', snapshot: true, state: { mediaReady: [21] } }) });
      recovered.readyState = 2;
      recovered.onerror?.(new Event('error'));
      port.close();
      await vi.advanceTimersByTimeAsync(30_000);
      expect(FakeSource.opened).toHaveLength(before + 2);
    } finally {
      port.close();
      vi.useRealTimers();
    }
  });
  it('un aviso de auth del stream avanza el paso que la pantalla estaba esperando', async () => {
    const heard: string[] = [];
    const antes = FakeSource.opened.length;
    const port = createHttpPort({ fetchImpl: session(true), SourceImpl: FakeSource });
    port.onmessage = event => heard.push(event.data);
    await port.postMessage(JSON.stringify({ id: '1', method: 'connect', params: {} }));
    FakeSource.opened[antes].emit(JSON.stringify({ type: 'auth', auth: { enabled: true, active: true, step: 'code' } }));
    expect(JSON.parse(heard[heard.length - 1])).toEqual({ event: 'state', state: { auth: 'code', qrImage: '' } }); // La clave viaja siempre: vacía borra el fotograma que quedó del paso anterior.
    FakeSource.opened[antes].emit(JSON.stringify({ type: 'auth', auth: { enabled: true, active: true, step: 'qr', qrImage: 'data:image/png;base64,iVBOR' } }));
    expect(JSON.parse(heard[heard.length - 1])).toEqual({ event: 'state', state: { auth: 'qr', qrImage: 'data:image/png;base64,iVBOR' } });
    port.close();
  });
  it('«logout» cierra el stream para que la sesión anterior no siga avisando', async () => {
    const antes = FakeSource.opened.length;
    const fetchImpl = vi.fn(async (url: string) => answer(url === '/api/v1/telegram/session/logout'
      ? { ok: true }
      : { enabled: true, active: true, auth: { enabled: true, active: true, step: 'phone' } }));
    const port = createHttpPort({ fetchImpl, SourceImpl: FakeSource });
    port.onmessage = () => undefined;
    await port.postMessage(JSON.stringify({ id: '1', method: 'connect', params: {} }));
    await port.postMessage(JSON.stringify({ id: '2', method: 'logout', params: {} }));
    expect(FakeSource.opened[antes].closed).toBe(true);
    expect(FakeSource.opened).toHaveLength(antes + 1);
    port.close();
  });
  it('mantiene la sesión y el flujo cuando el servidor rechaza el cierre', async () => {
    const before = FakeSource.opened.length;
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(answer({ enabled: true, active: true }))
      .mockResolvedValueOnce(answer({ message: 'El gateway no pudo cerrar la sesión.' }));
    const port = createHttpPort({ fetchImpl, SourceImpl: FakeSource });
    const heard = vi.fn();
    port.onmessage = heard;
    await port.postMessage(JSON.stringify({ id: '1', method: 'connect', params: {} }));
    heard.mockClear();
    await port.postMessage(JSON.stringify({ id: '2', method: 'logout', params: {} }));
    expect(heard).toHaveBeenCalledExactlyOnceWith({ data: JSON.stringify({ id: '2', error: 'El gateway no pudo cerrar la sesión.' }) });
    expect(FakeSource.opened[before].closed).toBe(false);
    port.close();
  });
});

describe('volver a la lista de chats en la web móvil', () => {
  it('traduce la selección vacía del gateway al cero del cliente, en el arranque y en SSE', async () => {
    const heard: Record<string, any>[] = [];
    const fetchImpl = vi.fn(async (url: string) => answer(url === '/api/v1/telegram/session'
      ? { enabled: true, active: true, auth: { step: 'ready' } }
      : { id: 'initial', result: { active: '', ready: true } }));
    const port = createHttpPort({ fetchImpl, SourceImpl: FakeSource });
    port.onmessage = event => heard.push(JSON.parse(event.data));
    await port.postMessage(JSON.stringify({ id: 'initial', method: 'state', params: {} }));
    expect(heard.find(item => item.id === 'initial')?.result.active).toBe('0');
    const source = FakeSource.opened.at(-1)!;
    source.emit(JSON.stringify({ type: 'state', state: { active: '' } }));
    expect(heard.at(-1)).toMatchObject({ event: 'state', state: { active: '0' } });
    source.emit(JSON.stringify({ type: 'state', state: { typing: '' } }));
    expect(heard.at(-1)?.state).toEqual({ typing: '' });
    port.close();
  });
});
