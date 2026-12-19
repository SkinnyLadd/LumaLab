import { useCallback, useEffect, useRef, useState } from 'react';
import { Shortcuts } from './Shortcuts';

export const ONBOARDING_KEY = 'lumalab.onboarding.v1';

function firstVisit() {
  try {
    return window.localStorage.getItem(ONBOARDING_KEY) !== 'dismissed';
  } catch {
    return true;
  }
}

export function Onboarding({ onOpenChange }: { onOpenChange?: (open: boolean) => void }) {
  const [showOnFirstVisit] = useState(firstVisit);
  const guide = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);

  const openGuide = useCallback(() => {
    onOpenChange?.(true);
    dialog.current?.showModal();
    title.current?.focus();
  }, [onOpenChange]);

  useEffect(() => {
    if (showOnFirstVisit) openGuide();
  }, [openGuide, showOnFirstVisit]);

  function dismiss() {
    try {
      window.localStorage.setItem(ONBOARDING_KEY, 'dismissed');
    } catch {
      // Dismissal still works for this visit if the browser blocks storage.
    }
    dialog.current?.close();
    onOpenChange?.(false);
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
        <p>
          <strong>Try hand control.</strong> Turn on the camera under Light. Pinch to grip the lamp,
          move your hand, then release to hold its position. You can switch off and use the sliders
          or keyboard anytime.
        </p>
        <Shortcuts />
        <button className="primary" type="button" onClick={dismiss}>
          Start exploring
        </button>
      </dialog>
    </>
  );
}
