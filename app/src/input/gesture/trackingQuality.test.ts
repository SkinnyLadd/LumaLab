import { describe, expect, it } from 'vitest';
import { TrackingQuality } from './trackingQuality';

describe('TrackingQuality', () => {
  it('divides hand frames by all sampled frames in the last two seconds', () => {
    const quality = new TrackingQuality();
    expect(quality.current(0)).toBeUndefined();
    expect(quality.average).toBeUndefined();
    quality.record(0, true);
    quality.record(500, true);
    quality.record(1000, false);
    quality.record(1999, false);
    expect(quality.current(1999)).toBe(0.5);
    expect(quality.current(2000)).toBeCloseTo(1 / 3);
    expect(quality.current(2500)).toBe(0);
    expect(quality.current(3999)).toBeUndefined();
    expect(quality.average).toBe(0.5);
  });

  it('clears the rolling window between camera sessions while keeping the trial average', () => {
    const quality = new TrackingQuality();
    quality.record(100, true);
    quality.resetWindow();
    quality.record(200, false);
    expect(quality.current(200)).toBe(0);
    expect(quality.average).toBe(0.5);
  });
});
