export interface PinchThresholds {
  engage: number;
  release: number;
}

export interface CalibrationSamples {
  open: readonly number[];
  pinched: readonly number[];
}

export const DEFAULT_THRESHOLDS: Readonly<PinchThresholds> = Object.freeze({
  engage: 0.25,
  release: 0.4,
});

function medianRatio(values: readonly number[]): number | undefined {
  const sorted = values
    .filter((ratio) => Number.isFinite(ratio) && ratio >= 0)
    .toSorted((a, b) => a - b);
  const lower = sorted[Math.floor((sorted.length - 1) / 2)];
  const upper = sorted[Math.floor(sorted.length / 2)];
  return lower === undefined || upper === undefined ? undefined : lower + (upper - lower) / 2;
}

export function calibrate(samples: CalibrationSamples): Readonly<PinchThresholds> {
  const open = medianRatio(samples.open);
  const pinched = medianRatio(samples.pinched);
  const gap = 0.08;
  // The middle third between the pose medians is the hysteresis band. Medians resist outliers.
  if (open === undefined || pinched === undefined || open - pinched < 3 * gap) {
    return DEFAULT_THRESHOLDS;
  }
  const engage = Math.min(0.55, Math.max(0.1, pinched + (open - pinched) / 3));
  const release = Math.min(0.85, Math.max(engage + gap, open - (open - pinched) / 3));
  // Clamping can put a threshold outside the observed gap for implausible samples.
  return pinched < engage && release < open ? { engage, release } : DEFAULT_THRESHOLDS;
}
