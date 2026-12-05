import type { PinchState } from '../pinchMachine';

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
  private motion = 0;
  private drift = 0;
  private jumps = 0;
  private accidental = 0;
  private cycles = 0;
  private trials = 0;
  private passed = 0;

  get counts() {
    return {
      drift: this.drift,
      jumps: this.jumps,
      accidental: this.accidental,
      cycles: this.cycles,
      trials: this.trials,
      passed: this.passed,
    };
  }

  get active(): boolean {
    return this.current !== undefined;
  }

  get canFlagAccidental(): boolean {
    return (
      this.current !== undefined &&
      this.current.phase !== 'waiting' &&
      !this.current.firstEngageFlagged
    );
  }

  start(): boolean {
    if (this.current || this.previous !== 'ready') return false;
    this.current = { phase: 'waiting', distance: 0, invalid: false, firstEngageFlagged: false };
    return true;
  }

  finish(): boolean {
    const trial = this.current;
    if (!trial) return false;
    this.current = undefined;
    this.trials += 1;
    const passed = !trial.invalid && trial.phase === 'released' && trial.distance >= 5;
    if (passed) this.passed += 1;
    return passed;
  }

  flagAccidental(): void {
    if (!this.current || !this.canFlagAccidental) return;
    this.accidental += 1;
    this.current.invalid = true;
    this.current.firstEngageFlagged = true;
  }

  observe(
    state: PinchState,
    commandMoved = false,
    distanceFromEngage = 0,
    markerMoved = false,
  ): void {
    const trial = this.current;
    if (state === 'engaged') {
      if (this.previous !== 'engaged') {
        this.motion = 0;
        if (trial?.phase === 'waiting') trial.phase = 'engaged';
        else {
          this.accidental += 1;
          if (trial) trial.invalid = true;
        }
        if (commandMoved) {
          this.jumps += 1;
          if (trial) trial.invalid = true;
        }
      }
      if (markerMoved) this.motion = Math.max(this.motion, distanceFromEngage);
    } else {
      if (commandMoved) {
        this.drift += 1;
        if (trial) trial.invalid = true;
      }
      if (this.previous === 'engaged' && state === 'ready') {
        if (this.motion > 0) this.cycles += 1;
        if (trial?.phase === 'engaged') {
          trial.phase = 'released';
          trial.distance = this.motion;
        }
      }
      if (state === 'lost' && trial && trial.phase !== 'released') trial.invalid = true;
      if (state === 'searching' && trial) trial.invalid = true;
    }
    this.previous = state;
  }
}
