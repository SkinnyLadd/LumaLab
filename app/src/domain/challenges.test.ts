import { describe, expect, it } from 'vitest';
import { CHALLENGES, DEFAULT_TOLERANCE, displayedState } from './challenges';
import { INITIAL_STUDIO_STATE as initial } from './defaults';
import { angleDiff } from './geometry';
import type { ChallengeId, LightState, StudioState } from './state';

function withLight(light: Partial<LightState>): StudioState {
  return { ...initial, light: { ...initial.light, ...light } };
}

describe('shadow target check', () => {
  it('checks the known spot solution and reports how to move the light after a miss', () => {
    const { check } = CHALLENGES.shadowTarget;
    expect(
      check(withLight({ azimuthDeg: 200, elevationDeg: 40 }), DEFAULT_TOLERANCE),
    ).toMatchObject({
      passed: true,
      metrics: { distance: 0 },
    });
    const miss = check(initial, DEFAULT_TOLERANCE);
    expect(miss.passed).toBe(false);
    expect(miss.feedback).toMatch(
      /m from the middle of the ring.*Increase azimuth by 155°.*Decrease elevation by 5°/,
    );
  });

  it('uses parallel rays for directional lights at either side of the target edge', () => {
    const { target, check } = CHALLENGES.shadowTarget;
    if (!target) throw new Error('Expected a shadow target');
    // A directional light facing +Z moves the shadow along -Z. Choose a
    // direction through the front edge of the target along the platform plane.
    const dx = -1.6 - target.x;
    const dz = 0.4 - (target.z + target.radius);
    const azimuthDeg = Math.atan2(dx, dz) * (180 / Math.PI);
    const elevationDeg = Math.atan2(0.6, Math.hypot(dx, dz)) * (180 / Math.PI);
    const checkDirection = (elevation: number) =>
      check(
        withLight({ azimuthDeg, elevationDeg: elevation, type: 'directional' }),
        DEFAULT_TOLERANCE,
      );
    expect(checkDirection(elevationDeg + 1e-8).metrics.distance).toBeCloseTo(target.radius, 8);
    expect(checkDirection(elevationDeg + 1e-8).passed).toBe(true);
    expect(checkDirection(elevationDeg - 1e-8).passed).toBe(false);
    expect(check(withLight({ azimuthDeg, elevationDeg }), DEFAULT_TOLERANCE).passed).toBe(false);
  });

  it('gives feedback when the shadow ray has no ground hit', () => {
    expect(
      CHALLENGES.shadowTarget.check(withLight({ elevationDeg: 0 }), DEFAULT_TOLERANCE),
    ).toMatchObject({
      passed: false,
      feedback: expect.stringContaining('misses the ground'),
    });
  });
});

describe('reference light check', () => {
  const { check } = CHALLENGES.matchLight;

  it('includes all three tolerance boundaries', () => {
    expect(
      check(withLight({ azimuthDeg: 310, elevationDeg: 20, intensity: 1.55 }), DEFAULT_TOLERANCE),
    ).toMatchObject({
      passed: true,
      metrics: { azimuthErrorDeg: -10, elevationErrorDeg: 10 },
    });
    expect(
      check(withLight({ azimuthDeg: 290, elevationDeg: 40, intensity: 1.25 }), DEFAULT_TOLERANCE)
        .passed,
    ).toBe(true);
  });

  it.each([
    [{ azimuthDeg: 289.99 }, 'Increase azimuth by 10.01°.'],
    [{ elevationDeg: 40.01 }, 'Decrease elevation by 10.01°.'],
    [{ intensity: 1.56 }, 'Decrease intensity by 0.16×.'],
  ])('reports the value beyond tolerance for %o', (adjusted, feedback) => {
    expect(
      check(
        withLight({ azimuthDeg: 300, elevationDeg: 30, intensity: 1.4, ...adjusted }),
        DEFAULT_TOLERANCE,
      ),
    ).toMatchObject({ passed: false, feedback });
  });

  it('uses the shortest azimuth difference across zero (355° versus 5°)', () => {
    expect(angleDiff(355, 5)).toBe(10);
    expect(angleDiff(5, 355)).toBe(-10);
    const tolerance = { ...DEFAULT_TOLERANCE, angleDeg: 65 };
    const state = withLight({ azimuthDeg: 5, elevationDeg: 30, intensity: 1.4 });
    expect(check(state, tolerance)).toMatchObject({
      passed: true,
      metrics: { azimuthErrorDeg: -65 },
    });
    expect(check({ ...state, light: { ...state.light, azimuthDeg: 6 } }, tolerance)).toMatchObject({
      passed: false,
      metrics: { azimuthErrorDeg: -66 },
    });
  });
});

describe('surface check', () => {
  it.each([
    ['flat', 'matte', true, 1, 1],
    ['flat', 'glossy', false, 1, 0],
    ['phong', 'matte', false, 0, 1],
    ['phong', 'glossy', false, 0, 0],
  ] as const)(
    'checks sphere shading %s and finish %s independently',
    (shading, finish, passed, shadingMatches, finishMatches) => {
      const surfaces = {
        ...initial.surfaces,
        sphere: { shading, finish },
        cube: { shading: 'flat', finish: 'matte' },
      } as const;
      expect(
        CHALLENGES.reproduceSurface.check({ ...initial, surfaces }, DEFAULT_TOLERANCE),
      ).toMatchObject({ passed, metrics: { shadingMatches, finishMatches } });
    },
  );
});

describe('displayedState', () => {
  const preview = (challengeId: ChallengeId): StudioState => ({
    ...initial,
    mode: 'challenge',
    challengeId,
    referencePreview: true,
  });

  it('returns the same snapshot with preview off or without a reference', () => {
    const current = { ...preview('matchLight'), referencePreview: false };
    const noReference = preview('shadowTarget');
    expect(displayedState(current)).toBe(current);
    expect(displayedState(noReference)).toBe(noReference);
    expect(displayedState(initial)).toBe(initial);
  });

  it('substitutes the reference light without modifying the current light or surfaces', () => {
    const state = Object.freeze(preview('matchLight'));
    const shown = displayedState(state);
    expect(shown.light).toBe(CHALLENGES.matchLight.reference?.light);
    expect(shown.surfaces).toBe(state.surfaces);
    expect(state.light).toBe(initial.light);
  });

  it('overlays only the referenced surface without modifying current surfaces', () => {
    const state = Object.freeze({
      ...preview('reproduceSurface'),
      surfaces: Object.freeze({ ...initial.surfaces }),
    });
    const shown = displayedState(state);
    expect(shown.surfaces.sphere).toEqual({ shading: 'flat', finish: 'matte' });
    expect(shown.surfaces.cube).toBe(state.surfaces.cube);
    expect(shown.surfaces.torusKnot).toBe(state.surfaces.torusKnot);
    expect(shown.light).toBe(state.light);
    expect(state.surfaces.sphere).toBe(initial.surfaces.sphere);
  });
});
