| Window | Max VUs | Requests | P95 (ms) | Error rate | 5xx/conn errors | Status |
|---|---|---|---|---|---|---|
| 00:00 | 13 | 20 | 12,634 | 0.0% | 0 | BREACHED |
| 00:30 | 27 | 16 | 19,181 | 0.0% | 0 | BREACHED |
| 01:00 | 36 | 18 | 47,359 | 5.6% | 1 | BREACHED |
| 01:30 | 43 | 17 | 60,002 | 23.5% | 4 | BREACHED |
| 02:00 | 51 | 25 | 60,002 | 68.0% | 17 | BREACHED |
| 02:30 | 58 | 22 | 60,002 | 59.1% | 13 | BREACHED |
| 03:00 | 68 | 29 | 60,002 | 89.7% | 26 | BREACHED |
| 03:30 | 78 | 29 | 60,002 | 100.0% | 29 | BREACHED |
| 04:00 | 88 | 39 | 60,002 | 100.0% | 39 | BREACHED |
| 04:30 | 98 | 39 | 60,021 | 100.0% | 39 | BREACHED |
| 05:00 | 100 | 47 | 60,028 | 100.0% | 47 | BREACHED |
| 05:30 | 98 | 39 | 60,028 | 100.0% | 39 | BREACHED |
| 06:00 | 53 | 15 | 60,007 | 100.0% | 15 | BREACHED |

Breakpoint: first SLA breach (P95 > 2000 ms or errors > 5%) in the window starting 00:00 at ~13 VUs.
