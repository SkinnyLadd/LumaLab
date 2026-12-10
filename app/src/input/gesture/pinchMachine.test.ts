import { describe, expect, it } from 'vitest';
import { ENGAGE_DWELL_MS, MIN_PALM_SIZE, PinchMachine, pinchRatio } from './pinchMachine';

function hand(t: number, ratio: number, x = 0.5, y = 0.5, aspectRatio = 1, palmWidth = 0.25) {
  const landmarks = Array.from({ length: 21 }, () => ({ x, y }));
  landmarks[0] = { x, y: y + palmWidth * aspectRatio };
  landmarks[9] = { x, y };
  landmarks[4] = { x: x - (ratio * palmWidth) / 2, y };
  landmarks[8] = { x: x + (ratio * palmWidth) / 2, y };
  return { t, landmarks, aspectRatio };
}

describe('PinchMachine', () => {
  it('uses hysteresis on either side of the engage/release band', () => {
    const machine = new PinchMachine();
    const ratios = [0.6, 0.27, 0.23, 0.23, 0.26, 0.39, 0.41, 0.39, 0.26, 0.24, 0.24];
    const states = ratios.map((ratio, i) => machine.update(hand(i * 100, ratio), i * 100).state);
    expect(states).toEqual([
      'ready',
      'ready',
      'ready',
      'engaged',
      'engaged',
      'engaged',
      'ready',
      'ready',
      'ready',
      'ready',
      'engaged',
    ]);
  });

  it('ignores a single-frame dip and restarts a dwell interrupted exactly at engage', () => {
    const machine = new PinchMachine();
    machine.update(hand(0, 0.6), 0);
    expect(machine.update(hand(10, 0.2), 10).state).toBe('ready');
    expect(machine.update(hand(20, 0.3), 20).state).toBe('ready');
    machine.update(hand(60, 0.2), 60);
    machine.update(hand(110, 0.25), 110);
    machine.update(hand(120, 0.2), 120);
    expect(machine.update(hand(180, 0.2), 180).state).toBe('ready');
    expect(machine.update(hand(220, 0.2), 220).state).toBe('engaged');
  });

  it('dwells on frame timestamps without deltas and seeds from the completing frame', () => {
    const machine = new PinchMachine();
    machine.update(hand(0, 0.6), 0);
    expect(machine.update(hand(10, 0.2, 0.3), 10)).toEqual({ state: 'ready', delta: null });
    const almost = 10 + ENGAGE_DWELL_MS - 1;
    expect(machine.update(hand(almost, 0.2, 0.4), almost + 20)).toEqual({
      state: 'ready',
      delta: null,
    });
    const done = 10 + ENGAGE_DWELL_MS;
    expect(machine.update(hand(done, 0.2, 0.8), done + 20)).toEqual({
      state: 'engaged',
      delta: null,
    });
    expect(machine.update(hand(done + 30, 0.2, 0.8), done + 30).delta).toEqual({ x: 0, y: 0 });
  });

  it('corrects aspect ratio for the projected palm size and emits only relative movement', () => {
    const machine = new PinchMachine();
    machine.update(hand(0, 0.6, 0.5, 0.5, 16 / 9), 0);
    expect(machine.update(hand(30, 0.3, 0.6, 0.5, 16 / 9), 30)).toEqual({
      state: 'ready',
      delta: null,
    });
    machine.update(hand(60, 0.2, 0.65, 0.5, 16 / 9), 60);
    expect(machine.update(hand(160, 0.2, 0.65, 0.5, 16 / 9), 160)).toEqual({
      state: 'engaged',
      delta: null,
    });
    const delta = machine.update(hand(190, 0.2, 0.55, 0.5, 16 / 9), 190).delta;
    expect(delta?.x).toBeLessThan(0);
    expect(delta?.x).toBeGreaterThan(-0.1);
    expect(delta?.y).toBe(0);
  });

  it('holds through release and re-baselines both axes on every engage', () => {
    const machine = new PinchMachine();
    machine.update(hand(0, 0.6), 0);
    machine.update(hand(30, 0.2), 30);
    machine.update(hand(130, 0.2), 130);
    expect(machine.update(hand(160, 0.2, 0.6, 0.6), 160).delta?.y).toBeGreaterThan(0);
    expect(machine.update(hand(190, 0.6, 0.9, 0.9), 190)).toEqual({ state: 'ready', delta: null });
    expect(machine.update(hand(220, 0.6, 0.1, 0.1), 220)).toEqual({ state: 'ready', delta: null });
    machine.update(hand(250, 0.2, 0.15, 0.15), 250);
    expect(machine.update(hand(350, 0.2, 0.15, 0.15), 350)).toEqual({
      state: 'engaged',
      delta: null,
    });
    expect(machine.update(hand(380, 0.2, 0.15, 0.15), 380)).toEqual({
      state: 'engaged',
      delta: { x: 0, y: 0 },
    });
  });

  it('ignores stale, duplicate, out-of-order and future frames without changing state', () => {
    const machine = new PinchMachine();
    machine.update(hand(50, 0.6), 50);
    const ready = { state: 'ready', delta: null };
    expect(machine.update(hand(70, 0.2), 221)).toEqual(ready);
    expect(machine.update(hand(50, 0.2), 60)).toEqual(ready);
    expect(machine.update(hand(49, 0.2), 60)).toEqual(ready);
    expect(machine.update(hand(90, 0.2), 89)).toEqual(ready);
    expect(machine.update(hand(70, 0.2), 220)).toEqual(ready);
    expect(machine.update(hand(170, 0.2), 220).state).toBe('engaged');
    expect(machine.update({ none: true, t: 80 }, 231)).toEqual({ state: 'engaged', delta: null });
  });

  it('freezes on loss and waits for an open hand before allowing a fresh pinch', () => {
    const machine = new PinchMachine();
    expect(machine.update({ none: true, t: 0 }, 0).state).toBe('searching');
    expect(machine.update(hand(30, 0.2), 30).state).toBe('ready');
    machine.update(hand(60, 0.6), 60);
    machine.update(hand(90, 0.2), 90);
    machine.update(hand(190, 0.2), 190);
    expect(machine.update({ none: true, t: 220 }, 220)).toEqual({ state: 'lost', delta: null });
    expect(machine.update(hand(250, 0.2, 0.9), 250)).toEqual({ state: 'ready', delta: null });
    expect(machine.update(hand(280, 0.2, 0.8), 280)).toEqual({ state: 'ready', delta: null });
    machine.update(hand(310, 0.3), 310);
    expect(machine.update(hand(340, 0.2), 340).state).toBe('ready');
    machine.update(hand(370, 0.6), 370);
    machine.update(hand(400, 0.2, 0.3), 400);
    expect(machine.update(hand(500, 0.2, 0.3), 500)).toEqual({ state: 'engaged', delta: null });
  });

  it('expires a stalled feed and treats a degenerate palm as lost tracking', () => {
    const machine = new PinchMachine();
    machine.update(hand(0, 0.6), 0);
    machine.update(hand(30, 0.2), 30);
    machine.update(hand(130, 0.2), 130);
    expect(machine.expire(280).state).toBe('engaged');
    expect(machine.expire(281)).toEqual({ state: 'lost', delta: null });
    expect(machine.update(hand(300, 0.2), 300).state).toBe('ready');
    expect(
      machine.update(
        { landmarks: Array.from({ length: 21 }, () => ({ x: 0, y: 0 })), aspectRatio: 1, t: 330 },
        330,
      ),
    ).toEqual({ state: 'lost', delta: null });
  });

  it('disarms across a frame gap even without an intervening expiry poll', () => {
    const machine = new PinchMachine({ engage: 0.2, release: 0.5 });
    machine.update(hand(0, 0.6), 0);
    expect(machine.update(hand(30, 0.25), 30).state).toBe('ready');
    machine.update(hand(60, 0.1), 60);
    expect(machine.update(hand(160, 0.1), 160).state).toBe('engaged');
    expect(machine.update(hand(311, 0.1, 0.8), 311)).toEqual({ state: 'ready', delta: null });
  });

  it.each([true, false])(
    'discards a pending dwell after tracking loss (explicit: %s)',
    (explicit) => {
      const machine = new PinchMachine();
      machine.update(hand(0, 0.6), 0);
      machine.update(hand(30, 0.2), 30);
      if (explicit) machine.update({ none: true, t: 60 }, 60);
      expect(machine.update(hand(181, 0.2), 181).state).toBe('ready');
      machine.update(hand(211, 0.6), 211);
      expect(machine.update(hand(241, 0.2), 241).state).toBe('ready');
      expect(machine.update(hand(341, 0.2), 341).state).toBe('engaged');
    },
  );

  it.each([true, false])('requires release after cancel (already engaged: %s)', (engaged) => {
    const machine = new PinchMachine();
    machine.update(hand(0, 0.6), 0);
    machine.update(hand(30, 0.2), 30);
    if (engaged) machine.update(hand(130, 0.2), 130);
    machine.cancel();
    expect(machine.update(hand(140, 0.2, 0.8), 140)).toEqual({ state: 'ready', delta: null });
    expect(machine.update(hand(240, 0.2), 240).state).toBe('ready');
    machine.update(hand(270, 0.6), 270);
    expect(machine.update(hand(300, 0.2), 300).state).toBe('ready');
    expect(machine.update(hand(400, 0.2), 400)).toEqual({ state: 'engaged', delta: null });
  });

  it('keeps searching and lost states when canceled', () => {
    const machine = new PinchMachine();
    machine.cancel();
    expect(machine.expire(0).state).toBe('searching');
    machine.update(hand(30, 0.6), 30);
    machine.update({ none: true, t: 60 }, 60);
    machine.cancel();
    expect(machine.expire(60).state).toBe('lost');
  });

  it('treats a palm below the width-normalised floor as no hand', () => {
    const machine = new PinchMachine();
    const near = hand(0, 0.6, 0.5, 0.5, 16 / 9, MIN_PALM_SIZE + 0.001);
    const far = hand(30, 0.2, 0.5, 0.5, 16 / 9, MIN_PALM_SIZE - 0.001);
    expect(pinchRatio(near.landmarks, near.aspectRatio)).toBeCloseTo(0.6);
    expect(pinchRatio(far.landmarks, far.aspectRatio)).toBeNull();
    expect(machine.update(near, 0).state).toBe('ready');
    expect(machine.update(far, 30)).toEqual({ state: 'lost', delta: null });
  });
});
