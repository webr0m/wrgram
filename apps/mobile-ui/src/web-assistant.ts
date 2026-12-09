import { EMPTY } from './contract';
import { wriaOptionPath, wriaOptionProvider, type WriaOption } from '../../../packages/assistant/src/options';

/**
 * Ronda EA: WR IA en el navegador.
 *
 * **Qué faltaba.** `Panels.tsx:5` tiene la pantalla montada —el rótulo del proveedor, la casilla del consentimiento,
 * el área de cuatro mil, el botón deshabilitado hasta que `ready` y `consent` se juntan, el huso de `busy` y las
 * tres frases de error— y `App.tsx:467` pide el estado al entrar en la pestaña. El puente web no tenía ningún de las
 * tres claves: `assistant.status`, `assistant.consent` y `assistant.send` no estaban en `BROWSER_METHODS` ni en
 * `WEB_METHODS`, así que la pantalla vivía congelada en «Sin comprobar» y el botón, apagado para siempre.
 *
 * **Qué es WR IA.** `AssistantController.java:17` lo dice en su primera línea: un asistente independiente que nunca
 * recibe la sesión de Telegram, ni los chats, ni las notas. No es una orden a TDLib —de ahí que no esté en el
 * `rpc.ts` del miniPC— sino dos viajes HTTPS al servicio propio (`AssistantController.java:19`), el mismo
 * `/api/v1/assistant/status` y `/api/v1/assistant/chat` que ya publican `apps/api/src/app.ts:35` y `:39` y que el
 * Worker deja pasar en `apps/edge/src/index.ts:163`. Por eso viaja por el puerto del navegador y no por el RPC.
 *
 * **Qué se copia aquí, letra por letra.** Las puertas de `AssistantController.java:37` y `:53`, la ventana de
 * historial de `:55`, las cuatro reglas de forma de `AssistantPayload.java:16-19`, la validación de la respuesta de
 * `:66` con sus tres propuestas de nota de `:69-72`, el compromiso del historial en `:77`, las tres frases de error
 * de `:59`, `:79`, `:95`, el corte a los veinte segundos de `:90` y la llamada sin cookies ni redirecciones de
 * `:99-117`. `NativeSnapshot.java:42` proyecta los seis campos en cada fotograma de estado; aquí los pinta
 * `pinta()` sobre el mismo canal de `appearance` (`web-appearance.ts:165`) y el puerto los pega en `state`
 * (`httpPort.ts`), que es lo que la pantalla lee.
 *
 * **Lo que no viaja.** `AssistantNotes.java` guarda las notas personales cifradas con la clave del aparato
 * (`SessionKey.load`) y `AssistantScreen.java:87` las lista en un diálogo nativo: no hay pantalla compartida para
 * ellas ni proponen nada aquí, así que `native.assistant` sigue sin declararse. Las propuestas que devuelve el
 * modelo se validan —son las que deciden si una respuesta vacía es válida, `AssistantController.java:75`— y se
 * tiran: `contract.ts:210` no tiene campo para ellas. El andamio (`preview.ts`) tampoco finge la IA: sin cuenta ni
 * servicio, `assistant.*` cae en su rechazo genérico de siempre.
 */

/** `NativeSnapshot.java:42`: los seis campos que la pantalla sabe leer del asistente. */
type Asistente = typeof EMPTY.assistant;
type Turno = Asistente['turns'][number];

/** `AssistantController.java:19`: la raíz propia, ni el miniPC de Telegram ni la cookie de la sesión. */
const RAIZ = '/api/v1/assistant';
/** `AssistantController.java:28`: el rótulo con el que arranca la pantalla antes de preguntar nada. */
const SIN_COMPROBAR = 'Sin comprobar';
// `AssistantController.java:53` con `BridgePolicy.java:61` por delante: cuatro mil caracteres y no uno más.
const PROMPT_MAX = 4000;
/** `AssistantController.java:55`: del historial solo viajan los últimos ocho turnos más lo que se escribe ahora. */
const VENTANA = 8;
// `AssistantPayload.java:16`: diez turnos como máximo en la petición.
const PETICION_MAX = 10;
/** `AssistantPayload.java:19`: lo que dijo el modelo no pasa de doce mil; lo propio, de cuatro mil. */
const RESPUESTA_MAX = 12000;
/** `AssistantController.java:69-72`: tres propuestas, título de ochenta y nota de cinco mil. */
const PROPUESTAS_MAX = 3;
const TITULO_MAX = 80;
const NOTA_MAX = 5000;
/** `AssistantController.java:45`: un modelo de más de doscientos caracteres no se pinta. */
const MODELO_MAX = 200;
/** `AssistantController.java:113`: el cuerpo que se acepta termina en ciento noventa y seis kilobytes. */
const CUERPO_MAX = 196608;
/** `AssistantController.java:96`: a los veinte segundos se corta la espera, sin reintentar. */
const PLAZO_MS = 20_000;
/** `AssistantController.java:45`: las cuatro palabras que el servicio sabe responder por su estado. */
const ESTADOS = ['ready', 'not-configured', 'model-missing', 'offline'];
/** `AssistantController.java:28`: el estado con el que la pantalla arranca, y el que deja una comprobación fallida. */
const SIN_CONEXION = 'Sin conexión al servicio de IA';
// Las cuatro frases, copiadas del puente: `:95`, `:48`, `:79` y `:59`.
const TARDA = 'El servicio de IA tardó demasiado. Se canceló la espera y no se reintentó automáticamente.';
const SIN_SERVICIO = 'No se pudo comprobar el servicio. Puedes volver a intentarlo.';
const SIN_GENERACION = 'La generación no se confirmó. Tu instrucción no se ha borrado; no se reintentó ni se cambió de proveedor automáticamente.';
const SIN_CONSENTIMIENTO = 'Revisa el consentimiento y la instrucción propia.';
/** `NativeBridge.java:167`: el puente no distingue un texto ausente de uno larguísimo. */
export const ASSISTANT_REJECTED = 'Solicitud no válida o función no disponible.';

