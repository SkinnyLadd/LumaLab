import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { displayedState } from '../domain/challenges';
import { INITIAL_STUDIO_STATE } from '../domain/defaults';
import type { Command } from '../domain/commands';
import { reduce } from '../domain/reducer';
import { StudioRenderer } from '../graphics/StudioRenderer';
import type { RendererError } from '../graphics/StudioRenderer';
import { GestureController, type SceneCommand } from '../input/gesture/gestureController';
import { bindKeyboardShortcuts } from '../input/keyboardShortcuts';
import { createStore } from '../store/createStore';
import { StudioStoreContext } from '../store/useStudio';
import { TUTOR_TICK_MS } from '../tutor/help';
import { ChallengePanel } from '../ui/ChallengePanel';
import { ModeSwitch } from '../ui/ModeSwitch';
import { ObjectSelection } from '../ui/ObjectSelection';
import { Onboarding } from '../ui/Onboarding';
import { ProgressDisclosure } from '../ui/ProgressDisclosure';
import { StudioControls } from '../ui/StudioControls';
import { StudioStatus } from '../ui/StudioStatus';
import '@fontsource-variable/lexend';
import '@fontsource-variable/atkinson-hyperlegible-next';
import '../styles/tokens.css';
import { bindTutorProfile, forgetTutorProfile } from './tutorProfile';
import '../styles/studio.css';

const getProfileStorage = () => window.localStorage;

class SceneGestureBridge {
  renderer: StudioRenderer | null = null;

  run(command: SceneCommand) {
    if (command.type === 'rotate') this.renderer?.rotateView(command.horizontal, command.vertical);
    else this.renderer?.zoomView(command.direction);
  }
}

export function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [sceneBridge] = useState(() => new SceneGestureBridge());
  const [store] = useState(() =>
    createStore(INITIAL_STUDIO_STATE, reduce, () => performance.now()),
  );
  const [gesture] = useState(
    () => new GestureController(store, undefined, (command) => sceneBridge.run(command)),
  );
  const [yaw, setYaw] = useState(0);
  const [tab, setTab] = useState<'Light' | 'Surface'>('Light');
  const [controlsStore] = useState(() => ({
    ...store,
    dispatch(command: Command) {
      gesture.dispatch(command);
      const state = store.getState();
      if (command.type === 'setMode' || command.type === 'resetChallenge') {
        setTab(state.challengeId === 'reproduceSurface' ? 'Surface' : 'Light');
      }
      if (command.type === 'selectObject' && command.id && state.mode === 'explore')
        setTab('Surface');
    },
  }));
  const preview = useSyncExternalStore(store.subscribe, () => store.getState().referencePreview);
  const gestureView = useSyncExternalStore(gesture.subscribe, gesture.getView);
  const camera = gestureView.camera;
  const mode = useSyncExternalStore(store.subscribe, () => store.getState().mode);
  const [fps, setFps] = useState<number | null>(null);
  const [rendererState, setRendererState] = useState<'preparing' | 'ready' | RendererError>(
    'preparing',
  );

  useEffect(() => bindTutorProfile(store, getProfileStorage), [store]);

  useEffect(() => {
    if (mode !== 'challenge') return;
    const timer = window.setInterval(() => store.dispatch({ type: 'tutorTick' }), TUTOR_TICK_MS);
    return () => window.clearInterval(timer);
  }, [mode, store]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let dispose: (() => void) | undefined;
    // Let React commit the preparing state before starting WebGL setup.
    const timer = window.setTimeout(() => {
      const renderer = new StudioRenderer(canvas, {
        getCurrentState: store.getState,
        onYaw: setYaw,
        onPick: (id) => controlsStore.dispatch({ type: 'selectObject', id }),
        onSweepTick: (azimuthDeg) =>
          store.dispatch({
            type: 'setLightDirection',
            azimuthDeg,
            elevationDeg: store.getState().light.elevationDeg,
            source: 'sweep',
          }),
        onError: setRendererState,
        ...(import.meta.env.DEV ? { onFrameRate: setFps } : {}),
      });
      sceneBridge.renderer = renderer;
      const syncRenderer = () => renderer.update(displayedState(store.getState()));
      const unsubscribe = store.subscribe(syncRenderer);
      syncRenderer();
      dispose = () => {
        unsubscribe();
        sceneBridge.renderer = null;
        renderer.dispose();
      };
      // WebGL2 failure can be reported synchronously by the constructor.
      setRendererState((state) => (state === 'preparing' ? 'ready' : state));
    }, 0);
    return () => {
      window.clearTimeout(timer);
      dispose?.();
    };
  }, [store, controlsStore, sceneBridge]);

  useEffect(() => bindKeyboardShortcuts(controlsStore), [controlsStore]);

  const error = typeof rendererState === 'object' ? rendererState : null;
  return (
    <StudioStoreContext.Provider value={store}>
      <div className="studio">
        <header className="studio-header">
          <h1>
            <a href="/">LumaLab.</a>
          </h1>
          <ModeSwitch dispatch={controlsStore.dispatch} />
          <div className="header-actions">
            <ProgressDisclosure
              dispatch={controlsStore.dispatch}
              onOpenChange={gesture.setTutorOpen}
              onForget={() => forgetTutorProfile(store, getProfileStorage)}
            />
            <Onboarding
              onOpenChange={gesture.setGuideOpen}
              onStop={
                camera === 'running' || camera === 'requesting'
                  ? () => gesture.disable()
                  : undefined
              }
            />
          </div>
        </header>
        <a className="skip" href="#controls">
          Jump to controls
        </a>
        <main className="studio-layout">
          <figure className="studio-figure">
            <div className="viewport-toolbar">
              <ObjectSelection dispatch={controlsStore.dispatch} />
              <button
                className="reset-view"
                type="button"
                onClick={() => controlsStore.dispatch({ type: 'resetView' })}
              >
                Reset view
              </button>
            </div>
            <div className="viewport-frame">
              {preview && (
                <span role="status" className="preview-badge">
                  Viewing reference
                </span>
              )}
              {camera === 'running' && gestureView.activeGesture && (
                <span className="gesture-live-indicator" aria-live="polite" aria-atomic="true">
                  Gesture : {gestureView.activeGesture}
                </span>
              )}
              <canvas
                className="studio-viewport"
                ref={canvasRef}
                id="scene"
                tabIndex={0}
                role="img"
                aria-describedby="scene-keys"
                aria-label="3D studio with a sphere, a cube, and a torus knot lit by a movable light"
                hidden={!!error}
              />
              <span id="scene-keys" className="scene-keys">
                Arrows move the light · 1–3 select objects · R resets the view
              </span>
              {rendererState === 'preparing' && (
                <p className="viewport-message" role="status">
                  Preparing studio…
                </p>
              )}
              {error && (
                <p className="viewport-message" role="alert">
                  {error.message}
                </p>
              )}
              {import.meta.env.DEV && rendererState === 'ready' && (
                <span className="viewport-fps" aria-hidden="true">
                  {fps === null ? 'Renderer idle' : `${fps} FPS`}
                </span>
              )}
            </div>
            <ChallengePanel dispatch={controlsStore.dispatch} />
          </figure>
          <StudioControls
            store={controlsStore}
            gesture={gesture}
            yaw={yaw}
            tab={tab}
            onTab={setTab}
          />
        </main>
        <StudioStatus />
      </div>
    </StudioStoreContext.Provider>
  );
}
