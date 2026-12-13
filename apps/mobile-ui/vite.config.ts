import { createRequire } from 'node:module';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

function pwaRelease() {
  let outDir = '';
  return {
    name: 'wrgram-pwa-release',
    configResolved(config: { build: { outDir: string } }) { outDir = config.build.outDir; },
    closeBundle() {
      const html = readFileSync(join(outDir, 'index.html'), 'utf8');
      const entry = html.match(/src="[^"]*\/(index-[^"/]+\.js)"/)?.[1];
      if (!entry) throw new Error('PWA sin entrada compilada');
      const contract = readFileSync(new URL('./src/contract.ts', import.meta.url), 'utf8');
      const version = contract.match(/version: '(.*?)'/)?.[1];
      if (!version) throw new Error('PWA sin versión');
      const build = createHash('sha256').update(html).digest('hex').slice(0, 16);
      writeFileSync(join(outDir, 'version.json'), JSON.stringify({ version, build, entry }));
      const worker = join(outDir, 'sw.js');
      const assets = readdirSync(join(outDir, 'assets'), { recursive: true }).filter(name => /\.(?:m?js|css|wasm|woff2?)$/.test(String(name))).map(name => `assets/${String(name).replaceAll('\\', '/')}`);
      writeFileSync(worker, readFileSync(worker, 'utf8').replace('__WRGRAM_BUILD__', build).replace('/*__WRGRAM_ASSETS__*/[]', JSON.stringify(assets)));
    },
  };
}

const require = createRequire(import.meta.url);
const cld3 = require.resolve('cld3-asm');
const wasmLoader = createRequire(cld3).resolve('emscripten-wasm-loader');
export default defineConfig({
  plugins: [react(), pwaRelease()],
  base: './',
  resolve: {
    dedupe: ['react', 'react-dom'],
    // The ESM wrapper calls its runtime namespace as a function. Use the CJS entry
    // with the package's browser runtime instead.
    alias: [
      { find: /^cld3-asm$/, replacement: cld3 },
      { find: /^emscripten-wasm-loader$/, replacement: wasmLoader },
    ],
  },
  optimizeDeps: { include: ['react', 'react-dom/client', 'lucide-react'] },
  build: { target: 'chrome100', sourcemap: false },
  server: { strictPort: true, fs: { deny: ['**/.env', '**/.env.*', '**/.private/**', '**/*.jks', '**/*.keystore', '**/upload.properties', '**/tdlib-key.v1'] } },
});
