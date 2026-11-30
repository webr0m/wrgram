import { describe, expect, it, vi } from 'vitest';
import { allowsInboxSwipe, attachSheetDismiss, dismissesSheet } from './mobileGestures';

function sheet() {
  const listeners = new Map<string, EventListener>();
  let top = true;
  const close = vi.fn();
  const layout = { matches: true };
  const section = {
    ownerDocument: { defaultView: { matchMedia: () => layout } },
    matches: () => true, closest: () => ({}), scrollTop: 0,
    getBoundingClientRect: () => ({ top: 100 }),
    addEventListener: (name: string, listener: EventListener) => listeners.set(name, listener),
    removeEventListener: (name: string) => listeners.delete(name),
  };
  const release = attachSheetDismiss(section as unknown as HTMLElement, () => top, close);
  function touch(name: string, x: number, y: number, count = 1) {
    const points = Array.from({ length: count }, (_, identifier) => ({ clientX: x, clientY: y, identifier }));
    const event = { touches: points, changedTouches: points, preventDefault: vi.fn() };
    listeners.get(name)?.(event as unknown as Event);
    return event;
  }
  return { touch, close, release, listeners, section, layout, background: () => { top = false; } };
}

describe('ownership of horizontal inbox gestures', () => {
  it('keeps list swipes but excludes horizontal scrollers and editable controls', () => {
    const row = { closest: () => null } as unknown as EventTarget;
    const owned = { closest: (selector: string) => selector.includes('[data-horizontal-scroll]') ? {} : null } as unknown as EventTarget;
    expect(allowsInboxSwipe(row)).toBe(true);
    expect(allowsInboxSwipe(owned)).toBe(false);
    expect(allowsInboxSwipe(null)).toBe(false);
  });
});

describe('Android sheet grip', () => {
  it('closes a foreground sheet on a downward drag starting at the grip', () => {
    const panel = sheet();
    expect(panel.touch('touchstart', 100, 112).preventDefault).toHaveBeenCalledOnce();
    panel.touch('touchmove', 108, 160);
    panel.touch('touchend', 108, 230);
    expect(panel.close).toHaveBeenCalledOnce();
  });
  it('leaves body scrolling, short taps, horizontal and upward gestures alone', () => {
    const panel = sheet();
    panel.touch('touchstart', 100, 180);
    panel.touch('touchend', 100, 350);
    expect(panel.close).not.toHaveBeenCalled();
    for (const [dx, dy] of [[0, 20], [100, 90], [0, -120]]) expect(dismissesSheet(dx, dy)).toBe(false);
    expect(dismissesSheet(0, Number.NaN)).toBe(false);
  });
  it('does not close a scrolled panel or an overlay that became background', () => {
    const panel = sheet();
    panel.section.scrollTop = 10;
    panel.touch('touchstart', 100, 112);
    panel.touch('touchend', 100, 240);
    panel.section.scrollTop = 0;
    panel.touch('touchstart', 100, 112);
    panel.background();
    panel.touch('touchend', 100, 240);
    expect(panel.close).not.toHaveBeenCalled();
  });
  it('cancels multi-touch and interrupted gestures and releases every listener', () => {
    const panel = sheet();
    panel.touch('touchstart', 100, 112);
    panel.touch('touchmove', 100, 160, 2);
    panel.touch('touchend', 100, 240);
    panel.touch('touchstart', 100, 112);
    panel.touch('touchcancel', 100, 160);
    panel.touch('touchend', 100, 240);
    expect(panel.close).not.toHaveBeenCalled();
    panel.release();
    expect(panel.listeners.size).toBe(0);
  });
  it('follows layout changes while the same dialog stays mounted', () => {
    const panel = sheet();
    panel.touch('touchstart', 100, 112);
    panel.layout.matches = false;
    panel.touch('touchend', 100, 240);
    panel.touch('touchstart', 100, 112);
    panel.touch('touchend', 100, 240);
    expect(panel.close).not.toHaveBeenCalled();
    panel.layout.matches = true;
    panel.touch('touchstart', 100, 112);
    panel.touch('touchend', 100, 240);
    expect(panel.close).toHaveBeenCalledOnce();
  });
});
