import { validateAssistantRequest, type AssistantProvider, type AssistantResponse, type AssistantStatus } from '@wrgram/assistant';
import { GroqProvider, ProviderError } from '@wrgram/ai-providers';
import { CLOUDFLARE_FREE_MODEL, cloudflareFreeChat } from './cloudflare-assistant';
import type { Env } from './index';

const ROOT = '/api/v1/assistant/free-pool/';
export const GROQ_FREE_POOL_MODEL = 'openai/gpt-oss-20b';
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
type Engine = 'groq' | 'cloudflare-ai';

function isEnabled(env: Env): boolean {
  return env.WRGRAM_FREE_AI_POOL_ENABLED === 'true'
    && env.WRGRAM_GROQ_FREE_PLAN_CONFIRMED === 'true'
    && env.WRGRAM_AI_ENABLED === 'true' && Boolean(env.GROQ_API_KEY)
    && env.WRGRAM_CLOUDFLARE_AI_ENABLED === 'true'
    && env.WRGRAM_CF_AI_FREE_PLAN_CONFIRMED === 'true' && Boolean(env.AI);
}

export async function freeAiPool(
  request: Request,
  url: URL,
  env: Env,
  readBody: (request: Request) => Promise<unknown>,
  choose: () => Engine = () => Math.random() < 0.5 ? 'groq' : 'cloudflare-ai',
  groqFactory: (env: Env) => AssistantProvider = source => new GroqProvider({ apiKey: source.GROQ_API_KEY, model: GROQ_FREE_POOL_MODEL }),
): Promise<Response> {
  const statusRequest = url.pathname === `${ROOT}status`;
  const chatRequest = url.pathname === `${ROOT}chat`;
  if (!statusRequest && !chatRequest) return json({ message: 'Ruta no disponible.' }, 404);
  if (request.method !== (statusRequest ? 'GET' : 'POST')) return json({ message: 'Método no permitido.' }, 405);
  const origin = request.headers.get('origin');
  if (origin && origin !== url.origin) return json({ message: 'Origen no permitido.' }, 403);
  const common = { provider: 'wria-free-pool', model: 'Groq + GLM-4.7 Flash', pricing: 'free-tier' } as const;
  if (!isEnabled(env)) return statusRequest
    ? json({ ...common, state: 'not-configured' } satisfies AssistantStatus)
    : json({ message: 'La alternancia gratuita de WRIA no está habilitada para ambas cuotas gratuitas.' }, 503);

  if (statusRequest) {
    const groq = groqFactory(env);
    const upstream = await groq.status();
    return json({ ...common, model: `${GROQ_FREE_POOL_MODEL} + ${CLOUDFLARE_FREE_MODEL}`, state: upstream.state === 'ready' ? 'ready' : upstream.state });
  }

  const { success } = await env.WRGRAM_AI_LIMITER.limit({ key: `wrgram-free-pool:${request.headers.get('cf-connecting-ip') ?? 'unknown'}` });
  if (!success) return json({ message: 'Se alcanzó el límite temporal de WRIA. No se cambiará a un modelo de pago.' }, 429);
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))
    return json({ message: 'Se requiere application/json.' }, 415);

  try {
    const data = await readBody(request);
    if (!validateAssistantRequest(data)) return json({ message: 'Revisa el consentimiento y la instrucción propia.' }, 400);
    if (data.provider !== 'wria-free-pool') return json({ message: 'El motor seleccionado no coincide.' }, 409);

    // Choose once per turn. If that free provider fails or is rate-limited,
    // return the error; never retry the prompt on another provider.
    const engine = choose();
    let response: AssistantResponse;
    if (engine === 'cloudflare-ai') {
      response = await cloudflareFreeChat(env, { ...data, provider: 'cloudflare-ai' }, request.signal);
    } else {
      const groq = groqFactory(env);
      response = await groq.chat({ ...data, provider: 'groq' }, request.signal);
    }
    return json({ ...response, provider: 'wria-free-pool' });
  } catch (error) {
    if (error instanceof ProviderError) return json({ message: error.message }, error.statusCode);
    return json({ message: 'El proveedor gratuito seleccionado no está disponible. No se reintentó con otro.' }, 503);
  }
}
