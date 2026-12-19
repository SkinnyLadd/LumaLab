import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INITIAL_TUTOR_STATE } from '../tutor/learnerModel';
import { CHALLENGE_SETUPS } from './challenges';
import type { Command } from './commands';
import { INITIAL_STUDIO_STATE } from './defaults';
import { reduce } from './reducer';
import type { ChallengeId, StudioState } from './state';

const check = { type: 'checkChallenge' } as const;
const reset = { type: 'resetChallenge' } as const;
const tick = { type: 'tutorTick' } as const;
const dismiss = { type: 'dismissHelp' } as const;
const reveal = { type: 'tutorRevealCorrection' } as const;
const forget = { type: 'tutorForget' } as const;

describe('frustration-aware help', () => {
  let state: StudioState;

  function dispatch(command: Command) {
    state = reduce(state, command, performance.now());
  }

  function start(challengeId: ChallengeId = 'shadowTarget') {
    dispatch({ type: 'setMode', mode: 'challenge', challengeId });
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['performance'] });
    state = INITIAL_STUDIO_STATE;
  });

  afterEach(() => vi.useRealTimers());

  it.each([
    [check, 'failedChecks'],
    [reset, 'resets'],
  ] as const)(
    'offers help on the third $type at the inclusive 60 s boundary',
    (command, reason) => {
      start();
      dispatch(command);
      vi.advanceTimersByTime(30_000);
      dispatch(command);
      expect(state.tutor.helpOffer).toBeNull();
      vi.advanceTimersByTime(30_000);
      dispatch(command);
      expect(state.tutor.helpOffer).toEqual({ reason, at: 60_000 });
      vi.advanceTimersByTime(1);
      dispatch(command);
      expect(state.tutor.helpOffer).toEqual({ reason, at: 60_000 });
    },
  );

  it.each([check, reset])('expires old $type timestamps after 60 s', (command) => {
    start();
    dispatch(command);
    vi.advanceTimersByTime(30_000);
    dispatch(command);
    vi.advanceTimersByTime(30_001);
    dispatch(command);
    expect(state.tutor.helpOffer).toBeNull();
  });

  it('counts only failed checks in the active challenge', () => {
    start();
    dispatch(check);
    dispatch(check);
    start('matchLight');
    dispatch(check);
    expect(state.tutor.helpOffer).toBeNull();
    const { azimuthDeg, elevationDeg } = CHALLENGE_SETUPS.matchLight.reference.light;
    dispatch({ type: 'setLightDirection', azimuthDeg, elevationDeg, source: 'ui' });
    dispatch({ type: 'setIntensity', intensity: 1.4, source: 'ui' });
    dispatch(check);
    expect(state.challengeResult?.passed).toBe(true);
    dispatch(reset);
    dispatch(check);
    expect(state.tutor.helpOffer).toBeNull();
  });

  it('offers idle help at 45 s and only on a tick in Challenge mode', () => {
    vi.advanceTimersByTime(45_000);
    dispatch(tick);
    expect(state).toBe(INITIAL_STUDIO_STATE);
    start();
    vi.advanceTimersByTime(44_999);
    dispatch(tick);
    expect(state.tutor.helpOffer).toBeNull();
    vi.advanceTimersByTime(1);
    dispatch(tick);
    expect(state.tutor.helpOffer).toEqual({ reason: 'idle', at: 90_000 });
    dispatch({ type: 'setMode', mode: 'explore' });
    expect(state.tutor.helpOffer).toBeNull();
    vi.advanceTimersByTime(45_000);
    dispatch(tick);
    expect(state.tutor.helpOffer).toBeNull();
  });

  it('restarts the idle clock after a user command, including a no-op edit', () => {
    start();
    vi.advanceTimersByTime(44_000);
    dispatch({ type: 'setIntensity', intensity: state.light.intensity, source: 'ui' });
    expect(state.tutor.lastActivityAt).toBe(44_000);
    vi.advanceTimersByTime(44_999);
    dispatch({ type: 'tutorLoad', mastery: { direction: 0.8 } });
    dispatch({ type: 'setIntensity', intensity: 1.5, source: 'sweep' });
    dispatch(tick);
    expect(state.tutor.lastActivityAt).toBe(44_000);
    expect(state.tutor.helpOffer).toBeNull();
    vi.advanceTimersByTime(1);
    dispatch(tick);
    expect(state.tutor.helpOffer?.reason).toBe('idle');
  });

  it.each([
    reset,
    { type: 'setMode', mode: 'challenge', challengeId: 'shadowTarget' },
  ] satisfies Command[])('keeps idle help suppressed after a pass until $type', (restart) => {
    start();
    dispatch({ type: 'setLightDirection', azimuthDeg: 200, elevationDeg: 40, source: 'ui' });
    dispatch(check);
    expect(state.tutor.solved).toBe(true);
    dispatch({ type: 'setLightDirection', azimuthDeg: 45, elevationDeg: 45, source: 'ui' });
    dispatch(check);
    expect(state.challengeResult?.passed).toBe(false);
    vi.advanceTimersByTime(45_000);
    dispatch(tick);
    expect(state.tutor.helpOffer).toBeNull();
    dispatch(restart);
    expect(state.tutor.solved).toBe(false);
    vi.advanceTimersByTime(45_000);
    dispatch(tick);
    expect(state.tutor.helpOffer?.reason).toBe('idle');
  });

  it('dismisses immediately and suppresses new offers until the 120 s cooldown expires', () => {
    start();
    vi.advanceTimersByTime(45_000);
    dispatch(tick);
    dispatch(dismiss);
    expect(state.tutor.helpOffer).toBeNull();
    expect(state.tutor.helpCooldownUntil).toBe(165_000);
    dispatch({ type: 'setMode', mode: 'explore' });
    start('matchLight');
    vi.advanceTimersByTime(119_999);
    dispatch(tick);
    expect(state.tutor.helpOffer).toBeNull();
    vi.advanceTimersByTime(1);
    dispatch(tick);
    expect(state.tutor.helpOffer).toEqual({ reason: 'idle', at: 165_000 });
  });

  it('retains only the ten newest reset times and forgets session help data', () => {
    start();
    dispatch(check);
    for (let i = 0; i < 12; i++) {
      vi.advanceTimersByTime(1);
      dispatch(reset);
    }
    expect(state.tutor.resets).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    dispatch(dismiss);
    dispatch(reveal);
    dispatch(forget);
    expect(state.tutor).toEqual({ ...INITIAL_TUTOR_STATE, lastActivityAt: 12 });
    vi.advanceTimersByTime(44_999);
    dispatch(tick);
    expect(state.tutor.helpOffer).toBeNull();
    vi.advanceTimersByTime(1);
    dispatch(tick);
    expect(state.tutor.helpOffer?.reason).toBe('idle');
  });

  it('reveals the correction for the current state and mastery before any check, even in preview', () => {
    dispatch(reveal);
    expect(state).toBe(INITIAL_STUDIO_STATE);
    start('matchLight');
    dispatch({ type: 'tutorLoad', mastery: { direction: 0.8, intensity: 0.8 } });
    dispatch({ type: 'setLightDirection', azimuthDeg: 307, elevationDeg: 30, source: 'ui' });
    dispatch({ type: 'setIntensity', intensity: 1.5, source: 'ui' });
    dispatch({ type: 'setReferencePreview', on: true });
    const { mastery, hintLevel, log } = state.tutor;
    dispatch(reveal);
    expect(state.tutor.revealedCorrection).toEqual({
      challengeId: 'matchLight',
      text: 'Decrease Direction by 7°. Decrease Brightness by 0.1×.',
    });
    expect(state.challengeResult).toBeNull();
    expect(state.tutor.mastery).toBe(mastery);
    expect(state.tutor.hintLevel).toBe(hintLevel);
    expect(state.tutor.log).toBe(log);
    expect(state.tutor.solved).toBe(false);
  });

  it.each([
    { type: 'setLightDirection', azimuthDeg: 90, elevationDeg: 45, source: 'ui' },
    { type: 'setIntensity', intensity: 1.4, source: 'ui' },
    { type: 'setLightType', lightType: 'point' },
    { type: 'setShading', id: 'sphere', shading: 'flat' },
    { type: 'setFinish', id: 'sphere', finish: 'matte' },
    { type: 'setMode', mode: 'explore' },
    { type: 'setMode', mode: 'challenge', challengeId: 'shadowTarget' },
    check,
    reset,
    forget,
  ] satisfies Command[])('clears the correction on $type', (command) => {
    start();
    dispatch(reveal);
    expect(state.tutor.revealedCorrection).not.toBeNull();
    dispatch(command);
    expect(state.tutor.revealedCorrection).toBeNull();
  });

  it('keeps the correction for view changes and edits that leave values unchanged', () => {
    start();
    dispatch(reveal);
    const correction = state.tutor.revealedCorrection;
    dispatch({ type: 'resetView' });
    dispatch({ type: 'setIntensity', intensity: state.light.intensity, source: 'ui' });
    expect(state.tutor.revealedCorrection).toBe(correction);
  });
});
