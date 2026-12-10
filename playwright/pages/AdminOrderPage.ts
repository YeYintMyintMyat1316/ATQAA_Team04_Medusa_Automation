import { Page, Locator } from '@playwright/test';
import { AdminBasePage } from './AdminBasePage';
import { SERVER_TIMEOUT } from '../fixtures/timeouts';

export type OrderPaymentStatus = 'Awaiting' | 'Authorized' | 'Captured' | 'Canceled';
export type OrderFulfillmentStatus =
  | 'Not fulfilled'
  | 'Partially fulfilled'
  | 'Fulfilled'
  | 'Shipped'
  | 'Delivered'
  | 'Canceled';

export class AdminOrderPage extends AdminBasePage{
  // --- Locators Order list page (/app/orders) ---
  readonly searchInput: Locator;
  readonly orderRows: Locator;

  // --- Locators Order details page (/app/orders/:id) ---
  readonly orderHeading: Locator;
  readonly headerActionsButton: Locator;
  readonly cancelOrderMenuItem: Locator;
  readonly summarySectionHeading: Locator;
  readonly paymentSectionHeading: Locator;

  // --- Payment Card ---
  readonly capturePaymentButton: Locator;

  // --- Unfilled Cards & Packaging Forms (Create Fulfillment) ---
  readonly fulfillItemsButton: Locator;
  readonly locationSelect: Locator;
  readonly createFulfillmentButton: Locator;

  // --- Fulfillment & Delivery Card (Shipment / Delivery) ---
  readonly markAsShippedButton: Locator;
  readonly trackingNumberInput: Locator;
  readonly saveButton: Locator;
  readonly markAsDeliveredButton: Locator;

  // --- General confirmation dialog (Modal Confirm / Continue) ---
  readonly confirmDialogButton: Locator;

  constructor(page: Page) {
    super(page); // Gọi constructor của AdminBasePage (tự động có this.page, this.baseUrl, this.sidebar)
   
    // 1. Order list
    this.searchInput = page.getByPlaceholder(/search/i).first();
    this.orderRows = page.locator('table tbody tr');

    // 2. Order details header & sections
    this.orderHeading = page.locator('h1').first();
    this.headerActionsButton = this.getCardMenuButton(this.orderHeading);
    this.cancelOrderMenuItem = page.getByRole('menuitem', { name: /^cancel$/i }).first();
    this.summarySectionHeading = page.getByText(/summary/i).first();
    this.paymentSectionHeading = page.getByText(/payment/i).first();

    // 3. Payment
    this.capturePaymentButton = page.getByRole('button', { name: /capture payment/i }).first();

    // 4. Fulfillment
    this.fulfillItemsButton = page.getByRole('button', { name: /fulfill items/i }).first();
    this.locationSelect = page.getByRole('combobox').first();
    this.createFulfillmentButton = page.getByRole('button', { name: /create fulfillment/i }).first();

    // 5. Shipment & Delivery (Thêm .first() để chống strict mode violation)
    this.markAsShippedButton = page.getByRole('button', { name: /mark as shipped/i }).first();
    this.trackingNumberInput = page
      .getByLabel(/tracking number/i)
      .or(page.getByPlaceholder(/tracking/i))
      .first();
    this.saveButton = page.getByRole('button', { name: /^save$/i }).first();
    this.markAsDeliveredButton = page.getByRole('button', { name: /mark as delivered/i }).first();

    // 6. Confirmation dialog
    this.confirmDialogButton = page.getByRole('button', { name: /^(confirm|continue)$/i }).first();
  }

  // =========================================================================
  // NAVIGATION METHODS (Điều hướng)
  // =========================================================================

  async gotoOrdersList(): Promise<void> {
    await this.page.goto(`${this.baseUrl}/app/orders`, { waitUntil: 'domcontentloaded' });
    await this.orderRows.first().waitFor({ state: 'visible', timeout: SERVER_TIMEOUT });
  }

