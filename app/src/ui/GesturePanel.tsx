import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import type { GestureController } from '../input/gesture/gestureController';
import { LOW_TRACKING_QUALITY } from '../input/gesture/trackingQuality';

export function GesturePanel({ controller }: { controller: GestureController }) {
  const view = useSyncExternalStore(controller.subscribe, controller.getView);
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
      <button
        type="button"
        role="switch"
        ref={toggle}
        aria-checked={enabled}
        aria-describedby="gesture-privacy"
        className="gesture-switch"
        onClick={() => (enabled ? controller.disable() : void controller.enable())}
      >
        Hand control (camera)
        <span aria-hidden="true">{enabled ? 'On' : 'Off'}</span>
      </button>
      <p id="gesture-privacy">Video stays on this device.</p>
      <div className="gesture-preview">
        <video
          ref={video}
          muted
          playsInline
          hidden={!running}
          aria-label="Mirrored camera preview"
        />
        <div>
          <p role="status" aria-label="Hand control status" aria-atomic="true">
            {view.message}
          </p>
          {view.countdown && <p aria-hidden="true">{view.countdown} s</p>}
          {running && !view.paused && view.setup === 'choose' && (
            <p>Calibrate or use defaults to start moving the light.</p>
          )}
          {running && !view.paused && view.setup === 'ready' && (
            <p>Pinch to grip the lamp, move your hand, then release to hold its position.</p>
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
  );
}
