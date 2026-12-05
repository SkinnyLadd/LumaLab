import type { Command } from '../../domain/commands';
import type { Point } from './pinchMachine';

// Moving across one full preview width turns 180°. Half its height changes elevation by 60°.
export const AZIMUTH_GAIN = 180;
export const ELEVATION_GAIN = 120;

export function mapGesture(delta: Point): Extract<Command, { type: 'nudgeLight' }> {
  return {
    type: 'nudgeLight',
    // The mirrored preview reverses camera x. Up is negative camera y and raises the light.
    dAzimuthDeg: delta.x === 0 ? 0 : -delta.x * AZIMUTH_GAIN,
    dElevationDeg: delta.y === 0 ? 0 : -delta.y * ELEVATION_GAIN,
    source: 'gesture',
  };
}
