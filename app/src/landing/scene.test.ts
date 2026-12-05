import { describe, expect, it } from 'vitest';
import { sceneAt } from './scene';

describe('landing illustration', () => {
  it('moves the sun and floor light from left to right, with the sun highest at mid-arc', () => {
    expect(sceneAt(0)).toMatchObject({ sunX: 150, sunY: 960, poolCx: '0.10' });
    expect(sceneAt(0.5)).toMatchObject({ sunX: 720, sunY: 600, poolCx: '0.50' });
    expect(sceneAt(1)).toMatchObject({ sunX: 1290, sunY: 960, poolCx: '0.90' });
    expect(sceneAt(0.25).sunY).toBeCloseTo(705.44);
  });

  it('lengthens shadows at low sun and offsets each one away from the light', () => {
    expect(sceneAt(0).shadows).toEqual([
      { cx: 744.5, cy: 1004, rx: 238.5, ry: 16 },
      { cx: 991, cy: 1004, rx: 315, ry: 16 },
      { cx: 1237.5, cy: 1004, rx: 391.5, ry: 16 },
    ]);
    expect(sceneAt(0.5).shadows).toEqual([
      { cx: 532, cy: 1004, rx: 82, ry: 16 },
      { cx: 731.75, cy: 1004, rx: 55.75, ry: 16 },
      { cx: 931.5, cy: 1004, rx: 85.5, ry: 16 },
    ]);
    expect(sceneAt(1).shadows).toEqual([
      { cx: expect.closeTo(231.5), cy: 1004, rx: expect.closeTo(382.5), ry: 16 },
      { cx: 478, cy: 1004, rx: 306, ry: 16 },
      { cx: 724.5, cy: 1004, rx: expect.closeTo(229.5), ry: 16 },
    ]);
  });

  it('clamps scroll positions outside the pinned part of the hero', () => {
    expect(sceneAt(-0.2)).toEqual(sceneAt(0));
    expect(sceneAt(1.2)).toEqual(sceneAt(1));
  });
});
