import { expect, test } from '@playwright/test';

test('explore with the object list, light controls, and a keyboard shortcut', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/');
  await expect(page.getByRole('img', { name: /3D studio with a sphere/ })).toBeVisible();
  const cube = page.getByRole('radio', { name: 'Cube' });
  await cube.check();
  await expect(cube).toBeChecked();
  await expect(page.getByRole('figure')).toContainText('Selection Cube');

  const azimuth = page.getByRole('slider', { name: 'Azimuth' });
  const elevation = page.getByRole('slider', { name: 'Elevation' });
  const intensity = page.getByRole('slider', { name: 'Intensity' });
  await azimuth.click();
  await expect(azimuth).not.toHaveValue('45');
  const azimuthAfterClick = Number(await azimuth.inputValue());

  await page.getByRole('heading', { name: 'LumaLab' }).click();
  await page.keyboard.press('ArrowRight');
  const azimuthAfterKey = String((azimuthAfterClick + 5) % 360);
  await expect(azimuth).toHaveValue(azimuthAfterKey);

  await page.getByRole('button', { name: 'Increase intensity by 0.1×' }).click();
  await expect(intensity).toHaveValue('1.1');
  await page.getByRole('button', { name: 'Reset view' }).click();
  await expect(azimuth).toHaveValue(azimuthAfterKey);
  await expect(elevation).toHaveValue('45');
  await expect(intensity).toHaveValue('1.1');
  await expect(page.locator('[aria-live="polite"]')).toHaveText(
    `Selection Cube. Azimuth ${azimuthAfterKey}°, elevation 45°, intensity 1.10×.`,
  );
  expect(errors).toEqual([]);
});
