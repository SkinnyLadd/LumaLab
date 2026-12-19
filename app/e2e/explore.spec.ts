import { expect, test } from '@playwright/test';

test('explore with the object list, light controls, and a keyboard shortcut', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('studio/');
  await page.getByRole('button', { name: 'Start exploring' }).click();
  await expect(page.getByRole('img', { name: /lit by a movable light/ })).toBeVisible();
  const cube = page.getByRole('radio', { name: 'Cube' });
  await cube.check();
  await expect(cube).toBeChecked();
  await expect(page.getByRole('tab', { name: 'Surface' })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('tab', { name: 'Light' }).click();

  const azimuth = page.getByRole('slider', { name: 'Lamp direction' });
  const elevation = page.getByRole('slider', { name: 'Height' });
  const intensity = page.getByRole('slider', { name: 'Brightness' });
  const box = await azimuth.boundingBox();
  if (!box) throw new Error('Expected a visible lighting plot');
  await azimuth.click({ position: { x: box.width * 0.9, y: box.height / 2 } });
  await expect(azimuth).not.toHaveAttribute('aria-valuenow', '45');
  const azimuthAfterClick = Number(await azimuth.getAttribute('aria-valuenow'));

  await page.locator('#scene').focus();
  await page.keyboard.press('ArrowRight');
  const azimuthAfterKey = String((azimuthAfterClick + 5) % 360);
  await expect(azimuth).toHaveAttribute('aria-valuenow', azimuthAfterKey);

  await page.getByRole('button', { name: 'Increase brightness by 0.1×' }).click();
  await expect(intensity).toHaveValue('1.1');
  await page.getByRole('button', { name: 'Reset view' }).click();
  await expect(azimuth).toHaveAttribute('aria-valuenow', azimuthAfterKey);
  await expect(elevation).toHaveValue('45');
  await expect(intensity).toHaveValue('1.1');
  await expect(page.locator('[aria-live="polite"]')).toHaveText(
    `Selection Cube. Direction ${azimuthAfterKey}°, Height 45°, Brightness 1.10×.`,
  );
  expect(errors).toEqual([]);
});
