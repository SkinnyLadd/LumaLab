import type { GestureController } from '../input/gesture/gestureController';
import type { StudioStore } from '../store/createStore';
import { useStudio } from '../store/useStudio';
import { cueFor } from '../tutor/cues';
import { cueLabel } from './cueLabel';
import { GesturePanel } from './GesturePanel';
import { LightControls } from './LightControls';
import { LightTypeControls } from './LightTypeControls';
import { SurfaceControls } from './SurfaceControls';
import { SweepControl } from './SweepControl';

type Tab = 'Light' | 'Surface';

export function StudioControls({
  store,
  gesture,
  yaw,
  tab,
  onTab,
}: {
  store: StudioStore;
  tab: Tab;
  onTab(tab: Tab): void;
  yaw: number;
  gesture: GestureController;
}) {
  const challenge = useStudio((state) => state.challengeId);
  const preview = useStudio((state) => state.referencePreview);
  const cue = useStudio(cueFor);
  const selected = useStudio((state) => state.selectedObjectId);
  const label = cueLabel(cue);
  const lightCue = cue.kind === 'shadowRay' || cue.kind === 'matchLight';
  const surfaceCue = cue.kind === 'surface';
  const lightControls =
    cue.kind === 'shadowRay' ? [cue.control] : lightCue ? cue.controls : undefined;

  return (
    <aside className="studio-controls" id="controls" tabIndex={-1} aria-label="Controls">
      <a className="skip" href="#scene">
        Back to scene
      </a>
      <div role="tablist" aria-label="Settings" hidden={preview}>
        {(['Light', 'Surface'] as const).map((name) => (
          <button
            type="button"
            key={name}
            id={name + '-tab'}
            role="tab"
            aria-selected={tab === name}
            aria-controls={name + '-panel'}
            tabIndex={tab === name ? 0 : -1}
            data-cued={(name === 'Light' ? lightCue : surfaceCue) || undefined}
            onClick={() => onTab(name)}
            onKeyDown={(event) => {
              const next =
                event.key === 'Home'
                  ? 'Light'
                  : event.key === 'End'
                    ? 'Surface'
                    : ['ArrowRight', 'ArrowLeft'].includes(event.key)
                      ? tab === 'Light'
                        ? 'Surface'
                        : 'Light'
                      : null;
              if (!next) return;
              event.preventDefault();
              onTab(next);
              document.getElementById(next + '-tab')?.focus();
            }}
          >
            {name}
          </button>
        ))}
      </div>
      {preview && (
        <p className="reference-prompt">
          {challenge === 'reproduceSurface'
            ? 'Compare the sphere’s shading and shine.'
            : 'Compare the shadows and highlights.'}
        </p>
      )}
      <section
        role="tabpanel"
        className="studio-panel"
        hidden={preview || tab !== 'Light'}
        id="Light-panel"
        aria-labelledby="Light-tab"
        data-cued={lightCue || undefined}
      >
        {lightCue && <p className="cue-label">{label}</p>}
        <LightControls store={store} yaw={yaw} cueControls={lightControls} />
        <LightTypeControls dispatch={store.dispatch} />
        <SweepControl store={store} />
      </section>
      <section
        role="tabpanel"
        className="studio-panel"
        hidden={preview || tab !== 'Surface'}
        id="Surface-panel"
        aria-labelledby="Surface-tab"
        data-cued={surfaceCue || undefined}
      >
        {surfaceCue && <p className="cue-label">{label}</p>}
        <SurfaceControls
          dispatch={store.dispatch}
          cueControls={surfaceCue && selected === 'sphere' ? cue.controls : undefined}
        />
      </section>
      <GesturePanel controller={gesture} />
    </aside>
  );
}
