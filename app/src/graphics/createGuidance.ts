import {
  BackSide,
  BufferGeometry,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  Line,
  LineDashedMaterial,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
  SphereGeometry,
  Vector3,
} from 'three';
import { CHALLENGE_SETUPS } from '../domain/challenges';
import { lightPosition, shadowPoint } from '../domain/geometry';
import { PLATFORM, SCENE_OBJECTS } from '../domain/scene';
import type { LightState } from '../domain/state';
import type { Cue } from '../tutor/cues';

const CUE_COLOUR = 0x7cc4ff;

function dashedLine(name: string, opacity: number, overlay = false) {
  const vertices = new Float32BufferAttribute(new Float32Array(6), 3).setUsage(DynamicDrawUsage);
  const distances = new Float32BufferAttribute(new Float32Array(2), 1).setUsage(DynamicDrawUsage);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', vertices);
  geometry.setAttribute('lineDistance', distances);
  const line = new Line(
    geometry,
    new LineDashedMaterial({
      color: CUE_COLOUR,
      dashSize: 0.14,
      gapSize: 0.09,
      opacity,
      transparent: opacity < 1,
      depthTest: !overlay,
      depthWrite: false,
    }),
  );
  line.name = name;
  line.frustumCulled = false;
  if (overlay) line.renderOrder = 1;

  function setEndpoints(start: Vector3, end: Vector3) {
    vertices.setXYZ(0, start.x, start.y, start.z);
    vertices.setXYZ(1, end.x, end.y, end.z);
    // Update the distance that drives the dash shader in the existing buffer.
    distances.setX(1, start.distanceTo(end));
    vertices.needsUpdate = true;
    distances.needsUpdate = true;
  }

  return { line, setEndpoints };
}

function createHalo() {
  const { x, z, radius } = CHALLENGE_SETUPS.shadowTarget.target;
  const width = radius * 0.5;
  const geometry = new RingGeometry(radius, radius + width, 64, 8);
  const vertices = geometry.getAttribute('position');
  const colours = [];
  for (let i = 0; i < vertices.count; i++) {
    // Fade to transparent at both edges of the annulus, with no animation.
    const t = (Math.hypot(vertices.getX(i), vertices.getY(i)) - radius) / width;
    colours.push(1, 1, 1, 0.55 * Math.sin(Math.PI * Math.max(0, Math.min(1, t))));
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 4));
  const halo = new Mesh(
    geometry,
    new MeshBasicMaterial({
      color: CUE_COLOUR,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
    }),
  );
  halo.name = 'cueTargetHalo';
  halo.rotation.x = -Math.PI / 2;
  halo.position.set(x, PLATFORM.y + 0.006, z);
  return halo;
}

export function createGuidance(sphere: Mesh) {
  const group = new Group();
  const shadow = new Group();
  shadow.name = 'cueShadow';
  const ray = dashedLine('cueShadowRay', 1, true);
  const hit = new Mesh(
    new SphereGeometry(0.045, 12, 8),
    new MeshBasicMaterial({ color: CUE_COLOUR, depthTest: false, depthWrite: false }),
  );
  hit.name = 'cueShadowHit';
  hit.renderOrder = 2;
  shadow.add(ray.line, hit, createHalo());

  const reference = new Group();
  reference.name = 'cueReferenceLight';
  const ghost = new Mesh(
    new SphereGeometry(0.19, 16, 12),
    new MeshBasicMaterial({
      color: CUE_COLOUR,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    }),
  );
  ghost.name = 'cueGhostLamp';
  const referencePosition = lightPosition(CHALLENGE_SETUPS.matchLight.reference.light);
  ghost.position.set(referencePosition.x, referencePosition.y, referencePosition.z);
  const beam = dashedLine('cueReferenceBeam', 0.45);
  beam.setEndpoints(ghost.position, new Vector3());
  reference.add(ghost, beam.line);
  group.add(shadow, reference);

  // Use the same back-face silhouette as selection. The wider shell leaves
  // room for the Sun selection band when the sphere is selected as well.
  const surface = new Mesh(
    sphere.geometry,
    new MeshBasicMaterial({ color: CUE_COLOUR, side: BackSide }),
  );
  surface.name = 'cueSphereOutline';
  surface.scale.setScalar(1.115);
  sphere.add(surface);
  shadow.visible = reference.visible = surface.visible = false;

  let previousCue = 'none';
  let previousLight: LightState | undefined;
  const centre = SCENE_OBJECTS.sphere.centre;
  const rayStart = new Vector3();
  const rayEnd = new Vector3();

  function update(cue: Cue, light: LightState): boolean {
    const { kind } = cue;
    const key =
      kind === 'none' ? kind : `${kind}:${'control' in cue ? cue.control : cue.controls.join(',')}`;
    const changed = key !== previousCue;
    previousCue = key;
    shadow.visible = kind === 'shadowRay';
    reference.visible = kind === 'matchLight';
    surface.visible = kind === 'surface';

    const moved =
      shadow.visible &&
      (light.azimuthDeg !== previousLight?.azimuthDeg ||
        light.elevationDeg !== previousLight.elevationDeg ||
        light.type !== previousLight.type);
    if (moved) {
      const position = lightPosition(light);
      rayStart.set(position.x, position.y, position.z);
      // Parallel sunlight keeps its direction and translates the ray to the sphere.
      if (light.type === 'directional') rayStart.add(centre);
      const point = shadowPoint(light, centre);
      ray.line.visible = hit.visible = point !== null;
      if (point) {
        rayEnd.set(point.x, PLATFORM.y, point.z);
        ray.setEndpoints(rayStart, rayEnd);
        hit.position.copy(rayEnd);
      }
      previousLight = light;
    }
    return changed || moved;
  }

  return { group, update };
}
