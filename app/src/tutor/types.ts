import type {
  ChallengeId,
  ChallengeResult,
  Concept,
  LightState,
  ObjectId,
  SurfaceState,
} from '../domain/state';

export type Mastery = Record<Concept, number>;
export type HintLevel = 0 | 1 | 2;

export interface Misconception {
  id: string;
  explanation: string;
}

export interface Attempt {
  challengeId: ChallengeId;
  at: number;
  light: LightState;
  surfaces: Record<ObjectId, SurfaceState>;
  result: ChallengeResult;
  hintLevel: HintLevel;
}

export interface TutorState {
  mastery: Mastery;
  hintLevel: Record<ChallengeId, HintLevel>;
  log: Attempt[];
  misconception: Misconception | null;
}
