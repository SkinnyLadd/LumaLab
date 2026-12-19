import { expect as playwrightExpect, test, type Page } from '@playwright/test';

const expect = playwrightExpect.configure({ timeout: 30_000 });
const runtime = /\/assets\/cameraAdapter-[^/]+\.js$/;
const gestureAsset = /\/mediapipe\/|\/assets\/cameraAdapter-[^/]+\.js$/;
const cameraSwitch = (page: Page) => page.getByRole('button', { name: 'Enable camera' });
const handStatus = (page: Page) => page.getByRole('status', { name: 'Hand control status' });

test.use({
  launchOptions: {
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      '--enable-unsafe-swiftshader',
      '--use-angle=swiftshader',
    ],
  },
});

async function enterStudio(page: Page) {
  await page.goto('studio/');
  await page.getByRole('button', { name: 'Start exploring' }).press('Enter');
  await expect(cameraSwitch(page)).toBeHidden();
  await page.getByRole('button', { name: 'Hand control' }).click();
  await expect(cameraSwitch(page)).toHaveAccessibleDescription(/Video stays on this device/);
}

test.describe('real local hand tracking runtime', () => {
  test('loads gesture assets only on enable, searches with a fake camera and stops all tracks', async ({
    page,
    context,
    baseURL,
  }) => {
    test.setTimeout(90_000);
    if (!baseURL) throw new Error('Expected a preview origin');
    const origin = new URL(baseURL).origin;
    const requests: string[] = [];
    const remoteResponses: string[] = [];
    const errors: string[] = [];
    const appConsoleErrors: string[] = [];
    page.on('request', (request) => requests.push(new URL(request.url()).pathname));
    page.on('response', (response) => {
      if (new URL(response.url()).origin !== origin && response.ok()) {
        remoteResponses.push(response.url());
      }
    });
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      // The SDK attempts metrics. Chromium can report the same-origin policy blocking these.
      if (message.type() === 'error' && !/odml\.pa\.googleapis\.com/.test(message.text())) {
        appConsoleErrors.push(message.text());
      }
    });
    await context.route('**/*', (route) =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
    );
    await page.addInitScript(() => {
      const streams: MediaStream[] = [];
      Object.assign(window, { testCameraStreams: streams });
      const getUserMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async (options) => {
        const stream = await getUserMedia(options);
        streams.push(stream);
        return stream;
      };
    });
    const tracks = () =>
      page.evaluate(() => {
        const { testCameraStreams } = window as Window & { testCameraStreams?: MediaStream[] };
        return testCameraStreams?.flatMap((stream) =>
          stream.getTracks().map((track) => ({
            kind: track.kind,
            state: track.readyState,
          })),
        );
      });

    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Learn light by moving it.' })).toBeVisible();
    expect(requests.filter((request) => gestureAsset.test(request))).toEqual([]);
    expect(await tracks()).toEqual([]);
    await enterStudio(page);
    await page.getByRole('button', { name: 'Guide' }).press('Enter');
    await expect(page.getByRole('dialog')).toContainText('Light and hand controls');
    await page.keyboard.press('Escape');
    await cameraSwitch(page).focus();
    expect(requests.filter((request) => gestureAsset.test(request))).toEqual([]);
    expect(await tracks()).toEqual([]);

    await cameraSwitch(page).press('Space');
    await expect(handStatus(page)).toHaveText('Looking for a hand');
    await expect(page.locator('video')).toBeVisible();
    await expect.poll(tracks).toEqual([{ kind: 'video', state: 'live' }]);
    await expect(page.getByText(/Tracking quality/)).toBeVisible();
    expect(requests).toEqual(
      expect.arrayContaining([
        expect.stringMatching(runtime),
        expect.stringMatching(/\/mediapipe\/wasm\/.*\.wasm$/),
        expect.stringMatching(/\/mediapipe\/hand_landmarker\.task$/),
      ]),
    );
    await page.getByRole('button', { name: 'Stop camera' }).press('Space');
    await expect(handStatus(page)).toHaveText('Camera off');
    await expect(page.locator('video')).toBeHidden();
    expect(
      await page.locator('video').evaluate((video: HTMLVideoElement) => video.srcObject),
    ).toBeNull();
    expect(await tracks()).toEqual([{ kind: 'video', state: 'ended' }]);
    expect(remoteResponses).toEqual([]);
    expect(errors).toEqual([]);
    expect(appConsoleErrors).toEqual([]);
  });
});
