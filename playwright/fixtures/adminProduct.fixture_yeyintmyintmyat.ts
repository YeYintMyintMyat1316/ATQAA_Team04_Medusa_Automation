import { request } from '@playwright/test';
// Reuse the instructor's worker-scoped fixtures (workerContext + adminStorageState + storageState override)
import { test as adminBase, expect } from './adminOrder.fixture';
import { AdminProductPage_yeyintmyintmyat } from '../pages/AdminProductPage_yeyintmyintmyat';

const BACKEND_URL = (process.env.MEDUSA_BACKEND_URL || 'https://atqaa-medusa-store.onrender.com').replace(/\/$/, '');

/** Product metadata fetched once per worker from the Admin REST API (source of truth for UI assertions). */
export interface SampleProductMeta {
  id: string;
  title: string;
  handle: string;
  status: string; // raw API value, e.g. "published"
  variantTitle: string;
  sku: string;
  inventory: {
    stockedQuantity: number | null;
    reservedQuantity: number | null;
  };
}

type TestFixtures = {
  adminProductPage: AdminProductPage_yeyintmyintmyat;
};

type WorkerFixtures = {
  sampleProduct: SampleProductMeta;
};

/** Turn "published" into the badge label shown in the Admin UI ("Published"). */
export function toStatusLabel(apiStatus: string): 'Published' | 'Draft' | 'Proposed' | 'Rejected' {
  const label = apiStatus.charAt(0).toUpperCase() + apiStatus.slice(1).toLowerCase();
  return label as 'Published' | 'Draft' | 'Proposed' | 'Rejected';
}

export const test = adminBase.extend<TestFixtures, WorkerFixtures>({
  /**
   * WORKER-SCOPED: reuse the starter `workerContext` (which already logged into the Admin API once
   * and cached the JWT) and fetch ONE published product with an inventory-managed SKU.
   * Runs once per worker process — every test in this worker shares the same metadata.
   */
  sampleProduct: [
    async ({ workerContext }, use) => {
      if (!workerContext.adminToken) {
        throw new Error('Admin JWT is empty — check MEDUSA_ADMIN_EMAIL / MEDUSA_ADMIN_PASSWORD.');
      }

      const api = await request.newContext({
        baseURL: BACKEND_URL,
        extraHTTPHeaders: {
          Authorization: `Bearer ${workerContext.adminToken}`,
          'Content-Type': 'application/json',
        },
      });

      try {
        // A. Published products with their variants
        const prodRes = await api.get('/admin/products', {
          params: { limit: 50, fields: 'id,title,handle,status,*variants' },
        });
        if (!prodRes.ok()) {
          throw new Error(`GET /admin/products (${prodRes.status()}): ${await prodRes.text()}`);
        }
        const { products } = await prodRes.json();

        let picked: { product: any; variant: any } | null = null;
        for (const product of products || []) {
          if (product.status !== 'published') continue;
          const variant = (product.variants || []).find((v: any) => v.sku && v.manage_inventory);
          if (variant) {
            picked = { product, variant };
            break;
          }
        }
        if (!picked) {
          throw new Error('No published product with an inventory-managed SKU was found.');
        }

        // B. Inventory levels of that SKU (expected values for the Inventory Audit)
        let stockedQuantity: number | null = null;
        let reservedQuantity: number | null = null;
        const invRes = await api.get('/admin/inventory-items', {
          params: { sku: picked.variant.sku, fields: 'id,sku,title,stocked_quantity,reserved_quantity' },
        });
        if (invRes.ok()) {
          const { inventory_items } = await invRes.json();
          const item = inventory_items?.[0];
          stockedQuantity = item?.stocked_quantity ?? null;
          reservedQuantity = item?.reserved_quantity ?? null;
        }

        await use({
          id: picked.product.id,
          title: picked.product.title,
          handle: picked.product.handle,
          status: picked.product.status,
          variantTitle: picked.variant.title,
          sku: picked.variant.sku,
          inventory: { stockedQuantity, reservedQuantity },
        });
      } finally {
        await api.dispose();
      }
    },
    { scope: 'worker' },
  ],

  /**
   * TEST-SCOPED: every test gets a fresh page that is already authenticated through the inherited
   * `storageState` override (filled from the worker-scoped, in-memory `adminStorageState`),
   * so no UI login happens here. Opens /app/products and yields the page object.
   */
  adminProductPage: async ({ page }, use) => {
    const productPage = new AdminProductPage_yeyintmyintmyat(page);
    await productPage.gotoProductsList();
    await use(productPage);
  },
});

export { expect };
