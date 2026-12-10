import { test as base, expect, request } from '@playwright/test';
import { CartExtendedPage_thaephyuaungmyo } from '../pages/CartExtendedPage_thaephyuaungmyo';

/**
 * Assignment 2 (Thae Phyu Aung Myo) - hybrid API + UI fixtures for the cart page.
 *  - workerContext (scope: 'worker'): GET /store/regions + GET /store/products ONCE per worker and cache
 *    the Vietnam region and a priced variant that is safe to buy repeatedly (not inventory-managed).
 *  - seededCartPage (scope: 'test'): creates a fresh 1-item cart through the Store API, injects the
 *    `_medusa_cart_id` cookie and opens /vn/cart, so every test starts from its own clean cart.
 */
const BACKEND_URL = (process.env.MEDUSA_BACKEND_URL || 'https://atqaa-medusa-store.onrender.com').replace(/\/$/, '');
const STOREFRONT_URL = (process.env.MEDUSA_STOREFRONT_URL || 'https://atqaa-medusa-storefront.vercel.app').replace(/\/$/, '');
const PUBLISHABLE_KEY = process.env.MEDUSA_PUBLISHABLE_KEY;

if (!PUBLISHABLE_KEY) {
  throw new Error('MEDUSA_PUBLISHABLE_KEY is missing. Set it in .env (local) or the GitHub staging environment (CI).');
}

export interface CartWorkerContext {
  regionId: string;
  countryCode: string;
  variantId: string;
  productTitle: string;
  unitPrice: number;
}

export interface SeededCart {
  cartId: string;
  quantity: number;
}

type WorkerFixtures = { workerContext: CartWorkerContext };
type TestFixtures = { seededCart: SeededCart; seededCartPage: CartExtendedPage_thaephyuaungmyo };

const headers = { 'x-publishable-api-key': PUBLISHABLE_KEY, 'Content-Type': 'application/json' };

export const test = base.extend<TestFixtures, WorkerFixtures>({
  workerContext: [
    async ({}, use) => {
      const api = await request.newContext({ baseURL: BACKEND_URL, extraHTTPHeaders: headers });
      try {
        const regionRes = await api.get('/store/regions');
        if (!regionRes.ok()) throw new Error(`GET /store/regions failed (${regionRes.status()})`);
        const { regions } = await regionRes.json();
        const region = regions.find((r: any) => r.countries?.some((c: any) => c.iso_2 === 'vn')) || regions[0];

        const prodRes = await api.get(
          `/store/products?region_id=${region.id}&limit=50&fields=*variants,*variants.calculated_price,+variants.manage_inventory`
        );
        if (!prodRes.ok()) throw new Error(`GET /store/products failed (${prodRes.status()})`);
        const { products } = await prodRes.json();

        for (const product of products) {
          const variant = (product.variants || []).find(
            (v: any) => v.manage_inventory === false && v.calculated_price?.calculated_amount != null
          );
          if (variant) {
            await use({
              regionId: region.id,
              countryCode: 'vn',
              variantId: variant.id,
              productTitle: product.title,
              unitPrice: Number(variant.calculated_price.calculated_amount),
            });
            return;
          }
        }
        throw new Error('No priced, non-inventory-managed variant found for the cart tests.');
      } finally {
        await api.dispose();
      }
    },
    { scope: 'worker' },
  ],

  seededCart: async ({ request: api, workerContext }, use) => {
    const cartRes = await api.post(`${BACKEND_URL}/store/carts`, { headers, data: { region_id: workerContext.regionId } });
    if (!cartRes.ok()) throw new Error(`POST /store/carts failed (${cartRes.status()}): ${await cartRes.text()}`);
    const { cart } = await cartRes.json();

    const itemRes = await api.post(`${BACKEND_URL}/store/carts/${cart.id}/line-items`, {
      headers,
      data: { variant_id: workerContext.variantId, quantity: 1 },
    });
    if (!itemRes.ok()) throw new Error(`POST line-items failed (${itemRes.status()}): ${await itemRes.text()}`);

    await use({ cartId: cart.id, quantity: 1 });
  },

  seededCartPage: async ({ page, context, seededCart, workerContext }, use) => {
    await context.addCookies([{ name: '_medusa_cart_id', value: seededCart.cartId, url: STOREFRONT_URL }]);
    const cartPage = new CartExtendedPage_thaephyuaungmyo(page);
    await cartPage.goto(workerContext.countryCode);
    await cartPage.waitForItems();
    await use(cartPage);
  },
});

export { expect };
