import { CHALLENGES } from '../domain/challenges';
import type { Command } from '../domain/commands';
import type { StudioState } from '../domain/state';
import { useStudio } from '../store/useStudio';
import { hintFor } from '../tutor/hints';

const CHALLENGE_CHOICES = ['shadowTarget', 'matchLight', 'reproduceSurface'] as const;
const selectChallengeId = (state: StudioState) => state.challengeId;
const selectResult = (state: StudioState) => state.challengeResult;
const selectPreview = (state: StudioState) => state.referencePreview;
const selectLastAttempt = (state: StudioState) => state.tutor.log.at(-1);

export function ChallengePanel({ dispatch }: { dispatch: (command: Command) => void }) {
  const challengeId = useStudio(selectChallengeId);
  const result = useStudio(selectResult);
  const showingReference = useStudio(selectPreview);
  const attempt = useStudio(selectLastAttempt);
  if (!challengeId) return null;
  const { title, instructions, reference } = CHALLENGES[challengeId];

  return (
    <section className="challenge-panel" aria-labelledby="challenge-title">
      <label className="challenge-picker">
        Challenge
        <select
          value={challengeId}
          onChange={(event) => {
            const id = CHALLENGE_CHOICES.find((choice) => choice === event.currentTarget.value);
            if (id) dispatch({ type: 'setMode', mode: 'challenge', challengeId: id });
          }}
        >
          {CHALLENGE_CHOICES.map((id) => (
            <option key={id} value={id}>
              {CHALLENGES[id].title}
            </option>
          ))}
        </select>
      </label>
      <h3 id="challenge-title">{title}</h3>
      <p>{instructions}</p>
      {reference && (
        <fieldset>
          <legend>Scene preview</legend>
          <div className="object-options">
            {[false, true].map((on) => (
              <label className="object-option" key={String(on)}>
                <input
                  type="radio"
                  name="scene-preview"
                  checked={on === showingReference}
                  onChange={() => dispatch({ type: 'setReferencePreview', on })}
                />
                {on ? 'Reference' : 'Current'}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div className="challenge-actions">
        <button
          type="button"
          aria-describedby="tutor-check-limits"
          onClick={() => dispatch({ type: 'checkChallenge' })}
        >
          Check
        </button>
        <button
          type="button"
          aria-describedby="reset-challenge-description"
          onClick={() => dispatch({ type: 'resetChallenge' })}
        >
          Reset challenge
        </button>
      </div>
      <p id="reset-challenge-description" className="panel-note">
        Restore the challenge’s starting setup.
      </p>
      <div className="challenge-result" role="status" aria-live="polite" aria-atomic="true">
        {result && (
          <>
            <strong>
              <span aria-hidden="true">{result.passed ? '✓' : '✕'}</span>{' '}
              {result.passed ? 'Passed' : 'Failed'}
            </strong>
            {result.passed && <p>{result.feedback}</p>}
            {!result.passed && attempt?.result === result && (
              <p>
                Hint {attempt.hintLevel + 1} of 3. {hintFor(attempt)}
              </p>
            )}
          </>
        )}
      </div>
    </section>
  );
}
