import { request } from 'node:https';
import type { TdValue } from './web-text';

/**
 * El único transporte hacia la Bot API de Telegram: `BotApi.java` entero, incluido su orden de negativas.
 *
 * <p>El host queda fijado dentro de este módulo (`:21`) y el token solo se acepta con la forma
 * `número:cadena` porque viaja dentro de la ruta (`:22`): un token con barras, puntos suspensivos o
 * almohadillas convertiría `/bot<token>/método` en otra ruta del servidor. Ninguna de las tres piezas las
 * pone el visitante —el método lo elige el brazo, la ruta la arma `botPath` y el cuerpo lo construye
 * `botTextPayload`— y ningún mensaje de error devuelve texto del servidor sin antes comprobar que no
 * repite el token (`:43-49`). La diferencia con Android está en cómo se cierra el camino: el puente nativo
 * fija el host y además filtra las direcciones privadas con `PublicOnlySocketFactory` (`:57`), y aquí el
 * host es una constante del módulo, así que no hay dirección que filtrar. Lo que sí se conserva es que no
 * se siguen redirecciones (`:58`): en Node simplemente no se siguen, y un 3xx se responde con su cifra.</p>
 */

/** `BotApi.java:21`: la única dirección que este puente solicita. */
export const BOT_HOST = 'api.telegram.org';
/** `:22`: la forma que `validToken` exige; de ahí salen los 25-80 caracteres del secreto y los hasta 20 del id. */
const TOKEN = /^[0-9]{1,20}:[A-Za-z0-9_-]{25,80}$/;
/** `:53`: solo letras, hasta 32, porque el nombre del método también entra en la ruta. */
const METHOD = /^[A-Za-z]{1,32}$/;
/** `:23-25`: conectar, leer y el techo de la respuesta, que es lo que impide que un error HTML se coma la memoria. */
export const BOT_CONNECT_MS = 10_000;
export const BOT_READ_MS = 15_000;
export const BOT_MAX_BYTES = 65_536;
/** `:48`: la descripción de Telegram recortada, que es lo máximo que la pantalla va a leer. */
export const BOT_DESC_LIMIT = 200;

/** `:52` y `:53`: las dos negativas antes de abrir el socket. */
export const BOT_BAD_TOKEN = 'El token no tiene el formato de un bot de Telegram.';
export const BOT_BAD_METHOD = 'Método de Bot API no válido.';
/** `:45`, `:47` y `:74`: lo que devuelve el servidor, salvo cuando repite el token o no devuelve cuerpo. */
export const BOT_REJECTED = 'La Bot API rechazó la petición.';
export const BOT_TOKEN_REJECTED = 'La Bot API rechazó el token del bot.';
export const BOT_UNAUTHORIZED = 'La Bot API no reconoció el token del bot.';
/** `:80` y `:82`: el plazo vencido y todo lo demás, que en el miniPC incluye DNS, TLS y un cuerpo pasado de tamaño. */
export const BOT_TIMEOUT = 'La Bot API tardó demasiado en responder. Comprueba el chat antes de repetir la publicación.';
export const BOT_UNREACHABLE = 'No se pudo contactar con la Bot API de Telegram.';

/** `BotApi.Reply` (`:29-36`): `result` o `error`, nunca los dos. */
export interface BotReply { result?: TdValue; error?: string }
/** `(ruta, cuerpo)`: la ruta ya viene armada por `botPath` y el cuerpo es el json ya serializado. */
export type BotTransport = (path: string, body: string | undefined) => Promise<{ status: number; body: string }>;
/** Lo que reciben los brazos: payload `null` es un GET, como el `payload == null` de `:64`. */
export type BotCaller = (token: string, method: string, payload: TdValue | null) => Promise<BotReply>;

/** `:38`: el token entra en la ruta, así que no se normaliza ni se recorta aquí. */
export function validToken(token: unknown): token is string { return typeof token === 'string' && TOKEN.test(token); }

