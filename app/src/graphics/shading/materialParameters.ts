import type { ShadingModel, SurfaceState } from '../../domain/state';

const MODEL_INDEX = { flat: 0, gouraud: 1, phong: 2 } satisfies Record<
  Exclude<ShadingModel, 'pbr'>,
  number
>;

export function materialParameters({ shading, finish }: SurfaceState) {
  const glossy = finish === 'glossy';
  return {
    model: shading === 'pbr' ? null : MODEL_INDEX[shading],
    shininess: glossy ? 96 : 9,
    specular: glossy ? 0.72 : 0.055,
    roughness: glossy ? 0.2 : 0.9,
  };
}
