export interface OneEuroOptions {
  minCutoff: number;
  beta: number;
  dCutoff: number;
}

// Casiez, Roussel and Vogel, CHI 2012. https://doi.org/10.1145/2207676.2208639
function lowPass(previous: number, current: number, cutoffHz: number, dt: number): number {
  // An RC low-pass has time constant tau = 1/(2πf). Each sample gets weight dt/(dt+tau).
  const tau = 1 / (2 * Math.PI * cutoffHz);
  return previous + (dt / (dt + tau)) * (current - previous);
}

export class OneEuroFilter {
  private sample: { t: number; raw: number; value: number; velocity: number } | undefined;

  constructor(private readonly options: Readonly<OneEuroOptions>) {
    const { minCutoff, beta, dCutoff } = options;
    if (
      ![minCutoff, beta, dCutoff].every(Number.isFinite) ||
      minCutoff <= 0 ||
      beta < 0 ||
      dCutoff <= 0
    ) {
      throw new RangeError('One Euro requires positive cutoffs and a nonnegative beta.');
    }
  }

  update(raw: number, t: number): number {
    const previous = this.sample;
    if (!Number.isFinite(raw) || !Number.isFinite(t)) return previous?.value ?? 0;
    if (!previous) {
      this.sample = { t, raw, value: raw, velocity: 0 };
      return raw;
    }
    if (t <= previous.t) return previous.value;

    const dt = (t - previous.t) / 1000;
    const { minCutoff, beta, dCutoff } = this.options;
    const velocity = lowPass(previous.velocity, (raw - previous.raw) / dt, dCutoff, dt);
    // Higher speed increases the position cutoff, so rapid movement has less lag.
    const cutoff = minCutoff + beta * Math.abs(velocity);
    const value = lowPass(previous.value, raw, cutoff, dt);
    this.sample = { t, raw, value, velocity };
    return value;
  }

  reset(): void {
    this.sample = undefined;
  }
}
