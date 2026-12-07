import { createReadStream } from 'node:fs'; import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { TelegramWebSessionResponse, TelegramWebStatus } from '@wrgram/telegram';
import { readTelegramWebConfig, type TelegramWebConfig } from './config';
import { clearSessionCookie, hashSessionToken, readCookie, sessionCookie, TelegramSessionManager } from './sessions';
import { safeTdlibError, TelegramGatewayError, TdlibSession } from './tdlib';
import { normalizeEmail, normalizePhone, requireCode, requireEmailCode, requirePassword } from './login-credentials'; import { AGE_ALLOWED_METHODS, AGE_REFUSALS, ageGranted, ageStateOf } from './web-access';
import { uploadView, WEB_UPLOAD_LIMIT } from './web-uploads'; import { registerWebTransferRoutes } from './web-transfer-routes';
import { RpcError, handleRpc, rpcBody, rpcErrorBody } from './rpc'; import { byteRange } from './web-documents'; import { accessRejection, mediaRejection, requestBuild, rpcRejection, type MediaDiagnosis } from './web-diagnostics';

export interface TelegramWebGateway {
  enabled: boolean;
  reason?: string;
  config: TelegramWebConfig | null;
  manager: TelegramSessionManager | null;
  close(): Promise<void>;
}

export function createTelegramWebGateway(env: NodeJS.ProcessEnv = process.env): TelegramWebGateway {
  const result = readTelegramWebConfig(env);
  if (!result.config) {
    return { enabled: false, reason: result.reason, config: null, manager: null, close: async () => undefined };
  }
  const manager = new TelegramSessionManager(result.config);
  return {
    enabled: true,
    config: result.config,
    manager,
    close: () => manager.close(),
  };
}

function bodyObject(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new TelegramGatewayError(400, 'Solicitud inválida.');
  }
  return body as Record<string, unknown>;
}

export function requireText(value: unknown, max = 4096): string {
  if (typeof value !== 'string') throw new TelegramGatewayError(400, 'El mensaje no es válido.');
  const text = value.trim();
  if (!text) throw new TelegramGatewayError(400, 'El mensaje no puede estar vacío.');
  if (text.length > max) throw new TelegramGatewayError(400, `El mensaje supera los ${max} caracteres.`);
  return text;
}

function requireChatId(value: unknown): string {
  if (typeof value !== 'string' || !/^-?\d{1,20}$/.test(value)) throw new TelegramGatewayError(400, 'Conversación no válida.');
  return value;
}

function optionalCursor(value: unknown): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string' || !/^\d{1,20}$/.test(value)) throw new TelegramGatewayError(400, 'Página no válida.');
  return value;
}

/** El navegador no puede mandar un nombre de archivo en UTF-8 por una cabecera: viaja percent-escapado. */
function headerText(value: string | string[] | undefined, maximum = 400): string {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== 'string' || !raw || raw.length > maximum) return '';
  try {
    return decodeURIComponent(raw);
  } catch {
    return '';
  }
}

function sameOrigin(request: FastifyRequest, config: TelegramWebConfig): boolean {
  const origin = request.headers.origin;
  if (!origin) return true;
  try {
    const url = new URL(origin);
    if (config.webOrigin) return origin === config.webOrigin;
    return Boolean(request.headers.host) && url.host === request.headers.host;
  } catch {
    return false;
  }
}

function requireBrowserWrite(request: FastifyRequest, reply: FastifyReply, config: TelegramWebConfig): boolean {
  if ((config.webOrigin && !request.headers.origin) || !sameOrigin(request, config)) {
    request.log.warn(accessRejection(requestBuild(request), request.url, 'origen'), 'escritura rechazada por el origen'); reply.code(403).send({ message: 'El origen de la solicitud no está permitido.' });
    return false;
  }
  if (request.headers['x-wrgram-client'] !== 'web') {
    request.log.warn(accessRejection(requestBuild(request), request.url, 'cliente'), 'escritura sin la marca del cliente web'); reply.code(403).send({ message: 'La solicitud no procede del cliente web de WRGram.' });
    return false;
  }
  return true;
}

