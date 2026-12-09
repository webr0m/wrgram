import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';

const root = path.resolve(import.meta.dirname, '..');
const stage = path.join(root, 'artifacts', 'wria-qoder-service');
if (fs.existsSync(stage)) throw new Error('Service staging directory already exists; review it before preparing another release.');
const require = createRequire(fs.realpathSync(path.join(root, 'apps/api/node_modules/tsx/package.json')));
const esbuild = require('esbuild');
fs.mkdirSync(stage, { recursive: true });
await esbuild.build({
  entryPoints: [path.join(root, 'apps/api/src/assistant/qoder-service-main.ts')],
  outfile: path.join(stage, 'service.mjs'), bundle: true, platform: 'node', target: 'node22', format: 'esm',
  external: ['fastify', '@fastify/rate-limit', '@qoder-ai/qoder-agent-sdk'],
  sourcemap: false,
});
const source = JSON.parse(fs.readFileSync(path.join(root, 'apps/api/package.json'), 'utf8'));
const dependencies = Object.fromEntries(['fastify', '@fastify/rate-limit', '@qoder-ai/qoder-agent-sdk'].map(name => [name, source.dependencies[name]]));
fs.writeFileSync(path.join(stage, 'package.json'), JSON.stringify({ name: 'wria-qoder-private-service', private: true, version: '0.1.0', type: 'module', engines: { node: '>=22.12.0' }, dependencies }, null, 2) + '\n');
const hash = createHash('sha256').update(fs.readFileSync(path.join(stage, 'service.mjs'))).digest('hex');
fs.writeFileSync(path.join(stage, 'manifest.json'), JSON.stringify({ serviceSha256: hash, dependencies, containsCredentials: false }, null, 2) + '\n');
console.log(JSON.stringify({ stage, serviceSha256: hash, dependencies }));
