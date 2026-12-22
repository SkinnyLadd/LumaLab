import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { INITIAL_STUDIO_STATE } from '../domain/defaults';
import { reduce } from '../domain/reducer';
import { GestureController } from '../input/gesture/gestureController';
import type { CommandPose } from '../input/gesture/poseClassifier';
import { createStore } from '../store/createStore';
import { commandHand, fakeCamera, hand, mockVideoCallbacks } from '../test/gestureCamera';
import { GesturePanel } from './GesturePanel';

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance'],
  });
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

function renderPanel() {
  const fake = fakeCamera();
  const store = createStore(INITIAL_STUDIO_STATE, reduce, () => performance.now());
  const controller = new GestureController(store, fake.load);
  const { container, unmount } = render(<GesturePanel controller={controller} />, {
    reactStrictMode: true,
  });
  const video = container.querySelector('video');
  if (!video) throw new Error('Expected the preview to exist before enabling');
  const pending = mockVideoCallbacks(video);
  const toggle = screen.getByRole('button', { name: 'Hand control' });
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(toggle);
  const status = screen.getByRole('status', { name: 'Hand control status' });
  const camera = () => fake.sessions.at(-1)!;
  const frame = (ratio: number, ms = 40, x = 0.5) =>
    act(() => {
      vi.advanceTimersByTime(ms);
      camera().frame(hand(performance.now(), ratio, x));
    });
  const pose = (kind: CommandPose, ms = 100) =>
    act(() => {
      vi.advanceTimersByTime(ms);
      camera().frame(commandHand(performance.now(), kind));
    });
  const start = () => {
    if (toggle.getAttribute('aria-expanded') === 'false') fireEvent.click(toggle);
    return act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Enable camera' }));
    });
  };
  const calibrate = () => fireEvent.click(screen.getByRole('button', { name: 'Calibrate' }));
  return {
    controller,
    fake,
    store,
    video,
    pending,
    toggle,
    status,
    camera,
    frame,
    pose,
    start,
    calibrate,
    unmount,
  };
}

