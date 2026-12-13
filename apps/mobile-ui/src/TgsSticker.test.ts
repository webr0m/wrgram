import { afterEach, expect, it, vi } from 'vitest';
const h = vi.hoisted(() => ({
  effect: undefined as undefined | (() => (() => void) | void),
  canvas: {},
  node: { querySelector: vi.fn(), getBoundingClientRect: () => ({ width: 31, height: 31 }), classList: { add: vi.fn(), remove: vi.fn() } },
  attach: vi.fn(), observe: vi.fn(),
}));
vi.mock('react', () => ({
  useRef: (value: unknown) => ({ current: value === null ? h.node : value }),
  useEffect: (effect: () => void) => { h.effect = effect; },
}));
vi.mock('./bridge', () => ({ snapshot: () => ({ selfId: 'account1' }), mediaUrl: () => '/media/77' }));
vi.mock('./tgs-player', () => ({ attachTgs: h.attach }));
vi.mock('./animation-visibility', () => ({ observeAnimation: h.observe }));
import { TgsSticker } from './TgsSticker';
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });
it('uses a sharp size-bounded shared canvas and releases its visibility subscription', () => {
  vi.stubGlobal('devicePixelRatio', 3);
  h.node.querySelector.mockReturnValue(h.canvas);
  const dispose = vi.fn(), visibility = vi.fn(), stop = vi.fn();
  h.attach.mockReturnValue({ dispose, visibility }); h.observe.mockReturnValue(stop);
  const fail = vi.fn();
  TgsSticker({ id: 77, onError: fail });
  const cleanup = h.effect!();
  expect(h.attach).toHaveBeenCalledWith(expect.objectContaining({ owner: 'account1', id: 77, size: 64, canvas: h.canvas }));
  const callback = h.observe.mock.calls[0][1]; callback(true, false);
  expect(visibility).toHaveBeenCalledWith(true, false);
  h.attach.mock.calls[0][0].ready(); expect(h.node.classList.add).toHaveBeenCalledWith('is-ready');
  h.attach.mock.calls[0][0].fail(); expect(fail).toHaveBeenCalledTimes(1);
  cleanup?.(); expect(stop).toHaveBeenCalledTimes(1); expect(dispose).toHaveBeenCalledTimes(1);
});
