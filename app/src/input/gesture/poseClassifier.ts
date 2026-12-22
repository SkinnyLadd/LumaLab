import type { Point } from './pinchMachine';

export type CommandPose =
  'open' | 'point' | 'thumbsUp' | 'victory' | 'threeFingers' | 'rock' | 'fist' | 'shaka';

type Finger = readonly [mcp: number, pip: number, dip: number, tip: number];

const INDEX: Finger = [5, 6, 7, 8];
const MIDDLE: Finger = [9, 10, 11, 12];
const RING: Finger = [13, 14, 15, 16];
const LITTLE: Finger = [17, 18, 19, 20];
const STRAIGHT_ANGLE_DEG = 155;
const FOLDED_ANGLE_DEG = 125;

function finite(point: Point | undefined): point is Point {
  return !!point && Number.isFinite(point.x) && Number.isFinite(point.y);
}

function corrected(point: Point, aspectRatio: number): Point {
  return { x: point.x, y: point.y / aspectRatio };
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function angle(a: Point, vertex: Point, c: Point): number {
  const ab = { x: a.x - vertex.x, y: a.y - vertex.y };
  const cb = { x: c.x - vertex.x, y: c.y - vertex.y };
  const denominator = Math.hypot(ab.x, ab.y) * Math.hypot(cb.x, cb.y);
  if (!denominator) return 0;
  const cosine = Math.max(-1, Math.min(1, (ab.x * cb.x + ab.y * cb.y) / denominator));
  return (Math.acos(cosine) * 180) / Math.PI;
}

function fingerState(points: readonly Point[], finger: Finger, wrist: Point) {
  const [mcpIndex, pipIndex, , tipIndex] = finger;
  const mcp = points[mcpIndex]!;
  const pip = points[pipIndex]!;
  const tip = points[tipIndex]!;
  const jointAngle = angle(mcp, pip, tip);
  const reach = distance(wrist, tip) / Math.max(distance(wrist, pip), Number.EPSILON);
  return {
    extended: jointAngle >= STRAIGHT_ANGLE_DEG && reach > 1.12,
    folded: jointAngle <= FOLDED_ANGLE_DEG || reach < 1.05,
  };
}

/**
 * Classifies deliberately distinct static poses from normalized MediaPipe landmarks.
 * Distances are corrected for the video aspect ratio and compared with palm size, so the
 * thresholds do not depend on camera distance or left/right handedness.
 */
export function classifyCommandPose(
  landmarks: readonly Point[],
  aspectRatio: number,
): CommandPose | null {
  if (
    landmarks.length < 21 ||
    !Number.isFinite(aspectRatio) ||
    aspectRatio <= 0 ||
    landmarks.some((point) => !finite(point))
  ) {
    return null;
  }

  const points = landmarks.map((point) => corrected(point, aspectRatio));
  const wrist = points[0]!;
  const middleMcp = points[9]!;
  const palmSize = distance(wrist, middleMcp);
  if (!Number.isFinite(palmSize) || palmSize <= 0) return null;

  const index = fingerState(points, INDEX, wrist);
  const middle = fingerState(points, MIDDLE, wrist);
  const ring = fingerState(points, RING, wrist);
  const little = fingerState(points, LITTLE, wrist);
  const allExtended = index.extended && middle.extended && ring.extended && little.extended;
  const allFolded = index.folded && middle.folded && ring.folded && little.folded;

  if (allExtended) return 'open';

  const thumbMcp = points[2]!;
  const thumbIp = points[3]!;
  const thumbTip = points[4]!;
  const thumbStraight = angle(thumbMcp, thumbIp, thumbTip) >= STRAIGHT_ANGLE_DEG;
  const thumbRaised =
    thumbStraight &&
    thumbTip.y < thumbIp.y &&
    thumbIp.y < thumbMcp.y &&
    (wrist.y - thumbTip.y) / palmSize > 1.1;
  if (allFolded && thumbRaised) return 'thumbsUp';
  if (
    little.extended &&
    index.folded &&
    middle.folded &&
    ring.folded &&
    thumbStraight &&
    distance(thumbTip, middleMcp) > palmSize * 0.8
  )
    return 'shaka';
  const compactFist = [8, 12, 16, 20].every(
    (tip) => distance(wrist, points[tip]!) / palmSize < 1.5,
  );
  const knuckleSpan = distance(points[5]!, points[17]!) / palmSize;
  if (
    allFolded &&
    compactFist &&
    knuckleSpan > 0.35 &&
    distance(points[4]!, points[8]!) / palmSize > 0.12
  )
    return 'fist';

  if (index.extended && middle.folded && ring.folded && little.folded) return 'point';

  const victorySeparation = distance(points[8]!, points[12]!) / palmSize;
  if (
    index.extended &&
    middle.extended &&
    ring.folded &&
    little.folded &&
    victorySeparation >= 0.35
  ) {
    return 'victory';
  }

  if (index.extended && little.extended && middle.folded && ring.folded) return 'rock';

  if (index.extended && middle.extended && ring.extended && little.folded) {
    return 'threeFingers';
  }

  return null;
}
