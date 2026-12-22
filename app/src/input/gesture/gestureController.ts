import type { Command } from '../../domain/commands';
import { angleDiff } from '../../domain/geometry';
import type { GestureStatus, LightState } from '../../domain/state';
import type { StudioStore } from '../../store/createStore';
import { calibrate, DEFAULT_THRESHOLDS, type PinchThresholds } from './calibration';
import { CalibrationCapture, type CalibrationPose } from './calibrationCapture';
import type { CameraAdapter, CameraCallbacks, CameraStatus } from './cameraAdapter';
import { GestureCommandRecognizer, type GestureCommand } from './gestureCommands';
import { mapGesture } from './mapping';
import {
  MAX_FRAME_AGE_MS,
  PinchMachine,
  measureHand,
  type Point,
  type GestureFrame,
  type PinchOutput,
} from './pinchMachine';
import { classifyCommandPose, type CommandPose } from './poseClassifier';

type Camera = Pick<CameraAdapter, 'start' | 'sample' | 'dispose' | 'trackingQuality'>;
type CameraLoader = () => Promise<{
  CameraAdapter: new (video: HTMLVideoElement, callbacks: CameraCallbacks) => Camera;
}>;

export interface GestureView {
  camera: 'off' | 'requesting' | 'running' | 'unavailable';
  setup: 'choose' | 'calibrating' | 'ready';
  message: string;
  paused: boolean;
  calibrationIssue: string | undefined;
  countdown: string | undefined;
  calibrationStep: number | undefined;
  calibrationTotal: number | undefined;
  activeGesture: string | undefined;
  practice: boolean;
  quality: number | undefined;
  fallback: boolean;
}

const OFF: GestureView = {
  camera: 'off',
  setup: 'choose',
  message: 'Camera off',
  paused: false,
  calibrationIssue: undefined,
  countdown: undefined,
  calibrationStep: undefined,
  calibrationTotal: undefined,
  activeGesture: undefined,
  practice: false,
  quality: undefined,
  fallback: false,
};
const LOOKING = 'Looking for a hand';
const OPEN = 'Open your hand';
const PAUSED = 'Hand control paused';
const RETRY = 'The hand tracking model could not load. Retry the camera or reload the studio.';
const BRIEF_GRAB_MS = 300;
const MIN_MOVE_DEG = 2;
const FALLBACK_WINDOW_MS = 60_000;
const UI_INTERVAL_MS = 250;
const OBJECTS = ['sphere', 'cube', 'torusKnot'] as const;
const LIGHT_TYPES = ['spot', 'point', 'directional'] as const;
const SHADING_MODELS = ['flat', 'gouraud', 'phong', 'pbr'] as const;
const COMMAND_POSES = new Set<CommandPose>([
  'point',
  'thumbsUp',
  'victory',
  'threeFingers',
  'rock',
  'shaka',
  'fist',
]);
const COMMAND_HOLD_MESSAGE: Record<GestureCommand, string> = {
  cycleObject: 'Hold pointing to select the next object',
  cycleLightType: 'Hold thumbs up to change the light type',
  cycleShading: 'Hold the V sign to change the surface shading',
  toggleFinish: 'Hold three fingers up to change the surface finish',
  rotateView: 'Hold a fist to start rotating',
  zoomIn: 'Hold the rock sign to zoom in',
  zoomOut: 'Hold the shaka sign to zoom out',
};
const CALIBRATION_MESSAGE: Record<CalibrationPose, string> = {
  open: 'Hold your hand open',
  pinched: 'Pinch your thumb and index finger',
  point: 'Point with your index finger',
  thumbsUp: 'Hold a thumbs-up pose',
  victory: 'Hold a V sign',
  threeFingers: 'Hold up three fingers',
  fist: 'Hold a closed fist for scene rotation',
  rock: 'Raise only your index finger and pinky to zoom in',
  shaka: 'Extend only your thumb and pinky to zoom out',
};
const GESTURE_ACTION: Record<CommandPose, string> = {
  open: 'Release / rearm',
  point: 'Shape change',
  thumbsUp: 'Light type change',
  victory: 'Shading change',
  threeFingers: 'Finish change',
  rock: 'Zoom in',
  fist: 'Scene rotation',
  shaka: 'Zoom out',
};
const POSE_LABEL: Record<CommandPose, string> = {
  open: 'Open palm',
  point: 'Point',
  thumbsUp: 'Thumbs up',
  victory: 'V sign',
  threeFingers: 'Three fingers',
  rock: 'Rock sign',
  fist: 'Fist',
  shaka: 'Shaka',
};

