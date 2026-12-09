import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const args = process.argv.includes('--staged')
  ? ['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z']
  : ['ls-files', '-z'];
const files = execFileSync('git', args, { encoding: 'utf8' }).split('\0').filter(Boolean);
const values = new Map();
if (existsSync('.env')) {
  for (const line of readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const match = /^([A-Z0-9_]*(?:KEY|TOKEN|SECRET|PASSWORD|PAT|API_HASH)[A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (!match) continue;
    const value = match[2].replace(/^(['"])(.*)\1$/, '$2');
    if (value.length >= 12) values.set(match[1], value);
  }
}
let failed = false;
for (const file of files) {
  if (/(^|\/)(?:\.private|\.env|\.dev\.vars)(?:\/|$)/.test(file) || /\.(?:jks|keystore|aab|apk)$/.test(file)) {
    console.error(`Private/generated file must not be tracked: ${file}`); failed = true; continue;
  }
  const bytes = process.argv.includes('--staged')
    ? execFileSync('git', ['show', `:${file}`], { maxBuffer: 30_000_000 })
    : readFileSync(file);
  for (const [key, value] of values) {
    if (bytes.includes(Buffer.from(value))) { console.error(`Known local credential ${key} detected in ${file}`); failed = true; }
  }
  const text = bytes.toString('utf8');
  if (/(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{60,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/.test(text)) {
    console.error(`Credential-shaped material detected in ${file}`); failed = true;
  }
}
if (failed) process.exitCode = 1;
else console.log(`Source credential check passed for ${files.length} tracked/staged files; secret values were not printed.`);
