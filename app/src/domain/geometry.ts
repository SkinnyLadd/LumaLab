import { LIGHT_RADIUS, PLATFORM } from './scene';
import type { Point3 } from './scene';
import type { LightState } from './state';

export function normaliseAzimuth(azimuthDeg: number): number {
  if (!Number.isFinite(azimuthDeg)) return 0;
  return ((azimuthDeg % 360) + 360) % 360;
}

export function clampElevation(elevationDeg: number): number {
  return Number.isNaN(elevationDeg) ? 10 : Math.min(80, Math.max(10, elevationDeg));
}

export function clampIntensity(intensity: number): number {
  return Number.isNaN(intensity) ? 0 : Math.min(2, Math.max(0, intensity));
}

export function angleDiff(a: number, b: number): number {
  // Fold the signed difference into one turn, then centre that turn on zero.
  // Reducing the operands first also avoids overflow when subtracting large angles.
  const difference = (b % 360) - (a % 360);
  return (((difference % 360) + 540) % 360) - 180;
}

export function lightPosition(light: LightState): Point3 {
  const azimuth = light.azimuthDeg * (Math.PI / 180);
  const elevation = light.elevationDeg * (Math.PI / 180);
  // Elevation splits the radius into height and a horizontal projection.
  // Measure azimuth from +Z, so sin gives the X component and cos gives Z.
  const horizontal = LIGHT_RADIUS * Math.cos(elevation);
  return {
    x: horizontal * Math.sin(azimuth),
    y: LIGHT_RADIUS * Math.sin(elevation),
    z: horizontal * Math.cos(azimuth),
  };
}

export function shadowPoint(
  light: LightState,
  objectCentre: Point3,
): { x: number; z: number } | null {
  const position = lightPosition(light);
  const directional = light.type === 'directional';
  const origin = directional ? objectCentre : position;
  // Directional rays are parallel to the light-to-origin vector. Spot and point
  // rays instead start at the light and pass through the object's centre.
  const aim = directional ? { x: 0, y: 0, z: 0 } : objectCentre;
  const dx = aim.x - position.x;
  const dy = aim.y - position.y;
  const dz = aim.z - position.z;

  // Solve origin.y + t * dy = ground height. Reject upward or nearly parallel
  // rays before dividing, using ray length so the test is independent of scale.
  if (!(dy < -1e-8 * Math.hypot(dx, dy, dz))) return null;
  const t = (PLATFORM.y - origin.y) / dy;
  if (t < 0) return null;
  return { x: origin.x + t * dx, z: origin.z + t * dz };
}
