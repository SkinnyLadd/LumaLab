import { useRef } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { lightPosition, normaliseAzimuth } from '../domain/geometry';
import { PLATFORM, SCENE_OBJECTS } from '../domain/scene';
import type { Point3 } from '../domain/scene';
import type { StudioStore } from '../store/createStore';
import { useStudio } from '../store/useStudio';
import { formatLightValue } from './formatLightValue';

const CENTRE = 100;
const RING_RADIUS = 83;
const OBJECT_SCALE = RING_RADIUS / (PLATFORM.radius * 1.5);
const KEY_STEPS: Readonly<Record<string, number | undefined>> = {
  ArrowRight: 5,
  ArrowUp: 5,
  ArrowLeft: -5,
  ArrowDown: -5,
  PageUp: 15,
  PageDown: -15,
};

// The default camera is on +Z. Looking down from above puts +Z at
// the bottom of the plot and +X at the right, for the lamp and objects.
function plotPosition({ x, z }: Point3, scale: number) {
  return { x: CENTRE + x * scale, y: CENTRE + z * scale };
}

const sphere = plotPosition(SCENE_OBJECTS.sphere.centre, OBJECT_SCALE);
const cube = plotPosition(SCENE_OBJECTS.cube.centre, OBJECT_SCALE);
const knot = plotPosition(SCENE_OBJECTS.torusKnot.centre, OBJECT_SCALE);
const cubeSize = SCENE_OBJECTS.cube.edge * OBJECT_SCALE;

export function LightingPlot({
  store,
  guided,
  yaw = 0,
}: {
  yaw?: number;
  store: StudioStore;
  guided?: boolean;
}) {
  const light = useStudio((state) => state.light);
  const disabled = useStudio((state) => state.referencePreview);
  const activePointer = useRef<number | null>(null);
  const position = lightPosition(light);
  const lamp = plotPosition(position, RING_RADIUS / Math.hypot(position.x, position.z));
  // A perpendicular to the lamp radius sets the width of the beam near the centre.
  const beamX = (lamp.y - CENTRE) / 3;
  const beamY = (lamp.x - CENTRE) / 3;
  const value = formatLightValue('azimuthDeg', light.azimuthDeg);

  function setAzimuth(azimuthDeg: number) {
    store.dispatch({
      type: 'setLightDirection',
      azimuthDeg,
      elevationDeg: store.getState().light.elevationDeg,
      source: 'ui',
    });
  }

  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    if (disabled || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      setAzimuth(event.key === 'Home' ? 0 : 359);
      return;
    }
    const delta = KEY_STEPS[event.key];
    if (typeof delta !== 'number') return;
    event.preventDefault();
    store.dispatch({ type: 'nudgeLight', dAzimuthDeg: delta, dElevationDeg: 0, source: 'ui' });
  }

  function pointLamp(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - (rect.left + rect.width / 2);
    const z = event.clientY - (rect.top + rect.height / 2);
    if (Math.hypot(x, z) < 1) return;
    // Invert lightPosition's horizontal projection, measuring from +Z.
    setAzimuth(normaliseAzimuth(Math.round(Math.atan2(x, z) * (180 / Math.PI) + yaw)));
  }

  return (
    <div className="lighting-plot" data-cued={guided || undefined}>
      <div
        className="plot-slider"
        role="slider"
        aria-label="Lamp direction"
        aria-describedby="plot-instructions"
        aria-valuemin={0}
        aria-valuemax={359}
        aria-valuenow={Number(value)}
        aria-valuetext={`${value} degrees`}
        aria-disabled={disabled || undefined}
        tabIndex={disabled ? -1 : 0}
        onKeyDown={handleKey}
        onPointerDown={(event) => {
          if (disabled || event.button !== 0 || activePointer.current !== null) return;
          activePointer.current = event.pointerId;
          event.currentTarget.focus({ preventScroll: true });
          event.currentTarget.setPointerCapture(event.pointerId);
          pointLamp(event);
        }}
        onPointerMove={(event) => {
          if (!disabled && activePointer.current === event.pointerId) pointLamp(event);
        }}
        onLostPointerCapture={(event) => {
          if (activePointer.current === event.pointerId) activePointer.current = null;
        }}
      >
        <svg viewBox="0 0 200 200" aria-hidden="true" focusable="false">
          <circle className="plot-ring" cx={CENTRE} cy={CENTRE} r={RING_RADIUS} />
          {/* SVG y points down, so a positive rotation subtracts camera yaw from world direction. */}
          <g transform={`rotate(${yaw} ${CENTRE} ${CENTRE})`}>
            <path
              className="plot-beam"
              d={`M${lamp.x} ${lamp.y} L${CENTRE - beamX} ${CENTRE + beamY} L${CENTRE + beamX} ${CENTRE - beamY} Z`}
            />
            <circle
              className="plot-sphere"
              cx={sphere.x}
              cy={sphere.y}
              r={SCENE_OBJECTS.sphere.radius * OBJECT_SCALE}
            />
            <rect
              className="plot-cube"
              x={cube.x - cubeSize / 2}
              y={cube.y - cubeSize / 2}
              width={cubeSize}
              height={cubeSize}
              rx={2}
            />
            <circle className="plot-knot" cx={knot.x} cy={knot.y} r={7} />
            <circle className="plot-glow" cx={lamp.x} cy={lamp.y} r={15} />
            <circle className="plot-lamp" cx={lamp.x} cy={lamp.y} r={6} />
          </g>
        </svg>
      </div>
      <span className="plot-front">Camera</span>
      <span className="sr-only" id="plot-instructions">
        View from above. The camera side is at the bottom. Click or tap the ring, or use the arrow
        keys.
      </span>
      <p className="light-readout">
        Direction <span>{value}°</span>
      </p>
    </div>
  );
}
