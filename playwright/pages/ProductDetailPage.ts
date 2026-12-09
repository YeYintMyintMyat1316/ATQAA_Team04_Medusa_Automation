import { Page, Locator } from '@playwright/test';
import { HeaderComponent } from '../components/HeaderComponent';

export class ProductDetailPage {
  readonly page: Page;
  readonly productTitle: Locator;
  readonly addToCartButton: Locator;
  readonly header: HeaderComponent; // Contains both Header controls & nested CartDrawer

  constructor(page: Page) {
    this.page = page;
    this.productTitle = page.getByRole('heading', { level: 1 });
    this.addToCartButton = page.getByRole('button', { name: /add to cart/i });
    this.header = new HeaderComponent(page);
  }

  async goto(productHandle: string) {
    await this.page.goto(`/products/${productHandle}`);
    await this.productTitle.waitFor({ state: 'visible' });
  }

  async addProductAndOpenCart() {
    await this.addToCartButton.click();
    await this.header.openCartDropdownByHover();
    await this.header.cartDrawer.proceedToCartPage();
  }
}