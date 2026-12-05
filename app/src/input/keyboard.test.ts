import { describe, expect, it } from 'vitest';
import { keyToCommand } from './keyboard';

describe('keyToCommand', () => {
  it.each([
    ['ArrowLeft', -5, 0],
    ['ArrowRight', 5, 0],
    ['ArrowDown', 0, -5],
    ['ArrowUp', 0, 5],
  ])('maps %s to a direction nudge', (key, dAzimuthDeg, dElevationDeg) => {
    expect(keyToCommand({ key }, 1)).toEqual({
      type: 'nudgeLight',
      dAzimuthDeg,
      dElevationDeg,
      source: 'keyboard',
    });
  });

  it.each([
    ['+', 1.15],
    ['-', 0.95],
  ])('maps %s to an intensity adjustment', (key, intensity) => {
    expect(keyToCommand({ key }, 1.05)).toEqual({
      type: 'setIntensity',
      intensity,
      source: 'keyboard',
    });
  });

  it.each([
    ['1', 'sphere'],
    ['2', 'cube'],
    ['3', 'torusKnot'],
    ['0', null],
    ['Escape', null],
  ])('maps %s to object selection', (key, id) => {
    expect(keyToCommand({ key }, 1)).toEqual({ type: 'selectObject', id });
  });

  it.each(['r', 'R'])('maps %s to reset view', (key) => {
    expect(keyToCommand({ key }, 1)).toEqual({ type: 'resetView' });
  });

  it.each([
    { key: 'ArrowLeft', inFormControl: true },
    { key: '2', inFormControl: true },
    { key: 'r', ctrlKey: true },
    { key: 'ArrowLeft', altKey: true },
    { key: '1', metaKey: true },
    { key: 'ArrowRight', shiftKey: true },
    { key: '+', ctrlKey: true, shiftKey: true },
    { key: 'Tab' },
  ])('ignores input %j', (input) => {
    expect(keyToCommand(input, 1)).toBeUndefined();
  });

  it('accepts Shift when used to type the plus key', () => {
    expect(keyToCommand({ key: '+', shiftKey: true }, 1)).toEqual({
      type: 'setIntensity',
      intensity: 1.1,
      source: 'keyboard',
    });
  });
});
