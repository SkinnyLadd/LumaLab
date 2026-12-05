import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHALLENGE_SETUPS } from '../domain/challenges';
import { INITIAL_STUDIO_STATE } from '../domain/defaults';
import type { StudioRenderer } from '../graphics/StudioRenderer';
import * as studioStore from '../store/createStore';
import { PROFILE_KEY, serializeProfile } from '../tutor/profile';
import { ONBOARDING_KEY } from '../ui/Onboarding';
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
    window.localStorage.clear();
    window.localStorage.setItem(ONBOARDING_KEY, 'dismissed');
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('mounts on the canvas, wires picks and sweep ticks to the store, and unsubscribes on unmount', () => {
    const createStore = vi.spyOn(studioStore, 'createStore');
    const { unmount } = render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: 'LumaLab.' })).toBeInTheDocument();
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

  it('dispatches fader values and reflects the store’s elevation and intensity clamps', () => {
    const createStore = vi.spyOn(studioStore, 'createStore');
    render(<App />);
    const store = createStore.mock.results[0]?.value as studioStore.StudioStore | undefined;
    if (!store) throw new Error('Expected the studio store');
    const dispatch = vi.spyOn(store, 'dispatch');
    const elevation = screen.getByRole('slider', { name: 'Height' });
    const intensity = screen.getByRole('slider', { name: 'Brightness' });

    expect(elevation).toHaveAttribute('aria-orientation', 'vertical');
    expect(intensity).toHaveAttribute('aria-orientation', 'vertical');
    fireEvent.change(elevation, { target: { value: '79' } });
    expect(dispatch).toHaveBeenLastCalledWith({
      type: 'setLightDirection',
      azimuthDeg: 45,
      elevationDeg: 79,
      source: 'ui',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Increase height by 5°' }));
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
    fireEvent.click(screen.getByRole('button', { name: 'Decrease height by 5°' }));
    expect(elevation).toHaveValue('10');
    expect(screen.getByText('10°')).toBeVisible();

    expect(intensity).toHaveAttribute('step', '0.05');
    fireEvent.change(intensity, { target: { value: '1.95' } });
    expect(dispatch).toHaveBeenLastCalledWith({
      type: 'setIntensity',
      intensity: 1.95,
      source: 'ui',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Increase brightness by 0.1×' }));
    expect(dispatch).toHaveBeenLastCalledWith({
      type: 'setIntensity',
      intensity: 2.05,
      source: 'ui',
    });
    expect(store.getState().light.intensity).toBe(2);
    expect(intensity).toHaveValue('2');
    expect(screen.getByText('2.00×')).toBeVisible();
    fireEvent.change(intensity, { target: { value: '0.05' } });
    fireEvent.click(screen.getByRole('button', { name: 'Decrease brightness by 0.1×' }));
    expect(intensity).toHaveValue('0');
    expect(screen.getByText('0.00×')).toBeVisible();
  });

  it('resets the camera token and keeps all light values', () => {
    const createStore = vi.spyOn(studioStore, 'createStore');
    render(<App />);
    const store = createStore.mock.results[0]?.value as studioStore.StudioStore | undefined;
    if (!store) throw new Error('Expected the studio store');
    const dispatch = vi.spyOn(store, 'dispatch');
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Lamp direction' }), { key: 'Home' });
    fireEvent.change(screen.getByRole('slider', { name: 'Height' }), {
      target: { value: '35' },
    });
    fireEvent.change(screen.getByRole('slider', { name: 'Brightness' }), {
      target: { value: '1.25' },
    });
    const light = store.getState().light;

    fireEvent.click(screen.getByRole('button', { name: 'Reset view' }));
    expect(dispatch).toHaveBeenLastCalledWith({ type: 'resetView' });
    expect(store.getState().viewResetToken).toBe(1);
    expect(store.getState().light).toBe(light);
    expect(screen.getByText('0°')).toBeVisible();
    expect(screen.getByText('35°')).toBeVisible();
    expect(screen.getByText('1.25×')).toBeVisible();
  });

  it('keeps keys with focused controls, handles shortcuts on buttons, and unbinds', () => {
    const createStore = vi.spyOn(studioStore, 'createStore');
    const { unmount } = render(<App />, { reactStrictMode: true });
    const store = createStore.mock.results[0]?.value as studioStore.StudioStore | undefined;
    if (!store) throw new Error('Expected the studio store');
    const dispatch = vi.spyOn(store, 'dispatch');
    const slider = screen.getByRole('slider', { name: 'Height' });
    const plot = screen.getByRole('slider', { name: 'Lamp direction' });
    const radio = screen.getByRole('radio', { name: 'None' });

    slider.focus();
    expect(fireEvent.keyDown(slider, { key: 'ArrowRight' })).toBe(true);
    radio.focus();
    expect(fireEvent.keyDown(radio, { key: 'ArrowLeft' })).toBe(true);
    radio.blur();
    expect(fireEvent.keyDown(document.body, { key: 'ArrowRight', shiftKey: true })).toBe(true);
    expect(dispatch).not.toHaveBeenCalled();

    plot.focus();
    expect(fireEvent.keyDown(plot, { key: 'ArrowUp' })).toBe(false);
    expect(dispatch).toHaveBeenCalledExactlyOnceWith({
      type: 'nudgeLight',
      dAzimuthDeg: 5,
      dElevationDeg: 0,
      source: 'ui',
    });
    expect(plot).toHaveAttribute('aria-valuenow', '50');
    fireEvent.keyDown(plot, { key: '+' });
    expect(dispatch).toHaveBeenCalledTimes(1);
    dispatch.mockClear();

    const reset = screen.getByRole('button', { name: 'Reset view' });
    reset.focus();
    expect(fireEvent.keyDown(reset, { key: 'ArrowRight' })).toBe(false);
    expect(dispatch).toHaveBeenCalledExactlyOnceWith({
      type: 'nudgeLight',
      dAzimuthDeg: 5,
      dElevationDeg: 0,
      source: 'keyboard',
    });
    expect(plot).toHaveAttribute('aria-valuenow', '55');
    unmount();
    fireEvent.keyDown(document.body, { key: 'ArrowRight' });
    expect(dispatch).toHaveBeenCalledTimes(1);
  });

  it('debounces the polite status until 500 ms after the last change', () => {
    const { container } = render(<App />);
    const status = container.querySelector('[aria-live="polite"]');
    expect(status).toHaveAttribute('aria-atomic', 'true');
    expect(status).toHaveTextContent(
      'Selection None. Azimuth 45°, elevation 45°, intensity 1.00×.',
    );
    fireEvent.click(screen.getByRole('radio', { name: 'Cube' }));
    const azimuth = screen.getByRole('slider', { name: 'Lamp direction' });
    fireEvent.keyDown(azimuth, { key: 'PageUp' });
    act(() => vi.advanceTimersByTime(400));
    fireEvent.keyDown(azimuth, { key: 'PageUp' });
    act(() => vi.advanceTimersByTime(499));
    expect(status).toHaveTextContent(
      'Selection None. Azimuth 45°, elevation 45°, intensity 1.00×.',
    );
    act(() => vi.advanceTimersByTime(1));
    expect(status).toHaveTextContent(
      'Selection Cube. Azimuth 75°, elevation 45°, intensity 1.00×.',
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
    expect(screen.getByRole('slider', { name: 'Lamp direction' })).toHaveAttribute(
      'aria-valuetext',
      '72 degrees',
    );
    expect(screen.getByRole('slider', { name: 'Height' })).toHaveAttribute(
      'aria-valuetext',
      '30 degrees',
    );
    expect(screen.getByRole('slider', { name: 'Brightness' })).toHaveAttribute(
      'aria-valuetext',
      '1.24 times',
    );
    act(() => vi.advanceTimersByTime(500));
    expect(container.querySelector('.studio-status')).toHaveTextContent(
      'Azimuth 72°, elevation 30°, intensity 1.24×.',
    );
  });

  it('switches modes, offers three challenges, announces checks, and clears feedback on edits', () => {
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
    ).toEqual(['Shadow target', 'Match the reference light', 'Reproduce the surface']);
    expect(screen.getByText(/ring on the ground/)).toBeVisible();
    expect(screen.queryByRole('radio', { name: 'Reference' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Play sweep' })).not.toBeInTheDocument();
    fireEvent.change(picker, { target: { value: 'matchLight' } });
    const panel = within(screen.getByRole('region', { name: 'Match the reference light' }));
    const result = panel.getByRole('status', { name: 'Challenge result' });
    expect(result).toHaveAttribute('aria-live', 'polite');
    fireEvent.click(panel.getByRole('button', { name: 'Check' }));
    expect(result).toHaveTextContent(/Failed.*Hint 1 of 3.*Light direction moves the highlights/);
    expect(result).not.toHaveTextContent('Decrease azimuth');

    const plot = screen.getByRole('slider', { name: 'Lamp direction' });
    fireEvent.keyDown(plot, { key: 'Home' });
    for (let step = 0; step < 4; step++) fireEvent.keyDown(plot, { key: 'PageDown' });
    expect(result).toBeEmptyDOMElement();
    fireEvent.change(screen.getByRole('slider', { name: 'Height' }), {
      target: { value: '30' },
    });
    fireEvent.change(screen.getByRole('slider', { name: 'Brightness' }), {
      target: { value: '1.4' },
    });
    fireEvent.click(panel.getByRole('button', { name: 'Check' }));
    expect(result).toHaveTextContent(/Passed.*within the reference limits/);

    fireEvent.click(screen.getByRole('radio', { name: 'Explore' }));
    expect(picker).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play sweep' })).toBeVisible();
    expect(screen.getByRole('slider', { name: 'Lamp direction' })).toHaveAttribute(
      'aria-valuenow',
      '300',
    );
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
    const azimuth = screen.getByRole('slider', { name: 'Lamp direction' });
    fireEvent.keyDown(azimuth, { key: 'PageUp' });
    const currentLight = store.getState().light;
    fireEvent.click(screen.getByRole('radio', { name: 'Reference' }));
    expect(mockRenderer.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ light: CHALLENGE_SETUPS.matchLight.reference.light }),
    );
    expect(azimuth).toHaveAttribute('aria-disabled', 'true');
    expect(azimuth).toHaveAttribute('aria-valuenow', '60');
    const plus = screen.getByRole('button', { name: 'Increase height by 5°' });
    expect(plus).toBeDisabled();
    expect(
      screen.getByRole('group', { name: 'Light direction and strength' }),
    ).toHaveAccessibleDescription('Showing the reference. Switch back to Current to edit.');
    const check = screen.getByRole('button', { name: 'Check' });
    check.focus();
    fireEvent.keyDown(check, { key: 'ArrowRight' });
    expect(store.getState().light).toBe(currentLight);
    fireEvent.click(check);
    expect(store.getState().challengeResult?.passed).toBe(false);
    fireEvent.click(screen.getByRole('radio', { name: 'Current' }));
    expect(azimuth).not.toHaveAttribute('aria-disabled');
    expect(plus).toBeEnabled();
    expect(mockRenderer.update).toHaveBeenLastCalledWith(store.getState());
  });

  it('previews the reference sphere and locks surface and light type edits while allowing selection and view reset', () => {
    render(<App />);
    act(() => vi.advanceTimersByTime(0));
    fireEvent.click(screen.getByRole('radio', { name: 'Challenges' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Challenge' }), {
      target: { value: 'reproduceSurface' },
    });
    fireEvent.click(screen.getByRole('radio', { name: 'Reference' }));
    const resetView = screen.getByRole('button', { name: 'Reset view' });
    resetView.focus();
    fireEvent.keyDown(resetView, { key: '1' });
    fireEvent.keyDown(resetView, { key: 'r' });
    expect(screen.getByRole('radio', { name: 'Sphere' })).toBeChecked();
    expect(mockRenderer.update).toHaveBeenLastCalledWith(
      expect.objectContaining({
        surfaces: {
          ...INITIAL_STUDIO_STATE.surfaces,
          sphere: { shading: 'flat', finish: 'matte' },
        },
        viewResetToken: 1,
      }),
    );

    const groups = ['Surface', 'Light type'].map((name) => screen.getByRole('group', { name }));
    for (const group of groups) {
      expect(group).toHaveAccessibleDescription(
        'Showing the reference. Switch back to Current to edit.',
      );
      for (const radio of within(group).getAllByRole('radio')) expect(radio).toBeDisabled();
    }
    expect(screen.getByRole('radio', { name: 'Phong' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Glossy' })).toBeChecked();
    fireEvent.click(screen.getByRole('radio', { name: 'Current' }));
    for (const group of groups) {
      for (const radio of within(group).getAllByRole('radio')) expect(radio).toBeEnabled();
    }
    expect(mockRenderer.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ surfaces: INITIAL_STUDIO_STATE.surfaces }),
    );
  });

  it('separates restoring the camera from restarting the challenge', () => {
    const createStore = vi.spyOn(studioStore, 'createStore');
    render(<App />);
    const store = createStore.mock.results[0]?.value as studioStore.StudioStore | undefined;
    if (!store) throw new Error('Expected the studio store');
    fireEvent.click(screen.getByRole('radio', { name: 'Challenges' }));
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Lamp direction' }), { key: 'End' });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    const attempt = store.getState();
    fireEvent.click(screen.getByRole('button', { name: 'Reset view' }));
    expect(store.getState()).toEqual({ ...attempt, viewResetToken: 1 });
    fireEvent.click(screen.getByRole('button', { name: 'Start over' }));
    expect(store.getState()).toEqual({
      ...attempt,
      ...CHALLENGE_SETUPS.shadowTarget.start,
      viewResetToken: 1,
      challengeResult: null,
      tutor: {
        ...attempt.tutor,
        lastActivityAt: expect.any(Number),
        resets: [expect.any(Number)],
        solved: false,
      },
    });
  });

  it('ticks every five seconds in Challenge mode and clears the interval on exit and unmount', () => {
    const createStore = vi.spyOn(studioStore, 'createStore');
    const { unmount } = render(<App />);
    const store = createStore.mock.results[0]?.value as studioStore.StudioStore | undefined;
    if (!store) throw new Error('Expected the studio store');
    const dispatch = vi.spyOn(store, 'dispatch');
    const ticks = () => dispatch.mock.calls.filter(([command]) => command.type === 'tutorTick');

    act(() => vi.advanceTimersByTime(5_000));
    expect(ticks()).toHaveLength(0);
    fireEvent.click(screen.getByRole('radio', { name: 'Challenges' }));
    act(() => vi.advanceTimersByTime(4_999));
    expect(ticks()).toHaveLength(0);
    act(() => vi.advanceTimersByTime(5_001));
    expect(ticks()).toHaveLength(2);
    fireEvent.click(screen.getByRole('radio', { name: 'Explore' }));
    act(() => vi.advanceTimersByTime(10_000));
    expect(ticks()).toHaveLength(2);
    fireEvent.click(screen.getByRole('radio', { name: 'Challenges' }));
    unmount();
    act(() => vi.advanceTimersByTime(10_000));
    expect(ticks()).toHaveLength(2);
  });

  it('explains mastery, a recommendation and check limits, and forgets the saved profile', () => {
    window.localStorage.setItem(
      PROFILE_KEY,
      serializeProfile({ direction: 0.8, intensity: 0.9, specular: 1, shading: 1 }),
    );
    render(<App />);
    const progress = screen.getByRole('button', { name: 'Progress 93%' });
    expect(progress).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('region', { name: 'Tutor' })).not.toBeInTheDocument();
    fireEvent.click(progress);
    expect(progress).toHaveAttribute('aria-expanded', 'true');
    const tutor = within(screen.getByRole('region', { name: 'Tutor' }));
    const direction = tutor.getByRole('meter', { name: 'Direction mastery' });
    expect(direction).toHaveAttribute('aria-valuetext', '80%');
    expect(direction).toHaveAccessibleDescription(/update when you check a challenge/);
    expect(tutor.getByText('80%', { exact: true })).toBeVisible();
    expect(tutor.getAllByRole('meter')).toHaveLength(4);

    fireEvent.click(screen.getByRole('radio', { name: 'Challenges' }));
    const recommendation = tutor.getByRole('button', { name: 'Start recommended challenge' });
    expect(tutor.getByText('Match the reference light', { exact: true })).toBeVisible();
    expect(recommendation).toHaveAccessibleDescription(/lowest estimated mastery.*85%/);
    fireEvent.click(recommendation);
    expect(screen.getByRole('combobox', { name: 'Challenge' })).toHaveValue('matchLight');
    expect(screen.getByRole('button', { name: 'Check' })).toHaveAccessibleDescription(
      /5°.*0.08×.*tightened because.*at least 80%/,
    );

    const forget = tutor.getByRole('button', { name: 'Forget me' });
    expect(forget).toHaveAccessibleDescription(
      /Clear the tutor’s attempt history and saved mastery/,
    );
    fireEvent.click(forget);
    expect(tutor.getByRole('status')).toHaveTextContent(
      'Tutor progress reset and saved profile removed.',
    );
    expect(direction).toHaveAttribute('aria-valuetext', '20%');
    expect(window.localStorage.getItem(PROFILE_KEY)).toBeNull();
    expect(tutor.getByText(/10°.*0.15×.*starting limits/)).toBeVisible();
    expect(progress).toHaveAccessibleName('Progress 20%');
    fireEvent.keyDown(forget, { key: 'Escape' });
    expect(progress).toHaveFocus();
    expect(progress).toHaveAttribute('aria-expanded', 'false');
  });

  it('shows why the hint and misconception appeared and clears them on a pass', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Progress \d+%/ }));
    const tutor = within(screen.getByRole('region', { name: 'Tutor' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Challenges' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Challenge' }), {
      target: { value: 'reproduceSurface' },
    });
    fireEvent.click(screen.getByRole('radio', { name: 'Sphere' }));
    const check = screen.getByRole('button', { name: 'Check' });
    fireEvent.click(check);
    expect(tutor.getByRole('heading', { name: 'Hint 1 of 3' })).toBeVisible();
    expect(tutor.getByText('From your latest failed check in this challenge.')).toBeVisible();

    fireEvent.click(screen.getByRole('radio', { name: 'Gouraud' }));
    fireEvent.click(check);
    expect(tutor.getByRole('heading', { name: 'Hint 2 of 3' })).toBeVisible();
    expect(tutor.getByText('Based on your recent checks in Reproduce the surface.')).toBeVisible();
    expect(tutor.getByText(/You changed shading.*finish still differed/)).toBeVisible();

    fireEvent.click(screen.getByRole('radio', { name: 'Flat' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Matte' }));
    fireEvent.click(check);
    expect(tutor.queryByRole('heading', { name: /Hint/ })).not.toBeInTheDocument();
    expect(tutor.queryByText(/You changed shading/)).not.toBeInTheDocument();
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
    fireEvent.change(screen.getByRole('slider', { name: 'Height' }), {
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
