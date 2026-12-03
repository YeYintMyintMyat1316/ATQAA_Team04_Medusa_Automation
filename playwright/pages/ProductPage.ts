import { Locator, Page, Request, expect } from '@playwright/test';
import { BasePage } from './BasePage';
import { HeaderComponent } from './components/HeaderComponent';

export class ProductPage extends BasePage {
  readonly header: HeaderComponent;
  readonly productContainer: Locator;
  readonly productTitle: Locator;
  readonly priceTag: Locator;
  /** The purchase CTA, whatever its current label ("Add to cart" / "Out of stock" / "Select variant"). */
  readonly purchaseButton: Locator;
  readonly addToCartButton: Locator;
  readonly outOfStockButton: Locator;
  readonly selectVariantPrompt: Locator;

  /** In-flight React Server Component requests (the PDP syncs ?v_id=<variant> into the URL). */
  private readonly pendingRscRequests = new Set<Request>();
  /** Variant ID of the most recent URL-sync request, i.e. the variant the UI is switching to. */
  private lastRequestedVariantId: string | null = null;

  constructor(page: Page) {
    super(page);
    this.header = new HeaderComponent(page);
    this.productContainer = page.getByTestId('product-container');
    this.productTitle = this.productContainer.getByRole('heading', { level: 2 });
    this.priceTag = page.getByTestId('product-price');
    this.purchaseButton = page.getByTestId('add-product-button');
    this.addToCartButton = page.getByRole('button', { name: /add to cart/i });
    this.outOfStockButton = page.getByRole('button', { name: /out of stock/i });
    this.selectVariantPrompt = page.getByRole('button', { name: /select variant/i });

    const isRsc = (request: Request) => request.url().includes('_rsc=');
    page.on('request', (request) => {
      if (!isRsc(request)) return;
      this.pendingRscRequests.add(request);
      const variantId = new URL(request.url()).searchParams.get('v_id');
      if (variantId) this.lastRequestedVariantId = variantId;
    });
    page.on('requestfinished', (request) => this.pendingRscRequests.delete(request));
    page.on('requestfailed', (request) => this.pendingRscRequests.delete(request));
  }

  /** Product card on the /vn/store catalog. */
  storeProductLink(productName: string): Locator {
    return this.page.getByRole('link', { name: new RegExp(productName, 'i') }).first();
  }

  sizeOption(size: string): Locator {
    return this.page.getByRole('button', { name: size, exact: true });
  }

  colorOption(color: string): Locator {
    return this.page.getByRole('button', { name: color, exact: true });
  }

  /**
   * Opens /vn/store first (initialises the /vn region cookie and wakes the Render backend),
   * then clicks the product card.
   */
  async openProductFromStore(productName: string): Promise<void> {
    await this.navigateTo('/vn/store');
    await this.clickElement(this.storeProductLink(productName));
    await this.page.waitForURL(/\/products\//);
    await this.productTitle.waitFor();
  }

  async selectSize(size: string): Promise<void> {
    await this.selectOption(this.sizeOption(size));
  }

  async selectColor(color: string): Promise<void> {
    await this.selectOption(this.colorOption(color));
  }

  /**
   * Clicks an option (buttons render disabled until product data loads; click() auto-waits)
   * and waits for the URL-sync request it triggers, awaited as an event — max 5s if none comes.
   */
  private async selectOption(option: Locator): Promise<void> {
    const urlSync = this.page
      .waitForRequest((request) => request.url().includes('_rsc='), { timeout: 5_000 })
      .catch(() => null);
    await this.clickElement(option);
    const request = await urlSync;
    if (request) await request.response().catch(() => null);
  }

  /**
   * If "Add to cart" is clicked while the ?v_id URL update is still in flight, the storefront
   * silently drops the add. Wait until the address bar shows the last requested variant.
   */
  async waitForVariantSelectionToSettle(): Promise<void> {
    while (this.pendingRscRequests.size > 0) {
      await Promise.all([...this.pendingRscRequests].map((request) => request.response().catch(() => null)));
      this.pendingRscRequests.clear();
    }
    const variantId = this.lastRequestedVariantId;
    if (variantId) {
      await this.page.waitForURL((url) => url.searchParams.get('v_id') === variantId, { timeout: 30_000 });
    }
  }

  /**
   * Verifies the selected variant is purchasable ("Add to cart", not "Out of stock"),
   * clicks once and waits for the add-to-cart Server Action (POST) to complete.
   * Waiting for the response replaces a blind second click, which could add the item twice.
   */
  async addToCart(): Promise<void> {
    await this.waitForVariantSelectionToSettle();
    await expect(this.addToCartButton, 'selected variant must be in stock').toBeEnabled();
    await Promise.all([
      this.page.waitForResponse(
        (resp) => resp.request().method() === 'POST' && resp.url().includes('/products/'),
        { timeout: 45_000 },
      ),
      this.clickElement(this.addToCartButton),
    ]);
  }

  /**
   * Negative guard: the purchase CTA must not allow adding the current selection —
   * it reads "Out of stock" / "Select variant" and is disabled.
   */
  async expectVariantUnavailable(): Promise<void> {
    await this.waitForVariantSelectionToSettle();
    await expect(this.purchaseButton).toHaveText(/out of stock|select variant/i);
    await expect(this.purchaseButton).toBeDisabled();
    await expect(this.addToCartButton).toHaveCount(0);
  }
}
