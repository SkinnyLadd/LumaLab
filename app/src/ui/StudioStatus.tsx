import { useEffect, useState } from 'react';
import type { StudioState } from '../domain/state';
import { useStudio } from '../store/useStudio';
import { formatLightValue } from './formatLightValue';
import { objectName } from './objectNames';

const selectLight = (state: StudioState) => state.light;
const selectObjectId = (state: StudioState) => state.selectedObjectId;
const selectPlaying = (state: StudioState) => state.sweep.playing;

export function StudioStatus() {
  const light = useStudio(selectLight);
  const selectedId = useStudio(selectObjectId);
  const playing = useStudio(selectPlaying);
  const [announced, setAnnounced] = useState({ light, selectedId });

  useEffect(() => {
    const timer = window.setTimeout(() => setAnnounced({ light, selectedId }), 500);
    return () => window.clearTimeout(timer);
  }, [light, selectedId]);

  const { azimuthDeg, elevationDeg, intensity } = announced.light;
  return (
    <p className="studio-status" aria-live={playing ? 'off' : 'polite'} aria-atomic="true">
      Selection {objectName(announced.selectedId)}. Azimuth{' '}
      {formatLightValue('azimuthDeg', azimuthDeg)}
      °, elevation {formatLightValue('elevationDeg', elevationDeg)}°, intensity{' '}
      {formatLightValue('intensity', intensity)}×.
    </p>
  );
}
