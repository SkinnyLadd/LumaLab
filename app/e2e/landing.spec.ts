import { expect, test } from '@playwright/test';

test('shows the local studio render, enters and returns home from the wordmark', async ({
  page,
  baseURL,
}) => {
  const errors: string[] = [];
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Learn light by moving it.' })).toBeInViewport();
  const image = page.getByRole('img', { name: /spotlight casts shadows/ });
  await expect(image).toBeInViewport({ ratio: 1 });
  expect(await image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  expect(
    requests.filter((url) => !url.startsWith(baseURL!) || /three|mediapipe/i.test(url)),
  ).toEqual([]);
  await expect(page.getByRole('link', { name: 'Source on GitHub' })).toBeVisible();
  const link = page.getByRole('link', { name: 'Open the studio' });
  await expect(link).toBeInViewport({ ratio: 1 });
  await link.click();
  await expect(page).toHaveURL(/\/studio\/$/);
  await page.getByRole('button', { name: 'Start exploring' }).click();
  await expect(page.locator('#scene')).toBeVisible();
  await page.getByRole('link', { name: 'LumaLab.' }).click();
  await expect(page).toHaveURL('/');
  await page.goBack();
  await expect(page.locator('#scene')).toBeVisible();
  expect(errors).toEqual([]);
});
