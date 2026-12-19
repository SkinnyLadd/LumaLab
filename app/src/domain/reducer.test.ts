import { describe, expect, it } from 'vitest';
import { INITIAL_TUTOR_STATE } from '../tutor/learnerModel';
import { CHALLENGE_SETUPS } from './challenges';
import type { Command } from './commands';
import { INITIAL_STUDIO_STATE } from './defaults';
import { reduce } from './reducer';
import type { ChallengeResult, StudioState } from './state';

const NOW = 1_250;
const initial = INITIAL_STUDIO_STATE;
const result: ChallengeResult = { passed: false, metrics: { angle: 30 }, feedback: 'Try again.' };
const sweeping: StudioState = {
  ...initial,
  sweep: { playing: true, startedAt: 500, startAzimuthDeg: 30 },
};
const matchLight: StudioState = {
  ...sweeping,
  mode: 'challenge',
  challengeId: 'matchLight',
  challengeResult: result,
  referencePreview: true,
  selectedObjectId: 'cube',
  viewResetToken: 2,
  light: { azimuthDeg: 90, elevationDeg: 60, intensity: 1.4, type: 'point' },
  surfaces: { ...initial.surfaces, cube: { shading: 'flat', finish: 'matte' } },
};
const sourcedLightCommands = [
  { type: 'setLightDirection', azimuthDeg: 60, elevationDeg: 70 },
  { type: 'nudgeLight', dAzimuthDeg: 15, dElevationDeg: 25 },
  { type: 'setIntensity', intensity: 1.5 },
] as const;

describe('tutor commands', () => {
  const shadow = reduce(
    initial,
    { type: 'setMode', mode: 'challenge', challengeId: 'shadowTarget' },
    NOW,
  );
  const check = { type: 'checkChallenge' } as const;

  it('records the current attempt, time and shown level and updates only the relevant concept', () => {
    const first = reduce(shadow, check, NOW);
    expect(first.tutor.log).toEqual([
      {
        at: NOW,
        challengeId: 'shadowTarget',
        light: shadow.light,
        surfaces: shadow.surfaces,
        result: first.challengeResult,
        hintLevel: 0,
      },
    ]);
    expect(first.tutor.mastery).toEqual({
      ...initial.tutor.mastery,
      direction: expect.closeTo(0.17575757575757575, 12),
    });
    expect(first.tutor.hintLevel).toEqual({ shadowTarget: 1, matchLight: 0, reproduceSurface: 0 });
    const second = reduce(first, check, NOW + 1);
    expect(second.tutor.log.at(-1)?.hintLevel).toBe(1);
    expect(second.tutor.hintLevel.shadowTarget).toBe(2);

    const solution = { ...second, light: { ...second.light, azimuthDeg: 200, elevationDeg: 40 } };
    const passed = reduce(solution, check, NOW + 2);
    expect(passed.challengeResult?.passed).toBe(true);
    expect(passed.tutor.hintLevel.shadowTarget).toBe(0);
    expect(passed.tutor.mastery.direction).toBeGreaterThan(second.tutor.mastery.direction);
  });

  it('retains only the most recent 20 checks and caps the hint level', () => {
    let state = shadow;
    for (let at = 0; at < 22; at++) state = reduce(state, check, at);
    expect(state.tutor.log).toHaveLength(20);
    expect(state.tutor.log[0]?.at).toBe(2);
    expect(state.tutor.log.at(-1)?.at).toBe(21);
    expect(state.tutor.log.at(-1)?.hintLevel).toBe(2);
    expect(state.tutor.hintLevel.shadowTarget).toBe(2);
  });

  it('checks with the pre-observation tolerance even when the result changes mastery', () => {
    const start = reduce(
      initial,
      { type: 'setMode', mode: 'challenge', challengeId: 'matchLight' },
      NOW,
    );
    const state = {
      ...start,
      light: { ...start.light, azimuthDeg: 307, elevationDeg: 30, intensity: 1.5 },
    };
    expect(reduce(state, check, NOW).challengeResult?.passed).toBe(true);
    const loaded = reduce(
      state,
      { type: 'tutorLoad', mastery: { direction: 0.8, intensity: 0.8 } },
      NOW,
    );
    const checked = reduce(loaded, check, NOW);
    expect(checked.tutor.mastery.direction).toBeLessThan(0.8);
    expect(checked.challengeResult).toMatchObject({
      passed: false,
      metrics: { azimuthMatches: 0, elevationMatches: 1, intensityMatches: 0 },
    });
  });

  it('ignores invalid loaded values and forgets mastery, hints and attempts', () => {
    const checked = reduce(shadow, check, NOW);
    const loaded = reduce(
      checked,
      {
        type: 'tutorLoad',
        mastery: { direction: NaN, intensity: 1.1, specular: -0.1, shading: 0.5 },
      },
      NOW,
    );
    expect(loaded.tutor).toEqual({
      ...checked.tutor,
      mastery: { ...checked.tutor.mastery, shading: 0.5 },
    });
    const forgotten = reduce(loaded, { type: 'tutorForget' }, NOW);
    expect(forgotten).toEqual({
      ...loaded,
      challengeResult: null,
      tutor: { ...INITIAL_TUTOR_STATE, lastActivityAt: NOW },
    });
  });
});

