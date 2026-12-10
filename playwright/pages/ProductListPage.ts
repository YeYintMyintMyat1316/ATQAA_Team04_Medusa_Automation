import { Page, Locator, expect } from '@playwright/test';
import { BasePage } from './BasePage';
import { SERVER_TIMEOUT } from '../fixtures/timeouts';

export class ProductPage extends BasePage {
  // Locators for product listing and product detail elements
  readonly productGrid: Locator;
  readonly firstProductCard: Locator;
  readonly variantSelector: Locator;
  readonly addToCartButton: Locator;
  readonly optionGroups: Locator;
  readonly outOfStockButton: Locator;
  readonly optionButtons: Locator;

  constructor(page: Page) {
    super(page);
    // Locate the main product list grid on the store catalog page
    this.productGrid = page.locator('ul[data-testid="products-list"]').or(page.getByRole('list'));
    // Locate the first product card wrapper in the grid
    this.firstProductCard = page.getByTestId('product-wrapper').first();
    // Locate the 'Add to cart' action button on the product detail page. Use stable testId instead of dynamically changing text ("Out of stock" / "Select variant" / "Add to cart")
    this.addToCartButton = page.getByTestId('add-product-button')
    // Define all product variant groups (e.g., Size, Color) to automatically select when needed
    this.optionGroups = page.getByTestId('product-options');
    // Locate the list of buttons for selecting product categories (e.g., Size S, M, L, or Color)
    this.optionButtons = page.locator('[data-testid="option-button"]');
    // Locate the out-of-stock button (Medusa Storefront automatically changes the text on the purchase button to "Out of stock")
    this.outOfStockButton = page.getByTestId('add-product-button').filter({ hasText: /out of stock/i }).or(page.getByRole('button', { name: /out of stock/i })).first();
  }

  /**
  * Navigate to the storefront catalog page for the specified country code and wait until loaded.
  */
  async openCatalog(countryCode?: string): Promise<void> {
    if (countryCode) {
      await this.navigateTo(`/${countryCode}/store`);
    } else {
      await this.navigateTo('/'); // Medusa Storefront tự redirect về /{countryCode}
      const basePath = new URL(this.page.url()).pathname.replace(/\/$/, '');
      await this.navigateTo(`${basePath}/store`);
    }
    await this.waitForPageLoaded();
  }

  /**
  * Open the catalog and click on a specific product link by its name.
  * @param productName - The name (or partial name) of the product to open.
  * @param countryCode - The storefront country code (e.g., from storeContext.countryCode).
  */
  async openProductFromStore(productName: string, countryCode?: string): Promise<void> {
    await this.openCatalog(countryCode);

    const productLink = this.page.getByRole('link', { name: new RegExp(productName, 'i') }).first();
    await productLink.waitFor({ state: 'visible', timeout: SERVER_TIMEOUT });
    await productLink.click();
  }

  /**
   * Click on the first available product card in the catalog.
   */
  async selectFirstProduct(): Promise<void> {
    await this.firstProductCard.waitFor({ state: 'visible' });
    await this.firstProductCard.click();
  }

  /**
   * Select a specific variant option by its exact text label (e.g., 'M', 'Black').
   * @param optionValue - The exact label of the variant option button.
   */
  async selectVariantOption(optionValue: string): Promise<void> {
    const optionButton = this.page.getByRole('button', {name: new RegExp(`^${optionValue}$`, 'i'),}).first();
    await optionButton.click();
  }

  /**
  * Add the current product to the cart from the product details page (PDP).
  *
  * - If passed `options`: Select the exact specified variations.
  * - If not passed `options`: Automatically browse to the first available variation combination.
  * 
  * Procedure:
  * 1. Wait for the main action button to appear on the interface.
  * 2. If the button is disabled (because the product requires a variant selection), automatically select the first available option in each group (Size, Color...).
  * 3. Confirm the button is activated and displays the correct "Add to cart" label before clicking.
  * 4. Wait for the cart icon in the Header to update to show that the product is present.
  *
  * @param {Record<string, string>} [options] Object containing the group name and the value to select (e.g., `{ Size: 'M', Color: 'White' }`).
  * @returns {Promise<void>} Promise completes after the product is successfully added to the cart.
  * @throws {Error} Throws an error if the specified variation is out of stock or all products are out of stock.
  */
  async addItemToCart(options?: Record<string, string>): Promise<void> {
    await this.addToCartButton.waitFor({ state: 'visible', timeout: SERVER_TIMEOUT });
    await this.waitForProductActionsReady();

        if (options && Object.keys(options).length > 0) {
      // Case 1: The user specifically specifies the variant they want to purchase
      await this.selectSpecificOptions(options);

      // If the button is disabled, start searching for the first variant combination in the row
      if (await this.addToCartButton.isDisabled()) {
        throw new Error(`The specified variant (${JSON.stringify(options)}) is currently out of stock or invalid`);
      }
    } else if (await this.addToCartButton.isDisabled()) {
      // Case 2: No parameters passed -> Automatically find the first remaining combination in the row
      const groupCount = await this.optionGroups.count();
      const foundInStock = await this.selectFirstAvailableVariant(0, groupCount);

      if (!foundInStock) {
        throw new Error('No variants of this product were found in stock.');
      }
    }

    // Selecting an option updates the URL (?v_id=...) through a client-side navigation. Clicking
    // "Add to cart" while that navigation is still pending leaves the add request hanging, so wait for it.
    if ((await this.optionGroups.count()) > 0) {
      await this.page.waitForURL(/[?&]v_id=/, { timeout: SERVER_TIMEOUT });
    }
    await expect(this.addToCartButton).toBeEnabled({ timeout: SERVER_TIMEOUT });

    // At this point, the button is definitely enabled and displays "Add to cart"
    await this.addToCartButton.click();
    await this.header.waitForCartNotEmpty();
  }

