import { expect, it } from 'vitest';
import type { PinchOutput, PinchState, Point } from '../input/gesture/pinchMachine';
import { TrialRecorder } from './trialRecorder';

function output(state: PinchState, delta: Point | null = null, armed = false): PinchOutput {
  return { state, armed, delta, holding: false };
}

const ready = output('ready', null, true);
const engaged = output('engaged');
const released = output('ready');

it('makes Start trial depend on arming even when the public state stays ready', () => {
  const recorder = new TrialRecorder();
  expect(recorder.start()).toBe(false);
  recorder.observe(released);
  expect(recorder.canStart).toBe(false);
  expect(recorder.start()).toBe(false);
  recorder.observe(ready);
  expect(recorder.canStart).toBe(true);
  expect(recorder.start()).toBe(true);
  expect(recorder.start()).toBe(false);
  expect(recorder.canFlagAccidental).toBe(false);

  recorder.observe(output('lost'));
  expect(recorder.active).toBe(true);
  expect(recorder.finish()).toBe(false);
  recorder.observe(released);
  expect(recorder.canStart).toBe(false);
  recorder.observe(ready);
  expect(recorder.canStart).toBe(true);
});

it('reports finished attempts based on actual results and exposes sub-threshold peak motion', () => {
  const recorder = new TrialRecorder();
  for (const [azimuth, pass] of [
    [4, false],
    [6, true],
    [0, false],
  ] as const) {
    recorder.observe(ready);
    expect(recorder.start()).toBe(true);
    recorder.observe(engaged);
    recorder.observe(output('engaged', { x: -azimuth / 180, y: 0 }));
    expect(recorder.counts.activePeak).toBeCloseTo(azimuth);
    recorder.observe(engaged);
    expect(recorder.counts.activePeak).toBeCloseTo(azimuth);
    recorder.observe(released);
    expect(recorder.finish()).toBe(pass);
    expect(recorder.counts.lastFinishedPeak).toBeCloseTo(azimuth);
  }
  expect(recorder.counts).toMatchObject({ trials: 3, passed: 1, cycles: 2 });
  recorder.observe(ready);
  expect(recorder.start()).toBe(true);
  expect(recorder.counts).toMatchObject({ trials: 3, passed: 1, activePeak: 0 });
});

it('counts flagged first, extra in-trial and between-trial accidental onsets once each', () => {
  const recorder = new TrialRecorder();
  recorder.observe(engaged);
  recorder.observe(engaged);
  recorder.observe(released);
  recorder.observe(ready);
  recorder.start();
  recorder.flagAccidental();
  recorder.observe(engaged);
  recorder.observe(output('engaged', { x: -0.05, y: 0 }));
  recorder.observe(released);
  recorder.observe(ready);
  recorder.observe(engaged);
  recorder.observe(engaged);
  recorder.flagAccidental();
  recorder.flagAccidental();
  expect(recorder.canFlagAccidental).toBe(false);
  recorder.observe(released);
  expect(recorder.finish()).toBe(false);
  expect(recorder.counts).toMatchObject({
    accidental: 3,
    flaggedFirst: 1,
    extraInTrial: 1,
    betweenTrials: 1,
    trials: 1,
    passed: 0,
  });
});

it('tracks jumps, post-release drift, and loss separately', () => {
  const recorder = new TrialRecorder();
  recorder.observe(output('engaged', { x: -0.03, y: 0 }));
  recorder.observe(output('ready', { x: -0.01, y: 0 }));
  recorder.observe(ready);
  recorder.start();
  recorder.observe(engaged);
  recorder.observe(output('engaged', { x: -0.08, y: 0 }));
  recorder.observe(output('lost'));
  recorder.observe(released);
  expect(recorder.finish()).toBe(false);
  expect(recorder.counts).toMatchObject({
    drift: 1,
    jumps: 1,
    accidental: 1,
    cycles: 1,
    passed: 0,
  });
});

it('uses the shortest wrapped azimuth and the actual elevation after clamping', () => {
  const recorder = new TrialRecorder();
  recorder.observe(engaged);
  recorder.observe(output('engaged', { x: 47 / 180, y: -34 / 120 }));
  recorder.observe(released);
  expect(recorder.light).toEqual({ azimuth: 358, elevation: 79 });
  recorder.observe(ready);
  expect(recorder.start()).toBe(true);
  recorder.observe(engaged);
  recorder.observe(output('engaged', { x: -4 / 180, y: -0.5 }));
  expect(recorder.light).toEqual({ azimuth: 2, elevation: 80 });
  expect(recorder.counts.activePeak).toBeCloseTo(Math.hypot(4, 1));
  recorder.observe(output('engaged', { x: 0, y: -1 }));
  expect(recorder.counts.activePeak).toBeCloseTo(Math.hypot(4, 1));
  recorder.observe(released);
  expect(recorder.finish()).toBe(false);
});
