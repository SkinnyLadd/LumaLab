import { expect, it } from 'vitest';
import { calibrate, DEFAULT_THRESHOLDS } from './calibration';

it('derives thresholds from robust per-pose medians without changing inputs', () => {
  const open = Object.freeze([0.6, 10, 0.5]);
  const result = calibrate({ open, pinched: [0.1, 0.12, 0.01, -1, Infinity, NaN] });
  expect(result.engage).toBeCloseTo(0.1 + 0.5 / 3);
  expect(result.release).toBeCloseTo(0.6 - 0.5 / 3);
});

it('bounds derived thresholds and keeps a hysteresis band', () => {
  expect(calibrate({ open: [20], pinched: [0.02] })).toEqual({ engage: 0.55, release: 0.85 });
  const result = calibrate({ open: [0.25], pinched: [0] });
  expect(result.engage).toBe(0.1);
  expect(result.release - result.engage).toBeCloseTo(0.08);
});

it('uses defaults for missing, overlapping, reversed or implausible samples', () => {
  for (const samples of [
    { open: [], pinched: [0.2] },
    { open: [0.4], pinched: [0.35] },
    { open: [0.4], pinched: [0.7] },
    { open: [20], pinched: [10] },
  ]) {
    expect(calibrate(samples)).toEqual(DEFAULT_THRESHOLDS);
  }
});
