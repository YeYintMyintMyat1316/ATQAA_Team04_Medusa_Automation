"""MED-84: turn the Sprint 7 synthetic dataset into a Newman DDT data file.

Input : data/medusa_synthetic_customers_1k.csv
        (customer_email, first_name, last_name, shipping_address, postal_code, quantity, discount_code)
Output: postman/data/medusa_synthetic_customers_newman.csv
        (the columns the Postman collection reads: first_name, last_name, email, address_1, city,
         postal_code, country_code, item_qty, promo_code)

The 1k file contains 5% deliberate edge cases (300-char names, negative quantities, missing postal
codes, injection-like strings ...). Those belong in negative tests, so by default only clean rows are
sampled for the positive checkout flow. Use --include-edge-cases to keep them.

Usage:
    python3 scripts/prepare_newman_dataset.py              # 20 clean rows (seeded, reproducible)
    python3 scripts/prepare_newman_dataset.py --rows 50
    python3 scripts/prepare_newman_dataset.py --rows 0     # every clean row (~950)
"""
import argparse
import csv
import random
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "data" / "medusa_synthetic_customers_1k.csv"
DST = ROOT / "postman" / "data" / "medusa_synthetic_customers_newman.csv"
FIELDS = ["first_name", "last_name", "email", "address_1", "city", "postal_code",
          "country_code", "item_qty", "promo_code"]
# Staging has one region (Vietnam, VND): every shipping address must use a country of that region.
COUNTRY_CODE = "vn"
MAX_QTY = 10  # same business rule as the k6 load test
SAFE_TEXT = re.compile(r"^[\w .,'\-/]+$", re.UNICODE)


def is_edge_case(row: dict) -> bool:
    try:
        qty = int(row["quantity"])
    except ValueError:
        return True
    texts = [row["first_name"], row["last_name"], row["shipping_address"]]
    return (
        not row["postal_code"].strip()
        or not 1 <= qty <= MAX_QTY
        or any(len(t) > 60 for t in texts)
        or any(not SAFE_TEXT.match(t) for t in texts)
        or (row["discount_code"] and not re.fullmatch(r"[A-Z0-9]{3,20}", row["discount_code"]))
    )


def to_newman(row: dict) -> dict:
    # "278 Jurong West Street, Singapore, SG" -> street, city (the country part is replaced by vn)
    parts = [p.strip() for p in row["shipping_address"].split(",")]
    qty = min(max(int(row["quantity"]) if row["quantity"].lstrip("-").isdigit() else 1, 1), MAX_QTY)
    return {
        "first_name": row["first_name"],
        "last_name": row["last_name"],
        "email": row["customer_email"],
        "address_1": parts[0] if parts else "",
        "city": parts[1] if len(parts) > 1 else "Ho Chi Minh",
        "postal_code": row["postal_code"] or "700000",
        "country_code": COUNTRY_CODE,
        "item_qty": qty,
        "promo_code": row["discount_code"],
    }


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--rows", type=int, default=20, help="rows to sample (0 = all); default 20 for the free tier")
    ap.add_argument("--seed", type=int, default=20261210)
    ap.add_argument("--include-edge-cases", action="store_true")
    args = ap.parse_args()

    with SRC.open(newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    pool = rows if args.include_edge_cases else [r for r in rows if not is_edge_case(r)]
    if args.rows:
        pool = random.Random(args.seed).sample(pool, min(args.rows, len(pool)))

    DST.parent.mkdir(parents=True, exist_ok=True)
    with DST.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=FIELDS)
        w.writeheader()
        w.writerows(to_newman(r) for r in pool)
    print(f"{len(rows)} source rows, {len(rows) - len([r for r in rows if not is_edge_case(r)])} edge cases; "
          f"wrote {len(pool)} rows -> {DST.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
