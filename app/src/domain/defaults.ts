import { INITIAL_TUTOR_STATE } from '../tutor/learnerModel';
import type { StudioState } from './state';

export const INITIAL_STUDIO_STATE: StudioState = {
  mode: 'explore',
  challengeId: null,
  selectedObjectId: 'sphere',
  exploreSnapshot: null,
  light: { azimuthDeg: 45, elevationDeg: 45, intensity: 1, type: 'spot' },
  surfaces: {
    sphere: { shading: 'phong', finish: 'glossy' },
    cube: { shading: 'phong', finish: 'glossy' },
    torusKnot: { shading: 'phong', finish: 'glossy' },
  },
  referencePreview: false,
  sweep: { playing: false, startedAt: null, startAzimuthDeg: 45 },
  viewResetToken: 0,
  gesture: 'off',
  challengeResult: null,
  tutor: INITIAL_TUTOR_STATE,
};
