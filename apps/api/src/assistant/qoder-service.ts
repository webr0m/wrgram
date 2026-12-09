import Fastify from 'fastify';
import rateLimit from '@fastify/rate-limit';
import type { AssistantProvider } from '@wrgram/assistant';
import { QoderProvider } from './qoder';
import { registerQoderRoutes } from './qoder-routes';

/** Isolated private workload: no Telegram gateway, account database or Groq key. */
export function buildQoderService(options: { m4?: AssistantProvider; efficient?: AssistantProvider } = {}) {
  const app = Fastify({ logger: false, bodyLimit: 192 * 1024, trustProxy: false });
  const m4 = options.m4 ?? new QoderProvider();
  const efficient = options.efficient ?? new QoderProvider({ model: 'efficient' });
  for (const provider of new Set([m4, efficient])) {
    if (provider instanceof QoderProvider) app.addHook('onClose', async () => provider.close());
  }
  app.register(async routes => {
    await routes.register(rateLimit, { global: false });
    routes.get('/health', async () => ({ status: 'ok', service: 'wria-qoder-private' }));
    // Always personal-only, even if someone misconfigures the credential mode.
    registerQoderRoutes(routes, m4, true);
    registerQoderRoutes(routes, efficient, true, '/v1/assistant/qoder/efficient');
  });
  return app;
}
