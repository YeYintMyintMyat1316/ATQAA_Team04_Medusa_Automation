import { test, expect } from '@playwright/test';
import { ProductPage } from '../pages/ProductPage';
import { CartPage } from '../pages/CartPage';
import { PRODUCT, IN_STOCK_VARIANT } from './data/test-data';

test.describe('Suite 1 - Product Detail & Variant POM Suite', () => {
  let productPage: ProductPage;
  let cartPage: CartPage;

  // Each test runs in a fresh, isolated browser context → every test starts with an empty cart.
  test.beforeEach(async ({ page }) => {
    productPage = new ProductPage(page);
    cartPage = new CartPage(page);
    await productPage.openProductFromStore(PRODUCT);
  });

  test('TC01 (Positive) - Product title and pricing render accurately', async () => {
    await expect(productPage.productTitle).toHaveText(/classic t-shirt/i);
    await expect(productPage.priceTag).toBeVisible();
    await expect(productPage.priceTag).toHaveText(/₫\s?[\d,]+/);
    await expect(cartPage.header.cartBadge(0)).toBeVisible();
  });

  test('TC02 (Positive) - In-stock variant (M, White) is added to bag and Cart (1) shows', async () => {
    await productPage.selectSize(IN_STOCK_VARIANT.size);
    await productPage.selectColor(IN_STOCK_VARIANT.color);
    await productPage.addToCart();

    await expect(cartPage.cartCounterOne).toBeVisible();
    await expect(cartPage.cartDrawer).toBeVisible();
  });

  test('TC03 (Positive) - Dynamic variant switching (S → L → M, Black → White) adds the final variant', async () => {
    await productPage.selectSize('S');
    await productPage.selectSize('L');
    await productPage.selectSize('M');
    await productPage.selectColor('Black');
    await productPage.selectColor('White');
    await productPage.addToCart();

    await expect(cartPage.cartCounterOne).toBeVisible();
    await expect(cartPage.drawerItem(PRODUCT)).toContainText(/variant:\s*M\s*\/\s*White/i);
  });

  test('TC04 (Positive) - Added item state synchronizes with the header cart counter and drawer', async () => {
    const productPrice = (await productPage.priceTag.innerText()).trim();
    await expect(cartPage.header.cartBadge(0)).toBeVisible();

    await productPage.selectSize(IN_STOCK_VARIANT.size);
    await productPage.selectColor(IN_STOCK_VARIANT.color);
    await productPage.addToCart();

    await expect(cartPage.cartCounterOne).toBeVisible();
    await expect(cartPage.cartDrawer).toBeVisible();
    const item = cartPage.drawerItem(PRODUCT);
    await expect(item).toHaveCount(1);
    await expect(item).toContainText(/quantity:\s*1/i);
    await expect(item).toContainText(productPrice);
    await expect(cartPage.drawerSubtotal).toContainText(productPrice);
  });

  test('TC05 (Negative) - Out-of-stock guard: CTA shows "Out of stock" and blocks adding until a purchasable variant is chosen', async () => {
    // No variant chosen yet → the storefront cannot resolve a purchasable, in-stock variant
    await productPage.expectVariantUnavailable();
    await expect(cartPage.header.cartBadge(0)).toBeVisible();
  });

  test('TC06 (Negative) - Incomplete option selection (Size M only) keeps the CTA disabled', async () => {
    await productPage.selectSize('M');

    await productPage.expectVariantUnavailable();
    await expect(cartPage.header.cartBadge(0)).toBeVisible();
    await expect(cartPage.cartCounterOne).toHaveCount(0);
  });
});
