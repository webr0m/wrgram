import { afterEach, expect, it, vi } from 'vitest';
import { observeAnimation } from './animation-visibility';
afterEach(() => vi.unstubAllGlobals());
it('shares one observer, pauses when hidden/reduced and removes all listeners', () => {
  const doc = Object.assign(new EventTarget(), { hidden: false });
  const motion = Object.assign(new EventTarget(), { matches: false });
  let report: (entries: Array<{ target: Element; isIntersecting: boolean }>) => void = () => {};
  const observe = vi.fn(), unobserve = vi.fn(), disconnect = vi.fn(), created = vi.fn();
  vi.stubGlobal('document', doc); vi.stubGlobal('matchMedia', () => motion);
  vi.stubGlobal('IntersectionObserver', class {
    constructor(cb: typeof report) { created(); report = cb; } observe = observe; unobserve = unobserve; disconnect = disconnect;
  });
  const node = {} as Element, other = {} as Element, callback = vi.fn();
  const stop = observeAnimation(node, callback), stopOther = observeAnimation(other, vi.fn());
  expect(created).toHaveBeenCalledTimes(1);
  report([{ target: node, isIntersecting: true }]); expect(callback).toHaveBeenLastCalledWith(true, true);
  motion.matches = true; motion.dispatchEvent(new Event('change')); expect(callback).toHaveBeenLastCalledWith(true, false);
  doc.hidden = true; doc.dispatchEvent(new Event('visibilitychange')); expect(callback).toHaveBeenLastCalledWith(false, false);
  stop(); stopOther(); expect(unobserve).toHaveBeenCalledTimes(2); expect(disconnect).toHaveBeenCalledTimes(1);
  callback.mockClear(); doc.hidden = false; doc.dispatchEvent(new Event('visibilitychange')); expect(callback).not.toHaveBeenCalled();
});
