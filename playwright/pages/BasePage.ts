import { Page, Locator } from '@playwright/test';
import { HeaderComponent } from '../components/HeaderComponent';
import { SideMenuComponent } from '../components/SideMenuComponent';

export abstract class BasePage {
  readonly page: Page;
  readonly header: HeaderComponent;
  readonly sideMenu: SideMenuComponent;

  constructor(page: Page) {
    this.page = page;
    this.header = new HeaderComponent(page);
    this.sideMenu = new SideMenuComponent(page);
  }

  async navigateTo(path: string = ''): Promise<void> {
    await this.page.goto(path, { waitUntil: 'domcontentloaded' });
  }

  async waitForPageLoaded(): Promise<void> {
    await this.page.waitForLoadState('domcontentloaded');
  }

  async clickElement(locator: Locator): Promise<void> {
    await locator.waitFor({ state: 'visible' });
    await locator.click();
  }

  async fillInput(locator: Locator, text: string): Promise<void> {
    await locator.waitFor({ state: 'visible' });
    await locator.fill(text);
  }
}