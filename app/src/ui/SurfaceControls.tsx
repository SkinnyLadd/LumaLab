import { useId } from 'react';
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

  return (
    <fieldset
      className="surface-controls"
      disabled={showingReference}
      aria-describedby={showingReference ? 'surface-preview-description' : undefined}
    >
      <legend className="sr-only">Surface</legend>
      {showingReference && (
        <p id="surface-preview-description" className="panel-note">
          Showing the reference. Switch back to Current to edit.
        </p>
      )}
      {id === null || surface === null ? (
        !showingReference && (
          <p className="surface-description">Select an object to change its surface</p>
        )
      ) : (
        <>
          <fieldset>
            <legend>Shading</legend>
            <div className="segments" data-cued={cueControls?.includes('shading') || undefined}>
              {SHADING_CHOICES.map(({ value, label, description }) => (
                <label className="object-option" key={value}>
                  <input
                    type="radio"
                    name={`${groupId}-shading`}
                    value={value}
                    checked={surface.shading === value}
                    aria-labelledby={`${groupId}-${value}`}
                    aria-describedby={`${groupId}-${value}-description`}
                    onChange={() => dispatch({ type: 'setShading', id, shading: value })}
                  />
                  <span id={`${groupId}-${value}`}>{label}</span>
                  <span id={`${groupId}-${value}-description`} className="sr-only">
                    {description}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Finish</legend>
            <div className="segments" data-cued={cueControls?.includes('finish') || undefined}>
              {FINISH_CHOICES.map(({ value, label, description }) => (
                <label className="object-option" key={value}>
                  <input
                    type="radio"
                    name={`${groupId}-finish`}
                    value={value}
                    checked={surface.finish === value}
                    aria-labelledby={`${groupId}-${value}`}
                    aria-describedby={`${groupId}-${value}-description`}
                    onChange={() => dispatch({ type: 'setFinish', id, finish: value })}
                  />
                  <span id={`${groupId}-${value}`}>{label}</span>
                  <span id={`${groupId}-${value}-description`} className="sr-only">
                    {description}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        </>
      )}
    </fieldset>
  );
}
