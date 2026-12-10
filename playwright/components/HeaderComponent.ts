import { Page, Locator } from '@playwright/test';
import { CartDrawerComponent } from './CartDrawerComponent';
import { SideMenuComponent } from './SideMenuComponent';
import { SERVER_TIMEOUT } from '../fixtures/timeouts';

export class HeaderComponent {
  readonly page: Page;
  readonly headerContainer: Locator;
  readonly menuButton: Locator;
  readonly storeLogoLink: Locator;
  readonly accountLink: Locator;
  readonly cartButton: Locator;
  readonly navCartLink: Locator; // Alias kept for backward compatibility with existing specs
  readonly cartDrawer: CartDrawerComponent; // Nested Child Component
  readonly sideMenu: SideMenuComponent; // Nested Child Component

  constructor(page: Page) {
    this.page = page;
    this.headerContainer = page.locator('header').first();

    this.menuButton = this.headerContainer
      .getByRole('button', { name: /menu/i })
      .or(this.headerContainer.getByTestId('nav-menu-button'));
    this.storeLogoLink = this.headerContainer
      .getByRole('link', { name: /medusa store/i })
      .or(this.headerContainer.getByTestId('nav-store-link'));
    this.accountLink = this.headerContainer
      .getByRole('link', { name: /account/i })
      .or(this.headerContainer.getByTestId('nav-account-link'));

    // Medusa Storefront renders the cart trigger as a link (<a data-testid="nav-cart-link">)
    const cartTrigger = this.headerContainer.getByTestId('nav-cart-link');

    this.cartButton = cartTrigger;
    this.navCartLink = cartTrigger;

    // Compose child components rendered outside <header>
    this.cartDrawer = new CartDrawerComponent(page);
    this.sideMenu = new SideMenuComponent(page);
  }

  /**
   * Wait until the cart badge in the header updates to the expected item count
   * (Uses locator.waitFor instead of expect() to comply with Zero-Assertion POM)
   */
  async waitForCartCount(expectedCount: number, timeout = SERVER_TIMEOUT): Promise<void> {
    await this.navCartLink
      .filter({ hasText: new RegExp(String.raw`\(${expectedCount}\)`) })
      .waitFor({ state: 'visible', timeout });
  }

  async openSideMenu(): Promise<void> {
    await this.menuButton.click();
    await this.sideMenu.drawerContainer.waitFor({ state: 'visible', timeout: SERVER_TIMEOUT });
  }

  async openCartDropdownByHover(): Promise<void> {
    await this.cartButton.hover();
    await this.cartDrawer.waitForOpen();
  }

  async navigateToAccount(): Promise<void> {
    await this.accountLink.click();
    await this.page.waitForURL(/\/account/);
  }

  /**
   * Wait until the cart badge in the header displays at least 1 item (e.g., "Cart (1)").
   * Uses locator.waitFor() instead of expect() to keep Component classes assertion-free.
   */
  async waitForCartNotEmpty(timeout = SERVER_TIMEOUT): Promise<void> {
    await this.navCartLink
      .filter({ hasText: /cart \([1-9]\d*\)/i })
      .waitFor({ state: 'visible', timeout });
  }
}