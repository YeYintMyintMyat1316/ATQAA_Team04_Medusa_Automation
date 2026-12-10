# Lab 04 – Individual Assignments (Group 2 & Group 3) – Team04

Target: `https://atqaa-medusa-store.onrender.com` (Render Free Tier, 512 MB RAM, 0.1 shared vCPU).
Runner: macOS, Grafana k6 v2.4.0. Run date: 2026-12-09.
Dataset: `data/medusa_synthetic_customers_1k.csv` (Sprint 7, 1,000 rows, loaded once through `SharedArray`).

| Item | Group 2 – Cart & Checkout | Group 3 – Authentication |
|---|---|---|
| Logic module | `k6/utils/group2_checkout_team04.js` | `k6/utils/group3_auth_team04.js` |
| Test script | `k6/tests/k6_group2_checkout_team04.js` | `k6/tests/k6_group3_auth_team04.js` |
| HTML report | `k6/reports/6_group2_checkout_team04.html` | `k6/reports/7_group3_auth_team04.html` |
| Load profile | 30s → 15 VUs, 1m30s @ 15, 30s → 0 | 30s → 10 VUs, 1m30s @ 10, 30s → 0 |
| SLA gates | `p(95)<2000`, `rate<0.02` | `p(95)<2500`, `rate<0.05` |

How to run (from the repository root; secrets come from Codespaces / `__ENV`):

```bash
echo $MEDUSA_BACKEND_URL
k6 run k6/tests/k6_group2_checkout_team04.js
k6 run k6/tests/k6_group3_auth_team04.js
```

## 1. Results

| Metric | Group 2 – Checkout | Group 3 – Auth |
|---|---|---|
| Total requests (`http_reqs`) | 110 (0.61 req/s) | 213 (1.39 req/s) |
| Completed iterations | 10 | 71 |
| Error rate (`http_req_failed`) | **0.91 %** (1 × HTTP 502) – gate PASS | **0.94 %** (2 × HTTP 403) – gate PASS |
| Avg `http_req_duration` | 18,563 ms | 5,388 ms |
| P(95) `http_req_duration` | **39,370 ms** – gate BREACHED (< 2,000) | **9,854 ms** – gate BREACHED (< 2,500) |
| P(95) `http_req_waiting` (TTFB) | 39,370 ms | 9,853 ms |
| P(95) `http_req_receiving` | 7.2 ms | 0.27 ms |
| Checks passed | 150 / 152 (98.7 %) | 422 / 426 (99.1 %) |

Overall verdict: both suites **FAIL** the latency SLA but **PASS** the error-rate SLA. The functional
flow is correct under load (99 % of checks pass); the backend is too slow on the free tier.

### Group 2 – GET vs. POST waiting time (required analysis)

| Custom trend | Avg | Median | P(95) |
|---|---|---|---|
| `g2_get_waiting` (GET /products, GET /shipping-options) | 7,245 ms | 8,691 ms | **12,277 ms** |
| `g2_post_waiting` (POST /carts, /line-items, /carts/:id) | 23,093 ms | 26,023 ms | **39,876 ms** |

POST writes wait about **3.2× longer** than GET reads at P(95). A cart write in Medusa v2 is not one
`INSERT`: each `POST /line-items` runs a workflow that loads the cart, resolves the variant's price in the
region, checks the sales channel and inventory rules, writes the line item, then **recalculates the whole
cart** (totals, taxes, promotions) inside a transaction. With 15 VUs those transactions queue for the
small shared PostgreSQL connection pool and hold row locks on the cart, so each new write waits for
the ones in front of it. GET requests are read-only, need no locks and can share connections, so they
stay comparatively faster (though still far above the SLA because the 0.1 vCPU is saturated).

Defect found while building the test: adding a variant that has **no price in the Vietnam/VND region**
(Shirataki Noodles, Japanese Shadowing Practice Book, PlayStation 5, D-7000) returns
`HTTP 500 {"code":"unknown_error"}` instead of a 4xx validation error. The first run had 25 such errors (18 %).
The script now selects only variants with a `calculated_price` in the region, and the 500s disappeared.
This should be logged as a backend bug (Medusa should answer 400 for unpriced variants).

### Group 3 – why authentication is CPU-heavy (required analysis)

| Custom trend | Avg | P(95) |
|---|---|---|
| `g3_register_waiting` (POST /auth/customer/emailpass/register) | 6,654 ms | **10,545 ms** |
| `g3_login_waiting` (POST /auth/customer/emailpass) | 5,586 ms | **9,795 ms** |
| `g3_create_customer_waiting` (POST /store/customers) | 3,921 ms | 7,712 ms |

The request and response bodies are tiny (≈ 80 bytes in, a ≈ 400-byte JWT out; `http_req_receiving`
P(95) = 0.27 ms), yet TTFB is ~10 s. The time is spent computing, not transferring data:

