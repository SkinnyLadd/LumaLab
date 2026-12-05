import { expect, test } from '@playwright/test';

test('production build loads without console errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('studio/');
  await expect(page.getByRole('heading', { level: 1, name: 'LumaLab.' })).toBeAttached();
  const canvas = page.locator('canvas');
  if (
    await canvas.evaluate(
      (element) => element instanceof HTMLCanvasElement && !!element.getContext('webgl2'),
    )
  ) {
    await expect(canvas).toBeVisible();
    await expect.poll(async () => Number(await canvas.getAttribute('width'))).toBeGreaterThan(300);
    console.log('WebGL2 available in Chromium; studio canvas is visible.');
  } else {
    await expect(page.getByRole('alert')).toContainText('LumaLab needs WebGL2');
    console.log('WebGL2 unavailable in Chromium; readable graphics error is visible.');
  }
  expect(errors).toEqual([]);
});

test('shows a readable graphics error when WebGL2 is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      ...args: unknown[]
    ) {
      return type === 'webgl2' ? null : Reflect.apply(getContext, this, [type, ...args]);
    };
  });
  await page.goto('studio/');
  await expect(page.getByRole('alert')).toHaveText(
    'LumaLab needs WebGL2 to display the studio. Try a browser with WebGL2 enabled.',
  );
  await expect(page.locator('canvas')).toBeHidden();
});
