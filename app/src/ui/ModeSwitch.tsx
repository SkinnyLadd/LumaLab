import type { Command } from '../domain/commands';
import type { StudioState } from '../domain/state';
import { useStudio } from '../store/useStudio';

const selectMode = (state: StudioState) => state.mode;

export function ModeSwitch({ dispatch }: { dispatch: (command: Command) => void }) {
  const mode = useStudio(selectMode);

  return (
    <fieldset className="mode-switch">
      <legend className="sr-only">Mode</legend>
      <div className="segments">
        <label className="object-option">
          <input
            type="radio"
            name="studio-mode"
            checked={mode === 'explore'}
            onChange={() => dispatch({ type: 'setMode', mode: 'explore' })}
          />
          Explore
        </label>
        <label className="object-option">
          <input
            type="radio"
            name="studio-mode"
            checked={mode === 'challenge'}
            onChange={() =>
              dispatch({ type: 'setMode', mode: 'challenge', challengeId: 'shadowTarget' })
            }
          />
          Challenges
        </label>
      </div>
    </fieldset>
  );
}
