import { MAX_FRAME_AGE_MS, pinchRatio, type GestureFrame } from './pinchMachine';
import type { CalibrationSample, CalibrationSamples } from './calibration';
import { classifyCommandPose } from './poseClassifier';

export const CALIBRATION_HOLD_MS = 800;
export const MIN_CALIBRATION_FRAMES = 8;
export const CALIBRATION_STEPS = [
  'open',
  'pinched',
  'point',
  'thumbsUp',
  'victory',
  'threeFingers',
  'fist',
  'rock',
  'shaka',
] as const;

export type CalibrationPose = (typeof CALIBRATION_STEPS)[number];

interface Hold {
  startedAt: number;
  frames: number;
  samples: CalibrationSample[];
}

export interface CalibrationProgress {
  pose: CalibrationPose;
  step: number;
  total: number;
  holding: boolean;
  remainingMs: number;
}

export class CalibrationCapture {
  private readonly open: CalibrationSample[] = [];
  private readonly pinched: CalibrationSample[] = [];
  private lastFrame = -Infinity;
  private stepIndex = 0;
  private hold: Hold | undefined;

  constructor(private readonly startedAt: number) {}

  progress(now: number): CalibrationProgress | null {
    const pose = CALIBRATION_STEPS[this.stepIndex];
    if (!pose || !Number.isFinite(now) || now < this.startedAt) return null;
    if (now - this.lastFrame > MAX_FRAME_AGE_MS) this.hold = undefined;
    const elapsed = this.hold ? Math.max(0, now - this.hold.startedAt) : 0;
    return {
      pose,
      step: this.stepIndex + 1,
      total: CALIBRATION_STEPS.length,
      holding: this.hold !== undefined,
      remainingMs: Math.max(0, CALIBRATION_HOLD_MS - elapsed),
    };
  }

  record(frame: GestureFrame, now: number): { advanced: boolean; complete: boolean } {
    if (
      !Number.isFinite(now) ||
      !Number.isFinite(frame.t) ||
      frame.t < this.startedAt ||
      frame.t <= this.lastFrame ||
      frame.t > now ||
      now - frame.t > MAX_FRAME_AGE_MS
    ) {
      return { advanced: false, complete: this.complete };
    }
    if (frame.t - this.lastFrame > MAX_FRAME_AGE_MS) this.hold = undefined;
    this.lastFrame = frame.t;

    const pose = CALIBRATION_STEPS[this.stepIndex];
    if (!pose || !('landmarks' in frame)) {
      this.hold = undefined;
      return { advanced: false, complete: this.complete };
    }
    const ratio = pinchRatio(frame.landmarks, frame.aspectRatio);
    const classified = classifyCommandPose(frame.landmarks, frame.aspectRatio);
    const matches = pose === 'pinched' ? ratio !== null && ratio <= 0.55 : classified === pose;
    if (!matches) {
      this.hold = undefined;
      return { advanced: false, complete: false };
    }

    this.hold ??= { startedAt: frame.t, frames: 0, samples: [] };
    this.hold.frames += 1;
    if ((pose === 'open' || pose === 'pinched') && ratio !== null) {
      this.hold.samples.push({ t: frame.t, ratio });
    }
    if (
      this.hold.frames < MIN_CALIBRATION_FRAMES ||
      frame.t - this.hold.startedAt < CALIBRATION_HOLD_MS
    ) {
      return { advanced: false, complete: false };
    }

    if (pose === 'open') this.open.push(...this.hold.samples);
    if (pose === 'pinched') this.pinched.push(...this.hold.samples);
    this.stepIndex += 1;
    this.hold = undefined;
    return { advanced: true, complete: this.complete };
  }

  get complete(): boolean {
    return this.stepIndex >= CALIBRATION_STEPS.length;
  }

  get samples(): CalibrationSamples {
    return { open: this.open, pinched: this.pinched };
  }
}
