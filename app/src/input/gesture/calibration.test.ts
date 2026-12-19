import { expect, it } from 'vitest';
import { calibrate, DEFAULT_THRESHOLDS } from './calibration';

function pose(...ratios: number[]) {
  return ratios.map((ratio, i) => ({ ratio, t: 100 * i }));
}

function steady(ratio: number) {
  return pose(...Array<number>(8).fill(ratio));
}

it('uses the nearest observed 90th and 10th percentiles at the minimum sample count', () => {
  const open = Object.freeze(pose(0.9, 1.3, 0.82, 0.9, 0.91, 0.89, 0.92, 0.02));
  const pinched = pose(0.14, 0.13, 0.12, 0.18, 0.16, 0.15, 0.01, 0.95);
  const result = calibrate({ open, pinched });
  expect(result.reason).toBeNull();
  expect(result.thresholds.engage).toBeCloseTo(0.18 + 0.64 / 5);
  expect(result.thresholds.release).toBeCloseTo(0.18 + 0.64 / 2);
  expect(open[0]?.ratio).toBe(0.9);
});

it('retains the minimum hysteresis width at an exact minimum pose gap', () => {
  const result = calibrate({ open: steady(0.42), pinched: steady(0.18) });
  expect(result.reason).toBeNull();
  expect(result.thresholds.engage).toBeCloseTo(0.228);
  expect(result.thresholds.release).toBeCloseTo(0.308);
  expect(result.thresholds.release - result.thresholds.engage).toBeCloseTo(0.08);
});

it('caps both thresholds when the calibrated poses still contain them', () => {
  expect(calibrate({ open: steady(1.2), pinched: steady(0.32) })).toEqual({
    reason: null,
    thresholds: { engage: 0.4, release: 0.65 },
  });
  expect(calibrate({ open: steady(1.2), pinched: steady(0.4) })).toEqual({
    reason: 'The poses could not support safe thresholds.',
    thresholds: DEFAULT_THRESHOLDS,
  });
});

it('rejects reversed, overlapping, narrow and variable poses with a distinct reason', () => {
  for (const [open, pinched] of [
    [steady(0.1), steady(0.8)],
    [pose(0.3, 0.45, 0.45, 0.45, 0.45, 0.45, 0.45, 0.45), steady(0.42)],
    [steady(0.419), steady(0.18)],
  ] as const) {
    expect(calibrate({ open, pinched })).toEqual({
      thresholds: DEFAULT_THRESHOLDS,
      reason: 'Open and pinched poses were too similar.',
    });
  }
  expect(
    calibrate({ open: pose(0.8, 0.8, 0.85, 0.9, 1.2, 1.15, 1.1, 1.1), pinched: steady(0.18) }),
  ).toEqual({ thresholds: DEFAULT_THRESHOLDS, reason: 'Hand poses varied too much.' });
});

it('requires eight valid samples spanning at least 500 ms in each pose', () => {
  const open = steady(0.85);
  const pinched = steady(0.18);
  expect(calibrate({ open: open.slice(0, 7), pinched }).thresholds).toBe(DEFAULT_THRESHOLDS);
  expect(calibrate({ open, pinched: [{ t: 0, ratio: 0.18 }] }).thresholds).toBe(DEFAULT_THRESHOLDS);
  expect(
    calibrate({ open: [...open.slice(0, 7), { t: 700, ratio: NaN }], pinched }).thresholds,
  ).toBe(DEFAULT_THRESHOLDS);

  const atBoundary = pinched.map(({ ratio }, i) => ({ ratio, t: Math.min(500, i * 75) }));
  expect(calibrate({ open, pinched: atBoundary }).reason).toBeNull();
  const tooShort = atBoundary.map(({ ratio, t }) => ({ ratio, t: t * 0.998 }));
  expect(calibrate({ open, pinched: tooShort }).thresholds).toBe(DEFAULT_THRESHOLDS);
});
