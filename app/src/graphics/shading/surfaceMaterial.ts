import { Color, MeshStandardMaterial, ShaderMaterial, Vector3 } from 'three';
import type { BufferGeometry, Mesh } from 'three';
import type { LightState, SurfaceState } from '../../domain/state';
import { fragmentShader, vertexShader } from './blinnPhong';
import { FILL, lightUniformValues } from './lightParameters';
import { materialParameters } from './materialParameters';

export function createMainLightUniform(light: LightState) {
  const values = lightUniformValues(light);
  return {
    value: {
      ...values,
      position: new Vector3().copy(values.position),
      direction: new Vector3().copy(values.direction),
      colour: new Color(values.colour),
    },
  };
}

export type MainLightUniform = ReturnType<typeof createMainLightUniform>;
type SurfaceMesh = Mesh<BufferGeometry, ReturnType<typeof createSurfaceMaterial>>;

export function createSurfaceMaterial(
  surface: SurfaceState,
  colour: Color,
  light: MainLightUniform,
) {
  const { model, roughness, shininess, specular } = materialParameters(surface);
  if (model === null) return new MeshStandardMaterial({ color: colour, roughness });
  const uniforms = {
    uMainLight: light,
    uShadingModel: { value: model },
    uBaseColour: { value: colour },
    uSkyFill: { value: new Color(FILL.sky).multiplyScalar(FILL.intensity) },
    uGroundFill: { value: new Color(FILL.ground).multiplyScalar(FILL.intensity) },
    uShininess: { value: shininess },
    uSpecular: { value: specular },
  };
  // Retain the uniform names and value types alongside three's open uniform dictionary.
  return Object.assign(new ShaderMaterial({ vertexShader, fragmentShader }), { uniforms });
}

export function applySurface(
  mesh: SurfaceMesh,
  surface: SurfaceState,
  colour: Color,
  light: MainLightUniform,
): void {
  const material = mesh.material;
  const { model, roughness, shininess, specular } = materialParameters(surface);
  if (model === null && material instanceof MeshStandardMaterial) {
    material.roughness = roughness;
  } else if (model !== null && material instanceof ShaderMaterial) {
    material.uniforms.uShadingModel.value = model;
    material.uniforms.uShininess.value = shininess;
    material.uniforms.uSpecular.value = specular;
  } else {
    mesh.material = createSurfaceMaterial(surface, colour, light);
    mesh.receiveShadow = model === null;
    material.dispose();
  }
}
