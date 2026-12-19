export interface PinchThresholds {
  engage: number;
  release: number;
}

export interface CalibrationSample {
  t: number;
  ratio: number;
}

export interface CalibrationSamples {
  open: readonly CalibrationSample[];
  pinched: readonly CalibrationSample[];
}

export const DEFAULT_THRESHOLDS: Readonly<PinchThresholds> = Object.freeze({
  engage: 0.25,
  release: 0.4,
});

const MIN_SAMPLES = 8;
const MIN_SAMPLE_SPAN_MS = 500;
const MIN_POSE_GAP = 0.24;
const MIN_HYSTERESIS = 0.08;

function poseBounds(samples: readonly CalibrationSample[]) {
  // Capture supplies samples in frame order. Check the count and timing together so a
  // short burst of valid tracking cannot qualify as a steady pose.
  const valid = samples.filter(
    ({ t, ratio }) => Number.isFinite(t) && Number.isFinite(ratio) && ratio >= 0,
  );
  const first = valid[0];
  const last = valid.at(-1);
  if (valid.length < MIN_SAMPLES || !first || !last || last.t - first.t < MIN_SAMPLE_SPAN_MS) {
    return null;
  }

  const ratios = valid.map(({ ratio }) => ratio).sort((a, b) => a - b);
  // Use the nearest observed value at each percentile. At eight samples one extreme value
  // on either end cannot set the corresponding boundary.
  const low = ratios[Math.round((ratios.length - 1) * 0.1)];
  const high = ratios[Math.round((ratios.length - 1) * 0.9)];
  return low === undefined || high === undefined ? null : { low, high };
}

export function calibrate(samples: CalibrationSamples): {
  thresholds: Readonly<PinchThresholds>;
  reason: string | null;
} {
  const open = poseBounds(samples.open);
  const pinched = poseBounds(samples.pinched);
  if (!open || !pinched) {
    const pose = open ? 'pinched hand' : pinched ? 'open hand' : 'both poses';
    return { thresholds: DEFAULT_THRESHOLDS, reason: `Too few steady samples for ${pose}.` };
  }
  // Use the minimum pose separation as the maximum central spread of either pose.
  if (open.high - open.low > MIN_POSE_GAP || pinched.high - pinched.low > MIN_POSE_GAP) {
    return { thresholds: DEFAULT_THRESHOLDS, reason: 'Hand poses varied too much.' };
  }
  const gap = open.low - pinched.high;
  if (gap + Number.EPSILON < MIN_POSE_GAP) {
    return { thresholds: DEFAULT_THRESHOLDS, reason: 'Open and pinched poses were too similar.' };
  }

  const engage = Math.min(0.4, pinched.high + gap / 5);
  const release = Math.min(0.65, Math.max(pinched.high + gap / 2, engage + MIN_HYSTERESIS));
  if (
    engage <= pinched.high ||
    release >= open.low ||
    release - engage + Number.EPSILON < MIN_HYSTERESIS
  ) {
    return {
      thresholds: DEFAULT_THRESHOLDS,
      reason: 'The poses could not support safe thresholds.',
    };
  }
  return { thresholds: { engage, release }, reason: null };
}