1. **Password hashing is designed to be slow.** Medusa's emailpass provider hashes passwords with
   **scrypt**, a deliberately expensive key-derivation function (tunable CPU + memory cost) so that
   brute-forcing stolen hashes is impractical. Register = one hash; login = re-hash the submitted password
   and compare. That cost is paid on every call, whatever the payload size.
2. **0.1 shared vCPU.** One hash that takes tens of milliseconds on a normal core takes ~10× longer on a
   tenth of a core. With 10 VUs, hashes queue behind each other, and Node.js runs crypto on a small libuv
   thread pool (4 threads by default), so requests wait for both a thread and CPU time.
3. **Extra work around the hash:** a uniqueness lookup on the auth identity, inserts into
   `auth_identity` / `provider_identity`, and JWT signing.

That is why the rule says to cap concurrency on auth endpoints: past a few concurrent hashes the CPU is
100 % busy and every other endpoint on the same instance slows down too.

Infrastructure note: in an earlier full run, Render's edge started answering **HTTP 403 "Blocked"**
(HTML page, ~48 ms) to 816 of 842 register calls once sustained sign-up traffic built up. These are not
Medusa responses; they come from the platform's abuse protection. The final run (after a cool-down)
had only 2 of these 403s. For CI, auth load tests should run against a host that does not rate-limit the
test runner, or with a lower arrival rate.

## 2. Part IV – Assessment answers

**Q1 – P(95) vs. average.** The average hides the tail. In Group 3 the *median* duration was 5,477 ms
but P(95) was 9,854 ms. One in twenty users waited almost twice as long as the "typical" user, and the
average (5,388 ms) shows none of that. An SLA on P(95) promises something about 95 % of real users.

**Q2 – CSV without SharedArray.** If `open()` and parsing ran inside `default()`, every VU would re-read
and re-parse 1,000 rows on every iteration. RAM would grow with VUs × iterations, the GC would pause
the runner, and that CPU time would leak into the measured response times. `SharedArray` parses once in
the init stage and shares one read-only copy across all VUs.

**Q3 – Why `sleep()`.** Real users read pages between clicks. Without think time each VU fires requests
back to back, so 15 VUs behave like hundreds of real users: a DoS flood rather than a model of real
traffic. It also makes VU counts impossible to relate to real concurrency.

**Q4 – TTFB isolation (duration 11,979 ms, waiting 11,978 ms, receiving 0.25 ms).** 99.99 % of the time
is spent waiting for the first byte, i.e. inside the Medusa server and PostgreSQL. The network is not the
bottleneck. Our runs show the same: Group 2 waiting P(95) 39,370 ms vs. receiving 7.2 ms.

**Q5 – Vercel TTFB 91 ms vs. LCP 4,838 ms.** The CDN returns the static HTML shell quickly, but the
largest element (the product grid) can only render after the Next.js storefront has fetched product data
from the slow Render backend. LCP therefore tracks backend latency, not CDN latency.

**Q6 – Group 2 vs. Group 3 bottleneck.** Group 2 is I/O- and lock-bound: multi-step cart workflows,
transactions, row locks on the cart and a small shared connection pool (POST P(95) 3.2× GET). Group 3 is
CPU-bound: scrypt hashing on 0.1 vCPU with tiny payloads. Fixes differ too: Group 2 needs pooling, indexes
and shorter transactions; Group 3 needs more CPU cores and limits on concurrent auth requests.

**Q7 – 8 API VUs + 1 browser VU.** Each headless Chromium uses roughly 300–500 MB RAM plus CPU for
rendering. Nine browsers would exhaust a Codespace and the runner would become the bottleneck. API VUs
are cheap and generate the backend load; one real browser is enough to measure FCP/LCP under that load.

**Q8 – Conditional `x-publishable-api-key` from `__ENV`.** Committing keys leaks them through Git history
and trips GitHub secret scanning. `__ENV` lets the same script use different keys per environment (local,
Codespaces, CI). Adding the header only when the key exists avoids sending `undefined` and lets the script
fail with a clear warning instead of a crash.

**Q9 – Getting P(95) from ~5,300 ms to < 500 ms.**
1. **Redis caching** for catalog and product search (`GET /store/products`, regions, shipping options):
   most traffic is reads, and served from cache they skip PostgreSQL entirely.
2. **PgBouncer + indexes** (`cart_id`, `variant_id`, `line_item.cart_id`, auth identity email): stops
   connection exhaustion and shortens lock time during checkout spikes.
3. **Dedicated compute** (≥ 2 GB RAM, ≥ 1 dedicated vCPU, no sleep on idle) plus horizontal scaling:
   removes CPU throttling that turns millisecond scrypt hashes into 10-second ones.
