import { CameraAdapter, type CameraStatus } from '../cameraAdapter';
import { mapGesture } from '../mapping';
import { PinchMachine, type PinchOutput, type PinchState } from '../pinchMachine';
import { TrialRecorder } from './trialRecorder';

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing spike element ${id}`);
  return element as T;
}

const video = byId<HTMLVideoElement>('preview');
const cameraButton = byId<HTMLButtonElement>('camera');
const trialButton = byId<HTMLButtonElement>('trial');
const accidentalButton = byId<HTMLButtonElement>('accidental');
const copyButton = byId<HTMLButtonElement>('copy');
const stateText = byId('state');
const directionText = byId('direction');
const performanceText = byId('performance');
const countsText = byId('counts');
const trialStatus = byId('trial-status');
const copyStatus = byId('copy-status');
const resultBox = byId<HTMLTextAreaElement>('result');
const plot = byId<HTMLCanvasElement>('plot');
const ctx = plot.getContext('2d');

const trials = new TrialRecorder();
let machine = new PinchMachine();
let cameraStatus: CameraStatus = { state: 'off' };
let pinchState: PinchState = 'searching';
let light = { azimuth: 45, elevation: 45 };
let engageLight = light;
let raf: number | undefined;
let windowStart = 0;
let ticks = 0;
let totalTicks = 0;
let totalMs = 0;
let currentFps: number | undefined;
const inferenceMs: number[] = [];

const stateLabels: Record<PinchState, string> = {
  searching: 'Looking for a hand',
  ready: 'Ready. Open your hand before pinching.',
  engaged: 'Engaged',
  lost: 'Tracking lost. Open your hand before pinching again.',
};

function drawPlot(): void {
  directionText.textContent = `Azimuth ${light.azimuth.toFixed(1)}° · Elevation ${light.elevation.toFixed(1)}°`;
  if (!ctx) return;
  const left = 44;
  const top = 12;
  const width = plot.width - left - 22;
  const height = plot.height - top - 38;
  ctx.clearRect(0, 0, plot.width, plot.height);
  ctx.strokeStyle = '#687c8e';
  ctx.strokeRect(left, top, width, height);
  ctx.font = '12px system-ui';
  ctx.fillStyle = '#172634';
  ctx.textAlign = 'right';
  ctx.fillText('80°', left - 5, top + 10);
  ctx.fillText('10°', left - 5, top + height);
  ctx.textAlign = 'center';
  ctx.fillText('0°', left, top + height + 16);
  ctx.fillText('360°', left + width, top + height + 16);
  ctx.fillText('Azimuth', left + width / 2, plot.height - 4);
  ctx.save();
  ctx.translate(13, top + height / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText('Elevation', 0, 0);
  ctx.restore();
  ctx.beginPath();
  ctx.arc(
    left + (light.azimuth / 360) * width,
    top + ((80 - light.elevation) / 70) * height,
    6,
    0,
    2 * Math.PI,
  );
  ctx.fillStyle = '#00756d';
  ctx.fill();
}

function showTrials(): void {
  const { passed, trials: finished, cycles, drift, jumps, accidental } = trials.counts;
  countsText.textContent = `${passed}/${finished} completed trials passed · ${cycles} cycles · ${drift} drift events · ${jumps} jumps · ${accidental} accidental engages`;
  trialButton.textContent = trials.active ? 'Finish trial' : 'Start trial';
  trialButton.disabled =
    !trials.active && (cameraStatus.state !== 'running' || pinchState !== 'ready');
  accidentalButton.disabled = !trials.canFlagAccidental;
}

function apply(output: PinchOutput): void {
  const stateChanged = pinchState !== output.state;
  if (stateChanged && output.state === 'engaged') engageLight = light;
  let commandMoved = false;
  let markerMoved = false;
  if (output.delta) {
    const { dAzimuthDeg, dElevationDeg } = mapGesture(output.delta);
    commandMoved = dAzimuthDeg !== 0 || dElevationDeg !== 0;
    if (commandMoved) {
      const azimuth = (((light.azimuth + dAzimuthDeg) % 360) + 360) % 360;
      const elevation = Math.min(80, Math.max(10, light.elevation + dElevationDeg));
      markerMoved = light.azimuth !== azimuth || light.elevation !== elevation;
      light = { azimuth, elevation };
      if (markerMoved) drawPlot();
    }
  }
  const azimuthFromEngage = ((light.azimuth - engageLight.azimuth + 540) % 360) - 180;
  trials.observe(
    output.state,
    commandMoved,
    Math.hypot(azimuthFromEngage, light.elevation - engageLight.elevation),
    markerMoved,
  );
  pinchState = output.state;
  if (stateChanged) stateText.textContent = stateLabels[pinchState];
  if (stateChanged || (commandMoved && pinchState !== 'engaged')) showTrials();
}

function performanceSummary(fps: number | undefined): string {
  const sorted = inferenceMs.toSorted((a, b) => a - b);
  const lower = sorted[Math.floor((sorted.length - 1) / 2)];
  const upper = sorted[Math.floor(sorted.length / 2)];
  const median = lower === undefined || upper === undefined ? undefined : (lower + upper) / 2;
  const p95 = sorted[Math.ceil(0.95 * sorted.length) - 1];
  const format = (value: number | undefined) => value?.toFixed(1) ?? '—';
  return `Page loop ${format(fps)} FPS · Inference median ${format(median)} ms · 95th percentile ${format(p95)} ms`;
}

function tick(): void {
  const now = performance.now();
  ticks += 1;
  const elapsed = now - windowStart;
  if (elapsed >= 1000) {
    totalMs += elapsed;
    totalTicks += ticks;
    currentFps = (1000 * ticks) / elapsed;
    performanceText.textContent = performanceSummary(currentFps);
    ticks = 0;
    windowStart = now;
  }
  const expired = machine.expire(now);
  if (expired.state !== pinchState) apply(expired);
  camera.sample();
  if (cameraStatus.state === 'running') raf = requestAnimationFrame(tick);
}

function onStatus(status: CameraStatus): void {
  cameraStatus = status;
  const active = status.state === 'requesting' || status.state === 'running';
  cameraButton.textContent = active ? 'Stop camera' : 'Start camera';
  if (status.state === 'running') {
    windowStart = performance.now();
    ticks = 0;
    stateText.textContent = stateLabels[pinchState];
    raf = requestAnimationFrame(tick);
  } else {
    if (raf !== undefined) cancelAnimationFrame(raf);
    raf = undefined;
    machine = new PinchMachine();
    pinchState = 'searching';
    trials.observe(pinchState);
    stateText.textContent =
      status.state === 'unavailable'
        ? status.reason
        : status.state === 'requesting'
          ? 'Starting camera and loading local hand tracking…'
          : 'Camera off';
  }
  showTrials();
}

const camera = new CameraAdapter(video, {
  onStatus,
  onFrame(frame, duration) {
    inferenceMs.push(duration);
    apply(machine.update(frame, performance.now()));
  },
});

cameraButton.addEventListener('click', () => {
  if (cameraStatus.state === 'off' || cameraStatus.state === 'unavailable') void camera.start();
  else camera.stop();
});
trialButton.addEventListener('click', () => {
  if (trials.active) {
    trialStatus.textContent = trials.finish() ? 'Trial passed.' : 'Trial failed.';
  } else if (trials.start()) {
    trialStatus.textContent = 'Trial active. Pinch, move, release and check for drift.';
  }
  showTrials();
});
accidentalButton.addEventListener('click', () => {
  trials.flagAccidental();
  trialStatus.textContent = 'Unintended engage flagged in this trial.';
  showTrials();
});
copyButton.addEventListener('click', async () => {
  const { passed, trials: finished, cycles, drift, jumps, accidental } = trials.counts;
  const averageFps = totalMs ? (1000 * totalTicks) / totalMs : undefined;
  resultBox.value = [
    'T5a gesture gate',
    `Trials passed: ${passed}/20 (${finished} finished${trials.active ? ', one active' : ''})`,
    `Engage–move–release cycles: ${cycles}`,
    `Drift events: ${drift} | Jumps: ${jumps} | Accidental engages: ${accidental}`,
    `${performanceSummary(averageFps)} (${inferenceMs.length} inferences)`,
    'Machine / person ID / edge-case notes:',
  ].join('\n');
  try {
    await navigator.clipboard.writeText(resultBox.value);
    copyStatus.textContent = 'Results copied.';
  } catch {
    resultBox.focus();
    resultBox.select();
    copyStatus.textContent = 'Results selected. Copy them from the text box.';
  }
});

window.addEventListener('pagehide', () => camera.stop());
drawPlot();
showTrials();
