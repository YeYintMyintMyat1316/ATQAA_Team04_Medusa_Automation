import { readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * MED-85: Sprint 7 synthetic customers for the Playwright suite.
 *
 * Reads data/medusa_synthetic_customers_1k.csv once (module cache, shared by every test in the worker)
 * and exposes only the "clean" rows. The 5% deliberate edge cases (300-char names, negative quantities,
 * missing postal codes, injection-like strings ...) are for negative tests, not for the happy-path checkout.
 */
export interface SyntheticCustomer {
  email: string;
  firstName: string;
  lastName: string;
  address: string;
  city: string;
  postalCode: string;
  quantity: number;
  discountCode: string;
}

const CSV_PATH = path.join(__dirname, '../../data/medusa_synthetic_customers_1k.csv');
const MAX_QTY = 10;
const SAFE_TEXT = /^[\p{L}\p{N} .,'\-/]+$/u;

/** Minimal RFC 4180 parser: handles quoted fields such as "278 Jurong West Street, Singapore, SG". */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((v) => v !== '')) rows.push(row);
      row = [];
    } else field += ch;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

function isClean(r: Record<string, string>): boolean {
  const qty = Number(r.quantity);
  const texts = [r.first_name, r.last_name, r.shipping_address];
  return (
    Boolean(r.customer_email && r.postal_code?.trim()) &&
    Number.isInteger(qty) && qty >= 1 && qty <= MAX_QTY &&
    texts.every((t) => t.length <= 60 && SAFE_TEXT.test(t))
  );
}

function load(): SyntheticCustomer[] {
  const [header, ...lines] = parseCsv(readFileSync(CSV_PATH, 'utf8'));
  return lines
    .map((cells) => Object.fromEntries(header.map((h, i) => [h, cells[i] ?? ''])))
    .filter(isClean)
    .map((r) => {
      const [street, city] = r.shipping_address.split(',').map((p) => p.trim());
      return {
        email: r.customer_email,
        firstName: r.first_name,
        lastName: r.last_name,
        address: street,
        city: city || 'Ho Chi Minh',
        postalCode: r.postal_code,
        quantity: Number(r.quantity),
        discountCode: r.discount_code,
      };
    });
}

let cache: SyntheticCustomer[] | null = null;

/** All clean synthetic customers (about 950 of the 1,000 rows). */
export function syntheticCustomers(): SyntheticCustomer[] {
  return (cache ??= load());
}

/** A random clean customer from the Sprint 7 dataset. */
export function randomSyntheticCustomer(): SyntheticCustomer {
  const all = syntheticCustomers();
  return all[Math.floor(Math.random() * all.length)];
}