function nextValue<T>(values: readonly T[], current: T | null): T {
  const index = current === null ? -1 : values.indexOf(current);
  return values[(index + 1) % values.length]!;
}

interface Grab {
  startedAt: number;
  light: LightState;
  peak: number;
}

export type SceneCommand =
  | { type: 'rotate'; horizontal: number; vertical: number }
  | { type: 'zoom'; direction: 'in' | 'out' };

interface Session {
  orbitAnchor?: Point | undefined;
  video: HTMLVideoElement;
  listeners: AbortController;
  unsubscribe: () => void;
  camera?: Camera;
  frameCallback?: number | undefined;
  expiry?: number | undefined;
  refresh?: number;
  calibrationTimer?: number | undefined;
  lastFrame: number;
  capture?: CalibrationCapture | undefined;
  thresholds?: Readonly<PinchThresholds> | undefined;
  machine: PinchMachine;
  commands: GestureCommandRecognizer;
  completedPose?: CommandPose | undefined;
  grab?: Grab | undefined;
  losses: number[];
  briefGrabs: number[];
  fallbackDismissed: boolean;
  practiceDone: boolean;
}

function recent(events: number[], now: number): number[] {
  // Three events are enough to decide whether the suggestion is active.
  return events.filter((time) => time > now - FALLBACK_WINDOW_MS).slice(-3);
}

