import type { StudioState } from '../domain/state';
import type { StudioStore } from '../store/createStore';
import { useStudio } from '../store/useStudio';

const selectMode = (state: StudioState) => state.mode;
const selectPlaying = (state: StudioState) => state.sweep.playing;

export function SweepControl({ store }: { store: StudioStore }) {
  const mode = useStudio(selectMode);
  const playing = useStudio(selectPlaying);
  if (mode !== 'explore') return null;

  function toggleSweep() {
    const { light, sweep } = store.getState();
    store.dispatch(
      sweep.playing ? { type: 'pauseSweep', azimuthDeg: light.azimuthDeg } : { type: 'playSweep' },
    );
  }

  return (
    <div className="sweep-control">
      <button type="button" onClick={toggleSweep} aria-describedby="sweep-description">
        {playing ? 'Pause sweep' : 'Play sweep'}
      </button>
      <p id="sweep-description" className="panel-note">
        The light only starts sweeping when you press Play.
      </p>
    </div>
  );
}
