import { Mesh, MeshBasicMaterial, RingGeometry } from 'three';
import { CHALLENGE_SETUPS } from '../domain/challenges';
import { PLATFORM } from '../domain/scene';

export function createGroundTarget() {
  const { x, z, radius } = CHALLENGE_SETUPS.shadowTarget.target;
  const target = new Mesh(
    new RingGeometry(radius * 0.86, radius, 48),
    new MeshBasicMaterial({ color: 0xffc56b }),
  );
  target.name = 'shadowTargetRing';
  target.rotation.x = -Math.PI / 2;
  // Lift the ring just above the platform so its triangles don't compete for depth.
  target.position.set(x, PLATFORM.y + 0.005, z);
  target.visible = false;
  return target;
}
