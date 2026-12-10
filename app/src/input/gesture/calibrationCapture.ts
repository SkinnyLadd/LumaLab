import { MAX_FRAME_AGE_MS, pinchRatio, type GestureFrame } from './pinchMachine';
import type { CalibrationSamples } from './calibration';

export const CALIBRATION_POSE_MS = 1500;

export class CalibrationCapture {
  private readonly open: number[] = [];
  private readonly pinched: number[] = [];
  private lastFrame = -Infinity;

  constructor(private readonly startedAt: number) {}

  progress(now: number) {
    const elapsed = now - this.startedAt;
    if (elapsed >= 2 * CALIBRATION_POSE_MS) return null;
    const pose = elapsed < CALIBRATION_POSE_MS ? 'open' : 'pinched';
    const remainingMs = (pose === 'open' ? CALIBRATION_POSE_MS : 2 * CALIBRATION_POSE_MS) - elapsed;
    return { pose, remainingMs } as const;
  }

  record(frame: GestureFrame, now: number): void {
    if (
      !Number.isFinite(frame.t) ||
      frame.t < this.startedAt ||
      frame.t <= this.lastFrame ||
      frame.t > now ||
      now - frame.t > MAX_FRAME_AGE_MS
    ) {
      return;
    }
    this.lastFrame = frame.t;

    // Use the capture timestamp so a frame processed across a pose boundary stays in its own pose.
    const progress = this.progress(frame.t);
    if (!progress || 'none' in frame) return;
    const ratio = pinchRatio(frame.landmarks, frame.aspectRatio);
    if (ratio !== null) this[progress.pose].push(ratio);
  }

  get samples(): CalibrationSamples {
    return { open: this.open, pinched: this.pinched };
  }
}
