import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { openArchive } from './ndk-archive.mjs';

const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** Extract only the four pinned Android C++ runtimes, not the entire 728 MB NDK. */
export async function prepareRuntime(lock, directory, validateElf) {
  const missing = [];
  for (const [abi, info] of Object.entries(lock.files)) {
    const destination = path.join(directory, 'vendor/jni', abi, 'libc++_shared.so');
    try {
      const bytes = await readFile(destination);
      if (hash(bytes) === info.sha256) { validateElf(bytes, abi); continue; }
    } catch { /* Download and verify below. */ }
    missing.push({ abi, ...info, destination });
  }
  if (!missing.length) return;
  const archive = await openArchive(lock);
  for (const item of missing) {
    const bytes = await archive.read(`/sysroot/usr/lib/${item.triple}/libc++_shared.so`);
    if (hash(bytes) !== item.sha256) throw new Error(`NDK runtime SHA-256 mismatch: ${item.abi}`);
    validateElf(bytes, `${item.abi}/libc++_shared.so`);
    await mkdir(path.dirname(item.destination), { recursive: true });
    await writeFile(`${item.destination}.part`, bytes);
    await rename(`${item.destination}.part`, item.destination);
    console.log(`Verified ${item.abi}/libc++_shared.so (NDK r30)`);
  }
}

/**
 * The strip executable and its host DLLs come from the same pinned NDK. Every entry
 * is hashed before execution, including cached files. DLLs live beside the executable,
 * so this works without another NDK or Git installation supplying them through PATH.
 */
export async function ensureStripTool(runtime, directory) {
  const { name, sha256, dependencies = {} } = runtime.strip;
  let archive;
  for (const [file, expected] of [[name, sha256], ...Object.entries(dependencies)]) {
    if (!/^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(file) || !/^[a-f0-9]{64}$/.test(expected)) {
      throw new Error('Invalid NDK strip tool pin');
    }
    const destination = path.join(directory, 'build', file);
    try {
      if (hash(await readFile(destination)) === expected) continue;
    } catch { /* Fetch below. */ }
    archive ??= await openArchive(runtime);
    const bytes = await archive.read(`/bin/${file}`);
    if (hash(bytes) !== expected) throw new Error(`NDK strip tool SHA-256 mismatch: ${file}`);
    await mkdir(path.dirname(destination), { recursive: true });
    await writeFile(`${destination}.part`, bytes);
    await rename(`${destination}.part`, destination);
    console.log(`Verified ${file}`);
  }
  const destination = path.join(directory, 'build', name);
  execFileSync(destination, ['--version'], { stdio: 'ignore' });
  return destination;
}

/** Remove DWARF and static symbols; the bytes the loader reads are left alone. */
export function stripLibrary(tool, source) {
  const temporary = `${source}.stripping`;
  try {
    writeFileSync(temporary, readFileSync(source));
    execFileSync(tool, ['--strip-unneeded', '-o', temporary, temporary]);
    return readFileSync(temporary);
  } finally {
    rmSync(temporary, { force: true });
  }
}
