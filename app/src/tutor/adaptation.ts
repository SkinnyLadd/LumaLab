import { CHALLENGES, DEFAULT_TOLERANCE } from '../domain/challenges';
import type { ChallengeId, Concept, Tolerance } from '../domain/state';
import type { Mastery, TutorState } from './types';

const TIGHT_TOLERANCE = { ...DEFAULT_TOLERANCE, angleDeg: 5, intensity: 0.08 };

export const CONCEPT_LABELS: Record<Concept, string> = {
  direction: 'Direction',
  intensity: 'Brightness',
  specular: 'Specular highlights',
  shading: 'Shading',
};

export function toleranceFor(tutor: TutorState, challengeId: ChallengeId): Tolerance {
  return CHALLENGES[challengeId].concepts.every((concept) => tutor.mastery[concept] >= 0.8)
    ? TIGHT_TOLERANCE
    : DEFAULT_TOLERANCE;
}

export function recommendChallenge(
  mastery: Mastery,
  activeChallengeId: ChallengeId | null,
): { challengeId: ChallengeId; reason: string } {
  let recommended = CHALLENGES.shadowTarget;
  let lowestMean = Infinity;
  for (const challenge of Object.values(CHALLENGES)) {
    if (challenge.id === activeChallengeId) continue;
    const mean =
      challenge.concepts.reduce((sum, concept) => sum + mastery[concept], 0) /
      challenge.concepts.length;
    if (mean < lowestMean) {
      recommended = challenge;
      lowestMean = mean;
    }
  }
  const concepts = recommended.concepts
    .map((concept) => CONCEPT_LABELS[concept].toLowerCase())
    .join(' and ');
  const choices = activeChallengeId ? 'the other challenges' : 'all challenges';
  return {
    challengeId: recommended.id,
    reason: `Among ${choices}, this one has the lowest estimated mastery (${Math.round(lowestMean * 100)}% for ${concepts}).`,
  };
}
