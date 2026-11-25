import type { NativePort } from './bridge';

export interface UpdateSource {
  addEventListener(type: 'message', listener: (event: { data: string }) => void): void;
  close(): void;
}

// El puerto no necesita toda la interfaz de `fetch`: le basta con una dirección, un saco de opciones y
// un cuerpo que sepa volverse json. Declararlo así permite probar las rutas sin fabricar un `Response`.
export type HttpFetch = (url: string, init?: Record<string, unknown>) => Promise<{ json(): Promise<unknown> }>;

export interface HttpPortOptions {
  rpcUrl?: string;
  streamUrl?: string;
  fetchImpl?: HttpFetch;
  SourceImpl?: new (url: string, init: { withCredentials: boolean }) => UpdateSource;
}

// `?preview=1` es el andamio de datos sintéticos: instalar allí el puerto dejaría la maqueta
// a merced de una sesión de Telegram que nadie ha pedido.
export function shouldInstallHttpPort(env: { hasNative: boolean; pathname: string; search: string }): boolean {
  if (env.hasNative) return false;
  if (new URLSearchParams(env.search).get('preview') === '1') return false;
  return env.pathname === '/app' || env.pathname.startsWith('/app/');
}

const SESSION_URL = '/api/v1/telegram/session';
const LOGOUT_URL = '/api/v1/telegram/session/logout';
const DISABLED = 'El cliente web TDLib está desactivado en este servidor.';
// `/v1/telegram/rpc` y las dos escrituras de sesión lo piden todo con la cabecera de cliente: el origen
// ya lo comprueba el servidor, y la cookie de sesión solo viaja con `same-origin`.
const WEB_HEADERS = { 'content-type': 'application/json', 'x-wrgram-client': 'web' };
// `state` es la única llamada que la interfaz lanza sin sesión, y `/v1/telegram/rpc` responde 401 con un
// cuerpo que no lleva `id`: el puente lo tiraría y la pantalla aguantaría los 8 s del plazo. Este frame
// es el que `Auth` sabe leer —`access.checked` para salir del arranque y `auth:'welcome'` para el formulario.
const WELCOME = { consent: false, auth: 'welcome', access: { checked: true, allowed: true, blocked: false, expiresAt: 0 } };

export function createHttpPort(options: HttpPortOptions = {}): NativePort & { close(): void } {
  const rpcUrl = options.rpcUrl ?? '/api/v1/telegram/rpc';
  const streamUrl = options.streamUrl ?? '/api/v1/telegram/updates';
  const send: HttpFetch = options.fetchImpl ?? ((url, init) => fetch(url, init as RequestInit));
  const Source = options.SourceImpl ?? (typeof EventSource === 'function'
    ? (EventSource as unknown as new (url: string, init: { withCredentials: boolean }) => UpdateSource)
    : undefined);
  let source: UpdateSource | null = null;
  // La sonda se hace una vez por arranque: el puente pregunta `state` en cada reintento y el servidor
  // limita `/session` a 120 por minuto por dirección. Crear y cerrar sesión la caducan.
  let probe: Promise<Record<string, unknown>> | null = null;
  const port: NativePort & { close(): void } = {
    onmessage: null,
    async postMessage(message: string) {
      const request = JSON.parse(message) as { id: string; method: string; params: Record<string, unknown> };
      const deliver = (answer: Record<string, unknown>) => { port.onmessage?.({ data: JSON.stringify(answer) }); };
      // Crear y cerrar sesión son rutas, no verbos del rpc: el puente http los resuelve aquí porque
      // `connect` y `logout` viajan siempre sin sesión activa, y el rpc la exige antes de mirar el método.
      try {
        if (request.method === 'connect') {
          const session = await postJson(SESSION_URL);
          probe = null;
          if (session.enabled === false) { deliver({ id: request.id, error: reason(session) }); return; }
          ensureStream();
          deliver({ id: request.id, result: true });
          deliver({ event: 'state', state: { consent: true, auth: step(session) } });
          return;
        }
        if (request.method === 'logout') {
          await postJson(LOGOUT_URL);
          probe = null;
          closeStream();
          deliver({ id: request.id, result: true });
          // `selfId` es lo que le dice al puente que la cuenta anterior ya no existe: sin ese cambio
          // mergea el frame sobre los chats del que se acaba de cerrar y se quedan en pantalla.
          deliver({ event: 'state', state: { ...WELCOME, selfId: '0' } });
          return;
        }
        if (request.method === 'state') {
          const session = await sessionProbe();
          if (session.enabled === false) { deliver({ id: request.id, error: reason(session) }); return; }
          if (session.active !== true) { deliver({ id: request.id, result: WELCOME }); return; }
          ensureStream();
        }
        deliver(await rpc(request.id, request.method, request.params));
      } catch {
        deliver({ id: request.id, error: 'El servidor web no respondió. Comprueba tu conexión.' });
      }
    },
    close() { closeStream(); },
  };
  function sessionProbe(): Promise<Record<string, unknown>> {
    if (!probe) probe = fetchJson(SESSION_URL, { method: 'GET' }).catch(error => { probe = null; throw error; });
    return probe;
  }
  async function rpc(id: string, method: string, params: Record<string, unknown>): Promise<Record<string, unknown>> {
    return await fetchJson(rpcUrl, {
      method: 'POST',
      headers: WEB_HEADERS,
      body: JSON.stringify({ id, method, params }),
    });
  }
  async function fetchJson(url: string, init: Record<string, unknown>): Promise<Record<string, unknown>> {
    const response = await send(url, { ...init, credentials: 'same-origin' });
    return await response.json() as Record<string, unknown>;
  }
  async function postJson(url: string): Promise<Record<string, unknown>> {
    return await fetchJson(url, { method: 'POST', headers: WEB_HEADERS, body: '{}' });
  }
  // Un `EventSource` que el servidor rechaza con 401 no se reabre nunca: el navegador lo da por muerto
  // para toda la página. Por eso el stream nace con la sesión y muere con ella, no en el arranque.
  function ensureStream() {
    if (!Source || source) return;
    source = new Source(streamUrl, { withCredentials: true });
    source.addEventListener('message', raw => {
      const event = JSON.parse(raw.data) as { type?: string; state?: unknown; auth?: { step?: string } };
      if (event.type === 'state') port.onmessage?.({ data: JSON.stringify({ event: 'state', state: event.state }) });
      if (event.type === 'auth' && typeof event.auth?.step === 'string') {
        port.onmessage?.({ data: JSON.stringify({ event: 'state', state: { auth: event.auth.step } }) });
      }
    });
  }
  function closeStream() { source?.close(); source = null; }
  return port;
}

const step = (session: Record<string, unknown>) => {
  const auth = session.auth as { step?: string } | undefined;
  return auth?.step ?? 'starting';
};
const reason = (session: Record<string, unknown>) => (typeof session.reason === 'string' ? session.reason : DISABLED);
