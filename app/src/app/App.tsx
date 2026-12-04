import { useEffect, useRef, useState } from 'react';
import { INITIAL_STUDIO_STATE } from '../domain/defaults';
import { reduce } from '../domain/reducer';
import { StudioRenderer } from '../graphics/StudioRenderer';
import type { RendererError } from '../graphics/StudioRenderer';
import { createStore } from '../store/createStore';
import { StudioStoreContext } from '../store/useStudio';
import './App.css';

export function App() {
  const [store] = useState(() =>
    createStore(INITIAL_STUDIO_STATE, reduce, () => performance.now()),
  );
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState<RendererError | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const renderer = new StudioRenderer(canvas, {
      onPick: (id) => store.dispatch({ type: 'selectObject', id }),
      onSweepTick: (azimuthDeg) =>
        store.dispatch({
          type: 'setLightDirection',
          azimuthDeg,
          elevationDeg: store.getState().light.elevationDeg,
          source: 'sweep',
        }),
      onError: setError,
    });
    const syncRenderer = () => renderer.update(store.getState());
    const unsubscribe = store.subscribe(syncRenderer);
    syncRenderer();
    return () => {
      unsubscribe();
      renderer.dispose();
    };
  }, [store]);

  return (
    <StudioStoreContext.Provider value={store}>
      <main className="studio">
        <h1 className="studio-heading">LumaLab</h1>
        <canvas
          className="studio-viewport"
          ref={canvasRef}
          aria-label="3D studio"
          hidden={!!error}
        />
        {error && (
          <p className="studio-error" role="alert">
            {error.message}
          </p>
        )}
      </main>
    </StudioStoreContext.Provider>
  );
}
