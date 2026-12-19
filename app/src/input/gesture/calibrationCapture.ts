import { MAX_FRAME_AGE_MS, pinchRatio, type GestureFrame } from './pinchMachine';
import type { CalibrationSample, CalibrationSamples } from './calibration';

export const CALIBRATION_POSE_MS = 1500;
const SETTLE_MS = 300;

export class CalibrationCapture {
  private readonly open: CalibrationSample[] = [];
  private readonly pinched: CalibrationSample[] = [];
  private lastFrame = -Infinity;

  constructor(private readonly startedAt: number) {}

  progress(now: number) {
    const elapsed = now - this.startedAt;
    if (!Number.isFinite(elapsed) || elapsed < 0 || elapsed >= 2 * CALIBRATION_POSE_MS) return null;
    const pose = elapsed < CALIBRATION_POSE_MS ? 'open' : 'pinched';
    const remainingMs = (pose === 'open' ? CALIBRATION_POSE_MS : 2 * CALIBRATION_POSE_MS) - elapsed;
    return { pose, remainingMs } as const;
  }

  record(frame: GestureFrame, now: number): void {
    if (
      !Number.isFinite(now) ||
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
    if (!progress || CALIBRATION_POSE_MS - progress.remainingMs < SETTLE_MS || 'none' in frame)
      return;
    const ratio = pinchRatio(frame.landmarks, frame.aspectRatio);
    if (ratio !== null) this[progress.pose].push({ t: frame.t, ratio });
  }

  get samples(): CalibrationSamples {
    return { open: this.open, pinched: this.pinched };
  }
}
