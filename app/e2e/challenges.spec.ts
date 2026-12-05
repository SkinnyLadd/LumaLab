import { expect, test } from '@playwright/test';
import type { Locator } from '@playwright/test';

// Run these software WebGL journeys in one worker to limit renderer contention.
test.describe.configure({ mode: 'default' });

async function setSlider(slider: Locator, target: number, min: number, max: number, step: number) {
  const box = await slider.boundingBox();
  if (!box) throw new Error('Expected a visible slider');
  await slider.click({
    position: { x: (box.width * (target - min)) / (max - min), y: box.height / 2 },
  });
  // A click gets close; native slider keys handle the remaining steps exactly.
  const steps = Math.round((target - Number(await slider.inputValue())) / step);
  for (let i = 0; i < Math.abs(steps); i++) {
    await slider.press(steps > 0 ? 'ArrowRight' : 'ArrowLeft');
  }
  await expect(slider).toHaveValue(String(target));
}

let errors: string[];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
});

test.afterEach(() => expect(errors).toEqual([]));

test('matches the reference light using the controls and keeps current values during preview', async ({
  page,
}) => {
  // Allow time for three native slider adjustments after the preview comparison.
  test.setTimeout(60_000);
  await page.goto('/');
  await expect(page.getByRole('img', { name: /lit by a movable light/ })).toBeVisible();
  await page.getByRole('radio', { name: 'Challenges' }).check();
  await page.getByRole('combobox', { name: 'Challenge' }).selectOption('matchLight');

  const azimuth = page.getByRole('slider', { name: 'Azimuth' });
  const elevation = page.getByRole('slider', { name: 'Elevation' });
  const intensity = page.getByRole('slider', { name: 'Intensity' });
  const result = page
    .getByRole('region', { name: 'Match the reference light' })
    .getByRole('status', { name: 'Challenge result' });
  await page.getByRole('radio', { name: 'Reference' }).check();
  await expect(azimuth).toBeDisabled();
  await expect(azimuth).toHaveValue('45');
  await expect(elevation).toHaveValue('45');
  await expect(intensity).toHaveValue('1');
  await page.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(result).toContainText('Failed');
  await page.getByRole('radio', { name: 'Current' }).check();
  await expect(azimuth).toBeEnabled();

  await setSlider(azimuth, 300, 0, 359, 1);
  await setSlider(elevation, 30, 10, 80, 1);
  await setSlider(intensity, 1.4, 0, 2, 0.05);
  await page.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(result).toContainText('Passed');
  await expect(result).toContainText('within the reference limits');

  await page.getByRole('button', { name: 'Reset view' }).click();
  await expect(azimuth).toHaveValue('300');
  await expect(elevation).toHaveValue('30');
  await expect(intensity).toHaveValue('1.4');
  await page.getByRole('button', { name: 'Reset challenge' }).click();
  await expect(azimuth).toHaveValue('45');
  await expect(elevation).toHaveValue('45');
  await expect(intensity).toHaveValue('1');
  await expect(result).toBeEmpty();
});

test('moves the sphere shadow into the target using the light sliders', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('img', { name: /lit by a movable light/ })).toBeVisible();
  await page.getByRole('radio', { name: 'Challenges' }).check();
  const check = page.getByRole('button', { name: 'Check', exact: true });
  const panel = page.getByRole('region', { name: 'Shadow target' });
  const result = panel.getByRole('status', { name: 'Challenge result' });
  await expect(panel).toContainText('ring on the ground');
  await check.click();
  await expect(result).toContainText('Hint 1 of 3. Shadows fall on the side opposite the light.');
  await check.click();
  await expect(result).toContainText('Hint 2 of 3.');
  await expect(result).toContainText('Lower the light.');
  await expect(result).toContainText('Failed');
  await setSlider(page.getByRole('slider', { name: 'Azimuth' }), 200, 0, 359, 1);
  await setSlider(page.getByRole('slider', { name: 'Elevation' }), 40, 10, 80, 1);
  await check.click();
  await expect(result).toContainText('Passed');
  await expect(result).toContainText('inside the ring');
});

