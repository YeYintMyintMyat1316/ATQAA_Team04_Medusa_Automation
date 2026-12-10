import { Page, Locator } from '@playwright/test';
import { BasePage } from './BasePage';
import { SERVER_TIMEOUT } from '../fixtures/timeouts';

export class AdminLoginPage extends BasePage {
  readonly adminUrl: string;
  readonly emailInput: Locator;
  readonly passwordInput: Locator;
  readonly signInButton: Locator;
  readonly dashboardHeading: Locator;
  readonly errorAlert: Locator;

  constructor(page: Page) {
    super(page);
    const baseUrl = (process.env.MEDUSA_BACKEND_URL || 'https://atqaa-medusa-store.onrender.com').replace(/\/$/, '');
    this.adminUrl = `${baseUrl}/app/`;

    // Declare interface elements (add .first() to prevent strict mode violations)
    this.emailInput = page.getByPlaceholder(/email/i).or(page.locator('input[name="email"]')).first();
    this.passwordInput = page.getByPlaceholder(/password/i).or(page.locator('input[name="password"]')).first();
    this.signInButton = page.getByRole('button', { name: /sign in|continue|log in/i }).first();
    this.dashboardHeading = page.getByRole('heading', { name: /orders|dashboard/i }).first();
    this.errorAlert = page.getByRole('alert').or(page.getByText(/invalid|incorrect|failed/i)).first();
  }

  /**
   * Navigate to Admin Login Page
   */
  async goto(): Promise<void> {
    await this.page.goto(this.adminUrl, { waitUntil: 'domcontentloaded' });
  }

  /**
   * Perform the login action (using environment variables as defaults if no parameters are passed)
   */
  async login(
    email: string = process.env.MEDUSA_ADMIN_EMAIL || process.env.ADMIN_EMAIL || '',
    password: string = process.env.MEDUSA_ADMIN_PASSWORD || process.env.ADMIN_PASSWORD || ''
  ): Promise<void> {
    if (!email || !password) {
      throw new Error(
        'Admin login information is missing. Please configure MEDUSA_ADMIN_EMAIL and MEDUSA_ADMIN_PASSWORD in your .env or Secrets file.'
      );
    }

    await this.emailInput.waitFor({ state: 'visible', timeout: SERVER_TIMEOUT });
    await this.emailInput.fill(email);
    await this.passwordInput.fill(password);
    await this.signInButton.click();
  }
}
