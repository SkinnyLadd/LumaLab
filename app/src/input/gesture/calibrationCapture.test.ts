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
    expect(capture.progress(100)).toEqual({ pose: 'open', remainingMs: 1500 });
    expect(capture.progress(1599)).toEqual({ pose: 'open', remainingMs: 1 });
    expect(capture.progress(1600)).toEqual({ pose: 'pinched', remainingMs: 1500 });
    expect(capture.progress(3099)).toEqual({ pose: 'pinched', remainingMs: 1 });
    expect(capture.progress(3100)).toBeNull();
  });

  it('uses frame timestamps to collect only fresh, valid samples in their pose intervals', () => {
    const capture = new CalibrationCapture(100);
    capture.record(hand(80, 0.8), 100);
    capture.record(hand(100, 0.75), 100);
    capture.record(hand(200, 0.4), 351);
    capture.record(hand(1599, 0.625), 1610);
    capture.record(hand(1599, 0.1), 1610);
    capture.record(hand(1580, 0.1), 1610);
    capture.record(hand(1600, 0.125), 1610);
    capture.record({ none: true, t: 2000 }, 2000);
    capture.record(hand(2100, 0.1, 0.02), 2100);
    capture.record(hand(2500, 0.5), 2499);
    capture.record(hand(3100, 0.4), 3110);
    expect(capture.samples).toEqual({ open: [0.75, 0.625], pinched: [0.125] });
    expect(calibrate(capture.samples)).not.toBe(DEFAULT_THRESHOLDS);
  });

  it('leaves a pose empty without a visible hand and uses default thresholds', () => {
    const capture = new CalibrationCapture(0);
    capture.record({ none: true, t: 10 }, 10);
    capture.record(hand(1600, 0.125), 1600);
    expect(capture.samples.open).toEqual([]);
    expect(calibrate(capture.samples)).toBe(DEFAULT_THRESHOLDS);
  });
});
