import { angleDiff, clampElevation, normaliseAzimuth } from '../domain/geometry';
import { mapGesture } from '../input/gesture/mapping';
import type { PinchOutput, PinchState } from '../input/gesture/pinchMachine';

type TrialPhase = 'waiting' | 'engaged' | 'released';

interface Trial {
  phase: TrialPhase;
  distance: number;
  invalid: boolean;
  firstEngageFlagged: boolean;
}

export class TrialRecorder {
  private current: Trial | undefined;
  private previous: PinchState = 'searching';
  private armed = false;
  private direction = { azimuth: 45, elevation: 45 };
  private engageDirection = this.direction;
  private motion = 0;
  private drift = 0;
  private jumps = 0;
  private flaggedFirst = 0;
  private extraInTrial = 0;
  private betweenTrials = 0;
  private cycles = 0;
  private trials = 0;
  private passed = 0;
  private lastFinishedPeak: number | undefined;

  get counts() {
    return {
      drift: this.drift,
      jumps: this.jumps,
      accidental: this.flaggedFirst + this.extraInTrial + this.betweenTrials,
      flaggedFirst: this.flaggedFirst,
      extraInTrial: this.extraInTrial,
      betweenTrials: this.betweenTrials,
      cycles: this.cycles,
      trials: this.trials,
      passed: this.passed,
      activePeak: this.current?.distance,
      lastFinishedPeak: this.lastFinishedPeak,
    };
  }

  get light(): Readonly<{ azimuth: number; elevation: number }> {
    return this.direction;
  }

  get active(): boolean {
    return this.current !== undefined;
  }

  get canStart(): boolean {
    return !this.current && this.previous === 'ready' && this.armed;
  }

  get canFlagAccidental(): boolean {
    return (
      this.current !== undefined &&
      this.current.phase !== 'waiting' &&
      !this.current.firstEngageFlagged
    );
  }

  start(): boolean {
    if (!this.canStart) return false;
    this.current = { phase: 'waiting', distance: 0, invalid: false, firstEngageFlagged: false };
    return true;
  }

  finish(): boolean {
    const trial = this.current;
    if (!trial) return false;
    this.current = undefined;
    this.trials += 1;
    this.lastFinishedPeak = trial.distance;
    const passed = !trial.invalid && trial.phase === 'released' && trial.distance >= 5;
    if (passed) this.passed += 1;
    return passed;
  }

  flagAccidental(): void {
    if (!this.current || !this.canFlagAccidental) return;
    this.flaggedFirst += 1;
    this.current.invalid = true;
    this.current.firstEngageFlagged = true;
  }

  observe({ state, armed, delta }: PinchOutput): void {
    const trial = this.current;
    const onset = state === 'engaged' && this.previous !== 'engaged';
    if (onset) {
      this.motion = 0;
      this.engageDirection = this.direction;
      if (!trial) this.betweenTrials += 1;
      else if (trial.phase === 'waiting') trial.phase = 'engaged';
      else {
        this.extraInTrial += 1;
        trial.invalid = true;
      }
    }

    const command = delta && mapGesture(delta);
    const commandMoved = command && (command.dAzimuthDeg !== 0 || command.dElevationDeg !== 0);
    if (commandMoved) {
      const azimuth = normaliseAzimuth(this.direction.azimuth + command.dAzimuthDeg);
      const elevation = clampElevation(this.direction.elevation + command.dElevationDeg);
      if (azimuth !== this.direction.azimuth || elevation !== this.direction.elevation) {
        this.direction = { azimuth, elevation };
        if (state === 'engaged') {
          const distance = Math.hypot(
            angleDiff(this.engageDirection.azimuth, azimuth),
            elevation - this.engageDirection.elevation,
          );
          this.motion = Math.max(this.motion, distance);
          if (trial) trial.distance = Math.max(trial.distance, this.motion);
        }
      }
      if (onset) this.jumps += 1;
      if (state !== 'engaged') this.drift += 1;
      if (trial && (onset || state !== 'engaged')) trial.invalid = true;
    }

    if (this.previous === 'engaged' && state === 'ready') {
      if (this.motion > 0) this.cycles += 1;
      if (trial?.phase === 'engaged') trial.phase = 'released';
    }
    if (trial && (state === 'searching' || (state === 'lost' && trial.phase !== 'released'))) {
      trial.invalid = true;
    }
    this.previous = state;
    this.armed = armed;
  }
}
