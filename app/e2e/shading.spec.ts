import { expect, test } from '@playwright/test';

test('changes the sphere surface and main light without graphics errors', async ({ page }) => {
  // Software WebGL compiles several shading and shadow programs during this journey.
  test.slow();
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('studio/');
  await page.getByRole('button', { name: 'Start exploring' }).click();
  const canvas = page.getByRole('img', { name: /lit by a movable light/ });
  await expect(canvas).toBeVisible();
  await expect.poll(async () => Number(await canvas.getAttribute('width'))).toBeGreaterThan(300);
  const frame = () =>
    page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );

  const surface = page.getByRole('group', { name: 'Surface', exact: true });
  await expect(surface.getByText('Select an object to change its surface')).toBeVisible();
  await page.getByRole('radio', { name: 'Sphere', exact: true }).check();
  await expect(page.getByRole('figure')).toContainText('Selected: Sphere');
  await expect(surface.getByRole('radio', { name: 'Phong' })).toBeChecked();
  await expect(surface.getByRole('radio', { name: 'Glossy' })).toBeChecked();

  const flat = surface.getByRole('radio', { name: 'Flat' });
  await flat.check();
  await expect(flat).toBeChecked();
  await frame();
  await flat.press('ArrowRight');
  await expect(surface.getByRole('radio', { name: 'Gouraud' })).toBeChecked();
  await expect(page.getByRole('slider', { name: 'Lamp direction' })).toHaveAttribute(
    'aria-valuenow',
    '45',
  );
  await frame();
  for (const name of ['Phong', 'PBR', 'Matte', 'Glossy']) {
    const option = surface.getByRole('radio', { name });
    await option.check();
    await expect(option).toBeChecked();
    await frame();
  }

  const light = page.getByRole('group', { name: 'Light type' });
  for (const name of ['Spot', 'Point', 'Sun', 'Spot']) {
    const option = light.getByRole('radio', { name });
    await option.check();
    await expect(option).toBeChecked();
    await frame();
  }

  await page.getByRole('radio', { name: 'Cube', exact: true }).check();
  await expect(surface.getByRole('radio', { name: 'Phong' })).toBeChecked();
  await page.getByRole('radio', { name: 'Sphere', exact: true }).check();
  await expect(surface.getByRole('radio', { name: 'PBR' })).toBeChecked();
  expect(errors).toEqual([]);
});
