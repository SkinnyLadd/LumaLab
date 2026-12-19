import { expect, test, type Locator } from '@playwright/test';

// Check real bounds before Playwright gets a chance to scroll a target into view.
async function fits(locator: Locator) {
  await expect(locator).toBeInViewport({ ratio: 0.99 });
}

test('keeps edits, the subject and feedback together on short laptop screens', async ({ page }) => {
  test.slow();
  await page.goto('studio/');
  await page.getByRole('button', { name: 'Start exploring' }).click();
  const scene = page.locator('#scene');
  const surface = page.getByRole('tab', { name: 'Surface' });
  const finish = page.getByRole('radio', { name: 'Matte' });
  const check = page.getByRole('button', { name: 'Check', exact: true });
  const outcome = page.getByRole('status', { name: 'Challenge result' });
  const reference = page.getByRole('radio', { name: 'Reference' });
  await page.setViewportSize({ width: 1280, height: 600 });
  await fits(surface);
  await surface.click();
  await fits(finish);
  await finish.check();
  await fits(scene);
  await page.getByRole('radio', { name: 'Challenges' }).check();
  const picker = page.getByRole('combobox', { name: 'Challenge' });
  for (const id of ['shadowTarget', 'matchLight', 'reproduceSurface']) {
    await picker.selectOption(id);
    await fits(check);
    await check.click();
    await fits(outcome);
    await expect(outcome).toContainText('Try again');
    if (id !== 'shadowTarget') await fits(reference);
    await fits(scene);
  }
  await check.click();
  await check.click();
  for (const [width, height] of [
    [1366, 650],
    [1366, 768],
    [1440, 900],
    [1536, 730],
    [1920, 1080],
    [1025, 768],
    [1024, 768],
    [960, 540],
  ] as const) {
    await page.setViewportSize({ width, height });
    await fits(outcome);
    await fits(check);
    await fits(reference);
    await fits(scene);
    await fits(finish);
    await expect(page.getByRole('button', { name: 'Show answer' })).toBeInViewport({ ratio: 0.99 });
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(height);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  }
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await fits(page.getByRole('button', { name: 'Show answer' }));
    await fits(check);
    await fits(scene);
  }
  await page.getByRole('radio', { name: 'Explore' }).check();
  await surface.click();
  await expect(finish).toBeChecked();
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await fits(scene);
    await fits(surface);
    await finish.focus();
    await fits(scene);
  }
});

test('orbit rotates the plot without changing the answer and Reset view restores its orientation', async ({
  page,
}) => {
  await page.goto('studio/');
  await page.getByRole('button', { name: 'Start exploring' }).click();
  const scene = page.locator('#scene');
  const plot = page.getByRole('slider', { name: 'Lamp direction' });
  const drawing = plot.locator('svg g');
  await expect(drawing).toHaveAttribute('transform', 'rotate(0 100 100)');
  await expect.poll(() => scene.evaluate((el: HTMLCanvasElement) => el.width)).toBeGreaterThan(300);
  const box = await scene.boundingBox();
  if (!box) throw Error('Missing scene');
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + box.height / 4, y, { steps: 5 });
  await page.mouse.up();
  await expect(drawing).not.toHaveAttribute('transform', 'rotate(0 100 100)');
  await expect(plot).toHaveAttribute('aria-valuenow', '45');
  await page.getByRole('button', { name: 'Reset view' }).click();
  await expect(drawing).toHaveAttribute('transform', 'rotate(0 100 100)');
  await expect(plot).toHaveAttribute('aria-valuenow', '45');
});
