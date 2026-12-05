import { toleranceFor } from '../tutor/adaptation';
import { recordAttempt } from '../tutor/attempts';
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
  if (source === 'gesture' && state.gesture !== 'engaged') return state;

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
  if ('source' in command && command.source === 'sweep' && !state.sweep.playing) return state;
  switch (command.type) {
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
          mode: 'explore',
          challengeId: null,
          referencePreview: false,
          challengeResult: null,
        };
      }

      if (!command.challengeId) return state;
      return {
        ...state,
        ...CHALLENGE_SETUPS[command.challengeId].start,
        mode: 'challenge',
        challengeId: command.challengeId,
        referencePreview: false,
        challengeResult: null,
        sweep: stopSweep(state.sweep),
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
      return { ...state, ...CHALLENGE_SETUPS[state.challengeId].start, challengeResult: null };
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
      return state.tutor === INITIAL_TUTOR_STATE ? state : { ...state, tutor: INITIAL_TUTOR_STATE };
    case 'tutorLoad': {
      const mastery = loadMastery(state.tutor.mastery, command.mastery);
      return mastery === state.tutor.mastery
        ? state
        : { ...state, tutor: { ...state.tutor, mastery } };
    }
  }
}
