import { describe, expect, it } from 'vitest';
import {
  COMMAND_COOLDOWN_MS,
  GestureCommandRecognizer,
  MAX_COMMAND_FRAME_GAP_MS,
} from './gestureCommands';
import type { CommandPose } from './poseClassifier';

function feed(
  recognizer: GestureCommandRecognizer,
  pose: CommandPose | null,
  start: number,
  count: number,
  step = 125,
) {
  let output = recognizer.update(pose, start);
  for (let frame = 1; frame < count; frame++)
    output = recognizer.update(pose, start + frame * step);
  return output;
}

function arm(recognizer: GestureCommandRecognizer, start = 0) {
  return feed(recognizer, 'open', start, 4, 100);
}

describe('GestureCommandRecognizer', () => {
  it.each([
    ['point', 'cycleObject'],
    ['thumbsUp', 'cycleLightType'],
    ['victory', 'cycleShading'],
    ['threeFingers', 'toggleFinish'],
    ['rock', 'zoomIn'],
    ['shaka', 'zoomOut'],
    ['fist', 'rotateView'],
  ] as const)('maps a stable %s pose to %s', (pose, command) => {
    const recognizer = new GestureCommandRecognizer();
    expect(arm(recognizer).armed).toBe(true);
    const output = feed(recognizer, pose, 400, 5);
    expect(output).toMatchObject({ armed: false, pending: null, command });
  });

  it('does not fire without an open-palm arm or before dwell completes', () => {
    const recognizer = new GestureCommandRecognizer();
    expect(feed(recognizer, 'point', 0, 8).command).toBeNull();
    arm(recognizer, 1000);
    expect(feed(recognizer, 'point', 1400, 4).command).toBeNull();
    expect(recognizer.update('point', 1900).command).toBe('cycleObject');
  });

  it('resets an interrupted command hold and requires rearming after a trigger', () => {
    const recognizer = new GestureCommandRecognizer();
    arm(recognizer);
    feed(recognizer, 'victory', 400, 3);
    recognizer.update(null, 775);
    expect(feed(recognizer, 'victory', 900, 4).command).toBeNull();
    expect(recognizer.update('victory', 1400).command).toBe('cycleShading');
    expect(feed(recognizer, 'victory', 1600, 8).command).toBeNull();
  });

  it('enforces cooldown even when an open palm appears immediately', () => {
    const recognizer = new GestureCommandRecognizer();
    arm(recognizer);
    feed(recognizer, 'threeFingers', 400, 5);
    expect(feed(recognizer, 'open', 950, 5, 100).armed).toBe(false);
    expect(feed(recognizer, 'open', 1900, 4, 100).armed).toBe(true);
  });

  it('disarms on tracking loss and long frame gaps', () => {
    const recognizer = new GestureCommandRecognizer();
    arm(recognizer);
    recognizer.loseTracking();
    expect(feed(recognizer, 'point', 400, 6).command).toBeNull();
    arm(recognizer, 1300);
    expect(recognizer.update('point', 1700 + MAX_COMMAND_FRAME_GAP_MS + 1).armed).toBe(false);
  });

  it('ignores duplicate and non-finite timestamps', () => {
    const recognizer = new GestureCommandRecognizer();
    recognizer.update('open', 0);
    recognizer.update('open', 100);
    expect(recognizer.update('open', 100).armed).toBe(false);
    expect(recognizer.update('open', Number.NaN).armed).toBe(false);
    recognizer.update('open', 200);
    expect(recognizer.update('open', 300).armed).toBe(true);
    recognizer.reset();
    expect(recognizer.update('open', COMMAND_COOLDOWN_MS).armed).toBe(false);
  });
});
