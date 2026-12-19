import type { TutorState } from '../tutor/types';

export type ObjectId = 'sphere' | 'cube' | 'torusKnot';
export type ShadingModel = 'flat' | 'gouraud' | 'phong' | 'pbr';
export type Finish = 'matte' | 'glossy';
export type LightType = 'spot' | 'point' | 'directional';
export type Mode = 'explore' | 'challenge';
export type ChallengeId = 'shadowTarget' | 'matchLight' | 'reproduceSurface';
export type GestureStatus =
  'off' | 'requesting' | 'unavailable' | 'searching' | 'ready' | 'engaged' | 'lost';

export interface LightState {
  azimuthDeg: number;
  elevationDeg: number;
  intensity: number;
  type: LightType;
}

export interface SurfaceState {
  shading: ShadingModel;
  finish: Finish;
}

export interface StudioState {
  mode: Mode;
  exploreSnapshot: Pick<StudioState, 'light' | 'surfaces' | 'selectedObjectId'> | null;
  challengeId: ChallengeId | null;
  selectedObjectId: ObjectId | null;
  light: LightState;
  surfaces: Record<ObjectId, SurfaceState>;
  referencePreview: boolean;
  sweep: { playing: boolean; startedAt: number | null; startAzimuthDeg: number };
  viewResetToken: number;
  gesture: GestureStatus;
  challengeResult: ChallengeResult | null;
  tutor: TutorState;
}

export type Concept = 'direction' | 'intensity' | 'specular' | 'shading';

export interface ChallengeSetup {
  id: ChallengeId;
  concepts: Concept[];
  start: { light: LightState; surfaces: Record<ObjectId, SurfaceState> };
  reference?: { light?: LightState; surfaces?: Partial<Record<ObjectId, SurfaceState>> };
  target?: { x: number; z: number; radius: number };
}

export interface ChallengeResult {
  passed: boolean;
  metrics: Record<string, number>;
  feedback: string;
}

export interface Tolerance {
  angleDeg: number;
  intensity: number;
  groundRadius: number;
}
