import { expect, it, vi } from 'vitest';
import { EMPTY, type State } from './contract';
const h = vi.hoisted(() => ({ current: undefined as unknown, ref: { current: undefined as unknown } }));
vi.mock('react', () => ({
  useRef: () => h.ref, useCallback: (callback: unknown) => callback,
  useSyncExternalStore: (_subscribe: unknown, get: () => unknown) => get(),
}));
vi.mock('./bridge', () => ({ snapshot: () => h.current, subscribe: vi.fn() }));
import { useMediaState } from './media-state';
it('does not reconcile a sticker for another download but updates on own progress/account changes', () => {
  const media = { id: 7, ready: false, kind: 'sticker' as const, mime: 'application/x-tgsticker', name: '', size: 10 };
  h.ref.current = undefined;
  h.current = { ...EMPTY, selfId: 'one', mediaReady: [] };
  const first = useMediaState(media);
  h.current = { ...(h.current as State), mediaReady: [88], mediaLoading: [89] };
  expect(useMediaState(media)).toBe(first);
  h.current = { ...(h.current as State), mediaReady: [7] };
  const own = useMediaState(media); expect(own).not.toBe(first);
  h.current = { ...(h.current as State), selfId: 'two' };
  expect(useMediaState(media)).not.toBe(own);
});