  async gotoOrderDetail(orderId: string): Promise<void> {
    await this.page.goto(`${this.baseUrl}/app/orders/${orderId}`, { waitUntil: 'domcontentloaded' });
    await this.orderHeading.waitFor({ state: 'visible', timeout: SERVER_TIMEOUT });
  }

  // =========================================================================
  // QUERY / LOCATOR GETTERS (Cung cấp phần tử cho file Test tự Assert)
  // =========================================================================

  getCustomerEmailLocator(email: string): Locator {
    return this.page.getByText(email).first();
  }

  getPaymentStatusLocator(status: OrderPaymentStatus): Locator {
    return this.page.getByText(status, { exact: true }).first();
  }

  getFulfillmentStatusLocator(status: OrderFulfillmentStatus): Locator {
    return this.page.getByText(status, { exact: true }).first();
  }

  getFulfillmentCardHeading(index = 1): Locator {
    return this.page.getByText(new RegExp(`fulfillment #${index}`, 'i')).first();
  }

  getTrackingNumberLocator(trackingNumber: string): Locator {
    return this.page.getByText(trackingNumber).first();
  }

  // =========================================================================
  // ACTION METHODS (Chỉ thực hiện thao tác UI, không chứa Assert)
  // =========================================================================

  async searchAndOpenOrder(keyword: string): Promise<void> {
    if (!/\/app\/orders\/?(\?.*)?$/.test(this.page.url())) {
      await this.gotoOrdersList();
    }
    
    await this.searchInput.fill(keyword);
    await this.searchInput.press('Enter');

    const targetRow = this.orderRows.filter({ hasText: keyword }).first();
    await targetRow.waitFor({ state: 'visible', timeout: SERVER_TIMEOUT });
    await targetRow.click();
    await this.orderHeading.waitFor({ state: 'visible', timeout: SERVER_TIMEOUT });
  }

  async capturePayment(): Promise<void> {
    await this.capturePaymentButton.waitFor({ state: 'visible', timeout: SERVER_TIMEOUT });
    await this.capturePaymentButton.click();

    if (await this.confirmDialogButton.isVisible({ timeout: 3000 }).catch(() => false)) {
      await this.confirmDialogButton.click();
    }
  }

  /**
   * Internal Helper: Open the menu (...) of a tab by title and select the corresponding menu item
   */
  private async selectCardMenuAction(cardHeadingPattern: RegExp, menuItemPattern: RegExp): Promise<void> {
    const heading = this.page.getByRole('heading', { name: cardHeadingPattern }).first();
    await this.getCardMenuButton(heading).click();

    const menuItem = this.page.getByRole('menuitem', { name: menuItemPattern }).first();
    await menuItem.waitFor({ state: 'visible', timeout: SERVER_TIMEOUT });
    await menuItem.click();
  }

