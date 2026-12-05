import { describe, expect, it } from 'vitest';
import { CHALLENGE_SETUPS } from '../domain/challenges';
import type { Command } from '../domain/commands';
import { INITIAL_STUDIO_STATE } from '../domain/defaults';
import { reduce } from '../domain/reducer';
import type { ChallengeId, LightState, SurfaceState } from '../domain/state';
import { cueFor } from './cues';

const check = { type: 'checkChallenge' } as const;
const reset = { type: 'resetChallenge' } as const;
const none = { kind: 'none' } as const;

function start(challengeId: ChallengeId, ...commands: Command[]) {
  let state = reduce(INITIAL_STUDIO_STATE, { type: 'setMode', mode: 'challenge', challengeId }, 0);
  for (const command of commands) state = reduce(state, command, 0);
  return state;
}

function aim(azimuthDeg: number, elevationDeg: number): Command {
  return { type: 'setLightDirection', azimuthDeg, elevationDeg, source: 'ui' };
}

describe('cueFor', () => {
  it('waits for level 1 and stays active at level 2 and after edits', () => {
    const first = start('shadowTarget', check);
    expect(cueFor(first)).toEqual(none);
    const second = reduce(first, check, 1);
    const direction = { kind: 'shadowRay', control: 'direction' };
    expect(cueFor(second)).toEqual(direction);
    const third = reduce(second, check, 2);
    expect(cueFor(third)).toEqual(direction);
    const edited = reduce(third, aim(90, 45), 3);
    expect(edited.challengeResult).toBeNull();
    expect(cueFor(edited)).toEqual(direction);
  });

  it.each([
    [45, 45, 'direction'],
    [197, 70, 'height'],
  ])('uses the greater absolute shadow error at %s° and %s°', (azimuth, elevation, control) => {
    expect(cueFor(start('shadowTarget', aim(azimuth, elevation), check, check))).toEqual({
      kind: 'shadowRay',
      control,
    });
  });

  const { light: referenceLight } = CHALLENGE_SETUPS.matchLight.reference;
  it.each<[Partial<LightState>, string[]]>([
    [{ azimuthDeg: 45 }, ['direction']],
    [{ elevationDeg: 45 }, ['height']],
    [{ intensity: 1 }, ['brightness']],
    [{ azimuthDeg: 45, intensity: 1 }, ['direction', 'brightness']],
  ])('uses the light tolerances for %o', (changes, controls) => {
    const { azimuthDeg, elevationDeg, intensity } = { ...referenceLight, ...changes };
    const state = start(
      'matchLight',
      aim(azimuthDeg, elevationDeg),
      { type: 'setIntensity', intensity, source: 'ui' },
      check,
      check,
    );
    expect(cueFor(state)).toEqual({ kind: 'matchLight', controls });
  });

  it.each<[SurfaceState, string[]]>([
    [{ shading: 'phong', finish: 'matte' }, ['shading']],
    [{ shading: 'flat', finish: 'glossy' }, ['finish']],
    [{ shading: 'phong', finish: 'glossy' }, ['shading', 'finish']],
  ])('uses the sphere’s mismatched settings for %o', ({ shading, finish }, controls) => {
    const state = start(
      'reproduceSurface',
      { type: 'setShading', id: 'sphere', shading },
      { type: 'setFinish', id: 'sphere', finish },
      check,
      check,
    );
    expect(cueFor(state)).toEqual({ kind: 'surface', controls });
  });

  it.each([
    ['shadowTarget', { kind: 'shadowRay', control: 'direction' }],
    ['matchLight', { kind: 'matchLight', controls: ['direction', 'height', 'brightness'] }],
    ['reproduceSurface', { kind: 'surface', controls: ['shading', 'finish'] }],
  ] as const)('uses defaults when idle help is offered before checking %s', (id, expected) => {
    const initial = start(id);
    expect(cueFor(initial)).toEqual(none);
    const onOffer = reduce(initial, { type: 'tutorTick' }, 45_000);
    expect(onOffer.tutor.helpOffer?.reason).toBe('idle');
    expect(cueFor(onOffer)).toEqual(expected);
    expect(cueFor(reduce(onOffer, { type: 'dismissHelp' }, 45_000))).toEqual(none);
  });

  it('uses the latest metrics when help is offered after a level 0 failure', () => {
    const first = start('shadowTarget', aim(197, 70), check);
    const offered = reduce(first, { type: 'tutorTick' }, 45_000);
    expect(cueFor(offered)).toEqual({ kind: 'shadowRay', control: 'height' });
  });

  it('keeps a passed run cue-free through subsequent edits, failures and offers', () => {
    const passed = start('shadowTarget', check, check, aim(200, 40), check);
    expect(passed.challengeResult?.passed).toBe(true);
    expect(cueFor(passed)).toEqual(none);
    const wrong = reduce(passed, aim(45, 45), 1);
    const first = reduce(wrong, check, 2);
    const second = reduce(first, check, 3);
    expect(second.tutor.helpOffer).not.toBeNull();
    expect(cueFor(second)).toEqual(none);
  });

  it.each([
    reset,
    { type: 'setMode', mode: 'challenge', challengeId: 'shadowTarget' },
  ] satisfies Command[])(
    'clears on $type until a new check qualifies, even at the same clock time',
    (restart) => {
      const before = start('shadowTarget', check, check);
      const restarted = reduce(before, restart, 0);
      expect(restarted.tutor.log).toBe(before.tutor.log);
      expect(cueFor(restarted)).toEqual(none);
      const moved = reduce(restarted, aim(90, 45), 0);
      expect(cueFor(moved)).toEqual(none);
      expect(cueFor(reduce(moved, check, 0))).toEqual({ kind: 'shadowRay', control: 'direction' });
    },
  );

  it('clears an old offer on reset and accepts a new offer from repeated resets', () => {
    const idle = reduce(start('shadowTarget'), { type: 'tutorTick' }, 45_000);
    const restarted = reduce(idle, reset, 45_000);
    expect(restarted.tutor.helpOffer).toBe(idle.tutor.helpOffer);
    expect(cueFor(restarted)).toEqual(none);

    const fresh = start('shadowTarget', reset, reset, reset);
    expect(fresh.tutor.helpOffer?.reason).toBe('resets');
    expect(cueFor(fresh)).toEqual({ kind: 'shadowRay', control: 'direction' });
  });

  it('does not use the previous challenge’s attempt or cue while exploring', () => {
    const active = start('matchLight', check, check);
    const explore = reduce(active, { type: 'setMode', mode: 'explore' }, 1);
    expect(cueFor(explore)).toEqual(none);
    const other = reduce(
      active,
      { type: 'setMode', mode: 'challenge', challengeId: 'shadowTarget' },
      1,
    );
    expect(cueFor(other)).toEqual(none);
    expect(
      cueFor(reduce(other, { type: 'setMode', mode: 'challenge', challengeId: 'matchLight' }, 2)),
    ).toEqual(none);
  });

  it('hides guidance in reference preview and restores it when current is shown again', () => {
    const active = start('matchLight', check, check);
    const preview = reduce(active, { type: 'setReferencePreview', on: true }, 1);
    expect(cueFor(preview)).toEqual(none);
    expect(cueFor(reduce(preview, { type: 'setReferencePreview', on: false }, 2))).toEqual(
      cueFor(active),
    );
  });
});
