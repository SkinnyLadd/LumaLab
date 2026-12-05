import { expect, test } from '@playwright/test';

test('reloads the production studio and checks a challenge with only the preview server reachable', async ({
  page,
  context,
  baseURL,
}) => {
  if (!baseURL) throw new Error('Expected a local preview URL');
  const previewOrigin = new URL(baseURL).origin;
  const remoteRequests: string[] = [];
  const errors: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).origin !== previewOrigin) remoteRequests.push(request.url());
  });
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/');
  const canvas = page.getByRole('img', { name: /lit by a movable light/ });
  await expect(canvas).toBeVisible();
  await context.route('**/*', (route) =>
    new URL(route.request().url()).origin === previewOrigin ? route.continue() : route.abort(),
  );

  const response = await page.reload();
  expect(response?.ok()).toBe(true);
  await expect(canvas).toBeVisible();
  await expect.poll(async () => Number(await canvas.getAttribute('width'))).toBeGreaterThan(300);
  await page.getByRole('radio', { name: 'Challenges' }).check();
  await page.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(page.getByRole('status', { name: 'Challenge result' })).toContainText('Failed');
  expect(remoteRequests).toEqual([]);
  expect(errors).toEqual([]);
});
