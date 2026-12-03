import { Locator, Page, expect } from '@playwright/test';
import { BasePage } from './BasePage';
import { ADMIN_URL, ADMIN_EMAIL, ADMIN_PASSWORD } from '../utils/env';

/** Medusa Admin sign-in page (Render Cloud) — /app/login. */
export class AdminLoginPage extends BasePage {
  readonly heading: Locator;
  readonly emailInput: Locator;
  readonly passwordInput: Locator;
  readonly signInButton: Locator;
  readonly errorAlert: Locator;

  constructor(page: Page) {
    super(page);
    this.heading = page.getByRole('heading', { name: /welcome to medusa/i });
    this.emailInput = page.getByRole('textbox', { name: 'Email' });
    this.passwordInput = page.getByPlaceholder('Password');
    this.signInButton = page.getByRole('button', { name: /continue with email/i });
    this.errorAlert = page.getByText(/invalid email or password/i);
  }

  /** Opens the dashboard; unauthenticated users are redirected to /app/login. */
  async open(): Promise<void> {
    await this.navigateTo(ADMIN_URL);
    await this.page.waitForURL(/\/app\/login/);
  }

  private async submit(email: string, password: string): Promise<void> {
    await this.fillInput(this.emailInput, email);
    await this.fillInput(this.passwordInput, password);
    await this.clickElement(this.signInButton);
  }

  /** Signs in with the admin credentials from MEDUSA_ADMIN_EMAIL / MEDUSA_ADMIN_PASSWORD (see README). */
  async loginAsAdmin(
    email = ADMIN_EMAIL,
    password = ADMIN_PASSWORD,
  ): Promise<void> {
    await this.open();
    await this.submit(email, password);
    await this.page.waitForURL(/\/app\/orders/, { timeout: 45_000 });
  }

  async loginWithInvalidCredentials(email: string, password: string): Promise<void> {
    await this.open();
    await this.submit(email, password);
  }

  /** Negative check: the auth error is shown and the user is NOT taken to /app/orders. */
  async expectLoginErrorMessage(): Promise<void> {
    await expect(this.errorAlert).toBeVisible();
    await expect(this.page).toHaveURL(/\/app\/login/);
    await expect(this.page).not.toHaveURL(/\/app\/orders/);
  }
}
