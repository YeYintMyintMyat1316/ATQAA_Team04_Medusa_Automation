// Lab 04 - Test 4: Hybrid API + GUI on the free tier (Thae Phyu Aung Myo)
// 8 API VUs load the backend while 1 Chromium VU measures real frontend Web Vitals.
// Run:  k6 run k6/tests/4_k6_hybrid_freetier_test.js
// (local Mac: K6_BROWSER_EXECUTABLE_PATH can point to Playwright's Chromium)
import { htmlReport } from '../utils/k6-reporter.js';
import { resolveCatalog } from '../utils/common_thaephyuaungmyo.js';
export { apiShoppingFlow, frontendBrowserFlow } from '../utils/hybrid_flows.js';

export const options = {
  scenarios: {
    api_load: { executor: 'constant-vus', vus: 8, duration: '2m', exec: 'apiShoppingFlow' },
    browser_ux: {
      executor: 'constant-vus',
      vus: 1,
      duration: '2m',
      exec: 'frontendBrowserFlow',
      options: { browser: { type: 'chromium' } },
    },
  },
  thresholds: {
    'http_req_duration{scenario:api_load}': ['p(95)<1500'],
    browser_web_vital_lcp: ['p(95)<4000'],
    browser_web_vital_fcp: ['p(95)<3000'],
  },
  summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'],
};

export const setup = resolveCatalog;

export function handleSummary(data) {
  return {
    'k6/reports/4_hybrid_freetier_report.html': htmlReport(data, { title: 'Hybrid API + GUI (free tier) - Team04' }),
    'k6/reports/4_hybrid_freetier_report.json': JSON.stringify(data, null, 2),
  };
}
