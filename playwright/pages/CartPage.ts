import { Locator, Page } from '@playwright/test';
import { BasePage } from './BasePage';
import { HeaderComponent } from './components/HeaderComponent';

/** Converts a price label such as "₫1,000,000" into the number 1000000. */
export const toNumber = (text: string): number => Number(text.replace(/[^\d]/g, ''));

/** Slide-out cart drawer (header dropdown) and the /vn/cart page. */
export class CartPage extends BasePage {
  readonly header: HeaderComponent;
  /** Headless UI popover panel — it has no role="dialog" in this storefront, so its test id is used. */
  readonly cartDrawer: Locator;
  readonly cartCounterOne: Locator;
  readonly drawerItems: Locator;
  readonly drawerSubtotal: Locator;
  readonly goToCartButton: Locator;

  readonly pageHeading: Locator;
  readonly lineItems: Locator;
  readonly subtotal: Locator;
  readonly checkoutButton: Locator;

  constructor(page: Page) {
    super(page);
    this.header = new HeaderComponent(page);
    this.cartDrawer = page.getByTestId('nav-cart-dropdown');
    this.cartCounterOne = this.header.cartBadge(1);
    this.drawerItems = this.cartDrawer.getByTestId('cart-item');
    this.drawerSubtotal = this.cartDrawer.getByTestId('cart-subtotal');
    this.goToCartButton = this.cartDrawer.getByRole('button', { name: /go to cart/i });

    this.pageHeading = page.getByRole('heading', { name: 'Cart', level: 1 });
    this.lineItems = page.getByTestId('product-row');
    this.subtotal = page.getByTestId('cart-subtotal').first();
    this.checkoutButton = page.getByRole('button', { name: /go to checkout/i });
  }

  drawerItem(productName: string): Locator {
    return this.drawerItems.filter({ hasText: new RegExp(productName, 'i') });
  }

  /** Row-scoped locators stay strict-mode safe when the cart holds several items. */
  lineItem(productName: string): Locator {
    return this.lineItems.filter({ hasText: new RegExp(productName, 'i') });
  }

  quantitySelect(productName: string): Locator {
    return this.lineItem(productName).getByTestId('product-select-button');
  }

  unitPrice(productName: string): Locator {
    return this.lineItem(productName).getByTestId('product-unit-price');
  }

  async open(): Promise<void> {
    await this.navigateTo('/vn/cart');
  }

  /** "Go to cart" inside the drawer (the drawer auto-closes after a few seconds). */
  async goToCartFromDrawer(): Promise<void> {
    await this.clickElement(this.goToCartButton);
    await this.page.waitForURL(/\/cart/);
  }

  /** Changes a line item's quantity and waits for the update Server Action. */
  async updateItemQuantity(productName: string, quantity: number): Promise<void> {
    await Promise.all([
      this.page.waitForResponse(
        (resp) => resp.request().method() === 'POST' && resp.url().includes('/cart'),
        { timeout: 45_000 },
      ),
      this.quantitySelect(productName).selectOption(String(quantity)),
    ]);
  }

  async readSubtotal(): Promise<number> {
    return toNumber(await this.subtotal.innerText());
  }

  async readUnitPrice(productName: string): Promise<number> {
    return toNumber(await this.unitPrice(productName).innerText());
  }

  async proceedToCheckout(): Promise<void> {
    await this.clickElement(this.checkoutButton);
    await this.page.waitForURL(/\/checkout/);
  }
}
