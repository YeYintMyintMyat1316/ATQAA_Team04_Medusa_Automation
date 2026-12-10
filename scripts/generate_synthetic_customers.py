#!/usr/bin/env python3
"""
Lab 04 - GDPR-compliant synthetic customer dataset for k6 load testing.

Produces data/medusa_synthetic_customers_1k.csv with 1,000 rows and exactly 5% (50 rows)
boundary edge cases. Every value is invented:
  * names are recombined from generic first/last-name pools (no real person is modelled),
  * e-mails use the IANA-reserved domains example.com / example.org / example.net (RFC 2606),
  * street names are generic ("Maple Street", "Le Loi Street") with random house numbers,
  * postal codes are random digits in the right format per country.
So the file contains zero real PII and can be committed to a public repository.

Run from the repository root:  python3 scripts/generate_synthetic_customers.py
The seed is fixed, so the output is reproducible.
"""
import csv
import random
from pathlib import Path

SEED = 20261203
TOTAL_ROWS = 1000
EDGE_RATIO = 0.05
OUT = Path(__file__).resolve().parent.parent / "data" / "medusa_synthetic_customers_1k.csv"
HEADERS = ["customer_email", "first_name", "last_name", "shipping_address", "postal_code", "quantity", "discount_code"]

# Locale -> (first names, last names, streets, cities, postal-code pattern)
LOCALES = {
    "VN": (["An", "Binh", "Chi", "Duc", "Hoa", "Khanh", "Linh", "Minh", "Nam", "Phuong", "Quang", "Thao", "Trang", "Tuan", "Vy"],
           ["Nguyen", "Tran", "Le", "Pham", "Hoang", "Vu", "Dang", "Bui", "Do", "Ngo"],
           ["Le Loi Street", "Nguyen Hue Boulevard", "Hai Ba Trung Street", "Tran Hung Dao Street", "Vo Van Tan Street"],
           ["Ho Chi Minh City", "Ha Noi", "Da Nang", "Can Tho", "Hai Phong"], "######"),
    "SG": (["Wei", "Mei", "Jun", "Hui", "Arjun", "Siti", "Farah", "Ravi", "Li", "Ming"],
           ["Tan", "Lim", "Lee", "Ng", "Wong", "Goh", "Kumar", "Rahman", "Chua", "Ong"],
           ["Orchard Road", "Tampines Avenue", "Jurong West Street", "Bukit Timah Road", "Serangoon Road"],
           ["Singapore"], "######"),
    "US": (["James", "Olivia", "Liam", "Emma", "Noah", "Ava", "Mason", "Sophia", "Ethan", "Mia"],
           ["Smith", "Johnson", "Brown", "Miller", "Davis", "Garcia", "Wilson", "Moore", "Clark", "Lewis"],
           ["Maple Street", "Oak Avenue", "Pine Road", "Cedar Lane", "Elm Drive"],
           ["Springfield", "Riverside", "Fairview", "Franklin", "Greenville"], "#####"),
    "DE": (["Lukas", "Anna", "Felix", "Lena", "Jonas", "Marie", "Paul", "Sophie", "Leon", "Emilia"],
           ["Muller", "Schmidt", "Schneider", "Fischer", "Weber", "Meyer", "Wagner", "Becker", "Hoffmann", "Koch"],
           ["Hauptstrasse", "Bahnhofstrasse", "Gartenweg", "Lindenallee", "Schulstrasse"],
           ["Berlin", "Hamburg", "Munchen", "Koln", "Leipzig"], "#####"),
    "JP": (["Haruto", "Yui", "Sota", "Hina", "Ren", "Aoi", "Riku", "Sakura", "Yuto", "Mio"],
           ["Sato", "Suzuki", "Takahashi", "Tanaka", "Watanabe", "Ito", "Yamamoto", "Nakamura", "Kobayashi", "Kato"],
           ["Sakura-dori", "Chuo-dori", "Midori-cho", "Hikari-machi", "Kawabata-dori"],
           ["Tokyo", "Osaka", "Nagoya", "Sapporo", "Fukuoka"], "###-####"),
    "FR": (["Louis", "Chloe", "Hugo", "Manon", "Arthur", "Camille", "Jules", "Lea", "Adam", "Ines"],
           ["Martin", "Bernard", "Dubois", "Thomas", "Robert", "Richard", "Petit", "Durand", "Leroy", "Moreau"],
           ["Rue de la Paix", "Avenue des Fleurs", "Rue du Moulin", "Boulevard Central", "Rue des Lilas"],
           ["Paris", "Lyon", "Marseille", "Toulouse", "Nantes"], "#####"),
}
DOMAINS = ["example.com", "example.org", "example.net"]
DISCOUNT_CODES = ["", "", "", "WELCOME10", "SUMMER15", "FREESHIP", "VIP20", "BLACKFRIDAY25"]

