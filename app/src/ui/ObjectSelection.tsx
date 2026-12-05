import type { Command } from '../domain/commands';
import type { StudioState } from '../domain/state';
import { useStudio } from '../store/useStudio';
import { objectName } from './objectNames';

const OBJECT_CHOICES = ['sphere', 'cube', 'torusKnot', null] as const;

const selectObjectId = (state: StudioState) => state.selectedObjectId;

export function ObjectSelection({
  dispatch,
  guideSphere,
}: {
  dispatch: (command: Command) => void;
  guideSphere?: boolean;
}) {
  const selectedId = useStudio(selectObjectId);

  return (
    <fieldset>
      <legend>Object selection</legend>
      <div className="segments">
        {OBJECT_CHOICES.map((id) => (
          <label
            className="object-option"
            key={id ?? 'none'}
            data-cued={(guideSphere && id === 'sphere') || undefined}
          >
            <input
              type="radio"
              name="studio-object"
              checked={selectedId === id}
              onChange={() => dispatch({ type: 'selectObject', id })}
            />
            {objectName(id)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function ViewportSelection() {
  const selectedId = useStudio(selectObjectId);
  return (
    <p className="viewport-selection">
      Selected: <strong>{objectName(selectedId)}</strong>
    </p>
  );
}
