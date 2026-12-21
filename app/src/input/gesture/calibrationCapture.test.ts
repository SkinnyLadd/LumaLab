import { describe, expect, it } from 'vitest';
import { commandHand, hand } from '../../test/gestureCamera';
import { calibrate } from './calibration';
import {
  CALIBRATION_HOLD_MS,
  CALIBRATION_STEPS,
  CalibrationCapture,
  type CalibrationPose,
} from './calibrationCapture';

function observation(pose: CalibrationPose, time: number) {
  return pose === 'pinched' ? hand(time, 0.18) : commandHand(time, pose);
}

function hold(capture: CalibrationCapture, pose: CalibrationPose, start: number): number {
  for (let elapsed = 0; elapsed <= CALIBRATION_HOLD_MS; elapsed += 100) {
    const time = start + elapsed;
    capture.record(observation(pose, time), time);
  }
  return start + CALIBRATION_HOLD_MS + 100;
}

describe('CalibrationCapture', () => {
  it('advances through one stable recognition window per function', () => {
    const capture = new CalibrationCapture(100);
    let time = 100;
    CALIBRATION_STEPS.forEach((pose, index) => {
      expect(capture.progress(time)).toMatchObject({
        pose,
        step: index + 1,
        total: CALIBRATION_STEPS.length,
        holding: false,
      });
      time = hold(capture, pose, time);
    });
    expect(capture.complete).toBe(true);
    expect(capture.progress(time)).toBeNull();
    expect(calibrate(capture.samples)).toMatchObject({ reason: null });
  });

  it('restarts only the current step after a wrong pose or tracking gap', () => {
    const capture = new CalibrationCapture(0);
    capture.record(commandHand(0, 'open'), 0);
    capture.record(commandHand(100, 'open'), 100);
    capture.record(commandHand(200, 'point'), 200);
    expect(capture.progress(200)).toMatchObject({ pose: 'open', holding: false });

    capture.record(commandHand(300, 'open'), 300);
    capture.record(commandHand(400, 'open'), 400);
    expect(capture.progress(551)).toMatchObject({ pose: 'open', holding: false });
    const next = hold(capture, 'open', 600);
    expect(capture.progress(next)).toMatchObject({ pose: 'pinched', step: 2 });
  });

  it('rejects stale, duplicate, future and missing-hand frames', () => {
    const capture = new CalibrationCapture(100);
    capture.record(commandHand(90, 'open'), 100);
    capture.record(commandHand(100, 'open'), 99);
    capture.record(commandHand(100, 'open'), 251);
    capture.record({ none: true, t: 110 }, 110);
    capture.record(commandHand(100, 'open'), 100);
    expect(capture.progress(110)).toMatchObject({ pose: 'open', holding: false });
    expect(capture.samples).toEqual({ open: [], pinched: [] });
  });
});
