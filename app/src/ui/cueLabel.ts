import { cueFor } from '../tutor/cues';
import type { Cue, LightControl } from '../tutor/cues';
import type { StudioState } from '../domain/state';

const LIGHT_LABELS: Record<LightControl, string> = {
  direction: 'Try turning the lamp',
  height: 'Try raising or lowering the lamp',
  brightness: 'Check the brightness',
};

export function cueLabel(cue: Cue): string {
  switch (cue.kind) {
    case 'none':
      return '';
    case 'shadowRay':
      return LIGHT_LABELS[cue.control];
    case 'matchLight': {
      const [first, second, third] = cue.controls;
      if (third) return `Check lamp ${first}, ${second}, and ${third}`;
      if (second) return `Check lamp ${first} and ${second}`;
      return first ? LIGHT_LABELS[first] : '';
    }
    case 'surface':
      return `Look at the sphere’s ${cue.controls.join(' and ')}`;
  }
}

export const selectCueLabel = (state: StudioState) => cueLabel(cueFor(state));
