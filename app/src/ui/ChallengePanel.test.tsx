import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Command } from '../domain/commands';
import { INITIAL_STUDIO_STATE } from '../domain/defaults';
import { reduce } from '../domain/reducer';
import type { ChallengeId } from '../domain/state';
import { createStore } from '../store/createStore';
import { StudioStoreContext } from '../store/useStudio';
import type { HelpReason } from '../tutor/types';
import { ChallengePanel } from './ChallengePanel';

function renderOffer(reason: HelpReason, challengeId: ChallengeId = 'shadowTarget') {
  const state = reduce(
    INITIAL_STUDIO_STATE,
    { type: 'setMode', mode: 'challenge', challengeId },
    0,
  );
  const store = createStore(
    { ...state, tutor: { ...state.tutor, helpOffer: { reason, at: 45_000 } } },
    reduce,
    () => 45_000,
  );
  const dispatch = vi.fn(store.dispatch);
  render(
    <StudioStoreContext.Provider value={store}>
      <ChallengePanel dispatch={dispatch} />
    </StudioStoreContext.Provider>,
  );
  return { dispatch, store };
}

describe('challenge help offer', () => {
  afterEach(cleanup);

  it.each([
    ['failedChecks', 'Three recent misses. Want help?'],
    ['resets', 'Several restarts. Want help?'],
    ['idle', 'Taking a break? Need help?'],
  ] as const)('gives a polite explanation for %s', (reason, text) => {
    renderOffer(reason);
    const status = screen.getByRole('status', { name: 'Help offer' });
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(status).toHaveTextContent(text);
    expect(within(status).queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show the reference' })).not.toBeInTheDocument();
  });

  it.each([
    ['Show the reference', { type: 'setReferencePreview', on: true }],
    [
      'Try the recommended challenge',
      { type: 'setMode', mode: 'challenge', challengeId: 'shadowTarget' },
    ],
    ['Show answer', { type: 'tutorRevealCorrection' }],
    ['Dismiss', undefined],
  ] satisfies [string, Command | undefined][])(
    '%s dismisses with a cooldown and applies its action',
    (name, action) => {
      const { dispatch, store } = renderOffer('idle', 'matchLight');
      const button = screen.getByRole('button', { name });
      button.focus();
      fireEvent.click(button);

      const commands: Command[] = [{ type: 'dismissHelp' }];
      if (action) commands.push(action);
      expect(dispatch.mock.calls).toEqual(commands.map((command) => [command]));
      expect(store.getState().tutor.helpCooldownUntil).toBe(165_000);
      expect(store.getState().tutor.helpOffer).toBeNull();
      if (action?.type === 'setMode') expect(screen.getByRole('combobox')).toHaveFocus();
      else
        expect(
          screen.getByRole('button', {
            name: action?.type === 'setReferencePreview' ? 'Back to Current' : 'Check',
          }),
        ).toHaveFocus();
    },
  );

  it('shows the requested correction immediately, without attempt feedback', () => {
    renderOffer('idle');
    fireEvent.click(screen.getByRole('button', { name: 'Show answer' }));
    const correction = within(screen.getByRole('status', { name: 'Requested correction' }));
    expect(correction.getByRole('heading', { name: 'Answer' })).toBeVisible();
    expect(correction.getByText(/Increase Direction by 155°.*Decrease Height by 5°/)).toBeVisible();
    expect(screen.getByRole('status', { name: 'Challenge result' })).toBeEmptyDOMElement();
  });
});
