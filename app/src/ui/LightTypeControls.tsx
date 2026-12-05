import type { Command } from '../domain/commands';
import type { StudioState } from '../domain/state';
import { useStudio } from '../store/useStudio';

const LIGHT_TYPES = [
  { value: 'spot', label: 'Spot' },
  { value: 'point', label: 'Point' },
  { value: 'directional', label: 'Directional' },
] as const;

const selectLightType = (state: StudioState) => state.light.type;
const selectPreview = (state: StudioState) => state.referencePreview;

export function LightTypeControls({ dispatch }: { dispatch: (command: Command) => void }) {
  const lightType = useStudio(selectLightType);
  const showingReference = useStudio(selectPreview);
  return (
    <fieldset
      disabled={showingReference}
      aria-describedby={showingReference ? 'light-type-preview-description' : undefined}
    >
      <legend>Light type</legend>
      {showingReference && (
        <p id="light-type-preview-description" className="panel-note">
          Showing the reference. Switch back to Current to edit.
        </p>
      )}
      <div className="object-options light-type-options">
        {LIGHT_TYPES.map(({ value, label }) => (
          <label className="object-option" key={value}>
            <input
              type="radio"
              name="studio-light-type"
              value={value}
              checked={lightType === value}
              onChange={() => dispatch({ type: 'setLightType', lightType: value })}
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
