import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Command } from '../../domain/commands';
import { INITIAL_STUDIO_STATE } from '../../domain/defaults';
import { angleDiff } from '../../domain/geometry';
import { reduce } from '../../domain/reducer';
import { createStore } from '../../store/createStore';
import { commandHand, fakeCamera, hand, mockVideoCallbacks } from '../../test/gestureCamera';
import { GestureController } from './gestureController';
import type { GestureFrame } from './pinchMachine';
import type { CommandPose } from './poseClassifier';

let disconnect: (() => void) | undefined;

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance'],
  });
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
});

afterEach(() => {
  disconnect?.();
  disconnect = undefined;
  vi.restoreAllMocks();
  vi.useRealTimers();
});

function setup(video = document.createElement('video'), supported = true) {
  const fake = fakeCamera();
  const pending = supported ? mockVideoCallbacks(video) : undefined;
  const store = createStore(INITIAL_STUDIO_STATE, reduce, () => performance.now());
  const gesture = new GestureController(store, fake.load);
  const dispatch = vi.spyOn(store, 'dispatch');
  disconnect = gesture.connect(video);
  const current = () => fake.sessions.at(-1)!;
  const now = () => performance.now();
  const advance = (ms: number) => vi.advanceTimersByTime(ms);
  const frame = (ratio: number, ms = 40, x?: number, y?: number) => {
    advance(ms);
    current().frame(hand(now(), ratio, x, y));
  };
  const open = () => {
    frame(0.85);
    frame(0.85, 75);
    frame(0.85, 75);
  };
  const pinch = (x?: number, y?: number) => {
    frame(0.18, 40, x, y);
    frame(0.18, 80, x, y);
    frame(0.18, 80, x, y);
  };
  const missing = () => {
    advance(40);
    current().frame({ none: true, t: now() });
  };
  const pose = (kind: CommandPose, ms = 40) => {
    advance(ms);
    current().frame(commandHand(now(), kind));
  };
  const armCommands = () => {
    pose('open');
    pose('open', 150);
    pose('open', 150);
  };
  const holdCommand = (kind: Exclude<CommandPose, 'open'>) => {
    pose(kind);
    for (let frameIndex = 0; frameIndex < 4; frameIndex++) pose(kind, 125);
  };
  const start = async () => {
    await gesture.enable();
    gesture.useDefaults();
  };
  return {
    fake,
    pending,
    store,
    gesture,
    dispatch,
    current,
    frame,
    open,
    pinch,
    missing,
    pose,
    armCommands,
    holdCommand,
    start,
    advance,
  };
}