  /**
   * The storefront first renders a placeholder of the product actions (all options disabled, button
   * "Out of stock") while prices load on the server. Wait until the real, interactive panel is shown,
   * otherwise the variant search below would wrongly conclude that nothing is in stock.
   */
  async waitForProductActionsReady(): Promise<void> {
    if ((await this.optionGroups.count()) === 0) return; // single-variant product: no option buttons
    await expect(this.optionGroups.first().getByRole('button').first()).toBeEnabled({ timeout: SERVER_TIMEOUT });
  }

  /**
  * Opens the details page of a specific product directly via the handle
  * @param handle Product slug/handle (e.g., 'classic-t-shirt')
  * @param countryCode Country code on Storefront (default is 'vn')
  */
  async gotoProduct(handle: string, countryCode = 'vn'): Promise<void> {
    const baseUrl = (
      process.env.MEDUSA_STOREFRONT_URL || 'https://atqaa-medusa-storefront.vercel.app').replace(/\/$/, '');

    await this.page.goto(`${baseUrl}/${countryCode}/products/${handle}`, {
      waitUntil: 'domcontentloaded',
    });
  }

  /**
   * Select a product variant category by display name (e.g., 'M', 'Black')
   * @param optionValue The value of the category to be selected
   */
  async selectOption(optionValue: string): Promise<void> {
    // Find the option button that exactly matches the category name (case-insensitive)
    const optionBtn = this.optionButtons
      .filter({ hasText: new RegExp(`^${optionValue}$`, 'i') })
      .first();

    await optionBtn.waitFor({ state: 'visible', timeout: SERVER_TIMEOUT });
    await optionBtn.click();
  }

  /**
   * Select variant options based on the key-value pair passed in
   *
   * @param {Record<string, string>} options List of options to click (e.g., `{ Size: 'L', Color: 'Black' }`))
   * @returns {Promise<void>}
   */
  private async selectSpecificOptions(options: Record<string, string>): Promise<void> {
    await Object.entries(options).reduce(async (previousAction, [groupName, optionValue]) => {
      await previousAction;

      // Locate the option group matching groupName (e.g., "Select Size" contains "Size")
      const matchedGroup = this.optionGroups
        .filter({ hasText: new RegExp(groupName, 'i') })
        .first();

      const searchScope = (await matchedGroup.count()) > 0 ? matchedGroup : this.optionGroups;
      const optionButton = searchScope
        .getByRole('button', { name: new RegExp(`^${optionValue}$`, 'i') })
        .first();

      await optionButton.waitFor({ state: 'visible' });
      await optionButton.click();
    }, Promise.resolve());
  }

/**
* This recursive function iterates through each option group (Size -> Color...) to find available combinations.
*
* @param {number} groupIndex The index of the current option group (starting from 0).
* @param {number} totalGroups The total number of option groups for the product.
* @returns {Promise<boolean>} Returns true if a combination is found that enables the Add to cart button.
*/
private async selectFirstAvailableVariant(groupIndex: number, totalGroups: number): Promise<boolean> {
    // Stopping condition: At least one option has been selected in all groups -> check the purchase button
    if (groupIndex === totalGroups) {
      return await this.addToCartButton.isEnabled();
    }

    // Get a list of option buttons that are not disabled in the current group
    const options = this.optionGroups
      .nth(groupIndex)
      .getByRole('button', { disabled: false });
    const optionCount = await options.count();

    for (let i = 0; i < optionCount; i++) {
      const option = options.nth(i);
      if (await option.isVisible()) {
        await option.click();

        // Recursively move to the next group (for example, having selected Size S, now try the Colors one by one)
        const isAvailable = await this.selectFirstAvailableVariant(groupIndex + 1, totalGroups);
        if (isAvailable) {
          return true;
        }
      }
    }

    return false;
  }
}