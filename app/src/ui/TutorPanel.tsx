import { useMemo, useState } from 'react';
import { CHALLENGES, DEFAULT_TOLERANCE } from '../domain/challenges';
import type { Command } from '../domain/commands';
import type { ChallengeId, StudioState } from '../domain/state';
import { useStudio } from '../store/useStudio';
import { CONCEPT_LABELS, recommendChallenge, toleranceFor } from '../tutor/adaptation';
import { hintFor } from '../tutor/hints';
import { CONCEPTS } from '../tutor/learnerModel';
import type { TutorState } from '../tutor/types';

const selectTutor = (state: StudioState) => state.tutor;
const selectChallengeId = (state: StudioState) => state.challengeId;
const selectLatestChallengeAttempt = (state: StudioState) =>
  state.tutor.log.findLast(({ challengeId }) => challengeId === state.challengeId);

function CheckLimits({ tutor, challengeId }: { tutor: TutorState; challengeId: ChallengeId }) {
  const tolerance = toleranceFor(tutor, challengeId);
  let limits: string;
  switch (challengeId) {
    case 'shadowTarget':
      limits = `The next check allows up to ${tolerance.groundRadius} m from the centre of the ring, its visible radius.`;
      break;
    case 'matchLight':
      limits = `The next check allows up to ${tolerance.angleDeg}° each for azimuth and elevation, and ${tolerance.intensity}× for intensity. `;
      limits +=
        tolerance.angleDeg < DEFAULT_TOLERANCE.angleDeg
          ? 'These limits tightened because direction and intensity mastery are both at least 80%.'
          : 'These are the starting limits until direction and intensity mastery both reach 80%.';
      break;
    case 'reproduceSurface':
      limits = 'The next check requires an exact match for both shading and finish.';
      break;
  }
  return <p id="tutor-check-limits">{limits}</p>;
}

export function TutorPanel({
  dispatch,
  onForget,
}: {
  dispatch: (command: Command) => void;
  onForget: () => boolean;
}) {
  const tutor = useStudio(selectTutor);
  const challengeId = useStudio(selectChallengeId);
  const attempt = useStudio(selectLatestChallengeAttempt);
  const [forgetMessage, setForgetMessage] = useState('');
  const { mastery, misconception } = tutor;
  const recommendation = useMemo(
    () => recommendChallenge(mastery, challengeId),
    [mastery, challengeId],
  );
  const latest = tutor.log.at(-1);

  return (
    <section className="studio-panel tutor-panel" aria-labelledby="tutor-title">
      <h2 id="tutor-title">Tutor</h2>
      <div className="tutor-mastery">
        <h3>Estimated mastery</h3>
        <p className="panel-note" id="mastery-description">
          These estimates update when you check a challenge that practises the concept.
        </p>
        <ul className="mastery-list">
          {CONCEPTS.map((concept) => {
            const percentage = `${Math.round(mastery[concept] * 100)}%`;
            const label = CONCEPT_LABELS[concept];
            return (
              <li key={concept}>
                <div className="control-heading">
                  <span>{label}</span>
                  <span className="control-value">{percentage}</span>
                </div>
                <meter
                  min={0}
                  max={1}
                  value={mastery[concept]}
                  aria-label={`${label} mastery`}
                  aria-valuetext={percentage}
                  aria-describedby="mastery-description"
                />
              </li>
            );
          })}
        </ul>
      </div>
      {challengeId && <CheckLimits challengeId={challengeId} tutor={tutor} />}
      {attempt && !attempt.result.passed && (
        <div className="tutor-detail">
          <h3>Hint {attempt.hintLevel + 1} of 3</h3>
          <p className="panel-note">From your latest failed check in this challenge.</p>
          <p>{hintFor(attempt)}</p>
        </div>
      )}
      {misconception && latest && (
        <div className="tutor-detail">
          <h3>What your attempts suggest</h3>
          <p className="panel-note">
            Based on your recent checks in {CHALLENGES[latest.challengeId].title}.
          </p>
          <p>{misconception.explanation}</p>
        </div>
      )}
      <div className="tutor-detail">
        <h3>Recommended challenge</h3>
        <p>
          <strong>{CHALLENGES[recommendation.challengeId].title}</strong>
        </p>
        <p id="tutor-recommendation-reason">{recommendation.reason}</p>
        <button
          type="button"
          aria-describedby="tutor-recommendation-reason"
          onClick={() =>
            dispatch({
              type: 'setMode',
              mode: 'challenge',
              challengeId: recommendation.challengeId,
            })
          }
        >
          Start recommended challenge
        </button>
      </div>
      <div className="tutor-detail">
        <p id="tutor-forget-description" className="panel-note">
          Clear the tutor’s attempt history and saved mastery on this browser.
        </p>
        <button
          type="button"
          aria-describedby="tutor-forget-description"
          onClick={() => {
            setForgetMessage(
              onForget()
                ? 'Tutor progress reset and saved profile removed.'
                : 'Tutor progress reset for this session. Browser storage is unavailable.',
            );
          }}
        >
          Forget me
        </button>
        <p role="status">{forgetMessage}</p>
      </div>
    </section>
  );
}
