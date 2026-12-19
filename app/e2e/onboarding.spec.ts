import { expect, test } from '@playwright/test';

test('dismisses the first-visit Guide, adjusts light by keyboard, and opens Progress and Guide', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('studio/');
  const guide = page.getByRole('button', { name: 'Guide' });
  const dialog = page.getByRole('dialog', { name: 'Studio guide' });
  await expect(dialog.getByRole('button', { name: 'Start exploring' })).toBeFocused();
  await dialog.getByRole('button', { name: 'Start exploring' }).press('Enter');
  await expect(dialog).toBeHidden();
  await expect(guide).toBeFocused();

  const plot = page.getByRole('slider', { name: 'Lamp direction' });
  const height = page.getByRole('slider', { name: 'Height' });
  await plot.press('ArrowUp');
  await expect(plot).toHaveAttribute('aria-valuenow', '50');
  await expect(height).toHaveValue('45');
  await height.press('ArrowUp');
  await expect(height).toHaveValue('46');

  const progress = page.getByRole('button', { name: 'Tutor', exact: true });
  await progress.press('Enter');
  const tutor = page.getByRole('region', { name: 'Tutor' });
  await expect(tutor.getByRole('meter')).toHaveCount(4);
  await expect(tutor.getByRole('button', { name: 'Reset tutor progress' })).toBeVisible();
  await progress.press('Escape');
  await expect(progress).toBeFocused();
  await expect(tutor).toBeHidden();

  await guide.press('Enter');
  await expect(dialog.getByRole('button', { name: 'Start exploring' })).toBeFocused();
  await expect(dialog.getByRole('list', { name: 'Guide steps' }).getByRole('listitem')).toHaveCount(
    3,
  );
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Escape');
  await expect(guide).toBeFocused();
  await expect(dialog).toBeHidden();
  await expect(height).toHaveValue('46');
  expect(errors).toEqual([]);
});