/** `:41`: la ruta exacta que se va a solicitar, separada para poder juzgarla en pruebas. */
export function botPath(token: string, method: string): string { return `/bot${token}/${method}`; }

/** `:44-49`: la descripción tal cual, salvo cuando repite el token o pasa de 200 caracteres. */
export function safeDescription(description: unknown, token: string): string {
  if (typeof description !== 'string' || !description.trim()) return BOT_REJECTED;
  const trimmed = description.trim();
  if (token && trimmed.includes(token)) return BOT_TOKEN_REJECTED;
  return trimmed.length > BOT_DESC_LIMIT ? trimmed.slice(0, BOT_DESC_LIMIT) : trimmed;
}

/** `:74` cuando no hay cuerpo que leer: el 401 tiene su propia frase y el resto lleva la cifra. */
export function botStatusProblem(status: number): string {
  return status === 401 ? BOT_UNAUTHORIZED : `La Bot API respondió ${status}.`;
}

/**
 * `:56-71`: POST con json cuando hay cuerpo, GET cuando no, sin caché y sin seguir redirecciones. El plazo de
 * lectura se cambia sobre el mismo socket una vez conectado, que es la forma de separar los dos números de
 * `:23-24` en Node. Pasar de `:25` corta el viaje igual que el `IllegalStateException` de `:93`.
 */
export const httpsTransport: BotTransport = (path, body) => new Promise((resolve, reject) => {
  let timedOut = false;
  const call = request({
    hostname: BOT_HOST, port: 443, servername: BOT_HOST, path,
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      accept: 'application/json', 'cache-control': 'no-store',
      ...(body === undefined ? {} : { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) }),
    },
    timeout: BOT_CONNECT_MS,
  }, response => {
    const chunks: Buffer[] = [];
    let size = 0;
    response.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > BOT_MAX_BYTES) { call.destroy(); reject(new Error(BOT_UNREACHABLE)); return; }
      chunks.push(chunk);
    });
    response.on('end', () => resolve({ status: response.statusCode ?? 0, body: Buffer.concat(chunks).toString('utf8') }));
    response.on('error', () => reject(new Error(BOT_UNREACHABLE)));
  });
  call.once('connect', () => { call.setTimeout(BOT_READ_MS); });
  call.on('timeout', () => { timedOut = true; call.destroy(); });
  call.on('error', error => reject(timedOut ? new Error(BOT_TIMEOUT) : error));
  if (body !== undefined) call.write(body);
  call.end();
});

/**
 * `BotApi.call` (`:51-86`) en su orden: primero las dos negativas propias, luego el viaje, luego `ok`/
 * `description`. La respuesta se entrega como `Reply` y no se lanza, porque los brazos deciden si un rechazo
 * de Telegram es un fallo o un `publish:false` (`:2543-2549`). Un cuerpo que no es json cae en la frase
 * genérica de `:82`, igual que el `new JSONObject(body)` de `:76`.
 */
export function callBotApi(transport: BotTransport): BotCaller {
  return async (token, method, payload) => {
    if (!validToken(token)) return { error: BOT_BAD_TOKEN };
    if (!METHOD.test(method ?? '')) return { error: BOT_BAD_METHOD };
    try {
      const reply = await transport(botPath(token, method), payload === null || payload === undefined ? undefined : JSON.stringify(payload));
      if (!reply.body && reply.status >= 400) return { error: botStatusProblem(reply.status) };
      const json = JSON.parse(reply.body) as TdValue;
      if (json?.ok === true) {
        const result = json.result;
        return { result: result && typeof result === 'object' ? result : undefined };
      }
      return { error: safeDescription(json?.description, token) };
    } catch (error) {
      return { error: error instanceof Error && error.message === BOT_TIMEOUT ? BOT_TIMEOUT : BOT_UNREACHABLE };
    }
  };
}
