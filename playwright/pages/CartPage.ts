import { Page, Locator } from '@playwright/test';
import { BasePage } from './BasePage';

export class CartPage extends BasePage {
  // Locators for checkout trigger
  readonly checkoutButton: Locator;

  constructor(page: Page) {
    super(page);

    // Locate the button or link to proceed to the checkout flow
    this.checkoutButton = page
      .getByTestId('checkout-button')
      .or(page.getByRole('link', { name: /go to checkout/i }))
      .or(page.getByRole('button', { name: /go to checkout/i }))
      .first();
  }

  /**
   * Wait for the checkout button to become visible and click it to start checkout.
   */
  async proceedToCheckout(): Promise<void> {
    await this.checkoutButton.waitFor({ state: 'visible' });
    await this.checkoutButton.click();
  }
}