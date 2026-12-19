import { toleranceFor } from '../tutor/adaptation';
import { recordAttempt } from '../tutor/attempts';
import { cueBoundaryFor } from '../tutor/cues';
import { dismissHelp, evaluateHelp, recordReset } from '../tutor/help';
import { INITIAL_TUTOR_STATE, loadMastery } from '../tutor/learnerModel';
import { CHALLENGES, CHALLENGE_SETUPS } from './challenges';
import type { Command, InputSource } from './commands';
import { clampElevation, clampIntensity, normaliseAzimuth } from './geometry';
import type { LightState, StudioState } from './state';

function stopSweep(sweep: StudioState['sweep']): StudioState['sweep'] {
  if (!sweep.playing && sweep.startedAt === null) return sweep;
  return { ...sweep, playing: false, startedAt: null };
}

function updateLight(
  state: StudioState,
  changes: Partial<LightState>,
  source: InputSource,
): StudioState {
  if (source === 'gesture' && (state.gesture !== 'engaged' || state.referencePreview)) return state;

  const nextLight = { ...state.light, ...changes };
  const light =
    nextLight.azimuthDeg === state.light.azimuthDeg &&
    nextLight.elevationDeg === state.light.elevationDeg &&
    nextLight.intensity === state.light.intensity &&
    nextLight.type === state.light.type
      ? state.light
      : nextLight;
  const conventional = source === 'ui' || source === 'keyboard';
  const sweep = conventional ? stopSweep(state.sweep) : state.sweep;
  const gesture = conventional && state.gesture === 'engaged' ? 'ready' : state.gesture;
  if (light === state.light && sweep === state.sweep && gesture === state.gesture) return state;
  return {
    ...state,
    light,
    sweep,
    gesture,
    challengeResult:
      state.mode === 'challenge' && light !== state.light ? null : state.challengeResult,
  };
}

export function reduce(state: StudioState, command: Command, now: number): StudioState {
  const next = reduceStudio(state, command, now);
  const { tutor, challengeId } = next;
  if (next.mode !== 'challenge' || !challengeId) return next;

  if (command.type === 'tutorLoad') return next;
  if (command.type === 'setGestureStatus') return next;
  if ('source' in command && next.light === state.light && command.source === 'gesture')
    return next;
  if (command.type === 'setMode' && next === state) return state;
  const tick = command.type === 'tutorTick';
  const userActivity = !tick && !('source' in command && command.source === 'sweep');
  const lastActivityAt = userActivity ? now : tutor.lastActivityAt;
  const revealedCorrection =
    next.light !== state.light || next.surfaces !== state.surfaces
      ? null
      : tutor.revealedCorrection;
  const updated =
    lastActivityAt === tutor.lastActivityAt && revealedCorrection === tutor.revealedCorrection
      ? tutor
      : { ...tutor, lastActivityAt, revealedCorrection };

  // Forget starts a fresh idle interval. Mode changes start a new challenge
  // without immediately opening an offer based on earlier activity.
  const evaluated =
    command.type === 'tutorForget' || command.type === 'setMode'
      ? updated
      : evaluateHelp(updated, challengeId, now, tick);
  return evaluated === tutor ? next : { ...next, tutor: evaluated };
}

