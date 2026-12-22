import {
  Light,
  Line,
  Mesh,
  PCFShadowMap,
  PerspectiveCamera,
  Raycaster,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { BufferGeometry, Material } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { INITIAL_STUDIO_STATE } from '../domain/defaults';
import { normaliseAzimuth } from '../domain/geometry';
import { DEFAULT_CAMERA, SCENE_OBJECTS, SWEEP_DEG_PER_SEC } from '../domain/scene';
import type { LightState, ObjectId, StudioState } from '../domain/state';
import { cueFor } from '../tutor/cues';
import { createGroundTarget } from './createGroundTarget';
import { createGuidance } from './createGuidance';
import { createStudioScene } from './createStudioScene';
import { lightUniformValues } from './shading/lightParameters';
import { replaceMainLight } from './shading/mainLight';
import { applySurface } from './shading/surfaceMaterial';

export interface RendererError {
  code: 'webgl2-unavailable' | 'context-lost';
  message: string;
}

interface RendererOptions {
  getCurrentState?(): StudioState;
  onYaw?(degrees: number): void;
  onPick(id: ObjectId | null): void;
  onSweepTick(azimuthDeg: number): void;
  onError(error: RendererError): void;
  onFrameRate?(fps: number | null): void;
}

type ActiveStudio = ReturnType<typeof createStudioScene> & {
  groundTarget: ReturnType<typeof createGroundTarget>;
  guidance: ReturnType<typeof createGuidance>;
  renderer: WebGLRenderer;
  camera: PerspectiveCamera;
  controls: OrbitControls;
  observer: ResizeObserver;
  listeners: AbortController;
};

const PICK_DISTANCE_PX = 4;
const SWEEP_TICK_MS = 100;
const MARKER_AXIS = new Vector3(0, 1, 0);

export class StudioRenderer {
  private studio: ActiveStudio | undefined;
  private state: StudioState | undefined;
  private frame: number | undefined;
  private frameSample: { startedAt: number; frames: number } | undefined;
  private lastSweepTick = -Infinity;
  private displayedLight: LightState | undefined;
  private press: { id: number; x: number; y: number } | undefined;
  private readonly raycaster = new Raycaster();
  private readonly pointer = new Vector2();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly options: RendererOptions,
  ) {
    let renderer: WebGLRenderer;
    try {
      const context = canvas.getContext('webgl2', { antialias: true });
      if (!context) throw new Error('WebGL2 context unavailable');
      renderer = new WebGLRenderer({ canvas, context });
    } catch {
      options.onError({
        code: 'webgl2-unavailable',
        message: 'LumaLab needs WebGL2 to display the studio. Try a browser with WebGL2 enabled.',
      });
      return;
    }

    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;

    const camera = new PerspectiveCamera(55, 1, 0.1, 80);
    const { position, target } = DEFAULT_CAMERA;
    camera.position.set(position.x, position.y, position.z);
    const controls = new OrbitControls(camera, canvas);
    controls.minDistance = 3;
    controls.maxDistance = 18;
    controls.maxPolarAngle = Math.PI / 2;
    // Keep the orbit centred above the ground, including when zooming.
    controls.enablePan = false;
    controls.target.set(target.x, target.y, target.z);
    controls.update();
    controls.saveState();

    const observer = new ResizeObserver(this.resize);
    const listeners = new AbortController();
    const sceneParts = createStudioScene();
    const groundTarget = createGroundTarget();
    const guidance = createGuidance(sceneParts.objects.sphere.mesh);
    sceneParts.scene.add(groundTarget, guidance.group);
    this.studio = {
      ...sceneParts,
      groundTarget,
      guidance,
      renderer,
      camera,
      controls,
      observer,
      listeners,
    };
    controls.addEventListener('change', this.onOrbit);
    this.onOrbit();
    const { signal } = listeners;
    canvas.addEventListener('pointerdown', this.onPointerDown, { signal });
    canvas.addEventListener('pointermove', this.onPointerMove, { signal });
    canvas.addEventListener('pointerup', this.onPointerUp, { signal });
    canvas.addEventListener('pointercancel', this.clearPress, { signal });
    canvas.addEventListener('lostpointercapture', this.clearPress, { signal });
    canvas.addEventListener('webglcontextlost', this.onContextLost, { signal });

    observer.observe(canvas);
    this.resize();
  }

  rotateView(horizontal: number, vertical: number): void {
    const studio = this.studio;
    if (!studio) return;
    studio.controls.rotateLeft(horizontal);
    studio.controls.rotateUp(vertical);
    studio.controls.update();
  }

  zoomView(direction: 'in' | 'out'): void {
    const studio = this.studio;
    if (!studio) return;
    if (direction === 'in') studio.controls.dollyIn(1 / 1.2);
    else studio.controls.dollyOut(1 / 1.2);
    studio.controls.update();
  }

  private yaw = 0;

  private onOrbit = () => {
    const studio = this.studio;
    if (!studio) return;
    const { camera, controls } = studio;
    const x = camera.position.x - controls.target.x;
    const z = camera.position.z - controls.target.z;
    // At the pole there is no horizontal direction. Keep the last stable view.
    if (Math.hypot(x, z) > 0.0001) {
      const yaw = (Math.atan2(x, z) * 180) / Math.PI;
      if (Math.abs(yaw - this.yaw) > 0.00001) {
        this.yaw = yaw;
        this.options.onYaw?.(yaw);
      }
    }
    this.requestDraw();
  };

  update(state: StudioState): void {
    const studio = this.studio;
    const previous = this.state;
    if (!studio) return;
    const currentState = this.options.getCurrentState?.() ?? state;
    const guidanceChanged = studio.guidance.update(cueFor(currentState), currentState.light);
    if (previous === state) {
      if (guidanceChanged) this.requestDraw();
      return;
    }
    this.state = state;

    const sweep = state.sweep;
    const sweeping = sweep.playing && sweep.startedAt !== null;
    if (
      !sweeping ||
      !previous?.sweep.playing ||
      previous.sweep.startedAt !== sweep.startedAt ||
      previous.sweep.startAzimuthDeg !== sweep.startAzimuthDeg
    ) {
      this.lastSweepTick = -Infinity;
    }
    // A store tick records the current sweep angle. Keep displaying the frame's
    // angle between ticks, even when another state field changes in that time.
    const azimuthDeg = sweeping
      ? (this.displayedLight?.azimuthDeg ?? state.light.azimuthDeg)
      : state.light.azimuthDeg;
    if (state.light.type !== (previous?.light.type ?? INITIAL_STUDIO_STATE.light.type)) {
      studio.light = replaceMainLight(studio.scene, studio.light, state.light.type);
    }
    let changed = this.positionLight(studio, state, azimuthDeg);
    const engaged = state.gesture === 'engaged' && !state.referencePreview;
    if (engaged !== (previous?.gesture === 'engaged' && !previous.referencePreview)) {
      studio.marker.scale.setScalar(engaged ? 1.5 : 1);
      changed = true;
    }

    for (const { id } of Object.values(SCENE_OBJECTS)) {
      const surface = state.surfaces[id];
      const before = previous?.surfaces[id] ?? INITIAL_STUDIO_STATE.surfaces[id];
      if (surface.shading !== before.shading || surface.finish !== before.finish) {
        const { mesh, colour } = studio.objects[id];
        applySurface(mesh, surface, colour, studio.lightUniform);
        changed = true;
      }
    }

    const selected = state.selectedObjectId;
    if (previous?.selectedObjectId !== selected) {
      if (previous?.selectedObjectId)
        studio.objects[previous.selectedObjectId].outline.visible = false;
      if (selected) studio.objects[selected].outline.visible = true;
      changed = true;
    }
    if (previous && previous.viewResetToken !== state.viewResetToken) studio.controls.reset();
    const showTarget = state.mode === 'challenge' && state.challengeId === 'shadowTarget';
    if (showTarget !== studio.groundTarget.visible) {
      studio.groundTarget.visible = showTarget;
      changed = true;
    }
    if (changed || guidanceChanged || sweeping || !previous) this.requestDraw();
  }

  dispose(): void {
    const studio = this.studio;
    if (!studio) return;
    this.studio = undefined;
    this.state = undefined;
    this.press = undefined;
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    this.frame = undefined;

    studio.listeners.abort();
    studio.observer.disconnect();
    studio.controls.removeEventListener('change', this.onOrbit);
    studio.controls.dispose();
    const geometries = new Set<BufferGeometry>();
    const materials = new Set<Material>();
    studio.scene.traverse((object) => {
      if (object instanceof Light) object.dispose();
      if (!(object instanceof Mesh || object instanceof Line)) return;
      geometries.add(object.geometry);
      const meshMaterials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of meshMaterials) materials.add(material);
    });
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
    studio.renderer.dispose();
    studio.scene.clear();
  }

  private positionLight(studio: ActiveStudio, { light }: StudioState, azimuthDeg: number): boolean {
    const previous = this.displayedLight;
    const typeChanged = light.type !== previous?.type;
    const moved =
      azimuthDeg !== previous?.azimuthDeg || light.elevationDeg !== previous.elevationDeg;
    if (!moved && !typeChanged && light.intensity === previous.intensity) return false;

    this.displayedLight = { ...light, azimuthDeg };
    const values = lightUniformValues(this.displayedLight);
    const uniform = studio.lightUniform.value;
    if (moved || typeChanged) {
      uniform.position.copy(values.position);
      uniform.direction.copy(values.direction);
      studio.light.position.set(values.position.x, values.position.y, values.position.z);
      studio.marker.position.copy(studio.light.position);
      studio.marker.quaternion.setFromUnitVectors(MARKER_AXIS, uniform.direction);
      studio.markerArrow.visible = light.type !== 'point';
      studio.light.shadow.needsUpdate = true;
    }
    uniform.type = values.type;
    uniform.intensity = values.intensity;
    studio.light.intensity = values.intensity;
    return true;
  }

  private readonly requestDraw = (): void => {
    if (this.studio && this.frame === undefined) this.frame = requestAnimationFrame(this.draw);
  };

  private readonly draw = (now: number): void => {
    this.frame = undefined;
    const { studio, state } = this;
    if (!studio || !state) return;
    const { sweep } = state;
    if (sweep.playing && sweep.startedAt !== null) {
      const elapsedSeconds = (now - sweep.startedAt) / 1000;
      const azimuth = normaliseAzimuth(sweep.startAzimuthDeg + SWEEP_DEG_PER_SEC * elapsedSeconds);
      this.positionLight(studio, state, azimuth);
      if (now - this.lastSweepTick >= SWEEP_TICK_MS) {
        this.lastSweepTick = now;
        this.options.onSweepTick(azimuth);
      }
    }

    // The callback can synchronously update state or dispose the renderer.
    if (!this.studio) return;
    studio.renderer.render(studio.scene, studio.camera);
    const playing = this.state?.sweep.playing ?? false;
    if (playing) this.requestDraw();
    this.reportFrameRate(now, playing);
  };

  private reportFrameRate(now: number, playing: boolean): void {
    const report = this.options.onFrameRate;
    if (!report) return;
    if (!playing) {
      this.frameSample = undefined;
      report(null);
      return;
    }
    const sample = this.frameSample;
    if (!sample) {
      this.frameSample = { startedAt: now, frames: 0 };
      return;
    }
    sample.frames++;
    const elapsed = now - sample.startedAt;
    if (elapsed >= 500) {
      report(Math.round((sample.frames * 1000) / elapsed));
      this.frameSample = { startedAt: now, frames: 0 };
    }
  }

  private readonly resize = (): void => {
    const studio = this.studio;
    const { clientWidth: width, clientHeight: height } = this.canvas;
    if (!studio || width === 0 || height === 0) return;
    studio.camera.aspect = width / height;
    studio.camera.updateProjectionMatrix();
    studio.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    studio.renderer.setSize(width, height, false);
    this.requestDraw();
  };

  private readonly onPointerDown = (event: PointerEvent): void => {
    this.press =
      event.isPrimary && event.button === 0
        ? { id: event.pointerId, x: event.clientX, y: event.clientY }
        : undefined;
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    const press = this.press;
    if (press?.id !== event.pointerId) return;
    if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > PICK_DISTANCE_PX) {
      this.press = undefined;
    }
  };

  private readonly clearPress = (event: PointerEvent): void => {
    if (this.press?.id === event.pointerId) this.press = undefined;
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    // Check the release coordinates too, in case the browser coalesced moves.
    this.onPointerMove(event);
    const studio = this.studio;
    if (!studio || this.press?.id !== event.pointerId) return;
    this.press = undefined;

    const { left, top, width, height } = this.canvas.getBoundingClientRect();
    const x = event.clientX - left;
    const y = event.clientY - top;
    if (!width || !height || x < 0 || y < 0 || x >= width || y >= height) return;

    // Map canvas CSS pixels to [-1, 1], with +Y up. Cast through that point
    // from the camera and take the nearest mesh, excluding outlines and scenery.
    this.pointer.set((x / width) * 2 - 1, 1 - (y / height) * 2);
    studio.camera.updateMatrixWorld();
    studio.scene.updateMatrixWorld();
    this.raycaster.setFromCamera(this.pointer, studio.camera);
    const pickable = Object.values(studio.objects).map(({ mesh }) => mesh);
    const hit = this.raycaster.intersectObjects(pickable, false)[0];
    const picked = Object.values(SCENE_OBJECTS).find(
      ({ id }) => studio.objects[id].mesh === hit?.object,
    );
    this.options.onPick(picked?.id ?? null);
  };

  private readonly onContextLost = (): void => {
    this.dispose();
    this.options.onError({
      code: 'context-lost',
      message: 'LumaLab lost its graphics connection. Reload the page to reopen the studio.',
    });
  };
}