  /**
   * Create a packing slip for warehouse delivery (Create Fulfillment)
   */
  async createFulfillment(quantity?: number): Promise<void> {
    // 1. Mở menu "..." trên Card "Unfulfilled Items" và chọn "Fulfill items"
    if (await this.fulfillItemsButton.isVisible({ timeout: 3000 }).catch(() => false)) {
      await this.fulfillItemsButton.click();
    } else {
      await this.selectCardMenuAction(/^unfulfilled items$/i, /^fulfill items$/i);
    }

    const dialog = this.page.getByRole('dialog');
    await dialog.waitFor({ state: 'visible', timeout: SERVER_TIMEOUT });

    // 2. Chỉ chọn Location nếu ô Location đang ở trạng thái trống ("Select location")
    // (Tránh click lại khi đã có sẵn kho hàng để không làm reset form Shipping method)
    const isLocationUnselected = await dialog
      .getByPlaceholder(/select location/i)
      .isVisible({ timeout: 1000 })
      .catch(() => false);

    if (isLocationUnselected) {
      const locationCombobox = dialog.getByRole('combobox').first();
      await locationCombobox.click();
      const firstLocation = this.page.getByRole('option').first();
      await firstLocation.waitFor({ state: 'visible', timeout: 5000 });
      await firstLocation.click();
    }

    // 3. Định vị chính xác combobox thuộc vùng "Shipping method" và chọn gói vận chuyển đầu tiên
    const shippingCombobox = dialog
      .getByRole('combobox')
      .filter({ hasNotText: /^$/ }) // Loại bỏ input Location rỗng
      .first();

    await shippingCombobox.waitFor({ state: 'visible', timeout: 5000 });
    await shippingCombobox.click();

    const firstShippingOption = this.page.getByRole('option').first();
    await firstShippingOption.waitFor({ state: 'visible', timeout: 5000 });
    await firstShippingOption.click();

    // 4. Điền số lượng cụ thể nếu đóng gói một phần (dùng cho TC-AD-03)
    if (quantity !== undefined) {
      const qtyInput = dialog.getByRole('spinbutton').first();
      await qtyInput.waitFor({ state: 'visible', timeout: 5000 });
      await qtyInput.fill(String(quantity));
    }

    // 5. Nhấn nút "Create Fulfillment" và đợi modal đóng hoàn toàn
    await dialog.getByRole('button', { name: /^create fulfillment$/i }).click();
    await dialog.waitFor({ state: 'hidden', timeout: SERVER_TIMEOUT });
  }

  /**
   * Đánh dấu vận đơn đã bàn giao cho đơn vị vận chuyển kèm mã Tracking (Mark as Shipped).
   *
   * @param {string} trackingNumber Mã vận đơn cần nhập.
   * @returns {Promise<void>}
   */
  async markAsShipped(trackingNumber: string): Promise<void> {
    if (await this.markAsShippedButton.isVisible({ timeout: 3000 }).catch(() => false)) {
      await this.markAsShippedButton.click();
    } else {
      await this.selectCardMenuAction(/^fulfillment/i, /^mark as shipped$/i);
    }

    const dialog = this.page.getByRole('dialog');
    await dialog.waitFor({ state: 'visible', timeout: SERVER_TIMEOUT });

    // 1. Bấm trực tiếp nút "Add tracking number" (tận dụng cơ chế tự động chờ ổn định của Playwright)
    const addTrackingButton = dialog.getByRole('button', { name: /add tracking number/i });
    await addTrackingButton.click();

    // 2. Đợi ô nhập mã vận đơn hiện ra và điền giá trị
    const trackingInput = dialog.getByRole('textbox').first();
    await trackingInput.waitFor({ state: 'visible', timeout: SERVER_TIMEOUT });
    await trackingInput.fill(trackingNumber);

    // 3. Nhấn Save và đợi hộp thoại đóng hoàn toàn
    await dialog.getByRole('button', { name: /^save$/i }).click();
    await dialog.waitFor({ state: 'hidden', timeout: SERVER_TIMEOUT });
  }

  /**
   * Confirm successful delivery to the customer (Mark as Delivered)
   */
  async markAsDelivered(): Promise<void> {
    if (await this.markAsDeliveredButton.isVisible({ timeout: 3000 }).catch(() => false)) {
      await this.markAsDeliveredButton.click();
    } else {
      await this.selectCardMenuAction(/^fulfillment/i, /mark as delivered/i);
    }

    if (await this.confirmDialogButton.isVisible({ timeout: 3000 }).catch(() => false)) {
      await this.confirmDialogButton.click();
    }
  }

  async cancelOrder(): Promise<void> {
    await this.headerActionsButton.waitFor({ state: 'visible', timeout: SERVER_TIMEOUT });
    await this.headerActionsButton.click();

    await this.cancelOrderMenuItem.waitFor({ state: 'visible', timeout: SERVER_TIMEOUT });
    await this.cancelOrderMenuItem.click();

    if (await this.confirmDialogButton.isVisible({ timeout: 3000 }).catch(() => false)) {
      await this.confirmDialogButton.click();
    }
  }
}