import { useEffect, useRef, useState } from 'react';
import { Shortcuts } from './Shortcuts';

export const ONBOARDING_KEY = 'lumalab.onboarding.v1';

function firstVisit() {
  try {
    return window.localStorage.getItem(ONBOARDING_KEY) !== 'dismissed';
  } catch {
    return true;
  }
}

export function Onboarding() {
  const [showOnFirstVisit] = useState(firstVisit);
  const guide = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);

  function openGuide() {
    dialog.current?.showModal();
    title.current?.focus();
  }

  useEffect(() => {
    if (showOnFirstVisit) openGuide();
  }, [showOnFirstVisit]);

  function dismiss() {
    try {
      window.localStorage.setItem(ONBOARDING_KEY, 'dismissed');
    } catch {
      // Dismissal still works for this visit if the browser blocks storage.
    }
    dialog.current?.close();
    guide.current?.focus();
  }

  return (
    <>
      <button
        ref={guide}
        type="button"
        aria-haspopup="dialog"
        aria-controls="studio-guide"
        onClick={openGuide}
      >
        Guide
      </button>
      <dialog
        ref={dialog}
        id="studio-guide"
        className="studio-guide"
        aria-labelledby="guide-title"
        onCancel={(event) => {
          event.preventDefault();
          dismiss();
        }}
      >
        <h2 ref={title} id="guide-title" tabIndex={-1}>
          Studio guide
        </h2>
        <ol className="guide-steps" aria-label="Guide steps">
          <li>
            <strong>Move the lamp.</strong> Tap or drag the ring, or focus it and use the arrow
            keys. Try the Height and Brightness faders to see what changes.
          </li>
          <li>
            <strong>Change a surface.</strong> Pick an object in the scene or under Surface, then
            change its shading or finish.
          </li>
          <li>
            <strong>Try a challenge.</strong> Choose Challenges, follow the prompt and press Check
            for feedback.
          </li>
        </ol>
        <Shortcuts />
        <button className="primary" type="button" onClick={dismiss}>
          Start exploring
        </button>
      </dialog>
    </>
  );
}
