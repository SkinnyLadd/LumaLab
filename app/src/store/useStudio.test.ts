import { act, renderHook } from '@testing-library/react';
import { createElement } from 'react';
import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';
import { INITIAL_STUDIO_STATE } from '../domain/defaults';
import { reduce } from '../domain/reducer';
import type { StudioState } from '../domain/state';
import { createStore } from './createStore';
import { StudioStoreContext, useStudio } from './useStudio';

it('keeps the selected reference and skips a render when only another slice changes', () => {
  const store = createStore(INITIAL_STUDIO_STATE, reduce, () => 1_250);
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(StudioStoreContext.Provider, { value: store }, children);
  const selector = (state: StudioState) => state.light;
  const render = vi.fn(() => useStudio(selector));
  const { result } = renderHook(render, { wrapper });
  const initialLight = result.current;
  const initialRenders = render.mock.calls.length;

  act(() => store.dispatch({ type: 'resetView' }));
  expect(store.getState().viewResetToken).toBe(1);
  expect(result.current).toBe(initialLight);
  expect(render).toHaveBeenCalledTimes(initialRenders);

  act(() => store.dispatch({ type: 'setIntensity', intensity: 1.6, source: 'ui' }));
  expect(result.current).toBe(store.getState().light);
  expect(result.current).not.toBe(initialLight);
  expect(result.current.intensity).toBe(1.6);
});

it('updates the selection when the caller switches to another selector', () => {
  const store = createStore(INITIAL_STUDIO_STATE, reduce, () => 1_250);
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(StudioStoreContext.Provider, { value: store }, children);
  const { result, rerender } = renderHook(
    ({ objectId }: { objectId: 'sphere' | 'cube' }) =>
      useStudio((state) => state.surfaces[objectId]),
    { wrapper, initialProps: { objectId: 'sphere' } },
  );

  expect(result.current).toBe(store.getState().surfaces.sphere);
  rerender({ objectId: 'cube' });
  expect(result.current).toBe(store.getState().surfaces.cube);
});

it('reuses an object-valued selection across reads of the same store snapshot', () => {
  const store = createStore(INITIAL_STUDIO_STATE, reduce, () => 1_250);
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(StudioStoreContext.Provider, { value: store }, children);
  const selector = (state: StudioState) => ({ intensity: state.light.intensity });
  const { result, rerender } = renderHook(() => useStudio(selector), { wrapper });
  const initial = result.current;

  rerender();
  expect(result.current).toBe(initial);

  act(() => store.dispatch({ type: 'setIntensity', intensity: 1.6, source: 'ui' }));
  expect(result.current).toEqual({ intensity: 1.6 });
});
