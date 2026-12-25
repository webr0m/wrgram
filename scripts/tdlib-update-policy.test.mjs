import { describe, expect, it } from 'vitest';
import { ABIS, candidateMetadata, downloadWithRetry, nativeSource, validateCandidateElf } from './tdlib-update-policy.mjs';

const lock = { repository: 'TGX-Android/tdlib', ndk: '30.0.16248370', androidApi: 21 };
const commit = 'a'.repeat(40), td = 'b'.repeat(40), ssl = 'c'.repeat(40);
const entries = [
  { path: 'source/td', mode: '160000', sha: td },
  { path: 'source/openssl', mode: '160000', sha: ssl },
  ...ABIS.flatMap(abi => ['libtdjni.so', 'libsslx.so', 'libcryptox.so'].map(name => ({ path: nativeSource(lock, abi, name), type: 'blob' }))),
];

describe('TDLib update proposals', () => {
  it('pins the same official source revision and all four Android ABIs', () => {
    expect(candidateMetadata(lock, commit, entries, td + '\n')).toEqual({ commit, tdlibCommit: td, opensslCommit: ssl });
  });
  it('rejects a different repository, injected ref or mismatched Java/native revision', () => {
    expect(() => candidateMetadata({ ...lock, repository: 'unknown/repo' }, commit, entries, td)).toThrow();
    expect(() => candidateMetadata(lock, '../main', entries, td)).toThrow();
    expect(() => candidateMetadata(lock, commit, entries, ssl)).toThrow(/mismatch/);
  });
  it('requires review if a library or the pinned NDK layout disappears', () => {
    expect(() => candidateMetadata(lock, commit, entries.slice(0, -1), td)).toThrow(/manual review/);
    expect(() => nativeSource(lock, '../escape', 'libtdjni.so')).toThrow();
  });
  it('does not accept an LFS pointer, truncated ELF or a missing load segment', () => {
    expect(() => validateCandidateElf(Buffer.from('version https://git-lfs.github.com/spec/v1'))).toThrow(/ELF/);
    const bytes = Buffer.alloc(64); bytes.writeUInt32BE(0x7f454c46); bytes[4] = 2; bytes[5] = 1;
    bytes.writeUInt16LE(56, 54);
    expect(() => validateCandidateElf(bytes)).toThrow(/load segments/);
    bytes.writeUInt16LE(1, 56); bytes.writeBigUInt64LE(64n, 32);
    expect(() => validateCandidateElf(bytes)).toThrow(/Truncated/);
  });
  it('rejects 64-bit builds without 16 KB alignment', () => {
    const bytes = Buffer.alloc(120); bytes.writeUInt32BE(0x7f454c46); bytes[4] = 2; bytes[5] = 1;
    bytes.writeBigUInt64LE(64n, 32); bytes.writeUInt16LE(56, 54); bytes.writeUInt16LE(1, 56);
    bytes.writeUInt32LE(1, 64); bytes.writeBigUInt64LE(4096n, 112);
    expect(() => validateCandidateElf(bytes)).toThrow(/16 KB/);
    bytes.writeBigUInt64LE(16384n, 112);
    expect(() => validateCandidateElf(bytes)).not.toThrow();
  });
  it('retries a transient CDN answer and returns the same bytes', async () => {
    let calls = 0;
    const fetchImpl = async () => (++calls < 3
      ? { ok: false, status: 503 }
      : { ok: true, arrayBuffer: async () => new Uint8Array([0x70, 0x69]).buffer });
    const waits = [];
    const bytes = await downloadWithRetry('u', { fetchImpl, wait: async (ms) => { waits.push(ms); } });
    expect([bytes.toString(), calls, waits]).toEqual(['pi', 3, [1500, 3000]]);
  });
  it('fails immediately on a hard status and after exhausting a transient one', async () => {
    let missing = 0;
    const gone = await downloadWithRetry('u', { fetchImpl: async () => { missing++; return { ok: false, status: 404 }; }, wait: async () => {} })
      .catch((error) => error);
    expect([missing, gone.reason, gone.transient]).toEqual([1, '404', false]);
    let spikes = 0;
    const flaky = await downloadWithRetry('u', { fetchImpl: async () => { spikes++; return { ok: false, status: 503 }; }, wait: async () => {} })
      .catch((error) => error);
    expect([spikes, flaky.reason, flaky.transient]).toEqual([4, '503', true]);
  });
  it('treats a transport error as retryable and reports its code', async () => {
    let calls = 0;
    const fetchImpl = async () => {
      if (++calls === 1) throw Object.assign(new Error('socket hang up'), { cause: { code: 'ECONNRESET' } });
      return { ok: true, arrayBuffer: async () => new Uint8Array([0x6f, 0x6b]).buffer };
    };
    const bytes = await downloadWithRetry('u', { fetchImpl, wait: async () => {} });
    expect([bytes.toString(), calls]).toEqual(['ok', 2]);
    calls = 0;
    const dead = await downloadWithRetry('u', {
      fetchImpl: async () => { calls++; throw new Error('socket closed'); },
      wait: async () => {},
    }).catch((error) => error);
    expect([calls, dead.reason, dead.transient]).toEqual([4, 'socket closed', true]);
  });
});
