// ============================================================================
// Lab 04 - Assignment A: Group 2 Shopping Cart & Checkout (write-heavy)
// Student: Thae Phyu Aung Myo. Load profile and SLA gates: k6/tests/k6_group2_checkout_thaephyuaungmyo.js
// Journey (handbook order):
//   1. GET  /store/products?fields=*variants
//   2. POST /store/carts                         (Sprint 7 CSV customer)
//   3. POST /store/carts/:id/line-items          (2 items, random quantity 1-3)
//   4. POST /store/carts/:id                     (shipping address + email)
//   5. GET  /store/shipping-options?cart_id=:id
// ============================================================================
import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { Trend } from 'k6/metrics';
import { STORE_URL, COUNTRY_CODE, req, pickCustomer, isOk, randInt, logIfFailed, resolveCatalog } from './common_thaephyuaungmyo.js';

// Required analysis: TTFB (http_req_waiting) of reads vs. database writes
export const readWaiting = new Trend('thae_g2_get_waiting', true);
export const writeWaiting = new Trend('thae_g2_post_waiting', true);

function timed(res) {
  logIfFailed(res);
  (res.request.method === 'GET' ? readWaiting : writeWaiting).add(res.timings.waiting);
  return res;
}

export const checkoutSetup = resolveCatalog;

export function checkoutJourney(data) {
  const customer = pickCustomer();
  let cartId = null;

  group('1. Fetch product variants', () => {
    const res = timed(http.get(`${STORE_URL}/products?fields=*variants&region_id=${data.regionId}&limit=20`, req('GET /store/products')));
    check(res, { 'products 200': (r) => r.status === 200, 'products listed': (r) => r.status === 200 && (r.json('products') || []).length > 0 });
  });
  sleep(1);

  group('2. Create cart with Sprint 7 customer', () => {
    const res = timed(http.post(`${STORE_URL}/carts`, JSON.stringify({ region_id: data.regionId, email: customer.email }), req('POST /store/carts')));
    check(res, { 'cart created': isOk });
    if (isOk(res)) cartId = res.json('cart.id');
  });
  if (!cartId) return sleep(1);
  sleep(1);

  group('3. Add items (quantity 1-3)', () => {
    const first = randInt(0, data.variantIds.length - 1);
    const picks = [data.variantIds[first], data.variantIds[(first + 1) % data.variantIds.length]];
    for (const variantId of picks) {
      const res = timed(http.post(`${STORE_URL}/carts/${cartId}/line-items`, JSON.stringify({ variant_id: variantId, quantity: randInt(1, 3) }), req('POST /store/carts/:id/line-items')));
      check(res, { 'line item added': isOk });
    }
  });
  sleep(1);

  group('4. Update shipping address & email', () => {
    const body = {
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
    const res = timed(http.post(`${STORE_URL}/carts/${cartId}`, JSON.stringify(body), req('POST /store/carts/:id')));
    check(res, {
      'cart updated': isOk,
      'address saved': (r) => isOk(r) && r.json('cart.shipping_address.country_code') === COUNTRY_CODE,
    });
  });
  sleep(1);

  group('5. Fetch shipping options', () => {
    const res = timed(http.get(`${STORE_URL}/shipping-options?cart_id=${cartId}`, req('GET /store/shipping-options')));
    check(res, { 'shipping options 200': (r) => r.status === 200, 'at least one option': (r) => r.status === 200 && (r.json('shipping_options') || []).length > 0 });
  });
  sleep(1);
}
