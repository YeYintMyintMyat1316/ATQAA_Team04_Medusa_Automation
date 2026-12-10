// ============================================================================
// MED-92 - Soak test (constant low load, 20 min) - Team04
// A small, steady load held long enough to reveal slow degradation: rising latency,
// memory growth on the 512 MB Render instance, or DB connection exhaustion.
//   k6 run --out json=k6/reports/soak_raw.json k6/tests/k6_soak_test_team04.js
//   python3 k6/utils/breakpoint_report.py k6/reports/soak_raw.json --window 120
// SOAK_DURATION / SOAK_VUS can be overridden with -e (default 20m, 5 VUs: safe for the free tier).
// Needs MEDUSA_BACKEND_URL and MEDUSA_PUBLISHABLE_KEY (Codespaces secrets / __ENV).
// ============================================================================
import { htmlReport } from '../utils/k6-reporter.js';
import { flowSetup, shoppingFlow } from '../utils/shopping_flow_team04.js';

const VUS = parseInt(__ENV.SOAK_VUS || '5', 10);
const DURATION = __ENV.SOAK_DURATION || '20m';

export const options = {
  scenarios: {
    soak: { executor: 'constant-vus', vus: VUS, duration: DURATION },
  },
  thresholds: {
    http_req_duration: ['p(95)<2000'],
    http_req_failed: ['rate<0.01'],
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
    'k6/reports/8_soak_test_team04.html': htmlReport(data, { title: `Soak Test (MED-92) - ${VUS} VUs x ${DURATION} - team04` }),
    'k6/reports/8_soak_test_team04.json': JSON.stringify(data, null, 2),
  };
}
