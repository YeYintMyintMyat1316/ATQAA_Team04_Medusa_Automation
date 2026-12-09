// ============================================================================
// Lab 04 - Assignment B (Group 3: User Authentication & Registration, CPU-heavy)
// Logic module: register -> create customer profile -> think -> login.
// Load profile and SLA gates live in k6/tests/k6_group3_auth_team04.js.
// ============================================================================
import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { SharedArray } from 'k6/data';
import { Trend } from 'k6/metrics';
import papaparse from './papaparse.js';

// ----------------------------------------------------------------------------
// Environment (secrets only through __ENV)
// ----------------------------------------------------------------------------
const BACKEND_URL = (__ENV.MEDUSA_BACKEND_URL || 'https://atqaa-medusa-store.onrender.com').replace(/\/+$/, '');
const STORE_URL = `${BACKEND_URL}/store`;
// Medusa v2 serves customer auth at /auth/customer/emailpass (not under /store).
const AUTH_URL = `${BACKEND_URL}/auth/customer/emailpass`;
const PUBLISHABLE_KEY = __ENV.MEDUSA_PUBLISHABLE_KEY || '';

if (!PUBLISHABLE_KEY) {
  console.warn('[WARNING] MEDUSA_PUBLISHABLE_KEY is missing! POST /store/customers will fail with HTTP 400.');
}

const baseHeaders = { 'Content-Type': 'application/json' };
if (PUBLISHABLE_KEY) baseHeaders['x-publishable-api-key'] = PUBLISHABLE_KEY;

function params(name, token) {
  const headers = Object.assign({}, baseHeaders);
  if (token) headers.Authorization = `Bearer ${token}`;
  return { headers, tags: { name } };
}

// ----------------------------------------------------------------------------
// Sprint 7 synthetic customers (SharedArray: parsed once, shared by all VUs)
// ----------------------------------------------------------------------------
const customers = new SharedArray('g3_customers_1k', function () {
  const raw = open('../../data/medusa_synthetic_customers_1k.csv');
  return papaparse
    .parse(raw, { header: true, skipEmptyLines: true })
    .data.map((row) => ({
      email: row.customer_email || row.email,
      first_name: row.first_name,
      last_name: row.last_name,
    }))
    .filter((c) => c.email);
});

// Per-endpoint TTFB so the report shows which call burns the CPU
export const registerWaiting = new Trend('g3_register_waiting', true);
export const loginWaiting = new Trend('g3_login_waiting', true);
export const profileWaiting = new Trend('g3_create_customer_waiting', true);

// A unique run id keeps emails unique across repeated runs, not just within one run.
export function authSetup() {
  return { runId: Date.now().toString(36) };
}

function randomPassword() {
  // Generated at runtime: no password is ever stored in the repository.
  return `Perf-${Math.random().toString(36).slice(2, 10)}-${Date.now() % 100000}A!`;
}

function logFailure(step, res) {
  if (res.status >= 400 || res.status === 0) {
    console.warn(`[${step}] HTTP ${res.status} ${res.error || ''} ${String(res.body || '').slice(0, 160)}`);
  }
}

function jwtLooksValid(token) {
  return typeof token === 'string' && token.split('.').length === 3;
}

export function authFlow(data) {
  const customer = customers[Math.floor(Math.random() * customers.length)];
  // perf_<run>_<VU>_<ITER>_<csv email>: unique per iteration, avoids HTTP 422 duplicate errors
  const email = `perf_${data.runId}_${__VU}_${__ITER}_${customer.email}`.toLowerCase();
  const password = randomPassword();
  let registrationToken = null;

  group('01_Register customer account', () => {
    const resReg = http.post(AUTH_URL + '/register', JSON.stringify({ email, password }), params('POST /auth/customer/emailpass/register'));
    registerWaiting.add(resReg.timings.waiting);
    logFailure('register', resReg);
    check(resReg, {
      'register is 200': (r) => r.status === 200,
      'register returns token': (r) => r.status === 200 && jwtLooksValid(r.json('token')),
    });
    if (resReg.status === 200) registrationToken = resReg.json('token');

    if (registrationToken) {
      const resCustomer = http.post(
        `${STORE_URL}/customers`,
        JSON.stringify({ email, first_name: customer.first_name, last_name: customer.last_name }),
        params('POST /store/customers', registrationToken)
      );
      profileWaiting.add(resCustomer.timings.waiting);
      logFailure('create customer', resCustomer);
      check(resCustomer, {
        'POST /store/customers is 200/201': (r) => r.status === 200 || r.status === 201,
        'customer email matches': (r) => (r.status === 200 || r.status === 201) && r.json('customer.email') === email,
      });
    }
  });

  // Think time between sign-up and first login
  sleep(1);

  if (!registrationToken) return;

  group('02_Login with new credentials', () => {
    const resLogin = http.post(AUTH_URL, JSON.stringify({ email, password }), params('POST /auth/customer/emailpass'));
    loginWaiting.add(resLogin.timings.waiting);
    logFailure('login', resLogin);
    check(resLogin, {
      'login is 200': (r) => r.status === 200,
      'login returns JWT token': (r) => r.status === 200 && jwtLooksValid(r.json('token')),
    });
  });

  sleep(1);
}
