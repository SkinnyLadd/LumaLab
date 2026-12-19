import { expect, test } from '@playwright/test';

test('offers a persistent Shadow target teaching cue after the second failure and clears it on a pass', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('studio/');
  await page.getByRole('button', { name: 'Start exploring' }).click();
  await expect(page.getByRole('img', { name: /lit by a movable light/ })).toBeVisible();
  await page.getByRole('radio', { name: 'Challenges' }).check();
  const light = page.getByRole('tabpanel', { name: 'Light', exact: true });
  const label = light.getByText('Try turning the lamp', { exact: true });
  const result = page.getByRole('status', { name: 'Challenge result' });
  const check = page.getByRole('button', { name: 'Check', exact: true });
  await check.click();
  await expect(result).toContainText('Hint 1 of 3');
  await expect(light).not.toHaveAttribute('data-cued');
  await expect(label).toHaveCount(0);

  await check.click();
  await expect(result).toContainText('Hint 2 of 3');
  await expect(light).toHaveAttribute('data-cued', 'true');
  await expect(light).toHaveCSS('outline-color', 'rgb(124, 196, 255)');
  await expect(label).toBeVisible();

  const direction = light.getByRole('slider', { name: 'Lamp direction' });
  await direction.press('ArrowRight');
  await expect(direction).toHaveAttribute('aria-valuenow', '50');
  await expect(light).toHaveAttribute('data-cued', 'true');
  await expect(label).toBeVisible();
  for (let i = 0; i < 10; i++) await direction.press('PageUp');
  await expect(direction).toHaveAttribute('aria-valuenow', '200');
  await light.getByRole('button', { name: 'Decrease height by 5°' }).click();
  await expect(light.getByRole('slider', { name: 'Height' })).toHaveValue('40');
  await expect(label).toBeVisible();
  await check.click();
  await expect(result).toContainText('Passed');
  await expect(light).not.toHaveAttribute('data-cued');
  await expect(label).toHaveCount(0);
  expect(errors).toEqual([]);
});
