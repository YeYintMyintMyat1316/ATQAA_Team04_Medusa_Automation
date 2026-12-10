import {Page, Locator} from '@playwright/test';
import { AdminSidebarComponent } from '../components/AdminSidebarComponent';
import { SERVER_TIMEOUT } from '../fixtures/timeouts';

export class AdminBasePage {
  readonly page: Page;
  readonly baseUrl: string;
  readonly sidebar: AdminSidebarComponent;
  readonly toastMessage: Locator;

  constructor(page: Page) {
    this.page = page;
    this.baseUrl = (
      process.env.MEDUSA_BACKEND_URL || 'https://atqaa-medusa-store.onrender.com'
    ).replace(/\/$/, '');

    // Initialize a shared component for all Admin pages (except the Login page)
    this.sidebar = new AdminSidebarComponent(page);

    // Locating Medusa v2 Admin pop-up notifications (Toast notifications)
    this.toastMessage = page.locator('[role="status"], [data-sonner-toast]').first();
  }

  /**
   * Navigate to a subpath within the Admin area (e.g., '/app/orders')
   * @param path Relative paths begin with '/app'
   */
  async navigateToAdminPath(path: string): Promise<void> {
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    await this.page.goto(`${this.baseUrl}${normalizedPath}`, {
      waitUntil: 'domcontentloaded',
    });
  }

  /**
   * Wait for the admin page to finish loading basic data (loading skeleton status ends)
   */
  async waitForAdminPageLoaded(): Promise<void> {
    await this.page.waitForLoadState('networkidle', { timeout: SERVER_TIMEOUT }).catch(() => {
      // Ignore any background polling connections to avoid crashing the test
    });
  }

   /**
   * Quickly find the three-dot menu button (...) located on the same line as any header element
   */
  getCardMenuButton(headingLocator: Locator): Locator {
    return headingLocator
      .locator('xpath=ancestor::div[.//button[@aria-haspopup="menu"]][1]')
      .locator('button[aria-haspopup="menu"]')
      .first();
  }
}