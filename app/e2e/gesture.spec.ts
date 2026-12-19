import { expect, test, type Page } from '@playwright/test';

const runtime = /\/assets\/cameraAdapter-[^/]+\.js$/;
const cameraSwitch = (page: Page) => page.getByRole('button', { name: 'Enable camera' });
const handStatus = (page: Page) => page.getByRole('status', { name: 'Hand control status' });
const lamp = (page: Page) => page.getByRole('slider', { name: 'Lamp direction' });

async function enterStudio(page: Page) {
  await page.goto('studio/');
  await page.getByRole('button', { name: 'Start exploring' }).press('Enter');
  await expect(cameraSwitch(page)).toBeHidden();
  await page.getByRole('button', { name: 'Hand control' }).click();
  await expect(cameraSwitch(page)).toHaveAccessibleDescription(/Video stays on this device/);
}

test('camera denial leaves conventional positioning and challenge checks available', async ({
  page,
}) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException('Test permission denial', 'NotAllowedError');
    };
  });
  await enterStudio(page);
  await cameraSwitch(page).press('Space');
  await expect(handStatus(page)).toContainText('Camera access was denied');
  await expect(cameraSwitch(page)).toBeHidden();
  await expect(page.getByRole('button', { name: 'Retry camera' })).toBeVisible();
  await lamp(page).press('ArrowRight');
  await expect(lamp(page)).toHaveAttribute('aria-valuenow', '50');
  await page.getByRole('radio', { name: 'Challenges' }).check();
  await page.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(page.getByRole('status', { name: 'Challenge result' })).toContainText('Try again');
});

test('drives the production studio with deterministic frames and honors manual input and preview', async ({
  page,
}) => {
  // Substitute only the camera boundary. The production controller, pinch machine,
  // store, renderer and controls all receive the same observations as a real adapter.
  await page.route(runtime, (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `
      export class CameraAdapter {
        constructor(video, callbacks) {
          this.video = video;
          this.callbacks = callbacks;
          this.receive = (event) => callbacks.onFrame(event.detail, 0);
        }
        async start() {
          this.video.addEventListener('test-gesture-frame', this.receive);
          this.callbacks.onStatus({ state: 'running', delegate: 'CPU' });
        }
        dispose() { this.video.removeEventListener('test-gesture-frame', this.receive); }
        sample() {}
        trackingQuality() { return undefined; }
      }
    `,
    }),
  );
  const time = Date.UTC(2026, 11, 20);
  await page.clock.install({ time });
  await page.clock.pauseAt(time + 1000);
  await enterStudio(page);
  await page.clock.runFor(100);
  await cameraSwitch(page).press('Space');
  await expect(handStatus(page)).toHaveText('Looking for a hand');
  await page.getByRole('button', { name: 'Use defaults' }).press('Enter');

  const frame = async (ratio: number, x = 0.5) => {
    await page.clock.runFor(80);
    await page.locator('video').evaluate(
      (video, hand) => {
        const { x, ratio } = hand;
        const landmarks = Array.from({ length: 21 }, () => ({ x, y: 0.5 }));
        landmarks[0] = { x, y: 0.75 };
        landmarks[4] = { x: x - ratio * 0.125, y: 0.5 };
        landmarks[8] = { x: x + ratio * 0.125, y: 0.5 };
        video.dispatchEvent(
          new CustomEvent('test-gesture-frame', {
            detail: { t: performance.now(), landmarks, aspectRatio: 1 },
          }),
        );
      },
      { ratio, x },
    );
  };
  const open = async () => {
    for (let i = 0; i < 3; i++) await frame(0.85);
  };
  const grip = async () => {
    for (let i = 0; i < 3; i++) await frame(0.18);
  };
  await open();
  await grip();
  await expect(handStatus(page)).toHaveText('Moving light');
  await expect(lamp(page)).toHaveAttribute('aria-valuenow', '45');
  await frame(0.18, 0.35);
  await expect(lamp(page)).not.toHaveAttribute('aria-valuenow', '45');
  const positioned = await lamp(page).getAttribute('aria-valuenow');
  if (!positioned) throw new Error('Expected a light position');
  await frame(0.85, 0.75);
  await expect(lamp(page)).toHaveAttribute('aria-valuenow', positioned);
  await expect(page.getByRole('button', { name: 'Skip practice' })).toBeHidden();

  await open();
  await grip();
  await lamp(page).press('ArrowRight');
  const adjusted = await lamp(page).getAttribute('aria-valuenow');
  if (!adjusted) throw new Error('Expected a manually adjusted light position');
  expect(Number(adjusted)).toBe(Number(positioned) + 5);
  await frame(0.18, 0.2);
  await expect(lamp(page)).toHaveAttribute('aria-valuenow', adjusted);

  await page.getByRole('radio', { name: 'Challenges' }).press('Space');
  await page.getByRole('combobox', { name: 'Challenge' }).selectOption('matchLight');
  await open();
  await grip();
  const current = await lamp(page).getAttribute('aria-valuenow');
  if (!current) throw new Error('Expected the challenge position');
  await page.getByRole('radio', { name: 'Reference' }).press('Space');
  await expect(handStatus(page)).toHaveText('Hand control paused');
  await frame(0.18, 0.3);
  await page.getByRole('radio', { name: 'Current' }).press('Space');
  await frame(0.18, 0.25);
  await expect(lamp(page)).toHaveAttribute('aria-valuenow', current);
  await expect(handStatus(page)).toHaveText('Open your hand');
  await open();
  await grip();
  await frame(0.18, 0.35);
  await expect(lamp(page)).not.toHaveAttribute('aria-valuenow', current);
  await page.getByRole('button', { name: 'Tutor', exact: true }).click();
  await page.getByRole('button', { name: 'Start recommended challenge' }).click();
  await expect(page.getByRole('combobox')).toHaveValue('shadowTarget');
  await expect(page.getByRole('region', { name: 'Tutor' })).toBeHidden();
  await frame(0.18, 0.8);
  await expect(lamp(page)).toHaveAttribute('aria-valuenow', '45');
  await page.getByRole('button', { name: 'Stop camera' }).press('Space');
  await expect(handStatus(page)).toHaveText('Camera off');
});
