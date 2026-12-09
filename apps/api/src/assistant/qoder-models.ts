import { QoderProvider } from './qoder';

// Local operator command: no login password, prompt or inference is involved.
const provider = new QoderProvider();
try {
  console.log(JSON.stringify(await provider.catalog(), null, 2));
} catch (error) {
  console.error(error instanceof Error ? error.message : 'No se pudo consultar el catálogo.');
  process.exitCode = 1;
} finally { await provider.close().catch(() => {}); }
