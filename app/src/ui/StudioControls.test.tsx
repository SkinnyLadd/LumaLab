import { act, cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { Command } from '../domain/commands';
import { INITIAL_STUDIO_STATE } from '../domain/defaults';
import { reduce } from '../domain/reducer';
import type { ChallengeId } from '../domain/state';
import { GestureController } from '../input/gesture/gestureController';
import { createStore } from '../store/createStore';
import { StudioStoreContext } from '../store/useStudio';
import { StudioControls } from './StudioControls';
import { StudioStatus } from './StudioStatus';

const check = { type: 'checkChallenge' } as const;

function renderChallenge(challengeId: ChallengeId) {
  const store = createStore(INITIAL_STUDIO_STATE, reduce, () => 0);
  store.dispatch({ type: 'setMode', mode: 'challenge', challengeId });
  render(
    <StudioStoreContext.Provider value={store}>
      <StudioControls
        tab={challengeId === 'reproduceSurface' ? 'Surface' : 'Light'}
        onTab={vi.fn()}
        yaw={0}
        store={store}
        gesture={new GestureController(store)}
      />
      <StudioStatus />
    </StudioStoreContext.Provider>,
  );
  return (...commands: Command[]) => act(() => commands.forEach(store.dispatch));
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('highlights the Light panel and updates the polite cue only once through light edits', () => {
  vi.useFakeTimers();
  const dispatch = renderChallenge('shadowTarget');
  const light = screen.getByRole('tabpanel', { name: 'Light' });
  const live = document.querySelector('.studio-status');
  const cue = live?.querySelector('.sr-only');
  if (!cue) throw new Error('Expected a cue child of the live region');
  expect(live).toHaveAttribute('aria-live', 'polite');
  expect(live?.firstElementChild).toHaveAttribute('aria-atomic', 'true');
  expect(cue).toHaveAttribute('aria-atomic', 'true');
  const observer = new MutationObserver(() => undefined);
  observer.observe(cue, { childList: true, characterData: true, subtree: true });

  dispatch(check);
  expect(light).not.toHaveAttribute('data-cued');
  expect(observer.takeRecords()).toHaveLength(0);
  dispatch(check);
  expect(light).toHaveAttribute('data-cued', 'true');
  expect(within(light).getByText('Try turning the lamp')).toBeVisible();
  expect(light.querySelector('.lighting-plot')).toHaveAttribute('data-cued', 'true');
  expect(cue).toHaveTextContent('Try turning the lamp');
  expect(observer.takeRecords()).toHaveLength(1);

  dispatch({ type: 'setLightDirection', azimuthDeg: 200, elevationDeg: 40, source: 'ui' });
  act(() => vi.advanceTimersByTime(500));
  expect(live).toHaveTextContent('Direction 200°');
  expect(observer.takeRecords()).toHaveLength(0);
  expect(light).toHaveAttribute('data-cued', 'true');
  dispatch(check);
  expect(light).not.toHaveAttribute('data-cued');
  expect(cue).toBeEmptyDOMElement();
  observer.disconnect();
});

it('spots a brightness-only mismatch and hides the label during reference preview', () => {
  const dispatch = renderChallenge('matchLight');
  dispatch(
    { type: 'setLightDirection', azimuthDeg: 300, elevationDeg: 30, source: 'ui' },
    check,
    check,
  );
  const light = screen.getByRole('tabpanel', { name: 'Light' });
  const brightness = within(light).getByRole('slider', { name: 'Brightness' });
  const height = within(light).getByRole('slider', { name: 'Height' });
  expect(within(light).getByText('Check the brightness')).toBeVisible();
  expect(brightness.closest('.light-fader')).toHaveAttribute('data-cued', 'true');
  expect(height.closest('.light-fader')).not.toHaveAttribute('data-cued');
  dispatch({ type: 'setReferencePreview', on: true });
  expect(light).not.toHaveAttribute('data-cued');
  expect(within(light).queryByText('Check the brightness')).not.toBeInTheDocument();
});

it('points to the sphere first and then outlines only its mismatched surface controls', () => {
  const dispatch = renderChallenge('reproduceSurface');
  dispatch({ type: 'setShading', id: 'sphere', shading: 'flat' }, check, check);
  const surface = screen.getByRole('tabpanel', { name: 'Surface' });
  expect(surface).toHaveAttribute('data-cued', 'true');
  expect(within(surface).getByText('Look at the sphere’s finish')).toBeVisible();
  expect(screen.getByRole('tab', { name: 'Surface' })).toHaveAttribute('data-cued', 'true');
  expect(
    within(surface).getByRole('group', { name: 'Finish' }).querySelector('.segments'),
  ).toHaveAttribute('data-cued', 'true');
  expect(
    within(surface).getByRole('group', { name: 'Shading' }).querySelector('.segments'),
  ).not.toHaveAttribute('data-cued');
});
