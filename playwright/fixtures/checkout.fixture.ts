import { test as base, expect, request, APIRequestContext } from '@playwright/test';
import { CheckoutPage } from '../pages/CheckoutPage';

const BACKEND_URL = (
  process.env.MEDUSA_BACKEND_URL || 'https://atqaa-medusa-store.onrender.com'
).replace(/\/$/, '');

const STOREFRONT_URL = (
  process.env.MEDUSA_STOREFRONT_URL || 'https://atqaa-medusa-storefront.vercel.app'
).replace(/\/$/, '');

const PUBLISHABLE_KEY = process.env.MEDUSA_PUBLISHABLE_KEY;

// Fail fast if the required Storefront Publishable API Key is not configured
if (!PUBLISHABLE_KEY) {
  throw new Error(
    'The MEDUSA_PUBLISHABLE_KEY environment variable is missing! Please check Codespaces/Actions Secrets.'
  );
}

// Per-test shopping cart data generated dynamically via the Storefront API
export interface SeededCart {
  cartId: string;
  regionId: string;
  countryCode: string;
  productTitle: string;
  quantity: number;
}

// Static store catalog metadata cached once at the Worker level
interface CheckoutWorkerContext {
  regionId: string;
  countryCode: string;
  variantId: string;
  productTitle: string;
}

// 1. Separate Test-Scoped Fixtures and Worker-Scoped Fixtures
type TestFixtures = {
  seededCart: SeededCart;
  checkoutPage: CheckoutPage;
};

type WorkerFixtures = {
  workerContext: CheckoutWorkerContext;
};

/**
 * Helper: Creates a new shopping cart with a pre-added in-stock item using cached Worker metadata.
 * Requires only 2 API calls (POST /store/carts and POST /store/carts/:id/line-items) per test.
 */
async function createCartWithItem(
  apiRequest: APIRequestContext,
  cached: CheckoutWorkerContext,
  quantity = 1
): Promise<SeededCart> {
  const headers = {
    'x-publishable-api-key': PUBLISHABLE_KEY!,
    'Content-Type': 'application/json',
  };

  // 1. Create a new cart using the cached regionId
  const cartRes = await apiRequest.post(`${BACKEND_URL}/store/carts`, {
    headers,
    data: { region_id: cached.regionId },
  });
  if (!cartRes.ok()) {
    throw new Error(`Create cart failed (${cartRes.status()}): ${await cartRes.text()}`);
  }
  const { cart } = await cartRes.json();

  // 2. Add the cached in-stock product variant to the cart
  const lineItemRes = await apiRequest.post(`${BACKEND_URL}/store/carts/${cart.id}/line-items`, {
    headers,
    data: { variant_id: cached.variantId, quantity },
  });
  if (!lineItemRes.ok()) {
    throw new Error(`Add line-item failed (${lineItemRes.status()}): ${await lineItemRes.text()}`);
  }

  return {
    cartId: cart.id,
    regionId: cached.regionId,
    countryCode: cached.countryCode,
    productTitle: cached.productTitle,
    quantity,
  };
}

// 2. Extend Playwright's base `test` object with both TestFixtures and WorkerFixtures
export const test = base.extend<TestFixtures, WorkerFixtures>({
  // Worker-Scoped Fixture: Fetches and caches the active Region and an in-stock Product Variant once per worker
  workerContext: [
    async ({}, use) => {
      const apiContext = await request.newContext({
        baseURL: BACKEND_URL,
        extraHTTPHeaders: {
          'x-publishable-api-key': PUBLISHABLE_KEY!,
          'Content-Type': 'application/json',
        },
      });

      try {
        // A. Retrieve a valid Region (prioritize Vietnam 'vn' if available)
        const regionRes = await apiContext.get('/store/regions');
        if (!regionRes.ok()) {
          throw new Error(`Fetch regions failed (${regionRes.status()}): ${await regionRes.text()}`);
        }
        const { regions } = await regionRes.json();
        const region =
          regions.find((r: any) => r.countries?.some((c: any) => c.iso_2 === 'vn')) || regions[0];
        const countryCode =
          region.countries?.find((c: any) => c.iso_2 === 'vn')?.iso_2 ||
          region.countries?.[0]?.iso_2 ||
          'vn';

        // B. Filter for a Product Variant with sufficient inventory
        const prodRes = await apiContext.get(
          `/store/products?region_id=${region.id}&fields=+variants.inventory_quantity,+variants.manage_inventory,+variants.allow_backorder`
        );
        if (!prodRes.ok()) {
          throw new Error(`Fetch products failed (${prodRes.status()}): ${await prodRes.text()}`);
        }
        const { products } = await prodRes.json();

        let variantId = '';
        let productTitle = '';

        for (const product of products || []) {
          const availableVariant = (product.variants || []).find(
            (v: any) =>
              !v.manage_inventory || v.allow_backorder || (v.inventory_quantity ?? 0) > 0
          );
          if (availableVariant) {
            variantId = availableVariant.id;
            productTitle = product.title;
            break;
          }
        }

        if (!variantId) {
          throw new Error('No product variants were found with sufficient inventory to run the test.');
        }

        await use({
          regionId: region.id,
          countryCode,
          variantId,
          productTitle,
        });
      } finally {
        // Dispose of the worker-level APIRequestContext to release network resources
        await apiContext.dispose();
      }
    },
    { scope: 'worker' },
  ],

  // Test-Scoped Fixture 1: Seeds an isolated shopping cart for each test using cached worker metadata
  seededCart: async ({ request, workerContext }, use) => {
    const cart = await createCartWithItem(request, workerContext, 1);
    await use(cart);
  },

  // Test-Scoped Fixture 2: Injects the `_medusa_cart_id` cookie and navigates directly to the Checkout page
  checkoutPage: async ({ page, context, seededCart }, use) => {
    await context.addCookies([
      {
        name: '_medusa_cart_id',
        value: seededCart.cartId,
        url: STOREFRONT_URL,
      },
    ]);

    const checkout = new CheckoutPage(page);
    await checkout.goto(seededCart.countryCode);

    await use(checkout);
  },
});

export { expect };