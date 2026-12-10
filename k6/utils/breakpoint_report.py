"""Time-window analysis of a k6 `--out json` file (MED-91 breakpoint, MED-92 degradation).

For each window it prints: active VUs, requests, P95 http_req_duration, error rate and 5xx count.
The stress-test breakpoint is the first window where P95 > SLA or the error rate > 5 %.

Usage:
    python3 k6/utils/breakpoint_report.py k6/reports/stress_raw.json [--window 30] [--sla 2000]
    python3 k6/utils/breakpoint_report.py k6/reports/soak_raw.json --window 120 --md out.md
"""
import argparse
import json
from collections import defaultdict
from datetime import datetime


def ts(s: str) -> float:
    # 2026-12-10T09:10:11.123456+07:00 -> epoch seconds (trim nanoseconds for fromisoformat)
    head, _, tz = s.partition("+") if "+" in s[19:] else (s, "", "")
    if "." in head:
        base, frac = head.split(".")
        head = f"{base}.{frac[:6]}"
    return datetime.fromisoformat(head + ("+" + tz if tz else "")).timestamp()


def p95(values):
    if not values:
        return 0.0
    v = sorted(values)
    return v[min(len(v) - 1, int(round(0.95 * (len(v) - 1))))]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("raw")
    ap.add_argument("--window", type=int, default=30, help="window size in seconds")
    ap.add_argument("--sla", type=float, default=2000)
    ap.add_argument("--md", help="also write the table as Markdown to this file")
    a = ap.parse_args()

    dur = defaultdict(list)
    failed = defaultdict(lambda: [0, 0])
    s5xx = defaultdict(int)
    vus = defaultdict(int)
    start = None
    with open(a.raw, encoding="utf-8") as f:
        for line in f:
            o = json.loads(line)
            if o.get("type") != "Point":
                continue
            d = o["data"]
            t = ts(d["time"])
            start = t if start is None else min(start, t)
            o["_t"] = t
            m = o["metric"]
            if m == "vus":
                vus[int(t)] = max(vus[int(t)], int(d["value"]))
            elif m in ("http_req_duration", "http_req_failed"):
                tags = d.get("tags", {})
                if tags.get("group", "").startswith("::setup") or tags.get("scenario") == "setup":
                    continue  # one-time setup() calls are not part of the load
                key = t
                if m == "http_req_duration":
                    dur[key].append(d["value"])
                    status = int(tags.get("status", "0") or 0)
                    if status == 0 or status >= 500:
                        s5xx[key] += 1
                else:
                    failed[key][0] += int(d["value"])
                    failed[key][1] += 1

    def bucket(t):
        return int((t - start) // a.window)

    W = defaultdict(lambda: {"d": [], "f": 0, "n": 0, "x": 0, "v": 0})
    for t, vals in dur.items():
        W[bucket(t)]["d"].extend(vals)
    for t, (f, n) in failed.items():
        W[bucket(t)]["f"] += f
        W[bucket(t)]["n"] += n
    for t, c in s5xx.items():
        W[bucket(t)]["x"] += c
    for t, v in vus.items():
        b = bucket(t)
        W[b]["v"] = max(W[b]["v"], v)

    rows = ["| Window | Max VUs | Requests | P95 (ms) | Error rate | 5xx/conn errors | Status |",
            "|---|---|---|---|---|---|---|"]
    breakpoint = None
    for b in sorted(W):
        w = W[b]
        if not w["d"]:
            continue
        err = w["f"] / w["n"] if w["n"] else 0
        bad = p95(w["d"]) > a.sla or err > 0.05
        if bad and breakpoint is None:
            breakpoint = (b, w["v"])
        rows.append(f"| {b * a.window // 60:02d}:{b * a.window % 60:02d} | {w['v']} | {len(w['d'])} | "
                    f"{p95(w['d']):,.0f} | {err:.1%} | {w['x']} | {'BREACHED' if bad else 'ok'} |")
    out = "\n".join(rows)
    if breakpoint:
        out += (f"\n\nBreakpoint: first SLA breach (P95 > {a.sla:.0f} ms or errors > 5%) in the window starting "
                f"{breakpoint[0] * a.window // 60:02d}:{breakpoint[0] * a.window % 60:02d} at ~{breakpoint[1]} VUs.")
    else:
        out += f"\n\nNo window breached P95 > {a.sla:.0f} ms or errors > 5%."
    print(out)
    if a.md:
        with open(a.md, "w", encoding="utf-8") as f:
            f.write(out + "\n")


if __name__ == "__main__":
    main()