describe('studio commands', () => {
  it('starts in Explore with the documented light, surfaces and no automatic sweep', () => {
    expect(initial).toMatchObject({
      mode: 'explore',
      challengeId: null,
      selectedObjectId: 'sphere',
      exploreSnapshot: null,
      light: { azimuthDeg: 45, elevationDeg: 45, intensity: 1, type: 'spot' },
      surfaces: {
        sphere: { shading: 'phong', finish: 'glossy' },
        cube: { shading: 'phong', finish: 'glossy' },
        torusKnot: { shading: 'phong', finish: 'glossy' },
      },
      sweep: { playing: false, startedAt: null },
      referencePreview: false,
      challengeResult: null,
      gesture: 'off',
      viewResetToken: 0,
    });
  });

  it('selects and deselects an object', () => {
    const selected = reduce(initial, { type: 'selectObject', id: 'cube' }, NOW);
    expect(selected).toEqual({ ...initial, selectedObjectId: 'cube' });
    expect(reduce(selected, { type: 'selectObject', id: null }, NOW)).toEqual({
      ...initial,
      selectedObjectId: null,
    });
  });

  it('changes only the named surface and preserves its other property', () => {
    const shaded = reduce(initial, { type: 'setShading', id: 'cube', shading: 'flat' }, NOW);
    const finished = reduce(shaded, { type: 'setFinish', id: 'cube', finish: 'matte' }, NOW);
    expect(shaded.surfaces.cube).toEqual({ shading: 'flat', finish: 'glossy' });
    expect(finished.surfaces.cube).toEqual({ shading: 'flat', finish: 'matte' });
    expect(finished.surfaces.sphere).toBe(initial.surfaces.sphere);
    expect(finished.surfaces.torusKnot).toBe(initial.surfaces.torusKnot);
    expect(initial.surfaces.cube).toEqual({ shading: 'phong', finish: 'glossy' });
  });

  it('wraps absolute and relative directions and clamps elevation at both bounds', () => {
    const directed = reduce(
      initial,
      { type: 'setLightDirection', azimuthDeg: -10, elevationDeg: 100, source: 'ui' },
      NOW,
    );
    expect(directed.light).toEqual({ ...initial.light, azimuthDeg: 350, elevationDeg: 80 });

    const nudged = reduce(
      directed,
      { type: 'nudgeLight', dAzimuthDeg: 20, dElevationDeg: -100, source: 'keyboard' },
      NOW,
    );
    expect(nudged.light).toEqual({ ...initial.light, azimuthDeg: 10, elevationDeg: 10 });
    expect(
      reduce(
        nudged,
        { type: 'nudgeLight', dAzimuthDeg: -20, dElevationDeg: 0, source: 'keyboard' },
        NOW,
      ).light.azimuthDeg,
    ).toBe(350);
  });

  it.each([
    [-0.5, 0],
    [1.4, 1.4],
    [3, 2],
  ])('clamps intensity %s to %s', (intensity, expected) => {
    const next = reduce(initial, { type: 'setIntensity', intensity, source: 'ui' }, NOW);
    expect(next.light).toEqual({ ...initial.light, intensity: expected });
  });

  it('normalises non-finite direction and clamps non-finite elevation and intensity', () => {
    const next = reduce(
      initial,
      { type: 'setLightDirection', azimuthDeg: Infinity, elevationDeg: NaN, source: 'ui' },
      NOW,
    );
    expect(next.light).toMatchObject({ azimuthDeg: 0, elevationDeg: 10 });
    expect(
      reduce(next, { type: 'setIntensity', intensity: NaN, source: 'ui' }, NOW).light.intensity,
    ).toBe(0);
    expect(
      reduce(next, { type: 'setIntensity', intensity: Infinity, source: 'ui' }, NOW).light
        .intensity,
    ).toBe(2);
  });

  it('resets only the view token', () => {
    const next = reduce(matchLight, { type: 'resetView' }, NOW);
    expect(next).toEqual({
      ...matchLight,
      viewResetToken: matchLight.viewResetToken + 1,
      tutor: { ...matchLight.tutor, lastActivityAt: NOW },
    });
    expect(next.light).toBe(matchLight.light);
    expect(next.surfaces).toBe(matchLight.surfaces);
  });
});

