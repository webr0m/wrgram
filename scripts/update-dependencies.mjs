import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

function pnpm(args, capture = false) {
  // Run Corepack's JS entry directly on Windows, not a .cmd with interpolated shell arguments.
  const windowsEntry = path.join(path.dirname(process.execPath), 'node_modules/corepack/dist/corepack.js');
  if (process.platform === 'win32' && !existsSync(windowsEntry)) throw new Error('Install Corepack alongside Node before updating dependencies.');
  const result = spawnSync(process.platform === 'win32' ? process.execPath : 'corepack', [
    ...(process.platform === 'win32' ? [windowsEntry] : []), 'pnpm', ...args,
  ], {
    encoding: 'utf8', stdio: capture ? 'pipe' : 'inherit',
  });
  if (result.error) throw result.error;
  return result;
}

const args = process.argv.slice(2);
if (args.some(arg => !['--check', '--apply'].includes(arg))) throw new Error('Use --check or --apply');
const outdated = pnpm(['outdated', '-r', '--format', 'json'], true);
if (![0, 1].includes(outdated.status)) throw new Error('Could not inspect dependencies');
let packages;
try { packages = JSON.parse(outdated.stdout || '{}'); } catch { throw new Error('Invalid package-manager response'); }
const updates = [];
for (const [name, value] of Object.entries(packages)) {
  // pnpm reports the packageManager pin too: it is a toolchain change, not an application dependency.
  if (name === 'pnpm' || !/^(?:@[a-z0-9._-]+\/)?[a-z0-9._-]+$/.test(name)) continue;
  if (!/^\d+\.\d+\.\d+$/.test(value.current) || !/^\d+\.\d+\.\d+$/.test(value.latest)) continue;
  if (value.isDeprecated || value.current.split('.')[0] !== value.latest.split('.')[0]) continue;
  updates.push(`${name}@${value.latest}`);
}
console.log(updates.length ? `Same-major candidates:\n${updates.join('\n')}` : 'No same-major updates available.');
if (args.includes('--apply') && updates.length) {
  const result = pnpm(['--config.include-workspace-root=true', '-r', 'update', '--save-exact', ...updates]);
  if (result.status !== 0) process.exitCode = result.status || 1;
}
