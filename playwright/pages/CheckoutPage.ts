import { Locator, Page, expect } from '@playwright/test';
import { BasePage } from './BasePage';
import { toNumber } from './CartPage';

export interface ShippingAddress {
  email: string;
  firstName: string;
  lastName: string;
  address: string;
  city: string;
  postalCode: string;
}

/** Guest checkout: address → delivery → payment → review → order confirmation. */
export class CheckoutPage extends BasePage {
  readonly shippingAddressHeading: Locator;
  readonly emailInput: Locator;
  readonly firstNameInput: Locator;
  readonly lastNameInput: Locator;
  readonly addressInput: Locator;
  readonly cityInput: Locator;
  readonly postalCodeInput: Locator;
  /** The required shipping inputs, keyed by field name (used by the validation checks). */
  readonly shippingInputs: Record<keyof ShippingAddress, Locator>;
  readonly continueToDeliveryButton: Locator;
  readonly shippingAddressSummary: Locator;

  readonly deliveryOptions: Locator;
  readonly continueToPaymentButton: Locator;
  readonly paymentOptions: Locator;
  readonly continueToReviewButton: Locator;
  readonly paymentMethodSummary: Locator;
  readonly placeOrderButton: Locator;

  readonly orderSummaryHeading: Locator;
  readonly orderSummaryItems: Locator;
  readonly subtotal: Locator;

  readonly orderConfirmation: Locator;
  readonly orderNumber: Locator;

  constructor(page: Page) {
    super(page);
    this.shippingAddressHeading = page.getByRole('heading', { name: /shipping address/i });
    this.emailInput = page.getByTestId('shipping-email-input');
    this.firstNameInput = page.getByTestId('shipping-first-name-input');
    this.lastNameInput = page.getByTestId('shipping-last-name-input');
    this.addressInput = page.getByTestId('shipping-address-input');
    this.cityInput = page.getByTestId('shipping-city-input');
    this.postalCodeInput = page.getByTestId('shipping-postal-code-input');
    this.shippingInputs = {
      email: this.emailInput,
      firstName: this.firstNameInput,
      lastName: this.lastNameInput,
      address: this.addressInput,
      city: this.cityInput,
      postalCode: this.postalCodeInput,
    };
    this.continueToDeliveryButton = page.getByRole('button', { name: /continue to delivery/i });
    this.shippingAddressSummary = page.getByTestId('shipping-address-summary');

    this.deliveryOptions = page.getByTestId('delivery-options-container').getByRole('radio');
    this.continueToPaymentButton = page.getByRole('button', { name: /continue to payment/i });
    this.paymentOptions = page.getByRole('radiogroup').getByRole('radio');
    this.continueToReviewButton = page.getByRole('button', { name: /continue to review/i });
    this.paymentMethodSummary = page.getByTestId('payment-method-summary');
    this.placeOrderButton = page.getByRole('button', { name: /place order/i });

    this.orderSummaryHeading = page.getByRole('heading', { name: /in your cart/i });
    this.orderSummaryItems = page.getByTestId('items-table').getByTestId('product-row');
    this.subtotal = page.getByTestId('cart-subtotal').first();

    this.orderConfirmation = page.getByTestId('order-complete-container');
    this.orderNumber = page.getByTestId('order-id');
  }

  shippingMethod(name: string): Locator {
    return this.page.getByRole('radio', { name: new RegExp(name, 'i') });
  }

  paymentMethod(name: string): Locator {
    return this.page.getByRole('radio', { name: new RegExp(name, 'i') });
  }

  orderSummaryItem(productName: string): Locator {
    return this.orderSummaryItems.filter({ hasText: new RegExp(productName, 'i') });
  }

  async open(): Promise<void> {
    await this.navigateTo('/vn/checkout?step=address');
  }

  /** Fills only the fields provided — missing/blank fields support the negative cases. */
  async fillGuestShippingAddress(address: Partial<ShippingAddress>): Promise<void> {
    for (const [field, value] of Object.entries(address) as [keyof ShippingAddress, string][]) {
      await this.fillInput(this.shippingInputs[field], value);
    }
  }

  async continueToDelivery(): Promise<void> {
    await this.clickElement(this.continueToDeliveryButton);
    await this.page.waitForURL(/step=delivery/);
  }

  /** Clears every required field and tries to continue (the click must not advance the step). */
  async submitEmptyShippingForm(): Promise<void> {
    for (const input of Object.values(this.shippingInputs)) await this.fillInput(input, '');
    await this.clickElement(this.continueToDeliveryButton);
  }

  /** Clicks "Continue to delivery" without waiting for a step change. */
  async attemptContinueToDelivery(): Promise<void> {
    await this.clickElement(this.continueToDeliveryButton);
  }

  /**
   * Negative check: each listed field fails HTML5 constraint validation
   * (valueMissing / typeMismatch) and the checkout stays on the address step.
   */
  async expectValidationErrors(fields: (keyof ShippingAddress)[]): Promise<void> {
    for (const field of fields) {
      await expect(this.shippingInputs[field], `${field} should be invalid`).toHaveJSProperty('validity.valid', false);
    }
    await expect(this.page).toHaveURL(/step=address/);
    await expect(this.continueToDeliveryButton).toBeVisible();
    await expect(this.deliveryOptions).toHaveCount(0);
  }

  /** The browser's validation message for a field, e.g. "Please include an '@' in the email address." */
  async validationMessage(field: keyof ShippingAddress): Promise<string> {
    return this.shippingInputs[field].evaluate((el) => (el as HTMLInputElement).validationMessage);
  }

  async selectShippingMethod(name: string): Promise<void> {
    await this.clickElement(this.shippingMethod(name));
  }

  async continueToPayment(): Promise<void> {
    await this.clickElement(this.continueToPaymentButton);
    await this.page.waitForURL(/step=payment/);
  }

  async selectPaymentMethod(name: string): Promise<void> {
    await this.clickElement(this.paymentMethod(name));
  }

  async continueToReview(): Promise<void> {
    await this.clickElement(this.continueToReviewButton);
    await this.page.waitForURL(/step=review/);
  }

  /** Places the order and waits for /order/<id>/confirmed. */
  async placeOrder(): Promise<void> {
    await this.clickElement(this.placeOrderButton);
    await this.page.waitForURL(/\/order\/[^/]+\/confirmed/, { timeout: 60_000 });
  }

  orderIdFromUrl(): string {
    return this.page.url().match(/\/order\/([^/]+)\/confirmed/)?.[1] ?? '';
  }

  async readSubtotal(): Promise<number> {
    return toNumber(await this.subtotal.innerText());
  }
}
