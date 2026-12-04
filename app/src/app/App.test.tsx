import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { INITIAL_STUDIO_STATE } from '../domain/defaults';
import type { StudioRenderer } from '../graphics/StudioRenderer';
import * as studioStore from '../store/createStore';
import { App } from './App';

const mockRenderer = vi.hoisted(() => ({
  mount: vi.fn<(...args: ConstructorParameters<typeof StudioRenderer>) => void>(),
  update: vi.fn(),
  dispose: vi.fn(),
}));

vi.mock('../graphics/StudioRenderer', () => ({
  StudioRenderer: class {
    update = mockRenderer.update;
    dispose = mockRenderer.dispose;

    constructor(...args: ConstructorParameters<typeof StudioRenderer>) {
      mockRenderer.mount(...args);
    }
  },
}));

describe('App studio composition', () => {
  beforeEach(() => vi.clearAllMocks());

  it('mounts on the canvas, wires picks and sweep ticks to the store, and unsubscribes on unmount', () => {
    const createStore = vi.spyOn(studioStore, 'createStore');
    const { unmount } = render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: 'LumaLab' })).toBeInTheDocument();
    const store = createStore.mock.results[0]?.value as studioStore.StudioStore | undefined;
    const [canvas, callbacks] = mockRenderer.mount.mock.lastCall ?? [];
    expect(canvas).toBe(screen.getByLabelText('3D studio'));
    expect(mockRenderer.update).toHaveBeenCalledExactlyOnceWith(INITIAL_STUDIO_STATE);
    if (!store || !callbacks) throw new Error('Expected the studio to mount');

    callbacks.onPick('cube');
    expect(mockRenderer.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ selectedObjectId: 'cube' }),
    );
    store.dispatch({ type: 'playSweep' });
    callbacks.onSweepTick(90);
    expect(store.getState().sweep.playing).toBe(true);
    expect(mockRenderer.update).toHaveBeenLastCalledWith(
      expect.objectContaining({
        light: { ...INITIAL_STUDIO_STATE.light, azimuthDeg: 90 },
      }),
    );

    unmount();
    expect(mockRenderer.dispose).toHaveBeenCalledTimes(1);
    const updates = mockRenderer.update.mock.calls.length;
    store.dispatch({ type: 'resetView' });
    expect(mockRenderer.update).toHaveBeenCalledTimes(updates);
    createStore.mockRestore();
  });

  it('shows the renderer error as a readable alert', () => {
    render(<App />);
    const callbacks = mockRenderer.mount.mock.lastCall?.[1];
    act(() =>
      callbacks?.onError({ code: 'context-lost', message: 'Reload to reopen the studio.' }),
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Reload to reopen the studio.');
    expect(screen.getByLabelText('3D studio')).not.toBeVisible();
  });
});
