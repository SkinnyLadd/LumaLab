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

export const MAX_FRAME_AGE_MS = 150;
// Require a sustained pinch because the Legion gate saw accidental engages from single-frame jitter.
export const ENGAGE_DWELL_MS = 100;
// A wrist-to-middle-MCP span under 5% of the image width is too small for a stable ratio:
// the same fingertip jitter is magnified when divided by a smaller palm span.
export const MIN_PALM_SIZE = 0.05;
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
  return palmSize >= MIN_PALM_SIZE && Number.isFinite(palmSize) && Number.isFinite(ratio)
    ? { ratio, midpoint: { x: (thumbTip.x + indexTip.x) / 2, y: (thumbTip.y + indexTip.y) / 2 } }
    : null;
}

export function pinchRatio(landmarks: readonly Point[], aspectRatio: number): number | null {
  return measureHand(landmarks, aspectRatio)?.ratio ?? null;
}

export class PinchMachine {
  private state: PinchState = 'searching';
  private armed = false;
  private lastFrame = -Infinity;
  private dwellStart: number | undefined;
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
      this.disarm();
      this.armed = true;
      return { state: this.state, delta: null };
    }

    if (this.state !== 'engaged') {
      this.state = 'ready';
      if (!this.armed || hand.ratio >= this.thresholds.engage) {
        this.dwellStart = undefined;
        return { state: this.state, delta: null };
      }

      this.dwellStart ??= frame.t;
      if (frame.t - this.dwellStart < ENGAGE_DWELL_MS) {
        return { state: this.state, delta: null };
      }

      this.state = 'engaged';
      this.armed = false;
      this.dwellStart = undefined;
      // Seed from the frame that completes the dwell. Motion during the dwell never moves the light.
      this.xFilter.reset();
      this.yFilter.reset();
    }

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

  cancel(): void {
    if (this.state === 'engaged') this.state = 'ready';
    this.disarm();
  }

  // The caller also checks this on page ticks so a stalled feed behaves like tracking loss.
  expire(now: number): PinchOutput {
    if (now - this.lastFrame > MAX_FRAME_AGE_MS) return this.loseHand();
    return { state: this.state, delta: null };
  }

  private loseHand(): PinchOutput {
    if (this.state !== 'searching') this.state = 'lost';
    this.disarm();
    return { state: this.state, delta: null };
  }

  private disarm(): void {
    this.armed = false;
    this.dwellStart = undefined;
    this.previous = null;
  }
}
