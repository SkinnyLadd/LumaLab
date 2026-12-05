import { describe, expect, it } from 'vitest';
import { OneEuroFilter } from './oneEuroFilter';

const options = { minCutoff: 1, beta: 8, dCutoff: 1 };

describe('OneEuroFilter', () => {
  it('reduces high-frequency jitter at rest', () => {
    const filter = new OneEuroFilter(options);
    let squaredError = 0;
    for (let i = 0; i < 120; i += 1) {
      const raw = 0.5 + (i % 2 === 0 ? 0.01 : -0.01);
      squaredError += (filter.update(raw, i * (1000 / 30)) - 0.5) ** 2;
    }
    expect(Math.sqrt(squaredError / 120)).toBeLessThan(0.003);
  });

  it('lags less than the fixed low cutoff on a generated fast ramp', () => {
    const adaptive = new OneEuroFilter(options);
    const fixed = new OneEuroFilter({ ...options, beta: 0 });
    adaptive.update(0, 0);
    fixed.update(0, 0);
    let adaptiveError = 0;
    let fixedError = 0;
    for (let i = 1; i <= 12; i += 1) {
      const raw = i / 12;
      const t = i * (1000 / 30);
      adaptiveError = raw - adaptive.update(raw, t);
      fixedError = raw - fixed.update(raw, t);
    }
    expect(adaptiveError).toBeLessThan(0.05);
    expect(adaptiveError).toBeLessThan(fixedError * 0.25);
  });

  it('honors elapsed time, ignores invalid and backward samples and resets to a new baseline', () => {
    const filter = new OneEuroFilter({ ...options, beta: 0 });
    expect(filter.update(0, 100)).toBe(0);
    expect(filter.update(1, NaN)).toBe(0);
    expect(filter.update(1, 100)).toBe(0);
    expect(filter.update(1, 99)).toBe(0);
    expect(filter.update(1, 200)).toBeCloseTo(0.1 / (0.1 + 1 / (2 * Math.PI)));
    filter.reset();
    expect(filter.update(0.7, 20)).toBe(0.7);
    expect(() => new OneEuroFilter({ ...options, dCutoff: 0 })).toThrow(RangeError);
  });
});
