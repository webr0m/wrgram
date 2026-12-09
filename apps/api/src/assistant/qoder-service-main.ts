import { buildQoderService } from './qoder-service';

const port = Number(process.env.PORT ?? 8789);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT no es válido.');
const app = buildQoderService();
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => { void app.close(); });
try {
  // Deliberately ignore HOST: this personal service must never listen on the LAN.
  await app.listen({ port, host: '127.0.0.1' });
  console.log(`WRIA private service listening on 127.0.0.1:${port}`);
} catch {
  console.error('El servicio privado de WRIA no pudo iniciarse.');
  process.exitCode = 1;
}
