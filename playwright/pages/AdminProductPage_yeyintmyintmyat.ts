import { Locator, Page } from '@playwright/test';
import { AdminBasePage } from './AdminBasePage';
import { AdminDataTableComponent_yeyintmyintmyat } from '../components/AdminDataTableComponent_yeyintmyintmyat';

export type ProductStatus = 'Published' | 'Draft' | 'Proposed' | 'Rejected';

/**
 * Admin Product Catalog & Inventory page object (Assignment 4).
 *
 * Inherits from AdminBasePage: this.page, this.baseUrl (MEDUSA_BACKEND_URL), this.sidebar,
 * this.toastMessage, navigateToAdminPath(), waitForAdminPageLoaded(), getCardMenuButton().
 *
 * Routes covered:
 *  - /app/products            product list (search + table)
 *  - /app/products/:id        product detail (title, status badge, variants table)
 *  - /app/inventory           inventory items list (SKU, reserved, in stock)
 *
 * ZERO expect() calls — every method only acts and synchronizes; specs do the asserting.
 */
export class AdminProductPage_yeyintmyintmyat extends AdminBasePage {
  // --- Nested child components (same widget, different routes) ---
  readonly productTable: AdminDataTableComponent_yeyintmyintmyat;
  readonly inventoryTable: AdminDataTableComponent_yeyintmyintmyat;

  // --- Product list (/app/products) ---
  readonly productsListHeading: Locator;

  // --- Product detail (/app/products/:id) ---
  readonly productTitleHeading: Locator;
  readonly variantsSectionHeading: Locator;
  readonly variantsTable: Locator;
  readonly variantRows: Locator;

  // --- Inventory list (/app/inventory) ---
  readonly inventoryListHeading: Locator;

  constructor(page: Page) {
    super(page);

    this.productTable = new AdminDataTableComponent_yeyintmyintmyat(page);
    this.inventoryTable = new AdminDataTableComponent_yeyintmyintmyat(page);

    this.productsListHeading = page.getByRole('heading', { name: /^products$/i }).first();

    // Detail: the first <h1> in the main area is the product title of the "general" card
    this.productTitleHeading = page.locator('main').getByRole('heading', { level: 1 }).first();
    this.variantsSectionHeading = page.getByRole('heading', { name: /^variants$/i }).first();
    this.variantsTable = this.variantsSectionHeading
      .locator('xpath=ancestor::div[.//table][1]')
      .getByRole('table')
      .first();
    this.variantRows = this.variantsTable.locator('tbody tr');

    this.inventoryListHeading = page.getByRole('heading', { name: /^inventory$/i }).first();
  }

  // =========================================================================
  // NAVIGATION
  // =========================================================================

  /** Open /app/products directly (absolute backend URL) and wait for the table. */
  async gotoProductsList(): Promise<void> {
    await this.navigateToAdminPath('/app/products');
    await this.page.waitForURL(/\/app\/products/, { timeout: 30_000 });
    await this.productTable.waitForRows(30_000);
  }

  /** Open /app/products/:id directly. */
  async gotoProductDetail(productId: string): Promise<void> {
    await this.navigateToAdminPath(`/app/products/${productId}`);
    await this.productTitleHeading.waitFor({ state: 'visible', timeout: 30_000 });
  }

  /** Reach /app/inventory through the reused AdminSidebarComponent. */
  async openInventoryViaSidebar(): Promise<void> {
    await this.sidebar.goToInventory();
    await this.page.waitForURL(/\/app\/inventory/, { timeout: 20_000 });
    await this.inventoryTable.waitForRows(30_000);
  }

  // =========================================================================
  // ACTIONS
  // =========================================================================

  /** Search the product list by keyword (does not wait for a result — specs decide what to expect). */
  async searchProducts(keyword: string): Promise<void> {
    if (!/\/app\/products\/?(\?.*)?$/.test(this.page.url())) {
      await this.gotoProductsList();
    }
    await this.productTable.search(keyword);
  }

  /** Search by title, click the matching row and wait for the detail screen to load. */
  async searchAndOpenProduct(title: string): Promise<void> {
    await this.searchProducts(title);
    const row = await this.productTable.waitForRow(title);
    await row.click();
    await this.page.waitForURL(/\/app\/products\/prod_[^/?]+/, { timeout: 20_000 });
    await this.productTitleHeading.waitFor({ state: 'visible', timeout: 20_000 });
  }

  /** Search the inventory list (by SKU or title) and return the matching row. */
  async searchInventory(keyword: string): Promise<Locator> {
    await this.inventoryTable.search(keyword);
    return this.inventoryTable.waitForRow(keyword);
  }

  // =========================================================================
  // LOCATOR GETTERS (Zero-assertion — specs call expect() on these)
  // =========================================================================

  /** Row of the product list matching an exact product title. */
  getProductRow(title: string): Locator {
    return this.productTable.getRowByText(title);
  }

  /** Status badge (Published / Draft / …) inside a product-list row. */
  getRowStatusBadge(title: string, status: ProductStatus): Locator {
    return this.getProductRow(title).getByText(status, { exact: true }).first();
  }

  /** Status badge shown next to the title on the product detail screen. */
  getDetailStatusBadge(status: ProductStatus): Locator {
    return this.page.locator('main').getByText(status, { exact: true }).first();
  }

  /** Variant row on the product detail screen, located by SKU or variant title. */
  getVariantRow(skuOrTitle: string): Locator {
    return this.variantRows.filter({ hasText: skuOrTitle }).first();
  }

  /** "Reserved" cell for an inventory row. */
  async getReservedCell(row: Locator): Promise<Locator> {
    return this.inventoryTable.getCellByColumn(row, /^reserved/i);
  }

  /** "In stock" cell for an inventory row. */
  async getInStockCell(row: Locator): Promise<Locator> {
    return this.inventoryTable.getCellByColumn(row, /^in stock|^stocked|^available/i);
  }
}
