import { expect, it, vi } from 'vitest';
import { INITIAL_STUDIO_STATE } from '../domain/defaults';
import { reduce } from '../domain/reducer';
import { createStore } from './createStore';

it('uses the injected clock and publishes the updated snapshot before notifying subscribers', () => {
  const clock = vi.fn(() => 1_250);
  const reducer = vi.fn(reduce);
  const store = createStore(INITIAL_STUDIO_STATE, reducer, clock);
  const listener = vi.fn(store.getState);
  const unsubscribe = store.subscribe(listener);

  expect(store.getState()).toBe(INITIAL_STUDIO_STATE);
  store.dispatch({ type: 'playSweep' });

  expect(clock).toHaveBeenCalledOnce();
  expect(reducer).toHaveBeenCalledWith(INITIAL_STUDIO_STATE, { type: 'playSweep' }, 1_250);
  expect(listener).toHaveBeenCalledOnce();
  expect(listener).toHaveReturnedWith(store.getState());
  expect(store.getState().sweep.startedAt).toBe(1_250);

  unsubscribe();
  store.dispatch({ type: 'resetView' });
  expect(store.getState().viewResetToken).toBe(1);
  expect(listener).toHaveBeenCalledOnce();
});

it('keeps the current snapshot and skips notifications after a no-op', () => {
  const store = createStore(INITIAL_STUDIO_STATE, reduce, () => 0);
  const listener = vi.fn();
  store.subscribe(listener);

  store.dispatch({ type: 'resetChallenge' });
  expect(store.getState()).toBe(INITIAL_STUDIO_STATE);
  expect(listener).not.toHaveBeenCalled();
});
