import { Locator, Page, expect } from '@playwright/test';
import { BasePage } from './BasePage';
import { ADMIN_URL } from '../utils/env';

/** Medusa Admin orders list and order detail pages — /app/orders. */
export class AdminOrderPage extends BasePage {
  readonly ordersHeading: Locator;
  readonly searchInput: Locator;
  readonly ordersTable: Locator;
  readonly orderRows: Locator;
  readonly orderDetail: Locator;
  readonly paymentStatusBadge: Locator;

  constructor(page: Page) {
    super(page);
    this.ordersHeading = page.getByRole('heading', { name: /^orders$/i });
    this.searchInput = page.getByRole('textbox', { name: /search/i }).or(page.getByPlaceholder(/search/i)).first();
    this.ordersTable = page.getByRole('table');
    this.orderRows = this.ordersTable.getByRole('row');
    this.orderDetail = page.getByRole('main');
    this.paymentStatusBadge = page.getByText(/^(captured|authorized|awaiting|not paid|paid|partially captured)$/i).first();
  }

  orderRow(text: string): Locator {
    return this.orderRows.filter({ hasText: text });
  }

  async openOrdersList(): Promise<void> {
    await this.navigateTo(new URL('orders', ADMIN_URL).toString());
    await this.ordersTable.waitFor({ timeout: 45_000 });
  }

  /** Searches the orders list for the customer email and opens that order. */
  async openOrderByEmail(email: string): Promise<void> {
    await this.openOrdersList();
    await this.fillInput(this.searchInput, email);
    await this.clickElement(this.orderRow(email).first());
    await this.page.waitForURL(/\/app\/orders\/order_/);
  }

  /** Opens an order detail page directly by its ID. */
  async openOrderById(orderId: string): Promise<void> {
    await this.navigateTo(new URL(`orders/${orderId}`, ADMIN_URL).toString());
  }

  /** Verifies customer email, line item and payment status on the order detail page. */
  async expectOrderDetails(expected: { email: string; product: string; quantity: number; paymentStatus: RegExp }): Promise<void> {
    await expect(this.page).toHaveURL(/\/app\/orders\/order_/);
    await expect(this.orderDetail.getByText(expected.email).first()).toBeVisible();
    await expect(this.orderDetail.getByText(new RegExp(expected.product, 'i')).first()).toBeVisible();
    await expect(this.orderDetail.getByText(new RegExp(`${expected.quantity}\\s*x|x\\s*${expected.quantity}`, 'i')).first()).toBeVisible();
    await expect(this.paymentStatusBadge).toHaveText(expected.paymentStatus);
  }
}
