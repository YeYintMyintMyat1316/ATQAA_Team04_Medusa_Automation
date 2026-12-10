import { Locator, Page } from '@playwright/test';
import { SERVER_TIMEOUT } from '../fixtures/timeouts';

export class SideMenuComponent {
  readonly page: Page;
  readonly drawerContainer: Locator;
  readonly closeButton: Locator;
  readonly homeLink: Locator;
  readonly storeLink: Locator;
  readonly accountLink: Locator;
  readonly cartLink: Locator;

  constructor(page: Page) {
    this.page = page;
    this.drawerContainer = page.getByTestId('nav-menu-popup');
    this.closeButton = page.getByTestId('close-menu-button');
    this.homeLink = page.getByTestId('home-link');
    this.storeLink = page.getByTestId('store-link');
    this.accountLink = page.getByTestId('account-link');
    this.cartLink = page.getByTestId('cart-link');
  }

  /**
   * Open the menu on the left from the Header and wait for the drawer to appear
   */
  async open(): Promise<void> {
    await this.page.getByTestId('nav-menu-button').click();
    await this.drawerContainer.waitFor({ state: 'visible', timeout: SERVER_TIMEOUT });
  }

  /**
   * Close the menu on the left
   */
  async close(): Promise<void> {
    await this.closeButton.click();
    await this.drawerContainer.waitFor({ state: 'hidden', timeout: SERVER_TIMEOUT });
  }

  /**
   * Navigate to the Store page via the Side Menu
   */
  async goToStore(): Promise<void> {
    await this.open();
    await this.storeLink.click();
  }

  /**
   * Navigate to the Account page via the Side Menu
   */
  async goToAccount(): Promise<void> {
    await this.open();
    await this.accountLink.click();
  }
}