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
  delta: Point | null;
}

const MAX_FRAME_AGE_MS = 150;
const FILTER_OPTIONS = { minCutoff: 1, beta: 8, dCutoff: 1 };

function measureHand(landmarks: readonly Point[], aspectRatio: number) {
  const wrist = landmarks[0];
  const thumbTip = landmarks[4];
  const indexTip = landmarks[8];
  const middleMcp = landmarks[9];
  if (
    !wrist ||
    !thumbTip ||
    !indexTip ||
    !middleMcp ||
    !Number.isFinite(aspectRatio) ||
    aspectRatio <= 0
  ) {
    return null;
  }

  // Compare projected distances in width units. MediaPipe normalizes y by image height.
  const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, (a.y - b.y) / aspectRatio);
  const palmSize = distance(wrist, middleMcp);
  const ratio = distance(thumbTip, indexTip) / palmSize;
  return palmSize > 0.0001 && Number.isFinite(ratio)
    ? { ratio, midpoint: { x: (thumbTip.x + indexTip.x) / 2, y: (thumbTip.y + indexTip.y) / 2 } }
    : null;
}

export class PinchMachine {
  private state: PinchState = 'searching';
  private armed = false;
  private lastFrame = -Infinity;
  private previous: Point | null = null;
  private readonly xFilter = new OneEuroFilter(FILTER_OPTIONS);
  private readonly yFilter = new OneEuroFilter(FILTER_OPTIONS);

  constructor(private readonly thresholds: Readonly<PinchThresholds> = DEFAULT_THRESHOLDS) {}

  update(frame: GestureFrame, now: number): PinchOutput {
    if (
      !Number.isFinite(now) ||
      !Number.isFinite(frame.t) ||
      frame.t > now ||
      now - frame.t > MAX_FRAME_AGE_MS ||
      frame.t <= this.lastFrame
    ) {
      return { state: this.state, delta: null };
    }

    this.expire(frame.t);
    this.lastFrame = frame.t;
    const hand = 'landmarks' in frame ? measureHand(frame.landmarks, frame.aspectRatio) : null;
    if (!hand) return this.loseHand();

    if (hand.ratio > this.thresholds.release) {
      this.state = 'ready';
      this.armed = true;
      this.previous = null;
    } else if (this.armed && hand.ratio < this.thresholds.engage) {
      this.state = 'engaged';
      this.armed = false;
      // Seed both filters with the new pinch so the first sample emits no movement.
      this.xFilter.reset();
      this.yFilter.reset();
    } else if (this.state !== 'engaged') {
      this.state = 'ready';
    }

    if (this.state !== 'engaged') return { state: this.state, delta: null };
    const point = {
      x: this.xFilter.update(hand.midpoint.x, frame.t),
      y: this.yFilter.update(hand.midpoint.y, frame.t),
    };
    const delta = this.previous
      ? { x: point.x - this.previous.x, y: point.y - this.previous.y }
      : null;
    this.previous = point;
    return { state: this.state, delta };
  }

  // The caller also checks this on page ticks so a stalled feed behaves like tracking loss.
  expire(now: number): PinchOutput {
    if (now - this.lastFrame > MAX_FRAME_AGE_MS) return this.loseHand();
    return { state: this.state, delta: null };
  }

  private loseHand(): PinchOutput {
    if (this.state !== 'searching') this.state = 'lost';
    this.armed = false;
    this.previous = null;
    return { state: this.state, delta: null };
  }
}
