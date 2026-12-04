export interface Point3 {
  x: number;
  y: number;
  z: number;
}

export const LIGHT_RADIUS = 6;
export const SWEEP_DEG_PER_SEC = 30;

export const PLATFORM = { radius: 4, y: 0 } as const;

export const SCENE_OBJECTS = {
  sphere: { id: 'sphere', centre: { x: -1.6, y: 0.6, z: 0.4 }, radius: 0.6 },
  cube: { id: 'cube', centre: { x: 0, y: 0.5, z: -0.4 }, edge: 1 },
  torusKnot: { id: 'torusKnot', centre: { x: 1.6, y: 0.7, z: 0.4 }, radius: 0.45, tube: 0.15 },
} as const;

export const DEFAULT_CAMERA = {
  position: { x: 0, y: 4, z: 9 },
  target: { x: 0, y: 0.5, z: 0 },
} as const;
