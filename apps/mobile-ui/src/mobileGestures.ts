const HORIZONTAL_OWNER = '[data-horizontal-scroll],input,textarea,[contenteditable],.popover';

/** A horizontal scroller or text selection owns the gesture before the inbox does. */
export function allowsInboxSwipe(target: EventTarget | null): boolean {
  const element = target as Element | null;
  return !!element && typeof element.closest === 'function' && !element.closest(HORIZONTAL_OWNER);
}

export function dismissesSheet(dx: number, dy: number): boolean {
  return Number.isFinite(dx) && Number.isFinite(dy) && dy >= 72 && dy > Math.abs(dx) * 1.5;
}

/** Bind only the visible grip, never the scrollable body or a nested overlay. */
export function attachSheetDismiss(section: HTMLElement, isTop: () => boolean, close: () => void): () => void {
  const viewport = section.ownerDocument.defaultView;
  if (!section.matches('.modal') || !section.closest('[data-platform="android"]') || !viewport) return () => {};
  const sheetLayout = viewport.matchMedia('(max-width:700px)');
  let start: { x: number; y: number; id: number } | undefined;
  const begin = (event: TouchEvent) => {
    start = undefined;
    if (!sheetLayout.matches || !isTop() || event.touches.length !== 1 || section.scrollTop > 0) return;
    const touch = event.touches[0];
    const y = touch.clientY - section.getBoundingClientRect().top;
    if (y < 0 || y > 28) return;
    start = { x: touch.clientX, y: touch.clientY, id: touch.identifier };
    event.preventDefault();
  };
  const move = (event: TouchEvent) => {
    if (!sheetLayout.matches || event.touches.length !== 1) start = undefined;
    if (start) event.preventDefault();
  };
  const end = (event: TouchEvent) => {
    const before = start;
    start = undefined;
    if (!before || !sheetLayout.matches || !isTop()) return;
    const touch = Array.from(event.changedTouches).find(item => item.identifier === before.id);
    if (!touch || !dismissesSheet(touch.clientX - before.x, touch.clientY - before.y)) return;
    event.preventDefault();
    close();
  };
  const cancel = () => { start = undefined; };
  section.addEventListener('touchstart', begin, { passive: false });
  section.addEventListener('touchmove', move, { passive: false });
  section.addEventListener('touchend', end, { passive: false });
  section.addEventListener('touchcancel', cancel);
  return () => {
    section.removeEventListener('touchstart', begin);
    section.removeEventListener('touchmove', move);
    section.removeEventListener('touchend', end);
    section.removeEventListener('touchcancel', cancel);
  };
}
