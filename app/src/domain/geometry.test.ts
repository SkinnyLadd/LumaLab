import { describe, expect, it } from 'vitest';
import { CHALLENGE_SETUPS } from './challenges';
import { INITIAL_STUDIO_STATE } from './defaults';
import { angleDiff, lightPosition, shadowPoint } from './geometry';
import { SCENE_OBJECTS } from './scene';

const light = { ...INITIAL_STUDIO_STATE.light, azimuthDeg: 0, elevationDeg: 30 };

describe('angleDiff', () => {
  it.each([
    [0, 360, 0],
    [720, 0, 0],
    [0, 180, -180],
    [0, -180, -180],
    [350, 10, 20],
    [10, 350, -20],
    [-725, 3, 8],
  ])('wraps the difference from %s° to %s° to %s°', (a, b, expected) => {
    expect(angleDiff(a, b)).toBe(expected);
  });
});

describe('lightPosition', () => {
  it.each([
    [0, 0, 3, 3 * Math.sqrt(3)],
    [90, 3 * Math.sqrt(3), 3, 0],
    [180, 0, 3, -3 * Math.sqrt(3)],
  ])('places a light at azimuth %s° and elevation 30°', (azimuthDeg, x, y, z) => {
    const position = lightPosition({ ...light, azimuthDeg });
    expect(position.x).toBeCloseTo(x);
    expect(position.y).toBeCloseTo(y);
    expect(position.z).toBeCloseTo(z);
  });
});

describe('shadowPoint', () => {
  it.each(['spot', 'point'] as const)(
    'follows the ray from the %s light through the object',
    (type) => {
      const hit = shadowPoint({ ...light, type }, { x: 1, y: 1, z: 0 });
      expect(hit?.x).toBeCloseTo(1.5);
      expect(hit?.z).toBeCloseTo(-1.5 * Math.sqrt(3));
    },
  );

  it('follows the directional light vector from the object', () => {
    const hit = shadowPoint({ ...light, type: 'directional' }, { x: 1, y: 1, z: 0 });
    expect(hit?.x).toBeCloseTo(1);
    expect(hit?.z).toBeCloseTo(-Math.sqrt(3));
  });

  it('returns no hit for nearly horizontal or upward rays', () => {
    const centre = { x: 1, y: 1, z: 0 };
    expect(shadowPoint({ ...light, type: 'directional', elevationDeg: 1e-10 }, centre)).toBeNull();
    expect(shadowPoint(light, { ...centre, y: lightPosition(light).y - 1e-10 })).toBeNull();
    expect(shadowPoint(light, { ...centre, y: 4 })).toBeNull();
  });

  it('puts the shadowTarget solution inside the disc and the start light outside it', () => {
    const { start, target } = CHALLENGE_SETUPS.shadowTarget;
    const centre = SCENE_OBJECTS.sphere.centre;
    const solution = shadowPoint({ ...start.light, azimuthDeg: 200, elevationDeg: 40 }, centre);
    const initial = shadowPoint(start.light, centre);
    if (!target || !solution || !initial) throw new Error('Expected a target and two ground hits.');

    expect(target.radius).toBe(0.35);
    expect(Math.hypot(solution.x - target.x, solution.z - target.z)).toBeLessThan(target.radius);
    expect(Math.hypot(initial.x - target.x, initial.z - target.z)).toBeGreaterThan(target.radius);
  });
});
