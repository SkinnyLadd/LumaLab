import type { StudioStore } from '../store/createStore';
import { keyToCommand } from './keyboard';

const INPUTS_THAT_KEEP_KEYS = new Set([
  'date',
  'datetime-local',
  'email',
  'month',
  'number',
  'password',
  'radio',
  'range',
  'search',
  'tel',
  'text',
  'time',
  'url',
  'week',
]);

function keepsKeys(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target instanceof HTMLInputElement && INPUTS_THAT_KEEP_KEYS.has(target.type)) return true;
  const editable = target
    .closest('[contenteditable]')
    ?.getAttribute('contenteditable')
    ?.toLowerCase();
  return (
    (target instanceof HTMLElement && target.isContentEditable) ||
    !!target.closest(
      'select, textarea, [role="slider"], [role="tablist"], .progress-content, dialog[open]',
    ) ||
    editable === '' ||
    editable === 'true' ||
    editable === 'plaintext-only'
  );
}

export function bindKeyboardShortcuts(store: StudioStore): () => void {
  function handleKeyDown(event: KeyboardEvent) {
    if (event.defaultPrevented || event.isComposing || keepsKeys(event.target)) return;

    const { light, referencePreview } = store.getState();
    const command = keyToCommand(event, light.intensity);
    if (!command) return;
    if (referencePreview && (command.type === 'nudgeLight' || command.type === 'setIntensity'))
      return;

    event.preventDefault();
    store.dispatch(command);
  }

  window.addEventListener('keydown', handleKeyDown);
  return () => window.removeEventListener('keydown', handleKeyDown);
}
