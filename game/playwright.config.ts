import { defineConfig } from '@playwright/test';

// Uses the Microsoft Edge that ships with Windows, so no browser download is needed.
export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  expect: { timeout: 15_000 }, // the game can lag well behind when all workers are busy
  use: { baseURL: 'http://localhost:5199', channel: 'msedge', locale: 'en-US', viewport: { width: 960, height: 540 } },
  webServer: {
    command: 'npx vite --port 5199 --strictPort --bypass-lock',
    url: 'http://localhost:5199',
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
