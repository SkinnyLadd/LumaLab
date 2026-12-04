import type { Command } from '../domain/commands';
import type { StudioState } from '../domain/state';

type Listener = () => void;
type Reducer = (state: StudioState, command: Command, now: number) => StudioState;

export interface StudioStore {
  getState(): StudioState;
  dispatch(command: Command): void;
  subscribe(listener: Listener): () => void;
}

export function createStore(
  initial: StudioState,
  reduce: Reducer,
  clock: () => number,
): StudioStore {
  let state = initial;
  const listeners = new Set<Listener>();

  return {
    getState: () => state,
    dispatch(command) {
      const next = reduce(state, command, clock());
      if (next === state) return;
      state = next;
      for (const listener of [...listeners]) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
