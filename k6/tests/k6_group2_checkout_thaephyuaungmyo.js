// Lab 04 - Assignment A: Group 2 Cart & Checkout - Thae Phyu Aung Myo
// Run from the repository root:  k6 run k6/tests/k6_group2_checkout_thaephyuaungmyo.js
import { htmlReport } from '../utils/k6-reporter.js';
import { checkoutSetup, checkoutJourney } from '../utils/group2_checkout_thaephyuaungmyo.js';

export const options = {
  stages: [
    { duration: '30s', target: 15 }, // ramp-up
    { duration: '1m30s', target: 15 }, // sustain 15 VUs (safe for free-tier write locks)
    { duration: '30s', target: 0 }, // ramp-down
  ],
  thresholds: {
    http_req_duration: ['p(95)<2000'],
    http_req_failed: ['rate<0.02'],
  },
  summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'],
};

export const setup = checkoutSetup;
export default function (data) {
  checkoutJourney(data);
}

export function handleSummary(data) {
  return {
    'k6/reports/6_group2_checkout_thaephyuaungmyo.html': htmlReport(data, { title: 'Group 2 Checkout - Thae Phyu Aung Myo' }),
    'k6/reports/6_group2_checkout_thaephyuaungmyo.json': JSON.stringify(data, null, 2),
  };
}
