import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { INITIAL_STUDIO_STATE } from '../domain/defaults';
import { reduce } from '../domain/reducer';
import { createStore } from '../store/createStore';
import { StudioStoreContext } from '../store/useStudio';
import { LightTypeControls } from './LightTypeControls';
import { SurfaceControls } from './SurfaceControls';

function renderControls() {
  const store = createStore(INITIAL_STUDIO_STATE, reduce, () => 0);
  const dispatch = vi.spyOn(store, 'dispatch');
  render(
    <StudioStoreContext.Provider value={store}>
      <SurfaceControls dispatch={store.dispatch} />
      <LightTypeControls dispatch={store.dispatch} />
    </StudioStoreContext.Provider>,
  );
  return { store, dispatch };
}

afterEach(cleanup);

describe('T4 studio controls', () => {
  it('shows the selection prompt in place of radios when nothing is selected', () => {
    const { store } = renderControls();
    const surface = within(screen.getByRole('group', { name: 'Surface' }));
    expect(surface.getByText('Select an object to change its surface')).toBeVisible();
    expect(surface.queryByRole('radio')).not.toBeInTheDocument();

    act(() => store.dispatch({ type: 'selectObject', id: 'sphere' }));
    expect(surface.queryByText('Select an object to change its surface')).not.toBeInTheDocument();
    act(() => store.dispatch({ type: 'selectObject', id: null }));
    expect(surface.getByText('Select an object to change its surface')).toBeVisible();
    expect(surface.queryByRole('radio')).not.toBeInTheDocument();
  });

  it('dispatches each surface choice to the selected object and reflects external changes', () => {
    const { store, dispatch } = renderControls();
    act(() => store.dispatch({ type: 'selectObject', id: 'sphere' }));
    const shading = within(screen.getByRole('group', { name: 'Shading' }));
    const finish = within(screen.getByRole('group', { name: 'Finish' }));
    expect(shading.getByRole('radio', { name: 'Phong' })).toBeChecked();
    expect(finish.getByRole('radio', { name: 'Glossy' })).toBeChecked();

    for (const label of ['Flat', 'Gouraud', 'Phong', 'PBR']) {
      const radio = shading.getByRole('radio', { name: label });
      expect(radio).toHaveAccessibleDescription(/\S/);
      fireEvent.click(radio);
      expect(dispatch).toHaveBeenLastCalledWith({
        type: 'setShading',
        id: 'sphere',
        shading: label.toLowerCase(),
      });
      expect(radio).toBeChecked();
    }
    for (const label of ['Matte', 'Glossy']) {
      const radio = finish.getByRole('radio', { name: label });
      expect(radio).toHaveAccessibleDescription(/\S/);
      fireEvent.click(radio);
      expect(dispatch).toHaveBeenLastCalledWith({
        type: 'setFinish',
        id: 'sphere',
        finish: label.toLowerCase(),
      });
      expect(radio).toBeChecked();
    }

    act(() => {
      store.dispatch({ type: 'setShading', id: 'cube', shading: 'gouraud' });
      store.dispatch({ type: 'setFinish', id: 'cube', finish: 'matte' });
      store.dispatch({ type: 'selectObject', id: 'cube' });
    });
    expect(shading.getByRole('radio', { name: 'Gouraud' })).toBeChecked();
    expect(finish.getByRole('radio', { name: 'Matte' })).toBeChecked();
    act(() => store.dispatch({ type: 'selectObject', id: 'sphere' }));
    expect(shading.getByRole('radio', { name: 'PBR' })).toBeChecked();
    expect(finish.getByRole('radio', { name: 'Glossy' })).toBeChecked();
  });

  it('dispatches each light type and follows light type changes from the store', () => {
    const { store, dispatch } = renderControls();
    const group = within(screen.getByRole('group', { name: 'Light type' }));
    expect(group.getByRole('radio', { name: 'Spot' })).toBeChecked();
    for (const label of ['Point', 'Sun', 'Spot']) {
      const radio = group.getByRole('radio', { name: label });
      fireEvent.click(radio);
      expect(dispatch).toHaveBeenLastCalledWith({
        type: 'setLightType',
        lightType: label === 'Sun' ? 'directional' : label.toLowerCase(),
      });
      expect(radio).toBeChecked();
    }
    act(() => store.dispatch({ type: 'setLightType', lightType: 'directional' }));
    expect(group.getByRole('radio', { name: 'Sun' })).toBeChecked();
  });
});
