import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CameraAdapter, toGestureFrame } from './cameraAdapter';

const vision = vi.hoisted(() => ({ resolve: vi.fn(), create: vi.fn() }));
vi.mock('@mediapipe/tasks-vision', () => ({
  FilesetResolver: { forVisionTasks: vision.resolve },
  HandLandmarker: { createFromOptions: vision.create },
}));

function resultFor(...scores: number[]) {
  const landmarks = Array.from({ length: 21 }, (_, i) => ({
    x: 0.5,
    y: i === 0 ? 0.75 : 0.5,
    z: 0,
    visibility: 1,
  }));
  return {
    landmarks: [landmarks],
    handedness: [scores.map((score) => ({ score, index: 0, categoryName: '', displayName: '' }))],
  };
}

function setup() {
  const track = Object.assign(new EventTarget(), { readyState: 'live', stop: vi.fn() });
  const secondTrack = { stop: vi.fn() };
  const stream = { getTracks: () => [track, secondTrack], getVideoTracks: () => [track] };
  const getUserMedia = vi.fn().mockResolvedValue(stream);
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
  vi.stubGlobal('isSecureContext', true);

  const video = document.createElement('video');
  vi.spyOn(video, 'play').mockResolvedValue();
  vi.spyOn(video, 'readyState', 'get').mockReturnValue(2);
  vi.spyOn(video, 'videoWidth', 'get').mockReturnValue(640);
  vi.spyOn(video, 'videoHeight', 'get').mockReturnValue(480);
  const clock = vi.spyOn(performance, 'now').mockReturnValue(0);

  const model = {
    close: vi.fn(),
    detectForVideo: vi.fn().mockReturnValue({ landmarks: [], handedness: [] }),
  };
  vision.resolve.mockResolvedValue({});
  vision.create.mockResolvedValue(model);
  const onStatus = vi.fn();
  const onFrame = vi.fn();
  const adapter = new CameraAdapter(video, { onStatus, onFrame });
  return {
    adapter,
    clock,
    getUserMedia,
    model,
    onFrame,
    onStatus,
    track,
    secondTrack,
    stream,
    video,
  };
}

beforeEach(() => vi.resetAllMocks());
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('toGestureFrame', () => {
  it('rejects a hand without a category or with a top handedness score below 0.7', () => {
    expect(toGestureFrame(resultFor(0.5, 0.69), 4 / 3, 42)).toEqual({ none: true, t: 42 });
    expect(toGestureFrame(resultFor(), 4 / 3, 42)).toEqual({ none: true, t: 42 });
  });

  it('accepts the top score at the threshold even when the categories are unsorted', () => {
    const result = resultFor(0.3, 0.7);
    expect(toGestureFrame(result, 4 / 3, 42)).toEqual({
      landmarks: result.landmarks[0],
      aspectRatio: 4 / 3,
      t: 42,
    });
  });

  it('reports a confidently classified but too-small hand as missing', () => {
    const result = resultFor(0.9);
    const wrist = result.landmarks[0]?.[0];
    if (wrist) wrist.y = 0.52;
    expect(toGestureFrame(result, 4 / 3, 42)).toEqual({ none: true, t: 42 });
  });
});

