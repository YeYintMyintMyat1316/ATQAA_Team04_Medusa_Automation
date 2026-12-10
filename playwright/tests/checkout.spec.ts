import { test, expect } from '../fixtures/checkout.fixture';

test.describe('Storefront Checkout E2E Flow (Fixture-Driven)', () => {
  test('TC-SF-01: Guest successfully completes 4-step order (Guest Checkout)', async ({
    checkoutPage,
    seededCart,
  }) => {
    // 1. Enter delivery address information
    await checkoutPage.fillShippingAddress({
      firstName: 'An',
      lastName: 'Nguyen',
      address: '69/68 Dang Thuy Tram, Binh Thanh',
      postalCode: '70000',
      city: 'Ho Chi Minh',
      countryCode: seededCart.countryCode,
      email: `guest.checkout.${Date.now()}@testmail.io`,
      phone: '0901234567',
    });

    // 2. Choose a delivery option
    await checkoutPage.selectShippingMethod(0);

    // 3. Choose a payment method from the system
    await checkoutPage.selectPaymentMethod(0);

    // 4. Place your order and confirm it to be redirected to the Order Confirmed page
    await checkoutPage.placeOrder();

    const createdOrderId = checkoutPage.getConfirmedOrderId();
    expect(createdOrderId).toMatch(/^order_[A-Za-z0-9]+$/);
  });

  test('TC-SF-02: Prevent progress to the Delivery step when required fields are left blank', async ({
    checkoutPage,
  }) => {
    // Click continue even if you haven't filled in your full name, address, and email address
    await checkoutPage.continueToDeliveryButton.click();

    // The URL must remain unchanged at the address step; it cannot jump to step=delivery
    await expect(checkoutPage.page).toHaveURL(/step=address/);
    await expect(checkoutPage.firstNameInput).toBeFocused();
  });
});