import { describe, expect, it } from 'vitest';
import { lightPosition } from '../../domain/geometry';
import { LIGHT_RADIUS } from '../../domain/scene';
import type { LightState, LightType } from '../../domain/state';
import { lightUniformValues, SPOT_ANGLE, SPOT_PENUMBRA } from './lightParameters';

const types = [
  ['spot', 0],
  ['point', 1],
  ['directional', 2],
] as const satisfies readonly (readonly [LightType, number])[];

describe('lightUniformValues', () => {
  it.each(types)(
    'uses the domain orbit and a unit axis toward the origin for %s',
    (type, index) => {
      const state: LightState = { type, azimuthDeg: 357, elevationDeg: 10, intensity: 1 };
      const values = lightUniformValues(state);
      const { x, y, z } = lightPosition(state);
      expect(values.position).toEqual({ x, y, z });
      expect(values.type).toBe(index);
      expect(Math.hypot(values.direction.x, values.direction.y, values.direction.z)).toBeCloseTo(1);
      expect(values.direction.x * LIGHT_RADIUS).toBeCloseTo(-x);
      expect(values.direction.y * LIGHT_RADIUS).toBeCloseTo(-y);
      expect(values.direction.z * LIGHT_RADIUS).toBeCloseTo(-z);
    },
  );

  it('uses equal centre irradiance and preserves the zero intensity setting', () => {
    const state = { azimuthDeg: 120, elevationDeg: 80, intensity: 1.5 };
    const spot = lightUniformValues({ ...state, type: 'spot' });
    const point = lightUniformValues({ ...state, type: 'point' });
    const directional = lightUniformValues({ ...state, type: 'directional' });
    expect(spot.intensity).toBe(point.intensity);
    expect(spot.intensity / LIGHT_RADIUS ** 2).toBeCloseTo(directional.intensity);
    for (const [type] of types) {
      expect(lightUniformValues({ ...state, type, intensity: 0 }).intensity).toBe(0);
    }
  });

  it('converts the spotlight half-angle and penumbra to cosine thresholds', () => {
    const values = lightUniformValues({
      type: 'spot',
      azimuthDeg: 45,
      elevationDeg: 45,
      intensity: 1,
    });
    expect(values.coneCos).toBeCloseTo(Math.cos(SPOT_ANGLE));
    expect(values.penumbraCos).toBeCloseTo(Math.cos(SPOT_ANGLE * (1 - SPOT_PENUMBRA)));
    expect(values.penumbraCos).toBeGreaterThan(values.coneCos);
  });
});
