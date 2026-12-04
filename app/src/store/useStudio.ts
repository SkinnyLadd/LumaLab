import { createContext, useContext, useMemo, useSyncExternalStore } from 'react';
import type { StudioState } from '../domain/state';
import type { StudioStore } from './createStore';

// App composition provides the same store instance to React and the renderer.
export const StudioStoreContext = createContext<StudioStore | null>(null);

function createSnapshotReader<Selected>(
  store: StudioStore,
  selector: (state: StudioState) => Selected,
): () => Selected {
  // React may read a snapshot repeatedly. Cache per immutable store snapshot,
  // including when a selector creates a new value instead of returning a state field.
  const selections = new WeakMap<StudioState, { value: Selected }>();
  return () => {
    const state = store.getState();
    const cached = selections.get(state);
    if (cached) return cached.value;

    const value = selector(state);
    selections.set(state, { value });
    return value;
  };
}

export function useStudio<Selected>(selector: (state: StudioState) => Selected): Selected {
  const store = useContext(StudioStoreContext);
  if (!store) throw new Error('useStudio requires a StudioStoreContext provider.');

  const getSnapshot = useMemo(() => createSnapshotReader(store, selector), [store, selector]);
  return useSyncExternalStore(store.subscribe, getSnapshot);
}
