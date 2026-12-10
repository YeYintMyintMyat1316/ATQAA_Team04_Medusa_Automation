"""MED-86: package the Sprint 7 synthetic test data into Test_Data.zip.

Contents
    Test_Data/README.md                                  dataset card: schema, GDPR measures, edge cases, usage
    Test_Data/medusa_synthetic_customers_1k.csv           1,000 synthetic customers (5% edge cases)
    Test_Data/medusa_synthetic_customers_newman.csv       20-row Newman DDT sample (MED-84)
    Test_Data/test_data_checkout.csv                      original 10-row Postman DDT file (Sprint 4)
    Test_Data/generate_synthetic_customers.py             seeded generator (reproduces the 1k file)
    Test_Data/prepare_newman_dataset.py                   1k -> Newman converter
    Test_Data/SHA256SUMS.txt                              checksums of every file above

Usage (repository root):
    python3 scripts/package_test_data.py                  -> deliverables/Test_Data.zip
"""
import csv
import hashlib
import re
import zipfile
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "deliverables" / "Test_Data.zip"
FILES = [
    ROOT / "data" / "medusa_synthetic_customers_1k.csv",
    ROOT / "postman" / "data" / "medusa_synthetic_customers_newman.csv",
    ROOT / "postman" / "data" / "test_data_checkout.csv",
    ROOT / "scripts" / "generate_synthetic_customers.py",
    ROOT / "scripts" / "prepare_newman_dataset.py",
]


def dataset_stats() -> dict:
    with FILES[0].open(newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    emails = [r["customer_email"] for r in rows]
    domains = Counter(e.split("@")[-1] for e in emails)
    countries = Counter(r["shipping_address"].rsplit(",", 1)[-1].strip() for r in rows
                        if re.search(r",\s*[A-Z]{2}$", r["shipping_address"]))
    return {
        "rows": len(rows),
        "unique_emails": len(set(emails)),
        "reserved_domains_only": all(d in {"example.com", "example.org", "example.net"} for d in domains),
        "domains": dict(domains),
        "countries": dict(countries.most_common()),
    }


def readme(stats: dict) -> str:
    countries = ", ".join(f"{k} {v}" for k, v in stats["countries"].items())
    return f"""# Test_Data – Team04 Medusa.js synthetic customer dataset (Sprint 7)

GDPR-compliant synthetic test data for the Medusa.js staging automation
(Postman/Newman, Playwright and k6). Repository: ATQAA_Team04_Medusa_Automation.

## Files
| File | Rows | Used by |
|---|---|---|
| medusa_synthetic_customers_1k.csv | {stats['rows']} | k6 load/stress/soak tests (SharedArray), Playwright checkout (MED-85) |
| medusa_synthetic_customers_newman.csv | 20 | Newman DDT – `npm run test:api:synthetic` (MED-84) |
| test_data_checkout.csv | 10 | Newman DDT – `npm run test:api:ddt` (Sprint 4) |
| generate_synthetic_customers.py | – | regenerates the 1k file (fixed seed 20261203) |
| prepare_newman_dataset.py | – | samples clean rows from the 1k file for Newman |

## Schema (1k file)
customer_email, first_name, last_name, shipping_address ("street, city, CC"), postal_code, quantity, discount_code

## Privacy (GDPR Art. 25 – data protection by design)
- Every value is invented; no real person is modelled.
- E-mails use only the IANA-reserved domains example.com / example.org / example.net (RFC 2606):
  {stats['domains']} – reserved domains only: {stats['reserved_domains_only']}.
- {stats['unique_emails']} unique e-mail addresses out of {stats['rows']} rows.
- No phone numbers, dates of birth, national IDs or payment data.
- Names are recombined from generic first/last-name pools across 6 locales ({countries}).

## Edge cases (5%)
50 rows inject boundary values for negative testing: 300-char first names, 1,024-char addresses,
missing postal codes, negative / zero / INT32-max quantities, CJK + emoji and RTL text,
SQL/XSS-injection-like strings and malformed discount codes. The Newman and Playwright happy-path
flows filter these rows out; the k6 scripts normalise quantity to 1..10.

## Integrity
SHA256SUMS.txt lists a checksum for every file in this archive.
"""


def main() -> None:
    stats = dataset_stats()
    OUT.parent.mkdir(parents=True, exist_ok=True)
    sums = []
    with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("Test_Data/README.md", readme(stats))
        for f in FILES:
            data = f.read_bytes()
            z.writestr(f"Test_Data/{f.name}", data)
            sums.append(f"{hashlib.sha256(data).hexdigest()}  {f.name}")
        z.writestr("Test_Data/SHA256SUMS.txt", "\n".join(sums) + "\n")
    print(f"wrote {OUT.relative_to(ROOT)} ({OUT.stat().st_size // 1024} KB): "
          f"{stats['rows']} rows, {stats['unique_emails']} unique emails, reserved domains only={stats['reserved_domains_only']}")


if __name__ == "__main__":
    main()