it('keeps camera actions available while requesting, during failure and while reference is on', async () => {
  const { controller, fake, video, pending, toggle, status, camera, start } = renderPanel();
  expect(screen.queryByRole('button', { name: 'Stop camera' })).not.toBeInTheDocument();
  expect(status).toHaveTextContent('Camera off');
  expect(screen.getByText(/Video stays on this device/)).toBeVisible();
  expect(video).not.toBeVisible();
  expect(fake.load).not.toHaveBeenCalled();
  let grant!: (module: { CameraAdapter: typeof fake.CameraAdapter }) => void;
  fake.load.mockReturnValueOnce(
    new Promise((resolve) => {
      grant = resolve;
    }),
  );
  await start();
  expect(screen.getByRole('button', { name: 'Cancel' })).toBeVisible();
  expect(status).toHaveTextContent('Starting camera');
  await act(async () => {
    grant({ CameraAdapter: fake.CameraAdapter });
  });
  expect(video).toBeVisible();
  expect(video.muted).toBe(true);
  expect(status).toHaveTextContent('Looking for a hand');
  expect(screen.getByText('Calibrate or use defaults to start moving the light.')).toBeVisible();
  expect(screen.queryByRole('heading', { name: 'Gesture controls' })).not.toBeInTheDocument();
  act(() => camera().status({ state: 'unavailable', reason: 'Camera access was denied.' }));
  expect(status).toHaveTextContent('Camera access was denied.');
  expect(screen.queryByRole('button', { name: 'Stop camera' })).not.toBeInTheDocument();
  expect(video).not.toBeVisible();
  const retry = screen.getByRole('button', { name: 'Retry camera' });
  retry.focus();
  await act(async () => {
    fireEvent.click(retry);
  });
  expect(toggle).toHaveFocus();
  act(() => {
    controller.dispatch({ type: 'setMode', mode: 'challenge', challengeId: 'matchLight' });
    controller.dispatch({ type: 'setReferencePreview', on: true });
  });
  expect(status).toHaveTextContent('Hand control paused');
  expect(screen.queryByRole('button', { name: 'Calibrate' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Stop camera' }));
  expect(screen.queryByRole('button', { name: 'Stop camera' })).not.toBeInTheDocument();
  expect(pending.size).toBe(0);
  expect(status).toHaveTextContent('Camera off');
});

it('calibrates each function in order, ignores movement during capture, and uses the threshold', async () => {
  const { toggle, store, status, frame, pose, start, calibrate } = renderPanel();
  await start();
  const startLight = store.getState().light;
  calibrate();
  expect(status).toHaveTextContent('Hold your hand open');
  expect(screen.getByText('Calibration step 1 of 6')).toBeVisible();
  pose('open');
  const countdown = screen.getByText('0.8 s');
  expect(countdown).toHaveAttribute('aria-hidden', 'true');
  for (let i = 0; i < 8; i++) pose('open');
  expect(status).toHaveTextContent('Pinch your thumb and index finger');
  expect(screen.getByText('Calibration step 2 of 6')).toBeVisible();
  for (let i = 0; i < 9; i++) frame(0.32, 100);
  expect(status).toHaveTextContent('Point with your index finger');
  for (let i = 0; i < 9; i++) pose('point');
  expect(status).toHaveTextContent('Hold a thumbs-up pose');
  for (let i = 0; i < 9; i++) pose('thumbsUp');
  expect(status).toHaveTextContent('Hold a V sign');
  for (let i = 0; i < 9; i++) pose('victory');
  expect(status).toHaveTextContent('Hold up three fingers');
  expect(screen.getByText('Calibration step 6 of 6')).toBeVisible();
  for (let i = 0; i < 9; i++) pose('threeFingers');
  expect(status).toHaveTextContent('Looking for a hand');
  expect(store.getState().light).toBe(startLight);
  const skip = screen.getByRole('button', { name: 'Skip practice' });
  skip.focus();
  frame(0.85, 75);
  frame(0.85, 75);
  frame(0.85, 75);
  expect(status).toHaveTextContent('Ready to pinch');
  frame(0.32, 80);
  expect(status).toHaveTextContent('Hold the pinch');
  frame(0.32, 80);
  frame(0.32, 80);
  expect(status).toHaveTextContent('Moving light');
  frame(0.32, 80, 0.3);
  expect(store.getState().light).not.toBe(startLight);
  frame(0.85);
  expect(status).toHaveTextContent('Open your hand');
  expect(toggle).toHaveFocus();
  expect(screen.queryByRole('button', { name: 'Skip practice' })).not.toBeInTheDocument();
});

it('keeps an incomplete step active and interrupts recalibration on cancel, Guide or shutdown', async () => {
  const { controller, status, start, calibrate, unmount, pending, camera } = renderPanel();
  await start();
  calibrate();
  act(() => vi.advanceTimersByTime(3000));
  expect(status).toHaveTextContent('Hold your hand open');
  expect(screen.getByText('Calibration step 1 of 6')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Cancel calibration' }));
  expect(screen.getByText('Calibrate or use defaults to start moving the light.')).toBeVisible();
  const defaults = screen.getByRole('button', { name: 'Use defaults' });
  defaults.focus();
  fireEvent.click(defaults);
  const recalibrate = screen.getByRole('button', { name: 'Recalibrate' });
  expect(recalibrate).toHaveFocus();
  expect(screen.getByText(/Hold each command pose briefly/)).toBeVisible();
  expect(screen.getByRole('heading', { name: 'Gesture controls' })).toBeVisible();
  expect(screen.getByText('Open palm')).toBeVisible();
  expect(screen.getByText('Pinch + move')).toBeVisible();
  expect(screen.getByText('Point')).toBeVisible();
  expect(screen.getByText('Thumbs up')).toBeVisible();
  expect(screen.getByText('V sign')).toBeVisible();
  expect(screen.getByText('Three fingers')).toBeVisible();
  expect(screen.getByText('Rock sign')).toBeVisible();
  expect(screen.getByText('Rotate scene')).toBeVisible();
  expect(screen.getByText('Fist')).toBeVisible();
  expect(screen.getByText('Zoom in')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Skip practice' }));
  expect(screen.queryByRole('button', { name: 'Skip practice' })).not.toBeInTheDocument();
  fireEvent.click(recalibrate);
  expect(status).toHaveTextContent('Hold your hand open');
  act(() => controller.setGuideOpen(true));
  expect(status).toHaveTextContent('Hand control paused');
  act(() => controller.setGuideOpen(false));
  expect(screen.getByRole('button', { name: 'Use defaults' })).toBeVisible();
  calibrate();
  fireEvent.click(screen.getByRole('button', { name: 'Stop camera' }));
  expect(status).toHaveTextContent('Camera off');
  expect(camera().dispose).toHaveBeenCalledOnce();
  expect(pending.size).toBe(0);
  expect(vi.getTimerCount()).toBe(0);
  await start();
  expect(screen.getByRole('button', { name: 'Use defaults' })).toBeVisible();
  unmount();
  expect(camera().dispose).toHaveBeenCalledOnce();
});

it('shows quality without live ticks and allows keyboard focus to recover when dismissing a fallback', async () => {
  const { toggle, start, status, camera, frame } = renderPanel();
  await start();
  fireEvent.click(screen.getByRole('button', { name: 'Use defaults' }));
  camera().trackingQuality.mockReturnValue(0.59);
  act(() => vi.advanceTimersByTime(250));
  expect(screen.getByText(/Tracking quality.*59%/)).toHaveTextContent(
    'light your hand from the front',
  );
  expect(status).toHaveTextContent('Looking for a hand');
  for (let i = 0; i < 3; i++) {
    frame(0.85);
    act(() => vi.advanceTimersByTime(151));
  }
  expect(status).toHaveTextContent('Tracking lost');
  const dismiss = screen.getByRole('button', { name: 'Dismiss hand control tip' });
  dismiss.focus();
  fireEvent.click(dismiss);
  expect(toggle).toHaveFocus();
  expect(
    screen.queryByRole('button', { name: 'Dismiss hand control tip' }),
  ).not.toBeInTheDocument();
});
