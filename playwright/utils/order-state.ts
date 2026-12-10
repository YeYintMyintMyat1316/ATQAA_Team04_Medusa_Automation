import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

/** Order placed by TC07, handed to TC11 (playwright/.auth/ is git-ignored). */
export interface PlacedOrder {
  orderId: string;
  displayId: string;
  email: string;
  product: string;
  quantity: number;
}

// One file per browser, so the Chromium and Firefox runs never overwrite each other.
const orderFile = (browser: string): string => path.join(__dirname, '../.auth', `last-order-${browser}.json`);

export function savePlacedOrder(browser: string, order: PlacedOrder): void {
  const file = orderFile(browser);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(order, null, 2));
}

export function loadPlacedOrder(browser: string): PlacedOrder | null {
  const file = orderFile(browser);
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as PlacedOrder) : null;
}
