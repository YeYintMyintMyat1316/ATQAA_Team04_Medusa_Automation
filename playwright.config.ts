import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

// Optional local secrets (admin credentials, API keys) — .env is git-ignored. See README.md.
if (existsSync(".env")) process.loadEnvFile(".env");

const STOREFRONT_URL =
  process.env.MEDUSA_STOREFRONT_URL || "https://atqaa-medusa-storefront.vercel.app";
const ADMIN_URL =
  process.env.MEDUSA_BACKEND_URL || "https://atqaa-medusa-store.onrender.com";

const storefrontSpecs = /(product-pom|checkout)\.spec\.ts/;
const adminSpecs = /admin-order\.spec\.ts/;

export default defineConfig({
  testDir: "./playwright/tests",

  // Cloud timeouts (Vercel storefront + free-tier Render backend with 7–15s cold starts)
  timeout: 60 * 1000,
  expect: { timeout: 20 * 1000 },
  retries: 1,

  // Serial execution: avoids Render rate-limiting on POST /store/carts
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,

  reporter: [
    ["html", { outputFolder: "playwright-report", open: "never" }],
    ["list"],
  ],

  use: {
    // Storefront baseURL: specs navigate to region paths such as /vn/store.
    // The admin projects below override it with the Admin Portal baseURL.
    baseURL: STOREFRONT_URL,
    actionTimeout: 30 * 1000,
    navigationTimeout: 45 * 1000,
    headless: true,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },

  // One storefront project and one admin project per browser.
  // The admin project depends on the storefront project, so TC07 (places the order)
  // always runs before TC11 (verifies that order in Admin). Use --no-deps to skip that.
  projects: [
    {
      name: "chromium",
      testMatch: storefrontSpecs,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "chromium-admin",
      testMatch: adminSpecs,
      dependencies: ["chromium"],
      use: { ...devices["Desktop Chrome"], baseURL: ADMIN_URL },
    },
    {
      name: "firefox",
      testMatch: storefrontSpecs,
      use: { ...devices["Desktop Firefox"] },
    },
    {
      name: "firefox-admin",
      testMatch: adminSpecs,
      dependencies: ["firefox"],
      use: { ...devices["Desktop Firefox"], baseURL: ADMIN_URL },
    },
  ],
});
