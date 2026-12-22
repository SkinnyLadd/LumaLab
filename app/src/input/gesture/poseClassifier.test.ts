import { describe, expect, it } from 'vitest';
import type { Point } from './pinchMachine';
import { classifyCommandPose, type CommandPose } from './poseClassifier';

type FingerName = 'index' | 'middle' | 'ring' | 'little';

const FINGERS: Record<FingerName, readonly [number, number, number, number]> = {
  index: [5, 6, 7, 8],
  middle: [9, 10, 11, 12],
  ring: [13, 14, 15, 16],
  little: [17, 18, 19, 20],
};

function pose(kind: CommandPose | 'ambiguous'): Point[] {
  const points = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.65 }));
  points[0] = { x: 0.5, y: 0.85 };
  const extended = new Set<FingerName>();
  if (kind === 'open')
    ['index', 'middle', 'ring', 'little'].forEach((name) => extended.add(name as FingerName));
  if (kind === 'point') extended.add('index');
  if (kind === 'shaka') extended.add('little');
  if (kind === 'rock') {
    extended.add('index');
    extended.add('little');
  }
  if (kind === 'victory') {
    extended.add('index');
    extended.add('middle');
  }
  if (kind === 'threeFingers') {
    extended.add('index');
    extended.add('middle');
    extended.add('ring');
  }

  (Object.entries(FINGERS) as [FingerName, readonly [number, number, number, number]][]).forEach(
    ([name, [mcp, pip, dip, tip]], fingerIndex) => {
      const x = 0.38 + fingerIndex * 0.08;
      points[mcp] = { x, y: 0.64 };
      if (extended.has(name)) {
        const spread =
          kind === 'victory' && name === 'index'
            ? -0.035
            : kind === 'victory' && name === 'middle'
              ? 0.035
              : 0;
        points[pip] = { x: x + spread * 0.25, y: 0.48 };
        points[dip] = { x: x + spread * 0.6, y: 0.35 };
        points[tip] = { x: x + spread, y: 0.2 };
      } else {
        points[pip] = { x, y: 0.54 };
        points[dip] = { x: x + 0.04, y: 0.6 };
        points[tip] = { x: x + 0.06, y: 0.66 };
      }
    },
  );

  points[1] = { x: 0.43, y: 0.7 };
  points[2] = { x: 0.4, y: 0.65 };
  if (kind === 'thumbsUp') {
    points[3] = { x: 0.4, y: 0.48 };
    points[4] = { x: 0.4, y: 0.28 };
  } else {
    points[3] = { x: 0.42, y: 0.62 };
    points[4] = { x: 0.46, y: 0.66 };
    if (kind === 'fist') points[4] = { x: 0.5, y: 0.68 };
  }
  if (kind === 'shaka') {
    points[3] = { x: 0.31, y: 0.62 };
    points[4] = { x: 0.2, y: 0.58 };
  }
  if (kind === 'ambiguous') points[8] = { x: 0.4, y: 0.5 };
  return points;
}

describe('classifyCommandPose', () => {
  it.each<CommandPose>([
    'open',
    'point',
    'thumbsUp',
    'victory',
    'threeFingers',
    'rock',
    'fist',
    'shaka',
  ])('recognizes %s independent of scale, translation and aspect ratio', (kind) => {
    const original = pose(kind);
    expect(classifyCommandPose(original, 1)).toBe(kind);
    const transformed = original.map(({ x, y }) => ({ x: 0.2 + x * 0.6, y: 0.1 + y * 1.2 }));
    expect(classifyCommandPose(transformed, 2)).toBe(kind);
  });

  it('rejects ambiguous and malformed landmarks', () => {
    expect(classifyCommandPose(pose('ambiguous'), 1)).toBeNull();
    expect(classifyCommandPose([], 1)).toBeNull();
    expect(classifyCommandPose(pose('open'), 0)).toBeNull();
    const invalid = pose('open');
    invalid[8] = { x: Number.NaN, y: 0 };
    expect(classifyCommandPose(invalid, 1)).toBeNull();
  });

  it('does not mistake a folded pinch for a command pose', () => {
    const pinch = pose('thumbsUp');
    pinch[3] = { x: 0.42, y: 0.62 };
    pinch[4] = { ...pinch[8]! };
    expect(classifyCommandPose(pinch, 1)).toBeNull();
  });
});