// `NativeBridge.java:166` corta el puente entero mientras el recibo de edad no vale y `:120` es lo único
// que pasa sin él. En la web ese cuello único son las rutas que ya resuelven una sesión, así que el muro
// vive aquí y no en cada handler: quien llama al despacho por otra vía se lo vuelve a encontrar en `handleRpc`.
// El verbo se pasa solo en `/rpc`, que es la ruta donde los seis de `:120` tienen que seguir abiertos.
async function sessionFrom(request: FastifyRequest, manager: TelegramSessionManager, reply: FastifyReply, method = ''): Promise<TdlibSession | null> {
  const token = readCookie(request.headers.cookie);
  const session = await manager.resolve(token, request.ip);
  if (!session) {
    reply.code(401).send({ message: 'No hay una sesión web activa. Crea una nueva para continuar.' });
    return null;
  }
  if (!AGE_ALLOWED_METHODS.has(method) && !ageGranted(session)) {
    request.log.warn(accessRejection(requestBuild(request), request.url, 'edad'), 'sesión sin el recibo de edad'); reply.code(403).send({ message: AGE_REFUSALS.gate });
    return null;
  }
  return session;
}

function failure(reply: FastifyReply, error: unknown) {
  const safe = safeTdlibError(error);
  return reply.code(safe.statusCode).send({ message: safe.message });
}

