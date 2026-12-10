# ATQAA_Team04_Medusa_Automation

Advanced Testing & QA Automation (61VLSC45332201) - Capstone project, Team 04.
Quality engineering of the Medusa.js v2 headless e-commerce platform on Render Cloud staging.

| System | URL |
| :--- | :--- |
| Storefront UI | https://atqaa-medusa-storefront.vercel.app/vn |
| Store API | https://atqaa-medusa-store.onrender.com/store |
| Admin UI | https://atqaa-medusa-store.onrender.com/app/ |
| Admin API | https://atqaa-medusa-store.onrender.com/admin |

## Engineering Role Matrix & Assignee Mapping

| Role | Specialist Track | Primary Technical Responsibilities | Jira Assignee (Full Name & Email) |
| :--- | :--- | :--- | :--- |
| **Student A** | **Lead QE & Playwright Specialist** | Web UI Page Object Model (POM), E2E Checkout flows, Admin Fulfillment verification, CI/CD Pipeline orchestration. | Ye Yint Myint Myat - 2500it10016@vanlangsaigon.edu.vn |
| **Student B** | **API Automation Engineer** | Postman Collections, Dynamic JS chaining, Pre-request & Test scripts, Newman CLI runner integration. | Thae Phyu Aung Myo - 2500it10013@vanlangsaigon.edu.vn |
| **Student C** | **Synthetic Data & Performance Specialist** | GDPR Synthetic Test Data generation (1,000+ rows), k6 Load Engine scripts, Stress/Soak test execution. | Ye Yint Myint Myat - 2500it10016@vanlangsaigon.edu.vn |

> Team04 has 2 members: Ye Yint Myint Myat covers both the Student A and Student C roles.

## Repository layout

```
postman/
  collections/    Team04_Medusa_API_Collection.postman_collection.json
  environments/   Medusa_Staging_Env.postman_environment.json
  data/           test_data_checkout.csv   (DDT dataset, 10 rows)
playwright/       pages/ (POM), tests/, utils/   + playwright.config.ts at repo root
k6/
  tests/          k6-basic-smoke.ts   (Lab 04 Level 1: 5 VUs, 20 s, GET /store/products)
                  k6_load_test.js     (Lab 04 Level 3: 20→50→0 VUs, cart → line-item chain, SLA gates)
scripts/          generate_synthetic_customers.py (Lab 04 dataset generator)
data/             medusa_synthetic_customers_1k.csv (1,000 GDPR-safe rows, 5% edge cases)
docs/             Sprint 1 survey, Prompt_Log, Requirement Profile
reports/          Newman + k6 HTML reports (k6_performance_report.html, k6_summary.json, k6_cli_output.log)
.github/workflows/testing-pipeline.yml
```

## Running the API suite locally (Newman CLI)

```bash
npm install                 # installs newman + newman-reporter-htmlextra
npm run warmup              # wakes the Render free-tier server (cold start ~30-50 s)
npm run test:api            # 1 run, default customer data
npm run test:api:ddt        # 10 iterations with postman/data/test_data_checkout.csv
```

## Lab 03 — Web UI Automation with Playwright (Page Object Model)

Web UI automation for the Medusa.js cloud staging stack using **Playwright + TypeScript** and the
**Page Object Model**.

| System | URL |
| --- | --- |
| Storefront (Vercel) | https://atqaa-medusa-storefront.vercel.app/vn |
| Admin Dashboard (Render) | https://atqaa-medusa-store.onrender.com/app/ |

### Project structure

```
playwright.config.ts            # Chromium + Firefox, workers: 1, cloud timeouts, failure artifacts
playwright/
├── pages/                      # Locators + user actions (assertions only in expect*() helpers)
│   ├── BasePage.ts             # navigateTo (retries cold-start 5xx), waitForPageLoaded, clickElement, fillInput
│   ├── ProductPage.ts          # openProductFromStore, selectSize/Color, addToCart, expectVariantUnavailable
│   ├── CartPage.ts             # cart drawer, Cart (1) counter, updateItemQuantity, proceedToCheckout
│   ├── CheckoutPage.ts         # fillGuestShippingAddress, submitEmptyShippingForm, expectValidationErrors, placeOrder
│   ├── AdminLoginPage.ts       # loginAsAdmin, loginWithInvalidCredentials, expectLoginErrorMessage
│   ├── AdminOrderPage.ts       # openOrderByEmail, expectOrderDetails
│   └── components/
│       └── HeaderComponent.ts  # shared storefront header: Cart (n) link/badge, menu, Store link
├── utils/
│   ├── env.ts                  # URLs, admin credentials, .env loading
│   └── order-state.ts          # TC07 → TC11 order hand-off (playwright/.auth/, per browser)
└── tests/                      # Flows + web-first assertions — zero raw selectors
    ├── product-pom.spec.ts     # Suite 1: TC01–TC06
    ├── checkout.spec.ts        # Suite 2: TC07–TC09
    ├── admin-order.spec.ts     # Suite 3: TC10–TC11
    └── data/test-data.ts
```

### Test cases

