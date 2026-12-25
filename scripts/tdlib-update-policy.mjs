export const ANDROID_TDLIB_REPOSITORY = 'TGX-Android/tdlib';
export const OFFICIAL_TDLIB_REPOSITORY = 'tdlib/td';
export const ABIS = ['arm64-v8a', 'armeabi-v7a', 'x86', 'x86_64'];
export const sha = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);

// A changed build layout or NDK needs human review; don't silently switch the native toolchain.
export function candidateMetadata(lock, commit, entries, version) {
  if (lock.repository !== ANDROID_TDLIB_REPOSITORY || !sha(commit)) throw new Error('Untrusted TDLib source');
  const td = entries.find(entry => entry.path === 'source/td' && entry.mode === '160000');
  const ssl = entries.find(entry => entry.path === 'source/openssl' && entry.mode === '160000');
  if (!td || !ssl || !sha(td.sha) || !sha(ssl.sha) || td.sha !== version.trim()) throw new Error('TDLib source/binary revision mismatch');
  for (const abi of ABIS) {
    for (const name of ['libtdjni.so', 'libsslx.so', 'libcryptox.so']) {
      const file = nativeSource(lock, abi, name);
      if (!entries.some(entry => entry.path === file && entry.type === 'blob')) throw new Error(`Native layout/NDK changed; manual review required: ${file}`);
    }
  }
  return { commit, tdlibCommit: td.sha, opensslCommit: ssl.sha };
}

export function nativeSource(lock, abi, name) {
  if (!ABIS.includes(abi) || !['libtdjni.so', 'libsslx.so', 'libcryptox.so'].includes(name)) throw new Error('Invalid native library');
  if (!/^\d+\.\d+\.\d+$/.test(lock.ndk) || !Number.isInteger(lock.androidApi)) throw new Error('Invalid Android toolchain');
  return name === 'libtdjni.so' ? `src/main/libs/${lock.ndk}/android-${lock.androidApi}/${abi}/${name}`
    : `openssl/${lock.ndk}/android-${lock.androidApi}/${abi}/lib/${name}`;
}

export function validateCandidateElf(bytes) {
  if (bytes.length < 64 || bytes.readUInt32BE(0) !== 0x7f454c46 || bytes[5] !== 1 || ![1, 2].includes(bytes[4])) throw new Error('Invalid ELF');
  const is64 = bytes[4] === 2;
  const offset = is64 ? Number(bytes.readBigUInt64LE(32)) : bytes.readUInt32LE(28);
  const size = bytes.readUInt16LE(is64 ? 54 : 42), count = bytes.readUInt16LE(is64 ? 56 : 44);
  if (!Number.isSafeInteger(offset) || size < (is64 ? 56 : 32) || offset + size * count > bytes.length) throw new Error('Truncated ELF segments');
  let loads = 0;
  for (let i = 0; i < count; i++) {
    const at = offset + i * size;
    if (bytes.readUInt32LE(at) !== 1) continue;
    loads++;
    if (is64 && bytes.readBigUInt64LE(at + 48) < 16384n) throw new Error('Missing 16 KB ELF alignment');
  }
  if (!loads) throw new Error('Missing ELF load segments');
}

// GitHub's raw CDN answers 503 for a moment under load; that is a spike, not a moved anchor.
// Only transient answers and transport errors are retried, and the caller still compares SHA-256.
export const TRANSIENT_DOWNLOAD_STATUS = [408, 425, 429, 500, 502, 503, 504];

export async function downloadWithRetry(url, { fetchImpl = fetch, attempts = 4, wait = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let reason = 'no response';
  let transient = false;
  for (let i = 0; i < attempts; i++) {
    if (i) await wait(1500 * 2 ** (i - 1));
    try {
      const response = await fetchImpl(url);
      if (response.ok) return Buffer.from(await response.arrayBuffer());
      reason = `${response.status}`;
      transient = TRANSIENT_DOWNLOAD_STATUS.includes(response.status);
      if (!transient) break;
    } catch (error) {
      reason = String(error?.cause?.code ?? error?.message ?? error);
      transient = true;
    }
  }
  throw Object.assign(new Error(`Download failed (${reason}): ${url}`), { reason, transient });
}
