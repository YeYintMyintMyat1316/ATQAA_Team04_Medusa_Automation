import { ShippingAddress } from '../../pages/CheckoutPage';

export const PRODUCT = 'Classic T-Shirt';
export const IN_STOCK_VARIANT = { size: 'M', color: 'White' };
/** Checkout options as labelled on staging (the shipping option was renamed from "Standard Shipping"). */
export const SHIPPING_METHOD = 'Standard Delivery';
export const PAYMENT_METHOD = 'Manual Payment';

/** Fake guest shopper — the email is unique per run so the order is easy to find in Admin. */
export function guestShopper(): ShippingAddress {
  return {
    email: `team04.qa+${Date.now()}@example.com`,
    firstName: 'Team04',
    lastName: 'Automation',
    address: '123 Test Street',
    city: 'Ho Chi Minh',
    postalCode: '700000',
  };
}
