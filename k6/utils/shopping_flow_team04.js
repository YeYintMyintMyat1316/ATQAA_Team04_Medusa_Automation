// ============================================================================
// Sprint 8 (MED-91 stress, MED-92 soak) - standard shopping journey, Team04
// GET /store/products -> POST /store/carts (Sprint 7 customer) -> POST /store/carts/:id/line-items
// Load profiles and SLA gates live in k6/tests/k6_stress_test_team04.js and k6_soak_test_team04.js.
// ============================================================================
import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { SharedArray } from 'k6/data';
import { Counter } from 'k6/metrics';
import papaparse from './papaparse.js';

// Secrets only through __ENV (CI/CD security rule)
const BACKEND_URL = (__ENV.MEDUSA_BACKEND_URL || 'https://atqaa-medusa-store.onrender.com').replace(/\/+$/, '');
const BASE_URL = `${BACKEND_URL}/store`;
const PUBLISHABLE_KEY = __ENV.MEDUSA_PUBLISHABLE_KEY || '';
const COUNTRY_CODE = (__ENV.COUNTRY_CODE || 'vn').toLowerCase(); // the only staging region is Vietnam
const MAX_QTY = 10;

if (!PUBLISHABLE_KEY) {
  console.warn('[WARNING] MEDUSA_PUBLISHABLE_KEY is missing! Store API calls will fail with HTTP 400.');
}

const headers = { 'Content-Type': 'application/json' };
if (PUBLISHABLE_KEY) headers['x-publishable-api-key'] = PUBLISHABLE_KEY;
const params = (name) => ({ headers, tags: { name } });

// Sprint 7 dataset: parsed once in the init stage, shared read-only by every VU
const customers = new SharedArray('team04_customers_1k', function () {
  const raw = open('../../data/medusa_synthetic_customers_1k.csv');
  return papaparse
    .parse(raw, { header: true, skipEmptyLines: true })
    .data.filter((r) => r.customer_email)
    .map((r) => {
      const parts = String(r.shipping_address || '').split(',').map((s) => s.trim());
      const qty = parseInt(r.quantity, 10);
      return {
        email: r.customer_email,
        first_name: String(r.first_name).slice(0, 100),
        last_name: String(r.last_name).slice(0, 100),
        address_1: (parts[0] || 'Unknown street').slice(0, 200),
        city: (parts[1] || 'Ho Chi Minh').slice(0, 100),
        postal_code: String(r.postal_code || '700000'),
        // business rule applied before the API call: quantity normalised to 1..10
        quantity: Number.isFinite(qty) ? Math.min(Math.max(qty, 1), MAX_QTY) : 1,
      };
    });
});

/** Server-side failures (5xx) and connection errors - the signal used to find the breakpoint. */
export const serverErrors = new Counter('team04_server_errors');

const ok = (r) => r.status === 200 || r.status === 201;

function track(res) {
  if (res.status === 0 || res.status >= 500) {
    serverErrors.add(1);
    console.warn(`[${res.request.method} ${res.request.url.replace(/(cart)_[A-Z0-9]+/g, '$1_:id')}] HTTP ${res.status} ${res.error || ''}`);
  }
  return res;
}

/**
 * setup(): resolve the region and the purchasable variants once (priced in the region and not
 * inventory-managed, so the load never drains stock and never hits the HTTP 500 that unpriced
 * variants cause on add-to-cart).
 */
export function flowSetup() {
  // Render's free tier can still be waking up / recovering (HTTP 502/503): retry for up to ~3 minutes
  let regionsRes;
  for (let attempt = 1; attempt <= 12; attempt++) {
    regionsRes = http.get(`${BASE_URL}/regions`, Object.assign(params('GET /store/regions'), { timeout: '60s' }));
    if (regionsRes.status === 200) break;
    console.warn(`setup: GET /store/regions HTTP ${regionsRes.status}, retry ${attempt}/12 in 15 s`);
    sleep(15);
  }
  const regions = regionsRes.status === 200 ? regionsRes.json('regions') || [] : [];
  const region = regions.find((r) => (r.countries || []).some((c) => c.iso_2 === COUNTRY_CODE)) || regions[0];
  if (!region) throw new Error(`No region (HTTP ${regionsRes.status}). Check MEDUSA_BACKEND_URL / MEDUSA_PUBLISHABLE_KEY.`);

  const prodRes = http.get(
    `${BASE_URL}/products?fields=*variants,*variants.calculated_price&region_id=${region.id}&limit=50`,
    params('GET /store/products'),
  );
  const variantIds = (prodRes.json('products') || [])
    .flatMap((p) => p.variants || [])
    .filter((v) => v.manage_inventory === false && v.calculated_price && v.calculated_price.calculated_amount != null)
    .map((v) => v.id);
  if (variantIds.length === 0) throw new Error('No priced, non-inventory variants found for the load test.');
  return { regionId: region.id, variantIds };
}

export function shoppingFlow(data) {
  const customer = customers[Math.floor(Math.random() * customers.length)];
  let cartId = null;

  group('01_Browse products', () => {
    const res = track(http.get(`${BASE_URL}/products?region_id=${data.regionId}&limit=12`, params('GET /store/products')));
    check(res, { 'GET /products is 200': (r) => r.status === 200 });
  });
  sleep(1);

  group('02_Create cart', () => {
    const payload = {
      region_id: data.regionId,
      email: customer.email,
      shipping_address: {
        first_name: customer.first_name,
        last_name: customer.last_name,
        address_1: customer.address_1,
        city: customer.city,
        postal_code: customer.postal_code,
        country_code: COUNTRY_CODE,
      },
    };
    const res = track(http.post(`${BASE_URL}/carts`, JSON.stringify(payload), params('POST /store/carts')));
    check(res, { 'POST /carts is 200/201': ok });
    if (ok(res)) cartId = res.json('cart.id');
  });

  if (cartId) {
    group('03_Add line item', () => {
      const variantId = data.variantIds[Math.floor(Math.random() * data.variantIds.length)];
      const res = track(
        http.post(
          `${BASE_URL}/carts/${cartId}/line-items`,
          JSON.stringify({ variant_id: variantId, quantity: customer.quantity }),
          params('POST /store/carts/:id/line-items'),
        ),
      );
      check(res, { 'POST /line-items is 200/201': ok });
    });
  }

  // Think time: a real shopper reads the page before the next action
  sleep(1);
}