describe('studio hand control', () => {
  it.each([
    { pose: 'point', command: 'selectObject', message: 'cube selected' },
    { pose: 'thumbsUp', command: 'setLightType', message: 'point light selected' },
    { pose: 'victory', command: 'setShading', message: 'pbr shading applied to sphere' },
    { pose: 'threeFingers', command: 'setFinish', message: 'matte finish applied to sphere' },
  ] as const)('applies one $command command after a deliberate $pose hold', async (testCase) => {
    const { gesture, store, dispatch, pose, armCommands, holdCommand, start } = setup();
    await start();
    armCommands();
    holdCommand(testCase.pose);

    expect(store.getState()).toMatchObject({
      selectedObjectId: testCase.pose === 'point' ? 'cube' : 'sphere',
      light: { type: testCase.pose === 'thumbsUp' ? 'point' : 'spot' },
      surfaces: {
        sphere: {
          shading: testCase.pose === 'victory' ? 'pbr' : 'phong',
          finish: testCase.pose === 'threeFingers' ? 'matte' : 'glossy',
        },
      },
    });
    pose(testCase.pose, 125);
    expect(gesture.getView().message).toBe(testCase.message);
    expect(
      dispatch.mock.calls.filter(([command]) => command.type === testCase.command),
    ).toHaveLength(1);
  });

  it('cancels light movement as soon as a command pose appears', async () => {
    const { gesture, store, open, pinch, pose, start } = setup();
    await start();
    open();
    pinch();
    const light = store.getState().light;
    pose('point');
    expect(store.getState()).toMatchObject({ gesture: 'ready', light });
    expect(gesture.getView().message).toBe('Open your hand to arm gesture commands');
  });

  it('holds open and closed, anchors on engagement and ignores fingertip travel with a stationary palm', async () => {
    const { gesture, store, frame, open, pinch, start, dispatch } = setup();
    gesture.dispatch({ type: 'playSweep' });
    await start();
    const initial = store.getState().light;
    pinch();
    expect(gesture.getView().message).toBe('Open your hand');
    expect(store.getState().sweep.playing).toBe(true);
    open();
    expect(gesture.getView().message).toBe('Ready to pinch');
    frame(0.18);
    expect(gesture.getView().message).toBe('Hold the pinch');
    frame(0.18, 80);
    expect(store.getState().sweep.playing).toBe(true);
    frame(0.18, 80);
    expect(store.getState()).toMatchObject({ gesture: 'engaged', sweep: { playing: false } });
    expect(store.getState().light).toBe(initial);
    frame(0.31);
    frame(0.38);
    frame(0.85, 40, 0.9);
    expect(store.getState().light).toBe(initial);
    expect(dispatch.mock.calls.filter(([command]) => command.type === 'nudgeLight')).toEqual([]);
    expect(gesture.getView().practice).toBe(true);
    store.dispatch({
      type: 'setLightDirection',
      source: 'sweep',
      azimuthDeg: 100,
      elevationDeg: 45,
    });
    expect(store.getState().light).toBe(initial);
  });

  it('applies mirrored fine motion, wraps azimuth and clamps both elevation bounds', async () => {
    const { gesture, store, frame, open, pinch, start } = setup();
    gesture.dispatch({
      type: 'setLightDirection',
      source: 'ui',
      azimuthDeg: 359,
      elevationDeg: 79,
    });
    await start();
    open();
    pinch();
    frame(0.18, 40, 0.499, 0.499);
    const fine = store.getState().light;
    expect(fine.azimuthDeg).toBeGreaterThan(359);
    expect(fine.elevationDeg).toBeGreaterThan(79);
    expect(fine.elevationDeg).toBeLessThan(80);
    frame(0.18, 100, 0.35, 0.2);
    const raised = store.getState().light;
    expect(raised.azimuthDeg).toBeLessThan(90);
    expect(angleDiff(fine.azimuthDeg, raised.azimuthDeg)).toBeGreaterThan(0);
    expect(raised.elevationDeg).toBe(80);
    frame(0.18, 100, 0.35, 0.95);
    frame(0.18, 100, 0.35, 0.95);
    const lowered = store.getState().light;
    expect(lowered.elevationDeg).toBe(10);
    frame(0.85, 40, 0.8, 0.2);
    frame(0.85, 80, 0.2, 0.9);
    expect(store.getState().light).toBe(lowered);
    expect(gesture.getView().practice).toBe(false);
  });

  it.each(['missing hand', 'expired feed'])(
    'freezes after %s and requires fresh arming',
    async (cause) => {
      const { gesture, store, frame, open, pinch, missing, start, advance } = setup();
      await start();
      open();
      pinch();
      frame(0.18, 40, 0.35);
      const held = store.getState().light;
      if (cause === 'missing hand') {
        missing();
      } else {
        advance(150);
        expect(store.getState().gesture).toBe('engaged');
        advance(1);
      }
      expect(gesture.getView().message).toBe('Tracking lost');
      expect(store.getState().light).toBe(held);
      pinch(0.75);
      expect(store.getState().gesture).toBe('ready');
      expect(store.getState().light).toBe(held);
      open();
      pinch(0.75);
      expect(store.getState().light).toBe(held);
      frame(0.18, 40, 0.7);
      expect(store.getState().light).not.toBe(held);
    },
  );

  it.each([
    { type: 'setLightDirection', source: 'ui', azimuthDeg: 45, elevationDeg: 45 },
    { type: 'setLightDirection', source: 'keyboard', azimuthDeg: 45, elevationDeg: 45 },
    { type: 'nudgeLight', source: 'keyboard', dAzimuthDeg: 0, dElevationDeg: 0 },
    { type: 'setIntensity', source: 'ui', intensity: 1 },
    { type: 'setLightType', lightType: 'spot' },
    { type: 'playSweep' },
    { type: 'setMode', mode: 'challenge', challengeId: 'shadowTarget' },
    { type: 'resetChallenge' },
  ] satisfies Command[])('disarms both pending and engaged pinches on $type', async (command) => {
    const { gesture, store, frame, open, pinch, start } = setup();
    if (command.type === 'resetChallenge') {
      gesture.dispatch({ type: 'setMode', mode: 'challenge', challengeId: 'matchLight' });
    }
    await start();
    open();
    frame(0.18);
    expect(gesture.getView().message).toBe('Hold the pinch');
    gesture.dispatch(command);
    const afterCommand = store.getState().light;
    pinch(0.7);
    expect(store.getState().gesture).toBe('ready');
    expect(store.getState().light).toBe(afterCommand);
    open();
    pinch();
    expect(store.getState().gesture).toBe('engaged');
    gesture.dispatch(command);
    if (command.type === 'playSweep') expect(store.getState().sweep.playing).toBe(true);
    const afterTakeover = store.getState().light;
    pinch(0.75);
    expect(store.getState().gesture).toBe('ready');
    expect(store.getState().light).toBe(afterTakeover);
    expect(gesture.getView().fallback).toBe(false);
  });

  it('honors a conventional elevation edit at its clamp and keeps Reset view and selection independent', async () => {
    const { gesture, store, frame, open, pinch, start } = setup();
    gesture.dispatch({ type: 'setLightDirection', source: 'ui', azimuthDeg: 45, elevationDeg: 80 });
    await start();
    open();
    frame(0.18);
    const atClamp = store.getState();
    gesture.dispatch({ type: 'nudgeLight', source: 'keyboard', dAzimuthDeg: 0, dElevationDeg: 5 });
    expect(store.getState()).toBe(atClamp);
    pinch();
    expect(store.getState().gesture).toBe('ready');
    open();
    pinch();
    gesture.dispatch({ type: 'resetView' });
    gesture.dispatch({ type: 'selectObject', id: 'cube' });
    expect(store.getState()).toMatchObject({
      gesture: 'engaged',
      viewResetToken: 1,
      selectedObjectId: 'cube',
    });
    frame(0.18, 40, 0.4);
    expect(store.getState().light).not.toBe(atClamp.light);
  });

  it.each(['reference', 'guide'])(
    'suspends for the %s and requires a fresh open after return',
    async (reason) => {
      const { gesture, store, frame, open, pinch, start } = setup();
      gesture.dispatch({ type: 'setMode', mode: 'challenge', challengeId: 'matchLight' });
      const pause = (on: boolean) =>
        reason === 'guide'
          ? gesture.setGuideOpen(on)
          : gesture.dispatch({ type: 'setReferencePreview', on });
      await start();
      open();
      pinch();
      const before = store.getState().light;
      pause(true);
      expect(store.getState().gesture).toBe('searching');
      expect(gesture.getView().message).toBe('Hand control paused');
      open();
      pinch();
      frame(0.18, 40, 0.35);
      pause(false);
      pinch(0.35);
      expect(store.getState().light).toBe(before);
      expect(store.getState().gesture).toBe('ready');
      open();
      pinch();
      frame(0.18, 40, 0.35);
      expect(store.getState().light).not.toBe(before);
    },
  );

  it('preserves tutor state until actual gesture movement, then clears only the current feedback', async () => {
    const { gesture, store, frame, open, pinch, start } = setup();
    gesture.dispatch({ type: 'setMode', mode: 'challenge', challengeId: 'shadowTarget' });
    gesture.dispatch({ type: 'checkChallenge' });
    gesture.dispatch({ type: 'tutorRevealCorrection' });
    const current = store.getState();
    await start();
    open();
    pinch();
    frame(0.3);
    expect(store.getState().tutor).toBe(current.tutor);
    expect(store.getState().challengeResult).toBe(current.challengeResult);
    frame(0.18, 40, 0.3);
    const changed = store.getState();
    expect(changed.challengeResult).toBeNull();
    expect(changed.tutor.revealedCorrection).toBeNull();
    expect(changed.tutor.lastActivityAt).toBe(performance.now());
    expect(changed.tutor.log).toBe(current.tutor.log);
    expect(changed.tutor.mastery).toBe(current.tutor.mastery);
  });

  it('counts distinct losses in a rolling minute and keeps session dismissal through later losses', async () => {
    const { gesture, frame, missing, start, advance } = setup();
    await start();
    missing();
    missing();
    for (let event = 0; event < 2; event++) {
      frame(0.85);
      missing();
      missing();
    }
    expect(gesture.getView().fallback).toBe(false);
    advance(59_000);
    frame(0.85);
    missing();
    expect(gesture.getView().fallback).toBe(true);
    advance(1000);
    expect(gesture.getView().fallback).toBe(false);
    frame(0.85);
    missing();
    frame(0.85);
    missing();
    expect(gesture.getView().fallback).toBe(true);
    gesture.dismissFallback();
    frame(0.85);
    missing();
    expect(gesture.getView().fallback).toBe(false);
  });

  it('uses wrapped and clamped movement for brief grabs and keeps the loss and grab counts separate', async () => {
    const { gesture, store, frame, open, pinch, missing, start } = setup();
    gesture.dispatch({
      type: 'setLightDirection',
      source: 'ui',
      azimuthDeg: 359.8,
      elevationDeg: 80,
    });
    await start();
    frame(0.85);
    missing();
    open();
    pinch();
    frame(0.18, 80, 0.493, 0.35);
    expect(store.getState().light.azimuthDeg).toBeLessThan(2);
    expect(store.getState().light.elevationDeg).toBe(80);
    frame(0.85);
    open();
    pinch();
    frame(0.85);
    expect(gesture.getView().fallback).toBe(false);
    open();
    pinch();
    frame(0.85);
    expect(gesture.getView().fallback).toBe(true);
    expect(gesture.getView().practice).toBe(true);
  });
});

