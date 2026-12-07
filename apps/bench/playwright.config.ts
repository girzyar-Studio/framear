import { defineConfig } from '@playwright/test';

// Runs from the repo root (corepack pnpm bench). Uses the Chrome installed on this PC, headless.
export default defineConfig({
  testDir: 'e2e',
  timeout: 60 * 60_000, // a full run of every engine takes minutes
  reporter: 'list',
  use: { baseURL: 'http://localhost:5198' },
  webServer: {
    command: 'vite apps/bench --port 5198 --strictPort',
    cwd: '../..',
    url: 'http://localhost:5198',
    reuseExistingServer: false,
  },
});
