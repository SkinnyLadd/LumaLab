import type { StudioStore } from '../store/createStore';
import { useStudio } from '../store/useStudio';
import type { LightControl } from '../tutor/cues';
import { formatLightValue } from './formatLightValue';
import { LightingPlot } from './LightingPlot';

const FADERS = [
  {
    key: 'elevationDeg',
    control: 'height',
    label: 'Height',
    unit: '°',
    min: 10,
    max: 80,
    step: 1,
    nudge: 5,
  },
  {
    key: 'intensity',
    control: 'brightness',
    label: 'Brightness',
    unit: '×',
    min: 0,
    max: 2,
    step: 0.05,
    nudge: 0.1,
  },
] as const;

type Fader = (typeof FADERS)[number]['key'];

export function LightControls({
  store,
  cueControls,
}: {
  store: StudioStore;
  cueControls?: readonly LightControl[] | undefined;
}) {
  const light = useStudio((state) => state.light);
  const showingReference = useStudio((state) => state.referencePreview);

  function setValue(key: Fader, value: number) {
    if (key === 'intensity') {
      store.dispatch({ type: 'setIntensity', intensity: value, source: 'ui' });
    } else {
      store.dispatch({
        type: 'setLightDirection',
        azimuthDeg: store.getState().light.azimuthDeg,
        elevationDeg: value,
        source: 'ui',
      });
    }
  }

  function nudgeValue(key: Fader, delta: number) {
    if (key === 'intensity') {
      setValue(key, Number((store.getState().light.intensity + delta).toFixed(2)));
    } else {
      store.dispatch({ type: 'nudgeLight', dAzimuthDeg: 0, dElevationDeg: delta, source: 'ui' });
    }
  }

  return (
    <fieldset
      className="light-controls"
      disabled={showingReference}
      aria-describedby={showingReference ? 'light-preview-description' : undefined}
    >
      <legend className="sr-only">Light direction and strength</legend>
      {showingReference && (
        <p id="light-preview-description" className="panel-note">
          Showing the reference. Switch back to Current to edit.
        </p>
      )}
      <div className="light-adjustments">
        <LightingPlot store={store} guided={cueControls?.includes('direction') ?? false} />
        {FADERS.map(({ key, control, label, unit, min, max, step, nudge }) => {
          const value = formatLightValue(key, light[key]);
          return (
            <div
              className="light-fader"
              key={key}
              data-cued={cueControls?.includes(control) || undefined}
            >
              <label className="light-readout" htmlFor={key}>
                {label}{' '}
                <span aria-hidden="true">
                  {value}
                  {unit}
                </span>
              </label>
              <button
                className="fader-nudge"
                type="button"
                aria-label={`Increase ${label.toLowerCase()} by ${nudge}${unit}`}
                onClick={() => nudgeValue(key, nudge)}
              >
                +
              </button>
              <input
                id={key}
                type="range"
                min={min}
                max={max}
                step={step}
                value={light[key]}
                aria-orientation="vertical"
                aria-valuetext={`${value} ${unit === '°' ? 'degrees' : 'times'}`}
                onChange={(event) => setValue(key, event.currentTarget.valueAsNumber)}
              />
              <button
                className="fader-nudge"
                type="button"
                aria-label={`Decrease ${label.toLowerCase()} by ${nudge}${unit}`}
                onClick={() => nudgeValue(key, -nudge)}
              >
                −
              </button>
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}