test('reproduces the reference sphere surface using the surface controls', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('img', { name: /lit by a movable light/ })).toBeVisible();
  await page.getByRole('radio', { name: 'Challenges' }).check();
  await page.getByRole('combobox', { name: 'Challenge' }).selectOption('reproduceSurface');
  await page.getByRole('radio', { name: 'Sphere', exact: true }).check();
  const surface = page.getByRole('group', { name: 'Surface', exact: true });
  const spot = page.getByRole('radio', { name: 'Spot' });
  const flat = surface.getByRole('radio', { name: 'Flat' });
  const matte = surface.getByRole('radio', { name: 'Matte' });
  await page.getByRole('radio', { name: 'Reference' }).check();
  await expect(spot).toBeDisabled();
  await expect(flat).toBeDisabled();
  await expect(matte).toBeDisabled();
  await expect(surface.getByRole('radio', { name: 'Phong' })).toBeChecked();
  await expect(surface.getByRole('radio', { name: 'Glossy' })).toBeChecked();
  await page.getByRole('radio', { name: 'Current' }).check();
  await expect(spot).toBeEnabled();
  await flat.check();
  await matte.check();
  const panel = page.getByRole('region', { name: 'Reproduce the surface' });
  const tutor = page.getByRole('region', { name: 'Tutor' });
  const highlightMastery = tutor.getByRole('meter', { name: 'Specular highlights mastery' });
  await expect(highlightMastery).toHaveAttribute('aria-valuetext', '20%');
  await panel.getByRole('button', { name: 'Check', exact: true }).click();
  const result = panel.getByRole('status', { name: 'Challenge result' });
  await expect(result).toContainText('Passed');
  await expect(result).toContainText('The sphere matches the reference');
  await expect(highlightMastery).toHaveAttribute('aria-valuetext', '60%');
  await expect(tutor.getByText('60%', { exact: true })).toHaveCount(2);

  await page.reload();
  await expect(highlightMastery).toHaveAttribute('aria-valuetext', '60%');
  await tutor.getByRole('button', { name: 'Forget me' }).click();
  await expect(tutor.getByRole('status')).toContainText(
    'Tutor progress reset and saved profile removed.',
  );
  await expect(highlightMastery).toHaveAttribute('aria-valuetext', '20%');
  const profile = await page.evaluate(() => localStorage.getItem('lumalab.profile.v1'));
  expect(profile).toBeNull();
  await page.reload();
  await expect(highlightMastery).toHaveAttribute('aria-valuetext', '20%');
});

test('plays only on request with reduced motion and stops when a slider is changed', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.getByRole('img', { name: /lit by a movable light/ })).toBeVisible();
  const play = page.getByRole('button', { name: 'Play sweep' });
  const pause = page.getByRole('button', { name: 'Pause sweep' });
  const azimuth = page.getByRole('slider', { name: 'Azimuth' });
  const elevation = page.getByRole('slider', { name: 'Elevation' });
  await expect(play).toBeVisible();
  await expect(play).toHaveAccessibleDescription(
    'The light only starts sweeping when you press Play.',
  );
  await expect(azimuth).toHaveValue('45');
  await expect(page.locator('.studio-status')).toHaveAttribute('aria-live', 'polite');
  await play.click();
  await expect(pause).toBeVisible();
  await expect(page.locator('.studio-status')).toHaveAttribute('aria-live', 'off');
  await expect(azimuth).not.toHaveValue('45');
  await pause.click();
  await expect(play).toBeVisible();
  await play.click();
  await expect(pause).toBeVisible();
  await elevation.press('ArrowUp');
  await expect(elevation).toHaveValue('46');
  await expect(play).toBeVisible();
  await expect(pause).toHaveCount(0);
});

test('offers help after three failed checks and shows the requested correction immediately', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const mode = page.getByRole('radio', { name: 'Explore' });
  await page.keyboard.press('Tab');
  await expect(mode).toBeFocused();
  await page.keyboard.press('ArrowRight');
  const panel = page.getByRole('region', { name: 'Shadow target' });
  const check = panel.getByRole('button', { name: 'Check', exact: true });
  const offer = panel.getByRole('status', { name: 'Help offer' });
  const correction = panel.getByRole('status', { name: 'Requested correction' });

  await page.keyboard.press('Tab');
  await expect(panel.getByRole('combobox', { name: 'Challenge' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(check).toBeFocused();
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Enter');
    if (i < 2) await expect(offer).toBeEmpty();
  }
  await expect(offer).toContainText('Three checks in this challenge');
  await expect(offer).toHaveAttribute('aria-live', 'polite');
  await expect(check).toBeFocused();
  await expect(correction).toBeEmpty();
  await expect(panel.getByRole('button', { name: 'Show the reference' })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

  await page.keyboard.press('Tab');
  await expect(panel.getByRole('button', { name: 'Reset challenge' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(panel.getByRole('button', { name: 'Try the recommended challenge' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(panel.getByRole('button', { name: 'Show the exact correction' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(
    correction.getByRole('heading', { name: 'Exact correction (requested)' }),
  ).toBeVisible();
  await expect(correction).toContainText('Increase azimuth by 155°. Decrease elevation by 5°.');
  await expect(offer).toBeEmpty();
  await expect(check).toBeFocused();
  await expect(page.locator('.viewport-fps')).toHaveCount(0);
});
