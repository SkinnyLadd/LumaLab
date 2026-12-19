import { useRef } from 'react';
import { CHALLENGES } from '../domain/challenges';
import type { Command } from '../domain/commands';
import type { StudioState } from '../domain/state';
import { useStudio } from '../store/useStudio';
import { recommendChallenge } from '../tutor/adaptation';
import { hintFor } from '../tutor/hints';
import type { HelpReason } from '../tutor/types';
import { CheckLimits } from './TutorPanel';

const CHALLENGE_CHOICES = ['shadowTarget', 'matchLight', 'reproduceSurface'] as const;

const selectChallengeId = (state: StudioState) => state.challengeId;
const selectResult = (state: StudioState) => state.challengeResult;
const selectPreview = (state: StudioState) => state.referencePreview;
const selectLastAttempt = (state: StudioState) => state.tutor.log.at(-1);
const selectHelpOffer = (state: StudioState) => state.tutor.helpOffer;
const selectTutor = (state: StudioState) => state.tutor;
const selectCorrection = (state: StudioState) => state.tutor.revealedCorrection;

const HELP_REASONS: Record<HelpReason, string> = {
  failedChecks: 'Three recent misses. Want help?',
  resets: 'Several restarts. Want help?',
  idle: 'Taking a break? Need help?',
};

export function ChallengePanel({ dispatch }: { dispatch: (command: Command) => void }) {
  const challengeId = useStudio(selectChallengeId);
  const result = useStudio(selectResult);
  const showingReference = useStudio(selectPreview);
  const attempt = useStudio(selectLastAttempt);
  const helpOffer = useStudio(selectHelpOffer);
  const tutor = useStudio(selectTutor);
  const { mastery } = tutor;
  const correction = useStudio(selectCorrection);
  const checkButton = useRef<HTMLButtonElement>(null);
  if (!challengeId) return null;
  const { title, instructions, reference } = CHALLENGES[challengeId];

  const next = CHALLENGE_CHOICES[CHALLENGE_CHOICES.indexOf(challengeId) + 1];
  function handleHelp(action?: Command) {
    dispatch({ type: 'dismissHelp' });
    if (action) dispatch(action);
    // The activated button disappears with the offer. Keep keyboard focus
    // in the challenge so the next Tab still follows the panel order.
    if (action?.type === 'setMode') document.getElementById('challenge-picker')?.focus();
    else checkButton.current?.focus();
  }

  return (
    <section className="challenge-panel" aria-label={title}>
      <label className="challenge-picker">
        <span className="sr-only">Challenge</span>
        <select
          id="challenge-picker"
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
      <p className="challenge-brief">{instructions}</p>
      {reference && (
        <fieldset className="preview-options">
          <legend className="sr-only">Scene preview</legend>
          <div className="segments">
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
      <div className="challenge-actions challenge-main-actions">
        {!showingReference && (
          <>
            <button
              type="button"
              aria-describedby="reset-challenge-description"
              onClick={() => dispatch({ type: 'resetChallenge' })}
            >
              Restart challenge
            </button>
            {result?.passed && (
              <button
                type="button"
                className="primary"
                onClick={() => {
                  dispatch(
                    next
                      ? { type: 'setMode', mode: 'challenge', challengeId: next }
                      : { type: 'setMode', mode: 'explore' },
                  );
                  document.getElementById(next ? 'challenge-picker' : 'scene')?.focus();
                }}
                aria-label={next ? 'Next challenge: ' + CHALLENGES[next].title : 'Back to Explore'}
              >
                {next ? 'Next challenge' : 'Back to Explore'}
              </button>
            )}
          </>
        )}
        <button
          type="button"
          className={result?.passed && !showingReference ? '' : 'primary'}
          ref={checkButton}
          aria-describedby={showingReference ? undefined : 'tutor-check-limits'}
          onClick={() => {
            if (showingReference) dispatch({ type: 'setReferencePreview', on: false });
            else dispatch({ type: 'checkChallenge' });
          }}
        >
          {showingReference ? 'Back to Current' : 'Check'}
        </button>
      </div>
      <p id="reset-challenge-description" className="sr-only">
        Restore the challenge’s starting setup.
      </p>
      <div id="tutor-check-limits" hidden>
        <CheckLimits tutor={tutor} challengeId={challengeId} />
      </div>
      <div className="challenge-feedback" inert={showingReference}>
        <div
          className="challenge-result"
          role="status"
          aria-label="Challenge result"
          aria-live="polite"
          aria-atomic="true"
        >
          {result && !correction && (
            <div key={attempt?.at} data-passed={result.passed}>
              <strong>
                <span aria-hidden="true">{result.passed ? '✓' : '✕'}</span>{' '}
                {result.passed ? 'Passed' : 'Try again'}
              </strong>{' '}
              {result.passed && <p>{result.feedback}</p>}
              {!result.passed && attempt?.result === result && (
                <p>
                  Hint {attempt.hintLevel + 1} of 3. {hintFor(attempt)}
                </p>
              )}
            </div>
          )}
        </div>
        <div className={helpOffer ? 'challenge-help' : undefined}>
          <p role="status" aria-label="Help offer" aria-live="polite" aria-atomic="true">
            {helpOffer && <>{HELP_REASONS[helpOffer.reason]}</>}
          </p>
          {helpOffer && (
            <div className="challenge-actions">
              <details>
                <summary>More help</summary>
                {reference && (
                  <button
                    type="button"
                    onClick={() => handleHelp({ type: 'setReferencePreview', on: true })}
                  >
                    Show the reference
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    handleHelp({
                      type: 'setMode',
                      mode: 'challenge',
                      challengeId: recommendChallenge(mastery, challengeId).challengeId,
                    })
                  }
                >
                  Try the recommended challenge
                </button>
              </details>
              <button type="button" onClick={() => handleHelp({ type: 'tutorRevealCorrection' })}>
                Show answer
              </button>
              <button type="button" onClick={() => handleHelp()}>
                Dismiss
              </button>
            </div>
          )}
        </div>
        <div
          className={correction ? 'challenge-help' : undefined}
          role="status"
          aria-label="Requested correction"
          aria-live="polite"
          aria-atomic="true"
        >
          {correction?.challengeId === challengeId && (
            <>
              <h4>Answer</h4>
              <p>{correction.text}</p>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
