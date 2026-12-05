import {
  BackSide,
  BoxGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  RingGeometry,
  Scene,
  SphereGeometry,
  TorusKnotGeometry,
} from 'three';
import type { BufferGeometry } from 'three';
import { INITIAL_STUDIO_STATE } from '../domain/defaults';
import { PLATFORM, SCENE_OBJECTS } from '../domain/scene';
import type { ObjectId } from '../domain/state';
import { FILL } from './shading/lightParameters';
import { createMainLight } from './shading/mainLight';
import { createMainLightUniform, createSurfaceMaterial } from './shading/surfaceMaterial';

const OBJECT_COLOURS = { sphere: 0x72bcbc, cube: 0xd1a97e, torusKnot: 0xba9bc8 };

export function createStudioScene() {
  const scene = new Scene();
  scene.background = new Color(0x232830);

  // The ground starts at the disc's edge so both surfaces can sit at y = 0
  // and receive shadows without overlapping coplanar triangles.
  const radialSegments = 96;
  const platform = new Mesh(
    new CircleGeometry(PLATFORM.radius, radialSegments),
    new MeshStandardMaterial({ color: 0xa2abb7 }),
  );
  const ground = new Mesh(
    new RingGeometry(PLATFORM.radius, 60, radialSegments),
    new MeshStandardMaterial({ color: 0x424b57 }),
  );
  for (const surface of [platform, ground]) {
    surface.rotation.x = -Math.PI / 2;
    surface.position.y = PLATFORM.y;
    surface.receiveShadow = true;
    scene.add(surface);
  }

  const lightUniform = createMainLightUniform(INITIAL_STUDIO_STATE.light);
  const outlineMaterial = new MeshBasicMaterial({ color: 0xffbd5d, side: BackSide });
  function makeObject(id: ObjectId, geometry: BufferGeometry) {
    const colour = new Color(OBJECT_COLOURS[id]);
    const material = createSurfaceMaterial(INITIAL_STUDIO_STATE.surfaces[id], colour, lightUniform);
    const mesh = new Mesh(geometry, material);
    const { x, y, z } = SCENE_OBJECTS[id].centre;
    mesh.name = id;
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = material instanceof MeshStandardMaterial;

    // Back faces of a slightly larger copy show around the object's silhouette.
    const outline = new Mesh(geometry, outlineMaterial);
    outline.scale.setScalar(1.055);
    outline.visible = false;
    mesh.add(outline);
    scene.add(mesh);
    return { mesh, outline, colour };
  }

  const { sphere, cube, torusKnot } = SCENE_OBJECTS;
  const objects = {
    // All models share this mesh. The glossy highlight spans only a few
    // vertices, so Gouraud shows interpolation without a very coarse silhouette.
    sphere: makeObject(sphere.id, new SphereGeometry(sphere.radius, 24, 16)),
    cube: makeObject(cube.id, new BoxGeometry(cube.edge, cube.edge, cube.edge)),
    torusKnot: makeObject(
      torusKnot.id,
      new TorusKnotGeometry(torusKnot.radius, torusKnot.tube, 96, 16),
    ),
  };

  const light = createMainLight(scene, INITIAL_STUDIO_STATE.light.type);
  const marker = new Mesh(
    new SphereGeometry(0.14, 16, 12),
    new MeshBasicMaterial({ color: 0xffffa4 }),
  );
  marker.name = 'lightMarker';
  const markerArrow = new Mesh(new ConeGeometry(0.09, 0.22, 12), marker.material);
  markerArrow.position.y = 0.2;
  marker.add(markerArrow);
  scene.add(new HemisphereLight(FILL.sky, FILL.ground, FILL.intensity), marker);

  return { scene, objects, light, lightUniform, marker, markerArrow };
}
