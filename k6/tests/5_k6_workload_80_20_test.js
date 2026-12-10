// Lab 04 - Test 5: 80/20 realistic workload (Thae Phyu Aung Myo)
// 16 window shoppers (80 %, read-heavy) + 4 active buyers (20 %, write-heavy), run together.
// Run:  k6 run k6/tests/5_k6_workload_80_20_test.js
import { htmlReport } from '../utils/k6-reporter.js';
import { resolveCatalog } from '../utils/common_thaephyuaungmyo.js';
export { browseAndSearchFlow, activeBuyerFlow } from '../utils/workload_flows.js';

export const options = {
  scenarios: {
    window_shoppers: { executor: 'constant-vus', vus: 16, duration: '3m', exec: 'browseAndSearchFlow' },
    active_buyers: { executor: 'constant-vus', vus: 4, duration: '3m', exec: 'activeBuyerFlow' },
  },
  thresholds: {
    http_req_duration: ['p(95)<1500'],
    http_req_failed: ['rate<0.05'],
    // Per-persona rows, so the report compares read vs. write traffic
    'http_req_duration{scenario:window_shoppers}': ['p(95)<1500'],
    'http_req_duration{scenario:active_buyers}': ['p(95)<1500'],
    'http_req_failed{scenario:window_shoppers}': ['rate<0.05'],
    'http_req_failed{scenario:active_buyers}': ['rate<0.05'],
  },
  summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'],
};

export const setup = resolveCatalog;

export function handleSummary(data) {
  return {
    'k6/reports/5_workload_80_20_report.html': htmlReport(data, { title: '80/20 Workload Model - Team04' }),
    'k6/reports/5_workload_80_20_report.json': JSON.stringify(data, null, 2),
  };
}
