type Watch = { intersecting: boolean; update(visible: boolean, moving: boolean): void };
const watches = new Map<Element, Watch>();
let observer: IntersectionObserver | undefined;
let motion: MediaQueryList | undefined;
let installed = false;

function notify(watch: Watch) {
  const visible = watch.intersecting && !document.hidden;
  watch.update(visible, visible && !motion?.matches);
}
function refresh() { for (const watch of watches.values()) notify(watch); }

/** Exact viewport visibility, not a preload margin. One observer/listener per document. */
export function observeAnimation(node: Element, update: Watch['update']) {
  if (!installed) {
    installed = true;
    motion = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : undefined;
    document.addEventListener('visibilitychange', refresh);
    motion?.addEventListener('change', refresh);
    if (typeof IntersectionObserver !== 'undefined') observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const watch = watches.get(entry.target);
        if (watch) { watch.intersecting = entry.isIntersecting; notify(watch); }
      }
    });
  }
  const watch: Watch = { intersecting: !observer, update };
  watches.set(node, watch); observer?.observe(node); notify(watch);
  return () => {
    observer?.unobserve(node); watches.delete(node);
    if (!watches.size) {
      observer?.disconnect(); observer = undefined;
      document.removeEventListener('visibilitychange', refresh);
      motion?.removeEventListener('change', refresh); motion = undefined; installed = false;
    }
  };
}
