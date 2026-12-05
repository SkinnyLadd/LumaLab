import type { LightState } from '../domain/state';

export type LightValue = Exclude<keyof LightState, 'type'>;

export function formatLightValue(key: LightValue, value: number): string {
  return key === 'intensity' ? value.toFixed(2) : String(Math.round(value));
}
