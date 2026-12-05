import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { displayedState } from '../domain/challenges';
import { INITIAL_STUDIO_STATE } from '../domain/defaults';
import { reduce } from '../domain/reducer';
import { StudioRenderer } from '../graphics/StudioRenderer';
import type { RendererError } from '../graphics/StudioRenderer';
import { bindKeyboardShortcuts } from '../input/keyboardShortcuts';
import { createStore } from '../store/createStore';
import { StudioStoreContext } from '../store/useStudio';
import { TUTOR_TICK_MS } from '../tutor/help';
import { ChallengePanel } from '../ui/ChallengePanel';
import { LightControls } from '../ui/LightControls';
import { LightTypeControls } from '../ui/LightTypeControls';
import { ModeSwitch } from '../ui/ModeSwitch';
import { ObjectSelection, ViewportSelection } from '../ui/ObjectSelection';
import { Onboarding } from '../ui/Onboarding';
import { ProgressDisclosure } from '../ui/ProgressDisclosure';
import { StudioStatus } from '../ui/StudioStatus';
import { SurfaceControls } from '../ui/SurfaceControls';
import { SweepControl } from '../ui/SweepControl';
import '@fontsource-variable/lexend';
import '@fontsource-variable/atkinson-hyperlegible-next';
import '../styles/tokens.css';
import { bindTutorProfile, forgetTutorProfile } from './tutorProfile';
import '../styles/studio.css';

const getProfileStorage = () => window.localStorage;

export function App() {
  const [store] = useState(() =>
    createStore(INITIAL_STUDIO_STATE, reduce, () => performance.now()),
  );
  const canvasRef = useRef<HTMLCanvasElement>(null);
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
        onPick: (id) => store.dispatch({ type: 'selectObject', id }),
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
      const syncRenderer = () => renderer.update(displayedState(store.getState()));
      const unsubscribe = store.subscribe(syncRenderer);
      syncRenderer();
      dispose = () => {
        unsubscribe();
        renderer.dispose();
      };
      // WebGL2 failure can be reported synchronously by the constructor.
      setRendererState((state) => (state === 'preparing' ? 'ready' : state));
    }, 0);
    return () => {
      window.clearTimeout(timer);
      dispose?.();
    };
  }, [store]);

  useEffect(() => bindKeyboardShortcuts(store), [store]);

  const error = typeof rendererState === 'object' ? rendererState : null;
  return (
    <StudioStoreContext.Provider value={store}>
      <div className="studio">
        <header className="studio-header">
          <h1>LumaLab.</h1>
          <ModeSwitch dispatch={store.dispatch} />
          <div className="header-actions">
            <ProgressDisclosure
              dispatch={store.dispatch}
              onForget={() => forgetTutorProfile(store, getProfileStorage)}
            />
            <Onboarding />
          </div>
        </header>
        <main className="studio-layout">
          <figure className="studio-figure">
            <div className="viewport-frame">
              <canvas
                className="studio-viewport"
                ref={canvasRef}
                role="img"
                aria-label="3D studio with a sphere, a cube, and a torus knot lit by a movable light"
                hidden={!!error}
              />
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
              <div className="viewport-toolbar">
                <ViewportSelection />
                <button
                  className="reset-view"
                  type="button"
                  onClick={() => store.dispatch({ type: 'resetView' })}
                >
                  Reset view
                </button>
              </div>
            </div>
            <ChallengePanel dispatch={store.dispatch} />
          </figure>
          <aside className="studio-controls" aria-label="Controls">
            <section className="studio-panel" aria-labelledby="light-title">
              <h2 id="light-title">Light</h2>
              <LightControls store={store} />
              <LightTypeControls dispatch={store.dispatch} />
              <SweepControl store={store} />
            </section>
            <section className="studio-panel" aria-labelledby="surface-title">
              <h2 id="surface-title">Surface</h2>
              <ObjectSelection dispatch={store.dispatch} />
              <SurfaceControls dispatch={store.dispatch} />
            </section>
          </aside>
        </main>
        <StudioStatus />
      </div>
    </StudioStoreContext.Provider>
  );
}