# Exactly 10 edge-case types x 5 rows each = 50 rows (5%).
EDGE_CASES = [
    "long_first_name",       # 300-char first_name (column length boundary)
    "long_address",          # 1,024-char shipping_address
    "missing_postal_code",   # empty postal_code
    "negative_quantity",     # quantity < 0
    "zero_quantity",         # quantity = 0 (lower boundary)
    "huge_quantity",         # quantity = 2,147,483,647 (INT32 max)
    "unicode_cjk_emoji",     # CJK / emoji names
    "unicode_rtl_diacritic", # Arabic RTL + combining diacritics
    "injection_like",        # SQL / script-injection-looking strings (must be stored as plain text)
    "invalid_discount",      # malformed discount code (spaces, symbols, 64 chars)
]


def fill(pattern: str, rng: random.Random) -> str:
    return "".join(str(rng.randint(0, 9)) if c == "#" else c for c in pattern)


def normal_row(i: int, rng: random.Random) -> dict:
    country = rng.choice(list(LOCALES))
    firsts, lasts, streets, cities, postal = LOCALES[country]
    first, last = rng.choice(firsts), rng.choice(lasts)
    return {
        "customer_email": f"{first.lower()}.{last.lower()}.{i:04d}@{rng.choice(DOMAINS)}",
        "first_name": first,
        "last_name": last,
        "shipping_address": f"{rng.randint(1, 999)} {rng.choice(streets)}, {rng.choice(cities)}, {country}",
        "postal_code": fill(postal, rng),
        "quantity": rng.choice([1, 1, 1, 1, 2, 2, 3, 4, 5]),
        "discount_code": rng.choice(DISCOUNT_CODES),
    }


def apply_edge(row: dict, kind: str, rng: random.Random) -> dict:
    if kind == "long_first_name":
        row["first_name"] = "A" * 300
    elif kind == "long_address":
        row["shipping_address"] = ("9999 Extremely Long Synthetic Boulevard Section " * 30)[:1024]
    elif kind == "missing_postal_code":
        row["postal_code"] = ""
    elif kind == "negative_quantity":
        row["quantity"] = -rng.randint(1, 10)
    elif kind == "zero_quantity":
        row["quantity"] = 0
    elif kind == "huge_quantity":
        row["quantity"] = 2147483647
    elif kind == "unicode_cjk_emoji":
        row["first_name"], row["last_name"] = rng.choice([("美咲", "山田"), ("伟", "张"), ("민준", "김")])
        row["shipping_address"] = "1-2-3 桜通り 🏠🚚, 東京, JP"
    elif kind == "unicode_rtl_diacritic":
        row["first_name"], row["last_name"] = rng.choice([("سارة", "العلي"), ("Zoë", "Ñúñez-Çelik"), ("Ångström", "Øvergård")])
        row["shipping_address"] = "١٢ شارع النخيل, دبي, AE"
    elif kind == "injection_like":
        row["first_name"] = "Robert'); DROP TABLE customer;--"
        row["shipping_address"] = "<script>alert('xss')</script> 1 Test Road, Nowhere, US"
    elif kind == "invalid_discount":
        row["discount_code"] = rng.choice(["  SPACE CODE  ", "%%$#@!", "X" * 64])
    return row


def main() -> None:
    rng = random.Random(SEED)
    rows = [normal_row(i + 1, rng) for i in range(TOTAL_ROWS)]
    edge_count = int(TOTAL_ROWS * EDGE_RATIO)
    edge_rows = rng.sample(range(TOTAL_ROWS), edge_count)
    for n, idx in enumerate(edge_rows):
        apply_edge(rows[idx], EDGE_CASES[n % len(EDGE_CASES)], rng)

    OUT.parent.mkdir(parents=True, exist_ok=True)
    with OUT.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=HEADERS, quoting=csv.QUOTE_MINIMAL)
        writer.writeheader()
        writer.writerows(rows)
    print(f"Wrote {len(rows)} rows ({edge_count} edge cases = {edge_count / TOTAL_ROWS:.0%}) to {OUT}")


if __name__ == "__main__":
    main()
