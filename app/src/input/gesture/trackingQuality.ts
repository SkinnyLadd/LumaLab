const WINDOW_MS = 2000;
export const LOW_TRACKING_QUALITY = 0.6;

export class TrackingQuality {
  private frames: { t: number; hasHand: boolean }[] = [];
  private windowHands = 0;
  private totalFrames = 0;
  private totalHands = 0;

  record(t: number, hasHand: boolean): void {
    this.frames.push({ t, hasHand });
    this.totalFrames += 1;
    if (hasHand) {
      this.totalHands += 1;
      this.windowHands += 1;
    }
    this.current(t);
  }

  current(now: number): number | undefined {
    // The fixed window contains only sampled frames. Its denominator shrinks when inference stalls.
    while (this.frames[0] && this.frames[0].t <= now - WINDOW_MS) {
      if (this.frames.shift()?.hasHand) this.windowHands -= 1;
    }
    return this.frames.length ? this.windowHands / this.frames.length : undefined;
  }

  get average(): number | undefined {
    return this.totalFrames ? this.totalHands / this.totalFrames : undefined;
  }

  resetWindow(): void {
    this.frames = [];
    this.windowHands = 0;
  }
}
