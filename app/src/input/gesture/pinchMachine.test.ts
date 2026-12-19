import { describe, expect, it } from 'vitest';
import { calibrate, DEFAULT_THRESHOLDS } from './calibration';
import { CalibrationCapture } from './calibrationCapture';
import { MIN_PALM_SIZE, PinchMachine, pinchRatio } from './pinchMachine';
import { TrialRecorder } from './spike/trialRecorder';

function hand(t: number, ratio: number, x = 0.5, y = 0.5, aspectRatio = 1, palmWidth = 0.25) {
  const landmarks = Array.from({ length: 21 }, () => ({ x, y }));
  landmarks[0] = { x, y: y + palmWidth * aspectRatio };
  landmarks[5] = { x: x - 0.06, y };
  landmarks[13] = { x: x + 0.05, y: y + 0.01 };
  landmarks[17] = { x: x + 0.1, y: y + 0.03 };
  landmarks[4] = { x: x - (ratio * palmWidth) / 2, y };
  landmarks[8] = { x: x + (ratio * palmWidth) / 2, y };
  return { t, landmarks, aspectRatio };
}

function update(machine: PinchMachine, t: number, ratio: number, x?: number, y?: number) {
  return machine.update(hand(t, ratio, x, y), t);
}

function qualifyOpen(machine: PinchMachine, start = 0) {
  for (const elapsed of [0, 75, 150]) update(machine, start + elapsed, 0.85);
}

function qualifyGrab(machine: PinchMachine, start = 200) {
  for (const elapsed of [0, 80, 160]) update(machine, start + elapsed, 0.18);
}

