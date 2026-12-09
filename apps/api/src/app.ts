import Fastify from 'fastify';
import rateLimit from '@fastify/rate-limit';
import { BUILTIN_PLUGINS } from '@wrgram/plugin-sdk';
import { ASSISTANT_LIMITS, validateAssistantRequest, type AssistantProvider } from '@wrgram/assistant';
import { createAssistantProvider, ProviderError } from '@wrgram/ai-providers'; import { registerAssistantOptions } from './assistant/options';
import { createTelegramWebGateway, registerTelegramWebRoutes, type TelegramWebGateway } from './telegram/routes';
import { QoderProvider } from './assistant/qoder';
import { registerQoderRoutes } from './assistant/qoder-routes';

const DISABLED_TELEGRAM: TelegramWebGateway = {
  enabled: false,
  reason: 'El cliente web TDLib está desactivado en este servidor.',
  config: null,
  manager: null,
  close: async () => undefined,
};

export function buildApp(options: {
  assistant?: AssistantProvider;
  qoder?: AssistantProvider;
  qoderEfficient?: AssistantProvider;
  logger?: boolean;
  telegram?: TelegramWebGateway | false;
} = {}) {
  const app = Fastify({
    logger: options.logger === false ? false : { redact: ['req.headers.cookie', 'req.headers.authorization'] },
    bodyLimit: 192 * 1024,
    trustProxy: process.env.WRGRAM_TRUST_PROXY === '1',
  });
  const assistant = options.assistant ?? createAssistantProvider();
  const qoder = options.qoder ?? new QoderProvider();
  const qoderEfficient = options.qoderEfficient ?? new QoderProvider({ model: 'efficient' });
  if (qoder instanceof QoderProvider) app.addHook('onClose', async () => qoder.close());
  if (qoderEfficient instanceof QoderProvider) app.addHook('onClose', async () => qoderEfficient.close());
  const telegram = options.telegram === false ? DISABLED_TELEGRAM : options.telegram ?? createTelegramWebGateway();
  let inFlight = 0;
  // El hook onRoute del limitador debe estar registrado antes de declarar las rutas.
  app.register(async (routes) => {
    await routes.register(rateLimit, { global: false });
    await registerTelegramWebRoutes(routes, telegram);
    routes.get('/health', async () => ({ status: 'ok', service: 'wrgram-api', version: '1.0.0-beta49' }));
    routes.get('/v1/plugins', async () => ({ plugins: BUILTIN_PLUGINS })); registerAssistantOptions(routes);
    registerQoderRoutes(routes, qoder, qoder instanceof QoderProvider && qoder.personalOnly);
    registerQoderRoutes(routes, qoderEfficient, qoderEfficient instanceof QoderProvider && qoderEfficient.personalOnly, '/v1/assistant/qoder/efficient');
    routes.get('/v1/assistant/status', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (_request, reply) => {
      reply.header('Cache-Control', 'no-store');
      return assistant.status();
    });
    routes.post('/v1/assistant/chat', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (request, reply) => {
      reply.header('Cache-Control', 'no-store');
      if (!validateAssistantRequest(request.body)) {
        return reply.code(400).send({ message: 'Solicitud inválida. Escribe tu propio texto y acepta el aviso de IA.' });
      }
      if (request.body.provider !== assistant.id) {
        return reply.code(409).send({ message: 'El proveedor de IA cambió. Actualiza su estado y acepta de nuevo el aviso de privacidad.' });
      }
      if (inFlight >= 2) return reply.code(429).send({ message: 'El asistente está ocupado. Inténtalo de nuevo en unos instantes.' });
      const controller = new AbortController();
      const onDisconnect = () => { if (!reply.raw.writableEnded) controller.abort(); };
      reply.raw.once('close', onDisconnect);
      inFlight++;
      try { return await assistant.chat(request.body, controller.signal); }
      catch (error) {
        if (error instanceof ProviderError) return reply.code(error.statusCode).send({ message: error.message });
        return reply.code(503).send({ message: 'El servicio de IA no está disponible. Revisa el proveedor configurado.' });
      } finally {
        inFlight--;
        reply.raw.off('close', onDisconnect);
      }
    });
    // Ronda EE: el dictado llega crudo —el navegador ya tiene las bytes del `MediaRecorder`, no hay por qué meterlas
    // en un `multipart` ni base64earlas— y sale texto. `readAudio` es el parser de contenido de `audio/*`: el
    // `bodyLimit` de `:23` es de ciento noventa y seis kilobytes y ese techo es el que necesitan las instrucciones
    // escritas, así que el dictado entra por su propia puerta con los cuatro megas del contrato delante.
    routes.addContentTypeParser(/^audio\//i, (_request, raw, done) => { void readAudio(raw as unknown as NodeJS.ReadableStream).then(body => done(null, body), done); });
    routes.post('/v1/assistant/transcribe', {
      config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
    }, async (request, reply) => {
      reply.header('Cache-Control', 'no-store');
      const mime = String(request.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
      if (!mime.startsWith('audio/')) return reply.code(415).send({ message: 'El dictado llega como audio del micrófono, no como JSON.' });
      if (!assistant.transcribe) return reply.code(503).send({ message: 'Este proveedor de IA no transcribe audio en WRGram, así que el modo duplex no puede oír.' });
      if (inFlight >= 2) return reply.code(429).send({ message: 'El asistente está ocupado. Inténtalo de nuevo en unos instantes.' });
      const controller = new AbortController();
      const onDisconnect = () => { if (!reply.raw.writableEnded) controller.abort(); };
      reply.raw.once('close', onDisconnect);
      inFlight++;
      try {
        const text = await assistant.transcribe(request.body as Uint8Array<ArrayBuffer>, mime, controller.signal);
        return { text, provider: assistant.id };
      } catch (error) {
        if (error instanceof ProviderError) return reply.code(error.statusCode).send({ message: error.message });
        return reply.code(503).send({ message: 'El servicio de IA no está disponible. Revisa el proveedor configurado.' });
      } finally {
        inFlight--;
        reply.raw.off('close', onDisconnect);
      }
    });
  });
  return app;
}

/**
 * Ronda EE: las bytes del micrófono, con el techo del contrato delante. Se corta la lectura en cuanto se pasa y se
 * cancela el resto del cuerpo, para que una subida interminable no deje la conexión colgada ni gane memoria.
 */
async function readAudio(raw: NodeJS.ReadableStream): Promise<Uint8Array<ArrayBuffer>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const piece of raw) {
    const chunk = Buffer.isBuffer(piece) ? piece : Buffer.from(piece as unknown as ArrayBuffer);
    size += chunk.length;
    if (size > ASSISTANT_LIMITS.audio) {
      (raw as unknown as { destroy?: () => void }).destroy?.();
      throw new ProviderError('El dictado supera los cuatro megabytes del viaje web.', 413);
    }
    chunks.push(chunk);
  }
  if (!size) throw new ProviderError('No llegó ningún audio que oír.', 400);
  return new Uint8Array(Buffer.concat(chunks));
}
