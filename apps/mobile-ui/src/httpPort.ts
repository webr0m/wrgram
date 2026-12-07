import { WebRpcScheduler, rpcReadKey, retryAfterSeconds } from './web-rpc-scheduler'; import type { NativePort } from './bridge'; import { BROWSER_METHODS, browserOperation } from './web-browser'; import { storedAppearance, watchSystemTheme } from './web-appearance'; import { releaseAttachment } from './web-attachments'; import { LOCATION_METHODS, locationParams } from './web-location'; import { PUSH_METHODS, clearPushNote, pushOperation, realBrowser, watchChatOpen } from './web-push'; import { SHARE_METHODS, shareParams, watchShareInbox } from './web-share'; import { assistantFrame, clearAssistant } from './web-assistant'; import { permissionsFor, pluginAccount } from './web-plugins'; import { securityFrame, watchSecurity } from './web-security'; import { buildTag } from './web-build';

export interface UpdateSource {
  addEventListener(type: 'message', listener: (event: { data: string }) => void): void;
  close(): void;
  readonly readyState?: number;
  onerror?: ((event: Event) => void) | null;
}

import {BrowserCalls} from './web-calls';

// El puerto no necesita toda la interfaz de `fetch`: le basta con una dirección, un saco de opciones y
// un cuerpo que sepa volverse json. Declararlo así permite probar las rutas sin fabricar un `Response`.
export type HttpFetch = (url: string, init?: Record<string, unknown>) => Promise<{ status?: number; headers?: { get(name:string):string|null }; json(): Promise<unknown> }>;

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
const WEB_HEADERS = { 'content-type': 'application/json', 'x-wrgram-client': 'web', 'x-wrgram-build': buildTag() };
// `state` es la única llamada que la interfaz lanza sin sesión, y `/v1/telegram/rpc` responde 401 con un
// cuerpo que no lleva `id`: el puente lo tiraría y la pantalla aguantaría los 8 s del plazo. Este frame
// es el que `Auth` sabe leer —`access.checked` para salir del arranque y `auth:'welcome'` para el formulario.
const WELCOME = { consent: false, auth: 'welcome', access: { checked: true, allowed: true, blocked: false, expiresAt: 0 } };

