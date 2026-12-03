import { Locator, Page, Response } from '@playwright/test';

/**
 * Shared behaviour for every page object (storefront and admin).
 * Page objects own locators and user actions; tests own the flow and the assertions.
 * Only methods named expect*() contain assertions, so negative checks are reusable.
 */
export abstract class BasePage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  /**
   * Navigates to `path` (relative to baseURL, or an absolute URL).
   * The free-tier backend answers 5xx (Vercel 504) while waking from a cold start,
   * so the navigation is repeated while the server returns a 5xx — no fixed sleeps.
   */
  async navigateTo(path: string = '/', attempts: number = 4): Promise<Response | null> {
    let response: Response | null = null;
    for (let attempt = 1; attempt <= attempts; attempt++) {
      response = await this.page.goto(path);
      if (!response || response.status() < 500) break;
    }
    await this.waitForPageLoaded();
    return response;
  }

  /** Waits until the DOM is parsed (network-idle never settles because of analytics polling). */
  async waitForPageLoaded(): Promise<void> {
    await this.page.waitForLoadState('domcontentloaded');
  }

  /** Click wrapper relying on Playwright auto-waiting (visible, stable, enabled). */
  async clickElement(locator: Locator): Promise<void> {
    await locator.click();
  }

  /** Fill wrapper relying on Playwright auto-waiting (visible, editable). */
  async fillInput(locator: Locator, value: string): Promise<void> {
    await locator.fill(value);
  }
}
