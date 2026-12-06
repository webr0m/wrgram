const OWNERS = '.chat-row-main,.bubble,.catalog-grid > button,.forum-topic-row';
const CONTROLS = 'button,a,input,textarea,select,[contenteditable],audio,video,[role="button"],[data-horizontal-scroll]';

function ownerOf(target: EventTarget | null): HTMLElement | null {
  const element = target as Element | null;
  if (!element || typeof element.closest !== 'function') return null;
  const owner = element.closest<HTMLElement>(OWNERS);
  if (!owner || owner.matches(':disabled')) return null;
  const control = element.closest(CONTROLS);
  return control && control !== owner && owner.contains(control) ? null : owner;
}

/** One delegated timer for the visible Android workspace, independent of row count. */
export function attachAndroidLongPress(root: HTMLElement): () => void {
  const win = root.ownerDocument.defaultView;
  if (!win) return () => {};
  let current: { owner: HTMLElement; id: number; x: number; y: number; fired: boolean } | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let suppressed: { owner: HTMLElement; until: number } | undefined;
  let dispatching = false;
  const clear = () => { clearTimeout(timer); timer = undefined; current = undefined; };
  const cancel = () => { clear(); if (suppressed) suppressed.until = Date.now() + 800; };
  const block = (event: Event) => { if (event.cancelable) event.preventDefault(); event.stopImmediatePropagation(); };
  const start = (event: TouchEvent) => {
    clear();
    if (suppressed?.until !== Infinity) suppressed = undefined;
    if (event.touches.length !== 1) return;
    const owner = ownerOf(event.target);
    if (!owner || !root.contains(owner)) return;
    const touch = event.touches[0];
    current = { owner, id: touch.identifier, x: touch.clientX, y: touch.clientY, fired: false };
    const before = current;
    timer = setTimeout(() => {
      if (current !== before || !before.owner.isConnected || !root.contains(before.owner)) return;
      before.fired = true;
      suppressed = { owner: before.owner, until: Infinity };
      dispatching = true;
      try { before.owner.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: before.x, clientY: before.y })); }
      finally { dispatching = false; }
    }, 500);
  };
  const move = (event: TouchEvent) => {
    if (!current) return;
    const touch = Array.from(event.touches).find(item => item.identifier === current!.id);
    if (event.touches.length !== 1 || !touch || Math.hypot(touch.clientX - current.x, touch.clientY - current.y) > 10) {
      if (current.fired) block(event);
      clear();
    } else if (current.fired) block(event);
  };
  const end = (event: TouchEvent) => {
    if (current?.fired || suppressed?.until === Infinity) block(event);
    cancel();
  };
  const context = (event: MouseEvent) => {
    if (dispatching) return;
    const owner = ownerOf(event.target);
    if (suppressed && suppressed.until >= Date.now() && owner === suppressed.owner) { block(event); return; }
    if (current && owner === current.owner) {
      clearTimeout(timer);
      current.fired = true;
      suppressed = { owner: current.owner, until: Infinity };
    }
  };
  const click = (event: MouseEvent) => {
    if (suppressed && suppressed.until >= Date.now() && ownerOf(event.target) === suppressed.owner) block(event);
  };
  const scroll = () => { clear(); };
  root.addEventListener('touchstart', start, { capture: true, passive: true });
  root.addEventListener('touchmove', move, { capture: true, passive: false });
  root.addEventListener('touchend', end, { capture: true, passive: false });
  root.addEventListener('touchcancel', cancel, true);
  root.addEventListener('contextmenu', context, true);
  root.addEventListener('click', click, true);
  root.addEventListener('scroll', scroll, true);
  win.addEventListener('blur', cancel);
  win.addEventListener('resize', cancel);
  root.ownerDocument.addEventListener('visibilitychange', cancel);
  return () => {
    clear();
    root.removeEventListener('touchstart', start, true);
    root.removeEventListener('touchmove', move, true);
    root.removeEventListener('touchend', end, true);
    root.removeEventListener('touchcancel', cancel, true);
    root.removeEventListener('contextmenu', context, true);
    root.removeEventListener('click', click, true);
    root.removeEventListener('scroll', scroll, true);
    win.removeEventListener('blur', cancel);
    win.removeEventListener('resize', cancel);
    root.ownerDocument.removeEventListener('visibilitychange', cancel);
  };
}

export interface SwipeOrigin { x: number; y: number; id: number }
type TouchPoint = Pick<Touch, 'identifier' | 'clientX' | 'clientY'>;
export function swipeOrigin(touches: ArrayLike<TouchPoint>): SwipeOrigin | undefined {
  if (touches.length !== 1) return;
  const touch = touches[0];
  return { x: touch.clientX, y: touch.clientY, id: touch.identifier };
}
export function swipeFinish(start: SwipeOrigin | undefined, touches: ArrayLike<TouchPoint>, changed: ArrayLike<TouchPoint>): TouchPoint | undefined {
  if (!start || touches.length !== 0 || changed.length !== 1) return;
  return changed[0].identifier === start.id ? changed[0] : undefined;
}
export function allowsBubbleSwipe(target: EventTarget | null): boolean {
  const element = target as Element | null;
  return !!element && typeof element.closest === 'function' && !element.closest(CONTROLS);
}
