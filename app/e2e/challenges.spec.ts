import { expect, test } from '@playwright/test';
import type { Locator } from '@playwright/test';

// Run these software WebGL journeys in one worker to limit renderer contention.
test.describe.configure({ mode: 'default' });

async function setSlider(slider: Locator, target: number, min: number, max: number, step: number) {
  const box = await slider.boundingBox();
  if (!box) throw new Error('Expected a visible slider');
  await slider.click({
    position: { x: box.width / 2, y: (box.height * (max - target)) / (max - min) },
  });
  // A click gets close; native slider keys handle the remaining steps exactly.
  const steps = Math.round((target - Number(await slider.inputValue())) / step);
  for (let i = 0; i < Math.abs(steps); i++) {
    await slider.press(steps > 0 ? 'ArrowUp' : 'ArrowDown');
  }
  await expect(slider).toHaveValue(String(target));
}

async function setDirection(plot: Locator, degrees: number) {
  const box = await plot.boundingBox();
  if (!box) throw new Error('Expected a visible lighting plot');
  const radians = (degrees * Math.PI) / 180;
  const radius = box.width * 0.415;
  await plot.click({
    position: {
      x: box.width / 2 + radius * Math.sin(radians),
      y: box.height / 2 + radius * Math.cos(radians),
    },
  });
  const value = Number(await plot.getAttribute('aria-valuenow'));
  expect(Math.abs(value - degrees)).toBeLessThanOrEqual(1);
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
  await page.goto('studio/');
  await page.getByRole('button', { name: 'Start exploring' }).click();
  await expect(page.getByRole('img', { name: /lit by a movable light/ })).toBeVisible();
  await page.getByRole('radio', { name: 'Challenges' }).check();
  await page.getByRole('combobox', { name: 'Challenge' }).selectOption('matchLight');

  const azimuth = page.getByRole('slider', { name: 'Lamp direction' });
  const elevation = page.getByRole('slider', { name: 'Height' });
  const intensity = page.getByRole('slider', { name: 'Brightness' });
  const result = page
    .getByRole('region', { name: 'Match the reference light' })
    .getByRole('status', { name: 'Challenge result' });
  await page.getByRole('radio', { name: 'Reference' }).check();
  await expect(azimuth).toBeHidden();
  await expect(page.getByRole('button', { name: 'Check', exact: true })).toBeHidden();
  await page.getByRole('button', { name: 'Back to Current' }).click();
  await expect(azimuth).toHaveAttribute('aria-valuenow', '45');
  await expect(elevation).toHaveValue('45');
  await expect(intensity).toHaveValue('1');
  await expect(
    page.getByRole('button', { name: 'Check', exact: true }),
  ).toHaveAccessibleDescription(/10° each for Direction and Height, and 0.15× for Brightness/);
  await page.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(result).toContainText('Try again');
  await page.getByRole('radio', { name: 'Current' }).check();
  await expect(azimuth).toBeEnabled();

  await setDirection(azimuth, 300);
  const setAzimuth = await azimuth.getAttribute('aria-valuenow');
  if (setAzimuth === null) throw new Error('Expected a direction value');
  await setSlider(elevation, 30, 10, 80, 1);
  await setSlider(intensity, 1.4, 0, 2, 0.05);
  await page.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(result).toContainText('Passed');
  await expect(result).toContainText('within the reference limits');

  await page.getByRole('button', { name: 'Reset view' }).click();
  await expect(azimuth).toHaveAttribute('aria-valuenow', setAzimuth);
  await expect(elevation).toHaveValue('30');
  await expect(intensity).toHaveValue('1.4');
  await page.getByRole('button', { name: 'Restart challenge' }).click();
  await expect(azimuth).toHaveAttribute('aria-valuenow', '45');
  await expect(elevation).toHaveValue('45');
  await expect(intensity).toHaveValue('1');
  await expect(result).toBeEmpty();
});

test('moves the sphere shadow into the target using the plot and height fader', async ({
  page,
}) => {
  await page.goto('studio/');
  await page.getByRole('button', { name: 'Start exploring' }).click();
  await expect(page.getByRole('img', { name: /lit by a movable light/ })).toBeVisible();
  await page.getByRole('radio', { name: 'Challenges' }).check();
  const check = page.getByRole('button', { name: 'Check', exact: true });
  const panel = page.getByRole('region', { name: 'Shadow target' });
  const result = panel.getByRole('status', { name: 'Challenge result' });
  await expect(panel).toContainText('shadow into the ring');
  await check.click();
  await expect(result).toContainText('Hint 1 of 3. Shadows fall on the side opposite the light.');
  await check.click();
  await expect(result).toContainText('Hint 2 of 3.');
  await expect(result).toContainText('Decrease Height.');
  await expect(result).toContainText('Try again');
  await setDirection(page.getByRole('slider', { name: 'Lamp direction' }), 200);
  await setSlider(page.getByRole('slider', { name: 'Height' }), 40, 10, 80, 1);
  await check.click();
  await expect(result).toContainText('Passed');
  await expect(result).toContainText('inside the ring');
  await page.getByRole('button', { name: /Next challenge/ }).click();
  await expect(page.getByRole('combobox', { name: 'Challenge' })).toHaveValue('matchLight');
  await expect(page.getByRole('combobox', { name: 'Challenge' })).toBeFocused();
});

