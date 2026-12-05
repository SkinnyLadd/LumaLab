/** Illustration coordinates from the approved landing design, in SVG units. */
export function sceneAt(progress: number) {
  const t = Math.min(1, Math.max(0, progress));
  const lift = Math.sin(Math.PI * t);
  const sunX = 150 + t * 1140;
  const sunY = 960 - lift * 360;

  // Offset each shadow away from the sun. A higher light pulls the shadows
  // in and shortens them. These ellipses illustrate direction and length.
  const shadows = [560, 730, 900].map((x) => {
    const offset = (x - sunX) * (0.9 - lift * 0.55);
    return { cx: x + offset / 2, cy: 1004, rx: 54 + Math.abs(offset) / 2, ry: 16 };
  });

  return { sunX, sunY, poolCx: (0.1 + t * 0.8).toFixed(2), shadows };
}
