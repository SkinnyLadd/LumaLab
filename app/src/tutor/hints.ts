import type { ChallengeId } from '../domain/state';
import type { Attempt, HintLevel } from './types';

const CONCEPT_HINTS: Record<ChallengeId, string> = {
  shadowTarget: 'Shadows fall on the side opposite the light.',
  matchLight: 'Direction and Height move shadows. Brightness changes their contrast.',
  reproduceSurface: 'Shading affects how light varies across a surface. Finish controls its shine.',
};

export function nextHintLevel(level: HintLevel, passed: boolean): HintLevel {
  if (passed) return 0;
  return level === 0 ? 1 : 2;
}

function directionHint(azimuth: number, elevation: number): string[] {
  const directions: string[] = [];
  if (azimuth !== 0) {
    const action = azimuth > 0 ? 'Increase' : 'Decrease';
    directions.push(`${action} Direction.`);
  }
  if (elevation !== 0) directions.push(elevation > 0 ? 'Increase Height.' : 'Decrease Height.');
  return directions;
}

export function hintFor({ challengeId, result, hintLevel }: Attempt): string {
  if (hintLevel === 0) return CONCEPT_HINTS[challengeId];
  if (hintLevel === 2) {
    switch (challengeId) {
      case 'shadowTarget':
        return 'Follow the dashed ray to the ring.';
      case 'matchLight':
        return 'Use the highlighted controls to match the ghost lamp.';
      case 'reproduceSurface':
        return 'Compare the highlighted sphere’s faces and shine.';
    }
  }
  const metrics = result.metrics;
  const { azimuthErrorDeg = 0, elevationErrorDeg = 0, intensityError = 0 } = metrics;
  switch (challengeId) {
    case 'shadowTarget':
      return directionHint(
        Math.abs(azimuthErrorDeg) >= 0.5 ? azimuthErrorDeg : 0,
        Math.abs(elevationErrorDeg) >= 0.5 ? elevationErrorDeg : 0,
      ).join(' ');
    case 'matchLight': {
      const directions = directionHint(
        metrics.azimuthMatches ? 0 : azimuthErrorDeg,
        metrics.elevationMatches ? 0 : elevationErrorDeg,
      );
      if (metrics.intensityMatches === 0) {
        directions.push(intensityError > 0 ? 'Make the light brighter.' : 'Make the light dimmer.');
      }
      return directions.join(' ');
    }
    case 'reproduceSurface':
      return [
        metrics.shadingMatches ? '' : 'Look for shading that makes the individual faces visible.',
        metrics.finishMatches ? '' : 'Try a finish with a softer highlight.',
      ]
        .filter(Boolean)
        .join(' ');
  }
}
