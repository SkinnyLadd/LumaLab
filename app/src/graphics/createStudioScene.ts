import {
  BackSide,
  BoxGeometry,
  CircleGeometry,
  Color,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  RingGeometry,
  Scene,
  SphereGeometry,
  SpotLight,
  TorusKnotGeometry,
} from 'three';
import type { BufferGeometry } from 'three';
import { PLATFORM, SCENE_OBJECTS } from '../domain/scene';
import type { ObjectId } from '../domain/state';

export function createStudioScene() {
  const scene = new Scene();
  scene.background = new Color(0x232830);

  // The ground starts at the disc's edge so both surfaces can sit at y = 0
  // and receive shadows without overlapping coplanar triangles.
  const radialSegments = 96;
  const platform = new Mesh(
    new CircleGeometry(PLATFORM.radius, radialSegments),
    new MeshStandardMaterial({ color: 0x7d8490 }),
  );
  const ground = new Mesh(
    new RingGeometry(PLATFORM.radius, 60, radialSegments),
    new MeshStandardMaterial({ color: 0x464d57 }),
  );
  for (const surface of [platform, ground]) {
    surface.rotation.x = -Math.PI / 2;
    surface.position.y = PLATFORM.y;
    surface.receiveShadow = true;
    scene.add(surface);
  }

  const surfaceMaterial = new MeshStandardMaterial({ color: 0xc6cbd2, roughness: 0.45 });
  const outlineMaterial = new MeshBasicMaterial({ color: 0xffbd5d, side: BackSide });
  function makeObject(id: ObjectId, geometry: BufferGeometry) {
    const mesh = new Mesh(geometry, surfaceMaterial);
    const { x, y, z } = SCENE_OBJECTS[id].centre;
    mesh.name = id;
    mesh.position.set(x, y, z);
    mesh.castShadow = true;

    // Back faces of a slightly larger copy show around the object's silhouette.
    const outline = new Mesh(geometry, outlineMaterial);
    outline.scale.setScalar(1.055);
    outline.visible = false;
    mesh.add(outline);
    scene.add(mesh);
    return { mesh, outline };
  }

  const { sphere, cube, torusKnot } = SCENE_OBJECTS;
  const objects = {
    sphere: makeObject(sphere.id, new SphereGeometry(sphere.radius, 32, 24)),
    cube: makeObject(cube.id, new BoxGeometry(cube.edge, cube.edge, cube.edge)),
    torusKnot: makeObject(
      torusKnot.id,
      new TorusKnotGeometry(torusKnot.radius, torusKnot.tube, 96, 16),
    ),
  };

  // No distance falloff in the greybox. The light stays on a fixed-radius orbit
  // and the state's 0–2 intensity is applied directly to the spotlight.
  const light = new SpotLight(0xfff4df, 0, 0, Math.PI * 0.29, 0.35, 0);
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  light.shadow.camera.near = 0.2;
  light.shadow.camera.far = 20;
  light.shadow.normalBias = 0.02;
  light.shadow.autoUpdate = false;
  const marker = new Mesh(
    new SphereGeometry(0.14, 16, 12),
    new MeshBasicMaterial({ color: 0xffffa4 }),
  );
  marker.name = 'lightMarker';
  scene.add(light, light.target, new HemisphereLight(0xe3edff, 0x666065, 0.72), marker);

  return { scene, objects, light, marker };
}