export function createHttpPort(options: HttpPortOptions = {}): NativePort & { close(): void } {
  const rpcUrl = options.rpcUrl ?? '/api/v1/telegram/rpc';
  const streamUrl = options.streamUrl ?? `/api/v1/telegram/updates?b=${encodeURIComponent(buildTag())}`;
  const send: HttpFetch = options.fetchImpl ?? ((url, init) => fetch(url, init as RequestInit));
  const Source = options.SourceImpl ?? (typeof EventSource === 'function'
    ? (EventSource as unknown as new (url: string, init: { withCredentials: boolean }) => UpdateSource)
    : undefined);
  let epoch = 0; let scheduler = new WebRpcScheduler(); let sessionActive = false; let closed = false; let source: UpdateSource | null = null; let themeWatch: (() => void) | undefined; let securityWatch: (() => void) | undefined; let pushWatch: (() => void) | undefined; let shareWatch: (() => void) | undefined;
  let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  let reconnectDelay = 2_000;
  // El servicio de avisos del equipo: una sola ventana, la de esta pestaña (`web-push.ts`).
  const pushBrowser = realBrowser();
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
      try { if (BROWSER_METHODS.has(request.method)) { try { const done = await browserOperation(request.method, request.params, state => deliver({ event: 'state', state })); deliver({ id: request.id, result: done }); if (request.method === 'appearance' && request.params.typing === false) void rpc(request.id, 'typing', { active: false }).catch(() => undefined); } catch (error) { deliver({ id: request.id, error: error instanceof Error ? error.message : 'El navegador no pudo completar la operación.' }); } return; }
        if(request.method==='call.open'){
          try{deliver({id:request.id,result:await calls.open(request.params)});}catch(error){deliver({id:request.id,error:error instanceof Error?error.message:'No se pudo iniciar la llamada.'});}return;
        }
        if (PUSH_METHODS.has(request.method)) {
          // Los tres de `NativeBridge.java:520-522` (ronda EH): el permiso y la suscripción son del equipo, la marca y
          // el retrato son del gateway. No se mandan crudos: `pushOperation` los enriquece, y si el navegador se niega
          // responde `true` callando —que es lo que calla Android— dejando que lo cuente el retrato de `status`.
          try { deliver({ id: request.id, result: await pushOperation(request.method, request.params, (m, p) => rpc(request.id, m, p), pushBrowser) }); }
          catch (error) { deliver({ id: request.id, error: error instanceof Error ? error.message : 'El navegador no pudo registrar los avisos.' }); }
          return;
        }
        if (LOCATION_METHODS.has(request.method)) {
          try {
            const located = await locationParams(request.method, request.params);
            if (!located) { deliver({ id: request.id, result: false }); return; }
            request.params = located;
          } catch (error) {
            deliver({ id: request.id, error: error instanceof Error ? error.message : 'El navegador no pudo leer tu ubicación.' });
            return;
          }
        }
        if (SHARE_METHODS.has(request.method)) {
          // `NativeBridge.java:887` (ronda EI). Android mueve lo que `ShellActivity` ya copió a `share-inbox`; aquí las
          // bytes están en el navegador, así que el puerto las sube al almacén del gateway y cambia el asa de la
          // bandeja por el vale con el que habla el brazo. El viajero no manda rutas ni en un caso ni en el otro.
          try { request.params = await shareParams(request.params, (m, p) => rpc(request.id, m, p)); }
          catch (error) { deliver({ id: request.id, error: error instanceof Error ? error.message : 'El navegador no pudo preparar los archivos compartidos.' }); return; }
        }
        if (request.method === 'connect') {
          const session = await postJson(SESSION_URL);
          probe = null;
          if (session.active !== true || session.enabled !== true) { deliver({ id: request.id, error: session.enabled === false ? reason(session) : gatewayMessage(session) }); return; }
          sessionActive = true; if (accessOf(session).access?.allowed !== false) ensureStream();
          deliver({ id: request.id, result: true });
          deliver({ event: 'state', state: { consent: true, auth: step(session), ...accessOf(session) } });
          return;
        }
        if (request.method === 'logout') {
          epoch++; scheduler.close(); scheduler = new WebRpcScheduler(); const response = await postJson(LOGOUT_URL, request.params.onlyPending === true ? { onlyPending: true } : {}); if (response.ok !== true) { deliver({ id: request.id, error: gatewayMessage(response) }); return; }
          sessionActive = false; probe = null; clearAssistant(); clearPushNote(); pluginAccount(''); callaDuplex(); // `NativeBridge.java:533`: cerrar sesión tira también la conversación con WR IA, que vive en la memoria del navegador, y la nota con la que el equipo explicó la última negativa de registro.
          calls.reset();closeStream();
          deliver({ id: request.id, result: true });
          // `selfId` es lo que le dice al puente que la cuenta anterior ya no existe: sin ese cambio
          // mergea el frame sobre los chats del que se acaba de cerrar y se quedan en pantalla.
          deliver({ event: 'state', state: { ...WELCOME, selfId: '0' } });
          return;
        }
        if (request.method === 'state') {
          const session = await sessionProbe();
          if (session.enabled !== true || typeof session.active !== 'boolean') { deliver({ id: request.id, error: session.enabled === false ? reason(session) : gatewayMessage(session) }); return; }
          if (session.active !== true) { deliver({ id: request.id, result: { ...WELCOME, appearance: storedAppearance() } }); return; }
          sessionActive = true; if (accessOf(session).access?.allowed !== false) ensureStream();
        }
        // El descarte sí viaja: las bytes están en el miniPC y hay que borrarlas. Aquí solo se suelta el
        // fotograma que quedó en memoria del navegador.
        if (request.method === 'attachment.discard') releaseAttachment(request.params.token);
        // `NativeBridge.java:750`: con el ajuste apagado el puente contesta `true` y no mueve nada. El ajuste es
        // del equipo, así que el corte lo hace el puerto antes de subir la orden; lo que estaba en vuelo lo cortó
        // la propia escritura del ajuste (`:3185`, más arriba en esta función).
        if (request.method === 'typing' && storedAppearance().typing === false) { deliver({ id: request.id, result: true }); return; }
        const answer = await rpc(request.id, request.method, request.params);
        if (request.method === 'access.declare' && !answer.error && (answer.result as { allowed?: unknown } | undefined)?.allowed === true) {
          probe = null;
          ensureStream();
        }
        deliver(withAppearance(request.method, await completeBrowserResult(request.method, answer)));
      } catch (error) {
        deliver({ id: request.id, error: error instanceof Error && /esperar|pendientes|transporte web/.test(error.message) ? error.message : 'El servidor web no respondió. Comprueba tu conexión.' });
      }
    },
    close() { calls.close();closed = true; sessionActive = false; scheduler.close(); closeStream(); callaDuplex(); pushWatch?.(); shareWatch?.(); securityWatch?.(); securityWatch = undefined; }
  };
  let callSequence=800000000000;
  const calls=new BrowserCalls(async(method,params)=>{
    const answer=await rpc(String(++callSequence),method,params);
    if(typeof answer.error==='string')throw new Error(answer.error);return answer.result;
  });
  function sessionProbe(): Promise<Record<string, unknown>> {
    if (!probe) probe = fetchJson(SESSION_URL, { method: 'GET' }).catch(error => { probe = null; throw error; });
    return probe;
  }
  async function rpc(id: string, method: string, params: Record<string, unknown>): Promise<Record<string, unknown>> {
    const requestedEpoch=epoch; const readKey=rpcReadKey(method, params); return await scheduler.run(readKey ? `${epoch}:${readKey}` : undefined, () => fetchJson(rpcUrl, {
      method: 'POST',
      headers: WEB_HEADERS,
      body: JSON.stringify({ id, method, params }),
    }).then(answer=>rpcAnswer(id,answer))).then(answer => requestedEpoch!==epoch ? {id,error:'La sesión cambió. Vuelve a abrir la conversación.'} : readKey ? {...answer,id} : answer);
  }
  async function fetchJson(url: string, init: Record<string, unknown>): Promise<Record<string, unknown>> {
    const response = await send(url, { ...init, credentials: 'same-origin' });
    const body = responseBody(await response.json()); if (response.status === 429 && !/^Telegram pide esperar/.test(String(body.error ?? body.message ?? ''))) { const seconds = retryAfterSeconds(response.headers?.get('retry-after'), body); scheduler.block(seconds); return { ...body, message: `El servidor pide esperar ${seconds} segundos. No se repitió ninguna operación.` }; } return body;
  }
  async function postJson(url: string, body: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
    return await fetchJson(url, { method: 'POST', headers: WEB_HEADERS, body: JSON.stringify(body) });
  }
  // Una respuesta HTTP terminal deja EventSource en CLOSED. Un corte normal queda en CONNECTING
  // y ya lo reintenta el navegador, sin abrir una segunda conexión.
  function ensureStream() {
    if (closed || !sessionActive || !Source || source || reconnectTimer !== undefined) return;
    const streamEpoch=epoch; const stream = new Source(streamUrl, { withCredentials: true });
    source = stream;
    themeWatch ??= watchSystemTheme(state => port.onmessage?.({ data: JSON.stringify({ event: 'state', state }) }));
    stream.onerror = () => {
      if (source !== stream || stream.readyState !== 2) return;
      source = null; stream.close();
      reconnectTimer = setTimeout(() => { reconnectTimer = undefined; void fetchJson(SESSION_URL, {method:'GET'}).then(session => { if(closed||streamEpoch!==epoch)return; if(session.active === false){sessionActive=false;probe=null;closeStream();port.onmessage?.({data:JSON.stringify({event:'state',state:{...WELCOME,selfId:'0',ready:false}})});return;} ensureStream(); }, () => { if(!closed)ensureStream(); }); }, reconnectDelay);
      reconnectDelay = Math.min(reconnectDelay * 2, 30_000);
    };
    stream.addEventListener('message', raw => {
      if (source !== stream) return;
      reconnectDelay = 2_000;
      const event = JSON.parse(raw.data) as { type?: string; snapshot?: boolean; state?: unknown; auth?: { step?: string; qrImage?: string } };
      if(event.type==='call'||event.type==='callSignal')calls.event(event as Record<string,unknown>);
      if (event.type === 'state') port.onmessage?.({ data: JSON.stringify({ event: 'state', ...(event.snapshot === true ? { snapshot: true } : {}), state: withHuecos(event.state) }) });
      if (event.type === 'auth' && typeof event.auth?.step === 'string') {
        port.onmessage?.({ data: JSON.stringify({ event: 'state', state: { auth: event.auth.step, qrImage: event.auth.qrImage ?? '' } }) }); // El `qrImage` vacío borra el fotograma viejo: `bridge` mezcla el parche sobre el estado anterior.
      }
    });
  }
  function closeStream() {
    clearTimeout(reconnectTimer);
    reconnectTimer = undefined;
    reconnectDelay = 2_000;
    const stream = source;
    source = null;
    stream?.close();
    themeWatch?.();
    themeWatch = undefined;
  }
  // El oyente del aviso tocado se monta con el puerto y se desmonta con él: escuchar al servicio no lo registra,
  // así que una visita que nunca activó los avisos no paga ni un `sw.js`.
  securityWatch = watchSecurity(state => port.onmessage?.({ data: JSON.stringify({ event: 'state', state }) })); pushWatch = watchChatOpen(); shareWatch = watchShareInbox(); return port;
}

