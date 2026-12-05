import type { Command } from '../domain/commands';
import type { StudioState } from '../domain/state';
import { useStudio } from '../store/useStudio';
import { objectName } from './objectNames';

const OBJECT_CHOICES = ['sphere', 'cube', 'torusKnot', null] as const;

const selectObjectId = (state: StudioState) => state.selectedObjectId;

export function ObjectSelection({ dispatch }: { dispatch: (command: Command) => void }) {
  const selectedId = useStudio(selectObjectId);

  return (
    <fieldset>
      <legend>Object selection</legend>
      <div className="object-options">
        {OBJECT_CHOICES.map((id) => (
          <label className="object-option" key={id ?? 'none'}>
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
    <figcaption className="viewport-caption">
      <span>
        Selection <strong>{objectName(selectedId)}</strong>
      </span>
      <span>Drag to orbit · Scroll to zoom</span>
    </figcaption>
  );
}
