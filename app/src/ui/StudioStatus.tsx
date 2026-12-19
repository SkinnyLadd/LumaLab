import { useEffect, useState } from 'react';
import type { StudioState } from '../domain/state';
import { useStudio } from '../store/useStudio';
import { selectCueLabel } from './cueLabel';
import { formatLightValue } from './formatLightValue';
import { objectName } from './objectNames';

const selectLight = (state: StudioState) => state.light;
const selectObjectId = (state: StudioState) => state.selectedObjectId;
const selectPlaying = (state: StudioState) => state.sweep.playing;

export function StudioStatus() {
  const light = useStudio(selectLight);
  const preview = useStudio((state) => state.referencePreview);
  const selectedId = useStudio(selectObjectId);
  const playing = useStudio(selectPlaying);
  const cue = useStudio(selectCueLabel);
  const [announced, setAnnounced] = useState({ light, selectedId });

  useEffect(() => {
    const timer = window.setTimeout(() => setAnnounced({ light, selectedId }), 500);
    return () => window.clearTimeout(timer);
  }, [light, selectedId]);

  const { azimuthDeg, elevationDeg, intensity } = announced.light;
  return (
    <div
      className="studio-status sr-only"
      aria-live={playing ? 'off' : 'polite'}
      aria-atomic="true"
    >
      {!preview && (
        <p aria-atomic="true">
          Selection {objectName(announced.selectedId)}. Direction{' '}
          {formatLightValue('azimuthDeg', azimuthDeg)}
          °, Height {formatLightValue('elevationDeg', elevationDeg)}°, Brightness{' '}
          {formatLightValue('intensity', intensity)}×.
        </p>
      )}
      {/* This separate live-region child changes only when the cue text does. */}
      <span className="sr-only" aria-atomic="true">
        {cue}
      </span>
    </div>
  );
}
