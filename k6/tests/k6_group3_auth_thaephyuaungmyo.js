// Lab 04 - Assignment B: Group 3 Authentication - Thae Phyu Aung Myo
// Run from the repository root:  k6 run k6/tests/k6_group3_auth_thaephyuaungmyo.js
import { htmlReport } from '../utils/k6-reporter.js';
import { authSetup, authJourney } from '../utils/group3_auth_thaephyuaungmyo.js';

export const options = {
  stages: [
    { duration: '30s', target: 10 }, // ramp-up (password hashing is CPU-heavy on 0.1 vCPU)
    { duration: '1m30s', target: 10 }, // sustain 10 VUs
    { duration: '30s', target: 0 }, // ramp-down
  ],
  thresholds: {
    http_req_duration: ['p(95)<2500'],
    http_req_failed: ['rate<0.05'],
  },
  summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'],
};

export const setup = authSetup;
export default function (data) {
  authJourney(data);
}

export function handleSummary(data) {
  return {
    'k6/reports/7_group3_auth_thaephyuaungmyo.html': htmlReport(data, { title: 'Group 3 Authentication - Thae Phyu Aung Myo' }),
    'k6/reports/7_group3_auth_thaephyuaungmyo.json': JSON.stringify(data, null, 2),
  };
}
