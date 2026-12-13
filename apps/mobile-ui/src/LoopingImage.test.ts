import { afterEach, expect, it, vi } from 'vitest';
const h = vi.hoisted(() => ({
  effect: undefined as undefined | (() => (() => void) | void), active: (_v: boolean) => {},
  visibility: (_v: boolean, _m: boolean) => {},
  canvas: { width: 0, height: 0, getContext: vi.fn() },
  node: { querySelector: vi.fn(), clientWidth: 40, clientHeight: 40, appendChild: vi.fn(), classList: { add: vi.fn(), remove: vi.fn() } },
  ticket: { visible: vi.fn(), dispose: vi.fn() }, stop: vi.fn(),
}));
vi.mock('react', () => ({ useRef: (value: unknown) => ({ current: value === null ? h.node : value }), useEffect: (effect: () => void) => { h.effect = effect; } }));
vi.mock('./animation-budget', () => ({
  animationBudget: { register: (cb: typeof h.active) => { h.active = cb; return h.ticket; } },
  animationDownloads: { run: (work: () => Promise<unknown>) => work() },
}));
vi.mock('./animation-visibility', () => ({ observeAnimation: (_node: unknown, cb: typeof h.visibility) => { h.visibility = cb; return h.stop; } }));
import { LoopingImage } from './LoopingImage';
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });
it('freezes an animated image at device resolution, releases its decoder and cleans up', async () => {
  let image: { onload?: (() => void) | null; onerror?: (() => void) | null; removeAttribute: ReturnType<typeof vi.fn>; remove: ReturnType<typeof vi.fn> };
  vi.stubGlobal('Image', class {
    naturalWidth = 128; naturalHeight = 64; complete = true;
    onload: (() => void) | null = null; onerror: (() => void) | null = null;
    removeAttribute = vi.fn(); remove = vi.fn();
    constructor() { image = this; }
  });
  vi.stubGlobal('devicePixelRatio', 2);
  const draw = vi.fn(), fail = vi.fn();
  h.canvas.getContext.mockReturnValue({ drawImage: draw }); h.node.querySelector.mockReturnValue(h.canvas);
  LoopingImage({ src: '/animated.gif', alt: 'GIF', onError: fail });
  const cleanup = h.effect!();
  expect(h.node.appendChild).not.toHaveBeenCalled();
  h.visibility(true, false); image!.onload!(); await vi.waitFor(() => expect(draw).toHaveBeenCalled());
  expect(h.canvas.width).toBe(80); expect(h.canvas.height).toBe(80);
  expect(draw).toHaveBeenCalledWith(expect.anything(), 0, 20, 80, 40);
  expect(image!.removeAttribute).toHaveBeenCalledWith('src');
  expect(image!.remove).toHaveBeenCalled(); expect(fail).not.toHaveBeenCalled();
  cleanup?.(); expect(h.stop).toHaveBeenCalledTimes(1); expect(h.ticket.dispose).toHaveBeenCalledTimes(1);
});
