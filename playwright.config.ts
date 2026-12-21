import { defineConfig } from '@playwright/test';

const isCI = Boolean(
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.CI
);

export default defineConfig({
  testDir: './tests/e2e',
  // Heavy diagram cases on shared CI runners starve each other with 2 workers.
  workers: isCI ? 1 : 2,
  timeout: 90000,
  expect: { timeout: 15000 },
  webServer: {
    command: 'npm run dev -- --port 5173',
    url: 'http://localhost:5173',
    reuseExistingServer: !isCI
  },
  use: {
    baseURL: 'http://localhost:5173'
  }
});