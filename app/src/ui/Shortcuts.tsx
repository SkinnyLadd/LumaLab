export function Shortcuts() {
  return (
    <details className="shortcuts">
      <summary>Keyboard shortcuts</summary>
      <p>
        Sliders, radio buttons, lists, and text fields keep their own keys. Light shortcuts work in
        Current view.
      </p>
      <ul>
        <li>
          <span>
            <kbd>←</kbd> <kbd>→</kbd>
          </span>{' '}
          Adjust azimuth by 5°
        </li>
        <li>
          <span>
            <kbd>↑</kbd> <kbd>↓</kbd>
          </span>{' '}
          Adjust elevation by 5°
        </li>
        <li>
          <span>
            <kbd>+</kbd> <kbd>−</kbd>
          </span>{' '}
          Adjust intensity by 0.1×
        </li>
        <li>
          <span>
            <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd>
          </span>{' '}
          Select sphere, cube, or torus knot
        </li>
        <li>
          <span>
            <kbd>0</kbd> <kbd>Esc</kbd>
          </span>{' '}
          Clear selection
        </li>
        <li>
          <span>
            <kbd>R</kbd>
          </span>{' '}
          Reset view
        </li>
      </ul>
    </details>
  );
}
