import { vi } from 'vitest';
import type { CameraCallbacks, CameraStatus } from '../input/gesture/cameraAdapter';
import type { GestureFrame } from '../input/gesture/pinchMachine';
import type { CommandPose } from '../input/gesture/poseClassifier';

export function hand(t: number, ratio: number, x = 0.5, y = 0.5): GestureFrame {
  const landmarks = Array.from({ length: 21 }, () => ({ x, y }));
  landmarks[0] = { x, y: y + 0.25 };
  landmarks[4] = { x: x - ratio * 0.125, y };
  landmarks[8] = { x: x + ratio * 0.125, y };
  return { t, landmarks, aspectRatio: 1 };
}

export function commandHand(t: number, kind: CommandPose): GestureFrame {
  const landmarks = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.65 }));
  landmarks[0] = { x: 0.5, y: 0.85 };
  const fingers = [
    [5, 6, 7, 8],
    [9, 10, 11, 12],
    [13, 14, 15, 16],
    [17, 18, 19, 20],
  ] as const;
  const extended =
    kind === 'open'
      ? new Set([0, 1, 2, 3])
      : kind === 'point'
        ? new Set([0])
        : kind === 'victory'
          ? new Set([0, 1])
          : kind === 'threeFingers'
            ? new Set([0, 1, 2])
            : new Set<number>();
  if (kind === 'rock') extended.add(0);
  if (kind === 'rock' || kind === 'shaka') extended.add(3);
  fingers.forEach(([mcp, pip, dip, tip], fingerIndex) => {
    const x = 0.38 + fingerIndex * 0.08;
    landmarks[mcp] = { x, y: 0.64 };
    if (extended.has(fingerIndex)) {
      const spread =
        kind === 'victory' && fingerIndex < 2 ? (fingerIndex === 0 ? -0.035 : 0.035) : 0;
      landmarks[pip] = { x: x + spread * 0.25, y: 0.48 };
      landmarks[dip] = { x: x + spread * 0.6, y: 0.35 };
      landmarks[tip] = { x: x + spread, y: 0.2 };
    } else {
      landmarks[pip] = { x, y: 0.54 };
      landmarks[dip] = { x: x + 0.04, y: 0.6 };
      landmarks[tip] = { x: x + 0.06, y: 0.66 };
    }
  });
  landmarks[1] = { x: 0.43, y: 0.7 };
  landmarks[2] = { x: 0.4, y: 0.65 };
  if (kind === 'shaka') {
    landmarks[3] = { x: 0.31, y: 0.62 };
    landmarks[4] = { x: 0.2, y: 0.58 };
  } else if (kind === 'fist') {
    landmarks[3] = { x: 0.42, y: 0.62 };
    landmarks[4] = { x: 0.5, y: 0.68 };
  } else if (kind === 'thumbsUp') {
    landmarks[3] = { x: 0.4, y: 0.48 };
    landmarks[4] = { x: 0.4, y: 0.28 };
  } else {
    landmarks[3] = { x: 0.42, y: 0.62 };
    landmarks[4] = { x: kind === 'open' ? 0.2 : 0.46, y: 0.66 };
  }
  return { t, landmarks, aspectRatio: 1 };
}

export function fakeCamera() {
  const sessions: CameraAdapter[] = [];
  class CameraAdapter {
    start = vi.fn(async () => this.status({ state: 'running', delegate: 'CPU' }));
    dispose = vi.fn();
    trackingQuality = vi.fn<() => number | undefined>();
    sample = vi.fn();

    constructor(
      _video: HTMLVideoElement,
      private readonly callbacks: CameraCallbacks,
    ) {
      sessions.push(this);
    }

    status(status: CameraStatus) {
      this.callbacks.onStatus(status);
    }

    frame(frame: GestureFrame) {
      this.callbacks.onFrame(frame, 0);
    }
  }

  const load = vi.fn(async () => ({ CameraAdapter }));
  return { sessions, load, CameraAdapter };
}

export function mockVideoCallbacks(video: HTMLVideoElement) {
  const pending = new Map<number, VideoFrameRequestCallback>();
  let nextId = 0;
  Object.assign(video, {
    requestVideoFrameCallback(callback: VideoFrameRequestCallback) {
      pending.set(++nextId, callback);
      return nextId;
    },
    cancelVideoFrameCallback(id: number) {
      pending.delete(id);
    },
  });
  return pending;
}
