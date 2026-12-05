import { defineConfig, devices } from '@playwright/test';

const previewURL = 'http://localhost:4173/';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  reporter: 'list',
  use: { baseURL: previewURL },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'pnpm build && pnpm preview',
    url: previewURL,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