describe('studio camera lifecycle', () => {
  it('invalidates an import during rapid toggling and samples only the current session', async () => {
    const { gesture, fake, store, current, pending } = setup();
    let ready!: (module: { CameraAdapter: typeof fake.CameraAdapter }) => void;
    fake.load.mockReturnValueOnce(
      new Promise((resolve) => {
        ready = resolve;
      }),
    );
    const old = gesture.enable();
    expect(store.getState().gesture).toBe('requesting');
    gesture.disable();
    await gesture.enable();
    ready({ CameraAdapter: fake.CameraAdapter });
    await old;
    expect(fake.sessions).toHaveLength(1);
    expect(pending?.size).toBe(1);
    const first = pending?.entries().next().value;
    if (!first) throw new Error('Expected a frame callback');
    pending?.delete(first[0]);
    first[1](0, {} as VideoFrameCallbackMetadata);
    expect(current().sample).toHaveBeenCalledOnce();
    expect(pending?.size).toBe(1);
    gesture.disable();
    first[1](0, {} as VideoFrameCallbackMetadata);
    expect(current().sample).toHaveBeenCalledOnce();
    expect(current().dispose).toHaveBeenCalledOnce();
    expect(pending?.size).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('turns off on a hidden page and page exit without restarting on return', async () => {
    const { gesture, current, pending, start } = setup();
    await start();
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(gesture.getView().camera).toBe('off');
    expect(current().dispose).toHaveBeenCalledOnce();
    expect(pending?.size).toBe(0);
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(gesture.getView().camera).toBe('off');
    await start();
    window.dispatchEvent(new Event('pagehide'));
    expect(gesture.getView().camera).toBe('off');
    expect(current().dispose).toHaveBeenCalledOnce();
  });

  it('reports failure, ignores late callbacks, and supports an explicit retry', async () => {
    const { gesture, fake, current, pending, start } = setup();
    fake.load.mockRejectedValueOnce(new Error('missing chunk'));
    await gesture.enable();
    expect(gesture.getView()).toMatchObject({
      camera: 'unavailable',
      message: expect.stringMatching(/Retry/),
    });
    await start();
    const stopped = current();
    stopped.status({ state: 'unavailable', reason: 'The camera disconnected.' });
    expect(stopped.dispose).toHaveBeenCalledOnce();
    expect(pending?.size).toBe(0);
    expect(gesture.getView()).toMatchObject({
      camera: 'unavailable',
      message: 'The camera disconnected.',
    });
    stopped.status({ state: 'running', delegate: 'CPU' });
    expect(gesture.getView().camera).toBe('unavailable');
    await start();
    expect(gesture.getView().camera).toBe('running');
    expect(pending?.size).toBe(1);
  });

  it('checks for frame callbacks before loading the camera and ignores a pending import after unmount', async () => {
    const unsupported = setup(document.createElement('video'), false);
    await unsupported.gesture.enable();
    expect(unsupported.gesture.getView().message).toMatch(/cannot track camera frames/);
    expect(unsupported.fake.load).not.toHaveBeenCalled();
    disconnect?.();
    const { gesture, fake } = setup();
    const loading = gesture.enable();
    disconnect?.();
    await loading;
    expect(fake.sessions).toHaveLength(0);
    expect(gesture.getView().camera).toBe('off');
  });

  it('ignores duplicate, stale and future frames without extending the expiry', async () => {
    const { gesture, current, frame, start, advance } = setup();
    await start();
    frame(0.8);
    const fresh = performance.now();
    advance(140);
    const frames: GestureFrame[] = [
      hand(fresh, 0.8),
      hand(fresh - 20, 0.8),
      hand(fresh + 200, 0.8),
    ];
    for (const observation of frames) current().frame(observation);
    advance(11);
    expect(gesture.getView().message).toBe('Tracking lost');
  });
});
