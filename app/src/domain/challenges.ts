import { INITIAL_STUDIO_STATE } from './defaults';
import { shadowPoint } from './geometry';
import { SCENE_OBJECTS } from './scene';
import type { ChallengeId, ChallengeSetup } from './state';

const start = { light: INITIAL_STUDIO_STATE.light, surfaces: INITIAL_STUDIO_STATE.surfaces };
const target = shadowPoint(
  { ...start.light, azimuthDeg: 200, elevationDeg: 40 },
  SCENE_OBJECTS.sphere.centre,
);

if (target === null) throw new Error('The shadow target solution must hit the platform plane.');

export const CHALLENGE_SETUPS: Record<ChallengeId, ChallengeSetup> = {
  shadowTarget: {
    id: 'shadowTarget',
    concepts: ['direction'],
    start,
    target: { ...target, radius: 0.35 },
  },
  matchLight: {
    id: 'matchLight',
    concepts: ['direction', 'intensity'],
    start,
    reference: { light: { azimuthDeg: 300, elevationDeg: 30, intensity: 1.4, type: 'spot' } },
  },
  reproduceSurface: {
    id: 'reproduceSurface',
    concepts: ['specular', 'shading'],
    start,
    reference: { surfaces: { sphere: { shading: 'flat', finish: 'matte' } } },
  },
};
