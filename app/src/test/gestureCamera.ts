import { vi } from 'vitest';
import type { CameraCallbacks, CameraStatus } from '../input/gesture/cameraAdapter';
import type { GestureFrame } from '../input/gesture/pinchMachine';

export function hand(t: number, ratio: number, x = 0.5, y = 0.5): GestureFrame {
  const landmarks = Array.from({ length: 21 }, () => ({ x, y }));
  landmarks[0] = { x, y: y + 0.25 };
  landmarks[4] = { x: x - ratio * 0.125, y };
  landmarks[8] = { x: x + ratio * 0.125, y };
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
