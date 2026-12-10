import { defineConfig, devices } from '@playwright/test';
import 'dotenv/config';

/**
 * Secrets & URLs come only from process.env: .env locally, the GitHub "staging" environment in CI.
 * See .env.example for the variables (MEDUSA_STOREFRONT_URL, MEDUSA_BACKEND_URL, MEDUSA_PUBLISHABLE_KEY,
 * MEDUSA_ADMIN_EMAIL, MEDUSA_ADMIN_PASSWORD).
 */
export default defineConfig({
  testDir: './playwright/tests',
  // Cloud timeouts: Vercel storefront + free-tier Render backend (cold starts of 30-50 s)
  timeout: 4 * 60 * 1000,
  expect: { timeout: 30 * 1000 },
  // Serial execution: avoids Render rate-limiting and keeps seeded carts/orders independent
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  forbidOnly: !!process.env.CI,
  reporter: [['list'], ['html', { outputFolder: 'playwright-report', open: 'never' }], ['junit', { outputFile: 'test-results/junit.xml' }]],
  use: {
    baseURL: process.env.MEDUSA_STOREFRONT_URL || 'https://atqaa-medusa-storefront.vercel.app/',
    actionTimeout: 60 * 1000,
    navigationTimeout: 90 * 1000,
    headless: true,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
  ],
});
