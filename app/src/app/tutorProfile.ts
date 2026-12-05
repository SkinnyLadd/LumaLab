import type { StudioStore } from '../store/createStore';
import { INITIAL_TUTOR_STATE } from '../tutor/learnerModel';
import { parseProfile, PROFILE_KEY, serializeProfile } from '../tutor/profile';

type GetStorage = () => Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function bindTutorProfile(store: StudioStore, getStorage: GetStorage): () => void {
  try {
    const mastery = parseProfile(getStorage().getItem(PROFILE_KEY));
    if (mastery) store.dispatch({ type: 'tutorLoad', mastery });
  } catch {
    // The storage getter and methods can throw when browser storage is blocked.
  }

  let previous = store.getState().tutor.mastery;
  return store.subscribe(() => {
    const { mastery } = store.getState().tutor;
    if (mastery === previous) return;
    previous = mastery;
    // Forget uses the initial slice and removes the profile separately.
    if (mastery === INITIAL_TUTOR_STATE.mastery) return;
    try {
      getStorage().setItem(PROFILE_KEY, serializeProfile(mastery));
    } catch {
      // The current session can still learn when saving is unavailable.
    }
  });
}

export function forgetTutorProfile(store: StudioStore, getStorage: GetStorage): boolean {
  store.dispatch({ type: 'tutorForget' });
  try {
    getStorage().removeItem(PROFILE_KEY);
    return true;
  } catch {
    return false;
  }
}
