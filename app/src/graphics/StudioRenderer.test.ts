import { Mesh, PerspectiveCamera, RingGeometry, Scene, SpotLight, WebGLRenderTarget } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHALLENGE_SETUPS } from '../domain/challenges';
import { INITIAL_STUDIO_STATE } from '../domain/defaults';
import { StudioRenderer } from './StudioRenderer';

const webgl = vi.hoisted(() => ({
  render: vi.fn<(scene: Scene, camera: PerspectiveCamera) => void>(),
  dispose: vi.fn(),
  setPixelRatio: vi.fn(),
  setSize: vi.fn(),
  shadowMap: { enabled: false, type: 0 },
}));

vi.mock('three', async (importOriginal) => ({
  ...(await importOriginal<typeof import('three')>()),
  WebGLRenderer: class {
    constructor() {
      Object.assign(this, webgl);
    }
  },
}));

describe('StudioRenderer', () => {
  const callbacks = { onPick: vi.fn(), onSweepTick: vi.fn(), onError: vi.fn() };
  const resize = { observe: vi.fn(), disconnect: vi.fn() };
  const frames = new Map<number, FrameRequestCallback>();
  const cancelFrame = vi.fn((id: number) => frames.delete(id));
  let canvas: HTMLCanvasElement;
  let renderer: StudioRenderer | undefined;

  beforeEach(() => {
    let nextFrame = 1;
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      const id = nextFrame++;
      frames.set(id, callback);
      return id;
    });
    vi.stubGlobal('cancelAnimationFrame', cancelFrame);
    vi.stubGlobal('devicePixelRatio', 3);
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe = resize.observe;
        disconnect = resize.disconnect;
      },
    );
    canvas = document.createElement('canvas');
    Object.assign(canvas, { setPointerCapture: vi.fn(), releasePointerCapture: vi.fn() });
    Object.defineProperties(canvas, { clientWidth: { value: 800 }, clientHeight: { value: 450 } });
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 20, 800, 450));
    vi.spyOn(canvas, 'getContext').mockReturnValue({} as WebGL2RenderingContext);
    document.body.append(canvas);
  });

  afterEach(() => {
    renderer?.dispose();
    renderer = undefined;
    canvas.remove();
    frames.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  function start(state = INITIAL_STUDIO_STATE) {
    renderer = new StudioRenderer(canvas, callbacks);
    renderer.update(state);
    return renderer;
  }

  function draw(now = 0) {
    expect(frames.size).toBe(1);
    const next = frames.entries().next();
    if (next.done) throw new Error('No scheduled frame');
    const [id, callback] = next.value;
    frames.delete(id);
    callback(now);
    const rendered = webgl.render.mock.lastCall;
    if (!rendered) throw new Error('Expected a rendered scene');
    return rendered;
  }

  function getLight(scene: Scene) {
    const light = scene.children.find((child) => child instanceof SpotLight);
    if (!light) throw new Error('Expected a spotlight');
    return light;
  }

  function pointer(type: string, x: number, y: number) {
    canvas.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        isPrimary: true,
        pointerId: 1,
        pointerType: 'mouse',
        clientX: x,
        clientY: y,
      }),
    );
  }

  it('uses the domain orbit position for the spotlight and marker and configures shadows', () => {
    start({
      ...INITIAL_STUDIO_STATE,
      light: { type: 'spot', azimuthDeg: 90, elevationDeg: 30, intensity: 1.5 },
    });
    const [scene, camera] = draw();
    const light = getLight(scene);
    expect(light.position.x).toBeCloseTo(3 * Math.sqrt(3));
    expect(light.position.y).toBeCloseTo(3);
    expect(light.position.z).toBeCloseTo(0);
    expect(light.target.position.toArray()).toEqual([0, 0, 0]);
    expect(light.intensity).toBe(1.5);
    expect(scene.getObjectByName('lightMarker')?.position.toArray()).toEqual(
      light.position.toArray(),
    );
    expect(webgl.shadowMap.enabled).toBe(true);
    expect(light.castShadow).toBe(true);
    expect(light.shadow.mapSize.toArray()).toEqual([1024, 1024]);
    expect(scene.getObjectByName('sphere')?.castShadow).toBe(true);
    expect(scene.children.filter((child) => child.receiveShadow)).toHaveLength(2);
    expect(resize.observe).toHaveBeenCalledWith(canvas);
    expect(webgl.setPixelRatio).toHaveBeenCalledWith(2);
    expect(webgl.setSize).toHaveBeenCalledWith(800, 450, false);
    expect(camera.aspect).toBeCloseTo(800 / 450);
  });

  it('applies only changed scene values, including the selected outline', () => {
    const selected = { ...INITIAL_STUDIO_STATE, selectedObjectId: 'cube' } as const;
    const studio = start(selected);
    const [scene] = draw();
    const light = getLight(scene);
    const position = vi.spyOn(light.position, 'set');
    const marker = scene.getObjectByName('lightMarker');
    expect(marker).toBeDefined();
    const copy = marker && vi.spyOn(marker.position, 'copy');
    const cubeOutline = scene.getObjectByName('cube')?.children[0];
    const sphereOutline = scene.getObjectByName('sphere')?.children[0];
    expect(cubeOutline?.visible).toBe(true);
    expect(sphereOutline?.visible).toBe(false);
    light.shadow.needsUpdate = false;

    studio.update(selected);
    studio.update({ ...selected, light: { ...selected.light } });
    expect(position).not.toHaveBeenCalled();
    expect(copy).not.toHaveBeenCalled();
    expect(light.shadow.needsUpdate).toBe(false);
    expect(cubeOutline?.visible).toBe(true);

    studio.update({ ...selected, selectedObjectId: 'sphere' });
    expect(cubeOutline?.visible).toBe(false);
    expect(sphereOutline?.visible).toBe(true);
    expect(position).not.toHaveBeenCalled();
  });

  it('raycasts on a click, reports a miss, and ignores drags including a drag that returns', () => {
    start();
    pointer('pointerdown', 410, 245);
    expect(callbacks.onPick).not.toHaveBeenCalled();
    pointer('pointerup', 414, 245);
    expect(callbacks.onPick).toHaveBeenLastCalledWith('cube');
    pointer('pointerdown', 20, 30);
    pointer('pointerup', 20, 30);
    expect(callbacks.onPick).toHaveBeenLastCalledWith(null);
    pointer('pointerdown', 410, 245);
    pointer('pointerup', 415, 245);
    pointer('pointerdown', 410, 245);
    pointer('pointermove', 425, 245);
    pointer('pointerup', 410, 245);
    expect(callbacks.onPick).toHaveBeenCalledTimes(2);
  });

  it('shows the ground ring only for Shadow target and disposes its resources', () => {
    const studio = start();
    const [scene] = draw();
    const ring = scene.getObjectByName('shadowTargetRing');
    if (!(ring instanceof Mesh) || !(ring.geometry instanceof RingGeometry)) {
      throw new Error('Expected a ground ring');
    }
    const { x, z, radius } = CHALLENGE_SETUPS.shadowTarget.target;
    expect(ring.position).toMatchObject({ x, z });
    expect(ring.geometry.parameters.outerRadius).toBe(radius);
    expect(ring.visible).toBe(false);

    const challenge = { ...INITIAL_STUDIO_STATE, mode: 'challenge' } as const;
    studio.update({ ...challenge, challengeId: 'shadowTarget' });
    expect(ring.visible).toBe(true);
    studio.update({ ...challenge, challengeId: 'matchLight' });
    expect(ring.visible).toBe(false);
    studio.update({ ...challenge, challengeId: 'shadowTarget' });
    studio.update(INITIAL_STUDIO_STATE);
    expect(ring.visible).toBe(false);

    const disposeGeometry = vi.spyOn(ring.geometry, 'dispose');
    const disposeMaterial = vi.spyOn(ring.material, 'dispose');
    studio.dispose();
    expect(disposeGeometry).toHaveBeenCalledOnce();
    expect(disposeMaterial).toHaveBeenCalledOnce();
  });

  it('bounds the camera above the ground and restores its saved pose when the token changes', () => {
    const reset = vi.spyOn(OrbitControls.prototype, 'reset');
    const studio = start();
    const [, camera] = draw();
    const initialPosition = camera.position.clone();
    const initialOrientation = camera.quaternion.clone();
    expect(initialPosition.x).toBeCloseTo(0);
    expect(initialPosition.y).toBeCloseTo(4);
    expect(initialPosition.z).toBeCloseTo(9);
    pointer('pointerdown', 410, 245);
    pointer('pointermove', 445, -200);
    pointer('pointerup', 445, -200);
    expect(camera.position.distanceTo(initialPosition)).toBeGreaterThan(1);
    expect(camera.position.y).toBeCloseTo(0.5);
    studio.update({ ...INITIAL_STUDIO_STATE, selectedObjectId: 'cube' });
    expect(reset).not.toHaveBeenCalled();

    const updated = { ...INITIAL_STUDIO_STATE, viewResetToken: 1 };
    studio.update(updated);
    studio.update({ ...updated });
    expect(reset).toHaveBeenCalledTimes(1);
    expect(reset.mock.instances[0]).toMatchObject({ target: { x: 0, y: 0.5, z: 0 } });
    expect(camera.position.distanceTo(initialPosition)).toBeCloseTo(0);
    expect(camera.quaternion.angleTo(initialOrientation)).toBeCloseTo(0);
  });

  it('draws sweep angles each frame and publishes them at about 10 Hz', () => {
    const sweep = { playing: true, startedAt: 1000, startAzimuthDeg: 357 };
    const state = { ...INITIAL_STUDIO_STATE, sweep };
    const studio = start(state);
    const [scene] = draw(1000);
    const light = getLight(scene);
    const firstX = light.position.x;
    expect(callbacks.onSweepTick).toHaveBeenCalledExactlyOnceWith(357);

    draw(1050);
    expect(light.position.x).toBeGreaterThan(firstX);
    expect(callbacks.onSweepTick).toHaveBeenCalledTimes(1);
    const betweenTicks = light.position.x;
    studio.update({ ...state, light: { ...state.light, azimuthDeg: 357, intensity: 0.5 } });
    expect(light.position.x).toBe(betweenTicks);
    expect(light.intensity).toBe(0.5);

    draw(1100);
    expect(callbacks.onSweepTick).toHaveBeenLastCalledWith(0);
    expect(light.position.x).toBeCloseTo(0);
    studio.update(INITIAL_STUDIO_STATE);
    draw(1250);
    expect(callbacks.onSweepTick).toHaveBeenCalledTimes(2);
    expect(light.position.x).toBeCloseTo(3);
  });

  it('disposes the renderer, scene resources and subscriptions once and stops handling input', () => {
    const disposeControls = vi.spyOn(OrbitControls.prototype, 'dispose');
    const listeners = vi.spyOn(canvas, 'addEventListener');
    const studio = start();
    const [scene] = draw();
    const sphere = scene.getObjectByName('sphere');
    if (!(sphere instanceof Mesh)) throw new Error('Expected sphere mesh');
    const disposeGeometry = vi.spyOn(sphere.geometry, 'dispose');
    const disposeMaterial = vi.spyOn(sphere.material, 'dispose');
    const target = new WebGLRenderTarget(1024, 1024);
    getLight(scene).shadow.map = target;
    const disposeTarget = vi.spyOn(target, 'dispose');
    const pendingFrame = frames.keys().next().value;

    studio.dispose();
    studio.dispose();
    expect(cancelFrame).toHaveBeenCalledExactlyOnceWith(pendingFrame);
    expect(frames.size).toBe(0);
    expect(resize.disconnect).toHaveBeenCalledTimes(1);
    expect(disposeControls).toHaveBeenCalledTimes(1);
    expect(disposeGeometry).toHaveBeenCalledTimes(1);
    expect(disposeMaterial).toHaveBeenCalledTimes(1);
    expect(disposeTarget).toHaveBeenCalledTimes(1);
    expect(webgl.dispose).toHaveBeenCalledTimes(1);
    const ownListeners = listeners.mock.calls.flatMap(([, , options]) =>
      typeof options === 'object' && options.signal ? [options.signal] : [],
    );
    expect(ownListeners).toHaveLength(6);
    expect(ownListeners.every((signal) => signal.aborted)).toBe(true);
    pointer('pointerdown', 410, 245);
    pointer('pointerup', 410, 245);
    canvas.dispatchEvent(new Event('webglcontextlost'));
    expect(callbacks.onPick).not.toHaveBeenCalled();
    expect(callbacks.onError).not.toHaveBeenCalled();
  });

  it('reports WebGL2 unavailability without scheduling a frame', () => {
    vi.mocked(canvas.getContext).mockReturnValue(null);
    start();
    expect(callbacks.onError).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ code: 'webgl2-unavailable' }),
    );
    expect(resize.observe).not.toHaveBeenCalled();
    expect(frames.size).toBe(0);
  });

  it('stops and reports an error when the WebGL context is lost', () => {
    start();
    canvas.dispatchEvent(new Event('webglcontextlost'));
    canvas.dispatchEvent(new Event('webglcontextlost'));
    expect(callbacks.onError).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ code: 'context-lost' }),
    );
    expect(frames.size).toBe(0);
    expect(resize.disconnect).toHaveBeenCalledTimes(1);
    expect(webgl.dispose).toHaveBeenCalledTimes(1);
  });
});
