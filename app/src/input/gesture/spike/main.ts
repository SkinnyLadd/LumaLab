import { calibrate, DEFAULT_THRESHOLDS } from '../calibration';
import { CalibrationCapture } from '../calibrationCapture';
import { CameraAdapter, type CameraStatus } from '../cameraAdapter';
import { PinchMachine, type PinchOutput } from '../pinchMachine';
import { LOW_TRACKING_QUALITY } from '../trackingQuality';
import { TrialRecorder } from './trialRecorder';

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing spike element ${id}`);
  return element as T;
}

const video = byId<HTMLVideoElement>('preview');
const cameraButton = byId<HTMLButtonElement>('camera');
const calibrateButton = byId<HTMLButtonElement>('calibrate');
const trialButton = byId<HTMLButtonElement>('trial');
const accidentalButton = byId<HTMLButtonElement>('accidental');
const copyButton = byId<HTMLButtonElement>('copy');
const stateText = byId('state');
const delegateText = byId('delegate');
const qualityText = byId('quality');
const qualityAdvice = byId('quality-advice');
const thresholdsText = byId('thresholds');
const calibrationInstruction = byId('calibration-instruction');
const calibrationCountdown = byId('calibration-countdown');
const directionText = byId('direction');
const performanceText = byId('performance');
const countsText = byId('counts');
const peakText = byId('peak');
const trialStatus = byId('trial-status');
const copyStatus = byId('copy-status');
const conditionInput = byId<HTMLInputElement>('condition');
const resultBox = byId<HTMLTextAreaElement>('result');
const plot = byId<HTMLCanvasElement>('plot');
const ctx = plot.getContext('2d');

const trials = new TrialRecorder();
let thresholds = DEFAULT_THRESHOLDS;
let machine = new PinchMachine(thresholds);
let capture: CalibrationCapture | undefined;
let cameraStatus: CameraStatus = { state: 'off' };
let lastDelegate: Extract<CameraStatus, { state: 'running' }>['delegate'] | undefined;
let pinch = machine.expire(0);
let raf: number | undefined;
let windowStart = 0;
let ticks = 0;
let totalTicks = 0;
let totalMs = 0;
let currentFps: number | undefined;
const inferenceMs: number[] = [];

function pinchLabel({ state, armed, holding }: PinchOutput): string {
  if (state === 'searching') return 'Looking for a hand';
  if (state === 'lost') return 'Tracking lost. Open your hand when it returns.';
  if (state === 'engaged') return 'Engaged';
  if (holding) return 'Hold the pinch';
  return armed ? 'Ready to pinch' : 'Open and hold your hand';
}

function drawPlot(): void {
  const light = trials.light;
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
  const {
    passed,
    trials: finished,
    cycles,
    drift,
    jumps,
    accidental,
    flaggedFirst,
    extraInTrial,
    betweenTrials,
    activePeak,
    lastFinishedPeak,
  } = trials.counts;
  countsText.textContent = `${passed}/${finished} completed trials passed · ${cycles} cycles · ${drift} drift events · ${jumps} jumps · ${accidental} accidental engages (${flaggedFirst} flagged first, ${extraInTrial} extra in trials, ${betweenTrials} between trials)`;
  const peak = activePeak === undefined ? lastFinishedPeak : activePeak;
  peakText.textContent =
    peak === undefined
      ? ''
      : `${trials.active ? 'Active trial' : 'Last finished trial'} peak movement: ${peak.toFixed(2)}°`;
  trialButton.textContent = trials.active ? 'Finish trial' : 'Start trial';
  trialButton.disabled =
    !trials.active && (cameraStatus.state !== 'running' || !!capture || !trials.canStart);
  accidentalButton.disabled = !trials.canFlagAccidental;
  calibrateButton.disabled = cameraStatus.state !== 'running' || !!capture || trials.active;
}

function apply(output: PinchOutput): void {
  const stateChanged =
    pinch.state !== output.state ||
    pinch.armed !== output.armed ||
    pinch.holding !== output.holding;
  const previousLight = trials.light;
  const { activePeak: previousPeak, drift: previousDrift } = trials.counts;
  trials.observe(output);
  const { activePeak, drift } = trials.counts;
  pinch = output;

  if (previousLight !== trials.light) drawPlot();
  if (stateChanged) stateText.textContent = pinchLabel(pinch);
  if (stateChanged || previousPeak !== activePeak || previousDrift !== drift) {
    showTrials();
  }
}

function performanceSummary(fps: number | undefined): string {
  const sorted = inferenceMs.toSorted((a, b) => a - b);
  const lower = sorted[Math.floor((sorted.length - 1) / 2)];
  const upper = sorted[Math.floor(sorted.length / 2)];
  const median = lower === undefined || upper === undefined ? undefined : (lower + upper) / 2;
  const p95 = sorted[Math.ceil(0.95 * sorted.length) - 1];
  const format = (value: number | undefined) => value?.toFixed(1) ?? '—';
  return `Page FPS ${format(fps)} · Inference median ${format(median)} ms · 95th percentile ${format(p95)} ms`;
}

function percent(value: number | undefined): string {
  return value === undefined ? '—' : `${(100 * value).toFixed(1)}%`;
}

function showQuality(now: number): void {
  const share = camera.trackingQuality(now);
  const label = `Tracking quality (last 2 s): ${percent(share)}`;
  if (qualityText.textContent !== label) qualityText.textContent = label;
  qualityAdvice.hidden = share === undefined || share >= LOW_TRACKING_QUALITY;
}

function thresholdSummary(): string {
  const source = thresholds === DEFAULT_THRESHOLDS ? 'default' : 'calibrated';
  return `Thresholds (${source}): engage ${thresholds.engage.toFixed(3)} | release ${thresholds.release.toFixed(3)}`;
}

function updateCalibration(now: number): void {
  if (!capture) return;
  const progress = capture.progress(now);
  if (progress) {
    const pose = progress.pose === 'open' ? 'Hold your hand open' : 'Hold a pinch';
    if (calibrationInstruction.textContent !== pose) calibrationInstruction.textContent = pose;
    const countdown = `· ${(Math.ceil(progress.remainingMs / 100) / 10).toFixed(1)} s`;
    if (calibrationCountdown.textContent !== countdown)
      calibrationCountdown.textContent = countdown;
    return;
  }

  const result = calibrate(capture.samples);
  thresholds = result.thresholds;
  machine = new PinchMachine(thresholds);
  capture = undefined;
  thresholdsText.textContent = thresholdSummary();
  calibrationCountdown.textContent = '';
  calibrationInstruction.textContent = result.reason
    ? `${result.reason} Using default thresholds. Select Calibrate to retry.`
    : 'Calibration complete. Using calibrated thresholds.';
  stateText.textContent = pinchLabel(pinch);
  showTrials();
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
  if (!capture) {
    const expired = machine.expire(now);
    if (expired.state !== pinch.state) apply(expired);
  }
  camera.sample();
  const afterSample = performance.now();
  updateCalibration(afterSample);
  showQuality(afterSample);
  if (cameraStatus.state === 'running') raf = requestAnimationFrame(tick);
}

function onStatus(status: CameraStatus): void {
  cameraStatus = status;
  const active = status.state === 'requesting' || status.state === 'running';
  cameraButton.textContent = active ? 'Stop camera' : 'Start camera';
  if (status.state === 'running') {
    lastDelegate = status.delegate;
    delegateText.textContent = `Delegate: ${lastDelegate}`;
    windowStart = performance.now();
    ticks = 0;
    stateText.textContent = pinchLabel(pinch);
    raf = requestAnimationFrame(tick);
  } else {
    if (raf !== undefined) cancelAnimationFrame(raf);
    raf = undefined;
    if (capture) {
      capture = undefined;
      calibrationCountdown.textContent = '';
      calibrationInstruction.textContent = 'Calibration interrupted. Previous thresholds kept.';
    }
    showQuality(performance.now());
    machine = new PinchMachine(thresholds);
    apply(machine.expire(0));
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
    const now = performance.now();
    if (capture) capture.record(frame, now);
    else {
      // Forward any loss across a frame gap before applying the new observation. The
      // recorder can then distinguish a lost pinch from an intentional release.
      const expired = machine.expire(frame.t);
      if (expired.state !== pinch.state) apply(expired);
      apply(machine.update(frame, now));
    }
  },
});

cameraButton.addEventListener('click', () => {
  if (cameraStatus.state === 'off' || cameraStatus.state === 'unavailable') void camera.start();
  else camera.stop();
});
calibrateButton.addEventListener('click', () => {
  if (cameraStatus.state !== 'running' || capture || trials.active) return;
  const now = performance.now();
  capture = new CalibrationCapture(now);
  // Calibration pinches must not move the marker or count as accidental engages.
  machine = new PinchMachine(thresholds);
  apply(machine.expire(0));
  stateText.textContent = 'Calibrating';
  updateCalibration(now);
  showTrials();
});
trialButton.addEventListener('click', () => {
  if (trials.active) {
    trialStatus.textContent = trials.finish() ? 'Trial passed.' : 'Trial failed.';
  } else if (cameraStatus.state === 'running' && !capture && trials.start()) {
    trialStatus.textContent = 'Trial active. Pinch, move, release and check for drift.';
  }
  showTrials();
});
accidentalButton.addEventListener('click', () => {
  trials.flagAccidental();
  trialStatus.textContent = 'First grab flagged as unintended.';
  showTrials();
});
copyButton.addEventListener('click', async () => {
  const {
    passed,
    trials: finished,
    cycles,
    drift,
    jumps,
    accidental,
    flaggedFirst,
    extraInTrial,
    betweenTrials,
    activePeak,
    lastFinishedPeak,
  } = trials.counts;
  const averageFps = totalMs ? (1000 * totalTicks) / totalMs : undefined;
  resultBox.value = [
    'T5b-1.1 gesture gate',
    `Condition: ${conditionInput.value.trim()}`,
    `Trials passed: ${passed}/${finished} finished (${finished - passed} failed)`,
    `Run status: ${!trials.active && finished === 20 ? 'Complete (20 finished)' : 'Incomplete (requires exactly 20 finished trials and no active trial)'}`,
    `Active trial: ${trials.active ? 'yes' : 'no'}`,
    `Last finished trial peak movement: ${lastFinishedPeak?.toFixed(2) ?? '—'}°`,
    ...(activePeak === undefined ? [] : [`Active trial peak movement: ${activePeak.toFixed(2)}°`]),
    `Engage–move–release cycles: ${cycles}`,
    `Drift events: ${drift} | Jumps: ${jumps} | Accidental engages: ${accidental}`,
    `Accidental engages by onset: ${flaggedFirst} flagged first | ${extraInTrial} extra in trials | ${betweenTrials} between trials`,
    `${performanceSummary(averageFps)} (${inferenceMs.length} inferences)`,
    thresholdSummary(),
    `Delegate: ${lastDelegate ?? '—'}`,
    `Average tracking quality: ${percent(camera.averageTrackingQuality)}`,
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
thresholdsText.textContent = thresholdSummary();
