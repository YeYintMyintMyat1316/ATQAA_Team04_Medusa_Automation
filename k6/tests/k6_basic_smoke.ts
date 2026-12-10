import http from 'k6/http';
import { check, sleep } from 'k6';

// Medusa v2 Store API rejects requests without a publishable key (HTTP 400).
// Same key as `publishableKey` in postman/environments/Team04_Postman_Environment.json;
// override with: k6 run -e PUBLISHABLE_KEY=pk_... k6/tests/k6-basic-smoke.ts
const PUBLISHABLE_KEY =
  __ENV.MEDUSA_PUBLISHABLE_KEY || __ENV.PUBLISHABLE_KEY || 'pk_c6c27bfcd5b891a5cc2f4aec1e85a48a414a1368f4acec3ff7ee4b60dbd1910a';
const params = { headers: { 'x-publishable-api-key': PUBLISHABLE_KEY } };

// 1. SIMPLE CONFIGURATION: 5 virtual users for 20 seconds
export const options = {
  vus: 5,
  duration: '20s',
  thresholds: {
    // 95% of requests under 800 ms locally; CI sets SMOKE_P95_MS (GitHub runners -> free Render tier is slower)
    http_req_duration: [`p(95)<${__ENV.SMOKE_P95_MS || 800}`],
    http_req_failed: ['rate<0.02'], // Errors must stay below 2%
  },
};

// 2. DEFAULT FUNCTION: Run by each VU in a continuous loop
export default function () {
  // Smoke = "is the Store API up and answering?". Request only the fields we need:
  // the full product list (variants + calculated prices, ~44 KB) takes 0.6–4 s on the
  // free-tier Render backend even when warm, while this lean query answers in ~0.2 s.
  const res = http.get(
    `${(__ENV.MEDUSA_BACKEND_URL || 'https://atqaa-medusa-store.onrender.com').replace(/\/+$/, '')}/store/products?limit=5&fields=id,title,handle`,
    params,
  );
  // Verify HTTP status is 200
  check(res, {
    'status is 200': (r) => r.status === 200,
    'returns products': (r) => (r.json('products') as unknown[]).length > 0,
  });
  // 1-second think-time to simulate human behavior
  sleep(1);
}