describe('PinchMachine', () => {
  it('requires three distinct frames and the full duration for each hold', () => {
    const machine = new PinchMachine();
    expect(update(machine, 0, 0.8)).toMatchObject({ state: 'ready', armed: false });
    expect(update(machine, 150, 0.8).armed).toBe(false);
    expect(update(machine, 150, 0.8).armed).toBe(false);
    expect(update(machine, 151, 0.8).armed).toBe(true);

    expect(update(machine, 200, 0.18)).toMatchObject({ state: 'ready', holding: true });
    expect(update(machine, 300, 0.18).state).toBe('ready');
    expect(update(machine, 359, 0.18).state).toBe('ready');
    expect(update(machine, 360, 0.18)).toEqual({
      state: 'engaged',
      armed: false,
      holding: false,
      delta: null,
    });
  });

  it('interrupts either pending hold at its threshold and preserves hysteresis once armed', () => {
    const machine = new PinchMachine({ engage: 0.25, release: 0.5 });
    update(machine, 0, 0.8);
    update(machine, 75, 0.8);
    expect(update(machine, 150, 0.5).armed).toBe(false);
    expect(update(machine, 225, 0.8).armed).toBe(false);
    expect(update(machine, 300, 0.8).armed).toBe(false);
    expect(update(machine, 375, 0.8).armed).toBe(true);

    expect(update(machine, 410, 0.4)).toMatchObject({ armed: true, holding: false });
    update(machine, 450, 0.18);
    expect(update(machine, 550, 0.25)).toMatchObject({ armed: true, holding: false });
    update(machine, 570, 0.18);
    update(machine, 650, 0.18);
    expect(update(machine, 730, 0.18).state).toBe('engaged');
    expect(update(machine, 740, 0.5).state).toBe('engaged');
    expect(update(machine, 750, 0.8, 0.7)).toMatchObject({
      state: 'ready',
      armed: false,
      delta: null,
    });
  });

  it('ignores isolated pinches and rejects two low frames spaced 120 ms apart', () => {
    const machine = new PinchMachine();
    qualifyOpen(machine);
    expect(update(machine, 200, 0.18).holding).toBe(true);
    expect(update(machine, 240, 0.3)).toMatchObject({ state: 'ready', holding: false });
    expect(update(machine, 280, 0.18)).toMatchObject({ state: 'ready', holding: true });
    expect(update(machine, 400, 0.18)).toMatchObject({
      state: 'ready',
      holding: true,
      delta: null,
    });
    expect(update(machine, 420, 0.85)).toMatchObject({ state: 'ready', holding: false });
  });

  it('cannot rearm from one open outlier during a pinch', () => {
    const machine = new PinchMachine();
    qualifyOpen(machine);
    qualifyGrab(machine);
    expect(update(machine, 400, 0.85)).toMatchObject({ state: 'ready', armed: false, delta: null });
    for (const t of [440, 560, 600, 640]) {
      expect(update(machine, t, 0.18, 0.8)).toMatchObject({
        state: 'ready',
        armed: false,
        delta: null,
      });
    }
    qualifyOpen(machine, 680);
    qualifyGrab(machine, 870);
    expect(update(machine, 1060, 0.18).delta).toEqual({ x: 0, y: 0 });
  });

  it('uses capture timestamps and ignores invalid frames without advancing the dwell', () => {
    const machine = new PinchMachine();
    qualifyOpen(machine);
    update(machine, 200, 0.18, 0.3);
    expect(machine.update(hand(200, 0.85), 220).holding).toBe(true);
    expect(machine.update(hand(199, 0.85), 240).holding).toBe(true);
    expect(machine.update(hand(250, 0.85), 249).holding).toBe(true);
    expect(machine.update(hand(260, 0.85), NaN).holding).toBe(true);
    expect(machine.update(hand(300, 0.18, 0.4), 340).state).toBe('ready');
    expect(machine.update(hand(359, 0.18, 0.5), 390).state).toBe('ready');
    expect(machine.update(hand(360, 0.18, 0.7, 0.6), 390)).toMatchObject({
      state: 'engaged',
      delta: null,
    });
    expect(update(machine, 390, 0.18, 0.7, 0.6).delta).toEqual({ x: 0, y: 0 });
    expect(machine.update(hand(395, 0.18), 546)).toMatchObject({ state: 'lost', delta: null });
  });

  it('requires a new hold after an invalid point, explicit loss, a stalled feed or cancellation', () => {
    for (const reason of ['invalid', 'missing', 'lost', 'stalled', 'gap', 'cancel']) {
      const machine = new PinchMachine();
      expect(machine.update({ none: true, t: 0 }, 0).state).toBe('searching');
      qualifyOpen(machine, 10);
      qualifyGrab(machine, 210);
      const broken = hand(400, 0.18);
      if (reason === 'invalid') {
        broken.landmarks[13] = { x: NaN, y: 0.5 };
        expect(machine.update(broken, 400).state).toBe('lost');
      }
      if (reason === 'missing') {
        broken.landmarks.length = 17;
        expect(machine.update(broken, 400).state).toBe('lost');
      }
      if (reason === 'lost') expect(machine.update({ none: true, t: 400 }, 400).state).toBe('lost');
      if (reason === 'stalled') {
        expect(machine.expire(520).state).toBe('engaged');
        expect(machine.expire(521).state).toBe('lost');
      }
      if (reason === 'cancel') machine.cancel();

      for (const t of reason === 'gap' || reason === 'stalled'
        ? [530, 620, 700]
        : [420, 510, 600]) {
        expect(update(machine, t, 0.18, 0.8)).toMatchObject({
          state: 'ready',
          armed: false,
          delta: null,
        });
      }
      qualifyOpen(machine, 740);
      qualifyGrab(machine, 930);
      expect(update(machine, 1120, 0.18).delta).toEqual({ x: 0, y: 0 });
    }
  });

  it('discards partial open and engage evidence on cancellation or loss', () => {
    const machine = new PinchMachine();
    update(machine, 0, 0.8);
    update(machine, 75, 0.8);
    machine.cancel();
    expect(update(machine, 150, 0.8).armed).toBe(false);
    expect(update(machine, 225, 0.8).armed).toBe(false);
    expect(update(machine, 300, 0.8).armed).toBe(true);
    update(machine, 340, 0.18);
    update(machine, 420, 0.18);
    machine.update({ none: true, t: 450 }, 450);
    expect(update(machine, 510, 0.18)).toMatchObject({ armed: false, holding: false });
  });

  it('uses width units for the ratio and palm floor', () => {
    const near = hand(0, 0.6, 0.5, 0.5, 16 / 9, MIN_PALM_SIZE + 0.001);
    const far = hand(30, 0.2, 0.5, 0.5, 16 / 9, MIN_PALM_SIZE - 0.001);
    expect(pinchRatio(near.landmarks, near.aspectRatio)).toBeCloseTo(0.6);
    expect(pinchRatio(far.landmarks, far.aspectRatio)).toBeNull();
    expect(pinchRatio(near.landmarks, Infinity)).toBeNull();
  });
});