function reduceStudio(state: StudioState, command: Command, now: number): StudioState {
  if ('source' in command && command.source === 'sweep' && !state.sweep.playing) return state;
  switch (command.type) {
    case 'setGestureStatus':
      if (command.status === state.gesture) return state;
      return {
        ...state,
        gesture: command.status,
        sweep: command.status === 'engaged' ? stopSweep(state.sweep) : state.sweep,
      };
    case 'selectObject':
      if (command.id === state.selectedObjectId) return state;
      return { ...state, selectedObjectId: command.id };
    case 'setLightDirection':
      return updateLight(
        state,
        {
          azimuthDeg: normaliseAzimuth(command.azimuthDeg),
          elevationDeg: clampElevation(command.elevationDeg),
        },
        command.source,
      );
    case 'nudgeLight':
      return updateLight(
        state,
        {
          azimuthDeg: normaliseAzimuth(state.light.azimuthDeg + command.dAzimuthDeg),
          elevationDeg: clampElevation(state.light.elevationDeg + command.dElevationDeg),
        },
        command.source,
      );
    case 'setIntensity':
      return updateLight(state, { intensity: clampIntensity(command.intensity) }, command.source);
    case 'setLightType':
      return updateLight(state, { type: command.lightType }, 'ui');
    case 'setShading':
      if (command.shading === state.surfaces[command.id].shading) return state;
      return {
        ...state,
        challengeResult: state.mode === 'challenge' ? null : state.challengeResult,
        surfaces: {
          ...state.surfaces,
          [command.id]: { ...state.surfaces[command.id], shading: command.shading },
        },
      };
    case 'setFinish':
      if (command.finish === state.surfaces[command.id].finish) return state;
      return {
        ...state,
        challengeResult: state.mode === 'challenge' ? null : state.challengeResult,
        surfaces: {
          ...state.surfaces,
          [command.id]: { ...state.surfaces[command.id], finish: command.finish },
        },
      };
    case 'setMode': {
      if (command.mode === 'explore') {
        return {
          ...state,
          ...state.exploreSnapshot,
          exploreSnapshot: null,
          mode: 'explore',
          challengeId: null,
          referencePreview: false,
          challengeResult: null,
          tutor: {
            ...state.tutor,
            lastActivityAt: null,
            helpOffer: null,
            solved: false,
            revealedCorrection: null,
          },
        };
      }

      if (!command.challengeId) return state;
      return {
        ...state,
        ...CHALLENGE_SETUPS[command.challengeId].start,
        // Challenge-to-challenge navigation must keep the original Explore edits.
        exploreSnapshot:
          state.mode === 'explore'
            ? {
                light: state.light,
                surfaces: state.surfaces,
                selectedObjectId: state.selectedObjectId,
              }
            : state.exploreSnapshot,
        selectedObjectId: 'sphere',
        mode: 'challenge',
        challengeId: command.challengeId,
        referencePreview: false,
        challengeResult: null,
        sweep: stopSweep(state.sweep),
        tutor: {
          ...state.tutor,
          cueBoundary: cueBoundaryFor(state.tutor, command.challengeId),
          helpOffer: null,
          solved: false,
          revealedCorrection: null,
        },
      };
    }
    case 'setReferencePreview': {
      const challenge = state.challengeId && CHALLENGES[state.challengeId];
      if (!challenge || !challenge.reference || command.on === state.referencePreview) return state;
      return { ...state, referencePreview: command.on };
    }
    case 'playSweep':
      if (state.sweep.playing) return state;
      return {
        ...state,
        sweep: { playing: true, startedAt: now, startAzimuthDeg: state.light.azimuthDeg },
      };
    case 'pauseSweep': {
      if (!state.sweep.playing) return state;
      const next = updateLight(
        state,
        { azimuthDeg: normaliseAzimuth(command.azimuthDeg) },
        'sweep',
      );
      const sweep = stopSweep(next.sweep);
      return sweep === next.sweep ? next : { ...next, sweep };
    }
    case 'resetView':
      return { ...state, viewResetToken: state.viewResetToken + 1 };
    case 'resetChallenge':
      if (state.mode === 'explore' || !state.challengeId) return state;
      return {
        ...state,
        ...CHALLENGE_SETUPS[state.challengeId].start,
        selectedObjectId: 'sphere',
        referencePreview: false,
        challengeResult: null,
        tutor: {
          ...state.tutor,
          cueBoundary: cueBoundaryFor(state.tutor, state.challengeId),
          resets: recordReset(state.tutor.resets, now),
          solved: false,
          revealedCorrection: null,
        },
      };
    case 'checkChallenge': {
      if (state.mode === 'explore' || !state.challengeId) return state;
      const { challengeId, tutor } = state;
      const result = CHALLENGES[challengeId].check(state, toleranceFor(tutor, challengeId));
      return {
        ...state,
        challengeResult: result,
        tutor: recordAttempt(state, challengeId, result, now),
      };
    }
    case 'tutorForget':
      return state.tutor === INITIAL_TUTOR_STATE
        ? state
        : { ...state, challengeResult: null, tutor: INITIAL_TUTOR_STATE };
    case 'tutorTick':
      return state;
    case 'dismissHelp':
      return state.mode === 'challenge'
        ? { ...state, tutor: dismissHelp(state.tutor, now) }
        : state;
    case 'tutorRevealCorrection': {
      const { mode, challengeId, tutor } = state;
      if (mode !== 'challenge' || !challengeId) return state;
      const { feedback } = CHALLENGES[challengeId].check(state, toleranceFor(tutor, challengeId));
      return {
        ...state,
        tutor: { ...tutor, revealedCorrection: { challengeId, text: feedback } },
      };
    }
    case 'tutorLoad': {
      const mastery = loadMastery(state.tutor.mastery, command.mastery);
      return mastery === state.tutor.mastery
        ? state
        : { ...state, tutor: { ...state.tutor, mastery } };
    }
  }
}
