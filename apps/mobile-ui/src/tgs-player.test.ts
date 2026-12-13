import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const h = vi.hoisted(() => ({
  players: [] as Array<{ destroy: ReturnType<typeof vi.fn>; goToAndStop: ReturnType<typeof vi.fn>; setSubframe: ReturnType<typeof vi.fn>; isLoaded: boolean; frameRate: number; totalFrames: number; addEventListener: ReturnType<typeof vi.fn> }>,
  loader: vi.fn(async (_key: string, _load: () => Promise<unknown>) => ({ w: 128, h: 128, ip: 0, op: 60, fr: 60, layers: [] })),
}));
vi.mock('./tgs-cache', () => ({ tgsAnimations: { load: h.loader } }));
vi.mock('lottie-web/build/player/lottie_light_canvas', () => ({ default: { loadAnimation: () => {
  const player = { isLoaded: true, frameRate: 60, totalFrames: 60, destroy: vi.fn(), goToAndStop: vi.fn(), setSubframe: vi.fn(), addEventListener: vi.fn() };
  h.players.push(player); return player;
} } }));
import { attachTgs } from './tgs-player';
const consumers: Array<ReturnType<typeof attachTgs>> = [];
function canvas() {
  return { width: 0, height: 0, getContext: () => ({ clearRect: vi.fn(), drawImage: vi.fn() }) } as unknown as HTMLCanvasElement;
}
function attach(id = 77, owner = 'account1') {
  const ready = vi.fn(), fail = vi.fn();
  const consumer = attachTgs({ id, owner, size: 64, canvas: canvas(), url: '/77', currentOwner: () => owner, ready, fail });
  consumers.push(consumer); return { ...consumer, ready, fail };
}
beforeEach(() => {
  vi.useFakeTimers(); h.players.length = 0; vi.clearAllMocks();
  vi.stubGlobal('document', { createElement: canvas });
  vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1)); vi.stubGlobal('cancelAnimationFrame', vi.fn());
});
afterEach(() => { consumers.splice(0).forEach(c => c.dispose()); vi.useRealTimers(); vi.unstubAllGlobals(); });
describe('shared canvas TGS players', () => {
  it('renders 100 copies with one decode/player, keeps the last frame and releases on hide', async () => {
    const copies = Array.from({ length: 100 }, () => attach());
    copies.forEach(c => c.visibility(true, true));
    await vi.advanceTimersByTimeAsync(100);
    expect(h.loader).toHaveBeenCalledTimes(1); expect(h.players).toHaveLength(1);
    copies.forEach(c => expect(c.ready).toHaveBeenCalled());
    expect(h.players[0].setSubframe).toHaveBeenCalledWith(false);
    copies.forEach(c => c.visibility(false, false));
    expect(h.players[0].destroy).toHaveBeenCalledTimes(1);
    copies[0].visibility(true, false);
    expect(copies[0].ready).toHaveBeenCalledTimes(1); // raster poster, no new player or repeated DOM mutation
    expect(h.players).toHaveLength(1);
  });
  it('does not load offscreen groups or paint an old account after a queued result', async () => {
    const hidden = attach(); await vi.advanceTimersByTimeAsync(100);
    expect(h.loader).not.toHaveBeenCalled();
    hidden.dispose();
    let resolve: (value: unknown) => void = () => {};
    h.loader.mockImplementationOnce(() => new Promise(r => { resolve = r; }) as never);
    const obsolete = attach(); obsolete.visibility(true, true); await vi.advanceTimersByTimeAsync(1); obsolete.dispose();
    resolve({ w: 128, h: 128, ip: 0, op: 60, fr: 60, layers: [] }); await vi.advanceTimersByTimeAsync(100);
    expect(h.players).toHaveLength(0); expect(obsolete.ready).not.toHaveBeenCalled();
  });
  it('separates identical numeric files belonging to different accounts', async () => {
    const a = attach(77, 'one'), b = attach(77, 'two');
    a.visibility(true, false); b.visibility(true, false);
    await vi.advanceTimersByTimeAsync(100);
    expect(h.loader.mock.calls.map(call => call[0])).toEqual(['one:77', 'two:77']);
    expect(h.players).toHaveLength(2); h.players.forEach(p => expect(p.destroy).toHaveBeenCalledTimes(1));
  });
  it('keeps a 30fps clock without starting an independent Lottie loop', async () => {
    const c = attach(); c.visibility(true, true);
    await vi.advanceTimersByTimeAsync(100);
    const player = h.players[0]; player.goToAndStop.mockClear();
    for (let i = 1; i <= 60; i++) {
      const callback = vi.mocked(requestAnimationFrame).mock.calls.at(-1)![0];
      callback(i * 1000 / 60);
    }
    expect(player.goToAndStop.mock.calls.length).toBeGreaterThanOrEqual(29);
    expect(player.goToAndStop.mock.calls.length).toBeLessThanOrEqual(30);
  });
});
