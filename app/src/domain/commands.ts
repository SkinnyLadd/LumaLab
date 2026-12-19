import type { Mastery } from '../tutor/types';
import type {
  ChallengeId,
  Finish,
  GestureStatus,
  LightType,
  Mode,
  ObjectId,
  ShadingModel,
} from './state';

export type InputSource = 'ui' | 'keyboard' | 'gesture' | 'sweep';

export type Command =
  | { type: 'selectObject'; id: ObjectId | null }
  | { type: 'setLightDirection'; azimuthDeg: number; elevationDeg: number; source: InputSource }
  | { type: 'nudgeLight'; dAzimuthDeg: number; dElevationDeg: number; source: InputSource }
  | { type: 'setIntensity'; intensity: number; source: InputSource }
  | { type: 'setLightType'; lightType: LightType }
  | { type: 'setGestureStatus'; status: GestureStatus }
  | { type: 'setShading'; id: ObjectId; shading: ShadingModel }
  | { type: 'setFinish'; id: ObjectId; finish: Finish }
  | { type: 'setMode'; mode: Mode; challengeId?: ChallengeId }
  | { type: 'setReferencePreview'; on: boolean }
  | { type: 'playSweep' }
  | { type: 'pauseSweep'; azimuthDeg: number }
  | { type: 'resetView' }
  | { type: 'resetChallenge' }
  | { type: 'checkChallenge' }
  | { type: 'tutorTick' }
  | { type: 'dismissHelp' }
  | { type: 'tutorRevealCorrection' }
  | { type: 'tutorForget' }
  | { type: 'tutorLoad'; mastery: Partial<Mastery> };