| ID | Suite | Type | Scenario |
| --- | --- | --- | --- |
| TC01 | product-pom | Positive | Classic T-Shirt title and price render |
| TC02 | product-pom | Positive | M / White added to bag → `Cart (1)` and drawer |
| TC03 | product-pom | Positive | Switch S → L → M and Black → White, the final variant is added |
| TC04 | product-pom | Positive | Drawer item (qty, price, subtotal) matches the header counter |
| TC05 | product-pom | Negative | Out-of-stock guard: CTA reads "Out of stock" and is disabled, cart stays 0 |
| TC06 | product-pom | Negative | Size only (no color): CTA stays disabled, cart stays 0 |
| TC07 | checkout | Positive | Guest checkout: cart qty 1 → 2 → address → Standard Shipping → Manual Payment → order confirmation |
| TC08 | checkout | Negative | Email/Address/City empty → HTML5 validation keeps the address step |
| TC09 | checkout | Negative | `student-invalid-email` → email validation error, no progression |
| TC10 | admin-order | Negative | Invalid admin login → "Invalid email or password", stays on `/app/login` |
| TC11 | admin-order | Positive | Admin login → open TC07's order → email, line item, payment status |

> **TC05 note:** the brief suggests *L + Burgundy* as an out-of-stock variant, but on staging every
> Classic T-Shirt combination is currently in stock. TC05 therefore checks the guard the storefront
> really enforces: until a purchasable variant is resolved, the CTA reads "Out of stock" and is disabled.

### Setup

```bash
npm install
npx playwright install --with-deps chromium firefox
```

#### Admin credentials (TC11)

TC11 signs in to Medusa Admin. Put the course-provided credentials in a git-ignored `.env` file in
the project root (never commit them):

```
MEDUSA_ADMIN_EMAIL=<admin email from the Lab 03 brief>
MEDUSA_ADMIN_PASSWORD=<admin password from the Lab 03 brief>
```

In GitHub Actions, add the same names as repository secrets. Without them TC11 is skipped.

### Run — Local VS Code (headed)

```bash
npx playwright test                                              # all suites, Chromium + Firefox
npx playwright test playwright/tests/product-pom.spec.ts --project=chromium --headed
npx playwright test -g "TC02" --project=chromium --headed
npx playwright test --ui                                         # interactive UI mode
npx playwright show-report                                       # HTML report
npx playwright show-trace test-results/<test-folder>/trace.zip   # Trace Viewer
```

### Run — GitHub Codespaces (headless)

```bash
npx playwright test
npx playwright test playwright/tests/product-pom.spec.ts --project=chromium
npx playwright test --ui --ui-host=0.0.0.0
npx playwright show-report --host 0.0.0.0                        # open forwarded port 9323
```

#### Project order

`chromium-admin` / `firefox-admin` depend on `chromium` / `firefox`, so TC11 always verifies the order
that TC07 placed in the same browser (`playwright/.auth/last-order-<browser>.json`).

### Stability decisions

- `workers: 1`, `fullyParallel: false` — avoids throttling on the free-tier backend (`POST /store/carts`).
- `timeout: 60s`, `expect.timeout: 20s`, `navigationTimeout: 45s`, `retries: 1`.
- `BasePage.navigateTo()` repeats navigation while Vercel returns a cold-start 5xx.
- `ProductPage.addToCart()` waits for the `?v_id=` URL sync to finish before clicking: clicking during
  that update makes the storefront silently drop the add.
- Zero `waitForTimeout()` calls — synchronisation is done with web-first assertions and request/response events.

## Lab 04 — Synthetic Data & Performance Testing with k6

| Asset | Path |
| --- | --- |
| Smoke test (Level 1) | `k6/tests/k6-basic-smoke.ts` |
| Synthetic dataset (Level 2) | `data/medusa_synthetic_customers_1k.csv` — regenerate with `python3 scripts/generate_synthetic_customers.py` |
| Load test (Level 3) | `k6/tests/k6_load_test.js` |
| HTML dashboard / raw summary | `reports/k6_performance_report.html`, `reports/k6_summary.json` |

```bash
brew install k6          # macOS (Codespaces: see the Lab 04 brief, Method A1/A2)
k6 run k6/tests/k6-basic-smoke.ts
k6 run k6/tests/k6_load_test.js          # ~8 min; run from the repository root
```

* Every Store API call sends `x-publishable-api-key` (Medusa v2 returns 400 without it). Override with `-e PUBLISHABLE_KEY=...`.
* The CSV is parsed once with `SharedArray` + papaparse (quoted addresses contain commas).
* Edge-case rows are normalised before the API (quantity ≤ 0 → 1, > 10 → 10). SQL-injection-like rows are
  blocked by Cloudflare's WAF with 403, which the script treats as the expected result.
The HTML Extra report is written to `reports/Team04_API_Automation_Report.html`.
The same steps run in GitHub Actions (`.github/workflows/testing-pipeline.yml`) on every push and pull request to `main`.

## Workflow conventions

- Branch names and commits carry the Jira key, e.g. `feature/MED-41-export-postman-jsons`, `MED-41 #done Export Postman JSON`.
- `main` is protected: PR + approval + passing status checks required.
