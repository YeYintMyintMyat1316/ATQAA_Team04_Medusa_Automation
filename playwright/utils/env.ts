import { existsSync } from 'node:fs';

// Central place for URLs and credentials. Override with environment variables if needed.
// Optional local secrets (admin credentials) — .env is git-ignored. See README.md.
if (existsSync('.env')) process.loadEnvFile('.env');

/** Medusa Storefront (Vercel) — specs navigate to region paths such as /vn/store. */
export const STOREFRONT_URL = process.env.STOREFRONT_URL ?? 'https://atqaa-medusa-storefront.vercel.app';
/** Medusa Admin Dashboard (Render Cloud). */
export const ADMIN_URL = process.env.ADMIN_URL ?? 'https://atqaa-medusa-store.onrender.com/app/';
/** Admin credentials come only from the environment (.env locally, GitHub secrets in CI). */
export const ADMIN_EMAIL = process.env.MEDUSA_ADMIN_EMAIL ?? '';
export const ADMIN_PASSWORD = process.env.MEDUSA_ADMIN_PASSWORD ?? '';

export const adminCredentialsConfigured = (): boolean => Boolean(ADMIN_EMAIL && ADMIN_PASSWORD);
