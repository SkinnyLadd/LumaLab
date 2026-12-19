import { expect, test } from '@playwright/test';

test('loads both production pages and checks a studio challenge with only the preview reachable', async ({
  page,
  context,
  baseURL,
}) => {
  if (!baseURL) throw new Error('Expected a local preview URL');
  const previewOrigin = new URL(baseURL).origin;
  const remoteRequests: string[] = [];
  const fonts = new Set<string>();
  const errors: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).origin !== previewOrigin) remoteRequests.push(request.url());
    if (request.resourceType() === 'font') fonts.add(new URL(request.url()).pathname);
  });
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));

  const expectLocalFonts = () =>
    expect
      .poll(() => [...fonts])
      .toEqual(
        expect.arrayContaining([
          expect.stringMatching(/\/lexend-latin-wght-normal-.*\.woff2$/),
          expect.stringMatching(/\/atkinson-hyperlegible-next-latin-wght-normal-.*\.woff2$/),
        ]),
      );

  await context.route('**/*', (route) =>
    new URL(route.request().url()).origin === previewOrigin ? route.continue() : route.abort(),
  );

  const landing = await page.goto('/');
  expect(landing?.ok()).toBe(true);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Learn light by moving it.' }),
  ).toBeVisible();
  await expectLocalFonts();

  await page.goto('studio/');
  await page.getByRole('button', { name: 'Start exploring' }).click();
  const canvas = page.getByRole('img', { name: /lit by a movable light/ });
  await expect(canvas).toBeVisible();

  fonts.clear();
  const response = await page.reload();
  expect(response?.ok()).toBe(true);
  await expect(canvas).toBeVisible();
  await expect.poll(async () => Number(await canvas.getAttribute('width'))).toBeGreaterThan(300);
  await page.getByRole('radio', { name: 'Challenges' }).check();
  await page.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(page.getByRole('status', { name: 'Challenge result' })).toContainText('Try again');
  await expectLocalFonts();
  expect(remoteRequests).toEqual([]);
  expect(errors).toEqual([]);
});
