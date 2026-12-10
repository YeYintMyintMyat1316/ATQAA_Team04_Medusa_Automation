import { Page, Locator } from '@playwright/test';

export class CartDrawerComponent {
  readonly page: Page;
  readonly dropdownPanel: Locator;
  readonly goToCartButton: Locator;
  readonly subtotalText: Locator;

  constructor(page: Page) {
    this.page = page;
    // Targets the Headless UI popover panel that opens beneath the Cart button
    this.dropdownPanel = page.locator('[data-testid="nav-cart-dropdown"], [id^="headlessui-popover-panel"]');
    this.goToCartButton = this.dropdownPanel.getByRole('button', { name: /go to cart/i });
    this.subtotalText = this.dropdownPanel.getByTestId('cart-subtotal');
  }

  async waitForOpen() {
    await this.dropdownPanel.waitFor({ state: 'visible' });
  }

  async proceedToCartPage() {
    await this.waitForOpen();
    await this.goToCartButton.click();
    await this.page.waitForURL(/\/cart/);
  }

  async getSubtotal(): Promise<string> {
    await this.waitForOpen();
    return (await this.subtotalText.textContent())?.trim() ?? '';
  }
}