/**
 * El lote de diagnóstico del 404 de archivos (29 de noviembre de 2026).
 *
 * **Qué cega el log hoy.** `api.log` apunta `GET /v1/telegram/media/123456 → 404` y nada más: no dice qué
 * compilación del cliente pidió el archivo ni en cuál de las listas de `WebImageStore` faltaba. Con un bundle
 * viejo sirviéndose desde la caché del navegador, la cuenta de 404 mide al cliente antiguo y no al gateway, y el
 * diagnóstico se lee al revés.
 *
 * **Qué añade este módulo.** Dos cosas, ninguna sensible: una marca de compilación que el propio cliente se pone
 * encima (`x-wrgram-build` en el rpc, `?b=` en las URLs de archivo, porque un `<img>` no puede poner cabeceras), y
 * la pertenencia a las listas del almacén —`allowed`, `ready`, la lease, el alta de documento— en el aviso del 404.
 * Ninguna de las dos viaja hacia la pantalla ni se guarda: salen por `request.log.warn` y se quedan en el disco
 * del miniPC. No se escribe contra ninguna cuenta real ni se cambia lo que el gateway responde.
 */

/** Lo que `WebImageStore.diagnose` responde: las cuatro listas que deciden si un id se sirve o rebota. */
export interface MediaDiagnosis {
  allowed: boolean;
  ready: boolean;
  lease: 'infinite' | 'grace' | 'none';
  doc: boolean;
  failed: boolean;
  ordered: boolean;
}
/** La marca que falta cuando el cliente no la manda: sesiones anteriores al lote y sondas de cualquier visitante. */
export const UNKNOWN_BUILD = 'sin-marca';
/** El alfabeto del nombre que produce Vite (`index-BXX7IZ2i.js`), acotado para que un visitante no escriba log a voluntad. */
const BUILD_CHARS = /[^A-Za-z0-9._-]/g;

function first(value: unknown): unknown {
  return Array.isArray(value) ? value[0] : value;
}

/** La marca de compilación, saneada: 64 caracteres del alfabeto de nombre de archivo, o `sin-marca`. */
export function clientBuild(value: unknown): string {
  const raw = first(value);
  if (typeof raw !== 'string') return UNKNOWN_BUILD;
  const clean = raw.replace(BUILD_CHARS, '').slice(0, 64);
  return clean || UNKNOWN_BUILD;
}

/**
 * La marca de una petición: la cabecera para el rpc y las escrituras de sesión, y el `?b=` de la URL para los
 * archivos, que llegan en un `<img>` donde no hay forma de poner cabeceras.
 */
export function requestBuild(request: { headers: Record<string, unknown>; query?: unknown }): string {
  const query = request.query as { b?: unknown } | undefined;
  return clientBuild(request.headers['x-wrgram-build'] ?? query?.b);
}

/** El verbo del rpc lo escribe el visitante: entra en el log recortado y sin caracteres sueltos. */
export function safeMethod(value: string): string {
  const clean = value.replace(/[^A-Za-z0-9.]/g, '').slice(0, 48);
  return clean || UNKNOWN_BUILD;
}

/** El renglón del 404 de un archivo: la marca, el id y de qué lista no formaba parte. */
export function mediaRejection(build: string, id: number, diagnosis: MediaDiagnosis | undefined): Record<string, unknown> {
  return {
    build,
    mediaId: id,
    allowed: diagnosis?.allowed ?? false,
    ready: diagnosis?.ready ?? false,
    lease: diagnosis?.lease ?? 'none',
    doc: diagnosis?.doc ?? false,
    failed: diagnosis?.failed ?? false,
    ordered: diagnosis?.ordered ?? false,
  };
}

/** El renglón del rpc rechazado: la marca, el verbo, el código y de qué familia de error salió. */
export function rpcRejection(build: string, method: string, statusCode: number, kind: string): Record<string, unknown> {
  return { build, method: safeMethod(method), status: statusCode, kind };
}

/** El aviso del muro de edad: las dos puertas del 403 se parecen y el log no las distinguía. */
export function accessRejection(build: string, path: string, reason: 'origen' | 'cliente' | 'edad'): Record<string, unknown> {
  return { build, path, reason };
}
