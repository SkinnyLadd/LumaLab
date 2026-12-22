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
  const commandFrame = async (
    kind: 'open' | 'point' | 'thumbsUp' | 'victory' | 'threeFingers' | 'rock' | 'fist' | 'shaka',
    elapsed = 125,
    offset = 0,
  ) => {
    await page.clock.runFor(elapsed);
    await page.locator('video').evaluate(
      (video, { pose, offset }) => {
        const landmarks = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.65 }));
        landmarks[0] = { x: 0.5, y: 0.85 };
        const fingers = [
          [5, 6, 7, 8],
          [9, 10, 11, 12],
          [13, 14, 15, 16],
          [17, 18, 19, 20],
        ] as const;
        const extended =
          pose === 'open'
            ? new Set([0, 1, 2, 3])
            : pose === 'point'
              ? new Set([0])
              : pose === 'victory'
                ? new Set([0, 1])
                : pose === 'threeFingers'
                  ? new Set([0, 1, 2])
                  : pose === 'rock'
                    ? new Set([0, 3])
                    : new Set();
        if (pose === 'shaka') extended.add(3);
        fingers.forEach(([mcp, pip, dip, tip], fingerIndex) => {
          const x = 0.38 + fingerIndex * 0.08;
          landmarks[mcp] = { x, y: 0.64 };
          if (extended.has(fingerIndex)) {
            const spread =
              pose === 'victory' && fingerIndex < 2 ? (fingerIndex === 0 ? -0.035 : 0.035) : 0;
            landmarks[pip] = { x: x + spread * 0.25, y: 0.48 };
            landmarks[dip] = { x: x + spread * 0.6, y: 0.35 };
            landmarks[tip] = { x: x + spread, y: 0.2 };
          } else {
            landmarks[pip] = { x, y: 0.54 };
            landmarks[dip] = { x: x + 0.04, y: 0.6 };
            landmarks[tip] = { x: x + 0.06, y: 0.66 };
          }
        });
        landmarks[1] = { x: 0.43, y: 0.7 };
        landmarks[2] = { x: 0.4, y: 0.65 };
        if (pose === 'thumbsUp') {
          landmarks[3] = { x: 0.4, y: 0.48 };
          landmarks[4] = { x: 0.4, y: 0.28 };
        } else {
          landmarks[3] = { x: 0.42, y: 0.62 };
          landmarks[4] = {
            x: pose === 'open' ? 0.2 : pose === 'fist' ? 0.5 : 0.46,
            y: pose === 'fist' ? 0.68 : 0.66,
          };
        }
        if (pose === 'shaka') {
          landmarks[3] = { x: 0.31, y: 0.62 };
          landmarks[4] = { x: 0.2, y: 0.58 };
        }
        for (const point of landmarks) point.x += offset;
        video.dispatchEvent(
          new CustomEvent('test-gesture-frame', {
            detail: { t: performance.now(), landmarks, aspectRatio: 1 },
          }),
        );
      },
      { pose: kind, offset },
    );
  };
  const armCommand = async (waitForCooldown = false) => {
    if (waitForCooldown) await page.clock.runFor(1000);
    await commandFrame('open', 40);
    await commandFrame('open', 150);
    await commandFrame('open', 150);
  };
  const holdCommand = async (
    kind: 'point' | 'thumbsUp' | 'victory' | 'threeFingers' | 'rock' | 'fist' | 'shaka',
  ) => {
    await commandFrame(kind, 40);
    for (let index = 0; index < 4; index++) await commandFrame(kind);
  };
  const open = async () => {
    for (let i = 0; i < 3; i++) await frame(0.85);
  };
  const grip = async () => {
    for (let i = 0; i < 3; i++) await frame(0.18);
  };

  await page.getByRole('button', { name: 'Calibrate' }).press('Enter');
  await expect(page.getByText('Calibration step 1 of 9')).toBeVisible();
  const preview = page.locator('video');
  await expect(preview).toBeInViewport({ ratio: 0.99 });
  expect(await preview.evaluate((video) => video.clientWidth)).toBeGreaterThan(200);
  await commandFrame('open');
  await expect(page.getByText('Gesture : Open palm')).toBeVisible();
  for (let index = 0; index < 7; index++) await commandFrame('open');
  await expect(page.getByText('Calibration step 2 of 9')).toBeVisible();
  await page.getByRole('button', { name: 'Gesture information' }).click();
  for (let index = 0; index < 11; index++) await frame(0.32);
  await page.getByRole('button', { name: 'Close gesture information' }).click();
  await expect(page.getByText('Calibration step 2 of 9')).toBeVisible();
  for (let index = 0; index < 11; index++) await frame(0.32);
  await expect(page.getByText('Calibration step 3 of 9')).toBeVisible();
  for (let index = 0; index < 8; index++) await commandFrame('point');
  await expect(page.getByText('Calibration step 4 of 9')).toBeVisible();
  for (let index = 0; index < 8; index++) await commandFrame('thumbsUp');
  await expect(page.getByText('Calibration step 5 of 9')).toBeVisible();
  for (let index = 0; index < 8; index++) await commandFrame('victory');
  await expect(page.getByText('Calibration step 6 of 9')).toBeVisible();
  for (let index = 0; index < 8; index++) await commandFrame('threeFingers');
  await expect(page.getByText('Calibration step 7 of 9')).toBeVisible();
  for (let index = 0; index < 8; index++) await commandFrame('fist');
  await expect(page.getByText('Calibration step 8 of 9')).toBeVisible();
  for (let index = 0; index < 8; index++) await commandFrame('rock');
  await expect(page.getByText('Calibration step 9 of 9')).toBeVisible();
  for (let index = 0; index < 8; index++) await commandFrame('shaka');
  await expect(page.getByRole('button', { name: 'Recalibrate' })).toBeVisible();
  const guide = page.getByRole('heading', { name: 'Gesture controls' });
  await expect(guide).toBeHidden();
  await page.getByRole('button', { name: 'Gesture information', exact: true }).click();
  await expect(guide).toBeVisible();
  await armCommand();
  await holdCommand('point');
  for (const name of [
    'Open palm',
    'Pinch + move',
    'Point',
    'Thumbs up',
    'V sign',
    'Three fingers',
    'Fist + move',
    'Rock sign',
    'Shaka',
  ]) {
    await expect(page.locator('#gesture-guide').getByText(name, { exact: true })).toBeVisible();
  }
  await page.keyboard.press('Escape');
  await expect(guide).toBeHidden();
  await expect(page.getByRole('radio', { name: 'Sphere', exact: true })).toBeChecked();
  await expect(
    page.getByRole('button', { name: 'Gesture information', exact: true }),
  ).toBeFocused();

  await armCommand();
  await expect(page.getByText('Gesture : Release / rearm')).toBeVisible();
  await holdCommand('point');
  await expect(page.getByText('Gesture : Shape change')).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Cube', exact: true })).toBeChecked();
  await armCommand(true);
  await holdCommand('thumbsUp');
  await expect(page.getByText('Gesture : Light type change')).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Point', exact: true })).toBeChecked();
  await armCommand(true);
  await holdCommand('victory');
  await expect(page.getByText('Gesture : Shading change')).toBeVisible();
  await expect(handStatus(page)).toHaveText('pbr shading applied to cube');
  await armCommand(true);
  await holdCommand('threeFingers');
  await expect(page.getByText('Gesture : Finish change')).toBeVisible();
  await expect(handStatus(page)).toHaveText('matte finish applied to cube');
  await armCommand(true);
  const plot = lamp(page).locator('svg g');
  const initial = 'rotate(0 100 100)';
  await holdCommand('fist');
  await expect(handStatus(page)).toHaveText('Move fist to rotate');
  await expect(page.getByText('Gesture : Scene rotation')).toBeVisible();
  await commandFrame('fist', 50, 0.001);
  await expect(plot).toHaveAttribute('transform', initial);
  await commandFrame('fist', 50, 0.03);
  await expect(plot).not.toHaveAttribute('transform', initial);
  const rotated = await plot.getAttribute('transform');
  await commandFrame('fist', 50, 0.06);
  await expect(plot).not.toHaveAttribute('transform', rotated!);
  const released = await plot.getAttribute('transform');
  await commandFrame('open');
  await commandFrame('fist', 50, -0.1);
  await expect(plot).toHaveAttribute('transform', released!);
  await expect(lamp(page)).toHaveAttribute('aria-valuenow', '45');
  await page.getByRole('button', { name: 'Reset view' }).click();
  await armCommand(true);
  await holdCommand('rock');
  await expect(page.getByText('Gesture : Zoom in')).toBeVisible();
  await expect(handStatus(page)).toHaveText('Scene zoomed in');
  await armCommand(true);
  await holdCommand('shaka');
  await expect(page.getByText('Gesture : Zoom out')).toBeVisible();
  await expect(handStatus(page)).toHaveText('Scene zoomed out');
  await page.getByRole('tab', { name: 'Surface' }).click();
  await expect(page.getByRole('radio', { name: 'PBR', exact: true })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Matte', exact: true })).toBeChecked();
  await page.getByRole('tab', { name: 'Light' }).click();

  await open();
  await grip();
  await expect(page.getByText('Gesture : Light control')).toBeVisible();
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
