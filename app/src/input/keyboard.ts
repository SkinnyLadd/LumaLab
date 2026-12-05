import type { Command } from '../domain/commands';

interface ShortcutInput {
  key: string;
  inFormControl?: boolean;
  altKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
}

export function keyToCommand(input: ShortcutInput, intensity: number): Command | undefined {
  const { key, inFormControl, altKey, ctrlKey, metaKey, shiftKey } = input;
  // Typing the literal "+" requires Shift on many keyboards.
  if (inFormControl || altKey || ctrlKey || metaKey || (shiftKey && key !== '+')) return;

  switch (key.toLowerCase()) {
    case 'arrowleft':
      return { type: 'nudgeLight', dAzimuthDeg: -5, dElevationDeg: 0, source: 'keyboard' };
    case 'arrowright':
      return { type: 'nudgeLight', dAzimuthDeg: 5, dElevationDeg: 0, source: 'keyboard' };
    case 'arrowup':
      return { type: 'nudgeLight', dAzimuthDeg: 0, dElevationDeg: 5, source: 'keyboard' };
    case 'arrowdown':
      return { type: 'nudgeLight', dAzimuthDeg: 0, dElevationDeg: -5, source: 'keyboard' };
    case '+':
    case '-':
      return {
        type: 'setIntensity',
        intensity: Number((intensity + (key === '+' ? 0.1 : -0.1)).toFixed(2)),
        source: 'keyboard',
      };
    case '1':
      return { type: 'selectObject', id: 'sphere' };
    case '2':
      return { type: 'selectObject', id: 'cube' };
    case '3':
      return { type: 'selectObject', id: 'torusKnot' };
    case '0':
    case 'escape':
      return { type: 'selectObject', id: null };
    case 'r':
      return { type: 'resetView' };
  }
}
