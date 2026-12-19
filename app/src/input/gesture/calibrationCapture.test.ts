import { describe, expect, it } from 'vitest';
import { calibrate, DEFAULT_THRESHOLDS } from './calibration';
import { CalibrationCapture } from './calibrationCapture';

function hand(t: number, ratio: number, palm = 0.25) {
  const landmarks = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5 }));
  landmarks[0] = { x: 0.5, y: 0.5 + palm };
  landmarks[4] = { x: 0.5 - (ratio * palm) / 2, y: 0.5 };
  landmarks[8] = { x: 0.5 + (ratio * palm) / 2, y: 0.5 };
  return { t, landmarks, aspectRatio: 1 };
}

describe('CalibrationCapture', () => {
  it('switches poses at 1.5 s and ends at 3 s', () => {
    const capture = new CalibrationCapture(100);
    expect(capture.progress(90)).toBeNull();
    expect(capture.progress(100)).toEqual({ pose: 'open', remainingMs: 1500 });
    expect(capture.progress(1599)).toEqual({ pose: 'open', remainingMs: 1 });
    expect(capture.progress(1600)).toEqual({ pose: 'pinched', remainingMs: 1500 });
    expect(capture.progress(3099)).toEqual({ pose: 'pinched', remainingMs: 1 });
    expect(capture.progress(3100)).toBeNull();
  });

  it('uses capture timestamps and keeps only fresh, valid, distinct samples after each settling interval', () => {
    const capture = new CalibrationCapture(100);
    capture.record(hand(80, 0.8), 100);
    capture.record(hand(399, 0.75), 399);
    capture.record(hand(400, 0.75), 400);
    capture.record(hand(550, 0.5), 701);
    capture.record(hand(1599, 0.625), 1610);
    capture.record(hand(1599, 0.1), 1610);
    capture.record(hand(1580, 0.1), 1610);
    capture.record(hand(1899, 0.125), 1899);
    capture.record(hand(1900, 0.125), 1900);
    capture.record({ none: true, t: 2000 }, 2000);
    capture.record(hand(2100, 0.1, 0.02), 2100);
    capture.record(hand(2500, 0.5), 2499);
    capture.record(hand(3099, 0.125), 3110);
    capture.record(hand(3100, 0.4), 3110);
    expect(capture.samples).toEqual({
      open: [
        { t: 400, ratio: 0.75 },
        { t: 1599, ratio: 0.625 },
      ],
      pinched: [
        { t: 1900, ratio: 0.125 },
        { t: 3099, ratio: 0.125 },
      ],
    });
    expect(calibrate(capture.samples).thresholds).toBe(DEFAULT_THRESHOLDS);
  });

  it.each([15, 30])('can retry after an interrupted capture and calibrate at %s Hz', (hz) => {
    const interrupted = new CalibrationCapture(0);
    for (let t = 0; t < 1300; t += 1000 / hz) interrupted.record(hand(t, 0.85), t);
    expect(calibrate(interrupted.samples)).toEqual({
      thresholds: DEFAULT_THRESHOLDS,
      reason: 'Too few steady samples for pinched hand.',
    });

    const retry = new CalibrationCapture(4000);
    for (let elapsed = 0; elapsed < 3000; elapsed += 1000 / hz) {
      const t = 4000 + elapsed;
      retry.record(hand(t, elapsed < 1500 ? 0.85 : 0.18), t);
    }
    const result = calibrate(retry.samples);
    expect(result.reason).toBeNull();
    expect(result.thresholds.engage).toBeCloseTo(0.314);
    expect(result.thresholds.release).toBeCloseTo(0.515);
  });
});
