import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { INITIAL_STUDIO_STATE } from '../domain/defaults';
import { lightPosition } from '../domain/geometry';
import { reduce } from '../domain/reducer';
import { createStore } from '../store/createStore';
import { StudioStoreContext } from '../store/useStudio';
import { LightingPlot } from './LightingPlot';

afterEach(cleanup);

function renderPlot(yaw = 0) {
  const store = createStore(INITIAL_STUDIO_STATE, reduce, () => 0);
  const dispatch = vi.spyOn(store, 'dispatch');
  render(
    <StudioStoreContext.Provider value={store}>
      <LightingPlot yaw={yaw} store={store} />
    </StudioStoreContext.Provider>,
  );
  const plot = screen.getByRole('slider', { name: 'Lamp direction' });
  const capture = vi.fn();
  Object.defineProperty(plot, 'setPointerCapture', { value: capture });
  vi.spyOn(plot, 'getBoundingClientRect').mockReturnValue(new DOMRect(120, 200, 200, 200));
  return { store, plot, dispatch, capture };
}

it.each([90, -90, 180, 359])('maps a pointer back to world coordinates at camera yaw %i', (yaw) => {
  const { plot, store } = renderPlot(yaw);
  expect(plot.querySelector('g')).toHaveAttribute('transform', `rotate(${yaw} 100 100)`);
  expect(store.getState().light.azimuthDeg).toBe(45);
  fireEvent.pointerDown(plot, { button: 0, pointerId: 1, clientX: 305, clientY: 300 });
  expect(store.getState().light.azimuthDeg).toBe((yaw + 450) % 360);
  fireEvent.keyDown(plot, { key: 'ArrowRight' });
  expect(store.getState().light.azimuthDeg).toBe((yaw + 455) % 360);
});

it('exposes the current direction and supports arrows, pages, and both endpoints', () => {
  const { plot, dispatch } = renderPlot();
  expect(plot).toHaveAttribute('aria-valuemin', '0');
  expect(plot).toHaveAttribute('aria-valuemax', '359');
  expect(plot).toHaveAttribute('aria-valuetext', '45 degrees');

  for (const [key, delta, value] of [
    ['ArrowRight', 5, 50],
    ['ArrowUp', 5, 55],
    ['ArrowLeft', -5, 50],
    ['ArrowDown', -5, 45],
    ['PageUp', 15, 60],
    ['PageDown', -15, 45],
  ] as const) {
    expect(fireEvent.keyDown(plot, { key })).toBe(false);
    expect(dispatch).toHaveBeenLastCalledWith({
      type: 'nudgeLight',
      dAzimuthDeg: delta,
      dElevationDeg: 0,
      source: 'ui',
    });
    expect(plot).toHaveAttribute('aria-valuenow', String(value));
  }

  fireEvent.keyDown(plot, { key: 'End' });
  expect(plot).toHaveAttribute('aria-valuenow', '359');
  fireEvent.keyDown(plot, { key: 'ArrowUp' });
  expect(plot).toHaveAttribute('aria-valuenow', '4');
  fireEvent.keyDown(plot, { key: 'Home' });
  expect(plot).toHaveAttribute('aria-valuetext', '0 degrees');
  expect(dispatch).toHaveBeenLastCalledWith({
    type: 'setLightDirection',
    azimuthDeg: 0,
    elevationDeg: 45,
    source: 'ui',
  });
});

it.each(['mouse', 'touch', 'pen'])(
  'maps a captured %s drag to the renderer orbit',
  (pointerType) => {
    const { plot, store, capture, dispatch } = renderPlot();
    const pointer = { pointerId: 7, pointerType };
    const frontRight = plot.querySelector('.plot-lamp');
    expect(Number(frontRight?.getAttribute('cx'))).toBeGreaterThan(100);
    expect(Number(frontRight?.getAttribute('cy'))).toBeGreaterThan(100);
    fireEvent.pointerDown(plot, { ...pointer, button: 0, clientX: 305, clientY: 300 });
    expect(capture).toHaveBeenCalledExactlyOnceWith(7);

    function expectDirection(x: number, z: number, degrees: number) {
      expect(store.getState().light.azimuthDeg).toBe(degrees);
      expect(plot).toHaveAttribute('aria-valuenow', String(degrees));
      const projected = lightPosition(store.getState().light);
      const radius = Math.hypot(projected.x, projected.z);
      const distance = Math.hypot(x, z);
      expect(projected.x / radius).toBeCloseTo(x / distance, 2);
      expect(projected.z / radius).toBeCloseTo(z / distance, 2);
      expect(Number(frontRight?.getAttribute('cx'))).toBeCloseTo(100 + (83 * projected.x) / radius);
      expect(Number(frontRight?.getAttribute('cy'))).toBeCloseTo(100 + (83 * projected.z) / radius);
    }

    expectDirection(85, 0, 90);
    fireEvent.pointerMove(plot, { ...pointer, clientX: 220, clientY: 215 });
    expectDirection(0, -85, 180);
    fireEvent.pointerMove(plot, { ...pointer, clientX: 100, clientY: 300 });
    expectDirection(-120, 0, 270);
    // Move across the front seam, from one degree left of Front to Front itself.
    fireEvent.pointerMove(plot, { ...pointer, clientX: 218, clientY: 400 });
    expectDirection(-2, 100, 359);
    fireEvent.pointerMove(plot, { ...pointer, clientX: 220, clientY: 400 });
    expectDirection(0, 100, 0);
    expect(dispatch).toHaveBeenLastCalledWith({
      type: 'setLightDirection',
      azimuthDeg: 0,
      elevationDeg: 45,
      source: 'ui',
    });
    fireEvent.lostPointerCapture(plot, pointer);
    fireEvent.pointerMove(plot, { ...pointer, clientX: 300, clientY: 300 });
    expectDirection(0, 100, 0);
  },
);

it('ignores keys and pointer input while the reference is displayed', () => {
  const { store, plot, dispatch, capture } = renderPlot();
  act(() => {
    store.dispatch({ type: 'setMode', mode: 'challenge', challengeId: 'matchLight' });
    store.dispatch({ type: 'setReferencePreview', on: true });
  });
  dispatch.mockClear();
  expect(plot).toHaveAttribute('aria-disabled', 'true');
  expect(plot).toHaveAttribute('tabindex', '-1');
  fireEvent.keyDown(plot, { key: 'End' });
  fireEvent.pointerDown(plot, { pointerId: 3, button: 0, clientX: 220, clientY: 390 });
  fireEvent.pointerMove(plot, { pointerId: 3, clientX: 300, clientY: 390 });
  expect(capture).not.toHaveBeenCalled();
  expect(dispatch).not.toHaveBeenCalled();
  expect(plot).toHaveAttribute('aria-valuenow', '45');
});
