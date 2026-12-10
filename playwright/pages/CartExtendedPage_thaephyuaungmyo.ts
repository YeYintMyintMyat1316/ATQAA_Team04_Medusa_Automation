import { Page, Locator } from '@playwright/test';
import { CartPage } from './CartPage';
import { CartItemRowComponent_thaephyuaungmyo } from '../components/CartItemRowComponent_thaephyuaungmyo';
import { SERVER_TIMEOUT } from '../fixtures/timeouts';

/**
 * Assignment 2 (Thae Phyu Aung Myo) - full cart page.
 * Extends the starter CartPage (reuses checkoutButton + proceedToCheckout(), and this.header from BasePage)
 * and composes CartItemRowComponent for each line item. Zero-Assertion: no expect() calls.
 */
export class CartExtendedPage_thaephyuaungmyo extends CartPage {
  readonly rows: Locator;
  readonly subtotal: Locator;
  readonly total: Locator;
  readonly emptyCartMessage: Locator;

  constructor(page: Page) {
    super(page);
    this.rows = page.getByTestId('product-row');
    this.subtotal = page.getByTestId('cart-subtotal');
    this.total = page.getByTestId('cart-total');
    this.emptyCartMessage = page.getByTestId('empty-cart-message');
  }

  /** Line item row by position (0 = first row). */
  item(index = 0): CartItemRowComponent_thaephyuaungmyo {
    return new CartItemRowComponent_thaephyuaungmyo(this.rows.nth(index));
  }

  async goto(countryCode = 'vn'): Promise<void> {
    await this.navigateTo(`/${countryCode}/cart`);
    await this.page.getByTestId('cart-container').waitFor({ state: 'visible', timeout: SERVER_TIMEOUT });
    // The cart HTML is server-rendered, so it is visible before React has hydrated it. A quantity change
    // or delete click made before hydration is silently lost (no request is sent), so wait for the
    // page's JavaScript to finish loading first.
    await this.page.waitForLoadState('networkidle', { timeout: SERVER_TIMEOUT });
  }

  /** Wait until the cart table shows at least one row (cart loaded from the backend). */
  async waitForItems(): Promise<void> {
    await this.rows.first().waitFor({ state: 'visible', timeout: SERVER_TIMEOUT });
  }

  /** Wait until the summary subtotal shows the given text (used after quantity changes). */
  async waitForSubtotal(text: string): Promise<void> {
    await this.page
      .getByTestId('cart-subtotal')
      .filter({ hasText: text })
      .waitFor({ state: 'visible', timeout: SERVER_TIMEOUT });
  }

  /** Read a VND amount such as "₫3,800,000" as a number (3800000). */
  static toAmount(text: string): number {
    return Number(text.replace(/[^\d]/g, ''));
  }
}
