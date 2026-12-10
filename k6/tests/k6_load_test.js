// Lab 04 - Team04 multi-stage load test: data-driven cart checkout chain on Medusa staging.
// Run from the repository root:  k6 run k6/tests/k6_load_test.js
// Writes reports/k6_performance_report.html (k6-reporter) and reports/k6_summary.json.
import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { SharedArray } from 'k6/data';
import { Counter, Rate, Trend } from 'k6/metrics';
import papaparse from 'https://jslib.k6.io/papaparse/5.1.1/index.js';
import { htmlReport } from 'https://raw.githubusercontent.com/benc-uk/k6-reporter/main/dist/bundle.js';
import { textSummary } from 'https://jslib.k6.io/k6-summary/0.0.2/index.js';

// ---------------------------------------------------------------------------
// Environment (override with -e KEY=value)
// ---------------------------------------------------------------------------
const BASE_URL = __ENV.BASE_URL || 'https://atqaa-medusa-store.onrender.com/store';
// Medusa v2 Store API rejects requests without a publishable key (HTTP 400).
const PUBLISHABLE_KEY =
  __ENV.PUBLISHABLE_KEY || 'pk_c6c27bfcd5b891a5cc2f4aec1e85a48a414a1368f4acec3ff7ee4b60dbd1910a';
const REGION_ID = __ENV.REGION_ID || 'reg_01M4BAM8S1CM467KDCWWDKVDWW'; // Vietnam (VND), the only staging region
// Classic T-Shirt variants with manage_inventory = false, so the load never drains real stock.
const VARIANT_IDS = (__ENV.VARIANT_IDS ||
  'variant_01M4CX92CSPR9CG5K72E5YV6DZ,variant_01M4CX92CSVTSXJXMN86H91HGZ,variant_01M4CX92CT6WRYJBNAG9XTADD4,variant_01M4CX92CVMDA3PXVK95ZC09GK'
).split(',');
const MAX_QUANTITY = 10; // business rule applied to synthetic data before it hits the API

const HEADERS = { 'Content-Type': 'application/json', 'x-publishable-api-key': PUBLISHABLE_KEY };

// ---------------------------------------------------------------------------
// Level 2 - memory-efficient CSV ingestion: parsed once, shared read-only by every VU
// ---------------------------------------------------------------------------
const customerData = new SharedArray('customers', function () {
  // papaparse handles quoted fields such as "278 Jurong West Street, Singapore, SG"
  // (a naive split(',') would shift every column after the address).
  const parsed = papaparse.parse(open('../../data/medusa_synthetic_customers_1k.csv'), {
    header: true,
    skipEmptyLines: true,
  });
  return parsed.data.map((row) => ({
    email: row.customer_email,
    firstName: row.first_name,
    lastName: row.last_name,
    address: row.shipping_address,
    postalCode: row.postal_code,
    quantity: parseInt(row.quantity, 10),
    discountCode: row.discount_code || '',
  }));
});

// ---------------------------------------------------------------------------
// Level 3 - staged load profile and SLA quality gates (Student A)
// ---------------------------------------------------------------------------
export const options = {
  stages: [
    { duration: '2m', target: 20 }, // Stage 1: ramp-up to 20 VUs
    { duration: '5m', target: 50 }, // Stage 2: sustained peak load at 50 VUs
    { duration: '1m', target: 0 }, // Stage 3: graceful ramp-down to 0 VUs
  ],
  thresholds: {
    // 95% of requests must complete under 500 ms, 99% under 1000 ms
    http_req_duration: ['p(95)<500', 'p(99)<1000'],
    // Overall HTTP failure rate must remain strictly below 1%
    http_req_failed: ['rate<0.01'],
    // Per-step visibility (reported, same SLA) - shows which step of the chain is slower
    'http_req_duration{step:create_cart}': ['p(95)<500'],
    'http_req_duration{step:add_line_item}': ['p(95)<500'],
    checks: ['rate>0.99'],
  },
  summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'],
};

// Custom business metrics
const cartChainSuccess = new Rate('cart_chain_success'); // cart created AND item added
const checkoutChainDuration = new Trend('checkout_chain_duration', true); // both calls end-to-end
const edgeCaseRows = new Counter('edge_case_rows_used');
const wafBlocked = new Counter('waf_blocked_requests');

