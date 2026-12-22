import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { GestureController } from '../input/gesture/gestureController';
import { LOW_TRACKING_QUALITY } from '../input/gesture/trackingQuality';

export function GesturePanel({ controller }: { controller: GestureController }) {
  const view = useSyncExternalStore(controller.subscribe, controller.getView);
  const [expanded, setExpanded] = useState(false);
  const guide = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const calibrateButton = useRef<HTMLButtonElement>(null);
  const enabled = view.camera === 'requesting' || view.camera === 'running';
  const running = view.camera === 'running';
  const capturing = view.setup === 'calibrating';

  useEffect(() => {
    if (video.current) return controller.connect(video.current);
  }, [controller]);

  const restoreFocus = useCallback((button: HTMLButtonElement | null) => {
    return () => {
      if (button && document.activeElement === button) toggle.current?.focus();
    };
  }, []);
  const setCalibrateRef = useCallback(
    (button: HTMLButtonElement | null) => {
      calibrateButton.current = button;
      return restoreFocus(button);
    },
    [restoreFocus],
  );

  return (
    <div className="gesture-panel">
      <div className="gesture-row">
        <button
          type="button"
          ref={toggle}
          aria-controls="hand-setup"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          Hand control <span aria-hidden="true">{expanded ? '−' : '+'}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            guide.current?.showModal();
            controller.setInformationOpen(true);
          }}
          aria-haspopup="dialog"
          aria-controls="gesture-guide"
          aria-label="Gesture information"
          title="Gesture information"
        >
          <span aria-hidden="true" className="gesture-info">
            i
          </span>
        </button>
        {enabled && (
          <button
            type="button"
            onClick={() => {
              toggle.current?.focus();
              controller.disable();
              setExpanded(false);
            }}
          >
            {running ? 'Stop camera' : 'Cancel'}
          </button>
        )}
      </div>
      <dialog
        ref={guide}
        onClose={() => controller.setInformationOpen(false)}
        id="gesture-guide"
        className="gesture-vocabulary"
        aria-labelledby="gesture-vocabulary-title"
      >
        <header>
          <h3 id="gesture-vocabulary-title">Gesture controls</h3>
          <button
            type="button"
            onClick={() => guide.current?.close()}
            aria-label="Close gesture information"
          >
            ×
          </button>
        </header>
        <p>
          Show an open palm, then hold a pose for half a second. Open your hand to release and
          rearm.
        </p>
        <ul className="gesture-command-list">
          <li>
            <strong>Open palm</strong>
            <span>Arm / cancel</span>
          </li>
          <li>
            <strong>Pinch + move</strong>
            <span>Position light</span>
          </li>
          <li>
            <strong>Point</strong>
            <span>Next object</span>
          </li>
          <li>
            <strong>Thumbs up</strong>
            <span>Next light</span>
          </li>
          <li>
            <strong>V sign</strong>
            <span>Next shading</span>
          </li>
          <li>
            <strong>Three fingers</strong>
            <span>Matte / glossy</span>
          </li>
          <li>
            <strong>Fist + move</strong>
            <span>Rotate scene</span>
          </li>
          <li>
            <strong>Rock sign</strong>
            <span>Zoom in · index + pinky</span>
          </li>
          <li>
            <strong>Shaka</strong>
            <span>Zoom out · thumb + pinky</span>
          </li>
        </ul>
      </dialog>
      <p
        role="status"
        className={view.camera === 'off' ? 'sr-only' : undefined}
        aria-label="Hand control status"
        aria-atomic="true"
      >
        {view.message}
      </p>
      <div className="gesture-body" id="hand-setup" hidden={!expanded}>
        {!enabled && (
          <>
            <p id="gesture-privacy">Video stays on this device. Frames are never saved.</p>
            {view.camera === 'off' && (
              <button
                type="button"
                aria-describedby="gesture-privacy"
                onClick={() => {
                  toggle.current?.focus();
                  void controller.enable();
                }}
              >
                Enable camera
              </button>
            )}
          </>
        )}
        <div className="gesture-preview">
          <video
            ref={video}
            muted
            playsInline
            hidden={!running}
            aria-label="Mirrored camera preview"
          />
          <div className="gesture-preview-copy">
            {capturing && view.calibrationStep && view.calibrationTotal && (
              <p>
                Calibration step {view.calibrationStep} of {view.calibrationTotal}
              </p>
            )}
            {view.countdown && <p aria-hidden="true">{view.countdown} s</p>}
            {running && !view.paused && view.setup === 'choose' && (
              <p>Calibrate or use defaults to start moving the light.</p>
            )}
          </div>
        </div>

        {view.camera === 'unavailable' && (
          <div className="gesture-actions">
            <button type="button" ref={restoreFocus} onClick={() => void controller.enable()}>
              Retry camera
            </button>
          </div>
        )}
        {running && !view.paused && (
          <>
            <div className="gesture-actions">
              <button
                type="button"
                ref={setCalibrateRef}
                onClick={capturing ? controller.cancelCalibration : controller.calibrate}
              >
                {capturing
                  ? 'Cancel calibration'
                  : view.calibrationIssue
                    ? 'Retry calibration'
                    : view.setup === 'ready'
                      ? 'Recalibrate'
                      : 'Calibrate'}
              </button>
              {view.setup === 'choose' && (
                <button
                  type="button"
                  ref={restoreFocus}
                  onClick={() => {
                    calibrateButton.current?.focus();
                    controller.useDefaults();
                  }}
                >
                  Use defaults
                </button>
              )}
            </div>
            {view.practice && (
              <div className="gesture-advice">
                <p>Practice one move and release. This changes the lamp in your current attempt.</p>
                <button type="button" ref={restoreFocus} onClick={controller.skipPractice}>
                  Skip practice
                </button>
              </div>
            )}
          </>
        )}
        {running && view.quality !== undefined && (
          <p>
            Tracking quality (last 2 s) {view.quality}%.
            {view.quality < LOW_TRACKING_QUALITY * 100 &&
              ' Use a plain background and light your hand from the front.'}
          </p>
        )}
        {running && view.fallback && (
          <div className="gesture-advice">
            <p>For steadier positioning, try the light sliders or keyboard shortcuts.</p>
            <button type="button" ref={restoreFocus} onClick={controller.dismissFallback}>
              Dismiss hand control tip
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
