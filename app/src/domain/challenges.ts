import { INITIAL_STUDIO_STATE } from './defaults';
import { angleDiff, shadowPoint } from './geometry';
import { SCENE_OBJECTS } from './scene';
import type { ChallengeId, ChallengeResult, ChallengeSetup, StudioState, Tolerance } from './state';

export interface ChallengeDef extends ChallengeSetup {
  title: string;
  instructions: string;
  check(state: StudioState, tolerance: Tolerance): ChallengeResult;
}

const start = { light: INITIAL_STUDIO_STATE.light, surfaces: INITIAL_STUDIO_STATE.surfaces };
const shadowSolution = { azimuthDeg: 200, elevationDeg: 40 };
const sphereCentre = SCENE_OBJECTS.sphere.centre;
const target = shadowPoint({ ...start.light, ...shadowSolution }, sphereCentre);

if (target === null) throw new Error('The shadow target solution must hit the platform plane.');

export const CHALLENGE_SETUPS = {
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
} satisfies Record<ChallengeId, ChallengeSetup>;

export const DEFAULT_TOLERANCE: Tolerance = {
  angleDeg: 10,
  intensity: 0.15,
  groundRadius: CHALLENGE_SETUPS.shadowTarget.target.radius,
};

function adjustment(label: string, delta: number, unit: string): string {
  return `${delta > 0 ? 'Increase' : 'Decrease'} ${label} by ${Number(Math.abs(delta).toFixed(2))}${unit}.`;
}

function checkShadow({ light }: StudioState): ChallengeResult {
  const { x, z, radius } = CHALLENGE_SETUPS.shadowTarget.target;
  const hit = shadowPoint(light, sphereCentre);
  const distance = hit && Math.hypot(hit.x - x, hit.z - z);
  // Directional rays are parallel. Aim back from the target through the sphere
  // to find the light direction that would put the shadow at the target centre.
  const dx = sphereCentre.x - x;
  const dz = sphereCentre.z - z;
  const aim =
    light.type === 'directional'
      ? {
          azimuthDeg: Math.atan2(dx, dz) * (180 / Math.PI),
          elevationDeg: Math.atan2(sphereCentre.y, Math.hypot(dx, dz)) * (180 / Math.PI),
        }
      : shadowSolution;
  const azimuthErrorDeg = angleDiff(light.azimuthDeg, aim.azimuthDeg);
  const elevationErrorDeg = aim.elevationDeg - light.elevationDeg;
  const metrics = {
    azimuthErrorDeg,
    elevationErrorDeg,
    ...(distance === null ? {} : { distance }),
  };
  if (distance !== null && distance <= radius) {
    return {
      passed: true,
      metrics,
      feedback: 'The centre of the sphere’s shadow is inside the ring.',
    };
  }

  const location =
    distance === null
      ? 'The sphere’s shadow misses the ground.'
      : `The shadow centre is ${distance.toFixed(2)} m from the middle of the ring.`;
  const directions = [
    Math.abs(azimuthErrorDeg) >= 0.5 ? adjustment('azimuth', azimuthErrorDeg, '°') : '',
    Math.abs(elevationErrorDeg) >= 0.5 ? adjustment('elevation', elevationErrorDeg, '°') : '',
  ].filter(Boolean);
  return { passed: false, metrics, feedback: [location, ...directions].join(' ') };
}

function checkLight({ light }: StudioState, tolerance: Tolerance): ChallengeResult {
  const { light: reference } = CHALLENGE_SETUPS.matchLight.reference;
  const azimuthErrorDeg = angleDiff(light.azimuthDeg, reference.azimuthDeg);
  const elevationErrorDeg = reference.elevationDeg - light.elevationDeg;
  const intensityError = reference.intensity - light.intensity;
  const azimuthMatches = Math.abs(azimuthErrorDeg) <= tolerance.angleDeg;
  const elevationMatches = Math.abs(elevationErrorDeg) <= tolerance.angleDeg;
  // A slider value at the decimal tolerance can subtract to a few ulps above it.
  const intensityMatches = Math.abs(intensityError) <= tolerance.intensity + Number.EPSILON;
  const metrics = {
    azimuthErrorDeg,
    elevationErrorDeg,
    intensityError,
    azimuthMatches: Number(azimuthMatches),
    elevationMatches: Number(elevationMatches),
    intensityMatches: Number(intensityMatches),
  };
  const feedback: string[] = [];
  if (!azimuthMatches) {
    feedback.push(adjustment('azimuth', azimuthErrorDeg, '°'));
  }
  if (!elevationMatches) {
    feedback.push(adjustment('elevation', elevationErrorDeg, '°'));
  }
  if (!intensityMatches) {
    feedback.push(adjustment('intensity', intensityError, '×'));
  }
  return {
    passed: feedback.length === 0,
    metrics,
    feedback:
      feedback.join(' ') || 'Azimuth, elevation, and intensity are within the reference limits.',
  };
}

function checkSurface({ surfaces }: StudioState): ChallengeResult {
  const { sphere: reference } = CHALLENGE_SETUPS.reproduceSurface.reference.surfaces;
  const { sphere } = surfaces;
  const shadingMatches = sphere.shading === reference.shading;
  const finishMatches = sphere.finish === reference.finish;
  const passed = shadingMatches && finishMatches;
  const feedback = [
    shadingMatches ? '' : `Set the sphere’s shading to ${reference.shading}.`,
    finishMatches ? '' : `Set the sphere’s finish to ${reference.finish}.`,
  ].filter(Boolean);
  return {
    passed,
    metrics: { shadingMatches: Number(shadingMatches), finishMatches: Number(finishMatches) },
    feedback: passed
      ? 'The sphere matches the reference. Flat shading shows the faces, and a matte finish softens highlights.'
      : feedback.join(' '),
  };
}

export const CHALLENGES: Record<ChallengeId, ChallengeDef> = {
  shadowTarget: {
    ...CHALLENGE_SETUPS.shadowTarget,
    title: 'Shadow target',
    instructions:
      'Adjust azimuth and elevation to move the sphere’s shadow. The challenge passes when the centre of the shadow is inside the ring on the ground.',
    check: checkShadow,
  },
  matchLight: {
    ...CHALLENGE_SETUPS.matchLight,
    title: 'Match the reference light',
    instructions:
      'Compare the scene with the reference. Adjust azimuth, elevation, and intensity until all three are close to the reference light.',
    check: checkLight,
  },
  reproduceSurface: {
    ...CHALLENGE_SETUPS.reproduceSurface,
    title: 'Reproduce the surface',
    instructions:
      'Compare the sphere with the reference. Change its shading and finish. Both settings must match the reference exactly.',
    check: checkSurface,
  },
};

export function displayedState(state: StudioState): StudioState {
  if (!state.referencePreview || !state.challengeId) return state;
  const challenge: ChallengeSetup = CHALLENGE_SETUPS[state.challengeId];
  const { reference } = challenge;
  if (!reference) return state;
  return {
    ...state,
    light: reference.light ?? state.light,
    surfaces: reference.surfaces ? { ...state.surfaces, ...reference.surfaces } : state.surfaces,
  };
}
