import { WRIA_FREE_OPTION } from '@wrgram/assistant';

export const FREE_ASSISTANT_PATH = '/api/v1/assistant/opencode-free/';

/** No request body, credentials, model catalog or external inference is read. */
export function freeAssistantOption(request: Request, url: URL): Response {
  const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
  const origin = request.headers.get('origin');
  if (origin && origin !== url.origin) return Response.json({ message: 'Origen no permitido.' }, { status: 403, headers });
  const status = url.pathname === `${FREE_ASSISTANT_PATH}status`;
  const chat = url.pathname === `${FREE_ASSISTANT_PATH}chat`;
  if (!status && !chat) return Response.json({ message: 'Ruta no disponible.' }, { status: 404, headers });
  if (request.method !== (status ? 'GET' : 'POST'))
    return Response.json({ message: 'Método no permitido.' }, { status: 405, headers: { ...headers, Allow: status ? 'GET' : 'POST' } });
  return Response.json(WRIA_FREE_OPTION, { status: status ? 200 : 503, headers });
}
