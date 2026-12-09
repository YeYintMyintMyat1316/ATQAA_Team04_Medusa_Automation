import { defineConfig, devices } from '@playwright/test';
import 'dotenv/config';

/**
 * Secrets & URLs come only from process.env (.env locally, GitHub Secrets in CI).
 * See .env.example for the required variables.
 */
export default defineConfig({
  testDir: './playwright/tests',
  timeout: 120 * 1000,
  expect: { timeout: 15 * 1000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: process.env.MEDUSA_STOREFRONT_URL || 'https://atqaa-medusa-storefront.vercel.app/',
    headless: true,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
