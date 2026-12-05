import { normaliseAzimuth } from '../domain/geometry';
import type { LightState } from '../domain/state';

export type LightValue = Exclude<keyof LightState, 'type'>;

export function formatLightValue(key: LightValue, value: number): string {
  if (key === 'intensity') return value.toFixed(2);
  const rounded = Math.round(value);
  return String(key === 'azimuthDeg' ? normaliseAzimuth(rounded) : rounded);
}
