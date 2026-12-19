import { useEffect, useRef, useState } from 'react';
import type { Command } from '../domain/commands';
import { TutorPanel } from './TutorPanel';

export function ProgressDisclosure({
  dispatch,
  onForget,
  onOpenChange,
}: {
  dispatch: (command: Command) => void;
  onForget: () => boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    onOpenChange(true);
    function outside(event: Event) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setOpen(false);
      trigger.current?.focus();
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape);
      onOpenChange(false);
    };
  }, [open, onOpenChange]);

  return (
    <div className="progress" ref={root}>
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-controls="studio-progress"
        onClick={() => setOpen(!open)}
      >
        Tutor
      </button>
      <div className="progress-content" id="studio-progress" hidden={!open}>
        {open && (
          <>
            <div className="tutor-bar">
              <h2 id="tutor-title">Tutor</h2>
              <button
                type="button"

                onClick={() => {
                  setOpen(false);
                  trigger.current?.focus();
                }}
              >
                Close tutor
              </button>
            </div>
            <TutorPanel
              onForget={onForget}
              dispatch={(command) => {
                dispatch(command);
                setOpen(false);
                requestAnimationFrame(() => document.getElementById('challenge-picker')?.focus());
              }}
            />
          </>
        )}
      </div>
    </div>
  );
}
