# Sprint 9 – Full Regression Run & Defect Log (MED-98, MED-99, MED-100)

Team04 · Medusa.js staging (storefront on Vercel, backend/Admin on Render free tier) · 10 Dec 2026

## 1. Regression scope

| Layer | Suite | Where it runs |
|---|---|---|
| API | Postman collection, data-driven (10 iterations of `test_data_checkout.csv`) via `scripts/run-api-tests.js` | CI job **API Regression (Postman / Newman)** |
| UI | Playwright POM suite, 5 spec files, Chromium | CI job **UI E2E (Playwright)** |
| Performance | k6 smoke (`k6/tests/k6_basic_smoke.ts`, P95 gate 6 s in CI) | CI job **Performance Smoke (k6)** |

All three run in `.github/workflows/testing-pipeline.yml` on every push and pull request to `main`, with credentials from the GitHub `staging` environment.

## 2. Results

| Run | API (Newman) | UI (Playwright, Chromium) | k6 smoke |
|---|---|---|---|
| Local baseline, before triage | – | 8 passed, **9 failed** | – |
| CI run 1 (`74744d2`) | 420 requests, 1480 assertions, **1 failed** (one response > 8 s SLA) | 15 passed, **2 failed** | passed |
| Local retest after triage | – | all 9 previously failing tests **passed** | – |
| **CI run 2 (`18cb08a`)** | **420 requests, 1480 assertions, 0 failed** | **17 passed, 0 failed** | **passed** |

## 3. Defect log and triage

Each failure was classified as a **test defect** (the automation was wrong), an **environment issue** (the free-tier staging server), or a **product defect** (the application is wrong).

| ID | Test(s) | Symptom | Root cause | Class | Fix | Retest |
|---|---|---|---|---|---|---|
| D-01 | TC-AD-02, TC-AD-03, TC-AD-04, TC-SF-01 | Timeouts at 10–30 s waiting for Admin pages / delivery step | Hard-coded waits too short for the Render free tier (cold starts, 0.1 vCPU) | Environment + test | One shared `SERVER_TIMEOUT` (60 s, override `PW_SERVER_TIMEOUT_MS`) in `playwright/fixtures/timeouts.ts` used by every backend-dependent wait; longer test/navigation timeouts | Pass |
| D-02 | TC-PDP-05 | Option button not found | The only unmanaged-inventory product (`lenovo-idea-tab-v2`) has one variant, and the storefront does not render option buttons for single-variant products | Test | Select options only when the product has more than one variant | Pass |
| D-03 | SMOKE-E2E-01 | "No variants of this product were found in stock" | The PDP first renders a placeholder panel (all options disabled, "Out of stock") while prices load; the variant search read the placeholder | Test | `addItemToCart()` waits for the interactive panel (`waitForProductActionsReady()`) | Pass |
| D-04 | TC-PDP-06, TC-PDP-07 | Spinner on "Add to cart", cart badge never updates | "Add to cart" was clicked while the client-side navigation to `?v_id=…` (triggered by choosing an option) was still pending, so the add request hung. The API itself adds the same variants in ~2 s | Test | Wait for the `v_id` URL and an enabled button before clicking | Pass |
| D-05 | Newman `[Tier 1] Response time is below 8000ms` (1 of 1480) | One read request over the 8 s SLA | Newman and Playwright ran in parallel against the same free-tier server | Environment / pipeline | CI jobs now run in sequence: API → UI → k6 (MED-97) | Pass (CI run 2) |
| D-06 | Manual API check | `S / Black` of Classic T-Shirt returns `insufficient_inventory` | Stock is 0 and backorder is off | Not a defect (correct behaviour) | – | – |
| D-07 | Manual API check | Add-to-cart `XL / Burgundy` returned HTTP 502 once | Render gateway error under repeated calls; not reproduced | Environment (observed once) | Monitor; covered by k6 results in Lab 04 | Open – watch |

**Product defects found this sprint: none.** All failures were test-design or environment issues. The main risk remains the staging capacity (see the Lab 04 stress/soak results: breakpoint at ~36 VUs).

## 4. Quality gate

- PR #10 merges the pipeline into `main`.
- MED-97: the three jobs are required status checks on `main`, so a pull request cannot merge while a gate is red.