// SQL-looking input is blocked by the Cloudflare WAF in front of Render with 403.
// For those synthetic rows 403 is the *correct* outcome, so it must not count as http_req_failed.
const INJECTION_PATTERN = /(drop\s+table|;--|'\))/i;

function isEdgeCase(c) {
  return (
    c.firstName.length > 100 ||
    c.address.length > 200 ||
    c.postalCode === '' ||
    !(c.quantity > 0) ||
    c.quantity > MAX_QUANTITY ||
    /[^\x00-\x7F]/.test(c.firstName + c.lastName + c.address) ||
    INJECTION_PATTERN.test(c.firstName + c.address) ||
    (c.discountCode !== '' && !/^[A-Z0-9]{3,20}$/.test(c.discountCode))
  );
}

export default function () {
  // Pick a random synthetic customer (1,000 rows -> every iteration sends a different payload)
  const customer = customerData[Math.floor(Math.random() * customerData.length)];
  const variantId = VARIANT_IDS[Math.floor(Math.random() * VARIANT_IDS.length)];
  const injectionRow = INJECTION_PATTERN.test(customer.firstName + customer.address);
  if (isEdgeCase(customer)) edgeCaseRows.add(1);

  // Negative / zero / INT32-max quantities are normalised before they reach the API
  const quantity = customer.quantity > 0 ? Math.min(customer.quantity, MAX_QUANTITY) : 1;
  const chainStart = Date.now();
  let chainOk = false;

  group('01 create cart (POST /store/carts)', () => {
    const cartRes = http.post(
      `${BASE_URL}/carts`,
      JSON.stringify({
        region_id: REGION_ID,
        email: customer.email,
        shipping_address: {
          first_name: customer.firstName,
          last_name: customer.lastName,
          address_1: customer.address,
          postal_code: customer.postalCode,
          country_code: 'vn',
        },
        metadata: { discount_code: customer.discountCode, source: 'k6-lab04' },
      }),
      {
        headers: HEADERS,
        tags: { step: 'create_cart', name: 'POST /store/carts' },
        responseCallback: injectionRow ? http.expectedStatuses(200, 201, 403) : undefined,
      },
    );

    if (injectionRow) {
      check(cartRes, { 'injection-like row blocked by WAF (403)': (r) => r.status === 403 });
      if (cartRes.status === 403) wafBlocked.add(1);
      return;
    }

    const cartId = cartRes.status === 200 || cartRes.status === 201 ? cartRes.json('cart.id') : null;
    const cartCreated = check(cartRes, {
      'cart created (200/201)': (r) => r.status === 200 || r.status === 201,
      'cart has id': () => Boolean(cartId),
    });
    if (!cartCreated) return;

    // Think time between browsing and adding to bag
    sleep(Math.random() * 0.5 + 0.5);

    group('02 add line item (POST /store/carts/{id}/line-items)', () => {
      const itemRes = http.post(
        `${BASE_URL}/carts/${cartId}/line-items`,
        JSON.stringify({ variant_id: variantId, quantity }),
        { headers: HEADERS, tags: { step: 'add_line_item', name: 'POST /store/carts/{id}/line-items' } },
      );
      chainOk = check(itemRes, {
        'item added successfully (200)': (r) => r.status === 200,
        'cart contains the variant': (r) =>
          r.status === 200 && (r.json('cart.items') || []).some((i) => i.variant_id === variantId),
      });
    });
  });

  if (!injectionRow) {
    cartChainSuccess.add(chainOk);
    if (chainOk) checkoutChainDuration.add(Date.now() - chainStart);
  }

  // Realistic randomized think-time (1s to 3s)
  sleep(Math.random() * 2 + 1);
}

// Export HTML performance dashboard + machine-readable summary, and keep the CLI summary
export function handleSummary(data) {
  return {
    'reports/k6_performance_report.html': htmlReport(data, { title: 'Team04 Lab 04 - Medusa k6 Load Test' }),
    'reports/k6_summary.json': JSON.stringify(data, null, 2),
    stdout: textSummary(data, { indent: ' ', enableColors: true }),
  };
}
