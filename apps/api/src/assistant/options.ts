import type { FastifyInstance } from 'fastify';
import { WRIA_FREE_OPTION, WRIA_CLOUDFLARE_FREE_MODEL } from '@wrgram/assistant';

/**
 * This is an unavailable product option, not an inference proxy. Do not read
 * provider keys or hand a request for this pool to the configured primary.
 */
export function registerAssistantOptions(app: FastifyInstance): void {
  app.get('/v1/assistant/free-pool/status', {
    config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
  }, async (_request, reply) => {
    reply.header('Cache-Control', 'no-store');
    return { state: 'not-configured', provider: 'wria-free-pool', model: 'Groq + GLM-4.7 Flash', pricing: 'free-tier' };
  });
  app.post('/v1/assistant/free-pool/chat', {
    config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
  }, async (_request, reply) => {
    reply.header('Cache-Control', 'no-store');
    return reply.code(503).send({ message: 'La alternancia gratuita solo está disponible en Workers y no está activa en esta API Node local.' });
  });
  // Local Node development has no Workers AI binding: fail visibly, never proxy
  // these prompts into Groq or a paid remote model.
  app.get('/v1/assistant/cloudflare-ai/status', {
    config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
  }, async (_request, reply) => {
    reply.header('Cache-Control', 'no-store');
    return { state: 'not-configured', provider: 'cloudflare-ai', model: WRIA_CLOUDFLARE_FREE_MODEL, pricing: 'free-tier' };
  });
  app.post('/v1/assistant/cloudflare-ai/chat', {
    config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
  }, async (_request, reply) => {
    reply.header('Cache-Control', 'no-store');
    return reply.code(503).send({ message: 'El conjunto gratuito de WRIA solo se ejecuta en Workers AI y no está disponible en esta API Node local.' });
  });
  app.get('/v1/assistant/opencode-free/status', {
    config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
  }, async (_request, reply) => {
    reply.header('Cache-Control', 'no-store');
    return WRIA_FREE_OPTION;
  });
  app.post('/v1/assistant/opencode-free/chat', {
    config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
  }, async (_request, reply) => {
    reply.header('Cache-Control', 'no-store');
    return reply.code(503).send(WRIA_FREE_OPTION);
  });
}
