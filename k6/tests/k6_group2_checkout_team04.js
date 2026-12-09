// ============================================================================
// Lab 04 - Assignment A: Group 2 Cart & Checkout (write-heavy) - Team04
// Run from the repository root:
//   k6 run k6/tests/k6_group2_checkout_team04.js
// Needs MEDUSA_BACKEND_URL and MEDUSA_PUBLISHABLE_KEY in the environment (Codespaces secrets).
// ============================================================================
import { htmlReport } from '../utils/k6-reporter.js';
import { checkoutFlow, checkoutSetup } from '../utils/group2_checkout_team04.js';

export const options = {
  stages: [
    { duration: '30s', target: 15 }, // ramp-up to 15 VUs
    { duration: '1m30s', target: 15 }, // sustain 15 VUs (safe for Render Free Tier write locks)
    { duration: '30s', target: 0 }, // ramp-down
  ],
  thresholds: {
    http_req_duration: ['p(95)<2000'],
    http_req_failed: ['rate<0.02'],
  },
  // Show P(95) and P(99) in the summary as well as the defaults
  summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'],
};

export function setup() {
  return checkoutSetup();
}

export default function (data) {
  checkoutFlow(data);
}

export function handleSummary(data) {
  return {
    'k6/reports/6_group2_checkout_team04.html': htmlReport(data, { title: 'Group 2 Checkout - team04' }),
    'k6/reports/6_group2_checkout_team04.json': JSON.stringify(data, null, 2),
  };
}
