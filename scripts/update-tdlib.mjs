import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdtemp, mkdir, rm } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { ensureStripTool, stripLibrary } from './ndk-runtime.mjs';
import { symbolBytes } from './elf-symbols.mjs';
import { ANDROID_TDLIB_REPOSITORY, OFFICIAL_TDLIB_REPOSITORY, ABIS, candidateMetadata, nativeSource, sha, validateCandidateElf } from './tdlib-update-policy.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const lockPath = path.join(root, 'apps/mobile/android/tdlib/native-lock.json');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

async function download(url, api = false) {
  const headers = { 'User-Agent': 'wrgram-tdlib-maintenance' };
  // Never send a GitHub token to raw/media download hosts.
  if (api && process.env.GH_TOKEN) headers.Authorization = `Bearer ${process.env.GH_TOKEN}`;
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(120_000) });
  if (!response.ok) throw new Error(`TDLib download failed: HTTP ${response.status}`);
  const chunks = []; let length = 0;
  for await (const chunk of response.body) {
    length += chunk.length;
    if (length > 70_000_000) throw new Error('TDLib input too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
async function api(relative) { return JSON.parse((await download(`https://api.github.com/repos/${relative}`, true)).toString('utf8')); }

export async function updateTdlib(write = false) {
  const lock = JSON.parse(await readFile(lockPath, 'utf8'));
  if (lock.repository !== ANDROID_TDLIB_REPOSITORY || !sha(lock.commit) || !sha(lock.tdlibCommit)) throw new Error('Invalid current TDLib pin');
  const [built, official] = await Promise.all([
    api(`${ANDROID_TDLIB_REPOSITORY}/commits/main`), api(`${OFFICIAL_TDLIB_REPOSITORY}/commits/master`),
  ]);
  if (!sha(built.sha) || !sha(official.sha)) throw new Error('Invalid upstream commit');
  const status = { currentAndroid: lock.commit, availableAndroid: built.sha, currentSource: lock.tdlibCommit, availableSource: official.sha };
  console.log(JSON.stringify(status));
  if (!write || built.sha === lock.commit) return status;
  if (process.platform !== 'win32') throw new Error('Generating the native lock requires the pinned Windows llvm-strip tool');
  const [tree, version] = await Promise.all([
    api(`${ANDROID_TDLIB_REPOSITORY}/git/trees/${built.sha}?recursive=1`),
    download(`https://raw.githubusercontent.com/${ANDROID_TDLIB_REPOSITORY}/${built.sha}/version.txt`),
  ]);
  if (tree.truncated || !Array.isArray(tree.tree)) throw new Error('Incomplete upstream tree');
  const metadata = candidateMetadata(lock, built.sha, tree.tree, version.toString('utf8'));
  const officialCommit = await api(`${OFFICIAL_TDLIB_REPOSITORY}/commits/${metadata.tdlibCommit}`);
  if (officialCommit.sha !== metadata.tdlibCommit) throw new Error('Candidate source is not available from official TDLib');
  const sslVersion = await download(`https://raw.githubusercontent.com/openssl/openssl/${metadata.opensslCommit}/VERSION.dat`);
  const sslText = sslVersion.toString('utf8');
  const numbers = ['MAJOR', 'MINOR', 'PATCH'].map(key => sslText.match(new RegExp(`^${key}=(\\d+)$`, 'm'))?.[1]);
  if (numbers.some(value => value === undefined)) throw new Error('Unknown OpenSSL version format');
  const next = structuredClone(lock);
  Object.assign(next, metadata, { opensslVersion: numbers.join('.') });
  const artifacts = path.join(root, 'artifacts'); await mkdir(artifacts, { recursive: true });
  const temporary = await mkdtemp(path.join(artifacts, 'tdlib-candidate-'));
  try {
    const strip = await ensureStripTool(lock.runtime, path.join(root, 'apps/mobile/android/tdlib'));
    for (const name of Object.keys(lock.java)) {
      if (!['Client.java', 'TdApi.java'].includes(name)) throw new Error('Unknown Java binding');
      const bytes = await download(`https://raw.githubusercontent.com/${ANDROID_TDLIB_REPOSITORY}/${built.sha}/src/main/java/org/drinkless/tdlib/${name}`);
      if (!bytes.toString('utf8').includes('package org.drinkless.tdlib;')) throw new Error('Invalid Java binding');
      next.java[name] = hash(bytes);
    }
    for (const abi of ABIS) {
      for (const name of Object.keys(lock.abis[abi])) {
        const bytes = await download(`https://media.githubusercontent.com/media/${ANDROID_TDLIB_REPOSITORY}/${built.sha}/${nativeSource(lock, abi, name)}`);
        validateCandidateElf(bytes);
        const file = path.join(temporary, `${abi}-${name}`); await writeFile(file, bytes);
        const shipped = stripLibrary(strip, file);
        validateCandidateElf(shipped);
        if (symbolBytes(shipped).total) throw new Error('Native symbols remain after stripping');
        next.abis[abi][name] = hash(bytes); next.shipped[abi][name] = hash(shipped);
      }
    }
    // Write only after all files and ABIs have been verified. Runtime/NDK pins remain unchanged.
    const part = `${lockPath}.candidate`;
    await writeFile(part, JSON.stringify(next, null, 2) + '\n');
    const { rename } = await import('node:fs/promises'); await rename(part, lockPath);
  } finally { await rm(temporary, { recursive: true, force: true }); }
  return status;
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const args = process.argv.slice(2);
  if (args.some(arg => !['--check', '--write'].includes(arg))) throw new Error('Use --check or --write');
  await updateTdlib(args.includes('--write'));
}
