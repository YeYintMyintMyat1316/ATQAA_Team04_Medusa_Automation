import { test, expect } from '../fixtures/cart.fixture_thaephyuaungmyo';
import { CartExtendedPage_thaephyuaungmyo as CartPageT } from '../pages/CartExtendedPage_thaephyuaungmyo';
import { SERVER_TIMEOUT } from '../fixtures/timeouts';

/**
 * Assignment 2 (Thae Phyu Aung Myo): Full Shopping Cart Management & Hybrid API State Seeding.
 * Each test receives its own API-seeded 1-item cart (fixture), so tests are independent.
 */
test.describe('Cart management - Thae Phyu Aung Myo', () => {
  test('TC-CART-01: changing quantity 1 -> 2 updates the header badge and the subtotal', async ({ seededCartPage, workerContext }) => {
    const row = seededCartPage.item(0);
    await expect(row.title).toContainText(workerContext.productTitle.slice(0, 20));
    await expect(seededCartPage.header.navCartLink).toContainText('(1)', { timeout: SERVER_TIMEOUT });

    await row.changeQuantity(2);

    await expect(seededCartPage.header.navCartLink).toContainText('(2)', { timeout: SERVER_TIMEOUT });
    await expect
      .poll(async () => CartPageT.toAmount(await seededCartPage.subtotal.innerText()), { timeout: SERVER_TIMEOUT })
      .toBe(workerContext.unitPrice * 2);
    await expect(row.quantitySelect).toHaveValue('2');
  });

  test('TC-CART-02: removing the only item shows the empty cart and Cart (0)', async ({ seededCartPage }) => {
    await seededCartPage.item(0).remove();

    await expect(seededCartPage.emptyCartMessage).toBeVisible({ timeout: SERVER_TIMEOUT });
    await expect(seededCartPage.emptyCartMessage).toContainText(/don.t have anything in your cart/i);
    await expect(seededCartPage.rows).toHaveCount(0);
    await expect(seededCartPage.header.navCartLink).toContainText('(0)', { timeout: SERVER_TIMEOUT });
  });

  test('TC-CART-03: Go to checkout hands off to /vn/checkout?step=address', async ({ seededCartPage, page }) => {
    await seededCartPage.proceedToCheckout();

    await expect(page).toHaveURL(/\/vn\/checkout\?step=address/, { timeout: SERVER_TIMEOUT });
  });

  test('TC-CART-04 (boundary): maximum quantity 10 gives subtotal = 10 x unit price', async ({ seededCartPage, workerContext }) => {
    const row = seededCartPage.item(0);
    await row.changeQuantity(10);

    await expect(seededCartPage.header.navCartLink).toContainText('(10)', { timeout: SERVER_TIMEOUT });
    await expect
      .poll(async () => CartPageT.toAmount(await seededCartPage.subtotal.innerText()), { timeout: SERVER_TIMEOUT })
      .toBe(workerContext.unitPrice * 10);
    await expect
      .poll(async () => CartPageT.toAmount(await seededCartPage.total.innerText()), { timeout: SERVER_TIMEOUT })
      .toBeGreaterThanOrEqual(workerContext.unitPrice * 10);
  });
});
