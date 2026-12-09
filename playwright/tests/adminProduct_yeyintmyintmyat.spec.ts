import { test, expect, toStatusLabel } from '../fixtures/adminProduct.fixture_yeyintmyintmyat';

/**
 * Assignment 4 — Medusa Admin: Product Catalog & Inventory Audit with Worker Auth State
 * Owner: yeyintmyintmyat
 *
 * Auth: one UI login per worker (adminStorageState, in RAM) — no login steps in any test below.
 * Data: sampleProduct is fetched once per worker from the Admin API and used as the expected values.
 */
test.describe('Admin Product Catalog & Inventory Audit (yeyintmyintmyat)', () => {
  test('TC-AP-01: Search & Detail Sync — cached product title and Published status match API metadata', async ({
    adminProductPage,
    sampleProduct,
  }) => {
    const expectedStatus = toStatusLabel(sampleProduct.status);

    // Act 1: search the list
    await adminProductPage.searchProducts(sampleProduct.title);

    // Assert 1: the list row shows the product and its status badge
    await expect(adminProductPage.getProductRow(sampleProduct.title)).toBeVisible({ timeout: 20_000 });
    await expect(adminProductPage.getRowStatusBadge(sampleProduct.title, expectedStatus)).toBeVisible();

    // Act 2: open the detail screen from the search result
    await adminProductPage.searchAndOpenProduct(sampleProduct.title);

    // Assert 2: URL, title and status are in sync with the API
    await expect(adminProductPage.page).toHaveURL(new RegExp(`/app/products/${sampleProduct.id}`));
    await expect(adminProductPage.productTitleHeading).toHaveText(sampleProduct.title);
    await expect(adminProductPage.getDetailStatusBadge(expectedStatus)).toBeVisible();

    // Assert 3: the variants table lists the cached SKU
    await expect(adminProductPage.variantsSectionHeading).toBeVisible();
    await expect(adminProductPage.getVariantRow(sampleProduct.sku)).toBeVisible({ timeout: 15_000 });
  });

  test('TC-AP-02: Inventory Audit — stock and reserved quantities render for the product SKU', async ({
    adminProductPage,
    sampleProduct,
  }) => {
    // Act: navigate with the reused sidebar component, then filter by SKU
    await adminProductPage.openInventoryViaSidebar();
    const inventoryRow = await adminProductPage.searchInventory(sampleProduct.sku);

    // Assert: navigation + row
    await expect(adminProductPage.page).toHaveURL(/\/app\/inventory/);
    await expect(inventoryRow).toBeVisible();
    await expect(inventoryRow).toContainText(sampleProduct.sku);

    // Assert: both quantity columns render a number
    const reservedCell = await adminProductPage.getReservedCell(inventoryRow);
    const inStockCell = await adminProductPage.getInStockCell(inventoryRow);
    await expect(reservedCell).toHaveText(/\d+/);
    await expect(inStockCell).toHaveText(/\d+/);
  });

  test('TC-AP-03: Negative Search — a non-existent keyword shows the empty-table state', async ({
    adminProductPage,
  }) => {
    const keyword = `NON_EXISTENT_${Date.now()}`;

    // Act
    await adminProductPage.searchProducts(keyword);

    // Assert
    await expect(adminProductPage.productTable.emptyState).toBeVisible({ timeout: 20_000 });
    await expect(adminProductPage.productTable.rows.filter({ hasText: keyword })).toHaveCount(0);
  });
});
