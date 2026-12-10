import { Page, Locator, expect } from '@playwright/test';
import { SERVER_TIMEOUT } from '../fixtures/timeouts';

export interface ShippingAddressData {
  firstName: string;
  lastName: string;
  address: string;
  postalCode: string;
  city: string;
  countryCode?: string;
  email: string;
  phone?: string;
}

export class CheckoutPage {
  readonly page: Page;

  // --- Step 1: Shipping Address ---
  readonly firstNameInput: Locator;
  readonly lastNameInput: Locator;
  readonly addressInput: Locator;
  readonly postalCodeInput: Locator;
  readonly cityInput: Locator;
  readonly countrySelect: Locator;
  readonly emailInput: Locator;
  readonly phoneInput: Locator;
  readonly continueToDeliveryButton: Locator;

  // --- Step 2: Delivery (Shipping Option) ---
  readonly deliveryOptionRadios: Locator;
  readonly continueToPaymentButton: Locator;

  // --- Step 3: Payment ---
  readonly paymentOptionRadios: Locator;
  readonly continueToReviewButton: Locator;

  // --- Step 4: Review & Place Order ---
  readonly placeOrderButton: Locator;

  // --- Order confirmation page (/order/:id/confirmed) ---
  readonly orderConfirmationHeading: Locator;
  readonly orderDisplayIdText: Locator;

  constructor(page: Page) {
    this.page = page;

    // Step 1: Address
    this.firstNameInput = page
      .getByTestId('shipping-first-name-input')
      .or(page.locator('input[name="shipping_address.first_name"]'));
    this.lastNameInput = page
      .getByTestId('shipping-last-name-input')
      .or(page.locator('input[name="shipping_address.last_name"]'));
    this.addressInput = page
      .getByTestId('shipping-address-input')
      .or(page.locator('input[name="shipping_address.address_1"]'));
    this.postalCodeInput = page
      .getByTestId('shipping-postal-code-input')
      .or(page.locator('input[name="shipping_address.postal_code"]'));
    this.cityInput = page
      .getByTestId('shipping-city-input')
      .or(page.locator('input[name="shipping_address.city"]'));
    this.countrySelect = page
      .getByTestId('shipping-country-select')
      .or(page.locator('select[name="shipping_address.country_code"]'));
    this.emailInput = page
      .getByTestId('shipping-email-input')
      .or(page.locator('input[name="email"]'));
    this.phoneInput = page
      .getByTestId('shipping-phone-input')
      .or(page.locator('input[name="shipping_address.phone"]'));
    this.continueToDeliveryButton = page
      .getByTestId('submit-address-button')
      .or(page.getByRole('button', { name: /continue to delivery/i }));

    // Step 2: Delivery
    this.deliveryOptionRadios = page
      .getByTestId('delivery-option-radio')
      .or(page.locator('[role="radiogroup"] [role="radio"]'));
    this.continueToPaymentButton = page
      .getByTestId('submit-delivery-option-button')
      .or(page.getByRole('button', { name: /continue to payment/i }));

    // Step 3: Payment
    this.paymentOptionRadios = page
      .getByTestId('payment-container')
      .or(page.locator('[role="radiogroup"] [role="radio"]'));
    this.continueToReviewButton = page
      .getByTestId('submit-payment-button')
      .or(page.getByRole('button', { name: /continue to review/i }));

    // Step 4: Review
    this.placeOrderButton = page
      .getByTestId('submit-order-button')
      .or(page.getByRole('button', { name: /place order/i }));

    // Confirmation page
    this.orderConfirmationHeading = page
      .getByTestId('order-complete-container')
      .or(page.getByText(/your order was placed successfully/i)).first();

    this.orderDisplayIdText = page
      .getByTestId('order-id')
      .or(page.locator('span').filter({ hasText: /^\d+$/ }).first());
  }

  /**
   * Open the Checkout page directly using the country code (default 'vn')
   */
  async goto(countryCode = 'vn') {
    const baseUrl = process.env.MEDUSA_STOREFRONT_URL || 'https://atqaa-medusa-storefront.vercel.app';
    await this.page.goto(`${baseUrl}/${countryCode}/checkout?step=address`);
    await expect(this.firstNameInput).toBeVisible({ timeout: SERVER_TIMEOUT });
  }

  /**
   * Step 1: Fill in all the shipping information and proceed to the Delivery step
   */
  async fillShippingAddress(data: ShippingAddressData) {
    await this.firstNameInput.fill(data.firstName);
    await this.lastNameInput.fill(data.lastName);
    await this.addressInput.fill(data.address);
    await this.postalCodeInput.fill(data.postalCode);
    await this.cityInput.fill(data.city);

    if (data.countryCode && (await this.countrySelect.isVisible().catch(() => false))) {
      await this.countrySelect.selectOption(data.countryCode);
    }

    await this.emailInput.fill(data.email);

    if (data.phone && (await this.phoneInput.isVisible().catch(() => false))) {
      await this.phoneInput.fill(data.phone);
    }

    await this.continueToDeliveryButton.click();
    await expect(this.page).toHaveURL(/step=delivery/, { timeout: SERVER_TIMEOUT });
  }

  /**
   * Step 2: Select the first available shipping method and proceed to the Payment step
   */
  async selectShippingMethod(index = 0) {
    const option = this.deliveryOptionRadios.nth(index);
    await expect(option).toBeVisible({ timeout: SERVER_TIMEOUT });
    await option.click();

    await expect(this.continueToPaymentButton).toBeEnabled({ timeout: SERVER_TIMEOUT });
    await this.continueToPaymentButton.click();
    await expect(this.page).toHaveURL(/step=payment/, { timeout: SERVER_TIMEOUT });
  }

  /**
   * Step 3: Choose your payment method (Manual Payment) and proceed to the Review step
   */
  async selectPaymentMethod(index = 0) {
    const paymentOption = this.paymentOptionRadios.nth(index);
    await expect(paymentOption).toBeVisible({ timeout: SERVER_TIMEOUT });
    await paymentOption.click();

    await expect(this.continueToReviewButton).toBeEnabled({ timeout: SERVER_TIMEOUT });
    await this.continueToReviewButton.click();
    await expect(this.page).toHaveURL(/step=review/, { timeout: SERVER_TIMEOUT });
  }

  /**
   * Step 4: Confirm your order and wait for the Order Confirmed page
   */
  async placeOrder() {
    await expect(this.placeOrderButton).toBeEnabled({ timeout: SERVER_TIMEOUT });
    await this.placeOrderButton.click();

    await expect(this.page).toHaveURL(/\/order\/order_.*\/confirmed/, { timeout: SERVER_TIMEOUT });
    await expect(this.orderConfirmationHeading).toBeVisible({ timeout: SERVER_TIMEOUT });
  }

  /**
   * Extract the `orderId` from the confirmation page URL for cross-referencing with the Admin team if needed
   */
  getConfirmedOrderId(): string {
    const match = this.page.url().match(/\/order\/(order_[A-Za-z0-9]+)\/confirmed/);
    return match ? match[1] : '';
  }
}