import type { CommandPose } from './poseClassifier';

export type GestureCommand =
  | 'cycleObject'
  | 'cycleLightType'
  | 'cycleShading'
  | 'toggleFinish'
  | 'rotateView'
  | 'zoomIn'
  | 'zoomOut';

export interface GestureCommandOutput {
  armed: boolean;
  pending: GestureCommand | null;
  command: GestureCommand | null;
}

export const COMMAND_DWELL_MS = 500;
export const COMMAND_COOLDOWN_MS = 1000;
export const OPEN_REARM_MS = 300;
export const MIN_COMMAND_FRAMES = 5;
export const MIN_OPEN_FRAMES = 3;
export const MAX_COMMAND_FRAME_GAP_MS = 150;

const COMMAND_FOR_POSE: Partial<Record<CommandPose, GestureCommand>> = {
  point: 'cycleObject',
  thumbsUp: 'cycleLightType',
  victory: 'cycleShading',
  threeFingers: 'toggleFinish',
  rock: 'zoomIn',
  shaka: 'zoomOut',
  fist: 'rotateView',
};

interface Hold {
  command: GestureCommand;
  startedAt: number;
  frames: number;
}

interface OpenHold {
  startedAt: number;
  frames: number;
}

/**
 * Converts classified poses into one-shot commands. An open palm arms the recognizer;
 * a stable command pose fires once; then another open palm and cooldown are required.
 */
export class GestureCommandRecognizer {
  private armed = false;
  private lastFrame = -Infinity;
  private lastCommandAt = -Infinity;
  private openHold: OpenHold | undefined;
  private hold: Hold | undefined;

  update(pose: CommandPose | null, time: number): GestureCommandOutput {
    if (!Number.isFinite(time) || time <= this.lastFrame) return this.output();
    if (time - this.lastFrame > MAX_COMMAND_FRAME_GAP_MS) this.loseTracking();
    this.lastFrame = time;

    if (pose === 'open') {
      this.hold = undefined;
      if (time - this.lastCommandAt < COMMAND_COOLDOWN_MS) {
        this.openHold = undefined;
        return this.output();
      }
      this.openHold ??= { startedAt: time, frames: 0 };
      this.openHold.frames += 1;
      if (
        this.openHold.frames >= MIN_OPEN_FRAMES &&
        time - this.openHold.startedAt >= OPEN_REARM_MS
      ) {
        this.armed = true;
        this.openHold = undefined;
      }
      return this.output();
    }

    this.openHold = undefined;
    const command = pose ? COMMAND_FOR_POSE[pose] : undefined;
    if (!this.armed || !command || time - this.lastCommandAt < COMMAND_COOLDOWN_MS) {
      this.hold = undefined;
      return this.output();
    }

    if (this.hold?.command !== command) {
      this.hold = { command, startedAt: time, frames: 1 };
      return this.output();
    }
    this.hold.frames += 1;
    if (this.hold.frames < MIN_COMMAND_FRAMES || time - this.hold.startedAt < COMMAND_DWELL_MS) {
      return this.output();
    }

    this.armed = false;
    this.lastCommandAt = time;
    this.hold = undefined;
    return this.output(command);
  }

  loseTracking(): void {
    this.armed = false;
    this.openHold = undefined;
    this.hold = undefined;
  }

  reset(): void {
    this.armed = false;
    this.lastFrame = -Infinity;
    this.lastCommandAt = -Infinity;
    this.openHold = undefined;
    this.hold = undefined;
  }

  private output(command: GestureCommand | null = null): GestureCommandOutput {
    return {
      armed: this.armed,
      pending: this.hold?.command ?? null,
      command,
    };
  }
}
