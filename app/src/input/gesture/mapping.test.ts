import { expect, it } from 'vitest';
import { mapGesture } from './mapping';

it('maps camera-left and up to increasing angles in the mirrored preview', () => {
  expect(mapGesture({ x: -0.25, y: -0.5 })).toEqual({
    type: 'nudgeLight',
    source: 'gesture',
    dAzimuthDeg: 45,
    dElevationDeg: 60,
  });
  expect(mapGesture({ x: 0.25, y: 0.5 })).toMatchObject({ dAzimuthDeg: -45, dElevationDeg: -60 });
  expect(mapGesture({ x: 0, y: 0 })).toMatchObject({ dAzimuthDeg: 0, dElevationDeg: 0 });
});
