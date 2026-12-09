// ============================================================================
// Lab 04 - Assignment B: Group 3 Authentication (CPU-heavy) - Team04
// Run from the repository root:
//   k6 run k6/tests/k6_group3_auth_team04.js
// Needs MEDUSA_BACKEND_URL and MEDUSA_PUBLISHABLE_KEY in the environment (Codespaces secrets).
// ============================================================================
import { htmlReport } from '../utils/k6-reporter.js';
import { authFlow, authSetup } from '../utils/group3_auth_team04.js';

export const options = {
  stages: [
    { duration: '30s', target: 10 }, // ramp-up to 10 VUs
    { duration: '1m30s', target: 10 }, // sustain 10 VUs (scrypt hashing on 0.1 vCPU)
    { duration: '30s', target: 0 }, // ramp-down
  ],
  thresholds: {
    http_req_duration: ['p(95)<2500'],
    http_req_failed: ['rate<0.05'],
  },
  summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'],
};

export function setup() {
  return authSetup();
}

export default function (data) {
  authFlow(data);
}

export function handleSummary(data) {
  return {
    'k6/reports/7_group3_auth_team04.html': htmlReport(data, { title: 'Group 3 Auth - team04' }),
    'k6/reports/7_group3_auth_team04.json': JSON.stringify(data, null, 2),
  };
}
