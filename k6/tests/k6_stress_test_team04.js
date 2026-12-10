// ============================================================================
// MED-91 - Stress test (ramping VUs) - Team04
// Push past normal load to find the breakpoint, then check recovery during ramp-down.
//   k6 run --out json=k6/reports/stress_raw.json k6/tests/k6_stress_test_team04.js
//   python3 k6/utils/breakpoint_report.py k6/reports/stress_raw.json   (per-window VUs / P95 / errors)
// Needs MEDUSA_BACKEND_URL and MEDUSA_PUBLISHABLE_KEY (Codespaces secrets / __ENV).
// ============================================================================
import { htmlReport } from '../utils/k6-reporter.js';
import { flowSetup, shoppingFlow } from '../utils/shopping_flow_team04.js';

export const options = {
  stages: [
    { duration: '1m', target: 30 }, // step 1: 30 VUs
    { duration: '2m', target: 60 }, // step 2: 60 VUs
    { duration: '2m', target: 100 }, // step 3: 100 VUs (beyond expected peak)
    { duration: '1m', target: 0 }, // recovery: ramp down
  ],
  thresholds: {
    http_req_duration: ['p(95)<2000'],
    http_req_failed: ['rate<0.05'],
  },
  summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'],
};

export function setup() {
  return flowSetup();
}

export default function (data) {
  shoppingFlow(data);
}

export function handleSummary(data) {
  return {
    'k6/reports/3_stress_test_team04.html': htmlReport(data, { title: 'Stress Test (MED-91) - team04' }),
    'k6/reports/3_stress_test_team04.json': JSON.stringify(data, null, 2),
  };
}
