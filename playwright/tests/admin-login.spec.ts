import { test, expect } from '@playwright/test';
import { AdminLoginPage } from '../pages/AdminLoginPage';

test.describe('Admin Authentication Suite', () => {
  test('TC-AUTH-01: Verify admin user logs in and redirects to dashboard', async ({ page }) => {
    // Arrange
    const adminLoginPage = new AdminLoginPage(page);

    // Act
    await adminLoginPage.goto();
    await adminLoginPage.login();

    // Assert
    await expect(page).toHaveURL(/\/app\/(orders|dashboard)?/, { timeout: 30 * 1000 });
    await expect(adminLoginPage.dashboardHeading).toBeVisible({ timeout: 30 * 1000 });
  });

  test('TC-AUTH-02: Verify error message appears when logging in with wrong password', async ({
    page,
  }) => {
    // Arrange
    const adminLoginPage = new AdminLoginPage(page);
    const validEmail = process.env.MEDUSA_ADMIN_EMAIL;

    // Act
    await adminLoginPage.goto();
    await adminLoginPage.login(validEmail, 'WrongPassword123!');

    // Assert
    await expect(adminLoginPage.errorAlert).toBeVisible({ timeout: 15 * 1000 });
    await expect(page).not.toHaveURL(/\/app\/orders/);
  });
});