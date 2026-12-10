import { test, expect } from '../fixtures/product.fixture';
import { SERVER_TIMEOUT } from '../fixtures/timeouts';

test.describe('Storefront Product Detail Page (PDP) E2E Suite', () => {
  // =========================================================================
  // GROUP 1: NAVIGATION & PRODUCT INFORMATION DISPLAY
  // =========================================================================
  test.describe('1. Product Navigation & Information Display', () => {
    test('TC-PDP-01: Verify user can navigate from catalog and view product details', async ({
      page,
      productPage,
      catalogData,
    }) => {
      test.skip(!catalogData.inStockProduct, 'No products are available on Storefront.');

      const targetProduct = catalogData.inStockProduct;

      // Act: Open the Store page and click on the product by name
      await productPage.openProductFromStore(targetProduct.title);

      // Assert: Check the displayed URL, product title, and price
      await expect(page).toHaveURL(new RegExp(`/vn/products/${targetProduct.handle}`));
      await expect(page.getByRole('heading', { name: targetProduct.title, exact: false }).first()).toBeVisible({
        timeout: SERVER_TIMEOUT,
      });
      await expect(page.getByTestId('product-price').first()).toBeVisible();
    });

    test('TC-PDP-02: Verify product information tabs/accordions expand properly', async ({
      page,
      productPage,
      catalogData,
    }) => {
      test.skip(!catalogData.inStockProduct, 'Check the displayed URL, product title, and price.');

      // Act: Open directly to the product details page
      await productPage.gotoProduct(catalogData.inStockProduct.handle, 'vn');

      // Click to open the "Product Information" section (if available on the interface)
      const infoAccordion = page.getByRole('button', { name: /product information/i }).first();
      if (await infoAccordion.isVisible({ timeout: 5000 }).catch(() => false)) {
        await infoAccordion.click();
        await expect(page.getByText(/material|country of origin|weight/i).first()).toBeVisible();
      }
    });
  });

  // =========================================================================
  // GROUP 2: INTERACTIVE VARIANT SELECTION
  // =========================================================================
  test.describe('2. Variant Selection & Button State', () => {
    test('TC-PDP-03: Verify selecting all variant options enables Add to Cart button', async ({
      productPage,
      catalogData,
    }) => {
      test.skip(
        !catalogData.inStockProduct || !catalogData.inStockVariant,
        'No product variants found in stock.'
      );

      // Arrange
      await productPage.gotoProduct(catalogData.inStockProduct.handle, 'vn');

      // Act: Select each variant's classification one by one (e.g., Size 'M', Color 'Black')
      for (const opt of catalogData.inStockVariant.options || []) {
        await productPage.selectVariantOption(opt.value);
      }

      // Assert: The "Add to cart" button must be visible and allow you to click to purchase
      await expect(productPage.addToCartButton).toBeVisible({ timeout: SERVER_TIMEOUT });
      await expect(productPage.addToCartButton).toBeEnabled();
    });
  });

  // =========================================================================
  // GROUP 3: INVENTORY & AVAILABILITY CHECK
  // =========================================================================
  test.describe('3. Inventory & Stock Availability', () => {
    test('TC-PDP-04: Verify Out of Stock variant displays Out of Stock and disables purchase', async ({
      productPage,
      catalogData,
    }) => {
      test.skip(
        !catalogData.outOfStockProduct || !catalogData.outOfStockVariant,
        'There are no out-of-stock variants (manage_inventory=true, qty=0) in the data.'
      );

      // Arrange
      await productPage.gotoProduct(catalogData.outOfStockProduct.handle, 'vn');

      // Act: Select the correct variant that is out of stock
      for (const opt of catalogData.outOfStockVariant.options || []) {
        await productPage.selectVariantOption(opt.value);
      }

      // Assert: The "Add to cart" button has changed to "Out of Stock" and is now disabled
      await expect(productPage.outOfStockButton).toBeVisible({ timeout: SERVER_TIMEOUT });
      await expect(productPage.outOfStockButton).toBeDisabled();
    });

    test('TC-PDP-05: Verify variant with manage_inventory = false is always purchasable', async ({
      productPage,
      catalogData,
    }) => {
      test.skip(
        !catalogData.unmanagedProduct || !catalogData.unmanagedVariant,
        'There is no variant to disable the manage_inventory (false) mode in the data.'
      );

      // Arrange
      await productPage.gotoProduct(catalogData.unmanagedProduct.handle, 'vn');

      // Act: Select the non-inventory-managed variant. The storefront only renders option buttons
      // when a product has more than one variant (single-variant products are pre-selected).
      if ((catalogData.unmanagedProduct.variants?.length ?? 0) > 1) {
        for (const opt of catalogData.unmanagedVariant.options || []) {
          await productPage.selectVariantOption(opt.value);
        }
      }

      // Assert: The "Add to cart" button is always lit and allows you to make a purchase
      await expect(productPage.addToCartButton).toBeVisible({ timeout: SERVER_TIMEOUT });
      await expect(productPage.addToCartButton).toBeEnabled();
    });
  });

  // =========================================================================
  // GROUP 4: ADD TO CART ACTIONS
  // =========================================================================
  test.describe('4. Add to Cart Behavior', () => {
    test('TC-PDP-06: Verify adding product to cart updates cart badge count', async ({
      page,
      productPage,
      catalogData,
    }) => {
      test.skip(!catalogData.inStockProduct, 'There are no products available to add to the cart.');

      // Arrange
      await productPage.gotoProduct(catalogData.inStockProduct.handle, 'vn');

      // Act: Use the addItemToCart() function to automatically select the default variant and click add to cart
      await productPage.addItemToCart();

      // Assert: Check the shopping cart icon on the header bar to show the quantity (1)
      await expect(productPage.header.navCartLink).toContainText('(1)', { timeout: SERVER_TIMEOUT });
    });

    test('TC-PDP-07: Verify adding specific product variant (Size & Color) to cart', async ({
      productPage,
      catalogData,
    }) => {
      test.skip(
        !catalogData.inStockProduct || !catalogData.inStockVariant,
        'No in-stock product variants are available for testing.'
      );

      // Arrange: Navigate to the product details page using the 'vn' region standard
      await productPage.gotoProduct(catalogData.inStockProduct.handle, 'vn');

      // Map option_id to the actual variant group name (e.g., "Size", "Color") from product.options.options
      const targetVariant: Record<string, string> = {};
      const productOptions = catalogData.inStockProduct.options || [];

      for (const opt of catalogData.inStockVariant.options || []) {
        const matchedOption = productOptions.find((po: any) => po.id === opt.option_id);
        const groupTitle = matchedOption?.title || 'Option';
        targetVariant[groupTitle] = opt.value;
      }

      // Act: Pass the dynamic variant combination (e.g., { Size: 'M', Color: 'White' }) directly into the addItemToCart function
      await productPage.addItemToCart(targetVariant);

      // Assert: Check the number of carts in the Header to update to (1)
      await expect(productPage.header.navCartLink).toContainText('(1)', { timeout: SERVER_TIMEOUT });
    });

    test('TC-PDP-08: Verify adding the same variant twice increments quantity to 2', async ({
      page,
      productPage,
      catalogData,
    }) => {
      test.skip(
        !catalogData.inStockProduct || !catalogData.inStockVariant,
        'No variations are available to add to the cart.'
      );

      // Arrange: Open the product and select a specific variant
      await productPage.gotoProduct(catalogData.inStockProduct.handle, 'vn');
      for (const opt of catalogData.inStockVariant.options || []) {
        await productPage.selectVariantOption(opt.value);
      }

      // Act: Add to cart twice in a row
      await productPage.addItemToCart();
      await productPage.addItemToCart();

      // Assert: Wait and verify the cart quantity update (2) via HeaderComponent
      await productPage.header.waitForCartCount(2);
      await expect(productPage.header.navCartLink).toContainText('(2)');
    });
  });
});