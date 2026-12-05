import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INITIAL_STUDIO_STATE } from '../domain/defaults';
import type { StudioRenderer } from '../graphics/StudioRenderer';
import * as studioStore from '../store/createStore';
import { App } from './App';

const mockRenderer = vi.hoisted(() => ({
  mount: vi.fn<(...args: ConstructorParameters<typeof StudioRenderer>) => void>(),
  update: vi.fn(),
  dispose: vi.fn(),
}));

vi.mock('../graphics/StudioRenderer', () => ({
  StudioRenderer: class {
    update = mockRenderer.update;
    dispose = mockRenderer.dispose;

    constructor(...args: ConstructorParameters<typeof StudioRenderer>) {
      mockRenderer.mount(...args);
    }
  },
}));

describe('App studio composition', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('mounts on the canvas, wires picks and sweep ticks to the store, and unsubscribes on unmount', () => {
    const createStore = vi.spyOn(studioStore, 'createStore');
    const { unmount } = render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: 'LumaLab' })).toBeInTheDocument();
    expect(screen.getByText('Preparing studio…')).toBeVisible();
    expect(mockRenderer.mount).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(0));
    expect(screen.queryByText('Preparing studio…')).not.toBeInTheDocument();
    const store = createStore.mock.results[0]?.value as studioStore.StudioStore | undefined;
    const [canvas, callbacks] = mockRenderer.mount.mock.lastCall ?? [];
    expect(canvas).toBe(screen.getByRole('img', { name: /sphere, a cube, and a torus knot/ }));
    expect(mockRenderer.update).toHaveBeenCalledExactlyOnceWith(INITIAL_STUDIO_STATE);
    if (!store || !callbacks) throw new Error('Expected the studio to mount');

    act(() => callbacks.onPick('cube'));
    expect(mockRenderer.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ selectedObjectId: 'cube' }),
    );
    act(() => {
      store.dispatch({ type: 'playSweep' });
      callbacks.onSweepTick(90);
    });
    expect(store.getState().sweep.playing).toBe(true);
    expect(mockRenderer.update).toHaveBeenLastCalledWith(
      expect.objectContaining({
        light: { ...INITIAL_STUDIO_STATE.light, azimuthDeg: 90 },
      }),
    );

    unmount();
    expect(mockRenderer.dispose).toHaveBeenCalledTimes(1);
    const updates = mockRenderer.update.mock.calls.length;
    store.dispatch({ type: 'resetView' });
    expect(mockRenderer.update).toHaveBeenCalledTimes(updates);
  });

  it('shows the renderer error as a readable alert', () => {
    render(<App />);
    act(() => vi.advanceTimersByTime(0));
    const callbacks = mockRenderer.mount.mock.lastCall?.[1];
    act(() =>
      callbacks?.onError({ code: 'context-lost', message: 'Reload to reopen the studio.' }),
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Reload to reopen the studio.');
    expect(screen.getByLabelText(/3D studio with a sphere/)).not.toBeVisible();
  });

  it('keeps a WebGL error reported during construction visible', () => {
    mockRenderer.mount.mockImplementationOnce((_canvas, callbacks) => {
      callbacks.onError({ code: 'webgl2-unavailable', message: 'LumaLab needs WebGL2.' });
    });

    render(<App />);
    act(() => vi.advanceTimersByTime(0));
    expect(screen.getByRole('alert')).toHaveTextContent('LumaLab needs WebGL2.');
    expect(screen.queryByText('Preparing studio…')).not.toBeInTheDocument();
  });

  it('keeps the radio group, viewport caption, and renderer pick in sync', () => {
    render(<App />);
    act(() => vi.advanceTimersByTime(0));
    const group = within(screen.getByRole('group', { name: 'Object selection' }));
    const caption = within(screen.getByRole('figure'));
    const callbacks = mockRenderer.mount.mock.lastCall?.[1];
    if (!callbacks) throw new Error('Expected the studio to mount');

    expect(group.getByRole('radio', { name: 'None' })).toBeChecked();
    expect(caption.getByText('None')).toBeVisible();
    fireEvent.click(group.getByRole('radio', { name: 'Cube' }));
    expect(mockRenderer.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ selectedObjectId: 'cube' }),
    );
    expect(caption.getByText('Cube')).toBeVisible();

    act(() => callbacks.onPick('torusKnot'));
    expect(group.getByRole('radio', { name: 'Torus knot' })).toBeChecked();
    expect(caption.getByText('Torus knot')).toBeVisible();
    act(() => callbacks.onPick(null));
    expect(group.getByRole('radio', { name: 'None' })).toBeChecked();
    expect(caption.getByText('None')).toBeVisible();
  });

  it('dispatches slider values and reflects the store’s azimuth wrap and elevation and intensity clamps', () => {
    const createStore = vi.spyOn(studioStore, 'createStore');
    render(<App />);
    const store = createStore.mock.results[0]?.value as studioStore.StudioStore | undefined;
    if (!store) throw new Error('Expected the studio store');
    const dispatch = vi.spyOn(store, 'dispatch');
    const azimuth = screen.getByRole('slider', { name: 'Azimuth' });
    const elevation = screen.getByRole('slider', { name: 'Elevation' });
    const intensity = screen.getByRole('slider', { name: 'Intensity' });

    fireEvent.change(azimuth, { target: { value: '359' } });
    expect(dispatch).toHaveBeenLastCalledWith({
      type: 'setLightDirection',
      azimuthDeg: 359,
      elevationDeg: 45,
      source: 'ui',
    });
    expect(azimuth).toHaveValue('359');
    expect(screen.getByText('359°')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Increase azimuth by 1°' }));
    expect(dispatch).toHaveBeenLastCalledWith({
      type: 'nudgeLight',
      dAzimuthDeg: 1,
      dElevationDeg: 0,
      source: 'ui',
    });
    expect(store.getState().light.azimuthDeg).toBe(0);
    expect(azimuth).toHaveValue('0');
    expect(screen.getByText('0°')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Decrease azimuth by 1°' }));
    expect(azimuth).toHaveValue('359');

    fireEvent.change(elevation, { target: { value: '79' } });
    expect(dispatch).toHaveBeenLastCalledWith({
      type: 'setLightDirection',
      azimuthDeg: 359,
      elevationDeg: 79,
      source: 'ui',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Increase elevation by 5°' }));
    expect(dispatch).toHaveBeenLastCalledWith({
      type: 'nudgeLight',
      dAzimuthDeg: 0,
      dElevationDeg: 5,
      source: 'ui',
    });
    expect(store.getState().light.elevationDeg).toBe(80);
    expect(elevation).toHaveValue('80');
    expect(screen.getByText('80°')).toBeVisible();
    fireEvent.change(elevation, { target: { value: '11' } });
    fireEvent.click(screen.getByRole('button', { name: 'Decrease elevation by 5°' }));
    expect(elevation).toHaveValue('10');
    expect(screen.getByText('10°')).toBeVisible();

    expect(intensity).toHaveAttribute('step', '0.05');
    fireEvent.change(intensity, { target: { value: '1.95' } });
    expect(dispatch).toHaveBeenLastCalledWith({
      type: 'setIntensity',
      intensity: 1.95,
      source: 'ui',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Increase intensity by 0.1×' }));
    expect(dispatch).toHaveBeenLastCalledWith({
      type: 'setIntensity',
      intensity: 2.05,
      source: 'ui',
    });
    expect(store.getState().light.intensity).toBe(2);
    expect(intensity).toHaveValue('2');
    expect(screen.getByText('2×')).toBeVisible();
    fireEvent.change(intensity, { target: { value: '0.05' } });
    fireEvent.click(screen.getByRole('button', { name: 'Decrease intensity by 0.1×' }));
    expect(intensity).toHaveValue('0');
    expect(screen.getByText('0×')).toBeVisible();
  });

  it('resets the camera token and keeps all light values', () => {
    const createStore = vi.spyOn(studioStore, 'createStore');
    render(<App />);
    const store = createStore.mock.results[0]?.value as studioStore.StudioStore | undefined;
    if (!store) throw new Error('Expected the studio store');
    const dispatch = vi.spyOn(store, 'dispatch');
    fireEvent.change(screen.getByRole('slider', { name: 'Azimuth' }), { target: { value: '90' } });
    fireEvent.change(screen.getByRole('slider', { name: 'Elevation' }), {
      target: { value: '35' },
    });
    fireEvent.change(screen.getByRole('slider', { name: 'Intensity' }), {
      target: { value: '1.25' },
    });
    const light = store.getState().light;

    fireEvent.click(screen.getByRole('button', { name: 'Reset view' }));
    expect(dispatch).toHaveBeenLastCalledWith({ type: 'resetView' });
    expect(store.getState().viewResetToken).toBe(1);
    expect(store.getState().light).toBe(light);
    expect(screen.getByText('90°')).toBeVisible();
    expect(screen.getByText('35°')).toBeVisible();
    expect(screen.getByText('1.25×')).toBeVisible();
  });

  it('dispatches a global shortcut once, leaves focused controls alone, and removes the listener', () => {
    const createStore = vi.spyOn(studioStore, 'createStore');
    const { unmount } = render(<App />, { reactStrictMode: true });
    const store = createStore.mock.results[0]?.value as studioStore.StudioStore | undefined;
    if (!store) throw new Error('Expected the studio store');
    const dispatch = vi.spyOn(store, 'dispatch');
    const slider = screen.getByRole('slider', { name: 'Azimuth' });
    const radio = screen.getByRole('radio', { name: 'None' });

    slider.focus();
    expect(fireEvent.keyDown(slider, { key: 'ArrowRight' })).toBe(true);
    radio.focus();
    expect(fireEvent.keyDown(radio, { key: 'ArrowLeft' })).toBe(true);
    radio.blur();
    expect(fireEvent.keyDown(document.body, { key: 'ArrowRight', shiftKey: true })).toBe(true);
    expect(dispatch).not.toHaveBeenCalled();

    expect(fireEvent.keyDown(document.body, { key: 'ArrowRight' })).toBe(false);
    expect(dispatch).toHaveBeenCalledExactlyOnceWith({
      type: 'nudgeLight',
      dAzimuthDeg: 5,
      dElevationDeg: 0,
      source: 'keyboard',
    });
    expect(slider).toHaveValue('50');
    unmount();
    fireEvent.keyDown(document.body, { key: 'ArrowRight' });
    expect(dispatch).toHaveBeenCalledTimes(1);
  });

  it('debounces the polite status until 500 ms after the last change', () => {
    const { container } = render(<App />);
    const status = container.querySelector('[aria-live="polite"]');
    expect(status).toHaveAttribute('aria-atomic', 'true');
    expect(status).toHaveTextContent('Selection None. Azimuth 45°, elevation 45°, intensity 1×.');
    fireEvent.click(screen.getByRole('radio', { name: 'Cube' }));
    const azimuth = screen.getByRole('slider', { name: 'Azimuth' });
    fireEvent.change(azimuth, { target: { value: '90' } });
    act(() => vi.advanceTimersByTime(400));
    fireEvent.change(azimuth, { target: { value: '100' } });
    act(() => vi.advanceTimersByTime(499));
    expect(status).toHaveTextContent('Selection None. Azimuth 45°, elevation 45°, intensity 1×.');
    act(() => vi.advanceTimersByTime(1));
    expect(status).toHaveTextContent('Selection Cube. Azimuth 100°, elevation 45°, intensity 1×.');
  });
});
