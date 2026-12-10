import { test, expect } from '../fixtures/adminOrder.fixture';
import { SERVER_TIMEOUT } from '../fixtures/timeouts';

test.describe('Medusa Admin Order Lifecycle E2E', () => {
  test('TC-AD-01: Verify seeded storefront order details sync accurately in Admin', async ({
    adminOrderPage,
    freshOrder,
  }) => {
    // Act
    await adminOrderPage.gotoOrderDetail(freshOrder.id);

    // Assert
    await expect(adminOrderPage.page).toHaveURL(new RegExp(`/app/orders/${freshOrder.id}`));
    await expect(adminOrderPage.orderHeading).toContainText(freshOrder.displayId);
    await expect(adminOrderPage.getCustomerEmailLocator(freshOrder.customerEmail)).toBeVisible();
    await expect(adminOrderPage.summarySectionHeading).toBeVisible();
    await expect(adminOrderPage.paymentSectionHeading).toBeVisible();
    await expect(adminOrderPage.getFulfillmentStatusLocator('Not fulfilled')).toBeVisible();
  });

  test('TC-AD-02: Verify complete order processing (Capture -> Fulfill -> Ship -> Deliver)', async ({
    adminOrderPage,
    freshOrder,
  }) => {
    const trackingCode = `VN-TRACK-${Date.now()}`;
    await adminOrderPage.gotoOrderDetail(freshOrder.id);

    // 1. Capture Payment & Assert
    await adminOrderPage.capturePayment();
    await expect(adminOrderPage.getPaymentStatusLocator('Captured')).toBeVisible({ timeout: SERVER_TIMEOUT });

    // 2. Create Fulfillment & Assert
    await adminOrderPage.createFulfillment();
    await expect(adminOrderPage.getFulfillmentStatusLocator('Fulfilled')).toBeVisible({ timeout: SERVER_TIMEOUT });

    // 3. Mark as Shipped & Assert
    await adminOrderPage.markAsShipped(trackingCode);
    await expect(adminOrderPage.getTrackingNumberLocator(trackingCode)).toBeVisible({ timeout: SERVER_TIMEOUT });
    await expect(adminOrderPage.getFulfillmentStatusLocator('Shipped')).toBeVisible();

    // 4. Mark as Delivered & Assert
    await adminOrderPage.markAsDelivered();
    await expect(adminOrderPage.getFulfillmentStatusLocator('Delivered')).toBeVisible({ timeout: SERVER_TIMEOUT });
  });

  test('TC-AD-03: Verify partial fulfillment for multi-quantity order', async ({
    adminOrderPage,
    createFreshOrder,
  }) => {
    // Arrange: Seed đơn hàng có 3 sản phẩm
    const order = await createFreshOrder(3);
    await adminOrderPage.gotoOrderDetail(order.id);

    // Act: Chỉ đóng gói 1 sản phẩm
    await adminOrderPage.createFulfillment(1);

    // Assert: Trạng thái chuyển sang Partially fulfilled
    await expect(adminOrderPage.getFulfillmentStatusLocator('Partially fulfilled')).toBeVisible({
      timeout: SERVER_TIMEOUT,
    });
  });

  test('TC-AD-04: Verify admin can cancel a pending storefront order', async ({
    adminOrderPage,
    freshOrder,
  }) => {
    await adminOrderPage.gotoOrderDetail(freshOrder.id);

    // Act
    await adminOrderPage.cancelOrder();

    // Assert
    await expect(adminOrderPage.getPaymentStatusLocator('Canceled')).toBeVisible({ timeout: SERVER_TIMEOUT });
  });
});