import { afterEach, expect, it, vi } from 'vitest';
const h = vi.hoisted(() => ({
  effect: undefined as undefined | (() => (() => void) | void), active: (_v: boolean) => {},
  visibility: (_v: boolean, _m: boolean) => {}, ticket: { visible: vi.fn(), dispose: vi.fn() }, stop: vi.fn(),
  video: { src: '', preload: 'none', getAttribute: vi.fn(() => ''), play: vi.fn(async () => {}), pause: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn() },
}));
vi.mock('react', () => ({ useRef: () => ({ current: h.video }), useEffect: (effect: () => void) => { h.effect = effect; } }));
vi.mock('./animation-budget', () => ({ animationBudget: { register: (cb: typeof h.active) => { h.active = cb; return h.ticket; } } }));
vi.mock('./animation-visibility', () => ({ observeAnimation: (_node: unknown, cb: typeof h.visibility) => { h.visibility = cb; return h.stop; } }));
import { LoopingVideo } from './LoopingVideo';
afterEach(() => vi.clearAllMocks());
it('never autoplays without a slot, pauses hidden media, and cleans up listeners', async () => {
  LoopingVideo({ src: '/sticker.webm' }); const cleanup = h.effect!();
  expect(h.video.play).not.toHaveBeenCalled();
  expect(h.video.src).toBe('');
  h.visibility(true, true); expect(h.ticket.visible).toHaveBeenCalledWith(true);
  expect(h.video.src).toBe('/sticker.webm');
  h.active(true); await Promise.resolve(); expect(h.video.play).toHaveBeenCalledTimes(1);
  h.active(false); expect(h.video.pause).toHaveBeenCalled();
  h.visibility(false, false); expect(h.ticket.visible).toHaveBeenLastCalledWith(false);
  cleanup?.(); expect(h.ticket.dispose).toHaveBeenCalledTimes(1); expect(h.stop).toHaveBeenCalledTimes(1);
  expect(h.video.removeEventListener).toHaveBeenCalledWith('loadeddata', expect.any(Function));
});
