import { Locator, Page } from '@playwright/test';

/** Storefront header: shared by ProductPage and CartPage so the locators live in one place. */
export class HeaderComponent {
  /** "Cart (n)" link in the storefront header. */
  readonly cartLink: Locator;
  readonly menuButton: Locator;
  readonly storeNavLink: Locator;

  constructor(private readonly page: Page) {
    this.cartLink = page.getByTestId('nav-cart-link');
    this.menuButton = page.getByRole('button', { name: /menu/i });
    this.storeNavLink = page.getByRole('link', { name: /^store$/i });
  }

  /** The header cart badge when it shows exactly `count` items, e.g. "Cart (1)". */
  cartBadge(count: number): Locator {
    return this.page.getByRole('link', { name: new RegExp(`^cart\\s*\\(${count}\\)$`, 'i') });
  }
}