test('reproduces the reference sphere surface using the surface controls', async ({ page }) => {
  await page.goto('studio/');
  await page.getByRole('button', { name: 'Start exploring' }).click();
  await expect(page.getByRole('img', { name: /lit by a movable light/ })).toBeVisible();
  await page.getByRole('radio', { name: 'Challenges' }).check();
  await page.getByRole('combobox', { name: 'Challenge' }).selectOption('reproduceSurface');
  await page.getByRole('radio', { name: 'Sphere', exact: true }).check();
  const surface = page.getByRole('group', { name: 'Surface', exact: true });
  const spot = page.getByRole('radio', { name: 'Spot' });
  const flat = surface.getByRole('radio', { name: 'Flat' });
  const matte = surface.getByRole('radio', { name: 'Matte' });
  await page.getByRole('radio', { name: 'Reference' }).check();
  await expect(spot).toBeHidden();
  await expect(flat).toBeHidden();
  await expect(matte).toBeHidden();
  await page.getByRole('radio', { name: 'Current' }).check();
  await expect(surface.getByRole('radio', { name: 'Phong' })).toBeChecked();
  await expect(surface.getByRole('radio', { name: 'Glossy' })).toBeChecked();
  await flat.check();
  await matte.check();
  const panel = page.getByRole('region', { name: 'Reproduce the surface' });
  const progress = page.getByRole('button', { name: 'Tutor', exact: true });
  const tutor = page.getByRole('region', { name: 'Tutor' });
  const highlightMastery = tutor.getByRole('meter', { name: 'Specular highlights mastery' });
  await progress.click();
  await expect(highlightMastery).toHaveAttribute('aria-valuetext', '20%');
  await progress.click();
  await panel.getByRole('button', { name: 'Check', exact: true }).click();
  const result = panel.getByRole('status', { name: 'Challenge result' });
  await expect(result).toContainText('Passed');
  await expect(result).toContainText('The sphere matches the reference');
  await progress.click();
  await expect(highlightMastery).toHaveAttribute('aria-valuetext', '60%');
  await expect(tutor.getByText('60%', { exact: true })).toHaveCount(2);

  await page.reload();
  await progress.click();
  await expect(highlightMastery).toHaveAttribute('aria-valuetext', '60%');
  await tutor.getByRole('button', { name: 'Reset tutor progress' }).click();
  await tutor.getByRole('button', { name: 'Cancel' }).click();
  await expect(highlightMastery).toHaveAttribute('aria-valuetext', '60%');
  await tutor.getByRole('button', { name: 'Reset tutor progress' }).click();
  await tutor.getByRole('button', { name: 'Confirm reset' }).click();
  await expect(tutor.getByRole('status')).toContainText(
    'Tutor progress reset and saved profile removed.',
  );
  await expect(highlightMastery).toHaveAttribute('aria-valuetext', '20%');
  const profile = await page.evaluate(() => localStorage.getItem('lumalab.profile.v1'));
  expect(profile).toBeNull();
  await page.reload();
  await progress.click();
  await expect(highlightMastery).toHaveAttribute('aria-valuetext', '20%');
});

test('plays only on request with reduced motion and stops when a slider is changed', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('studio/');
  await page.getByRole('button', { name: 'Start exploring' }).click();
  await expect(page.getByRole('img', { name: /lit by a movable light/ })).toBeVisible();
  const play = page.getByRole('button', { name: 'Animate light' });
  const pause = page.getByRole('button', { name: 'Pause animation' });
  const azimuth = page.getByRole('slider', { name: 'Lamp direction' });
  const elevation = page.getByRole('slider', { name: 'Height' });
  await expect(play).toBeVisible();
  await expect(play).toHaveAccessibleDescription('Manual light edits pause the animation.');
  await expect(azimuth).toHaveAttribute('aria-valuenow', '45');
  await expect(page.locator('.studio-status')).toHaveAttribute('aria-live', 'polite');
  await play.click();
  await expect(pause).toBeVisible();
  await expect(page.locator('.studio-status')).toHaveAttribute('aria-live', 'off');
  await expect(azimuth).not.toHaveAttribute('aria-valuenow', '45');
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
  await page.goto('studio/');
  await page.getByRole('button', { name: 'Start exploring' }).click();
  const mode = page.getByRole('radio', { name: 'Explore' });
  await mode.focus();
  await expect(mode).toBeFocused();
  await page.keyboard.press('ArrowRight');
  const panel = page.getByRole('region', { name: 'Shadow target' });
  const check = panel.getByRole('button', { name: 'Check', exact: true });
  const offer = panel.getByRole('status', { name: 'Help offer' });
  const correction = panel.getByRole('status', { name: 'Requested correction' });

  await panel.getByRole('combobox', { name: 'Challenge' }).focus();
  await page.keyboard.press('Tab');
  await expect(panel.getByRole('button', { name: 'Restart challenge' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(check).toBeFocused();
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Enter');
    if (i < 2) await expect(offer).toBeEmpty();
  }
  await expect(offer).toContainText('Three recent misses');
  await expect(offer).toHaveAttribute('aria-live', 'polite');
  await expect(check).toBeFocused();
  await expect(correction).toBeEmpty();
  await expect(panel.getByRole('button', { name: 'Show the reference' })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

  await page.keyboard.press('Tab');
  await expect(panel.getByText('More help')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(panel.getByRole('button', { name: 'Show answer' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(correction.getByRole('heading', { name: 'Answer' })).toBeVisible();
  await expect(correction).toContainText('Increase Direction by 155°. Decrease Height by 5°.');
  await expect(offer).toBeEmpty();
  await expect(check).toBeFocused();
  await expect(page.locator('.viewport-fps')).toHaveCount(0);
});
