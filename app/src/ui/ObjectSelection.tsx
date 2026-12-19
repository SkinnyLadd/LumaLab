import type { Command } from '../domain/commands';
import type { StudioState } from '../domain/state';
import { useStudio } from '../store/useStudio';
import { cueFor } from '../tutor/cues';
import { objectName } from './objectNames';

const OBJECT_CHOICES = ['sphere', 'cube', 'torusKnot', null] as const;

const selectObjectId = (state: StudioState) => state.selectedObjectId;

export function ObjectSelection({ dispatch }: { dispatch: (command: Command) => void }) {
  const selectedId = useStudio(selectObjectId);
  const cue = useStudio(cueFor);
  const highlight = cue.kind === 'surface' && selectedId !== 'sphere';

  return (
    <fieldset>
      <legend className="sr-only">Object selection</legend>
      <select
        data-cued={highlight || undefined}
        aria-label="Object"
        value={selectedId ?? 'none'}
        onChange={(event) => {
          const id = OBJECT_CHOICES.find((choice) => choice === event.target.value) ?? null;
          dispatch({ type: 'selectObject', id });
        }}
      >
        {OBJECT_CHOICES.map((id) => (
          <option key={id ?? 'none'} value={id ?? 'none'}>
            {objectName(id)}
          </option>
        ))}
      </select>
      <div className="segments">
        {OBJECT_CHOICES.map((id) => (
          <label
            className="object-option"
            key={id ?? 'none'}
            data-cued={(highlight && id === 'sphere') || undefined}
          >
            <input
              type="radio"
              name="studio-object"
              checked={selectedId === id}
              onClick={() => {
                if (selectedId === id) dispatch({ type: 'selectObject', id });
              }}
              onChange={() => dispatch({ type: 'selectObject', id })}
            />
            {objectName(id)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
