import type { ObjectId } from '../domain/state';

const OBJECT_NAMES = {
  sphere: 'Sphere',
  cube: 'Cube',
  torusKnot: 'Torus knot',
} satisfies Record<ObjectId, string>;

export function objectName(id: ObjectId | null): string {
  return id === null ? 'None' : OBJECT_NAMES[id];
}
