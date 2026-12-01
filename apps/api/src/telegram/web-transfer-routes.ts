import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { TELEGRAM_DOWNLOAD_LIMIT, WEB_UPLOAD_CHUNK_SIZE } from '@wrgram/telegram';
import { TelegramGatewayError, type TdlibSession } from './tdlib';
import { uploadView, type WebUploadMetadata } from './web-uploads';
import { WebTransferGate } from './web-transfer-gate';

interface Boundary {
  resolve(request: FastifyRequest, reply: FastifyReply): Promise<TdlibSession | null>;
  write(request: FastifyRequest, reply: FastifyReply): boolean;
  failure(reply: FastifyReply, error: unknown): unknown;
}
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Buffer.isBuffer(value)) throw new TelegramGatewayError(400, 'Solicitud de subida no válida.');
  return value as Record<string, unknown>;
}
function tokenOf(request: FastifyRequest): string {
  const token = (request.params as { token?: string }).token;
  if (!token || !/^[A-Za-z0-9_-]{24}$/.test(token)) throw new TelegramGatewayError(400, 'Identificador de subida no válido.');
  return token;
}
function metadata(body: Record<string, unknown>): WebUploadMetadata {
  return { name: body.name, mime: body.mime, width: body.width, height: body.height, duration: body.duration, note: body.note === true, document: body.document === true };
}

export async function registerWebTransferRoutes(app: FastifyInstance, boundary: Boundary): Promise<(request: FastifyRequest, reply: FastifyReply) => Promise<unknown>> {
  const gate = new WebTransferGate();
  async function session(request: FastifyRequest, reply: FastifyReply, requireReady = true) {
    reply.header('Cache-Control', 'no-store');
    if (request.method === 'POST' && !boundary.write(request, reply)) return null;
    const value = await boundary.resolve(request, reply);
    if (requireReady && value && value.authSnapshot().step !== 'ready') { reply.code(401).send({ message: 'Inicia sesión en Telegram antes de subir archivos.' }); return null; }
    return value;
  }
  async function gateBody(request: FastifyRequest, reply: FastifyReply, requireReady = true) {
    if (!await session(request, reply, requireReady)) return;
    const abort = new AbortController();
    const cancel = () => abort.abort(); request.raw.once('aborted', cancel);
    try {
      const release = await gate.take(abort.signal);
      reply.raw.once('close', release); reply.raw.once('finish', release);
      if (abort.signal.aborted || reply.raw.destroyed) release();
    } catch (error) { return boundary.failure(reply, error); }
    finally { request.raw.off('aborted', cancel); }
  }
  app.get('/v1/telegram/transfers/limits', { config: { rateLimit: { max: 120, timeWindow: '1 minute' } } }, async (request, reply) => {
    const value = await session(request, reply); if (!value) return;
    return { download: TELEGRAM_DOWNLOAD_LIMIT, upload: value.uploads().maximumSize(), chunkSize: WEB_UPLOAD_CHUNK_SIZE, premium: value.wallet().premium };
  });
  app.post('/v1/telegram/upload/start', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (request, reply) => {
    const value = await session(request, reply); if (!value) return;
    try { const body = object(request.body); return await value.uploads().chunks().begin(metadata(body), body.size); }
    catch (error) { return boundary.failure(reply, error); }
  });
  app.get('/v1/telegram/upload/:token/status', { config: { rateLimit: { max: 120, timeWindow: '1 minute' } } }, async (request, reply) => {
    const value = await session(request, reply); if (!value) return;
    try { return await value.uploads().chunks().status(tokenOf(request)); }
    catch (error) { return boundary.failure(reply, error); }
  });
  // The count bounds abusive requests, without introducing a bytes/second throttle for Premium.
  app.post('/v1/telegram/upload/:token/chunk', {
    bodyLimit: WEB_UPLOAD_CHUNK_SIZE, config: { rateLimit: { max: 1800, timeWindow: '1 minute' } },
    onRequest: (request, reply) => gateBody(request, reply),
  }, async (request, reply) => {
    const value = await session(request, reply); if (!value) return;
    try {
      const offset = Number((request.query as { offset?: unknown }).offset);
      if (!Buffer.isBuffer(request.body)) throw new TelegramGatewayError(400, 'El bloque debe llegar como bytes.');
      return await value.uploads().chunks().append(tokenOf(request), offset, request.body);
    } catch (error) { return boundary.failure(reply, error); }
  });
  app.post('/v1/telegram/upload/:token/finish', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (request, reply) => {
    const value = await session(request, reply); if (!value) return;
    try { return uploadView(await value.uploads().chunks().finish(tokenOf(request))); }
    catch (error) { return boundary.failure(reply, error); }
  });
  app.post('/v1/telegram/upload/:token/cancel', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (request, reply) => {
    const value = await session(request, reply); if (!value) return;
    try { await value.uploads().drop(tokenOf(request)); return { ok: true }; }
    catch (error) { return boundary.failure(reply, error); }
  });
  return (request, reply) => gateBody(request, reply, false);
}
