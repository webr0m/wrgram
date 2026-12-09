import type { FastifyInstance, FastifyRequest, onRequestHookHandler } from 'fastify';
import { validateAssistantRequest, type AssistantProvider } from '@wrgram/assistant';
import { ProviderError } from '@wrgram/ai-providers';

/** Separate routes: the primary engine and its voice endpoint are never used. */
export function registerQoderRoutes(app: FastifyInstance, provider: AssistantProvider, personalOnly = false, base = '/v1/assistant/qoder'): void {
  let inFlight = 0;
  const personalAccess: onRequestHookHandler = async (request, reply) => {
    if (!personalOnly || directLocalRequest(request)) return;
    reply.header('Cache-Control', 'no-store');
    return reply.code(403).send({ message: 'El motor alternativo con PAT solo permite pruebas personales desde localhost, sin túneles ni proxies públicos.' });
  };
  app.get(`${base}/status`, { onRequest: personalAccess, config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (_request, reply) => {
    reply.header('Cache-Control', 'no-store');
    if (inFlight >= 2) return reply.code(429).send({ message: 'El motor alternativo está ocupado.' });
    inFlight++;
    try { return await provider.status(); }
    finally { inFlight--; }
  });
  app.post(`${base}/chat`, { onRequest: personalAccess, config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (request, reply) => {
    reply.header('Cache-Control', 'no-store');
    if (!validateAssistantRequest(request.body)) return reply.code(400).send({ message: 'Revisa el consentimiento y la instrucción propia.' });
    if (request.body.provider !== 'qoder') return reply.code(409).send({ message: 'Actualiza el motor seleccionado y acepta de nuevo el consentimiento.' });
    if (inFlight >= 2) return reply.code(429).send({ message: 'El motor alternativo está ocupado.' });
    const controller = new AbortController();
    const disconnect = () => { if (!reply.raw.writableEnded) controller.abort(); };
    reply.raw.once('close', disconnect); inFlight++;
    try { return await provider.chat(request.body, controller.signal); }
    catch (error) {
      return reply.code(error instanceof ProviderError ? error.statusCode : 503).send({ message: error instanceof ProviderError ? error.message : 'El motor alternativo no está disponible.' });
    } finally { inFlight--; reply.raw.off('close', disconnect); }
  });
}

function directLocalRequest(request: FastifyRequest): boolean {
  // Do not trust request.ip: trustProxy may be enabled for Telegram separately.
  const address = request.raw.socket.remoteAddress ?? '';
  if (!/^(?:127(?:\.\d{1,3}){3}|::1|::ffff:127(?:\.\d{1,3}){3})$/i.test(address)) return false;
  const host = request.headers.host ?? '';
  if (!/^(?:localhost|127(?:\.\d{1,3}){3}|\[::1\])(?::\d{1,5})?$/i.test(host)) return false;
  if (Object.keys(request.headers).some(name => name === 'forwarded' || name.startsWith('x-forwarded-') || name.startsWith('cf-'))) return false;
  const origin = request.headers.origin;
  if (origin) {
    try {
      const url = new URL(origin);
      if (!['http:', 'https:'].includes(url.protocol) || url.host.toLowerCase() !== host.toLowerCase()) return false;
    } catch { return false; }
  }
  return true;
}
