import { test as base, expect, request } from '@playwright/test';
import { ProductPage } from '../pages/ProductListPage';

const BACKEND_URL = (
  process.env.MEDUSA_BACKEND_URL || 'https://atqaa-medusa-store.onrender.com'
).replace(/\/$/, '');

const PUBLISHABLE_KEY = process.env.MEDUSA_PUBLISHABLE_KEY || '';

// Fail fast if the required Storefront Publishable API Key is not configured
if (!PUBLISHABLE_KEY) {
  throw new Error(
    'The MEDUSA_PUBLISHABLE_KEY environment variable is missing! Please check Codespaces/Actions Secrets.'
  );
}

export interface ProductCatalogData {
  inStockProduct: any | null;
  inStockVariant: any | null;
  outOfStockProduct: any | null;
  outOfStockVariant: any | null;
  unmanagedProduct: any | null;
  unmanagedVariant: any | null;
}

// 1. Separate Test Fixtures (create new ones for each test) and Worker Fixtures (shared among all workers)
type TestFixtures = {
  productPage: ProductPage;
};

type WorkerFixtures = {
  catalogData: ProductCatalogData;
};

/**
 * Helper phân loại một biến thể vào nhóm tương ứng (còn hàng, hết hàng, không quản lý kho).
 */
function classifyVariant(result: ProductCatalogData, product: any, variant: any): void {
  const qty = variant.inventory_quantity ?? 0;

  // 1. Find the variant that is in stock
  if (!result.inStockProduct && (!variant.manage_inventory || qty > 0)) {
    result.inStockProduct = product;
    result.inStockVariant = variant;
  }

  // 2. Find out out-of-stock variants
  if (
    !result.outOfStockProduct &&
    variant.manage_inventory === true &&
    variant.allow_backorder === false &&
    qty <= 0
  ) {
    result.outOfStockProduct = product;
    result.outOfStockVariant = variant;
  }

  // 3. Find the variant that does not manage inventory
  if (!result.unmanagedProduct && variant.manage_inventory === false) {
    result.unmanagedProduct = product;
    result.unmanagedVariant = variant;
  }
}

/**
 * Helper: Call the Medusa Store API to categorize product data for testing purposes.
 * This function runs only once for each worker.
 */
async function fetchCategorizedProducts(): Promise<ProductCatalogData> {
  if (!PUBLISHABLE_KEY) {
    throw new Error('Missing environment variable MEDUSA_PUBLISHABLE_KEY.');
  }

  // Initialize a separate APIRequestContext specific to the worker
  const apiContext = await request.newContext({
    baseURL: BACKEND_URL,
    extraHTTPHeaders: {
      'x-publishable-api-key': PUBLISHABLE_KEY,
    },
  });

  try {
    // 1. Get information on the Vietnam region to get accurate pricing and inventory
    const regionRes = await apiContext.get('/store/regions');
    const { regions } = await regionRes.json();
    const vnRegion =
      regions.find((r: any) => r.countries?.some((c: any) => c.iso_2 === 'vn')) || regions[0];

    // 2. Get a list of products along with inventory information
    const prodRes = await apiContext.get(
      `/store/products?region_id=${vnRegion.id}&fields=+variants.inventory_quantity,+variants.manage_inventory,+variants.allow_backorder`
    );
    const { products } = await prodRes.json();

    const result: ProductCatalogData = {
      inStockProduct: null,
      inStockVariant: null,
      outOfStockProduct: null,
      outOfStockVariant: null,
      unmanagedProduct: null,
      unmanagedVariant: null,
    };

    for (const product of products || []) {
      for (const variant of product.variants || []) {
        classifyVariant(result, product, variant);
      }
    }

    return result;
  } finally {
    // Release resources after data retrieval is complete
    await apiContext.dispose();
  }
}

// 2. Pass both generic types to base.extend
export const test = base.extend<TestFixtures, WorkerFixtures>({
  // Test-scoped fixture: Create a new Product Page for each test case to ensure cleanliness
  productPage: async ({ page }, use) => {
    const productPage = new ProductPage(page);
    await use(productPage);
  },

  // Worker-scoped fixture: Call the API only once and cache the data for the entire spec file
  catalogData: [
    async ({}, use) => {
      const data = await fetchCategorizedProducts();
      await use(data);
    },
    { scope: 'worker' },
  ],
});

export { expect };