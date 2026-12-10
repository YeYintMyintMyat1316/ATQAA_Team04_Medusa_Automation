// ============================================================================
// Lab 04 - Hybrid API + GUI flows (Thae Phyu Aung Myo)
// apiShoppingFlow():     backend load through the Store API (lightweight protocol VUs)
// frontendBrowserFlow(): one real headless Chromium (k6/browser) opening the Vercel storefront,
//                        so k6 records Core Web Vitals (browser_web_vital_fcp / _lcp)
// ============================================================================
import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { browser } from 'k6/browser';
import { STORE_URL, STOREFRONT_URL, COUNTRY_CODE, req, pickCustomer, isOk, randInt, logIfFailed } from './common_thaephyuaungmyo.js';

export function apiShoppingFlow(data) {
  const customer = pickCustomer();
  group('API 1. Browse products', () => {
    const res = logIfFailed(http.get(`${STORE_URL}/products?region_id=${data.regionId}&limit=12`, req('GET /store/products')));
    check(res, { 'API products 200': (r) => r.status === 200 });
  });
  sleep(1);
  group('API 2. Create cart and add item', () => {
    const cart = logIfFailed(http.post(`${STORE_URL}/carts`, JSON.stringify({ region_id: data.regionId, email: customer.email }), req('POST /store/carts')));
    check(cart, { 'API cart created': isOk });
    if (!isOk(cart)) return;
    const variantId = data.variantIds[randInt(0, data.variantIds.length - 1)];
    const item = logIfFailed(http.post(`${STORE_URL}/carts/${cart.json('cart.id')}/line-items`, JSON.stringify({ variant_id: variantId, quantity: 1 }), req('POST /store/carts/:id/line-items')));
    check(item, { 'API item added': isOk });
  });
  sleep(1);
}

export async function frontendBrowserFlow(data) {
  const page = await browser.newPage();
  try {
    // Store listing page: the product grid is rendered only after the backend answers
    await page.goto(`${STOREFRONT_URL}/${COUNTRY_CODE}/store`, { waitUntil: 'load', timeout: 90000 });
    const grid = page.locator('[data-testid="product-wrapper"]');
    await grid.first().waitFor({ state: 'visible', timeout: 90000 });
    check(true, { 'UI store page rendered products': () => true });

    // Product detail page of a real product
    const handle = data.handles[randInt(0, data.handles.length - 1)];
    await page.goto(`${STOREFRONT_URL}/${COUNTRY_CODE}/products/${handle}`, { waitUntil: 'load', timeout: 90000 });
    await page.locator('h2').first().waitFor({ state: 'visible', timeout: 90000 });
    check(true, { 'UI product page rendered': () => true });
  } catch (e) {
    console.warn(`[browser] ${e}`);
    check(false, { 'UI store page rendered products': (v) => v });
  } finally {
    await page.close();
  }
  sleep(2);
}
