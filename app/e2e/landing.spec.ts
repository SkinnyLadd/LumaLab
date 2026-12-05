import { expect, test } from '@playwright/test';

test('loads the landing page with its main heading and no browser errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));

  const response = await page.goto('/');
  expect(response?.ok()).toBe(true);
  await expect(page).toHaveTitle('LumaLab — Learn light by moving it');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Learn light by moving it.', {
    useInnerText: true,
  });
  await expect(
    page.getByRole('img', { name: /shadows stretch away from the light/ }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test('scrolling the pinned hero moves the sun and all three shadows', async ({ page }) => {
  await page.goto('/');
  const sun = page.getByTestId('hero-sun');
  const shadows = page.locator('.hero-shadow');
  await expect(sun).toHaveAttribute('cx', '150');
  await expect(shadows).toHaveCount(3);
  const shadowCentres = () =>
    shadows.evaluateAll((ellipses) => ellipses.map((e) => e.getAttribute('cx')));
  const before = await shadowCentres();

  await page.evaluate(() => window.scrollTo(0, 400));
  await expect(sun).not.toHaveAttribute('cx', '150');
  await expect(sun).not.toHaveAttribute('cy', '960');
  const after = await shadowCentres();
  expect(after.every((centre, index) => centre !== before[index])).toBe(true);
});

test('each feature fades in on its first appearance and stays revealed', async ({ page }) => {
  await page.goto('/');
  const stories = page.locator('.story-grid');
  await expect(stories).toHaveCount(4);
  for (const story of await stories.all()) {
    await expect(story).toHaveCSS('opacity', '0');
    await story.scrollIntoViewIfNeeded();
    await expect(story).toHaveAttribute('data-reveal', 'shown');
    await expect(story).toHaveCSS('opacity', '1');
  }

  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(stories.first()).toHaveCSS('opacity', '1');
});

test('the hero link opens the studio canvas', async ({ page }) => {
  await page.goto('/');
  const studioLink = page.getByRole('main').getByRole('link', { name: 'Open the studio' }).first();
  await expect(studioLink).toHaveAttribute('href', 'studio/');
  await studioLink.click();
  await expect(page).toHaveURL(/\/studio\/$/);
  await expect(page.getByRole('img', { name: /lit by a movable light/ })).toBeVisible();
});

test('reduced motion holds the sun mid-arc and shows feature content without a fade', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const sun = page.getByTestId('hero-sun');
  await expect(sun).toHaveAttribute('cx', '720');
  await expect(sun).toHaveAttribute('cy', '600');
  const stories = page.locator('.story-grid');
  await expect(stories).toHaveCount(4);
  for (const story of await stories.all()) {
    await expect(story).toHaveCSS('opacity', '1');
    await expect(story).toHaveCSS('transition-duration', '0s');
  }

  await page.evaluate(async () => {
    window.scrollTo(0, 400);
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  expect(await page.evaluate(() => window.scrollY)).toBe(400);
  await expect(sun).toHaveAttribute('cx', '720');
  await expect(sun).toHaveAttribute('cy', '600');
});