describe('CameraAdapter', () => {
  it('loads local assets on start and stops tracks, closes the model and prevents later inference', async () => {
    const { adapter, clock, getUserMedia, model, onFrame, onStatus, track, secondTrack, video } =
      setup();
    adapter.sample();
    expect(getUserMedia).not.toHaveBeenCalled();
    await adapter.start();
    expect(getUserMedia).toHaveBeenCalledWith({ video: true, audio: false });
    expect(vision.resolve).toHaveBeenCalledWith('/mediapipe/wasm', false);
    expect(vision.create).toHaveBeenCalledWith(
      {},
      {
        baseOptions: { modelAssetPath: '/mediapipe/hand_landmarker.task', delegate: 'GPU' },
        runningMode: 'VIDEO',
        numHands: 1,
        minHandDetectionConfidence: 0.7,
        minHandPresenceConfidence: 0.7,
        minTrackingConfidence: 0.7,
      },
    );
    expect(onStatus.mock.calls).toEqual([
      [{ state: 'requesting' }],
      [{ state: 'running', delegate: 'GPU' }],
    ]);
    adapter.sample();
    expect(onFrame).toHaveBeenCalledWith({ none: true, t: 0 }, 0);
    video.currentTime = 0.03;
    clock.mockReturnValue(33);
    adapter.sample();
    expect(model.detectForVideo).toHaveBeenCalledTimes(1);
    clock.mockReturnValue(34);
    const result = resultFor(0.9);
    model.detectForVideo.mockReturnValueOnce(result);
    adapter.sample();
    expect(onFrame).toHaveBeenLastCalledWith(
      { landmarks: result.landmarks[0], aspectRatio: 4 / 3, t: 34 },
      0,
    );
    expect(adapter.trackingQuality(34)).toBe(0.5);
    clock.mockReturnValue(100);
    adapter.sample();
    expect(model.detectForVideo).toHaveBeenCalledTimes(2);

    adapter.stop();
    adapter.stop();
    video.currentTime = 1;
    adapter.sample();
    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(secondTrack.stop).toHaveBeenCalledTimes(1);
    expect(model.close).toHaveBeenCalledTimes(1);
    expect(video.srcObject).toBeNull();
    expect(adapter.trackingQuality(100)).toBeUndefined();
    expect(adapter.averageTrackingQuality).toBe(0.5);
    expect(model.detectForVideo).toHaveBeenCalledTimes(2);
    expect(onStatus).toHaveBeenLastCalledWith({ state: 'off' });
  });

  it('tries GPU before falling back to CPU and reports the delegate in use', async () => {
    const { adapter, model, onStatus, track } = setup();
    vision.create.mockRejectedValueOnce(new Error('GPU unavailable'));
    await adapter.start();
    expect(vision.create.mock.calls.map(([, options]) => options.baseOptions.delegate)).toEqual([
      'GPU',
      'CPU',
    ]);
    expect(onStatus).toHaveBeenLastCalledWith({ state: 'running', delegate: 'CPU' });
    expect(track.stop).not.toHaveBeenCalled();
    adapter.stop();
    expect(model.close).toHaveBeenCalledOnce();
  });

  it('skips CPU fallback when camera stop precedes the GPU rejection', async () => {
    const { adapter, onStatus } = setup();
    let reject!: (error: Error) => void;
    vision.create.mockReturnValueOnce(
      new Promise((_resolve, rejectGpu) => {
        reject = rejectGpu;
      }),
    );
    const pending = adapter.start();
    await vi.waitFor(() => expect(vision.create).toHaveBeenCalledOnce());
    adapter.stop();
    reject(new Error('GPU unavailable'));
    await pending;
    expect(vision.create).toHaveBeenCalledOnce();
    expect(onStatus).toHaveBeenLastCalledWith({ state: 'off' });
  });

  it('stops a late permission grant without restarting the canceled session', async () => {
    const { adapter, getUserMedia, stream, track, onStatus } = setup();
    let grant!: (value: typeof stream) => void;
    getUserMedia.mockReturnValueOnce(
      new Promise<typeof stream>((resolve) => {
        grant = resolve;
      }),
    );
    const pending = adapter.start();
    await adapter.start();
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    adapter.stop();
    grant(stream);
    await pending;
    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(vision.resolve).not.toHaveBeenCalled();
    expect(onStatus).toHaveBeenLastCalledWith({ state: 'off' });
  });

  it('disposes tracks immediately and closes a model that finishes loading later', async () => {
    const { adapter, model, track, getUserMedia, onFrame, onStatus } = setup();
    let ready!: (value: typeof model) => void;
    vision.create.mockReturnValueOnce(
      new Promise<typeof model>((resolve) => {
        ready = resolve;
      }),
    );
    const pending = adapter.start();
    await vi.waitFor(() => expect(vision.create).toHaveBeenCalled());
    adapter.dispose();
    expect(track.stop).toHaveBeenCalledTimes(1);
    ready(model);
    await pending;
    await adapter.start();
    adapter.sample();
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(model.close).toHaveBeenCalledTimes(1);
    expect(onFrame).not.toHaveBeenCalled();
    expect(onStatus).toHaveBeenLastCalledWith({ state: 'off' });
  });

  it('waits for a stopped model setup before starting another', async () => {
    const { adapter, model, getUserMedia, video, onStatus } = setup();
    const stoppedModel = { close: vi.fn() };
    let ready!: (value: typeof stoppedModel) => void;
    vision.create.mockReturnValueOnce(
      new Promise<typeof stoppedModel>((resolve) => {
        ready = resolve;
      }),
    );
    const pending = adapter.start();
    await vi.waitFor(() => expect(vision.create).toHaveBeenCalledOnce());
    adapter.stop();
    const restart = adapter.start();
    await vi.waitFor(() => expect(video.play).toHaveBeenCalledTimes(2));
    expect(getUserMedia).toHaveBeenCalledTimes(2);
    expect(vision.create).toHaveBeenCalledOnce();
    ready(stoppedModel);
    await Promise.all([pending, restart]);
    expect(stoppedModel.close).toHaveBeenCalledOnce();
    expect(model.close).not.toHaveBeenCalled();
    expect(vision.create).toHaveBeenCalledTimes(2);
    expect(onStatus).toHaveBeenLastCalledWith({ state: 'running', delegate: 'GPU' });
    adapter.dispose();
  });

  it.each([
    ['NotAllowedError', /denied/],
    ['NotFoundError', /No compatible camera/],
  ])('reports %s with a readable message', async (name, message) => {
    const { adapter, getUserMedia, onStatus } = setup();
    getUserMedia.mockRejectedValueOnce(new DOMException('', name));
    await adapter.start();
    expect(onStatus).toHaveBeenLastCalledWith({
      state: 'unavailable',
      reason: expect.stringMatching(message),
    });
    expect(vision.create).not.toHaveBeenCalled();
  });

  it('requires a secure context and releases the camera if model loading fails', async () => {
    const { adapter, getUserMedia, onStatus, track } = setup();
    vi.stubGlobal('isSecureContext', false);
    await adapter.start();
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(onStatus).toHaveBeenLastCalledWith({
      state: 'unavailable',
      reason: expect.stringContaining('localhost'),
    });

    vi.stubGlobal('isSecureContext', true);
    vision.create.mockRejectedValue(new Error('load failed'));
    await adapter.start();
    expect(vision.create).toHaveBeenCalledTimes(2);
    expect(onStatus).toHaveBeenLastCalledWith({
      state: 'unavailable',
      reason: expect.stringContaining('model'),
    });
    expect(track.stop).toHaveBeenCalledOnce();
  });

  it('cleans up on disconnect and allows another start', async () => {
    const { adapter, model, onStatus, track, getUserMedia } = setup();
    await adapter.start();
    track.dispatchEvent(new Event('ended'));
    expect(model.close).toHaveBeenCalledOnce();
    expect(onStatus).toHaveBeenLastCalledWith({
      state: 'unavailable',
      reason: expect.stringContaining('disconnected'),
    });
    await adapter.start();
    adapter.dispose();
    expect(getUserMedia).toHaveBeenCalledTimes(2);
    expect(model.close).toHaveBeenCalledTimes(2);
    expect(track.stop).toHaveBeenCalledTimes(2);
  });
});
