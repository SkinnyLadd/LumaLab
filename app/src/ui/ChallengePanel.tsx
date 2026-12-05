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
const CHALLENGE_SUBTITLES = {
  shadowTarget: 'Land it in the ring.',
  matchLight: 'Make the lights match.',
  reproduceSurface: 'Match the sphere’s finish and shading.',
} as const;
const selectChallengeId = (state: StudioState) => state.challengeId;
const selectResult = (state: StudioState) => state.challengeResult;
const selectPreview = (state: StudioState) => state.referencePreview;
const selectLastAttempt = (state: StudioState) => state.tutor.log.at(-1);
const selectHelpOffer = (state: StudioState) => state.tutor.helpOffer;
const selectTutor = (state: StudioState) => state.tutor;
const selectCorrection = (state: StudioState) => state.tutor.revealedCorrection;

const HELP_REASONS: Record<HelpReason, string> = {
  failedChecks: 'Three checks in this challenge needed another try in the past minute.',
  resets: 'You’ve reset challenges several times in the past minute.',
  idle: 'It’s been a little while since your last action in this challenge.',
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

  function handleHelp(action?: Command) {
    dispatch({ type: 'dismissHelp' });
    if (action) dispatch(action);
    // The activated button disappears with the offer. Keep keyboard focus
    // in the challenge so the next Tab still follows the panel order.
    checkButton.current?.focus();
  }

  return (
    <section className="challenge-panel" aria-labelledby="challenge-task">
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
      <div className="challenge-brief">
        <h2>
          <span id="challenge-task">{title}</span>.{' '}
          <span className="challenge-subtitle">{CHALLENGE_SUBTITLES[challengeId]}</span>
        </h2>
        <p>{instructions}</p>
      </div>
      {reference && (
        <fieldset className="preview-options">
          <legend>Scene preview</legend>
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
        <button
          type="button"
          className="primary"
          ref={checkButton}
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
          Start over
        </button>
      </div>
      <p id="reset-challenge-description" className="sr-only">
        Restore the challenge’s starting setup.
      </p>
      <div id="tutor-check-limits" hidden>
        <CheckLimits tutor={tutor} challengeId={challengeId} />
      </div>
      <div className="challenge-feedback">
        <div
          className="challenge-result"
          role="status"
          aria-label="Challenge result"
          aria-live="polite"
          aria-atomic="true"
        >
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
        <div className={helpOffer ? 'challenge-help' : undefined}>
          <p role="status" aria-label="Help offer" aria-live="polite" aria-atomic="true">
            {helpOffer && (
              <>
                <strong>Need help?</strong> {HELP_REASONS[helpOffer.reason]}
              </>
            )}
          </p>
          {helpOffer && (
            <div className="challenge-actions">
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
              <button type="button" onClick={() => handleHelp({ type: 'tutorRevealCorrection' })}>
                Show the exact correction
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
              <h4>Exact correction (requested)</h4>
              <p>{correction.text}</p>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
