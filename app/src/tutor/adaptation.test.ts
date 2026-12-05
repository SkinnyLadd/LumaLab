import { describe, expect, it } from 'vitest';
import { CHALLENGES, DEFAULT_TOLERANCE } from '../domain/challenges';
import { INITIAL_STUDIO_STATE } from '../domain/defaults';
import { recommendChallenge, toleranceFor } from './adaptation';
import { hintFor, nextHintLevel } from './hints';
import { INITIAL_TUTOR_STATE, updateMastery } from './learnerModel';
import type { Attempt, HintLevel } from './types';

describe('learner model', () => {
  it('updates on a pass with the posterior before the learning transition', () => {
    // With prior .2, the posterior after a pass is (.2 × .9) / (.2 × .9 + .8 × .2) = 9/17.
    // Then 9/17 + (8/17 × .15) = .60.
    expect(updateMastery(0.2, true)).toBeCloseTo(0.6);
  });

  it('updates on a failure and handles mastery at the endpoints', () => {
    expect(updateMastery(0.2, false)).toBeCloseTo(0.17575757575757575);
    expect(updateMastery(0, true)).toBe(0.15);
    expect(updateMastery(1, false)).toBe(1);
  });

  it('tightens only when every relevant concept is at least 80%', () => {
    const tutor = {
      ...INITIAL_TUTOR_STATE,
      mastery: { ...INITIAL_TUTOR_STATE.mastery, direction: 0.8, intensity: 0.7999 },
    };
    expect(toleranceFor(tutor, 'matchLight')).toBe(DEFAULT_TOLERANCE);
    expect(toleranceFor(tutor, 'shadowTarget')).toEqual({
      angleDeg: 5,
      intensity: 0.08,
      groundRadius: DEFAULT_TOLERANCE.groundRadius,
    });
    expect(
      toleranceFor({ ...tutor, mastery: { ...tutor.mastery, intensity: 0.8 } }, 'matchLight'),
    ).toEqual({ angleDeg: 5, intensity: 0.08, groundRadius: DEFAULT_TOLERANCE.groundRadius });
  });

  it('recommends the lowest mean, skips the active challenge, and explains the choice', () => {
    const mastery = { direction: 0.6, intensity: 0.02, specular: 0.25, shading: 0.45 };
    expect(recommendChallenge(mastery, null)).toEqual({
      challengeId: 'matchLight',
      reason: expect.stringContaining('31% for direction and intensity'),
    });
    expect(recommendChallenge(mastery, 'matchLight')).toEqual({
      challengeId: 'reproduceSurface',
      reason: expect.stringContaining('35% for specular highlights and shading'),
    });
  });
});

describe('hint ladder', () => {
  it('escalates from the concept to qualitative direction to the check feedback', () => {
    const challengeId = 'shadowTarget';
    const result = CHALLENGES[challengeId].check(INITIAL_STUDIO_STATE, DEFAULT_TOLERANCE);
    const attempt: Attempt = {
      challengeId,
      at: 0,
      light: INITIAL_STUDIO_STATE.light,
      surfaces: INITIAL_STUDIO_STATE.surfaces,
      result,
      hintLevel: 0,
    };
    expect(hintFor(attempt)).toBe('Shadows fall on the side opposite the light.');
    expect(hintFor({ ...attempt, hintLevel: 1 })).toContain('Lower the light.');
    expect(hintFor({ ...attempt, hintLevel: 2 })).toBe(result.feedback);
    const levels = [0, 1, 2] as const;
    expect(levels.map((level) => nextHintLevel(level, false))).toEqual([1, 2, 2]);
    expect(levels.map((level) => nextHintLevel(level, true))).toEqual([0, 0, 0]);
  });

  it.each([
    ['matchLight', 'Make the light brighter.'],
    ['reproduceSurface', 'Try a finish with a softer highlight.'],
  ] as const)('uses the metrics to give a qualitative hint for %s', (challengeId, expected) => {
    const attempt = {
      challengeId,
      at: 0,
      light: INITIAL_STUDIO_STATE.light,
      surfaces: INITIAL_STUDIO_STATE.surfaces,
      result: CHALLENGES[challengeId].check(INITIAL_STUDIO_STATE, DEFAULT_TOLERANCE),
      hintLevel: 1 as HintLevel,
    };
    expect(hintFor(attempt)).toContain(expected);
    expect(hintFor(attempt)).not.toBe(attempt.result.feedback);
  });
});