export async function registerTelegramWebRoutes(app: FastifyInstance, gateway: TelegramWebGateway): Promise<void> {
  const manager = gateway.manager;
  const config = gateway.config;
  if (manager) await manager.init();
  app.addHook('onClose', async () => { await gateway.close(); });
  // El cuerpo de una subida no es JSON, así que necesita su propio parser dentro de este alcance.
  // `bodyLimit` corta el flujo en cuanto pasa del tope: el resto de la app sigue con el suyo de 192 KB.
  app.addContentTypeParser('application/octet-stream', { parseAs: 'buffer', bodyLimit: WEB_UPLOAD_LIMIT }, (_request, body, done) => done(null, body));

  app.get('/v1/telegram/status', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (_request, reply) => {
    reply.header('Cache-Control', 'no-store');
    const body: TelegramWebStatus = gateway.enabled ? { enabled: true } : { enabled: false, ...(gateway.reason ? { reason: gateway.reason } : {}) };
    return body;
  });

  if (!manager || !config) {
    app.all('/v1/telegram/*', async (_request, reply) => {
      reply.header('Cache-Control', 'no-store');
      return reply.code(503).send({ message: gateway.reason ?? 'El cliente web TDLib está desactivado en este servidor.' });
    });
    return;
  }

  app.get('/v1/telegram/session', { config: { rateLimit: { max: 120, timeWindow: '1 minute' } } }, async (request, reply) => {
    reply.header('Cache-Control', 'no-store');
    const token = readCookie(request.headers.cookie);
    const session = await manager.resolve(token, request.ip);
    if (!session) {
      if (token) reply.header('Set-Cookie', clearSessionCookie(config));
      const body: TelegramWebSessionResponse = { enabled: true, active: false };
      return body;
    }
    if (token) reply.header('Set-Cookie', sessionCookie(token, config, Math.floor(config.sessionTtlMs / 1000)));
    const body: TelegramWebSessionResponse = { enabled: true, active: true, auth: session.authSnapshot(), access: ageStateOf(session) };
    return body;
  });

  app.post('/v1/telegram/session', { config: { rateLimit: { max: 5, timeWindow: '10 minutes' } } }, async (request, reply) => {
    reply.header('Cache-Control', 'no-store');
    if (!requireBrowserWrite(request, reply, config)) return;
    try {
      const existingToken = readCookie(request.headers.cookie);
      const existing = await manager.resolve(existingToken, request.ip);
      if (existing) {
        if (existingToken) reply.header('Set-Cookie', sessionCookie(existingToken, config, Math.floor(config.sessionTtlMs / 1000)));
        const body: TelegramWebSessionResponse = { enabled: true, active: true, auth: existing.authSnapshot(), access: ageStateOf(existing) };
        return body;
      }
      const { token, session } = await manager.create(request.ip);
      reply.header('Set-Cookie', sessionCookie(token, config, Math.floor(config.sessionTtlMs / 1000)));
      const body: TelegramWebSessionResponse = { enabled: true, active: true, auth: session.authSnapshot(), access: ageStateOf(session) };
      return body;
    } catch (error) {
      return failure(reply, error);
    }
  });

  app.post('/v1/telegram/session/logout', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (request, reply) => {
    reply.header('Cache-Control', 'no-store');
    if (!requireBrowserWrite(request, reply, config)) return;
    try {
      await manager.destroy(readCookie(request.headers.cookie), (request.body as { onlyPending?: unknown } | null)?.onlyPending === true);
      reply.header('Set-Cookie', clearSessionCookie(config));
      return { ok: true };
    } catch (error) {
      return failure(reply, error);
    }
  });

  const uploadBodyGate = await registerWebTransferRoutes(app, { resolve: (request, reply) => sessionFrom(request, manager, reply), write: (request, reply) => requireBrowserWrite(request, reply, config), failure }); const loginOptions = { config: { rateLimit: { max: 10, timeWindow: '5 minutes' } } };

  app.post('/v1/telegram/login/phone', loginOptions, async (request, reply) => {
    reply.header('Cache-Control', 'no-store');
    if (!requireBrowserWrite(request, reply, config)) return;
    const session = await sessionFrom(request, manager, reply);
    if (!session) return;
    try {
      const phone = normalizePhone(bodyObject(request.body).phone);
      return { auth: await session.loginPhone(phone) };
    } catch (error) {
      return failure(reply, error);
    }
  });

  app.post('/v1/telegram/login/code', loginOptions, async (request, reply) => {
    reply.header('Cache-Control', 'no-store');
    if (!requireBrowserWrite(request, reply, config)) return;
    const session = await sessionFrom(request, manager, reply);
    if (!session) return;
    try {
      const code = requireCode(bodyObject(request.body).code);
      return { auth: await session.loginCode(code) };
    } catch (error) {
      return failure(reply, error);
    }
  });

  app.post('/v1/telegram/login/email', loginOptions, async (request, reply) => {
    reply.header('Cache-Control', 'no-store');
    if (!requireBrowserWrite(request, reply, config)) return;
    const session = await sessionFrom(request, manager, reply);
    if (!session) return;
    try {
      const email = normalizeEmail(bodyObject(request.body).email);
      return { auth: await session.loginEmail(email) };
    } catch (error) {
      return failure(reply, error);
    }
  });

  app.post('/v1/telegram/login/email-code', loginOptions, async (request, reply) => {
    reply.header('Cache-Control', 'no-store');
    if (!requireBrowserWrite(request, reply, config)) return;
    const session = await sessionFrom(request, manager, reply);
    if (!session) return;
    try {
      const code = requireEmailCode(bodyObject(request.body).code);
      return { auth: await session.loginEmailCode(code) };
    } catch (error) {
      return failure(reply, error);
    }
  });

  app.post('/v1/telegram/login/password', loginOptions, async (request, reply) => {
    reply.header('Cache-Control', 'no-store');
    if (!requireBrowserWrite(request, reply, config)) return;
    const session = await sessionFrom(request, manager, reply);
    if (!session) return;
    try {
      const password = requirePassword(bodyObject(request.body).password);
      return { auth: await session.loginPassword(password) };
    } catch (error) {
      return failure(reply, error);
    }
  });

  app.get('/v1/telegram/chats', { config: { rateLimit: { max: 120, timeWindow: '1 minute' } } }, async (request, reply) => {
    reply.header('Cache-Control', 'no-store');
    const session = await sessionFrom(request, manager, reply);
    if (!session) return;
    try {
      const cursor = optionalCursor((request.query as Record<string, unknown> | undefined)?.cursor);
      const abort = new AbortController();
      const onClose = () => abort.abort();
      reply.raw.once('close', onClose);
      try {
        return await session.getChats(cursor, abort.signal);
      } finally {
        reply.raw.off('close', onClose);
      }
    } catch (error) {
      return failure(reply, error);
    }
  });

  app.get('/v1/telegram/chats/:chatId/messages', { config: { rateLimit: { max: 180, timeWindow: '1 minute' } } }, async (request, reply) => {
    reply.header('Cache-Control', 'no-store');
    const session = await sessionFrom(request, manager, reply);
    if (!session) return;
    try {
      const chatId = requireChatId((request.params as Record<string, unknown>).chatId);
      const cursor = optionalCursor((request.query as Record<string, unknown> | undefined)?.cursor);
      return await session.getMessages(chatId, cursor);
    } catch (error) {
      return failure(reply, error);
    }
  });

  app.post('/v1/telegram/chats/:chatId/messages', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (request, reply) => {
    reply.header('Cache-Control', 'no-store');
    if (!requireBrowserWrite(request, reply, config)) return;
    const session = await sessionFrom(request, manager, reply);
    if (!session) return;
    try {
      const chatId = requireChatId((request.params as Record<string, unknown>).chatId);
      const text = requireText(bodyObject(request.body).text);
      return { message: await session.sendMessage(chatId, text) };
    } catch (error) {
      return failure(reply, error);
    }
  });

  app.post('/v1/telegram/chats/:chatId/read', { config: { rateLimit: { max: 120, timeWindow: '1 minute' } } }, async (request, reply) => {
    reply.header('Cache-Control', 'no-store');
    if (!requireBrowserWrite(request, reply, config)) return;
    const session = await sessionFrom(request, manager, reply);
    if (!session) return;
    try {
      const chatId = requireChatId((request.params as Record<string, unknown>).chatId);
      const maxId = bodyObject(request.body).maxId;
      if (typeof maxId !== 'number' || !Number.isSafeInteger(maxId) || maxId <= 0) {
        throw new TelegramGatewayError(400, 'Identificador de lectura no válido.');
      }
      await session.markRead(chatId, maxId);
      return { ok: true };
    } catch (error) {
      return failure(reply, error);
    }
  });

  app.post('/v1/telegram/chats/:chatId/typing', { config: { rateLimit: { max: 90, timeWindow: '1 minute' } } }, async (request, reply) => {
    reply.header('Cache-Control', 'no-store');
    if (!requireBrowserWrite(request, reply, config)) return;
    const session = await sessionFrom(request, manager, reply);
    if (!session) return;
    try {
      const chatId = requireChatId((request.params as Record<string, unknown>).chatId);
      const active = bodyObject(request.body).active;
      if (typeof active !== 'boolean') throw new TelegramGatewayError(400, 'Estado de escritura no válido.');
      await session.setTyping(chatId, active);
      return { ok: true };
    } catch (error) {
      return failure(reply, error);
    }
  });

  app.post('/v1/telegram/upload', {
    // Doce subidas por minuto y dirección: el panel de adjuntos reutiliza el vale, no pide uno nuevo
    // en cada pulsación, y una persona que arrastra diez fotos sigue cabiendo.
    config: { rateLimit: { max: 12, timeWindow: '1 minute' } },
    bodyLimit: WEB_UPLOAD_LIMIT, onRequest: uploadBodyGate,
  }, async (request, reply) => {
    reply.header('Cache-Control', 'no-store');
    if (!requireBrowserWrite(request, reply, config)) return;
    const session = await sessionFrom(request, manager, reply);
    if (!session) return;
    if (!Buffer.isBuffer(request.body)) {
      return reply.code(400).send({ message: 'El archivo debe llegar como bytes con el tipo application/octet-stream.' });
    }
    const headers = request.headers as Record<string, string | string[] | undefined>;
    try {
      return uploadView(await session.uploads().put({
        bytes: request.body,
        name: headerText(headers['x-wrgram-name'], 400),
        mime: headerText(headers['x-wrgram-mime'], 120),
        width: headerText(headers['x-wrgram-width'], 12),
        height: headerText(headers['x-wrgram-height'], 12),
        duration: headerText(headers['x-wrgram-duration'], 12),
        note: headerText(headers['x-wrgram-note'], 2) === '1',
        voice: headerText(headers['x-wrgram-voice'], 2) === '1',
        waveform: headerText(headers['x-wrgram-waveform'], 256),
      }));
    } catch (error) {
      return failure(reply, error);
    }
  });

  app.post('/v1/telegram/rpc', { config: { rateLimit: { max: 240, timeWindow: '1 minute', keyGenerator: (request: FastifyRequest) => { const token=readCookie(request.headers.cookie); return token&&manager.get(token)?'session:'+hashSessionToken(token):'ip:'+request.ip; } } } }, async (request, reply) => {
    reply.header('Cache-Control', 'no-store');
    if (!requireBrowserWrite(request, reply, config)) return;
    const body = bodyObject(request.body);
    const session = await sessionFrom(request, manager, reply, typeof body.method === 'string' ? body.method : '');
    if (!session) return;
    const id = typeof body.id === 'string' && /^\d{1,12}$/.test(body.id) ? body.id : '';
    const method = typeof body.method === 'string' ? body.method : '';
    const params = body.params && typeof body.params === 'object' && !Array.isArray(body.params)
      ? body.params as Record<string, unknown> : {};
    try {
      const value = await handleRpc(session, method, params);
      // La puerta de salida del rpc: el `media.register` del puente, pero en el borde, para que ningún brazo tenga
      // que acordarse de dar de alta lo que proyecta. Lo que la sesión ya registró al proyectar pasa otra vez por
      // aquí y `WebImageStore.remember` lo deja donde estaba.
      session.publishMedia(value);
      return JSON.parse(rpcBody(id, value));
    } catch (error) {
      logRpcRejection(request, method, error); if(error instanceof TelegramGatewayError && error.statusCode===429){const wait=/esperar (\d+)/.exec(error.message);if(wait)reply.header('Retry-After',wait[1]);} return reply.code(error instanceof RpcError || error instanceof TelegramGatewayError ? error.statusCode : 400).send(JSON.parse(rpcErrorBody(id, error)));
    }
  });

  app.get('/v1/telegram/updates', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (request, reply) => {
    reply.header('Cache-Control', 'no-store');
    if (!sameOrigin(request, config)) { request.log.warn(accessRejection(requestBuild(request), request.url, 'origen'), 'flujo de actualizaciones con origen no permitido'); return reply.code(403).send({ message: 'El origen de la solicitud no está permitido.' }); }
    const session = await sessionFrom(request, manager, reply);
    if (!session) return;
    if (session.streamCount >= 4) return reply.code(429).send({ message: 'Hay demasiadas conexiones de actualización para esta sesión.' });

    reply.hijack();
    const raw = reply.raw;
    raw.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    raw.flushHeaders?.();
    raw.write('retry: 5000\n\n');
    const send = (payload: unknown) => {
      // La tercera puerta del borde: el flujo vivo. El `type:'message'` y el `type:'edited'` llevan proyecciones con
      // multimedia que el fotograma no proyecta —`store.project()` solo trae la lista activa y la ventana del chat
      // activo—, y por aquí pasa todo lo que sale del SSE. El `type:'state'` ya recorrió su árbol al construirse; aquí
      // solo publica las leases de `mediaReady`, sin volver a mover la cola de ids.
      const event = payload as { type?: unknown; state?: unknown } | undefined;
      session.publishMedia(event?.type === 'state' ? event.state : payload);
      if (raw.writableEnded || raw.destroyed) return;
      raw.write(`data: ${JSON.stringify(payload)}\n\n`);
    };
    const unsubscribe = session.subscribe(send);
    send({ type: 'auth', auth: session.authSnapshot() });
    send({ type: 'connection', state: session.getConnectionState() });
    send({ type: 'state', snapshot: true, state: session.stateSnapshot() });
    send({type:'call',call:session.callSnapshot()});
    const keepAlive = setInterval(() => {
      session.lastSeen = Date.now();
      if (!raw.writableEnded && !raw.destroyed) raw.write(': keep-alive\n\n');
    }, 15_000);
    keepAlive.unref();
    const close = () => {
      clearInterval(keepAlive);
      unsubscribe();
      if (!raw.writableEnded) raw.end();
    };
    raw.once('close', close);
    return reply;
  });

  app.get<{ Params: { fileId: string } }>('/v1/telegram/media/:fileId', { config: { rateLimit: { max: 240, timeWindow: '1 minute' } } }, async (request, reply) => {
    reply.headers({ 'Cache-Control': 'no-store', 'Vary': 'Cookie', 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin' });
    if (!sameOrigin(request, config)) { request.log.warn(accessRejection(requestBuild(request), request.url, 'origen'), 'archivo con origen no permitido'); return reply.code(403).send({ message: 'El origen de la solicitud no está permitido.' }); }
    const session = await sessionFrom(request, manager, reply);
    if (!session) return;
    const value = request.params.fileId;
    if (!/^[1-9]\d{0,9}$/.test(value) || Number(value) > 2147483647) return reply.code(400).send({ message: 'Imagen no válida.' });
    try {
      const image = await session.readWebMedia(Number(value));
      // El id pertenece a la instancia de TDLib y la autorización se comprueba en cada petición.
      // La caché HTTP no debe devolver contenido antiguo al reutilizar un id tras reiniciar.

      // Un documento sale como flujo: su tamaño ya se midió en el disco de la sesión, y guardar 64 MB en la
      // memoria del proceso por cada petición sería la forma más rápida de tumbar el gateway.
      if (image.path) {
        // Los rangos son lo que Android ya ofrece en su WebView (`NativeMediaStore.java:157-167`): un visor de
        // PDF o un `<video>` que pide el final del archivo no puede permitirse bajarlo entero para empezar a leer.
        const total = image.size ?? 0;
        reply.header('Accept-Ranges', 'bytes');
        const range = byteRange(request.headers.range, total);
        if (request.headers.range && !range) {
          reply.header('Content-Range', `bytes */${total}`);
          return reply.code(416).type(image.mime).send('');
        }
        if (!range) {
          reply.header('Content-Length', String(total));
          return reply.type(image.mime).send(createReadStream(image.path));
        }
        reply.header('Content-Range', `bytes ${range.start}-${range.end}/${total}`);
        reply.header('Content-Length', String(range.end - range.start + 1));
        return reply.code(206).type(image.mime).send(createReadStream(image.path, { start: range.start, end: range.end }));
      }
      return reply.type(image.mime).send(image.bytes);
    } catch (error) { logMediaRejection(request, value, error); return failure(reply, error); }
  });
}

/**
 * Los dos renglones del lote de diagnóstico (29 de noviembre de 2026). Viven al final del archivo, y la ruta los
 * llama desde su propia línea, porque el borde está anclado por renglón en las rondas VII y VIII: meter el aviso
 * dentro del `catch` movía la puerta del flujo vivo (`routes.ts:413`) y la guarda de cadencia (`:434`).
 *
 * Solo se escribe el 404 del rpc y del archivo, que es lo que el log contaba sin decir de qué venía. No sale el
 * mensaje de la excepción —Telegram puede traer texto propio dentro— ni la cookie: marca de compilación, verbo,
 * código y a cuál de las listas del almacén no pertenecía el identificador.
 */
function logRpcRejection(request: FastifyRequest, method: string, error: unknown): void {
  const status = error instanceof RpcError || error instanceof TelegramGatewayError ? error.statusCode : 400;
  if (status === 400 || status === 404 || status === 429 || status >= 500) request.log.warn(rpcRejection(requestBuild(request), method, status, error instanceof TelegramGatewayError ? 'gateway' : error instanceof RpcError ? 'rpc' : 'otro'), 'rpc rechazado');
}
function logMediaRejection(request: FastifyRequest, value: string, error: unknown): void {
  if ((error as { statusCode?: number }).statusCode === 404) request.log.warn(mediaRejection(requestBuild(request), Number(value), (error as { mediaDiagnosis?: MediaDiagnosis }).mediaDiagnosis), 'archivo rechazado por el almacén');
}
