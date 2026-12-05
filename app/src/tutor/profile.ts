import { CONCEPTS, isMasteryValue } from './learnerModel';
import type { Mastery } from './types';

export const PROFILE_KEY = 'lumalab.profile.v1';

export function serializeProfile(mastery: Mastery): string {
  return JSON.stringify({ version: 1, mastery });
}

export function parseProfile(raw: string | null): Mastery | null {
  if (raw === null) return null;
  try {
    const profile: unknown = JSON.parse(raw);
    if (
      typeof profile !== 'object' ||
      profile === null ||
      !('version' in profile) ||
      profile.version !== 1 ||
      !('mastery' in profile) ||
      typeof profile.mastery !== 'object' ||
      profile.mastery === null
    ) {
      return null;
    }
    const mastery = profile.mastery as Partial<Record<keyof Mastery, unknown>>;
    for (const concept of CONCEPTS) {
      if (!Object.hasOwn(mastery, concept) || !isMasteryValue(mastery[concept])) return null;
    }
    const { direction, intensity, specular, shading } = mastery as Mastery;
    return { direction, intensity, specular, shading };
  } catch {
    return null;
  }
}