describe('light arbitration and sweep', () => {
  describe.each(['ui', 'keyboard'] as const)('%s input', (source) => {
    it.each(sourcedLightCommands)('$type stops the sweep and releases engagement', (command) => {
      const next = reduce({ ...sweeping, gesture: 'engaged' }, { ...command, source }, NOW);
      expect(next.light).not.toEqual(sweeping.light);
      expect(next.sweep).toEqual({ ...sweeping.sweep, playing: false, startedAt: null });
      expect(next.gesture).toBe('ready');
    });
  });

  it('setLightType changes the type, stops the sweep and releases engagement', () => {
    const next = reduce(
      { ...sweeping, gesture: 'engaged' },
      { type: 'setLightType', lightType: 'directional' },
      NOW,
    );
    expect(next.light).toEqual({ ...sweeping.light, type: 'directional' });
    expect(next.sweep).toEqual({ ...sweeping.sweep, playing: false, startedAt: null });
    expect(next.gesture).toBe('ready');
  });

  it.each(sourcedLightCommands)('$type from gesture needs engagement', (command) => {
    const gestureCommand = { ...command, source: 'gesture' as const };
    const ready = { ...sweeping, gesture: 'ready' as const };
    expect(reduce(sweeping, gestureCommand, NOW)).toBe(sweeping);
    expect(reduce(ready, gestureCommand, NOW)).toBe(ready);

    const next = reduce({ ...ready, gesture: 'engaged' }, gestureCommand, NOW);
    expect(next.light).not.toEqual(ready.light);
    expect(next.gesture).toBe('engaged');
    expect(next.sweep).toBe(ready.sweep);
  });

  it('allows explicit play, applies a sweep tick and pauses at the supplied azimuth', () => {
    const playing = reduce(initial, { type: 'playSweep' }, NOW);
    expect(playing.sweep).toEqual({ playing: true, startedAt: NOW, startAzimuthDeg: 45 });
    expect(playing.light).toBe(initial.light);
    expect(reduce(playing, { type: 'playSweep' }, NOW + 100)).toBe(playing);

    const ticked = reduce(
      playing,
      { type: 'setLightDirection', azimuthDeg: 48, elevationDeg: 45, source: 'sweep' },
      NOW + 100,
    );
    expect(ticked.light).toEqual({ ...playing.light, azimuthDeg: 48 });
    expect(ticked.sweep).toBe(playing.sweep);
    expect(ticked.gesture).toBe('off');

    const paused = reduce(ticked, { type: 'pauseSweep', azimuthDeg: 370 }, NOW + 110);
    expect(paused.light).toEqual({ ...initial.light, azimuthDeg: 10 });
    expect(paused.sweep).toEqual({ ...playing.sweep, playing: false, startedAt: null });
  });

  it('publishes gesture states without touching tutor activity and stops the sweep only on engagement', () => {
    let state = reduce(matchLight, { type: 'playSweep' }, NOW);
    const tutor = state.tutor;
    for (const status of [
      'requesting',
      'unavailable',
      'searching',
      'ready',
      'lost',
      'off',
      'engaged',
    ] as const) {
      state = reduce(state, { type: 'setGestureStatus', status }, NOW + 10);
      expect(state.gesture).toBe(status);
      expect(state.tutor).toBe(tutor);
      expect(state.sweep.playing).toBe(status !== 'engaged');
      expect(reduce(state, { type: 'setGestureStatus', status }, NOW + 20)).toBe(state);
    }
    const direction = {
      type: 'nudgeLight',
      source: 'gesture',
      dAzimuthDeg: 1,
      dElevationDeg: 1,
    } as const;
    const preview = reduce(state, { type: 'setReferencePreview', on: true }, NOW + 30);
    expect(reduce(preview, direction, NOW + 40)).toBe(preview);
    expect(reduce(state, { ...direction, dAzimuthDeg: 0, dElevationDeg: 0 }, NOW + 40)).toBe(state);
  });

  it.each([
    { type: 'pauseSweep', azimuthDeg: 90 },
    { type: 'setIntensity', intensity: 1.25, source: 'ui' },
    { type: 'setMode', mode: 'challenge', challengeId: 'shadowTarget' },
  ] satisfies Command[])('ignores late sweep ticks after $type stops playback', (command) => {
    const stopped = reduce(sweeping, command, NOW);
    const lateTick = {
      type: 'setLightDirection',
      azimuthDeg: 100,
      elevationDeg: 45,
      source: 'sweep',
    } as const;
    expect(reduce(stopped, lateTick, NOW + 10)).toBe(stopped);
  });
});

