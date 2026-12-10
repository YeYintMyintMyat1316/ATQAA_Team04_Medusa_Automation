import { Locator, Page } from '@playwright/test';
import { SERVER_TIMEOUT } from '../fixtures/timeouts';

export class AdminSidebarComponent {
  readonly page: Page;
  readonly sidebarContainer: Locator;

  // Main navigation links in Medusa v2 Admin Sidebar
  readonly ordersLink: Locator;
  readonly productsLink: Locator;
  readonly inventoryLink: Locator;
  readonly customersLink: Locator;
  readonly promotionsLink: Locator;
  readonly priceListsLink: Locator;
  readonly settingsLink: Locator;

  constructor(page: Page) {
    this.page = page;
    // Scope all locators strictly inside the left sidebar container
    this.sidebarContainer = page.locator('aside').first();

    this.ordersLink = this.sidebarContainer.getByRole('link', { name: /^orders$/i }).first();
    this.productsLink = this.sidebarContainer.getByRole('link', { name: /^products$/i }).first();
    this.inventoryLink = this.sidebarContainer.getByRole('link', { name: /^inventory$/i }).first();
    this.customersLink = this.sidebarContainer.getByRole('link', { name: /^customers$/i }).first();
    this.promotionsLink = this.sidebarContainer.getByRole('link', { name: /^promotions$/i }).first();
    this.priceListsLink = this.sidebarContainer.getByRole('link', { name: /^price lists$/i }).first();
    this.settingsLink = this.sidebarContainer.getByRole('link', { name: /^settings$/i }).first();
  }

  /**
   * Navigate to the Orders management page (/app/orders)
   */
  async goToOrders(): Promise<void> {
    await this.ordersLink.waitFor({ state: 'visible', timeout: SERVER_TIMEOUT });
    await this.ordersLink.click();
  }

  /**
   * Navigate to the Products catalog page (/app/products)
   */
  async goToProducts(): Promise<void> {
    await this.productsLink.waitFor({ state: 'visible', timeout: SERVER_TIMEOUT });
    await this.productsLink.click();
  }

  /**
   * Navigate to the Inventory management page (/app/inventory)
   */
  async goToInventory(): Promise<void> {
    await this.inventoryLink.waitFor({ state: 'visible', timeout: SERVER_TIMEOUT });
    await this.inventoryLink.click();
  }

  /**
   * Navigate to the Customers management page (/app/customers)
   */
  async goToCustomers(): Promise<void> {
    await this.customersLink.waitFor({ state: 'visible', timeout: SERVER_TIMEOUT });
    await this.customersLink.click();
  }

  /**
   * Navigate to the Promotions page (/app/promotions)
   */
  async goToPromotions(): Promise<void> {
    await this.promotionsLink.waitFor({ state: 'visible', timeout: SERVER_TIMEOUT });
    await this.promotionsLink.click();
  }

  /**
   * Navigate to the Store Settings page (/app/settings)
   */
  async goToSettings(): Promise<void> {
    await this.settingsLink.waitFor({ state: 'visible', timeout: SERVER_TIMEOUT });
    await this.settingsLink.click();
  }
}