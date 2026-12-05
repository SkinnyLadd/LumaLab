import type { ChallengeId, StudioState } from '../domain/state';
import type { TutorState } from './types';

export type LightControl = 'direction' | 'height' | 'brightness';
export type SurfaceControl = 'shading' | 'finish';

export type Cue =
  | { kind: 'none' }
  | { kind: 'shadowRay'; control: 'direction' | 'height' }
  | { kind: 'matchLight'; controls: LightControl[] }
  | { kind: 'surface'; controls: SurfaceControl[] };

const NONE = { kind: 'none' } as const;

function latestAttempt(tutor: TutorState, challengeId: ChallengeId) {
  return tutor.log.findLast((attempt) => attempt.challengeId === challengeId);
}

export function cueBoundaryFor(
  tutor: TutorState,
  challengeId: ChallengeId,
): TutorState['cueBoundary'] {
  const latest = latestAttempt(tutor, challengeId);
  const attempt = latest && !latest.result.passed && latest.hintLevel >= 1 ? latest : undefined;
  // Only records that can trigger a cue need a boundary. Identity distinguishes
  // a fresh check or offer even when several commands share a clock reading.
  return attempt || tutor.helpOffer ? { attempt, helpOffer: tutor.helpOffer } : null;
}

export function cueFor({ mode, challengeId, referencePreview, tutor }: StudioState): Cue {
  if (mode !== 'challenge' || !challengeId || referencePreview || tutor.solved) return NONE;

  const latest = latestAttempt(tutor, challengeId);
  const attempt = latest?.result.passed ? undefined : latest;
  const newFailure = attempt && attempt !== tutor.cueBoundary?.attempt && attempt.hintLevel >= 1;
  const newOffer = tutor.helpOffer && tutor.helpOffer !== tutor.cueBoundary?.helpOffer;
  if (!newFailure && !newOffer) return NONE;

  const metrics = attempt?.result.metrics;
  switch (challengeId) {
    case 'shadowTarget': {
      const azimuth = Math.abs(metrics?.azimuthErrorDeg ?? 0);
      const elevation = Math.abs(metrics?.elevationErrorDeg ?? 0);
      return { kind: 'shadowRay', control: elevation > azimuth ? 'height' : 'direction' };
    }
    case 'matchLight': {
      const controls: LightControl[] = [];
      if (metrics?.azimuthMatches !== 1) controls.push('direction');
      if (metrics?.elevationMatches !== 1) controls.push('height');
      if (metrics?.intensityMatches !== 1) controls.push('brightness');
      return { kind: 'matchLight', controls };
    }
    case 'reproduceSurface': {
      const controls: SurfaceControl[] = [];
      if (metrics?.shadingMatches !== 1) controls.push('shading');
      if (metrics?.finishMatches !== 1) controls.push('finish');
      return { kind: 'surface', controls };
    }
  }
}