export class GestureController {
  private video: HTMLVideoElement | undefined;
  private session: Session | undefined;
  private guideOpen = false;
  private informationOpen = false;
  private tutorOpen = false;
  private view = OFF;
  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly store: StudioStore,
    private readonly loadCamera: CameraLoader = () => import('./cameraAdapter'),
    private readonly sceneCommand: (command: SceneCommand) => void = () => undefined,
  ) {}

  getView = () => this.view;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  connect(video: HTMLVideoElement): () => void {
    this.video = video;
    return () => {
      if (this.video !== video) return;
      this.video = undefined;
      this.disable();
    };
  }

  enable = async (): Promise<void> => {
    const video = this.video;
    if (!video || this.session || document.hidden) return;
    if (
      typeof video.requestVideoFrameCallback !== 'function' ||
      typeof video.cancelVideoFrameCallback !== 'function'
    ) {
      this.fail(
        'This browser cannot track camera frames. Try a current browser or use the light controls.',
      );
      return;
    }

    const listeners = new AbortController();
    const { signal } = listeners;
    const session: Session = {
      video,
      listeners,
      unsubscribe: this.store.subscribe(this.syncPause),
      lastFrame: -Infinity,
      machine: new PinchMachine(),
      commands: new GestureCommandRecognizer(),
      losses: [],
      briefGrabs: [],
      fallbackDismissed: false,
      practiceDone: false,
    };
    this.session = session;
    document.addEventListener('visibilitychange', this.onVisibility, { signal });
    window.addEventListener('pagehide', this.disable, { signal });
    this.publish('requesting');
    this.update({ ...OFF, camera: 'requesting', message: 'Starting camera…' });

    try {
      const { CameraAdapter } = await this.loadCamera();
      if (session !== this.session) return;
      session.camera = new CameraAdapter(video, {
        onStatus: (status) => this.onStatus(session, status),
        onFrame: (frame) => this.onFrame(session, frame),
      });
      await session.camera.start();
    } catch {
      if (session === this.session) this.fail(RETRY);
    }
  };

  disable = (): void => {
    this.stop();
    this.publish('off');
    this.update(OFF);
  };

  dispatch = (command: Command): void => {
    // The store only notifies on changed snapshots. A fader at its clamp must
    // still disarm a pending pinch before the next video frame arrives.
    if (
      command.type === 'setLightType' ||
      command.type === 'playSweep' ||
      command.type === 'setMode' ||
      command.type === 'resetChallenge' ||
      ('source' in command && (command.source === 'ui' || command.source === 'keyboard'))
    ) {
      this.cancelGrip();
    }
    if (
      this.session &&
      (command.type === 'resetView' ||
        command.type === 'setMode' ||
        command.type === 'resetChallenge')
    ) {
      this.session.orbitAnchor = undefined;
      this.session.completedPose = undefined;
      this.session.commands.loseTracking();
    }
    this.store.dispatch(command);
  };

  setTutorOpen = (open: boolean): void => {
    this.tutorOpen = open;
    this.syncPause();
  };

  setInformationOpen = (open: boolean): void => {
    this.informationOpen = open;
    // Let students look up a pose without restarting the nine-step calibration.
    // Frame intake stops while the dialog is open, so the current hold expires.
    this.syncPause();
  };

  setGuideOpen = (open: boolean): void => {
    this.guideOpen = open;
    this.syncPause();
  };

  calibrate = (): void => {
    const session = this.session;
    if (!session || this.view.camera !== 'running' || this.view.paused || session.capture) return;
    this.resetMachine(session);
    session.thresholds = undefined;
    session.capture = new CalibrationCapture(performance.now());
    this.update({ setup: 'calibrating', calibrationIssue: undefined, practice: false });
    this.updateCalibration(session);
    session.calibrationTimer = window.setInterval(() => this.updateCalibration(session), 100);
  };

  cancelCalibration = (): void => {
    const session = this.session;
    if (!session?.capture) return;
    this.stopCalibration(session);
    this.update({
      setup: 'choose',
      countdown: undefined,
      calibrationStep: undefined,
      calibrationTotal: undefined,
      message: LOOKING,
    });
  };

  useDefaults = (): void => {
    const session = this.session;
    if (!session || this.view.camera !== 'running' || this.view.paused || session.capture) return;
    this.finishSetup(session, DEFAULT_THRESHOLDS);
  };

  skipPractice = (): void => {
    if (!this.session) return;
    this.session.practiceDone = true;
    this.update({ practice: false });
  };

  dismissFallback = (): void => {
    if (!this.session) return;
    this.session.fallbackDismissed = true;
    this.update({ fallback: false });
  };

  private onVisibility = (): void => {
    if (document.hidden) this.disable();
  };

  private onStatus(session: Session, status: CameraStatus): void {
    if (session !== this.session) return;
    if (status.state === 'unavailable') {
      this.fail(status.reason);
    } else if (status.state === 'running') {
      this.update({ camera: 'running', message: LOOKING });
      this.publish('searching');
      this.scheduleFrame(session);
      session.refresh = window.setInterval(() => this.updateQuality(session), UI_INTERVAL_MS);
    }
  }

  private scheduleFrame(session: Session): void {
    session.frameCallback = session.video.requestVideoFrameCallback(() => {
      session.frameCallback = undefined;
      if (session !== this.session) return;
      session.camera?.sample();
      if (session === this.session) this.scheduleFrame(session);
    });
  }

  private onFrame(session: Session, frame: GestureFrame): void {
    if (session !== this.session || this.view.paused || this.informationOpen) return;
    const now = performance.now();
    const observedPose =
      'landmarks' in frame ? classifyCommandPose(frame.landmarks, frame.aspectRatio) : null;
    const hand = 'landmarks' in frame ? measureHand(frame.landmarks, frame.aspectRatio) : null;
    const observedRatio = hand?.ratio ?? null;
    const ready = this.view.setup === 'ready';
    const labels = ready ? GESTURE_ACTION : POSE_LABEL;
    const activeGesture = observedPose
      ? labels[observedPose]
      : observedRatio !== null &&
          observedRatio <= (session.thresholds?.engage ?? DEFAULT_THRESHOLDS.engage)
        ? ready
          ? 'Light control'
          : 'Pinch'
        : 'landmarks' in frame && observedRatio !== null
          ? 'Unrecognized'
          : undefined;
    this.update({ activeGesture });
    if (session.capture) {
      session.capture.record(frame, now);
      this.updateCalibration(session);
      return;
    }
    if (
      !session.thresholds ||
      !Number.isFinite(frame.t) ||
      frame.t > now ||
      now - frame.t > MAX_FRAME_AGE_MS ||
      frame.t <= session.lastFrame
    ) {
      return;
    }
    // A new callback can run before an overdue expiry timer gets CPU time.
    if (frame.t - session.lastFrame > MAX_FRAME_AGE_MS) {
      session.commands.loseTracking();
      session.orbitAnchor = undefined;
      session.completedPose = undefined;
      this.applyPinch(session, session.machine.expire(frame.t), frame.t);
    }
    session.lastFrame = frame.t;
    const pose = observedPose;
    if (pose !== 'fist' || !hand) session.orbitAnchor = undefined;
    if (!('landmarks' in frame)) session.commands.loseTracking();
    const commandOutput = session.commands.update(pose, frame.t);
    if (pose && COMMAND_POSES.has(pose)) {
      this.suppressPinch(session);
      if (pose === 'fist' && hand && session.orbitAnchor) {
        // Track the palm, ignoring fingertip motion. Keep the anchor for tiny
        // steps so slow drags accumulate while stationary jitter is filtered.
        const dx = session.orbitAnchor.x - hand.center.x;
        const dy = hand.center.y - session.orbitAnchor.y;
        const distance = Math.hypot(dx, dy);
        if (distance > 0.004) {
          session.orbitAnchor = hand.center;
          // Mirror x like the preview and cap jumps from noisy landmarks.
          const gain = Math.PI * 2 * Math.min(1, 0.035 / distance);
          this.sceneCommand({ type: 'rotate', horizontal: dx * gain, vertical: dy * gain });
        }
      } else if (commandOutput.command === 'rotateView' && hand) {
        session.orbitAnchor = hand.center;
        session.completedPose = pose;
        this.update({ message: 'Move fist to rotate' });
      } else if (commandOutput.command && commandOutput.command !== 'rotateView') {
        session.completedPose = pose;
        this.runGestureCommand(commandOutput.command);
      } else if (session.completedPose !== pose) {
        this.update({
          message: commandOutput.pending
            ? COMMAND_HOLD_MESSAGE[commandOutput.pending]
            : 'Open your hand to arm gesture commands',
        });
      }
    } else {
      session.completedPose = undefined;
      this.applyPinch(session, session.machine.update(frame, now), frame.t);
    }
    window.clearTimeout(session.expiry);
    session.expiry = window.setTimeout(
      () => {
        session.expiry = undefined;
        if (session === this.session) {
          const time = performance.now();
          session.commands.loseTracking();
          session.orbitAnchor = undefined;
          session.completedPose = undefined;
          this.update({ activeGesture: undefined });
          this.applyPinch(session, session.machine.expire(time), time);
        }
      },
      MAX_FRAME_AGE_MS + 1 - (performance.now() - frame.t),
    );
  }

  private applyPinch(session: Session, output: PinchOutput, time: number): void {
    const previous = this.store.getState().gesture;
    if (output.state === 'lost' && previous !== 'lost') {
      session.losses = recent([...session.losses, time], time);
      this.updateFallback(session, time);
    }
    if (output.state === 'engaged') {
      session.grab ??= { startedAt: time, light: this.store.getState().light, peak: 0 };
      this.publish('engaged');
      if (output.delta && (output.delta.x !== 0 || output.delta.y !== 0)) {
        this.store.dispatch(mapGesture(output.delta));
        const light = this.store.getState().light;
        const start = session.grab.light;
        const movement = Math.hypot(
          angleDiff(start.azimuthDeg, light.azimuthDeg),
          light.elevationDeg - start.elevationDeg,
        );
        session.grab.peak = Math.max(session.grab.peak, movement);
      }
      this.update({ message: 'Moving light' });
      return;
    }
    const grab = session.grab;
    session.grab = undefined;
    if (grab && output.state === 'ready') {
      if (grab.peak >= MIN_MOVE_DEG) {
        this.skipPractice();
      } else if (time - grab.startedAt < BRIEF_GRAB_MS) {
        session.briefGrabs = recent([...session.briefGrabs, time], time);
        this.updateFallback(session, time);
      }
    }
    this.publish(output.state);
    const message =
      output.state === 'searching'
        ? LOOKING
        : output.state === 'lost'
          ? 'Tracking lost'
          : output.holding
            ? 'Hold the pinch'
            : output.armed
              ? 'Ready to pinch'
              : OPEN;
    this.update({ message });
  }

  private cancelGrip(): void {
    const session = this.session;
    if (!session?.thresholds || this.view.paused) return;
    session.machine.cancel();
    session.grab = undefined;
    const status = this.store.getState().gesture;
    if (status === 'engaged' || status === 'ready') {
      this.publish('ready');
      this.update({ message: OPEN });
    }
  }

  private suppressPinch(session: Session): void {
    session.machine.cancel();
    session.grab = undefined;
    this.publish('ready');
  }

  private runGestureCommand(command: Exclude<GestureCommand, 'rotateView'>): void {
    if (command === 'zoomIn' || command === 'zoomOut') {
      const direction = command === 'zoomIn' ? 'in' : 'out';
      this.sceneCommand({ type: 'zoom', direction });
      this.update({ message: 'Scene zoomed ' + direction });
      return;
    }
    const state = this.store.getState();
    if (command === 'cycleObject') {
      const id = nextValue(OBJECTS, state.selectedObjectId);
      this.store.dispatch({ type: 'selectObject', id });
      this.update({ message: `${id === 'torusKnot' ? 'Torus knot' : id} selected` });
      return;
    }
    if (command === 'cycleLightType') {
      const lightType = nextValue(LIGHT_TYPES, state.light.type);
      this.store.dispatch({ type: 'setLightType', lightType });
      this.update({ message: `${lightType} light selected` });
      return;
    }
    const id = state.selectedObjectId;
    if (!id) {
      this.update({ message: 'Select an object before changing its surface' });
      return;
    }
    if (command === 'cycleShading') {
      const shading = nextValue(SHADING_MODELS, state.surfaces[id].shading);
      this.store.dispatch({ type: 'setShading', id, shading });
      this.update({ message: `${shading} shading applied to ${id}` });
      return;
    }
    const finish = state.surfaces[id].finish === 'matte' ? 'glossy' : 'matte';
    this.store.dispatch({ type: 'setFinish', id, finish });
    this.update({ message: `${finish} finish applied to ${id}` });
  }

  private syncPause = (): void => {
    const session = this.session;
    if (!session || this.view.camera !== 'running') return;
    const paused =
      this.guideOpen ||
      (this.informationOpen && !session.capture) ||
      this.tutorOpen ||
      this.store.getState().referencePreview;
    if (paused === this.view.paused) return;
    this.stopCalibration(session);
    this.update({
      paused,
      setup: session.thresholds ? 'ready' : 'choose',
      countdown: undefined,
      calibrationStep: undefined,
      calibrationTotal: undefined,
      activeGesture: undefined,
      message: paused ? PAUSED : LOOKING,
    });
    this.resetMachine(session);
  };

  private resetMachine(session: Session): void {
    session.machine = new PinchMachine(session.thresholds);
    session.commands.reset();
    session.orbitAnchor = undefined;
    session.completedPose = undefined;
    session.grab = undefined;
    session.lastFrame = -Infinity;
    window.clearTimeout(session.expiry);
    session.expiry = undefined;
    this.publish('searching');
  }

  private updateCalibration(session: Session): void {
    const capture = session.capture;
    if (!capture || session !== this.session) return;
    const progress = capture.progress(performance.now());
    if (progress) {
      this.update({
        message: CALIBRATION_MESSAGE[progress.pose],
        countdown: progress.holding
          ? (Math.ceil(progress.remainingMs / 100) / 10).toFixed(1)
          : undefined,
        calibrationStep: progress.step,
        calibrationTotal: progress.total,
      });
      return;
    }
    const { reason, thresholds } = calibrate(capture.samples);
    this.stopCalibration(session);
    if (reason) {
      this.update({
        setup: 'choose',
        countdown: undefined,
        calibrationStep: undefined,
        calibrationTotal: undefined,
        calibrationIssue: reason,
        message: `Calibration incomplete. ${reason}`,
      });
    } else {
      this.finishSetup(session, thresholds);
    }
  }

  private stopCalibration(session: Session): void {
    session.capture = undefined;
    window.clearInterval(session.calibrationTimer);
    session.calibrationTimer = undefined;
  }

  private finishSetup(session: Session, thresholds: Readonly<PinchThresholds>): void {
    session.thresholds = thresholds;
    this.resetMachine(session);
    this.update({
      setup: 'ready',
      activeGesture: undefined,
      countdown: undefined,
      calibrationStep: undefined,
      calibrationTotal: undefined,
      calibrationIssue: undefined,
      message: LOOKING,
      practice: !session.practiceDone,
    });
  }

  private updateQuality(session: Session): void {
    const now = performance.now();
    const quality = session.camera?.trackingQuality(now);
    this.update({ quality: quality === undefined ? undefined : Math.floor(quality * 100) });
    this.updateFallback(session, now);
  }

  private updateFallback(session: Session, now: number): void {
    const fallback =
      !session.fallbackDismissed &&
      (recent(session.losses, now).length >= 3 || recent(session.briefGrabs, now).length >= 3);
    this.update({ fallback });
  }

  private stop(): void {
    const session = this.session;
    if (!session) return;
    this.session = undefined;
    session.listeners.abort();
    session.unsubscribe();
    if (session.frameCallback !== undefined) {
      session.video.cancelVideoFrameCallback(session.frameCallback);
    }
    window.clearTimeout(session.expiry);
    window.clearInterval(session.refresh);
    this.stopCalibration(session);
    session.camera?.dispose();
  }

  private fail(reason: string): void {
    this.stop();
    this.publish('unavailable');
    this.update({ ...OFF, camera: 'unavailable', message: reason });
  }

  private publish(status: GestureStatus): void {
    if (this.store.getState().gesture !== status) {
      this.store.dispatch({ type: 'setGestureStatus', status });
    }
  }

  private update(changes: Partial<GestureView>): void {
    const next = { ...this.view, ...changes };
    if (
      Object.keys(next).every((key) => {
        const field = key as keyof GestureView;
        return next[field] === this.view[field];
      })
    )
      return;
    this.view = next;
    for (const listener of this.listeners) listener();
  }
}
