import { Locator, Page } from '@playwright/test';

/**
 * Child component: the generic Medusa v2 Admin list widget (search box + data table + empty state).
 *
 * The same widget is rendered on /app/products and /app/inventory, so it lives in components/
 * and is composed by AdminProductPage_yeyintmyintmyat (this.productTable / this.inventoryTable)
 * instead of duplicating the search/row/empty-state locators on every Admin list page.
 *
 * ZERO expect() calls — synchronization only via waitFor() / waitForURL().
 */
export class AdminDataTableComponent_yeyintmyintmyat {
  readonly page: Page;
  readonly root: Locator;
  readonly searchInput: Locator;
  readonly table: Locator;
  readonly headerCells: Locator;
  readonly rows: Locator;
  readonly emptyState: Locator;

  /**
   * @param page  Current page
   * @param root  Optional parent scope (defaults to the main content area, which excludes the sidebar)
   */
  constructor(page: Page, root?: Locator) {
    this.page = page;
    this.root = root ?? page.locator('main').first();

    this.searchInput = this.root
      .getByRole('searchbox')
      .or(this.root.getByPlaceholder(/search/i))
      .first();
    this.table = this.root.getByRole('table').first();
    this.headerCells = this.table.locator('thead th');
    this.rows = this.table.locator('tbody tr');
    // Medusa UI "No results" / "No records" empty state rendered instead of rows
    this.emptyState = this.root
      .getByText(/no results|no records|try changing the filters or search query/i)
      .first();
  }

  /** Wait until the table has rendered at least one data row. */
  async waitForRows(timeout = 20_000): Promise<void> {
    await this.rows.first().waitFor({ state: 'visible', timeout });
  }

  /**
   * Type a keyword into the table search box. Medusa debounces the input and syncs it to `?q=`,
   * so we wait for the URL to carry the query before returning.
   */
  async search(keyword: string): Promise<void> {
    await this.searchInput.waitFor({ state: 'visible', timeout: 20_000 });
    await this.searchInput.fill(keyword);
    await this.page
      .waitForURL((url) => url.searchParams.get('q') === keyword, { timeout: 10_000 })
      .catch(() => {
        // Some list pages search without touching the URL — the row/empty-state waits below cover it
      });
  }

  /** Locator of the row whose cells contain the exact given text (e.g. product title or SKU). */
  getRowByText(text: string): Locator {
    return this.rows.filter({ has: this.page.getByText(text, { exact: true }) }).first();
  }

  /** Wait for a specific row to appear (after a search) and return it. */
  async waitForRow(text: string, timeout = 20_000): Promise<Locator> {
    const row = this.getRowByText(text);
    await row.waitFor({ state: 'visible', timeout });
    return row;
  }

  /** Wait for the empty-state message (no rows matched). */
  async waitForEmptyState(timeout = 20_000): Promise<void> {
    await this.emptyState.waitFor({ state: 'visible', timeout });
  }

  /**
   * Return the cell in `row` that sits under the column header matching `headerName`.
   * Column order is resolved at runtime so the locator survives column re-ordering.
   */
  async getCellByColumn(row: Locator, headerName: RegExp): Promise<Locator> {
    await this.headerCells.first().waitFor({ state: 'visible', timeout: 20_000 });
    const headers = (await this.headerCells.allInnerTexts()).map((h) => h.trim());
    const index = headers.findIndex((h) => headerName.test(h));
    if (index < 0) {
      throw new Error(`Column ${headerName} not found. Available headers: ${headers.join(' | ')}`);
    }
    return row.locator('td').nth(index);
  }
}
