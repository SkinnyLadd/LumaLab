import {
  BackSide,
  DirectionalLight,
  Line,
  LineDashedMaterial,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PointLight,
  RingGeometry,
  Scene,
  ShaderMaterial,
  SpotLight,
  Vector3,
  WebGLCubeRenderTarget,
  WebGLRenderTarget,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHALLENGE_SETUPS, displayedState } from '../domain/challenges';
import { INITIAL_STUDIO_STATE } from '../domain/defaults';
import { lightPosition, shadowPoint } from '../domain/geometry';
import { reduce } from '../domain/reducer';
import { PLATFORM, SCENE_OBJECTS } from '../domain/scene';
import type { ChallengeId, StudioState, SurfaceState } from '../domain/state';
import { StudioRenderer } from './StudioRenderer';
import { lightUniformValues } from './shading/lightParameters';
import { materialParameters } from './shading/materialParameters';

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
  let onResize: () => void;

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
        constructor(callback: () => void) {
          onResize = callback;
        }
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

  function getMesh(scene: Scene, name: string) {
    const mesh = scene.getObjectByName(name);
    if (!(mesh instanceof Mesh)) throw new Error(`Expected mesh ${name}`);
    return mesh;
  }

  function cueState(challengeId: ChallengeId) {
    const state = reduce(
      INITIAL_STUDIO_STATE,
      { type: 'setMode', mode: 'challenge', challengeId },
      0,
    );
    return reduce(reduce(state, { type: 'checkChallenge' }, 1), { type: 'checkChallenge' }, 2);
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
    expect(light.intensity).toBe(
      lightUniformValues({ ...INITIAL_STUDIO_STATE.light, intensity: 1.5 }).intensity,
    );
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

  it('applies all models and finishes to one object and keeps materials until their type changes', () => {
    const studio = start();
    const [scene] = draw();
    const sphere = getMesh(scene, 'sphere');
    const cube = getMesh(scene, 'cube');
    const torus = getMesh(scene, 'torusKnot');
    const initialCube = cube.material;
    const initialTorus = torus.material;
    const custom = sphere.material;
    if (!(custom instanceof ShaderMaterial)) throw new Error('Expected a GLSL material');
    const disposeCustom = vi.spyOn(custom, 'dispose');
    let state = INITIAL_STUDIO_STATE;
    function setSurface(surface: SurfaceState) {
      state = { ...state, surfaces: { ...state.surfaces, sphere: surface } };
      studio.update(state);
      expect(sphere.castShadow).toBe(true);
      expect(cube.material).toBe(initialCube);
      expect(torus.material).toBe(initialTorus);
    }

    for (const shading of ['flat', 'gouraud', 'phong'] as const) {
      for (const finish of ['matte', 'glossy'] as const) {
        const surface = { shading, finish };
        setSurface(surface);
        const { model, shininess, specular } = materialParameters(surface);
        expect(sphere.material).toBe(custom);
        expect(sphere.receiveShadow).toBe(false);
        expect(custom.uniforms.uShadingModel?.value).toBe(model);
        expect(custom.uniforms.uShininess?.value).toBe(shininess);
        expect(custom.uniforms.uSpecular?.value).toBe(specular);
      }
    }
    expect(disposeCustom).not.toHaveBeenCalled();

    setSurface({ shading: 'pbr', finish: 'matte' });
    expect(disposeCustom).toHaveBeenCalledTimes(1);
    const pbr = sphere.material;
    if (!(pbr instanceof MeshStandardMaterial)) throw new Error('Expected a PBR material');
    const disposePbr = vi.spyOn(pbr, 'dispose');
    expect(sphere.receiveShadow).toBe(true);
    expect(pbr.roughness).toBe(0.9);
    setSurface({ shading: 'pbr', finish: 'glossy' });
    expect(sphere.material).toBe(pbr);
    expect(pbr.roughness).toBe(0.2);

    state = { ...state, selectedObjectId: 'sphere', light: { ...state.light, intensity: 0.25 } };
    studio.update(state);
    expect(sphere.material).toBe(pbr);
    expect(disposePbr).not.toHaveBeenCalled();
    setSurface({ shading: 'phong', finish: 'matte' });
    expect(disposePbr).toHaveBeenCalledTimes(1);
    expect(sphere.material).toBeInstanceOf(ShaderMaterial);
    expect(sphere.material).not.toBe(custom);

    const remainingMaterials = new Set([sphere.material, cube.material, torus.material]);
    const disposeRemaining = [...remainingMaterials].map((material) =>
      vi.spyOn(material, 'dispose'),
    );
    expect(disposeRemaining).toHaveLength(3);
    studio.dispose();
    for (const dispose of disposeRemaining) expect(dispose).toHaveBeenCalledTimes(1);
    expect(disposeCustom).toHaveBeenCalledTimes(1);
    expect(disposePbr).toHaveBeenCalledTimes(1);
  });

  it('redraws when the stationary lamp is gripped or released, retaining light and arrow properties', () => {
    const studio = start();
    const [scene] = draw();
    const marker = scene.getObjectByName('lightMarker');
    if (!marker) throw new Error('Expected the light marker');
    const light = getLight(scene);
    const position = light.position.clone();
    const intensity = light.intensity;
    const arrowVisibility = marker.children[0]?.visible;
    expect(marker.scale.toArray()).toEqual([1, 1, 1]);
    studio.update({ ...INITIAL_STUDIO_STATE, gesture: 'ready' });
    expect(frames.size).toBe(0);
    studio.update({ ...INITIAL_STUDIO_STATE, gesture: 'engaged' });
    draw(16);
    expect(marker.scale.x).toBeGreaterThan(1);
    expect(light.position).toEqual(position);
    expect(light.intensity).toBe(intensity);
    expect(marker.children[0]?.visible).toBe(arrowVisibility);
    studio.update({ ...INITIAL_STUDIO_STATE, gesture: 'lost' });
    draw(32);
    expect(marker.scale.toArray()).toEqual([1, 1, 1]);
    expect(frames.size).toBe(0);
  });

  it('switches light classes at the same orbit position and disposes the old shadow maps and targets', () => {
    const studio = start();
    const [scene] = draw();
    const marker = getMesh(scene, 'lightMarker');
    const material = getMesh(scene, 'sphere').material;
    if (!(material instanceof ShaderMaterial)) throw new Error('Expected a GLSL material');
    const spot = getLight(scene);
    const spotMap = new WebGLRenderTarget(1024, 1024);
    spot.shadow.map = spotMap;
    const disposeSpotMap = vi.spyOn(spotMap, 'dispose');
    const disposeSpot = vi.spyOn(spot, 'dispose');
    const position = lightPosition(INITIAL_STUDIO_STATE.light);
    expect(material.uniforms.uMainLight?.value.coneCos).toBeCloseTo(Math.cos(spot.angle));
    expect(material.uniforms.uMainLight?.value.penumbraCos).toBeCloseTo(
      Math.cos(spot.angle * (1 - spot.penumbra)),
    );

    const state: StudioState = {
      ...INITIAL_STUDIO_STATE,
      light: { ...INITIAL_STUDIO_STATE.light, type: 'point' },
    };
    studio.update(state);
    const point = scene.children.find((child) => child instanceof PointLight);
    if (!point) throw new Error('Expected a point light');
    expect(point.position).toMatchObject(position);
    expect(point.intensity).toBe(lightUniformValues(state.light).intensity);
    expect(point.shadow.mapSize.toArray()).toEqual([512, 512]);
    expect(point.shadow.camera.fov).toBe(90);
    expect(point.shadow.needsUpdate).toBe(true);
    expect(marker.position).toMatchObject(position);
    expect(marker.children[0]?.visible).toBe(false);
    expect(spot.parent).toBeNull();
    expect(spot.target.parent).toBeNull();
    expect(disposeSpot).toHaveBeenCalledTimes(1);
    expect(disposeSpotMap).toHaveBeenCalledTimes(1);
    expect(material.uniforms.uMainLight?.value.type).toBe(1);
    expect(material.uniforms.uMainLight?.value.intensity).toBe(point.intensity);

    point.shadow.needsUpdate = false;
    studio.update({ ...state, light: { ...state.light } });
    expect(point.parent).toBe(scene);
    expect(point.shadow.needsUpdate).toBe(false);
    const pointMap = new WebGLCubeRenderTarget(512);
    point.shadow.map = pointMap;
    const disposePointMap = vi.spyOn(pointMap, 'dispose');
    const disposePoint = vi.spyOn(point, 'dispose');

    studio.update({ ...state, light: { ...state.light, type: 'directional' } });
    const directional = scene.children.find((child) => child instanceof DirectionalLight);
    if (!directional) throw new Error('Expected a directional light');
    expect(directional.position).toMatchObject(position);
    expect(directional.target.position.toArray()).toEqual([0, 0, 0]);
    expect(directional.target.parent).toBe(scene);
    expect(directional.shadow.camera.right).toBeGreaterThan(PLATFORM.radius);
    expect(directional.shadow.camera.far).toBeGreaterThan(10);
    expect(directional.shadow.needsUpdate).toBe(true);
    expect(marker.children[0]?.visible).toBe(true);
    expect(
      new Vector3(0, 1, 0)
        .applyQuaternion(marker.quaternion)
        .dot(directional.position.clone().normalize().negate()),
    ).toBeCloseTo(1);
    expect(point.parent).toBeNull();
    expect(disposePoint).toHaveBeenCalledTimes(1);
    expect(disposePointMap).toHaveBeenCalledTimes(1);
    expect(getMesh(scene, 'sphere').material).toBe(material);
    expect(material.uniforms.uMainLight?.value.type).toBe(2);
    expect(material.uniforms.uMainLight?.value.position).toMatchObject(position);
    expect(material.uniforms.uMainLight?.value.intensity).toBe(directional.intensity);

    const disposeDirectional = vi.spyOn(directional, 'dispose');
    studio.dispose();
    expect(disposeDirectional).toHaveBeenCalledTimes(1);
    expect(disposeSpot).toHaveBeenCalledTimes(1);
    expect(disposePoint).toHaveBeenCalledTimes(1);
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
    expect(ring.material).toBeInstanceOf(MeshBasicMaterial);
    expect(ring.material.color.getHex()).toBe(0xffc56b);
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

  it('draws and moves the shadow guide on demand and uses parallel rays for Sun', () => {
    const studio = start(cueState('shadowTarget'));
    const [scene] = draw();
    const ray = scene.getObjectByName('cueShadowRay');
    if (!(ray instanceof Line) || !(ray.material instanceof LineDashedMaterial)) {
      throw new Error('Expected a dashed shadow ray');
    }
    expect(ray.material.color.getHex()).toBe(0x7cc4ff);
    const dot = getMesh(scene, 'cueShadowHit');
    const halo = getMesh(scene, 'cueTargetHalo');
    const { x, z } = CHALLENGE_SETUPS.shadowTarget.target;
    expect(halo.position).toMatchObject({ x, z });
    expect(ray.parent?.visible).toBe(true);
    expect(dot.visible).toBe(true);
    const vertices = ray.geometry.getAttribute('position');
    const distances = ray.geometry.getAttribute('lineDistance');
    const centre = SCENE_OBJECTS.sphere.centre;

    function assertRay(state: StudioState) {
      const lamp = lightPosition(state.light);
      const target = shadowPoint(state.light, centre);
      if (!target) throw new Error('Expected the shadow to hit the ground');
      const start = new Vector3().fromBufferAttribute(vertices, 0);
      const end = new Vector3().fromBufferAttribute(vertices, 1);
      const expectedStart = new Vector3(lamp.x, lamp.y, lamp.z);
      if (state.light.type === 'directional') expectedStart.add(centre);
      expect(start.distanceTo(expectedStart)).toBeCloseTo(0);
      expect(end.distanceTo(new Vector3(target.x, PLATFORM.y, target.z))).toBeCloseTo(0);
      expect(dot.position).toMatchObject(target);
      expect(distances.getX(1)).toBeCloseTo(start.distanceTo(end));
    }

    const initial = cueState('shadowTarget');
    assertRay(initial);
    expect(frames.size).toBe(0);
    const moved = reduce(
      initial,
      { type: 'setLightDirection', azimuthDeg: 100, elevationDeg: 50, source: 'ui' },
      3,
    );
    studio.update(moved);
    draw();
    assertRay(moved);
    const sun = reduce(moved, { type: 'setLightType', lightType: 'directional' }, 4);
    studio.update(sun);
    draw();
    assertRay(sun);
    studio.update({ ...sun, tutor: { ...sun.tutor } });
    expect(frames.size).toBe(0);
    studio.update(reduce(sun, { type: 'resetChallenge' }, 5));
    draw();
    expect(ray.parent?.visible).toBe(false);
    expect(frames.size).toBe(0);
  });

  it('uses real state for cue visibility, draws the ghost and outline, and disposes guidance', () => {
    const current = cueState('matchLight');
    let currentState = current;
    const studio = new StudioRenderer(canvas, {
      ...callbacks,
      getCurrentState: () => currentState,
    });
    renderer = studio;
    studio.update(current);
    const [scene] = draw();
    const ghost = getMesh(scene, 'cueGhostLamp');
    const outline = getMesh(scene, 'cueSphereOutline');
    const beam = scene.getObjectByName('cueReferenceBeam');
    const ray = scene.getObjectByName('cueShadowRay');
    if (!(beam instanceof Line) || !(ray instanceof Line))
      throw new Error('Expected guidance lines');
    expect(ghost.parent?.visible).toBe(true);
    expect(ghost.material.transparent).toBe(true);
    expect(ghost.position).toMatchObject(
      lightPosition(CHALLENGE_SETUPS.matchLight.reference.light),
    );
    const vertices = beam.geometry.getAttribute('position');
    expect(new Vector3().fromBufferAttribute(vertices, 0).distanceTo(ghost.position)).toBeCloseTo(
      0,
    );
    expect(new Vector3().fromBufferAttribute(vertices, 1).length()).toBe(0);
    expect(outline.visible).toBe(false);

    const preview = reduce(current, { type: 'setReferencePreview', on: true }, 3);
    currentState = preview;
    studio.update(displayedState(preview));
    draw();
    expect(ghost.parent?.visible).toBe(false);
    currentState = current;
    studio.update(current);
    draw();
    expect(ghost.parent?.visible).toBe(true);
    // A change in only the real snapshot still schedules a cue redraw.
    currentState = preview;
    studio.update(current);
    draw();
    expect(ghost.parent?.visible).toBe(false);

    currentState = cueState('reproduceSurface');
    studio.update(currentState);
    draw();
    const sphere = getMesh(scene, 'sphere');
    expect(outline.visible).toBe(true);
    expect(outline.parent).toBe(sphere);
    expect(outline.geometry).toBe(sphere.geometry);
    expect(outline.material.side).toBe(BackSide);

    const resources = [
      ray,
      beam,
      ghost,
      outline,
      getMesh(scene, 'cueTargetHalo'),
      getMesh(scene, 'cueShadowHit'),
    ];
    const disposals = resources.flatMap(({ geometry, material }) => [
      vi.spyOn(geometry, 'dispose'),
      vi.spyOn(material, 'dispose'),
    ]);
    studio.dispose();
    for (const dispose of disposals) expect(dispose).toHaveBeenCalledTimes(1);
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

  it('orbits on both axes and reverses a zoom step', () => {
    const studio = start();
    const [, camera] = draw();
    const initial = camera.position.clone();
    studio.rotateView(0.25, 0.1);
    expect(camera.position.y).not.toBeCloseTo(initial.y);
    expect(camera.position.x).not.toBeCloseTo(initial.x);
    expect(camera.position.distanceTo(initial)).toBeGreaterThan(1);
    const beforeZoom = camera.position.distanceTo(new Vector3(0, 0.5, 0));
    studio.zoomView('in');
    expect(camera.position.distanceTo(new Vector3(0, 0.5, 0))).toBeLessThan(beforeZoom);
    studio.zoomView('out');
    expect(camera.position.distanceTo(new Vector3(0, 0.5, 0))).toBeCloseTo(beforeZoom);
    studio.rotateView(-0.25, -0.1);
    expect(camera.position.distanceTo(initial)).toBeCloseTo(0);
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
    expect(light.intensity).toBe(lightUniformValues({ ...state.light, intensity: 0.5 }).intensity);

    draw(1100);
    expect(callbacks.onSweepTick).toHaveBeenLastCalledWith(0);
    expect(light.position.x).toBeCloseTo(0);
    studio.update(INITIAL_STUDIO_STATE);
    draw(1250);
    expect(callbacks.onSweepTick).toHaveBeenCalledTimes(2);
    expect(light.position.x).toBeCloseTo(3);
  });

  it('coalesces visible edits, redraws for orbit and resize, and idles between changes', () => {
    const studio = start();
    draw();
    expect(frames.size).toBe(0);
    studio.update({
      ...INITIAL_STUDIO_STATE,
      tutor: { ...INITIAL_STUDIO_STATE.tutor, solved: true },
    });
    expect(frames.size).toBe(0);
    studio.update({ ...INITIAL_STUDIO_STATE, selectedObjectId: 'cube' });
    studio.update({ ...INITIAL_STUDIO_STATE, selectedObjectId: 'sphere' });
    draw();
    expect(frames.size).toBe(0);

    pointer('pointerdown', 410, 245);
    pointer('pointermove', 445, 220);
    pointer('pointerup', 445, 220);
    draw();
    expect(frames.size).toBe(0);

    onResize();
    draw();
    expect(frames.size).toBe(0);
  });

  it('disposes the renderer, scene resources and subscriptions once and stops handling input', () => {
    const disposeControls = vi.spyOn(OrbitControls.prototype, 'dispose');
    const listeners = vi.spyOn(canvas, 'addEventListener');
    const studio = start();
    const [scene] = draw();
    studio.update({ ...INITIAL_STUDIO_STATE, selectedObjectId: 'cube' });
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
