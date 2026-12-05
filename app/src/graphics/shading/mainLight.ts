import { DirectionalLight, PointLight, SpotLight } from 'three';
import type { Scene } from 'three';
import { PLATFORM } from '../../domain/scene';
import type { LightType } from '../../domain/state';
import { MAIN_LIGHT_COLOUR, SPOT_ANGLE, SPOT_PENUMBRA } from './lightParameters';

type MainLight = SpotLight | PointLight | DirectionalLight;

export function createMainLight(scene: Scene, type: LightType): MainLight {
  let light: MainLight;
  switch (type) {
    case 'spot':
      light = new SpotLight(MAIN_LIGHT_COLOUR, 0, 0, SPOT_ANGLE, SPOT_PENUMBRA, 2);
      break;
    case 'point':
      light = new PointLight(MAIN_LIGHT_COLOUR, 0, 0, 2);
      break;
    case 'directional': {
      light = new DirectionalLight(MAIN_LIGHT_COLOUR, 0);
      const span = PLATFORM.radius + 0.5;
      Object.assign(light.shadow.camera, { left: -span, right: span, top: span, bottom: -span });
      break;
    }
  }

  light.castShadow = true;
  const { shadow } = light;
  // A point light renders six cube faces. Use a smaller map for each face.
  shadow.mapSize.setScalar(light instanceof PointLight ? 512 : 1024);
  // The platform is at most 10 units from the light. Leave extra depth for
  // shadows extending onto the surrounding ground at low elevations.
  // The spot FOV follows its 45° half-angle. A point light covers all directions.
  shadow.camera.near = 0.2;
  shadow.camera.far = 20;
  shadow.camera.updateProjectionMatrix();
  shadow.normalBias = 0.02;
  shadow.autoUpdate = false;
  shadow.needsUpdate = true;

  if (!(light instanceof PointLight)) scene.add(light.target);
  scene.add(light);
  return light;
}

export function replaceMainLight(scene: Scene, light: MainLight, type: LightType): MainLight {
  if (!(light instanceof PointLight)) light.target.removeFromParent();
  light.removeFromParent();
  // three's light disposal also releases its allocated shadow render targets.
  light.dispose();
  return createMainLight(scene, type);
}
