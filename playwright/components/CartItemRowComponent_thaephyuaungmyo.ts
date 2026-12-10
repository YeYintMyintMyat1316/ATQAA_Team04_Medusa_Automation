import { Locator } from '@playwright/test';
import { SERVER_TIMEOUT } from '../fixtures/timeouts';

/**
 * Assignment 2 (Thae Phyu Aung Myo) - child component for ONE line item row in /vn/cart.
 * Scoped to a single `product-row`, so the same class works for every row in the table.
 * Zero-Assertion: no expect() here; methods only act and synchronise with waitFor().
 */
export class CartItemRowComponent_thaephyuaungmyo {
  readonly root: Locator;
  readonly title: Locator;
  readonly variant: Locator;
  readonly unitPrice: Locator;
  readonly totalPrice: Locator;
  readonly quantitySelect: Locator;
  readonly deleteButton: Locator;

  constructor(root: Locator) {
    this.root = root;
    this.title = root.getByTestId('product-title');
    this.variant = root.getByTestId('product-variant');
    this.unitPrice = root.getByTestId('product-unit-price');
    this.totalPrice = root.getByTestId('product-price');
    this.quantitySelect = root.getByTestId('product-select-button');
    // The storefront renders the delete control as the row's only <button> (trash icon, no text)
    this.deleteButton = root.getByTestId('product-delete-button').or(root.getByRole('button')).first();
  }

  /** Choose a quantity in the row's dropdown (the storefront updates the cart on change). */
  async changeQuantity(quantity: number): Promise<void> {
    await this.quantitySelect.waitFor({ state: 'visible', timeout: SERVER_TIMEOUT });
    await this.quantitySelect.selectOption(String(quantity));
  }

  /** Click the trash icon and wait until this row has left the table. */
  async remove(): Promise<void> {
    await this.deleteButton.click();
    await this.root.waitFor({ state: 'detached', timeout: SERVER_TIMEOUT });
  }
}
