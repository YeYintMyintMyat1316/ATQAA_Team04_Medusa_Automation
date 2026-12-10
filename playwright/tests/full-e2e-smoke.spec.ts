import { test, expect, cancelOrdersViaApi } from '../fixtures/adminOrder.fixture';
import { ProductPage } from '../pages/ProductListPage';
import { CheckoutPage } from '../pages/CheckoutPage';
import { AdminOrderPage } from '../pages/AdminOrderPage';
import { SERVER_TIMEOUT } from '../fixtures/timeouts';

test.describe('Full UI End-to-End Smoke Suite (Storefront -> Medusa Admin)', () => {
  // Store the newly created order ID from Stage 1 for automatic cleanup in afterEach
  let createdOrderId = '';

  /**
   * Teardown hook: Cancels the order created during the test via Admin API using the cached worker token.
   * Restores product inventory and prevents test data pollution in the database.
   */
  test.afterEach(async ({ request, workerContext }) => {
    if (createdOrderId) {
      await cancelOrdersViaApi(request, [createdOrderId], workerContext.adminToken);
      createdOrderId = '';
    }
  });

  test('SMOKE-E2E-01: Customer places order via Storefront UI and Admin verifies & captures payment', async ({
    page,
    context,
  }) => {
    // Allow 90 seconds for cross-application interactions between Storefront (Vercel) and Admin (Render)
    test.setTimeout(6 * 60 * 1000); // storefront checkout + admin capture on the free tier

    const customerEmail = `smoke.e2e.${Date.now()}@testmail.io`;

    // =========================================================================
    // STAGE 1: CUSTOMER PLACES AN ORDER ON THE STOREFRONT UI
    // =========================================================================
    await test.step('Step 1: Browse product, add to cart, and complete checkout on Storefront UI', async () => {
      const productPage = new ProductPage(page);
      const checkoutPage = new CheckoutPage(page);

      // 1. Open the Storefront page (Vietnam region) and select the target product
      await productPage.openProductFromStore('Classic T-Shirt');

      // 2. Select default variant options (if required) and add to cart
      await productPage.addItemToCart();

      // 3. Assert the cart badge updates to (1) in HeaderComponent
      await expect(productPage.header.navCartLink).toContainText('(1)');

      // 4. Complete the 4-step checkout flow using CheckoutPage
      await checkoutPage.goto('vn');
      await checkoutPage.fillShippingAddress({
        firstName: 'Khue',
        lastName: 'Vo Ngoc Minh',
        address: '138 St. No. 2',
        postalCode: '70000',
        city: 'Ho Chi Minh',
        countryCode: 'vn',
        email: customerEmail,
        phone: '0901234567',
      });
      await checkoutPage.selectShippingMethod(0);
      await checkoutPage.selectPaymentMethod(0);
      await checkoutPage.placeOrder();

      // 5. Extract the order_... ID from the confirmation URL
      createdOrderId = checkoutPage.getConfirmedOrderId();
      expect(createdOrderId).toMatch(/^order_/);
    });

    // =========================================================================
    // STAGE 2: ADMIN VERIFIES ORDER & CAPTURES PAYMENT (USING WORKER STORAGE STATE)
    // =========================================================================
    await test.step('Step 2: Open Medusa Admin with cached worker session, verify order, and capture payment', async () => {
      // `context` automatically inherits `adminStorageState` (logged in once per worker)
      const adminTab = await context.newPage();
      const adminOrderPage = new AdminOrderPage(adminTab);

      try {
        // 1. Navigate directly to the order details page without repeating UI login
        await adminOrderPage.gotoOrderDetail(createdOrderId);

        // 2. Assert order data synced accurately from Storefront
        await expect(adminTab).toHaveURL(new RegExp(`/app/orders/${createdOrderId}`));
        await expect(adminOrderPage.getCustomerEmailLocator(customerEmail)).toBeVisible({
          timeout: SERVER_TIMEOUT,
        });
        await expect(adminOrderPage.summarySectionHeading).toBeVisible();
        await expect(adminOrderPage.getFulfillmentStatusLocator('Not fulfilled')).toBeVisible();

        // 3. Capture payment and confirm status updates to Captured
        await adminOrderPage.capturePayment();
        await expect(adminOrderPage.getPaymentStatusLocator('Captured')).toBeVisible({
          timeout: SERVER_TIMEOUT,
        });
      } finally {
        await adminTab.close();
      }
    });
  });
});