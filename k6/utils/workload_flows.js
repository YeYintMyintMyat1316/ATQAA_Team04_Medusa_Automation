// ============================================================================
// Lab 04 - 80/20 workload personas (Thae Phyu Aung Myo)
// browseAndSearchFlow(): 80 % "window shoppers" - read-heavy (list, search, product detail)
// activeBuyerFlow():     20 % "active buyers"   - write-heavy (cart, items, address, shipping)
// ============================================================================
import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { STORE_URL, COUNTRY_CODE, req, pickCustomer, isOk, randInt, logIfFailed } from './common_thaephyuaungmyo.js';

const SEARCH_TERMS = ['shirt', 'tab', 'book', 'noodles', 'sweat', 'pants'];

export function browseAndSearchFlow(data) {
  group('Shopper 1. Browse catalog', () => {
    const res = logIfFailed(http.get(`${STORE_URL}/products?region_id=${data.regionId}&limit=12`, req('GET /store/products')));
    check(res, { 'browse 200': (r) => r.status === 200 });
  });
  sleep(randInt(1, 3));
  group('Shopper 2. Search', () => {
    const q = SEARCH_TERMS[randInt(0, SEARCH_TERMS.length - 1)];
    const res = logIfFailed(http.get(`${STORE_URL}/products?q=${q}&region_id=${data.regionId}`, req('GET /store/products?q=')));
    check(res, { 'search 200': (r) => r.status === 200 });
  });
  sleep(randInt(1, 3));
  group('Shopper 3. View product detail', () => {
    const handle = data.handles[randInt(0, data.handles.length - 1)];
    const res = logIfFailed(http.get(`${STORE_URL}/products?handle=${handle}&region_id=${data.regionId}&fields=*variants`, req('GET /store/products?handle=')));
    check(res, { 'detail 200': (r) => r.status === 200 });
  });
  sleep(randInt(1, 3));
}

export function activeBuyerFlow(data) {
  const customer = pickCustomer();
  let cartId = null;
  group('Buyer 1. Create cart', () => {
    const res = logIfFailed(http.post(`${STORE_URL}/carts`, JSON.stringify({ region_id: data.regionId, email: customer.email }), req('POST /store/carts')));
    check(res, { 'buyer cart created': isOk });
    if (isOk(res)) cartId = res.json('cart.id');
  });
  if (!cartId) return sleep(1);
  sleep(1);
  group('Buyer 2. Add item', () => {
    const variantId = data.variantIds[randInt(0, data.variantIds.length - 1)];
    const res = logIfFailed(http.post(`${STORE_URL}/carts/${cartId}/line-items`, JSON.stringify({ variant_id: variantId, quantity: randInt(1, 2) }), req('POST /store/carts/:id/line-items')));
    check(res, { 'buyer item added': isOk });
  });
  sleep(1);
  group('Buyer 3. Shipping address', () => {
    const body = { shipping_address: { first_name: customer.first_name, last_name: customer.last_name, address_1: customer.address_1, city: customer.city, postal_code: customer.postal_code, country_code: COUNTRY_CODE } };
    const res = logIfFailed(http.post(`${STORE_URL}/carts/${cartId}`, JSON.stringify(body), req('POST /store/carts/:id')));
    check(res, { 'buyer address saved': isOk });
  });
  sleep(1);
  group('Buyer 4. Shipping options', () => {
    const res = logIfFailed(http.get(`${STORE_URL}/shipping-options?cart_id=${cartId}`, req('GET /store/shipping-options')));
    check(res, { 'buyer shipping options 200': (r) => r.status === 200 });
  });
  sleep(1);
}
