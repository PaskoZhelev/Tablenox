import { defineConfig, devices } from '@playwright/test';

const PORT = 5175;

/** `npm run tutorial:shots`: regenerates the tutorial page's screenshots (not part of the e2e suite). */
export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.shots.ts',
  timeout: 300_000,
  workers: 1,
  reporter: [['list']],
  use: {
    ...devices['Desktop Chrome'],
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 2,
    actionTimeout: 15_000,
  },
  expect: { timeout: 15_000 },
  webServer: {
    command: `npx vite --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