const step = (session: Record<string, unknown>) => {
  const auth = session.auth as { step?: string } | undefined;
  return auth?.step ?? 'starting';
};
const reason = (session: Record<string, unknown>) => (typeof session.reason === 'string' ? session.reason : DISABLED);
// `NativeBridge.java:166` corta el puente antes de cualquier número de teléfono; en la web el recibo vive en la
// sesión, así que lo que `/session` entrega es lo que pone la puerta de edad por encima del formulario.
const accessOf = (session: Record<string, unknown>) => {
  const access = session.access as { allowed?: unknown } | undefined;
  return typeof access?.allowed === 'boolean' ? { access } : {};
};
// El aspecto no cabía en el protocolo: `NativeSnapshot.java:540` lo saca en Android de `SharedPreferences` y aquí lo
// saca el navegador. Se pega a la respuesta de `state` —el único fotograma completo que el puente aplica desde
// cero— para que el tema sobreviva a recargar la página; los del stream son parciales y el puente los mezcla.
const withAppearance = (method: string, answer: Record<string, unknown>) => (method !== 'state' || answer.error || typeof answer.result !== 'object' || answer.result === null
  ? answer : { ...answer, result: withHuecos({ ...(answer.result as Record<string, unknown>), appearance: storedAppearance() }) });

