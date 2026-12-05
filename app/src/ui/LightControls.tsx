import type { StudioState } from '../domain/state';
import type { StudioStore } from '../store/createStore';
import { useStudio } from '../store/useStudio';
import { formatLightValue } from './formatLightValue';
import type { LightValue } from './formatLightValue';

const LIGHT_CONTROLS = [
  { key: 'azimuthDeg', label: 'Azimuth', unit: '°', min: 0, max: 359, step: 1, nudge: 1 },
  { key: 'elevationDeg', label: 'Elevation', unit: '°', min: 10, max: 80, step: 1, nudge: 5 },
  { key: 'intensity', label: 'Intensity', unit: '×', min: 0, max: 2, step: 0.05, nudge: 0.1 },
] as const;

const selectLight = (state: StudioState) => state.light;
const selectPreview = (state: StudioState) => state.referencePreview;

export function LightControls({ store }: { store: StudioStore }) {
  const light = useStudio(selectLight);
  const showingReference = useStudio(selectPreview);

  function setValue(key: LightValue, value: number) {
    if (key === 'intensity') {
      store.dispatch({ type: 'setIntensity', intensity: value, source: 'ui' });
      return;
    }

    const { azimuthDeg, elevationDeg } = store.getState().light;
    store.dispatch({
      type: 'setLightDirection',
      azimuthDeg: key === 'azimuthDeg' ? value : azimuthDeg,
      elevationDeg: key === 'elevationDeg' ? value : elevationDeg,
      source: 'ui',
    });
  }

  function nudgeValue(key: LightValue, delta: number) {
    if (key === 'intensity') {
      const { intensity } = store.getState().light;
      setValue(key, Number((intensity + delta).toFixed(2)));
      return;
    }

    store.dispatch({
      type: 'nudgeLight',
      dAzimuthDeg: key === 'azimuthDeg' ? delta : 0,
      dElevationDeg: key === 'elevationDeg' ? delta : 0,
      source: 'ui',
    });
  }

  return (
    <fieldset
      className="light-controls"
      disabled={showingReference}
      aria-describedby={showingReference ? 'light-preview-description' : undefined}
    >
      <legend>Light</legend>
      {showingReference && (
        <p id="light-preview-description" className="panel-note">
          Showing the reference. Switch back to Current to edit.
        </p>
      )}
      {LIGHT_CONTROLS.map(({ key, label, unit, min, max, step, nudge }) => (
        <div className="light-control" key={key}>
          <div className="control-heading">
            <label htmlFor={key}>{label}</label>
            <span className="control-value">
              {formatLightValue(key, light[key])}
              {unit}
            </span>
          </div>
          <div className="range-row">
            <button
              type="button"
              aria-label={`Decrease ${label.toLowerCase()} by ${nudge}${unit}`}
              onClick={() => nudgeValue(key, -nudge)}
            >
              −{nudge}
              {unit}
            </button>
            <input
              id={key}
              type="range"
              min={min}
              max={max}
              step={step}
              value={light[key]}
              aria-valuetext={`${formatLightValue(key, light[key])} ${unit === '°' ? 'degrees' : 'times'}`}
              onChange={(event) => setValue(key, event.currentTarget.valueAsNumber)}
            />
            <button
              type="button"
              aria-label={`Increase ${label.toLowerCase()} by ${nudge}${unit}`}
              onClick={() => nudgeValue(key, nudge)}
            >
              +{nudge}
              {unit}
            </button>
          </div>
        </div>
      ))}
    </fieldset>
  );
}