describe('pinch-to-marker trials', () => {
  it.each(['historical', 'default', 'calibrated'] as const)(
    'keeps the marker fixed during asymmetric and symmetric releases with %s thresholds',
    (source) => {
      const capture = new CalibrationCapture(0);
      for (let t = 0; t < 3000; t += 40) capture.record(hand(t, t < 1500 ? 0.85 : 0.18), t);
      const result = calibrate(capture.samples);
      expect(result.reason).toBeNull();
      const thresholds = {
        historical: { engage: 0.478, release: 0.774 },
        default: DEFAULT_THRESHOLDS,
        calibrated: result.thresholds,
      }[source];

      for (const asymmetric of [true, false]) {
        const machine = new PinchMachine(thresholds);
        const recorder = new TrialRecorder();
        const initialLight = recorder.light;
        const feed = (t: number, ratio: number, x = 0.5) => {
          const frame = hand(t, ratio, x, 0.5, 1, 0.2);
          if (asymmetric) {
            frame.landmarks[4] = { x: x - 0.018, y: 0.5 };
            frame.landmarks[8] = { x: x - 0.018 + ratio * 0.2, y: 0.5 };
          }
          recorder.observe(machine.update(frame, t));
        };
        for (let t = 0; t <= 160; t += 40) feed(t, 0.85);
        expect(recorder.start()).toBe(true);
        for (let t = 200; t <= 400; t += 40) feed(t, 0.18);
        expect(machine.expire(400).state).toBe('engaged');
        for (let t = 440; t <= 560; t += 40) {
          feed(t, 0.18 + (0.67 * (t - 400)) / 160);
          expect(recorder.light).toEqual(initialLight);
        }
        for (let t = 600; t <= 1560; t += 40) feed(t, 0.85, 0.3 + (t - 600) / 1600);
        expect(recorder.light).toEqual(initialLight);
        expect(recorder.finish()).toBe(false);
        expect(recorder.counts).toMatchObject({
          accidental: 0,
          drift: 0,
          jumps: 0,
          cycles: 0,
          lastFinishedPeak: 0,
        });
      }
    },
  );

  it.each([
    { hz: 15, dx: -0.1, dy: -0.1 },
    { hz: 30, dx: 0.1, dy: 0.1 },
  ])('moves with deliberate translation at $hz Hz and releases cleanly', ({ hz, dx, dy }) => {
    const machine = new PinchMachine();
    const recorder = new TrialRecorder();
    const interval = 1000 / hz;
    let t = 0;
    const feed = (ratio: number, x = 0.5, y = 0.5) => {
      const output = update(machine, t, ratio, x, y);
      recorder.observe(output);
      t += interval;
      return output;
    };

    const framesBeforeArmed = Math.ceil(150 / interval);
    for (let i = 0; i < framesBeforeArmed; i += 1) expect(feed(0.85).armed).toBe(false);
    expect(feed(0.85).armed).toBe(true);
    expect(recorder.start()).toBe(true);

    const framesBeforeGrab = Math.ceil(160 / interval);
    for (let i = 0; i < framesBeforeGrab; i += 1) {
      expect(feed(0.18, 0.3 + i * 0.01)).toMatchObject({ state: 'ready', delta: null });
    }
    expect(feed(0.18)).toMatchObject({ state: 'engaged', delta: null });
    expect(recorder.light).toEqual({ azimuth: 45, elevation: 45 });

    for (let i = 1; i <= 4; i += 1) feed(0.18, 0.5 + (dx * i) / 4, 0.5 + (dy * i) / 4);
    const moved = recorder.light;
    expect(Math.sign(moved.azimuth - 45)).toBe(-Math.sign(dx));
    expect(Math.sign(moved.elevation - 45)).toBe(-Math.sign(dy));
    expect(feed(0.85, 0.8, 0.8)).toMatchObject({ state: 'ready', delta: null });
    expect(recorder.light).toEqual(moved);
    expect(recorder.finish()).toBe(true);
    expect(recorder.counts).toMatchObject({ cycles: 1, jumps: 0, drift: 0, passed: 1 });
  });

  it('attenuates stationary jitter and preserves a slow one-to-two degree correction', () => {
    const machine = new PinchMachine();
    const recorder = new TrialRecorder();
    for (let t = 0; t <= 160; t += 40) recorder.observe(update(machine, t, 0.85));
    recorder.start();
    for (let t = 200; t <= 360; t += 40) recorder.observe(update(machine, t, 0.18));
    for (let i = 1; i <= 16; i += 1) {
      recorder.observe(update(machine, 360 + i * 40, 0.18, 0.5 + (-1) ** i * 0.001));
    }
    expect(recorder.counts.activePeak).toBeLessThan(0.1);
    for (let i = 1; i <= 30; i += 1) {
      recorder.observe(update(machine, 1000 + i * 40, 0.18, 0.5 - Math.min(i, 10) * 0.001));
    }
    recorder.observe(update(machine, 2240, 0.85));
    expect(recorder.finish()).toBe(false);
    expect(recorder.counts.lastFinishedPeak).toBeGreaterThan(1);
    expect(recorder.counts.lastFinishedPeak).toBeLessThan(2);
  });
});
