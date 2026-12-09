import { readFileSync } from 'node:fs';
import { configDefaults, defineConfig } from 'vitest/config';

const retiredDesktopSources = JSON.parse(readFileSync(new URL('./scripts/legacy-desktop-vitetest-exclusions.json', import.meta.url), 'utf8')) as { test: string }[];

export default defineConfig({
  test: {
    include: ['packages/**/*.test.ts', 'apps/**/*.test.ts', 'scripts/**/*.test.mjs'],
    // These historical parity audits import deleted MTProto C# classes at module load, so Vitest
    // cannot collect any of their assertions. The inventory is explicit and the replacement
    // migration contract lives in scripts/legacy-desktop-migration.test.mjs.
    exclude: [...configDefaults.exclude, ...retiredDesktopSources.map(entry => entry.test)],
    // Historical parity tests spawn Node subprocesses; one worker per test file starves them on Windows.
    maxWorkers: 4,
    environment: 'node',
    coverage: { include: ['packages/*/src/**/*.ts'] },
  },
});
