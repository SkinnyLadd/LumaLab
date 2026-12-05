import { describe, expect, it } from 'vitest';
import { CHALLENGES, DEFAULT_TOLERANCE } from '../domain/challenges';
import { INITIAL_STUDIO_STATE as initial } from '../domain/defaults';
import type { ChallengeId, StudioState, SurfaceState, Tolerance } from '../domain/state';
import { intensityForDirection, lightTowardShadow, shadingForHighlight } from './misconceptions';
import type { Attempt } from './types';

function attempt(
  challengeId: ChallengeId,
  changes: Partial<StudioState>,
  tolerance: Tolerance = DEFAULT_TOLERANCE,
): Attempt {
  const state = { ...initial, ...changes };
  return {
    challengeId,
    at: 0,
    light: state.light,
    surfaces: state.surfaces,
    hintLevel: 0,
    result: CHALLENGES[challengeId].check(state, tolerance),
  };
}

describe('misconceptions', () => {
  it('spots light movement toward the target when the shadow moves away', () => {
    const shadow = (azimuthDeg: number) =>
      attempt('shadowTarget', { light: { ...initial.light, azimuthDeg } });
    const before = shadow(250);
    const after = shadow(290);
    expect(lightTowardShadow([before, after], 'shadowTarget')).toEqual({
      id: 'light-toward-shadow',
      explanation: expect.stringContaining('sent the shadow farther away'),
    });
    expect(lightTowardShadow([after, before], 'shadowTarget')).toBeNull();
    expect(lightTowardShadow([before, after], 'matchLight')).toBeNull();
  });

  it('spots in-range intensity changes during failed direction checks', () => {
    const match = (intensity: number, tolerance?: Tolerance) =>
      attempt('matchLight', { light: { ...initial.light, intensity } }, tolerance);
    const before = match(1.35);
    const after = match(1.45);
    expect(intensityForDirection([before, after], 'matchLight')).toEqual({
      id: 'intensity-for-direction',
      explanation: expect.stringContaining('brightness while it was already in range'),
    });
    expect(intensityForDirection([before, before], 'matchLight')).toBeNull();
    expect(intensityForDirection([match(1.1), after], 'matchLight')).toBeNull();
    const tight = { ...DEFAULT_TOLERANCE, intensity: 0.08 };
    expect(intensityForDirection([match(1.3, tight), after], 'matchLight')).toBeNull();
  });

  it('spots consecutive shading changes while the sphere finish stays wrong', () => {
    const surface = (sphere: SurfaceState) =>
      attempt('reproduceSurface', { surfaces: { ...initial.surfaces, sphere } });
    const before = surface({ shading: 'phong', finish: 'glossy' });
    const after = surface({ shading: 'gouraud', finish: 'glossy' });
    expect(shadingForHighlight([before, after], 'reproduceSurface')).toEqual({
      id: 'shading-for-highlight',
      explanation: expect.stringContaining('Finish sets the strength of the shine'),
    });
    const pass = surface({ shading: 'flat', finish: 'matte' });
    const correctFinish = surface({ shading: 'gouraud', finish: 'matte' });
    expect(shadingForHighlight([before, pass, after], 'reproduceSurface')).toBeNull();
    expect(shadingForHighlight([before, correctFinish], 'reproduceSurface')).toBeNull();
  });
});
