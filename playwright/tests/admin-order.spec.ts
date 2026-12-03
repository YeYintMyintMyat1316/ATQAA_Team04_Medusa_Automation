import { test, expect } from '@playwright/test';
import { AdminLoginPage } from '../pages/AdminLoginPage';
import { AdminOrderPage } from '../pages/AdminOrderPage';
import { adminCredentialsConfigured } from '../utils/env';
import { loadPlacedOrder } from '../utils/order-state';

test.describe('Suite 3 - Admin Order Verification Flow', () => {
  test('TC10 (Negative) - Invalid admin credentials show an error and do not reach /app/orders', async ({ page }) => {
    const loginPage = new AdminLoginPage(page);

    await loginPage.loginWithInvalidCredentials('not-a-registered-admin@example.com', 'wrong-password-123');

    await loginPage.expectLoginErrorMessage();
  });

  test('TC11 (Positive) - Valid admin login verifies the order placed in TC07', async ({ page }, testInfo) => {
    test.slow(); // Render admin dashboard cold start
    test.skip(!adminCredentialsConfigured(), 'Set MEDUSA_ADMIN_EMAIL and MEDUSA_ADMIN_PASSWORD (see README.md)');

    // chromium-admin verifies the order placed by the chromium project, firefox-admin by firefox
    const browser = testInfo.project.name.replace(/-admin$/, '');
    const order = loadPlacedOrder(browser);
    expect(order, `TC07 must run first in ${browser} to place an order`).not.toBeNull();

    const loginPage = new AdminLoginPage(page);
    const orderPage = new AdminOrderPage(page);

    await loginPage.loginAsAdmin();
    await expect(orderPage.ordersHeading).toBeVisible();

    await orderPage.openOrderByEmail(order!.email);
    await expect(page).toHaveURL(new RegExp(order!.orderId));
    await orderPage.expectOrderDetails({
      email: order!.email,
      product: order!.product,
      quantity: order!.quantity,
      paymentStatus: /captured/i,
    });
  });
});