/**
 * `AssistantController.java:22-28`: el estado vive en el proceso que abre la pantalla, no en Telegram ni en disco.
 * `clear()` de `:84` lo tira y una recarga de la página también, que es la misma promesa de la hoja nativa.
 */
let turns: Turno[] = [];
let consent = false;
let option: WriaOption = 'primary';
let busy = false;
let ready = false;
let estado = SIN_COMPROBAR;
let error = '';
/** `AssistantController.java:26`: el número que caduca un viaje viejo cuando llega tarde. */
let generacion = 0;
let enVuelo: AbortController | undefined;
/** `AssistantController.java:30`: el puente observa una sola vez; aquí es el canal de estado del puerto. */
let pintaEn: ((state: Record<string, unknown>) => void) | undefined;

/** `NativeSnapshot.java:41`: la copia defensiva de los turnos, para que nadie cambie el historial por detrás. */
const proyeccion = (): Asistente => ({
  state: estado, ready, busy, consent, error, option,
  turns: turns.map(turno => ({ role: turno.role, content: turno.content })),
});

/** `NativeSnapshot.java:42`: los seis campos, tal como los proyecta el puente en cada fotograma. */
export const assistantFrame = (): Asistente => proyeccion();

function pinta(): void { pintaEn?.({ assistant: proyeccion() }); }

/**
 * `AssistantController.java:84-88`: `clear()` y su `revoke()` cortan el viaje en vuelo (`:85`), tiran el historial y
 * las propuestas, quitan el consentimiento y sueltan el `busy`. `ready` y el rótulo del proveedor no se tocan:
 * `:72` del andamio los vuelve a preguntar cuando la persona vuelve a la pestaña.
 */
export function clearAssistant(): void {
  generacion += 1;
  enVuelo?.abort();
  enVuelo = undefined;
  turns = []; consent = false; busy = false; error = '';
  pinta();
}

/** `AssistantPayload.java:16`: la petición se rechaza antes de salir si falta el consentimiento o el turno propio. */
function vale(turnos: Turno[]): boolean {
  if (!consent || turnos.length === 0 || turnos.length > PETICION_MAX) return false;
  if (turnos[turnos.length - 1].role !== 'user') return false;
  return turnos.every(turno => (turno.role === 'user' || turno.role === 'assistant')
    && turno.content.trim().length > 0
    && turno.content.length <= (turno.role === 'user' ? PROMPT_MAX : RESPUESTA_MAX));
}

/**
 * `AssistantController.java:99-117`: `Accept`, `Cache-Control: no-store`, sin seguir redirecciones y sin credenciales
 * —por eso `credentials:'omit'`, que es lo que hace un `HttpURLConnection` recién abierto— y el techo de bytes del
 * `:113` antes de parsear. Cualquier código que no sea el 200 se descarta: `:110` no mira el cuerpo del error.
 */
async function llamar(path: string, cuerpo?: string, senal?: AbortSignal): Promise<unknown> {
  const respuesta = await fetch(`${RAIZ}${wriaOptionPath(option)}${path}`, {
    method: cuerpo ? 'POST' : 'GET',
    headers: cuerpo
      ? { accept: 'application/json', 'cache-control': 'no-store', 'content-type': 'application/json' }
      : { accept: 'application/json', 'cache-control': 'no-store' },
    body: cuerpo, credentials: 'omit', redirect: 'error', signal: senal,
  });
  if (!respuesta.ok) throw new Error('Service unavailable');
  const bytes = new Uint8Array(await respuesta.arrayBuffer());
  if (bytes.byteLength > CUERPO_MAX) throw new Error('Response limit');
  return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
}

/** `AssistantController.java:90-97`: el plazo caduca el viaje, suelta el `busy` y escribe su propia frase. */
function plazo(token: number, control: AbortController): () => void {
  const reloj = setTimeout(() => {
    if (generacion !== token) return;
    generacion += 1; busy = false;
    control.abort();
    error = TARDA;
    pinta();
  }, PLAZO_MS);
  return () => clearTimeout(reloj);
}

