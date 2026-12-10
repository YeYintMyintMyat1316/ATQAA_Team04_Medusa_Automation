import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

// Optional local secrets (admin credentials, API keys) — .env is git-ignored. See .env.example.
// In CI the same variables come from the GitHub "staging" environment.
if (existsSync(".env")) process.loadEnvFile(".env");

const STOREFRONT_URL =
  process.env.MEDUSA_STOREFRONT_URL || "https://atqaa-medusa-storefront.vercel.app";

export default defineConfig({
  // Every spec in playwright/tests runs (admin-login, admin-order, checkout, product-detail, full-e2e-smoke)
  testDir: "./playwright/tests",

  // Cloud timeouts: Vercel storefront + free-tier Render backend (cold starts of 30-50 s,
  // add-to-cart / checkout steps of 15-40 s). Backend-dependent waits use SERVER_TIMEOUT
  // (playwright/fixtures/timeouts.ts, override with PW_SERVER_TIMEOUT_MS).
  timeout: 4 * 60 * 1000,
  expect: { timeout: 30 * 1000 },
  retries: process.env.CI ? 1 : 0,

  // Serial execution: avoids Render rate-limiting on POST /store/carts and keeps seeded data independent
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,

  reporter: [
    ["list"],
    ["html", { outputFolder: "playwright-report", open: "never" }],
    ["junit", { outputFile: "test-results/junit.xml" }],
  ],

  use: {
    baseURL: STOREFRONT_URL,
    actionTimeout: 60 * 1000,
    navigationTimeout: 90 * 1000,
    headless: true,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },

  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
  ],
});
