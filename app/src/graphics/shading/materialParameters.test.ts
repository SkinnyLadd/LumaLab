import { describe, expect, it } from 'vitest';
import type { ShadingModel } from '../../domain/state';
import { materialParameters } from './materialParameters';

const models = [
  ['flat', 0],
  ['gouraud', 1],
  ['phong', 2],
  ['pbr', null],
] as const satisfies readonly (readonly [ShadingModel, number | null])[];

describe('materialParameters', () => {
  it.each(models)('maps both finishes for %s', (shading, model) => {
    const matte = materialParameters({ shading, finish: 'matte' });
    const glossy = materialParameters({ shading, finish: 'glossy' });
    expect(matte).toEqual({ model, shininess: 9, specular: 0.055, roughness: 0.9 });
    expect(glossy).toEqual({ model, shininess: 96, specular: 0.72, roughness: 0.2 });
  });
});
