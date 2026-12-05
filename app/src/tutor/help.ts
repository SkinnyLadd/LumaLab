import type { ChallengeId } from '../domain/state';
import type { TutorState } from './types';

export const TUTOR_TICK_MS = 5_000;
const RAPID_WINDOW_MS = 60_000;
const IDLE_MS = 45_000;
const COOLDOWN_MS = 120_000;
const RAPID_THRESHOLD = 3;
const RESET_LIMIT = 10;

export function recordReset(resets: number[], now: number): number[] {
  return [...resets.slice(1 - RESET_LIMIT), now];
}

export function dismissHelp(tutor: TutorState, now: number): TutorState {
  return { ...tutor, helpOffer: null, helpCooldownUntil: now + COOLDOWN_MS };
}

export function evaluateHelp(
  tutor: TutorState,
  challengeId: ChallengeId,
  now: number,
  checkIdle: boolean,
): TutorState {
  if (tutor.helpOffer || now < tutor.helpCooldownUntil) return tutor;

  const inWindow = (at: number) => at >= now - RAPID_WINDOW_MS && at <= now;
  const failures = tutor.log.filter(
    (attempt) =>
      attempt.challengeId === challengeId && !attempt.result.passed && inWindow(attempt.at),
  ).length;
  if (failures >= RAPID_THRESHOLD) {
    return { ...tutor, helpOffer: { reason: 'failedChecks', at: now } };
  }
  if (tutor.resets.filter(inWindow).length >= RAPID_THRESHOLD) {
    return { ...tutor, helpOffer: { reason: 'resets', at: now } };
  }
  if (
    checkIdle &&
    !tutor.solved &&
    tutor.lastActivityAt !== null &&
    now - tutor.lastActivityAt >= IDLE_MS
  ) {
    return { ...tutor, helpOffer: { reason: 'idle', at: now } };
  }
  return tutor;
}
