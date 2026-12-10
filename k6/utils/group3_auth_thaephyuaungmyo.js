// ============================================================================
// Lab 04 - Assignment B: Group 3 User Registration & Authentication (CPU-heavy)
// Student: Thae Phyu Aung Myo. Load profile and SLA gates: k6/tests/k6_group3_auth_thaephyuaungmyo.js
// Journey: register identity -> create customer profile -> sleep(1) -> login -> check HTTP 200 + JWT
// ============================================================================
import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { Trend } from 'k6/metrics';
import { STORE_URL, AUTH_URL, req, pickCustomer, isOk, logIfFailed } from './common_thaephyuaungmyo.js';

export const registerWaiting = new Trend('thae_g3_register_waiting', true);
export const loginWaiting = new Trend('thae_g3_login_waiting', true);

const looksLikeJwt = (t) => typeof t === 'string' && t.split('.').length === 3;

export function authSetup() {
  return { run: Date.now().toString(36) };
}

export function authJourney(data) {
  const customer = pickCustomer();
  // perf_<VU>_<ITER>_<csv email>, plus a run id, so every iteration is unique (no HTTP 422 duplicates)
  const email = `perf_${__VU}_${__ITER}_${data.run}_${customer.email}`;
  const password = `Tp-${Math.random().toString(36).slice(2, 10)}-9!`;
  let token = null;

  group('1. Register new customer', () => {
    const reg = logIfFailed(http.post(`${AUTH_URL}/register`, JSON.stringify({ email, password }), req('POST /auth/customer/emailpass/register')));
    registerWaiting.add(reg.timings.waiting);
    check(reg, { 'register 200': (r) => r.status === 200, 'register token': (r) => r.status === 200 && looksLikeJwt(r.json('token')) });
    if (reg.status !== 200) return;
    token = reg.json('token');

    const profile = logIfFailed(
      http.post(`${STORE_URL}/customers`, JSON.stringify({ email, first_name: customer.first_name, last_name: customer.last_name }), req('POST /store/customers', token))
    );
    check(profile, { 'customer profile created': isOk });
  });
  if (!token) return sleep(1);

  sleep(1); // think time between sign-up and login

  group('2. Login with new credentials', () => {
    const login = logIfFailed(http.post(AUTH_URL, JSON.stringify({ email, password }), req('POST /auth/customer/emailpass')));
    loginWaiting.add(login.timings.waiting);
    check(login, { 'login 200': (r) => r.status === 200, 'login returns JWT': (r) => r.status === 200 && looksLikeJwt(r.json('token')) });
  });
  sleep(1);
}
