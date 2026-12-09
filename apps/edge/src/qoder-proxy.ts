import { validateAssistantRequest } from '@wrgram/assistant';
import type { Env } from './index';

const ROOT = '/api/v1/assistant/qoder/';
const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const json = (data: unknown, status = 200) => Response.json(data, { status, headers });

/** The official SDK runs on Node. No Qoder credential or SDK enters the Worker. */
export async function qoderProxy(request: Request, url: URL, env: Env, readBody: (request: Request) => Promise<unknown>): Promise<Response> {
  const root = url.pathname.startsWith(`${ROOT}efficient/`) ? `${ROOT}efficient/` : ROOT;
  const status = url.pathname === `${root}status`;
  if (!status && url.pathname !== `${root}chat`) return json({ message: 'Ruta no disponible.' }, 404);
  if (request.method !== (status ? 'GET' : 'POST')) return json({ message: 'Método no permitido.' }, 405);
  if (request.headers.get('origin') && request.headers.get('origin') !== url.origin) return json({ message: 'Origen no permitido.' }, 403);
  if (env.WRGRAM_QODER_ENABLED !== 'true' || !env.TG_TUNNEL_URL || !env.CF_ACCESS_CLIENT_ID || !env.CF_ACCESS_CLIENT_SECRET)
    return status ? json({ provider: 'qoder', model: '', pricing: 'account-quota', state: 'not-configured' }) : json({ message: 'El motor alternativo de WRIA aún no está habilitado.' }, 503);
  const { success } = await env.WRGRAM_AI_LIMITER.limit({ key: `wria-qoder:${request.headers.get('cf-connecting-ip') ?? 'unknown'}` });
  if (!success) return json({ message: 'Demasiadas solicitudes. Espera antes de reintentar.' }, 429);
  try {
    let body: string | undefined;
    if (!status) {
      if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return json({ message: 'Se requiere application/json.' }, 415);
      const data = await readBody(request);
      if (!validateAssistantRequest(data)) return json({ message: 'Revisa el consentimiento y la instrucción propia.' }, 400);
      if (data.provider !== 'qoder') return json({ message: 'El motor seleccionado no coincide.' }, 409);
      body = JSON.stringify(data);
    }
    const target = new URL(url.pathname.replace(/^\/api/, ''), env.TG_TUNNEL_URL);
    if (target.protocol !== 'https:') return json({ message: 'El motor alternativo no está disponible.' }, 503);
    const answer = await fetch(target, {
      method: request.method, redirect: 'error', body,
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(65_000)]),
      headers: {
        Accept: 'application/json', 'Content-Type': 'application/json',
        'CF-Access-Client-Id': env.CF_ACCESS_CLIENT_ID, 'CF-Access-Client-Secret': env.CF_ACCESS_CLIENT_SECRET,
        'X-Forwarded-For': request.headers.get('cf-connecting-ip') ?? 'unknown',
      },
    });
    if (!answer.headers.get('content-type')?.includes('application/json')) throw new Error('Invalid backend response');
    // Bound response bytes as well as requests; never relay backend headers/cookies.
    const reader = answer.body?.getReader();
    if (!reader) throw new Error('Empty backend response');
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 192 * 1024) { await reader.cancel(); throw new Error('Response limit'); }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    return json(JSON.parse(new TextDecoder().decode(bytes)), answer.status);
  } catch { return json({ message: 'El motor alternativo no pudo completar la solicitud. No se usó otro proveedor.' }, 503); }
}
