import { useCallback, useRef, useSyncExternalStore } from 'react';
import { snapshot, subscribe } from './bridge';
import type { Media, State } from './contract';

/** A thumbnail download must not reconcile every sticker and avatar in a long chat. */
export function useMediaState(media: Media): State {
  const ids = [media.id, media.thumbnail?.id, ...media.variants?.map(item => item.id) ?? []].filter((id): id is number => id !== undefined);
  const key = ids.join(':');
  const previous = useRef<{ values: unknown[]; state: State } | undefined>(undefined);
  const selected = useCallback(() => {
    const state = snapshot();
    const values: unknown[] = [state.selfId, state.online, state.platform, !!state.mediaReady];
    for (const id of ids) {
      const progress = state.mediaProgress?.find(item => item.id === id);
      values.push(!!state.mediaReady?.includes(id), !!state.mediaLoading?.includes(id), !!state.mediaFailed?.includes(id), progress?.downloaded, progress?.total);
    }
    const cached = previous.current;
    if (cached && values.length === cached.values.length && values.every((value, i) => Object.is(value, cached.values[i]))) return cached.state;
    previous.current = { values, state };
    return state;
    // Only the file inventory changes this selector, not freshly allocated Media objects.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return useSyncExternalStore(subscribe, selected);
}
