import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { allowsBubbleSwipe, attachAndroidLongPress, swipeFinish, swipeOrigin } from './androidTouch';

function fixture() {
  const listeners = new Map<string, (event: any) => void>();
  const windowListeners = new Map<string, () => void>();
  const documentListeners = new Map<string, () => void>();
  const opened = vi.fn();
  let disabled = false, nested = false;
  const owner: any = {
    isConnected: true, contains: () => nested, matches: () => disabled,
    closest: (selector: string) => selector.startsWith('.chat-row') ? owner : nested ? {} : owner,
    dispatchEvent: (event: any) => { event.target = owner; listeners.get('contextmenu')?.(event); if (!event.stopped) opened(); },
  };
  const root = {
    contains: (element: unknown) => element === owner,
    ownerDocument: {
      defaultView: {
        addEventListener: (name: string, listener: () => void) => windowListeners.set(name, listener),
        removeEventListener: (name: string) => windowListeners.delete(name),
      },
      addEventListener: (name: string, listener: () => void) => documentListeners.set(name, listener),
      removeEventListener: (name: string) => documentListeners.delete(name),
    },
    addEventListener: (name: string, listener: (event: any) => void) => listeners.set(name, listener),
    removeEventListener: (name: string) => listeners.delete(name),
  };
  const release = attachAndroidLongPress(root as unknown as HTMLElement);
  function event(name: string, x = 100, y = 100, count = 1, id = 7) {
    const value: any = { target: owner, cancelable: true, touches: Array.from({ length: count }, (_, i) => ({ identifier: id + i, clientX: x, clientY: y })),
      preventDefault: vi.fn(), stopImmediatePropagation() { this.stopped = true; } };
    listeners.get(name)?.(value);
    return value;
  }
  return { event, opened, owner, listeners, windowListeners, documentListeners, release,
    disabled: () => { disabled = true; }, nested: () => { nested = true; } };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('MouseEvent', class {
    target: unknown; stopped = false; cancelable = true;
    constructor(public type: string) {}
    preventDefault() {} stopImmediatePropagation() { this.stopped = true; }
  });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('Android long press', () => {
  it('opens once after 500ms and blocks the release click and native duplicate menu', () => {
    const f = fixture(); f.event('touchstart'); vi.advanceTimersByTime(499); expect(f.opened).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1); expect(f.opened).toHaveBeenCalledOnce();
    expect(f.event('contextmenu').stopped).toBe(true);
    vi.advanceTimersByTime(2000);
    expect(f.event('touchend', 100, 100, 0).stopped).toBe(true);
    expect(f.event('click').stopped).toBe(true);
    vi.advanceTimersByTime(801); expect(f.event('click').stopped).not.toBe(true);
  });
  it('allows a quick tap and ordinary scrolling without opening options', () => {
    for (const action of ['touchend', 'scroll', 'touchcancel']) {
      const f = fixture(); f.event('touchstart'); vi.advanceTimersByTime(100); f.event(action);
      vi.advanceTimersByTime(500); expect(f.opened).not.toHaveBeenCalled(); expect(f.event('click').stopped).not.toBe(true); f.release();
    }
  });
  it('allows a deliberate new tap after a completed hold instead of treating it as a ghost click', () => {
    const f = fixture(); f.event('touchstart'); vi.advanceTimersByTime(500); f.event('touchend', 100, 100, 0);
    f.event('touchstart'); vi.advanceTimersByTime(50); f.event('touchend', 100, 100, 0);
    expect(f.event('click').stopped).not.toBe(true);
    expect(f.opened).toHaveBeenCalledOnce();
  });
  it('cancels when the finger moves beyond 10px, including a diagonal movement', () => {
    const f = fixture(); f.event('touchstart'); f.event('touchmove', 108, 108); vi.advanceTimersByTime(600);
    expect(f.opened).not.toHaveBeenCalled();
  });
  it('tolerates a small tremor and keeps the original touch identity', () => {
    const f = fixture(); f.event('touchstart'); f.event('touchmove', 106, 104); vi.advanceTimersByTime(500);
    expect(f.opened).toHaveBeenCalledOnce();
  });
  it('cancels when another finger arrives or replaces the initial finger', () => {
    for (const [count, id] of [[2, 7], [1, 8]]) {
      const f = fixture(); f.event('touchstart'); f.event('touchmove', 100, 100, count, id); vi.advanceTimersByTime(600);
      expect(f.opened).not.toHaveBeenCalled(); f.release();
    }
    const f = fixture(); f.event('touchstart', 100, 100, 2); vi.advanceTimersByTime(600); expect(f.opened).not.toHaveBeenCalled();
  });
  it('uses an early native context menu once instead of opening it again at 500ms', () => {
    const f = fixture(); f.event('touchstart'); vi.advanceTimersByTime(300);
    expect(f.event('contextmenu').stopped).not.toBe(true); vi.advanceTimersByTime(500);
    expect(f.opened).not.toHaveBeenCalled(); expect(f.event('contextmenu').stopped).toBe(true); expect(f.event('click').stopped).toBe(true);
  });
  it('cancels for rotation, backgrounding and document visibility changes', () => {
    for (const name of ['resize', 'blur', 'visibilitychange']) {
      const f = fixture(); f.event('touchstart'); (f.windowListeners.get(name) ?? f.documentListeners.get(name))?.();
      vi.advanceTimersByTime(600); expect(f.opened).not.toHaveBeenCalled(); f.release();
    }
  });
  it('does not retain timers for removed rows, disabled tiles or nested controls', () => {
    for (const condition of ['removed', 'disabled', 'nested']) {
      const f = fixture(); if (condition === 'disabled') f.disabled(); if (condition === 'nested') f.nested();
      f.event('touchstart'); if (condition === 'removed') f.owner.isConnected = false;
      vi.advanceTimersByTime(600); expect(f.opened).not.toHaveBeenCalled(); f.release();
    }
  });
  it('releases its delegated listeners and pending timer on account or route changes', () => {
    const f = fixture(); f.event('touchstart'); f.release(); vi.advanceTimersByTime(600);
    expect(f.opened).not.toHaveBeenCalled(); expect(f.listeners.size + f.windowListeners.size + f.documentListeners.size).toBe(0);
  });
});

describe('single-finger swipes', () => {
  const touches = (ids: number[]) => ids.map(identifier => ({ identifier, clientX: 10, clientY: 20 })) as unknown as TouchList;
  it('requires the same single finger at both ends with no fingers remaining', () => {
    expect(swipeOrigin(touches([]))).toBeUndefined(); expect(swipeOrigin(touches([1, 2]))).toBeUndefined();
    const start = swipeOrigin(touches([1])); expect(start).toEqual({ x: 10, y: 20, id: 1 });
    expect(swipeFinish(start, touches([]), touches([1]))?.identifier).toBe(1);
    expect(swipeFinish(start, touches([2]), touches([1]))).toBeUndefined();
    expect(swipeFinish(start, touches([]), touches([2]))).toBeUndefined();
    expect(swipeFinish(start, touches([]), touches([1, 2]))).toBeUndefined();
  });
  it('leaves links, media controls, horizontal scrollers and text fields to their owner', () => {
    expect(allowsBubbleSwipe({ closest: () => null } as unknown as EventTarget)).toBe(true);
    expect(allowsBubbleSwipe({ closest: () => ({}) } as unknown as EventTarget)).toBe(false);
    expect(allowsBubbleSwipe(null)).toBe(false);
  });
});
