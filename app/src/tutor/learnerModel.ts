import type { Concept } from '../domain/state';
import type { Mastery, TutorState } from './types';

const { pInit, pLearn, pSlip, pGuess } = { pInit: 0.2, pLearn: 0.15, pSlip: 0.1, pGuess: 0.2 };

export const CONCEPTS = ['direction', 'intensity', 'specular', 'shading'] as const;

export const INITIAL_TUTOR_STATE: TutorState = {
  mastery: { direction: pInit, intensity: pInit, specular: pInit, shading: pInit },
  hintLevel: { shadowTarget: 0, matchLight: 0, reproduceSurface: 0 },
  log: [],
  misconception: null,
  resets: [],
  lastActivityAt: null,
  helpOffer: null,
  helpCooldownUntil: 0,
  solved: false,
  revealedCorrection: null,
  cueBoundary: null,
};

export function updateMastery(prior: number, correct: boolean): number {
  // Bayes' rule first accounts for the observed answer. The learning transition
  // then gives the remaining unmastered probability a chance to become mastered.
  const mastered = prior * (correct ? 1 - pSlip : pSlip);
  const unmastered = (1 - prior) * (correct ? pGuess : 1 - pGuess);
  const posterior = mastered / (mastered + unmastered);
  return posterior + (1 - posterior) * pLearn;
}

export function isMasteryValue(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;
}

export function loadMastery(current: Mastery, saved: unknown): Mastery {
  if (typeof saved !== 'object' || saved === null) return current;
  const profile = saved as Partial<Record<Concept, unknown>>;
  let mastery = current;
  for (const concept of CONCEPTS) {
    if (!Object.hasOwn(profile, concept)) continue;
    const value = profile[concept];
    if (!isMasteryValue(value)) continue;
    if (value !== mastery[concept]) {
      if (mastery === current) mastery = { ...current };
      mastery[concept] = value;
    }
  }
  return mastery;
}
