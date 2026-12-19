import type { StudioStore } from '../store/createStore';
import { useStudio } from '../store/useStudio';
import { cueFor } from '../tutor/cues';
import { cueLabel } from './cueLabel';
import { GesturePanel } from './GesturePanel';
import { LightControls } from './LightControls';
import { LightTypeControls } from './LightTypeControls';
import { ObjectSelection } from './ObjectSelection';
import { SurfaceControls } from './SurfaceControls';
import { SweepControl } from './SweepControl';

export function StudioControls({
  store,
  gesture,
}: {
  store: StudioStore;
  gesture: GestureController;
}) {
  const cue = useStudio(cueFor);
  const selected = useStudio((state) => state.selectedObjectId);
  const label = cueLabel(cue);
  const lightCue = cue.kind === 'shadowRay' || cue.kind === 'matchLight';
  const surfaceCue = cue.kind === 'surface';
  const lightControls =
    cue.kind === 'shadowRay' ? [cue.control] : lightCue ? cue.controls : undefined;

  return (
    <aside className="studio-controls" aria-label="Controls">
      <section
        className="studio-panel"
        aria-labelledby="light-title"
        data-cued={lightCue || undefined}
      >
        <h2 id="light-title">Light</h2>
        <GesturePanel controller={gesture} />
        {lightCue && <p className="cue-label">{label}</p>}
        <LightControls store={store} cueControls={lightControls} />
        <LightTypeControls dispatch={store.dispatch} />
        <SweepControl store={store} />
      </section>
      <section
        className="studio-panel"
        aria-labelledby="surface-title"
        data-cued={surfaceCue || undefined}
      >
        <h2 id="surface-title">Surface</h2>
        {surfaceCue && <p className="cue-label">{label}</p>}
        <ObjectSelection
          dispatch={store.dispatch}
          guideSphere={surfaceCue && selected !== 'sphere'}
        />
        <SurfaceControls
          dispatch={store.dispatch}
          cueControls={surfaceCue && selected === 'sphere' ? cue.controls : undefined}
        />
      </section>
    </aside>
  );
}
import type { GestureController } from '../input/gesture/gestureController';
