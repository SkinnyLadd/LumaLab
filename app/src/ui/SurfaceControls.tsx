import { useId, useState } from 'react';
import type { Command } from '../domain/commands';
import type { StudioState } from '../domain/state';
import { useStudio } from '../store/useStudio';
import type { SurfaceControl } from '../tutor/cues';

const SHADING_CHOICES = [
  { value: 'flat', label: 'Flat', description: 'Light each face separately.' },
  { value: 'gouraud', label: 'Gouraud', description: 'Blend light from corners.' },
  { value: 'phong', label: 'Phong', description: 'Light each pixel smoothly.' },
  { value: 'pbr', label: 'PBR', description: 'Model real reflections.' },
] as const;
const FINISH_CHOICES = [
  { value: 'matte', label: 'Matte', description: 'Soft, spread-out shine.' },
  { value: 'glossy', label: 'Glossy', description: 'Bright, focused shine.' },
] as const;

const selectObjectId = (state: StudioState) => state.selectedObjectId;
const selectPreview = (state: StudioState) => state.referencePreview;
const selectSurface = (state: StudioState) =>
  state.selectedObjectId === null ? null : state.surfaces[state.selectedObjectId];

export function SurfaceControls({
  dispatch,
  cueControls,
}: {
  dispatch: (command: Command) => void;
  cueControls?: readonly SurfaceControl[] | undefined;
}) {
  const id = useStudio(selectObjectId);
  const surface = useStudio(selectSurface);
  const showingReference = useStudio(selectPreview);
  const groupId = useId();
  const [hover, setHover] = useState<string | null>(null);

  return (
    <fieldset className="surface-controls" disabled={showingReference || !id}>
      <legend className="sr-only">Surface</legend>
      {!id && <p className="surface-description">Choose an object to edit.</p>}
      <fieldset>
        <legend>Shading</legend>
        <div className="segments" data-cued={cueControls?.includes('shading') || undefined}>
          {SHADING_CHOICES.map(({ value, label, description }) => (
            <label
              className="object-option"
              key={value}
              onMouseEnter={() => setHover(value)}
              onMouseLeave={() => setHover(null)}
            >
              <input
                type="radio"
                name={`${groupId}-shading`}
                value={value}
                onFocus={() => setHover(null)}
                checked={surface?.shading === value}
                aria-labelledby={`${groupId}-${value}`}
                aria-describedby={`${groupId}-${value}-description`}
                onChange={() => id && dispatch({ type: 'setShading', id, shading: value })}
              />
              <span id={`${groupId}-${value}`}>{label}</span>
              <span id={`${groupId}-${value}-description`} className="sr-only">
                {description}
              </span>
            </label>
          ))}
        </div>
        <p className="surface-description">
          {SHADING_CHOICES.find((o) => o.value === hover)?.description ??
            SHADING_CHOICES.find((o) => o.value === surface?.shading)?.description}
        </p>
      </fieldset>
      <fieldset>
        <legend>Finish</legend>
        <div className="segments" data-cued={cueControls?.includes('finish') || undefined}>
          {FINISH_CHOICES.map(({ value, label, description }) => (
            <label
              className="object-option"
              key={value}
              onMouseEnter={() => setHover(value)}
              onMouseLeave={() => setHover(null)}
            >
              <input
                type="radio"
                name={`${groupId}-finish`}
                value={value}
                onFocus={() => setHover(null)}
                checked={surface?.finish === value}
                aria-labelledby={`${groupId}-${value}`}
                aria-describedby={`${groupId}-${value}-description`}
                onChange={() => id && dispatch({ type: 'setFinish', id, finish: value })}
              />
              <span id={`${groupId}-${value}`}>{label}</span>
              <span id={`${groupId}-${value}-description`} className="sr-only">
                {description}
              </span>
            </label>
          ))}
        </div>
        <p className="surface-description">
          {FINISH_CHOICES.find((o) => o.value === hover)?.description ??
            FINISH_CHOICES.find((o) => o.value === surface?.finish)?.description}
        </p>
      </fieldset>
    </fieldset>
  );
}
