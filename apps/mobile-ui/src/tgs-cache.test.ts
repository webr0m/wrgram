import { describe, expect, it, vi } from 'vitest';
import { TgsAnimationCache } from './tgs-cache';

const animation = () => ({ w: 128, h: 128, ip: 0, op: 60, fr: 60, layers: [{ name: 'original' }] });
describe('caché de animaciones por cuenta y archivo', () => {
  it('combina cargas simultáneas y protege los datos de las mutaciones de Lottie', async () => {
    const cache = new TgsAnimationCache(); const loader = vi.fn(async () => animation());
    const [a,b] = await Promise.all([cache.load('account1:77',loader),cache.load('account1:77',loader)]);
    expect(loader).toHaveBeenCalledTimes(1); expect(a).not.toBe(b);
    a.layers.length=0;
    expect((await cache.load('account1:77',loader)).layers).toHaveLength(1);
    await cache.load('account2:77',loader); expect(loader).toHaveBeenCalledTimes(2);
  });
  it('expulsa por uso y no conserva entradas que exceden el presupuesto', async () => {
    const cache = new TgsAnimationCache(2); const loader = vi.fn(async () => animation());
    await cache.load('1',loader); await cache.load('2',loader); await cache.load('1',loader); await cache.load('3',loader); await cache.load('2',loader);
    expect(loader).toHaveBeenCalledTimes(4);
    const tiny = new TgsAnimationCache(2,1); await tiny.load('1',loader); await tiny.load('1',loader);
    expect(loader).toHaveBeenCalledTimes(6);
  });
  it('permite reintentar después de un fallo sin cachear el rechazo', async () => {
    const cache = new TgsAnimationCache();
    await expect(cache.load('1',async()=>{throw new Error('offline');})).rejects.toThrow('offline');
    expect(await cache.load('1',async()=>animation())).toMatchObject({ fr:60 });
  });
});
