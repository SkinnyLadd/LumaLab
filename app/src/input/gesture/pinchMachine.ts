import { DEFAULT_THRESHOLDS, type PinchThresholds } from './calibration';
import { OneEuroFilter } from './oneEuroFilter';

export interface Point {
  x: number;
  y: number;
}

export type GestureFrame =
  { landmarks: readonly Point[]; aspectRatio: number; t: number } | { none: true; t: number };

export type PinchState = 'searching' | 'ready' | 'engaged' | 'lost';

export interface PinchOutput {
  state: PinchState;
  armed: boolean;
  holding: boolean;
  delta: Point | null;
}

export const MAX_FRAME_AGE_MS = 150;
export const OPEN_DWELL_MS = 150;
export const ENGAGE_DWELL_MS = 160;
const MIN_DWELL_FRAMES = 3;
// A wrist-to-middle-MCP span under 5% of the image width magnifies fingertip jitter.
export const MIN_PALM_SIZE = 0.05;
const FILTER_OPTIONS = { minCutoff: 1, beta: 8, dCutoff: 1 };

function isFinitePoint(point: Point | undefined): point is Point {
  return !!point && Number.isFinite(point.x) && Number.isFinite(point.y);
}

export function measureHand(landmarks: readonly Point[], aspectRatio: number) {
  const wrist = landmarks[0];
  const thumbTip = landmarks[4];
  const indexMcp = landmarks[5];
  const indexTip = landmarks[8];
  const middleMcp = landmarks[9];
  const ringMcp = landmarks[13];
  const littleMcp = landmarks[17];
  if (
    !isFinitePoint(wrist) ||
    !isFinitePoint(thumbTip) ||
    !isFinitePoint(indexMcp) ||
    !isFinitePoint(indexTip) ||
    !isFinitePoint(middleMcp) ||
    !isFinitePoint(ringMcp) ||
    !isFinitePoint(littleMcp) ||
    !Number.isFinite(aspectRatio) ||
    aspectRatio <= 0
  ) {
    return null;
  }

  // Compare projected distances in width units. MediaPipe normalizes y by image height.
  const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, (a.y - b.y) / aspectRatio);
  const palmSize = distance(wrist, middleMcp);
  const ratio = distance(thumbTip, indexTip) / palmSize;
  // The wrist and knuckle bases anchor translation. Opening the fingertips can change
  // the pinch ratio without changing the point that moves the light.
  const center = {
    x: (wrist.x + indexMcp.x + middleMcp.x + ringMcp.x + littleMcp.x) / 5,
    y: (wrist.y + indexMcp.y + middleMcp.y + ringMcp.y + littleMcp.y) / 5,
  };
  return palmSize >= MIN_PALM_SIZE &&
    Number.isFinite(palmSize) &&
    Number.isFinite(ratio) &&
    isFinitePoint(center)
    ? { ratio, center }
    : null;
}

export function pinchRatio(landmarks: readonly Point[], aspectRatio: number): number | null {
  return measureHand(landmarks, aspectRatio)?.ratio ?? null;
}

interface Dwell {
  startedAt: number;
  frames: number;
}

export class PinchMachine {
  private state: PinchState = 'searching';
  private armed = false;
  private lastFrame = -Infinity;
  private openDwell: Dwell | undefined;
  private engageDwell: Dwell | undefined;
  private previous: Point | null = null;
  private readonly xFilter = new OneEuroFilter(FILTER_OPTIONS);
  private readonly yFilter = new OneEuroFilter(FILTER_OPTIONS);

  constructor(private readonly thresholds: Readonly<PinchThresholds> = DEFAULT_THRESHOLDS) {}

  update(frame: GestureFrame, now: number): PinchOutput {
    if (!Number.isFinite(now)) return this.output();
    if (
      !Number.isFinite(frame.t) ||
      frame.t > now ||
      now - frame.t > MAX_FRAME_AGE_MS ||
      frame.t <= this.lastFrame
    ) {
      return this.expire(now);
    }

    this.expire(frame.t);
    this.lastFrame = frame.t;
    const hand = 'landmarks' in frame ? measureHand(frame.landmarks, frame.aspectRatio) : null;
    if (!hand) return this.loseHand();

    if (hand.ratio > this.thresholds.release) {
      if (this.state === 'engaged') this.disarm();
      this.state = 'ready';
      this.engageDwell = undefined;
      if (!this.armed) {
        this.openDwell ??= { startedAt: frame.t, frames: 0 };
        this.openDwell.frames += 1;
        if (
          this.openDwell.frames >= MIN_DWELL_FRAMES &&
          frame.t - this.openDwell.startedAt >= OPEN_DWELL_MS
        ) {
          this.armed = true;
          this.openDwell = undefined;
        }
      }
      return this.output();
    }

    this.openDwell = undefined;
    if (this.state !== 'engaged') {
      this.state = 'ready';
      if (!this.armed || hand.ratio >= this.thresholds.engage) {
        this.engageDwell = undefined;
        return this.output();
      }

      this.engageDwell ??= { startedAt: frame.t, frames: 0 };
      this.engageDwell.frames += 1;
      if (
        this.engageDwell.frames < MIN_DWELL_FRAMES ||
        frame.t - this.engageDwell.startedAt < ENGAGE_DWELL_MS
      ) {
        return this.output();
      }

      this.state = 'engaged';
      this.disarm();
      // Seed from the completing frame. All motion from preparation is discarded.
    }

    const point = {
      x: this.xFilter.update(hand.center.x, frame.t),
      y: this.yFilter.update(hand.center.y, frame.t),
    };
    const delta = this.previous
      ? { x: point.x - this.previous.x, y: point.y - this.previous.y }
      : null;
    this.previous = point;
    return this.output(delta);
  }

  cancel(): void {
    if (this.state === 'engaged') this.state = 'ready';
    this.disarm();
  }

  // The caller also checks this on page ticks so a stalled feed behaves like tracking loss.
  expire(now: number): PinchOutput {
    if (now - this.lastFrame > MAX_FRAME_AGE_MS) return this.loseHand();
    return this.output();
  }

  private loseHand(): PinchOutput {
    if (this.state !== 'searching') this.state = 'lost';
    this.disarm();
    return this.output();
  }

  private disarm(): void {
    this.armed = false;
    this.openDwell = undefined;
    this.engageDwell = undefined;
    this.previous = null;
    this.xFilter.reset();
    this.yFilter.reset();
  }

  private output(delta: Point | null = null): PinchOutput {
    return { state: this.state, armed: this.armed, holding: this.engageDwell !== undefined, delta };
  }
}
