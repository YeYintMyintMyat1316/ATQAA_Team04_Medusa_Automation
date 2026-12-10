import { test, expect } from '@playwright/test';
import { ProductPage } from '../pages/ProductPage';
import { CartPage } from '../pages/CartPage';
import { CheckoutPage } from '../pages/CheckoutPage';
import { PRODUCT, IN_STOCK_VARIANT, SHIPPING_METHOD, PAYMENT_METHOD, guestShopper } from './data/test-data';
import { savePlacedOrder } from '../utils/order-state';

test.describe('Suite 2 - Storefront E2E Checkout Flow', () => {
  let productPage: ProductPage;
  let cartPage: CartPage;
  let checkoutPage: CheckoutPage;

  // Every test needs an item in the bag before it can reach /vn/checkout.
  test.beforeEach(async ({ page }) => {
    productPage = new ProductPage(page);
    cartPage = new CartPage(page);
    checkoutPage = new CheckoutPage(page);

    await productPage.openProductFromStore(PRODUCT);
    await productPage.selectSize(IN_STOCK_VARIANT.size);
    await productPage.selectColor(IN_STOCK_VARIANT.color);
    await productPage.addToCart();
    await expect(cartPage.cartCounterOne).toBeVisible();
  });

  test('TC07 (Positive) - E2E guest checkout ends on the order confirmation page', async ({ page }, testInfo) => {
    test.slow(); // full multi-step checkout against the free-tier backend
    const shopper = guestShopper();

    // Cart: go to /vn/cart and adjust quantity 1 → 2
    await cartPage.open();
    await expect(cartPage.lineItem(PRODUCT)).toBeVisible();
    const unitPrice = await cartPage.readUnitPrice(PRODUCT);
    await cartPage.updateItemQuantity(PRODUCT, 2);
    await expect(cartPage.quantitySelect(PRODUCT)).toHaveValue('2');
    await expect.poll(() => cartPage.readSubtotal()).toBe(unitPrice * 2);

    // Checkout: guest shipping address
    await cartPage.proceedToCheckout();
    await expect(page).toHaveURL(/\/vn\/checkout/);
    await expect(checkoutPage.orderSummaryItem(PRODUCT)).toContainText('2x');
    await checkoutPage.fillGuestShippingAddress(shopper);
    await checkoutPage.continueToDelivery();
    await expect(checkoutPage.shippingAddressSummary).toContainText(shopper.address);

    // Delivery → payment → review
    await checkoutPage.selectShippingMethod(SHIPPING_METHOD);
    await checkoutPage.continueToPayment();
    await checkoutPage.selectPaymentMethod(PAYMENT_METHOD);
    await checkoutPage.continueToReview();
    await expect(checkoutPage.paymentMethodSummary).toContainText(/manual payment/i);
    await expect(checkoutPage.placeOrderButton).toBeEnabled();

    // Place order → confirmation
    await checkoutPage.placeOrder();
    await expect(checkoutPage.orderConfirmation).toBeVisible();
    await expect(checkoutPage.orderNumber).toHaveText(/\d+/);
    const orderId = checkoutPage.orderIdFromUrl();
    expect(orderId).toMatch(/^order_/);

    // Hand the order to TC11 (Admin verification) for this browser
    savePlacedOrder(testInfo.project.name, {
      orderId,
      displayId: (await checkoutPage.orderNumber.innerText()).trim(),
      email: shopper.email,
      product: PRODUCT,
      quantity: 2,
    });
    testInfo.annotations.push({ type: 'order', description: `${orderId} — ${shopper.email}` });
  });

  test('TC08 (Negative) - Missing required shipping fields (Email, Address, City) block progression to delivery', async () => {
    await cartPage.open();
    await cartPage.proceedToCheckout();
    await expect(checkoutPage.shippingAddressHeading).toBeVisible();

    // Everything else is valid; only Email, Address and City are left empty
    const shopper = guestShopper();
    await checkoutPage.fillGuestShippingAddress({
      firstName: shopper.firstName,
      lastName: shopper.lastName,
      postalCode: shopper.postalCode,
    });
    await checkoutPage.attemptContinueToDelivery();
    await checkoutPage.expectValidationErrors(['email', 'address', 'city']);

    // A completely empty form is blocked too
    await checkoutPage.submitEmptyShippingForm();
    await checkoutPage.expectValidationErrors(['email', 'firstName', 'lastName', 'address', 'city', 'postalCode']);
  });

  test('TC09 (Negative) - Malformed email format at checkout triggers a validation error', async () => {
    await cartPage.open();
    await cartPage.proceedToCheckout();
    await expect(checkoutPage.shippingAddressHeading).toBeVisible();

    await checkoutPage.fillGuestShippingAddress({ ...guestShopper(), email: 'student-invalid-email' });
    await checkoutPage.attemptContinueToDelivery();

    await checkoutPage.expectValidationErrors(['email']);
    expect(await checkoutPage.validationMessage('email')).not.toBe('');
    await expect(checkoutPage.placeOrderButton).toHaveCount(0);
  });
});