/** `AssistantController.java:36-50`: comprobar el proveedor; la respuesta llega por el estado, nunca por la llamada. */
function comprobar(): void {
  if (busy) return;
  busy = true; error = ''; pinta();
  const token = ++generacion;
  const control = new AbortController();
  enVuelo = control;
  const cancela = plazo(token, control);
  void (async () => {
    try {
      const dato = await llamar('/status', undefined, control.signal) as Record<string, unknown>;
      if (typeof dato.state !== 'string' || !ESTADOS.includes(dato.state) || typeof dato.model !== 'string'
        || dato.model.length > MODELO_MAX || dato.provider !== wriaOptionProvider(option)) throw new Error('Invalid status');
      cancela();
      if (generacion !== token) return;
      busy = false; ready = dato.state === 'ready';
      estado = ready ? (option === 'free-pool' ? 'Conjunto gratuito de WRIA disponible' : option === 'qoder-efficient' ? 'Motor eficiente de WRIA disponible' : option === 'qoder' ? 'Motor alternativo de WRIA disponible' : 'Proveedor Groq disponible')
        : dato.state === 'not-configured' ? 'WR IA todavía no está configurada' : 'Proveedor no disponible';
      pinta();
    } catch {
      cancela();
      if (generacion !== token) return;
      busy = false; ready = false; estado = SIN_CONEXION; error = SIN_SERVICIO;
      pinta();
    } finally { if (enVuelo === control) enVuelo = undefined; }
  })();
}

/** `AssistantController.java:52-82`: solo viaja lo que la persona escribió, y solo si ella lo autorizó. */
function enviar(texto: string): boolean {
  if (busy || !ready || !consent || !texto.trim() || texto.length > PROMPT_MAX) return false;
  const pedido: Turno[] = [...turns];
  while (pedido.length > VENTANA) pedido.shift();
  pedido.push({ role: 'user', content: texto });
  if (!vale(pedido)) { error = SIN_CONSENTIMIENTO; pinta(); return false; }
  busy = true; error = ''; pinta();
  const token = ++generacion;
  const control = new AbortController();
  enVuelo = control;
  const cancela = plazo(token, control);
  const cuerpo = JSON.stringify({
    messages: pedido.map(turno => ({ role: turno.role, content: turno.content })), consent: true, provider: wriaOptionProvider(option),
  });
  void (async () => {
    try {
      const dato = await llamar('/chat', cuerpo, control.signal) as Record<string, unknown>;
      const mensaje = typeof dato.message === 'string' ? dato.message : null;
      if (dato.provider !== wriaOptionProvider(option) || mensaje === null || mensaje.length > RESPUESTA_MAX
        || !Array.isArray(dato.proposals)) throw new Error('Invalid response');
      const validas: { title: string; text: string }[] = [];
      for (const item of (dato.proposals as unknown[]).slice(0, PROPUESTAS_MAX)) {
        const caja = item as Record<string, unknown> | null;
        if (typeof caja !== 'object' || caja === null || caja.type !== 'prepare_personal_note'
          || typeof caja.title !== 'string' || typeof caja.text !== 'string') continue;
        const title = caja.title.trim(), text = caja.text.trim();
        if (!title || title.length > TITULO_MAX || !text || text.length > NOTA_MAX) continue;
        validas.push({ title, text });
      }
      if (!mensaje.trim() && validas.length === 0) throw new Error('Empty response');
      cancela();
      if (generacion !== token) return;
      busy = false;
      turns = mensaje.trim() ? [...pedido, { role: 'assistant', content: mensaje }] : [...pedido];
      pinta();
    } catch {
      cancela();
      if (generacion !== token) return;
      busy = false; error = SIN_GENERACION;
      pinta();
    } finally { if (enVuelo === control) enVuelo = undefined; }
  })();
  return true;
}

/** Las tres claves que la pantalla usa; `native.assistant` y las notas cifradas se quedan en el aparato. */
export const ASSISTANT_METHODS = new Set(['assistant.status', 'assistant.consent', 'assistant.send']);

/**
 * `NativeBridge.java:882-884`: las tres respuestas son inmediatas —el resultado llega después, por el estado— y
 * ninguna exige una cuenta de Telegram, que es lo que las separa del `rpc` del miniPC.
 */
export async function assistantOperation(
  method: string,
  params: Record<string, unknown>,
  notify?: (state: Record<string, unknown>) => void,
): Promise<unknown> {
  pintaEn = notify;
  if (method === 'assistant.status' && params.option !== undefined) {
    if (params.option !== 'primary' && params.option !== 'qoder' && params.option !== 'qoder-efficient' && params.option !== 'free-pool') throw new Error(ASSISTANT_REJECTED);
    if (params.option !== option) { clearAssistant(); option = params.option; ready = false; estado = SIN_COMPROBAR; }
  }
  if (method === 'assistant.status') { comprobar(); return true; }
  if (method === 'assistant.consent') {
    if (params.value === true) { consent = true; pinta(); } else clearAssistant();
    return true;
  }
  if (typeof params.text !== 'string' || params.text.length > PROMPT_MAX) throw new Error(ASSISTANT_REJECTED);
  return enviar(params.text);
}
