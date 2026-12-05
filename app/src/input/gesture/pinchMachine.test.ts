import { describe, expect, it } from 'vitest';
import { PinchMachine, type GestureFrame } from './pinchMachine';

function hand(t: number, ratio: number, x = 0.5, y = 0.5, aspectRatio = 1): GestureFrame {
  const landmarks = Array.from({ length: 21 }, () => ({ x, y }));
  const palmWidth = 0.2;
  landmarks[0] = { x, y: y + palmWidth * aspectRatio };
  landmarks[9] = { x, y };
  landmarks[4] = { x: x - (ratio * palmWidth) / 2, y };
  landmarks[8] = { x: x + (ratio * palmWidth) / 2, y };
  return { t, landmarks, aspectRatio };
}

describe('PinchMachine', () => {
  it('uses hysteresis on either side of the engage/release band', () => {
    const machine = new PinchMachine();
    const ratios = [0.6, 0.27, 0.23, 0.26, 0.39, 0.41, 0.39, 0.26, 0.24];
    const states = ratios.map((ratio, i) => machine.update(hand(i * 30, ratio), i * 30).state);
    expect(states).toEqual([
      'ready',
      'ready',
      'engaged',
      'engaged',
      'engaged',
      'ready',
      'ready',
      'ready',
      'engaged',
    ]);
  });

  it('corrects aspect ratio for the projected palm size and emits only relative movement', () => {
    const machine = new PinchMachine();
    machine.update(hand(0, 0.6, 0.5, 0.5, 16 / 9), 0);
    expect(machine.update(hand(30, 0.3, 0.6, 0.5, 16 / 9), 30)).toEqual({
      state: 'ready',
      delta: null,
    });
    expect(machine.update(hand(60, 0.2, 0.65, 0.5, 16 / 9), 60)).toEqual({
      state: 'engaged',
      delta: null,
    });
    const delta = machine.update(hand(90, 0.2, 0.55, 0.5, 16 / 9), 90).delta;
    expect(delta?.x).toBeLessThan(0);
    expect(delta?.x).toBeGreaterThan(-0.1);
    expect(delta?.y).toBe(0);
  });

  it('holds through release and re-baselines both axes on every engage', () => {
    const machine = new PinchMachine();
    machine.update(hand(0, 0.6), 0);
    machine.update(hand(30, 0.2), 30);
    expect(machine.update(hand(60, 0.2, 0.6, 0.6), 60).delta?.y).toBeGreaterThan(0);
    expect(machine.update(hand(90, 0.6, 0.9, 0.9), 90)).toEqual({ state: 'ready', delta: null });
    expect(machine.update(hand(120, 0.6, 0.1, 0.1), 120)).toEqual({ state: 'ready', delta: null });
    expect(machine.update(hand(150, 0.2, 0.15, 0.15), 150)).toEqual({
      state: 'engaged',
      delta: null,
    });
    expect(machine.update(hand(180, 0.2, 0.15, 0.15), 180)).toEqual({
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
    expect(machine.update(hand(70, 0.2), 220).state).toBe('engaged');
    expect(machine.update({ none: true, t: 80 }, 231)).toEqual({ state: 'engaged', delta: null });
  });

  it('freezes on loss and waits for an open hand before allowing a fresh pinch', () => {
    const machine = new PinchMachine();
    expect(machine.update({ none: true, t: 0 }, 0).state).toBe('searching');
    expect(machine.update(hand(30, 0.2), 30).state).toBe('ready');
    machine.update(hand(60, 0.6), 60);
    machine.update(hand(90, 0.2), 90);
    expect(machine.update({ none: true, t: 120 }, 120)).toEqual({ state: 'lost', delta: null });
    expect(machine.update(hand(150, 0.2, 0.9), 150)).toEqual({ state: 'ready', delta: null });
    expect(machine.update(hand(180, 0.2, 0.8), 180)).toEqual({ state: 'ready', delta: null });
    machine.update(hand(210, 0.3), 210);
    expect(machine.update(hand(240, 0.2), 240).state).toBe('ready');
    machine.update(hand(270, 0.6), 270);
    expect(machine.update(hand(300, 0.2, 0.3), 300)).toEqual({ state: 'engaged', delta: null });
  });

  it('expires a stalled feed and treats a degenerate palm as lost tracking', () => {
    const machine = new PinchMachine();
    machine.update(hand(0, 0.6), 0);
    machine.update(hand(30, 0.2), 30);
    expect(machine.expire(180).state).toBe('engaged');
    expect(machine.expire(181)).toEqual({ state: 'lost', delta: null });
    expect(machine.update(hand(200, 0.2), 200).state).toBe('ready');
    expect(
      machine.update(
        { landmarks: Array.from({ length: 21 }, () => ({ x: 0, y: 0 })), aspectRatio: 1, t: 230 },
        230,
      ),
    ).toEqual({ state: 'lost', delta: null });
  });

  it('disarms across a frame gap even without an intervening expiry poll', () => {
    const machine = new PinchMachine({ engage: 0.2, release: 0.5 });
    machine.update(hand(0, 0.6), 0);
    expect(machine.update(hand(30, 0.25), 30).state).toBe('ready');
    expect(machine.update(hand(60, 0.1), 60).state).toBe('engaged');
    expect(machine.update(hand(211, 0.1, 0.8), 211)).toEqual({ state: 'ready', delta: null });
  });
});
