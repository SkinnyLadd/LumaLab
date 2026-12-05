import { lightPosition } from '../../domain/geometry';
import { LIGHT_RADIUS } from '../../domain/scene';
import type { LightState, LightType } from '../../domain/state';

export const MAIN_LIGHT_COLOUR = 0xffebce;
export const SPOT_ANGLE = Math.PI / 4;
export const SPOT_PENUMBRA = 0.65;
export const FILL = { sky: 0xe6efff, ground: 0x8f8076, intensity: 1.35 };

const LIGHT_INDEX = { spot: 0, point: 1, directional: 2 } satisfies Record<LightType, number>;

export function lightUniformValues(light: LightState) {
  const position = lightPosition(light);
  // The axis points along the rays, from the light toward the origin.
  const direction = {
    x: -position.x / LIGHT_RADIUS,
    y: -position.y / LIGHT_RADIUS,
    z: -position.z / LIGHT_RADIUS,
  };
  // Spot and point fall off by 1/r². At the scene centre they deliver the same
  // irradiance as the directional light (whose rays have no distance falloff).
  const intensity = light.intensity * 2.35 * (light.type === 'directional' ? 1 : LIGHT_RADIUS ** 2);
  return {
    position,
    direction,
    type: LIGHT_INDEX[light.type],
    colour: MAIN_LIGHT_COLOUR,
    intensity,
    coneCos: Math.cos(SPOT_ANGLE),
    penumbraCos: Math.cos(SPOT_ANGLE * (1 - SPOT_PENUMBRA)),
  };
}
