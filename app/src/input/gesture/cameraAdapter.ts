import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import type { GestureFrame } from './pinchMachine';

export type CameraStatus =
  { state: 'off' | 'requesting' | 'running' } | { state: 'unavailable'; reason: string };

interface CameraSession {
  stream?: MediaStream;
  model?: HandLandmarker;
  stopWatching?: () => void;
  lastInference: number;
  lastVideoTime: number;
}

interface CameraCallbacks {
  onStatus(status: CameraStatus): void;
  onFrame(frame: GestureFrame, inferenceMs: number): void;
}

const FRAME_INTERVAL_MS = 1000 / 30;
const ASSET_PATH = `${import.meta.env.BASE_URL}mediapipe`;

function stopTracks(stream: MediaStream): void {
  for (const track of stream.getTracks()) track.stop();
}

function cameraFailure(error: unknown): string {
  const name = typeof error === 'object' && error !== null && 'name' in error ? error.name : '';
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Camera access was denied. Check the site camera permission and try again.';
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'No compatible camera was found.';
    case 'NotReadableError':
    case 'AbortError':
      return 'The camera could not start. Check whether another app is using it.';
    default:
      return 'The camera could not start.';
  }
}

export class CameraAdapter {
  private session: CameraSession | undefined;
  private modelLoading: Promise<void> | undefined;
  private disposed = false;

  constructor(
    private readonly video: HTMLVideoElement,
    private readonly callbacks: CameraCallbacks,
  ) {}

  // Call directly from a user action. The page never requests permission on load.
  async start(): Promise<void> {
    if (this.disposed || this.session) return;
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      this.callbacks.onStatus({
        state: 'unavailable',
        reason: window.isSecureContext
          ? 'Camera access is unavailable in this browser.'
          : 'Camera access requires localhost or HTTPS.',
      });
      return;
    }

    // Each await can finish after Stop or a subsequent Start. Late resources belong to this session.
    const session: CameraSession = { lastInference: -Infinity, lastVideoTime: -1 };
    this.session = session;
    this.callbacks.onStatus({ state: 'requesting' });
    if (this.session !== session) return;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      if (this.session !== session) {
        stopTracks(stream);
        return;
      }
      session.stream = stream;
      const tracks = stream.getVideoTracks();
      const onEnded = () =>
        this.fail(session, 'The camera disconnected. Reconnect it and try again.');
      session.stopWatching = () => {
        for (const track of tracks) track.removeEventListener('ended', onEnded);
      };
      for (const track of tracks) track.addEventListener('ended', onEnded);
      if (!tracks.some((track) => track.readyState === 'live')) {
        onEnded();
        return;
      }
      this.video.srcObject = stream;
      await this.video.play();
    } catch (error) {
      this.fail(session, cameraFailure(error));
      return;
    }

    // The classic loader uses a global ModuleFactory while it initializes. A quick restart
    // can acquire video immediately, then waits for the previous model setup to finish.
    if (this.modelLoading) await this.modelLoading;
    if (this.session !== session) return;
    const loading = this.loadModel(session);
    this.modelLoading = loading;
    await loading;
    if (this.modelLoading === loading) this.modelLoading = undefined;
  }

  private async loadModel(session: CameraSession): Promise<void> {
    try {
      // The browser runner injects a classic script for the Wasm loader.
      const fileset = await FilesetResolver.forVisionTasks(`${ASSET_PATH}/wasm`);
      if (this.session !== session) return;
      const model = await HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: `${ASSET_PATH}/hand_landmarker.task`, delegate: 'CPU' },
        runningMode: 'VIDEO',
        numHands: 1,
      });
      if (this.session !== session) {
        model.close();
        return;
      }
      session.model = model;
    } catch {
      this.fail(
        session,
        'The local hand tracking model or WebAssembly could not load. Restart the dev server and try again.',
      );
      return;
    }
    this.callbacks.onStatus({ state: 'running' });
  }

  // The page owns the animation loop. detectForVideo is synchronous, so detections cannot overlap.
  sample(): void {
    const session = this.session;
    const t = performance.now();
    const videoTime = this.video.currentTime;
    if (
      !session?.model ||
      t - session.lastInference < FRAME_INTERVAL_MS ||
      this.video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA ||
      !this.video.videoHeight ||
      videoTime === session.lastVideoTime
    )
      return;

    session.lastInference = t;
    session.lastVideoTime = videoTime;
    let frame: GestureFrame;
    try {
      const [landmarks] = session.model.detectForVideo(this.video, t).landmarks;
      frame = landmarks?.length
        ? { landmarks, aspectRatio: this.video.videoWidth / this.video.videoHeight, t }
        : { none: true, t };
    } catch {
      this.fail(session, 'Hand tracking stopped. Restart the camera to retry.');
      return;
    }
    this.callbacks.onFrame(frame, performance.now() - t);
  }

  stop(): void {
    const session = this.session;
    this.session = undefined;
    if (!session) return;
    session.stopWatching?.();
    if (session.stream) stopTracks(session.stream);
    this.video.srcObject = null;
    session.model?.close();
    this.callbacks.onStatus({ state: 'off' });
  }

  dispose(): void {
    this.disposed = true;
    this.stop();
  }

  private fail(session: CameraSession, reason: string): void {
    if (this.session !== session) return;
    this.stop();
    this.callbacks.onStatus({ state: 'unavailable', reason });
  }
}
