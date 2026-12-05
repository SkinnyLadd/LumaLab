import { expect, it } from 'vitest';
import { TrialRecorder } from './trialRecorder';

it('counts complete cycles and passes a marked trial with sufficient motion and clean release', () => {
  const recorder = new TrialRecorder();
  expect(recorder.start()).toBe(false);
  recorder.observe('ready');
  expect(recorder.start()).toBe(true);
  recorder.observe('engaged');
  recorder.observe('engaged', true, 6, true);
  recorder.observe('ready');
  expect(recorder.finish()).toBe(true);
  expect(recorder.counts).toEqual({
    drift: 0,
    jumps: 0,
    accidental: 0,
    cycles: 1,
    trials: 1,
    passed: 1,
  });
});

it('flags accidental engages, premature loss, jumps and drift separately', () => {
  const recorder = new TrialRecorder();
  recorder.observe('engaged', true, 3, true);
  recorder.observe('ready', true);
  recorder.start();
  recorder.observe('engaged');
  recorder.observe('engaged', true, 8, true);
  recorder.observe('lost');
  recorder.observe('ready');
  expect(recorder.finish()).toBe(false);
  expect(recorder.counts).toEqual({
    drift: 1,
    jumps: 1,
    accidental: 1,
    cycles: 1,
    trials: 1,
    passed: 0,
  });
});

it('counts insufficient movement, drift after release and a manually flagged engage as failed trials', () => {
  const recorder = new TrialRecorder();
  recorder.observe('ready');
  for (const [distance, drift, accidental] of [
    [4, false, false],
    [6, true, false],
    [6, false, true],
  ] as const) {
    recorder.start();
    recorder.observe('engaged');
    recorder.observe('engaged', true, distance, true);
    recorder.observe('ready');
    if (drift) recorder.observe('ready', true);
    if (accidental) {
      recorder.flagAccidental();
      recorder.flagAccidental();
    }
    expect(recorder.finish()).toBe(false);
  }
  expect(recorder.counts).toEqual({
    drift: 1,
    jumps: 0,
    accidental: 1,
    cycles: 3,
    trials: 3,
    passed: 0,
  });
});
