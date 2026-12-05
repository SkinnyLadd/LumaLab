import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHALLENGE_SETUPS } from '../domain/challenges';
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
    expect(screen.getByText('2.00×')).toBeVisible();
    fireEvent.change(intensity, { target: { value: '0.05' } });
    fireEvent.click(screen.getByRole('button', { name: 'Decrease intensity by 0.1×' }));
    expect(intensity).toHaveValue('0');
    expect(screen.getByText('0.00×')).toBeVisible();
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

  it('handles shortcuts on buttons and the shortcuts summary, leaves slider and radio keys alone, and unbinds', () => {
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

    const reset = screen.getByRole('button', { name: 'Reset view' });
    reset.focus();
    expect(fireEvent.keyDown(reset, { key: 'ArrowRight' })).toBe(false);
    expect(dispatch).toHaveBeenCalledExactlyOnceWith({
      type: 'nudgeLight',
      dAzimuthDeg: 5,
      dElevationDeg: 0,
      source: 'keyboard',
    });
    expect(slider).toHaveValue('50');
    const summary = screen.getByText('Keyboard shortcuts');
    summary.focus();
    expect(fireEvent.keyDown(summary, { key: 'ArrowLeft' })).toBe(false);
    expect(slider).toHaveValue('45');
    unmount();
    fireEvent.keyDown(document.body, { key: 'ArrowRight' });
    expect(dispatch).toHaveBeenCalledTimes(2);
  });

  it('debounces the polite status until 500 ms after the last change', () => {
    const { container } = render(<App />);
    const status = container.querySelector('[aria-live="polite"]');
    expect(status).toHaveAttribute('aria-atomic', 'true');
    expect(status).toHaveTextContent(
      'Selection None. Azimuth 45°, elevation 45°, intensity 1.00×.',
    );
    fireEvent.click(screen.getByRole('radio', { name: 'Cube' }));
    const azimuth = screen.getByRole('slider', { name: 'Azimuth' });
    fireEvent.change(azimuth, { target: { value: '90' } });
    act(() => vi.advanceTimersByTime(400));
    fireEvent.change(azimuth, { target: { value: '100' } });
    act(() => vi.advanceTimersByTime(499));
    expect(status).toHaveTextContent(
      'Selection None. Azimuth 45°, elevation 45°, intensity 1.00×.',
    );
    act(() => vi.advanceTimersByTime(1));
    expect(status).toHaveTextContent(
      'Selection Cube. Azimuth 100°, elevation 45°, intensity 1.00×.',
    );
  });

  it('rounds displayed light values and accessible slider text while retaining raw state values', () => {
    const createStore = vi.spyOn(studioStore, 'createStore');
    const { container } = render(<App />);
    const store = createStore.mock.results[0]?.value as studioStore.StudioStore | undefined;
    if (!store) throw new Error('Expected the studio store');
    act(() => {
      store.dispatch({ type: 'playSweep' });
      store.dispatch({
        type: 'setLightDirection',
        azimuthDeg: 71.625,
        elevationDeg: 29.6,
        source: 'sweep',
      });
      store.dispatch({ type: 'setIntensity', intensity: 1.236, source: 'ui' });
    });
    expect(store.getState().light).toMatchObject({
      azimuthDeg: 71.625,
      elevationDeg: 29.6,
      intensity: 1.236,
    });
    expect(screen.getByText('72°')).toBeVisible();
    expect(screen.getByText('30°')).toBeVisible();
    expect(screen.getByText('1.24×')).toBeVisible();
    expect(screen.getByRole('slider', { name: 'Azimuth' })).toHaveAttribute(
      'aria-valuetext',
      '72 degrees',
    );
    expect(screen.getByRole('slider', { name: 'Elevation' })).toHaveAttribute(
      'aria-valuetext',
      '30 degrees',
    );
    expect(screen.getByRole('slider', { name: 'Intensity' })).toHaveAttribute(
      'aria-valuetext',
      '1.24 times',
    );
    act(() => vi.advanceTimersByTime(500));
    expect(container.querySelector('.studio-status')).toHaveTextContent(
      'Azimuth 72°, elevation 30°, intensity 1.24×.',
    );
  });

  it('switches modes, offers two challenges, announces checks, and clears feedback on edits', () => {
    render(<App />);
    expect(screen.getByRole('radio', { name: 'Explore' })).toBeChecked();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Challenges' }));
    const picker = screen.getByRole('combobox', { name: 'Challenge' });
    expect(picker).toHaveValue('shadowTarget');
    expect(
      within(picker)
        .getAllByRole('option')
        .map(({ textContent }) => textContent),
    ).toEqual(['Shadow target', 'Match the reference light']);
    expect(screen.getByText(/ring on the ground/)).toBeVisible();
    expect(screen.queryByRole('radio', { name: 'Reference' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Play sweep' })).not.toBeInTheDocument();
    fireEvent.change(picker, { target: { value: 'matchLight' } });
    const panel = within(screen.getByRole('region', { name: 'Match the reference light' }));
    const result = panel.getByRole('status');
    expect(result).toHaveAttribute('aria-live', 'polite');
    fireEvent.click(panel.getByRole('button', { name: 'Check' }));
    expect(result).toHaveTextContent(/Failed.*Decrease azimuth/);

    fireEvent.change(screen.getByRole('slider', { name: 'Azimuth' }), { target: { value: '300' } });
    expect(result).toBeEmptyDOMElement();
    fireEvent.change(screen.getByRole('slider', { name: 'Elevation' }), {
      target: { value: '30' },
    });
    fireEvent.change(screen.getByRole('slider', { name: 'Intensity' }), {
      target: { value: '1.4' },
    });
    fireEvent.click(panel.getByRole('button', { name: 'Check' }));
    expect(result).toHaveTextContent(/Passed.*within the reference limits/);

    fireEvent.click(screen.getByRole('radio', { name: 'Explore' }));
    expect(picker).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play sweep' })).toBeVisible();
    expect(screen.getByRole('slider', { name: 'Azimuth' })).toHaveValue('300');
  });

  it('shows the reference to the renderer while locking light edits and preserving the current attempt', () => {
    const createStore = vi.spyOn(studioStore, 'createStore');
    render(<App />);
    act(() => vi.advanceTimersByTime(0));
    const store = createStore.mock.results[0]?.value as studioStore.StudioStore | undefined;
    if (!store) throw new Error('Expected the studio store');
    fireEvent.click(screen.getByRole('radio', { name: 'Challenges' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Challenge' }), {
      target: { value: 'matchLight' },
    });
    const azimuth = screen.getByRole('slider', { name: 'Azimuth' });
    fireEvent.change(azimuth, { target: { value: '62' } });
    const currentLight = store.getState().light;
    fireEvent.click(screen.getByRole('radio', { name: 'Reference' }));
    expect(mockRenderer.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ light: CHALLENGE_SETUPS.matchLight.reference.light }),
    );
    expect(azimuth).toBeDisabled();
    expect(azimuth).toHaveValue('62');
    const plus = screen.getByRole('button', { name: 'Increase azimuth by 1°' });
    expect(plus).toBeDisabled();
    expect(
      screen.getByText('Showing the reference. Switch back to Current to edit.'),
    ).toBeVisible();
    const check = screen.getByRole('button', { name: 'Check' });
    check.focus();
    fireEvent.keyDown(check, { key: 'ArrowRight' });
    expect(store.getState().light).toBe(currentLight);
    fireEvent.click(check);
    expect(store.getState().challengeResult?.passed).toBe(false);
    fireEvent.click(screen.getByRole('radio', { name: 'Current' }));
    expect(azimuth).toBeEnabled();
    expect(plus).toBeEnabled();
    expect(mockRenderer.update).toHaveBeenLastCalledWith(store.getState());
  });

  it('separates restoring the camera from restarting the challenge', () => {
    const createStore = vi.spyOn(studioStore, 'createStore');
    render(<App />);
    const store = createStore.mock.results[0]?.value as studioStore.StudioStore | undefined;
    if (!store) throw new Error('Expected the studio store');
    fireEvent.click(screen.getByRole('radio', { name: 'Challenges' }));
    fireEvent.change(screen.getByRole('slider', { name: 'Azimuth' }), { target: { value: '200' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    const attempt = store.getState();
    fireEvent.click(screen.getByRole('button', { name: 'Reset view' }));
    expect(store.getState()).toEqual({ ...attempt, viewResetToken: 1 });
    fireEvent.click(screen.getByRole('button', { name: 'Reset challenge' }));
    expect(store.getState()).toEqual({
      ...attempt,
      ...CHALLENGE_SETUPS.shadowTarget.start,
      viewResetToken: 1,
      challengeResult: null,
    });
  });

  it('starts only from Play, pauses at the latest displayed control value, and reflects a manual stop', () => {
    const createStore = vi.spyOn(studioStore, 'createStore');
    render(<App />);
    act(() => vi.advanceTimersByTime(0));
    const store = createStore.mock.results[0]?.value as studioStore.StudioStore | undefined;
    if (!store) throw new Error('Expected the studio store');
    const dispatch = vi.spyOn(store, 'dispatch');
    const callbacks = mockRenderer.mount.mock.lastCall?.[1];
    expect(store.getState().sweep.playing).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Play sweep' }));
    act(() => callbacks?.onSweepTick(59.25));
    fireEvent.click(screen.getByRole('button', { name: 'Pause sweep' }));
    expect(dispatch).toHaveBeenLastCalledWith({ type: 'pauseSweep', azimuthDeg: 59.25 });
    fireEvent.click(screen.getByRole('button', { name: 'Play sweep' }));
    fireEvent.change(screen.getByRole('slider', { name: 'Elevation' }), {
      target: { value: '50' },
    });
    expect(screen.getByRole('button', { name: 'Play sweep' })).toBeVisible();
    expect(store.getState().sweep.playing).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Play sweep' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Challenges' }));
    expect(screen.queryByRole('button', { name: /sweep/ })).not.toBeInTheDocument();
    expect(store.getState().sweep.playing).toBe(false);
  });
});
