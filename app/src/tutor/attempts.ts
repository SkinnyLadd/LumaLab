import { CHALLENGES } from '../domain/challenges';
import type { ChallengeId, ChallengeResult, StudioState } from '../domain/state';
import { nextHintLevel } from './hints';
import { updateMastery } from './learnerModel';
import { detectMisconception } from './misconceptions';
import type { Attempt, TutorState } from './types';

const LOG_LIMIT = 20;

export function recordAttempt(
  state: StudioState,
  challengeId: ChallengeId,
  result: ChallengeResult,
  now: number,
): TutorState {
  const { tutor, light, surfaces } = state;
  const hintLevel = tutor.hintLevel[challengeId];
  // Reducer snapshots are immutable, so later scene edits preserve these values.
  const attempt: Attempt = {
    challengeId,
    at: now,
    light,
    surfaces,
    result,
    hintLevel: result.passed ? 0 : hintLevel,
  };
  const log = [...tutor.log.slice(1 - LOG_LIMIT), attempt];
  let mastery = tutor.mastery;
  for (const concept of CHALLENGES[challengeId].concepts) {
    const next = updateMastery(mastery[concept], result.passed);
    if (next !== mastery[concept]) {
      if (mastery === tutor.mastery) mastery = { ...mastery };
      mastery[concept] = next;
    }
  }
  return {
    ...tutor,
    mastery,
    hintLevel: { ...tutor.hintLevel, [challengeId]: nextHintLevel(hintLevel, result.passed) },
    log,
    misconception: detectMisconception(log, challengeId),
    solved: tutor.solved || result.passed,
    revealedCorrection: null,
  };
}
