// ============================================================================
// Lab 04 - shared helpers for Thae Phyu Aung Myo's suites (Group 2, Group 3, Hybrid, 80/20)
// Environment comes only from __ENV (CI/CD security rule): MEDUSA_BACKEND_URL,
// MEDUSA_PUBLISHABLE_KEY, MEDUSA_STOREFRONT_URL. Nothing secret is hard-coded.
// ============================================================================
import http from 'k6/http';
import { SharedArray } from 'k6/data';
import { sleep as pause } from 'k6';
import papaparse from './papaparse.js';

export const BACKEND_URL = (__ENV.MEDUSA_BACKEND_URL || 'https://atqaa-medusa-store.onrender.com').replace(/\/+$/, '');
export const STORE_URL = `${BACKEND_URL}/store`;
export const AUTH_URL = `${BACKEND_URL}/auth/customer/emailpass`;
export const STOREFRONT_URL = (__ENV.MEDUSA_STOREFRONT_URL || 'https://atqaa-medusa-storefront.vercel.app').replace(/\/+$/, '');
export const COUNTRY_CODE = (__ENV.COUNTRY_CODE || 'vn').toLowerCase(); // the only staging region is Vietnam
const PUBLISHABLE_KEY = __ENV.MEDUSA_PUBLISHABLE_KEY || '';

if (!PUBLISHABLE_KEY) {
  console.warn('[WARNING] MEDUSA_PUBLISHABLE_KEY is missing! Store API calls will fail with HTTP 400.');
}

/** Request params; the publishable key header is attached only when the key is set. */
export function req(name, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (PUBLISHABLE_KEY) headers['x-publishable-api-key'] = PUBLISHABLE_KEY;
  if (token) headers.Authorization = `Bearer ${token}`;
  return { headers, tags: { name }, timeout: '60s' };
}

/** Sprint 7 synthetic customers, parsed ONCE in the init stage and shared read-only by all VUs. */
export const customers = new SharedArray('thae_customers_1k', function () {
  const raw = open('../../data/medusa_synthetic_customers_1k.csv');
  return papaparse
    .parse(raw, { header: true, skipEmptyLines: true })
    .data.filter((r) => r.customer_email && String(r.customer_email).endsWith('.com'))
    .map((r) => {
      const parts = String(r.shipping_address || '').split(',').map((s) => s.trim());
      return {
        email: String(r.customer_email).toLowerCase(),
        first_name: String(r.first_name || 'Test').slice(0, 60),
        last_name: String(r.last_name || 'Customer').slice(0, 60),
        address_1: (parts[0] || '1 Test Street').slice(0, 120),
        city: (parts[1] || 'Ho Chi Minh').slice(0, 60),
        postal_code: String(r.postal_code || '700000') || '700000',
      };
    });
});

export const pickCustomer = () => customers[Math.floor(Math.random() * customers.length)];
export const isOk = (r) => r.status === 200 || r.status === 201;
export const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

export function logIfFailed(res) {
  if (res.status === 0 || res.status >= 400) {
    const url = res.request.url.replace(/(cart|variant)_[A-Z0-9]+/g, '$1_:id').split('?')[0];
    console.warn(`[${res.request.method} ${url}] HTTP ${res.status} ${res.error || ''} ${String(res.body || '').slice(0, 120)}`);
  }
  return res;
}

/**
 * setup(): the Render free tier may still be waking up, so retry GET /store/regions,
 * then resolve the Vietnam region and the purchasable variants once for the whole run
 * (priced in the region and not inventory-managed, so the test never drains real stock).
 */
export function resolveCatalog() {
  let res;
  for (let attempt = 1; attempt <= 10; attempt++) {
    res = http.get(`${STORE_URL}/regions`, req('setup GET /store/regions'));
    if (res.status === 200) break;
    console.warn(`setup: GET /store/regions HTTP ${res.status}, retry ${attempt}/10`);
    pause(10);
  }
  const regions = res.status === 200 ? res.json('regions') || [] : [];
  const region = regions.find((r) => (r.countries || []).some((c) => c.iso_2 === COUNTRY_CODE)) || regions[0];
  if (!region) throw new Error(`No region (HTTP ${res.status}). Check MEDUSA_BACKEND_URL / MEDUSA_PUBLISHABLE_KEY.`);

  const prod = http.get(`${STORE_URL}/products?fields=*variants,*variants.calculated_price&region_id=${region.id}&limit=50`, req('setup GET /store/products'));
  const products = prod.status === 200 ? prod.json('products') || [] : [];
  const variantIds = products
    .flatMap((p) => p.variants || [])
    .filter((v) => v.manage_inventory === false && v.calculated_price && v.calculated_price.calculated_amount != null)
    .map((v) => v.id);
  const handles = products.map((p) => p.handle).filter(Boolean);
  if (variantIds.length === 0) throw new Error('No priced, non-inventory variants found.');
  return { regionId: region.id, variantIds, handles };
}
