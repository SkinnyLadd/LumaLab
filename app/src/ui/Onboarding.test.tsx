import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { ONBOARDING_KEY, Onboarding } from './Onboarding';

// jsdom lacks dialog methods. Chromium covers native modality and Escape.
beforeAll(() => {
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.open = true;
    },
    close(this: HTMLDialogElement) {
      this.open = false;
    },
  });
});

beforeEach(() => window.localStorage.clear());

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

afterAll(() => {
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'close');
});

it('opens on the first visit, persists dismissal, and reopens from Guide', () => {
  const firstVisit = render(<Onboarding />, { reactStrictMode: true });
  const dialog = screen.getByRole('dialog', { name: 'Studio guide' });
  expect(within(dialog).getByRole('button', { name: /Start exploring|Close guide/ })).toHaveFocus();
  const steps = within(dialog).getByRole('list', { name: 'Guide steps' });
  expect(within(steps).getAllByRole('listitem')).toHaveLength(3);
  fireEvent.click(within(dialog).getByRole('button', { name: 'Start exploring' }));
  expect(dialog).not.toHaveAttribute('open');
  expect(window.localStorage.getItem(ONBOARDING_KEY)).toBe('dismissed');
  expect(screen.getByRole('button', { name: 'Guide' })).toHaveFocus();

  firstVisit.unmount();
  render(<Onboarding />);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  const guide = screen.getByRole('button', { name: 'Guide' });
  fireEvent.click(guide);
  const reopened = screen.getByRole('dialog', { name: 'Studio guide' });
  expect(
    within(reopened).getByRole('button', { name: /Start exploring|Close guide/ }),
  ).toHaveFocus();
  fireEvent(reopened, new Event('cancel', { cancelable: true }));
  expect(reopened).not.toHaveAttribute('open');
  expect(guide).toHaveFocus();
});

it.each(['getter', 'methods'])('still opens and dismisses when storage %s throw', (failure) => {
  const blocked = () => {
    throw new DOMException('Storage blocked', 'SecurityError');
  };
  if (failure === 'getter') {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(blocked);
  } else {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
  }
  render(<Onboarding />);
  const dialog = screen.getByRole('dialog', { name: 'Studio guide' });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Start exploring' }));
  expect(dialog).not.toHaveAttribute('open');
  const guide = screen.getByRole('button', { name: 'Guide' });
  expect(guide).toHaveFocus();
  fireEvent.click(guide);
  expect(dialog).toHaveAttribute('open');
});
