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

export function Onboarding({
  onOpenChange,
  onStop,
}: {
  onStop?: (() => void) | undefined;
  onOpenChange?: (open: boolean) => void;
}) {
  const [showOnFirstVisit] = useState(firstVisit);
  const guide = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const start = useRef<HTMLButtonElement>(null);

  const openGuide = useCallback(() => {
    onOpenChange?.(true);
    dialog.current?.showModal();
    start.current?.focus();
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
        <h2 id="guide-title">Studio guide</h2>
        <ol className="guide-steps" aria-label="Guide steps">
          <li>Drag the scene to orbit. Move the light with Direction.</li>
          <li>Pick an object to edit its surface.</li>
          <li>Choose a challenge and press Check.</li>
        </ol>
        <details>
          <summary>Light and hand controls</summary>
          <p>
            Direction (azimuth) turns the lamp. Height (elevation) raises it. Brightness controls
            intensity. Sun casts parallel rays. Scroll over the scene to zoom.
          </p>
          <p>
            For optional hand control, enable the camera, calibrate or use defaults, then pinch,
            move and release.
          </p>
        </details>
        <Shortcuts />
        {onStop && (
          <button type="button" onClick={onStop}>
            Stop camera
          </button>
        )}
        <button ref={start} className="primary" type="button" onClick={dismiss}>
          {showOnFirstVisit ? 'Start exploring' : 'Close guide'}
        </button>
      </dialog>
    </>
  );
}
