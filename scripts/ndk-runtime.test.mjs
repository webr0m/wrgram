import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ read: vi.fn(), open: vi.fn(), exec: vi.fn() }));
vi.mock('./ndk-archive.mjs', () => ({ openArchive: mocks.open }));
vi.mock('node:child_process', () => ({ execFileSync: mocks.exec }));
import { ensureStripTool } from './ndk-runtime.mjs';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const exe = Buffer.from('test executable'), dll = Buffer.from('test dependency');
const runtime = { strip: { name: 'llvm-strip.exe', sha256: digest(exe), dependencies: { 'libwinpthread-1.dll': digest(dll) } } };
let directory;
beforeEach(async () => {
  vi.resetAllMocks();
  directory = await mkdtemp(path.join(os.tmpdir(), 'wrgram-strip-test-'));
  mocks.open.mockResolvedValue({ read: mocks.read });
  mocks.read.mockImplementation(async suffix => suffix.endsWith('.dll') ? dll : exe);
});
afterEach(async () => { await rm(directory, { recursive: true, force: true }); });

describe('preparación autocontenida de llvm-strip', () => {
  it('extrae y verifica la DLL antes de ejecutar la herramienta', async () => {
    mocks.exec.mockImplementation(file => {
      expect(file).toBe(path.join(directory, 'build', runtime.strip.name));
    });
    const tool = await ensureStripTool(runtime, directory);
    expect(await readFile(path.join(directory, 'build/libwinpthread-1.dll'))).toEqual(dll);
    expect(await readFile(tool)).toEqual(exe);
    expect(mocks.open).toHaveBeenCalledTimes(1);
    expect(mocks.exec).toHaveBeenCalledWith(tool, ['--version'], { stdio: 'ignore' });
  });

  it('repara una DLL ausente aunque el ejecutable ya esté cacheado', async () => {
    await mkdir(path.join(directory, 'build'));
    await writeFile(path.join(directory, 'build/llvm-strip.exe'), exe);
    await ensureStripTool(runtime, directory);
    expect(mocks.read).toHaveBeenCalledExactlyOnceWith('/bin/libwinpthread-1.dll');
    expect(await readFile(path.join(directory, 'build/libwinpthread-1.dll'))).toEqual(dll);
  });

  it('rechaza una DLL manipulada antes de ejecutar nada', async () => {
    mocks.read.mockImplementation(async suffix => suffix.endsWith('.dll') ? Buffer.from('tampered') : exe);
    await expect(ensureStripTool(runtime, directory)).rejects.toThrow(/SHA-256 mismatch.*libwinpthread-1.dll/);
    expect(mocks.exec).not.toHaveBeenCalled();
  });

  it('verifica también las dependencias cacheadas y no vuelve a descargar bytes válidos', async () => {
    await ensureStripTool(runtime, directory);
    vi.clearAllMocks();
    await ensureStripTool(runtime, directory);
    expect(mocks.open).not.toHaveBeenCalled();
    expect(mocks.exec).toHaveBeenCalledTimes(1);
    await writeFile(path.join(directory, 'build/libwinpthread-1.dll'), 'corrupt');
    await ensureStripTool(runtime, directory);
    expect(mocks.read).toHaveBeenCalledExactlyOnceWith('/bin/libwinpthread-1.dll');
  });
});