describe('challenge modes', () => {
  it('requires a challenge ID to enter challenge mode', () => {
    expect(reduce(initial, { type: 'setMode', mode: 'challenge' }, NOW)).toBe(initial);
  });

  it('applies the start state, clears feedback and preview, and stops the sweep', () => {
    const next = reduce(
      matchLight,
      { type: 'setMode', mode: 'challenge', challengeId: 'reproduceSurface' },
      NOW,
    );
    expect(next).toEqual({
      ...matchLight,
      ...CHALLENGE_SETUPS.reproduceSurface.start,
      selectedObjectId: 'sphere',
      challengeId: 'reproduceSurface',
      challengeResult: null,
      referencePreview: false,
      sweep: { ...matchLight.sweep, playing: false, startedAt: null },
      tutor: { ...matchLight.tutor, lastActivityAt: NOW },
    });
  });

  it('restores Explore settings once across multiple challenges without resuming animation', () => {
    const saved = {
      ...initial,
      selectedObjectId: 'cube' as const,
      light: { ...initial.light, intensity: 1.9 },
      surfaces: {
        ...initial.surfaces,
        cube: { ...initial.surfaces.cube, finish: 'matte' as const },
      },
    };
    const first = reduce(
      saved,
      { type: 'setMode', mode: 'challenge', challengeId: 'shadowTarget' },
      NOW,
    );
    const second = reduce(
      first,
      { type: 'setMode', mode: 'challenge', challengeId: 'reproduceSurface' },
      NOW,
    );
    expect(second.selectedObjectId).toBe('sphere');
    expect(reduce(second, { type: 'setMode', mode: 'explore' }, NOW)).toMatchObject({
      light: saved.light,
      surfaces: saved.surfaces,
      selectedObjectId: 'cube',
      exploreSnapshot: null,
      sweep: { playing: false },
    });
  });

  it('keeps current settings if no Explore snapshot exists', () => {
    const next = reduce(matchLight, { type: 'setMode', mode: 'explore' }, NOW);
    expect(next).toEqual({
      ...matchLight,
      mode: 'explore',
      challengeId: null,
      challengeResult: null,
      referencePreview: false,
    });
    expect(next.light).toBe(matchLight.light);
    expect(next.surfaces).toBe(matchLight.surfaces);
  });

  it('toggles preview without changing the work or result', () => {
    const current = reduce(matchLight, { type: 'setReferencePreview', on: false }, NOW);
    const tutor = { ...matchLight.tutor, lastActivityAt: NOW };
    expect(current).toEqual({ ...matchLight, referencePreview: false, tutor });
    expect(current.light).toBe(matchLight.light);
    expect(current.surfaces).toBe(matchLight.surfaces);

    const preview = reduce(current, { type: 'setReferencePreview', on: true }, NOW);
    expect(preview).toEqual({ ...matchLight, tutor });
    expect(preview.light).toBe(matchLight.light);
    expect(preview.surfaces).toBe(matchLight.surfaces);
  });

  it('ignores preview without an active reference', () => {
    const preview = { type: 'setReferencePreview', on: true } as const;
    const shadowTarget = reduce(
      initial,
      { type: 'setMode', mode: 'challenge', challengeId: 'shadowTarget' },
      NOW,
    );
    expect(reduce(initial, preview, NOW)).toBe(initial);
    expect(reduce(shadowTarget, preview, NOW)).toBe(shadowTarget);
  });

  it('resets the challenge light, surfaces and result while preserving the view', () => {
    const next = reduce(matchLight, { type: 'resetChallenge' }, NOW);
    expect(next).toEqual({
      ...matchLight,
      ...CHALLENGE_SETUPS.matchLight.start,
      selectedObjectId: 'sphere',
      referencePreview: false,
      challengeResult: null,
      tutor: { ...matchLight.tutor, lastActivityAt: NOW, resets: [NOW] },
    });
  });

  it('ignores resetChallenge in Explore', () => {
    expect(reduce(initial, { type: 'resetChallenge' }, NOW)).toBe(initial);
  });

  it('checks the current light even while previewing the reference, and ignores checks in Explore', () => {
    const check = { type: 'checkChallenge' } as const;
    expect(reduce(initial, check, NOW)).toBe(initial);
    const wrong = reduce(matchLight, check, NOW);
    expect(wrong.challengeResult).toMatchObject({ passed: false });
    expect(wrong.light).toBe(matchLight.light);
    expect(wrong.referencePreview).toBe(true);
    const correct = { ...wrong, light: CHALLENGE_SETUPS.matchLight.reference.light };
    expect(reduce(correct, check, NOW).challengeResult).toMatchObject({ passed: true });
  });

  it.each([
    { type: 'setLightDirection', azimuthDeg: 70, elevationDeg: 30, source: 'ui' },
    { type: 'nudgeLight', dAzimuthDeg: 5, dElevationDeg: 0, source: 'keyboard' },
    { type: 'setIntensity', intensity: 1, source: 'ui' },
    { type: 'setLightType', lightType: 'directional' },
    { type: 'setShading', id: 'cube', shading: 'gouraud' },
    { type: 'setFinish', id: 'sphere', finish: 'matte' },
  ] satisfies Command[])('clears the result when $type changes the attempt', (command) => {
    const checked = reduce(matchLight, { type: 'checkChallenge' }, NOW);
    expect(checked.challengeResult).not.toBeNull();
    expect(reduce(checked, command, NOW).challengeResult).toBeNull();
  });

  it('keeps the result on no-op edits and view-only changes', () => {
    const sameIntensity = {
      type: 'setIntensity',
      intensity: matchLight.light.intensity,
      source: 'ui',
    } as const;
    expect(reduce(matchLight, sameIntensity, NOW).challengeResult).toBe(result);
    expect(reduce(matchLight, { type: 'resetView' }, NOW).challengeResult).toBe(result);
  });
});