async function completeBrowserResult(method: string, answer: Record<string, unknown>): Promise<Record<string, unknown>> {
  // `NativeSnapshot.java:42`: el fotograma completo del estado lleva también WR IA, y `state` es el único que la interfaz aplica desde cero. La puerta de los complementos es del aparato, y la cuenta se la presta este mismo fotograma.
  if (method === 'state' && !answer.error && answer.result && typeof answer.result === 'object') { pluginAccount(String((answer.result as Record<string, unknown>).selfId ?? '')); answer = { ...answer, result: { ...(answer.result as Record<string, unknown>), assistant: assistantFrame(), permissions: permissionsFor(), security: securityFrame() } }; }
  if (method !== 'message.copy' || answer.error) return answer;
  const value = answer.result as { copyText?: unknown } | undefined;
  if (typeof value?.copyText !== 'string') return { id: answer.id, error: 'El servidor no confirmó el texto que se puede copiar.' };
  try { await browserOperation('clipboard.copy', { text: value.copyText }); return { id: answer.id, result: true }; }
  catch (error) { return { id: answer.id, error: error instanceof Error ? error.message : 'No se pudo copiar el mensaje.' }; }
}

/** El duplex se suelta sin traer el puente por delante: `web-boot` tiene que instalar el puerto antes de que `bridge` se evalúe. */
const callaDuplex = () => { void import('./web-assistant-voice').then(m => m.callaAssistantVoice(), () => undefined); };

function responseBody(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new TypeError('Respuesta inesperada del gateway');
  return body as Record<string, unknown>;
}

function gatewayMessage(response: Record<string, unknown>): string {
  return typeof response.message === 'string' && response.message
    ? response.message
    : 'El servidor web no confirmó la operación.';
}

function rpcAnswer(id: string, response: Record<string, unknown>): Record<string, unknown> {
  if (response.id === id && ('result' in response || typeof response.error === 'string')) return response;
  // Las guardas del gateway pueden responder antes del despacho RPC.
  return { id, error: gatewayMessage(response) };
}

/**
 * `NativeSnapshot.java:545` publica los dos huecos de la cuenta **dentro** del bloque `appearance`, y
 * `App.tsx:468` los lee de ahí. El fotograma del gateway los trae sueltos porque el resto del aspecto lo guarda
 * el navegador (`storedAppearance`, el espejo de las `SharedPreferences` de Android), así que aquí se mudan a ese
 * bloque antes de entregarle el fotograma al puente: la clave suelta se queda fuera y el bloque sale completo —un
 * parche con solo los huecos borraría el tema, la fuente y el tapiz del aparato, que `bridge.ts:97` mezcla tal
 * cual. Un fotograma sin la clave (los parches de `auth`, los del sistema, los del aviso) no se toca.
 */
function withHuecos(frame: unknown): unknown {
  if (!frame || typeof frame !== 'object' || Array.isArray(frame)) return frame; if ((frame as Record<string, unknown>).active === '') frame = { ...(frame as Record<string, unknown>), active: '0' };
  const { accountBackgrounds: huecos, ...resto } = frame as Record<string, unknown>;
  if (!huecos || typeof huecos !== 'object') return frame;
  const puesto = resto.appearance;
  return { ...resto, appearance: { ...(puesto && typeof puesto === 'object' ? puesto as Record<string, unknown> : storedAppearance()), accountBackgrounds: huecos } };
}
