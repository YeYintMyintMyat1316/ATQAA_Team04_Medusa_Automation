// ============================================================================
// Lab 04 - Assignment A (Group 2: Shopping Cart & Checkout, write-heavy)
// Logic module: reusable checkout journey. Load profile and SLA gates live in
// k6/tests/k6_group2_checkout_team04.js.
// ============================================================================
import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { SharedArray } from 'k6/data';
import { Trend } from 'k6/metrics';
import papaparse from './papaparse.js';

// ----------------------------------------------------------------------------
// Environment (CI/CD security rule: secrets only through __ENV, never hardcoded)
// ----------------------------------------------------------------------------
const BACKEND_URL = (__ENV.MEDUSA_BACKEND_URL || 'https://atqaa-medusa-store.onrender.com').replace(/\/+$/, '');
const BASE_URL = `${BACKEND_URL}/store`;
const PUBLISHABLE_KEY = __ENV.MEDUSA_PUBLISHABLE_KEY || '';
// Staging has a single region (Vietnam, VND); every shipping address must use a country of that region.
const COUNTRY_CODE = (__ENV.COUNTRY_CODE || 'vn').toLowerCase();

if (!PUBLISHABLE_KEY) {
  console.warn('[WARNING] MEDUSA_PUBLISHABLE_KEY is missing! Store API calls will fail with HTTP 400.');
}

const headers = { 'Content-Type': 'application/json' };
if (PUBLISHABLE_KEY) headers['x-publishable-api-key'] = PUBLISHABLE_KEY;

function params(name) {
  // `name` groups dynamic URLs (cart ids) into one row in the report.
  return { headers, tags: { name } };
}

// ----------------------------------------------------------------------------
// Sprint 7 synthetic customers: parsed once in the init stage, shared by all VUs
// ----------------------------------------------------------------------------
const customers = new SharedArray('g2_customers_1k', function () {
  const raw = open('../../data/medusa_synthetic_customers_1k.csv');
  return papaparse
    .parse(raw, { header: true, skipEmptyLines: true })
    .data.map((row) => {
      // Sprint 7 CSV stores "street, city, CC" in one shipping_address column.
      const parts = String(row.shipping_address || '').split(',').map((s) => s.trim());
      return {
        email: row.customer_email || row.email,
        first_name: row.first_name,
        last_name: row.last_name,
        address_1: parts[0] || row.address_1 || 'Unknown street',
        city: parts[1] || row.city || 'Unknown city',
        postal_code: String(row.postal_code || '000000'),
      };
    })
    .filter((c) => c.email);
});

// ----------------------------------------------------------------------------
// Custom trends for the required analysis: TTFB of reads vs. database writes
// ----------------------------------------------------------------------------
export const getWaiting = new Trend('g2_get_waiting', true);
export const postWaiting = new Trend('g2_post_waiting', true);

function track(res) {
  if (res.status >= 400 || res.status === 0) {
    const url = res.request.url.replace(/(cart|variant)_[A-Z0-9]+/g, '$1_:id');
    console.warn(`[${res.request.method} ${url}] HTTP ${res.status} ${res.error || ''} ${String(res.body || '').slice(0, 160)}`);
  }
  if (res.request.method === 'GET') getWaiting.add(res.timings.waiting);
  else postWaiting.add(res.timings.waiting);
  return res;
}

const ok = (r) => r.status === 200 || r.status === 201;

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function shuffle(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ----------------------------------------------------------------------------
// setup(): resolve the region once so every VU creates carts in a valid region
// ----------------------------------------------------------------------------
export function checkoutSetup() {
  if (__ENV.REGION_ID) return { regionId: __ENV.REGION_ID };
  const res = http.get(`${BASE_URL}/regions`, params('GET /store/regions'));
  const regions = res.status === 200 ? res.json('regions') || [] : [];
  const match = regions.find((r) => (r.countries || []).some((c) => c.iso_2 === COUNTRY_CODE)) || regions[0];
  if (!match) throw new Error(`No region found (HTTP ${res.status}). Check MEDUSA_BACKEND_URL / MEDUSA_PUBLISHABLE_KEY.`);
  return { regionId: match.id };
}

// ----------------------------------------------------------------------------
// Main journey: 5 API transactions required by the handbook
// ----------------------------------------------------------------------------
export function checkoutFlow(data) {
  const customer = customers[Math.floor(Math.random() * customers.length)];
  const regionId = data.regionId;
  let variantIds = [];
  let cartId = null;

  group('01_GET products with variants', () => {
    const res = track(
      http.get(
        `${BASE_URL}/products?fields=*variants,*variants.calculated_price&region_id=${regionId}&limit=50`,
        params('GET /store/products')
      )
    );
    check(res, { 'GET /products?fields=*variants is 200': (r) => r.status === 200 });
    if (res.status === 200) {
      const products = res.json('products') || [];
      // Purchasable = priced in this region (unpriced variants make Medusa return HTTP 500 on add-to-cart)
      // and not inventory-managed (so the load test never drains real stock).
      variantIds = products
        .flatMap((p) => p.variants || [])
        .filter((v) => v.manage_inventory === false && v.calculated_price && v.calculated_price.calculated_amount != null)
        .map((v) => v.id);
    }
    check(variantIds, { 'at least one purchasable variant found': (v) => v.length > 0 });
  });
  sleep(1);

  group('02_POST create cart (Sprint 7 customer)', () => {
    const res = track(
      http.post(`${BASE_URL}/carts`, JSON.stringify({ region_id: regionId, email: customer.email }), params('POST /store/carts'))
    );
    check(res, { 'POST /carts is 200/201': ok });
    if (ok(res)) cartId = res.json('cart.id');
  });
  if (!cartId || variantIds.length === 0) {
    sleep(1);
    return;
  }
  sleep(1);

  group('03_POST add line items (qty 1-3)', () => {
    // 2-3 different products, each with a random quantity between 1 and 3
    shuffle(variantIds)
      .slice(0, randInt(2, 3))
      .forEach((variantId) => {
        const res = track(
          http.post(
            `${BASE_URL}/carts/${cartId}/line-items`,
            JSON.stringify({ variant_id: variantId, quantity: randInt(1, 3) }),
            params('POST /store/carts/:id/line-items')
          )
        );
        check(res, { 'POST /line-items is 200/201': ok });
      });
  });
  sleep(1);

  group('04_POST update shipping address & email', () => {
    const payload = {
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
    const res = track(http.post(`${BASE_URL}/carts/${cartId}`, JSON.stringify(payload), params('POST /store/carts/:id')));
    check(res, {
      'POST /carts/:id is 200': (r) => r.status === 200,
      'cart has shipping address': (r) => r.status === 200 && !!r.json('cart.shipping_address'),
    });
  });
  sleep(1);

  group('05_GET shipping options for cart', () => {
    const res = track(
      http.get(`${BASE_URL}/shipping-options?cart_id=${cartId}`, params('GET /store/shipping-options?cart_id=:id'))
    );
    check(res, {
      'GET /shipping-options is 200': (r) => r.status === 200,
      'at least one shipping option': (r) => r.status === 200 && (r.json('shipping_options') || []).length > 0,
    });
  });

  // Think time before the next simulated shopper
  sleep(1);
}
