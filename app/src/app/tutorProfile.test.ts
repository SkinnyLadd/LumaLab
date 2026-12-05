import { expect, it, vi } from 'vitest';
import { INITIAL_STUDIO_STATE } from '../domain/defaults';
import { reduce } from '../domain/reducer';
import { createStore } from '../store/createStore';
import { parseProfile, PROFILE_KEY, serializeProfile } from '../tutor/profile';
import { bindTutorProfile, forgetTutorProfile } from './tutorProfile';

const createStudio = () => createStore(INITIAL_STUDIO_STATE, reduce, () => 0);

it('loads and saves only mastery, removes it on forget, and unsubscribes', () => {
  const store = createStudio();
  const mastery = { direction: 0.7, intensity: 0.35, specular: 0.2, shading: 0.4 };
  const values = new Map([[PROFILE_KEY, serializeProfile(mastery)]]);
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: vi.fn((key: string, value: string) => values.set(key, value)),
    removeItem: (key: string) => values.delete(key),
  };
  const getStorage = () => storage;
  const unbind = bindTutorProfile(store, getStorage);
  expect(store.getState().tutor.mastery).toEqual(mastery);
  expect(storage.setItem).not.toHaveBeenCalled();
  store.dispatch({ type: 'setMode', mode: 'challenge', challengeId: 'shadowTarget' });
  expect(storage.setItem).not.toHaveBeenCalled();
  store.dispatch({ type: 'checkChallenge' });
  expect(values.get(PROFILE_KEY)).toBe(serializeProfile(store.getState().tutor.mastery));
  expect(forgetTutorProfile(store, getStorage)).toBe(true);
  expect(values.has(PROFILE_KEY)).toBe(false);
  expect(storage.setItem).toHaveBeenCalledTimes(1);
  expect(store.getState().tutor).toEqual({ ...INITIAL_STUDIO_STATE.tutor, lastActivityAt: 0 });
  unbind();
  store.dispatch({ type: 'checkChallenge' });
  expect(storage.setItem).toHaveBeenCalledTimes(1);
});

it.each(['unavailable getter', 'unavailable methods'])('learns with %s', (failure) => {
  const unavailable = () => {
    throw new Error('Browser storage is blocked');
  };
  const getStorage =
    failure === 'unavailable getter'
      ? unavailable
      : () => ({ getItem: unavailable, setItem: unavailable, removeItem: unavailable });
  const store = createStudio();
  const unbind = bindTutorProfile(store, getStorage);
  expect(store.getState().tutor.mastery.direction).toBe(0.2);
  store.dispatch({ type: 'setMode', mode: 'challenge', challengeId: 'shadowTarget' });
  store.dispatch({ type: 'checkChallenge' });
  expect(store.getState().tutor.mastery.direction).toBeLessThan(0.2);
  expect(forgetTutorProfile(store, getStorage)).toBe(false);
  expect(store.getState().tutor).toEqual({ ...INITIAL_STUDIO_STATE.tutor, lastActivityAt: 0 });
  unbind();
});

it('leaves a corrupt profile unread and removes it on forget even at initial mastery', () => {
  const store = createStudio();
  const storage = { getItem: () => '{broken', setItem: vi.fn(), removeItem: vi.fn() };
  const getStorage = () => storage;
  const unbind = bindTutorProfile(store, getStorage);
  expect(parseProfile(storage.getItem())).toBeNull();
  expect(store.getState().tutor).toBe(INITIAL_STUDIO_STATE.tutor);
  expect(forgetTutorProfile(store, getStorage)).toBe(true);
  expect(storage.removeItem).toHaveBeenCalledExactlyOnceWith(PROFILE_KEY);
  unbind();
});
