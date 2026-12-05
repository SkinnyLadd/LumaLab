import { useEffect, useRef, useState } from 'react';
import { INITIAL_STUDIO_STATE } from '../domain/defaults';
import { reduce } from '../domain/reducer';
import { StudioRenderer } from '../graphics/StudioRenderer';
import type { RendererError } from '../graphics/StudioRenderer';
import { keyToCommand } from '../input/keyboard';
import { createStore } from '../store/createStore';
import { StudioStoreContext } from '../store/useStudio';
import { LightControls } from '../ui/LightControls';
import { LightTypeControls } from '../ui/LightTypeControls';
import { ObjectSelection, ViewportSelection } from '../ui/ObjectSelection';
import { Shortcuts } from '../ui/Shortcuts';
import { StudioStatus } from '../ui/StudioStatus';
import { SurfaceControls } from '../ui/SurfaceControls';
import '../styles/studio.css';

export function App() {
  const [store] = useState(() =>
    createStore(INITIAL_STUDIO_STATE, reduce, () => performance.now()),
  );
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [rendererState, setRendererState] = useState<'preparing' | 'ready' | RendererError>(
    'preparing',
  );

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
      });
      const syncRenderer = () => renderer.update(store.getState());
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

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return;

      const target = event.target;
      const inFormControl =
        target instanceof HTMLElement &&
        (target.isContentEditable || !!target.closest('input, select, textarea, button, summary'));
      const command = keyToCommand(
        {
          key: event.key,
          altKey: event.altKey,
          ctrlKey: event.ctrlKey,
          metaKey: event.metaKey,
          shiftKey: event.shiftKey,
          inFormControl,
        },
        store.getState().light.intensity,
      );
      if (!command) return;

      event.preventDefault();
      store.dispatch(command);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [store]);

  const error = typeof rendererState === 'object' ? rendererState : null;
  return (
    <StudioStoreContext.Provider value={store}>
      <main className="studio">
        <header className="studio-header">
          <h1>LumaLab</h1>
          <p>Explore</p>
        </header>
        <div className="studio-layout">
          <figure className="studio-figure">
            <div className="viewport-frame">
              <canvas
                className="studio-viewport"
                ref={canvasRef}
                role="img"
                aria-label="3D studio with a sphere, a cube, and a torus knot lit by a movable spotlight"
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
            </div>
            <ViewportSelection />
          </figure>
          <section className="studio-panel" aria-labelledby="controls-title">
            <h2 id="controls-title">Studio controls</h2>
            <ObjectSelection dispatch={store.dispatch} />
            <LightControls store={store} />
            <LightTypeControls dispatch={store.dispatch} />
            <SurfaceControls dispatch={store.dispatch} />
            <button
              className="reset-view"
              type="button"
              onClick={() => store.dispatch({ type: 'resetView' })}
            >
              Reset view
            </button>
            <Shortcuts />
          </section>
          <StudioStatus />
        </div>
      </main>
    </StudioStoreContext.Provider>
  );
}
