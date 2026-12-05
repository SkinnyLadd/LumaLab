import { CHALLENGE_SETUPS } from '../domain/challenges';
import { lightPosition } from '../domain/geometry';
import type { ChallengeId } from '../domain/state';
import type { Attempt, Misconception } from './types';

function lastFailure(log: readonly Attempt[], challengeId: ChallengeId) {
  const attempt = log.at(-1);
  return attempt?.challengeId === challengeId && !attempt.result.passed ? attempt : undefined;
}

function previousFailure(log: readonly Attempt[], challengeId: ChallengeId) {
  return log
    .slice(0, -1)
    .findLast((attempt) => attempt.challengeId === challengeId && !attempt.result.passed);
}

export function lightTowardShadow(
  log: readonly Attempt[],
  challengeId: ChallengeId,
): Misconception | null {
  if (challengeId !== 'shadowTarget') return null;
  const current = lastFailure(log, challengeId);
  const previous = previousFailure(log, challengeId);
  if (!current || !previous) return null;
  const target = CHALLENGE_SETUPS.shadowTarget.target;
  const lightDistance = (attempt: Attempt) => {
    const { x, z } = lightPosition(attempt.light);
    return Math.hypot(x - target.x, z - target.z);
  };
  const before = previous.result.metrics.distance;
  const after = current.result.metrics.distance;
  if (
    before === undefined ||
    after === undefined ||
    after <= before ||
    lightDistance(current) >= lightDistance(previous)
  )
    return null;
  return {
    id: 'light-toward-shadow',
    explanation:
      'Moving the light toward the ring sent the shadow farther away. Try placing the light on the opposite side of the sphere from the ring.',
  };
}

export function intensityForDirection(
  log: readonly Attempt[],
  challengeId: ChallengeId,
): Misconception | null {
  if (challengeId !== 'matchLight') return null;
  const current = lastFailure(log, challengeId);
  const previous = previousFailure(log, challengeId);
  if (!current || !previous || current.light.intensity === previous.light.intensity) return null;
  // Each result records which settings were in range under that check's tolerance.
  const needsDirection = ({ result: { metrics } }: Attempt) =>
    metrics.intensityMatches === 1 &&
    (metrics.azimuthMatches === 0 || metrics.elevationMatches === 0);
  if (!needsDirection(previous) || !needsDirection(current)) return null;
  return {
    id: 'intensity-for-direction',
    explanation:
      'You changed brightness while it was already in range and the direction was still off. Use azimuth and elevation to move the highlights and shadows.',
  };
}

export function shadingForHighlight(
  log: readonly Attempt[],
  challengeId: ChallengeId,
): Misconception | null {
  if (challengeId !== 'reproduceSurface') return null;
  const current = lastFailure(log, challengeId);
  const previous = log.at(-2);
  if (!current || previous?.challengeId !== challengeId || previous.result.passed) return null;
  const before = previous.surfaces.sphere;
  const after = current.surfaces.sphere;
  if (
    before.shading === after.shading ||
    before.finish !== after.finish ||
    current.result.metrics.finishMatches !== 0
  )
    return null;
  return {
    id: 'shading-for-highlight',
    explanation:
      'You changed shading while the sphere’s finish still differed from the reference. Finish sets the strength of the shine, and shading changes how lighting is blended across the surface.',
  };
}

export function detectMisconception(
  log: readonly Attempt[],
  challengeId: ChallengeId,
): Misconception | null {
  return (
    lightTowardShadow(log, challengeId) ??
    intensityForDirection(log, challengeId) ??
    shadingForHighlight(log, challengeId)
  );
}
