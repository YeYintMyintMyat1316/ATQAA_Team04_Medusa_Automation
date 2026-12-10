import { ShippingAddress } from '../../pages/CheckoutPage';
import { randomSyntheticCustomer } from '../../utils/synthetic-customers';

export const PRODUCT = 'Classic T-Shirt';
export const IN_STOCK_VARIANT = { size: 'M', color: 'White' };
/** Checkout options as labelled on staging (the shipping option was renamed from "Standard Shipping"). */
export const SHIPPING_METHOD = 'Standard Delivery';
export const PAYMENT_METHOD = 'Manual Payment';

/**
 * Guest shopper taken from the Sprint 7 synthetic dataset (MED-85).
 * The email gets a "+run<timestamp>" tag so every order stays unique and easy to find in Admin (TC11),
 * while name and address come straight from data/medusa_synthetic_customers_1k.csv.
 */
export function guestShopper(): ShippingAddress {
  const c = randomSyntheticCustomer();
  const [local, domain] = c.email.split('@');
  return {
    email: `${local}+run${Date.now()}@${domain}`,
    firstName: c.firstName,
    lastName: c.lastName,
    address: c.address,
    city: c.city,
    postalCode: c.postalCode,
  };
}
