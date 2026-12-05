import { useRef, useState } from 'react';
import type { Command } from '../domain/commands';
import { useStudio } from '../store/useStudio';
import { CONCEPTS } from '../tutor/learnerModel';
import { TutorPanel } from './TutorPanel';

export function ProgressDisclosure({
  dispatch,
  onForget,
}: {
  dispatch: (command: Command) => void;
  onForget: () => boolean;
}) {
  const mastery = useStudio((state) => state.tutor.mastery);
  const percentage = Math.round(
    (CONCEPTS.reduce((sum, concept) => sum + mastery[concept], 0) * 100) / CONCEPTS.length,
  );
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);

  return (
    <div
      className="progress"
      onKeyDown={(event) => {
        if (!open || event.key !== 'Escape') return;
        event.preventDefault();
        setOpen(false);
        trigger.current?.focus();
      }}
    >
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-controls="studio-progress"
        onClick={() => setOpen(!open)}
      >
        Progress {percentage}%
      </button>
      <div id="studio-progress" className="progress-content" hidden={!open}>
        <TutorPanel dispatch={dispatch} onForget={onForget} />
      </div>
    </div>
  );
}
