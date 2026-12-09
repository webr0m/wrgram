import { ASSISTANT_LIMITS, validateAssistantRequest, WRIA_CLOUDFLARE_FREE_MODEL, type AssistantRequest, type AssistantResponse } from '@wrgram/assistant';
import { ProviderError, SYSTEM_PROMPT } from '@wrgram/ai-providers';
import type { Env } from './index';

export const CLOUDFLARE_FREE_MODEL = WRIA_CLOUDFLARE_FREE_MODEL;
const ROOT = '/api/v1/assistant/cloudflare-ai/';
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
const quotaConfirmed = (env: Env) => env.WRGRAM_CLOUDFLARE_AI_ENABLED === 'true'
  && env.WRGRAM_CF_AI_FREE_PLAN_CONFIRMED === 'true' && Boolean(env.AI);

export async function cloudflareFreeChat(env: Env, request: AssistantRequest, signal?: AbortSignal): Promise<AssistantResponse> {
  if (!quotaConfirmed(env)) throw new ProviderError('El modelo gratuito de Cloudflare no está habilitado para el plan de esta cuenta.', 503);
  const answer = await env.AI!.run(CLOUDFLARE_FREE_MODEL, {
    messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...request.messages],
    max_tokens: 800, temperature: 0.5, stream: false,
  });
  if (signal?.aborted) throw new ProviderError('Solicitud cancelada.', 499);
  const value = answer && typeof answer === 'object' ? answer as { response?: unknown; choices?: unknown } : {};
  const first = Array.isArray(value.choices) ? value.choices[0] as { message?: { content?: unknown } } | undefined : undefined;
  const message = typeof first?.message?.content === 'string' ? first.message.content
    : typeof value.response === 'string' ? value.response : '';
  if (!message.trim()) throw new ProviderError('El modelo gratuito devolvió una respuesta vacía.', 502);
  return { message: message.trim().slice(0, ASSISTANT_LIMITS.response), proposals: [], model: CLOUDFLARE_FREE_MODEL, provider: 'cloudflare-ai' };
}

/** Workers Free hard-stops at its shared 10,000-Neuron daily allowance. */
export async function cloudflareAssistant(
  request: Request,
  url: URL,
  env: Env,
  readBody: (request: Request) => Promise<unknown>,
): Promise<Response> {
  const status = url.pathname === `${ROOT}status`;
  const chat = url.pathname === `${ROOT}chat`;
  if (!status && !chat) return json({ message: 'Ruta no disponible.' }, 404);
  if (request.method !== (status ? 'GET' : 'POST')) return json({ message: 'Método no permitido.' }, 405);
  const origin = request.headers.get('origin');
  if (origin && origin !== url.origin) return json({ message: 'Origen no permitido.' }, 403);
  const modelStatus = { provider: 'cloudflare-ai', model: CLOUDFLARE_FREE_MODEL, pricing: 'free-tier' };
  if (env.WRGRAM_CLOUDFLARE_AI_DIRECT_ENABLED !== 'true' || !quotaConfirmed(env)) return status
    ? json({ ...modelStatus, state: 'not-configured' })
    : json({ message: 'El conjunto gratuito de WRIA no está habilitado para esta instalación.' }, 503);
  if (status) return json({ ...modelStatus, state: 'ready' });

  const { success } = await env.WRGRAM_AI_LIMITER.limit({ key: `wrgram-cloudflare-ai:${request.headers.get('cf-connecting-ip') ?? 'unknown'}` });
  if (!success) return json({ message: 'Se alcanzó el límite temporal del conjunto gratuito. No se cambiará a un modelo de pago.' }, 429);
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))
    return json({ message: 'Se requiere application/json.' }, 415);

  try {
    const data = await readBody(request);
    if (!validateAssistantRequest(data)) return json({ message: 'Revisa el consentimiento y la instrucción propia.' }, 400);
    if (data.provider !== 'cloudflare-ai') return json({ message: 'El motor seleccionado no coincide.' }, 409);

    return json(await cloudflareFreeChat(env, data, request.signal));
  } catch (error) {
    if (error instanceof ProviderError) return json({ message: error.message }, error.statusCode);
    return json({ message: 'El conjunto gratuito no está disponible o agotó la cuota diaria. Espera al reinicio; no se usará otro modelo.' }, 503);
  }
}
