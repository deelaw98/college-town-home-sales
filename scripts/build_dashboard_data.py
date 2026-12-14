"""Build data/dashboard_data.json, the data file the site loads.

Reads data/college_town_home_sales.csv (never modifies it) and keeps the fields
the site needs, for every row, one entry per listing_id. No rows are removed:
the site applies the price rule and the days-on-market rule itself, so it can
show how many rows each rule leaves out.

The file is column-oriented: "columns" holds one list per field, and entry i of
every list is the same sale. Blanks in the CSV are written as null, never as 0,
"no" or an empty string.

Fields in "columns" (names follow docs/data_description_sheet.md):
  listing_id         text, the key (duplicate addresses are kept)
  city               index into "cities" ("City, ST"); the city and state
                     parts are in "city_info" at the same index
  university         index into "universities" (the campus area)
  sale_price         integer US dollars, as in the CSV (no filtering here)
  sale_date          "YYYY-MM-DD", or null
  days_on_market     contract_date minus list_date in days, or null when
                     either date is blank (a blank is never 0). list_date
                     and contract_date themselves are not stored, to keep
                     the file small.
  beds               integer
  year_built         integer, or null
  miles_to_campus    number
  latitude           number
  longitude          number
  tax_annual_amount  number, or null
  has_garage         1 or 0
  garage_spaces      integer, or null
  has_basement       1, 0 or null (null = not reported)
  has_fireplace      1, 0 or null (null = not reported)
  sale_month         "YYYY-MM" from sale_date, or null. Kept so the current
                     page keeps working; it repeats the first 7 characters
                     of sale_date.

Not included on purpose: home_type (unreliable), living_area_sqft and
lot_size_sqft (not used by the site), and the address and parcel fields.

Run from the repository root, with Python 3 and no extra packages:
    python3 scripts/build_dashboard_data.py
"""

import csv
import json
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "data" / "college_town_home_sales.csv"
OUTPUT = ROOT / "data" / "dashboard_data.json"


def text_or_null(value):
    return value if value != "" else None


def int_or_null(value):
    return int(value) if value != "" else None


def number_or_null(value):
    """A number from the CSV, written as an integer when it has no fraction
    (4279.0 becomes 4279) to keep the file small. null when blank."""
    if value == "":
        return None
    x = float(value)
    return int(x) if x.is_integer() else x


def flag_or_null(value):
    """A 0/1 column: 1, 0, or null when not reported."""
    if value == "":
        return None
    if value not in ("0", "1"):
        raise SystemExit(f"unexpected 0/1 value {value!r}")
    return int(value)


def main():
    with SOURCE.open(newline="", encoding="utf-8") as f:
        # csv.DictReader reads every value as text, so zipcode, county_fips
        # and parcel_number keep their leading zeros (they are not used here).
        rows = list(csv.DictReader(f))

    ids = [r["listing_id"] for r in rows]
    if len(set(ids)) != len(ids):
        raise SystemExit("listing_id is not unique; refusing to build")

    city_pairs = sorted({(r["city"], r["state"]) for r in rows},
                        key=lambda cs: f"{cs[0]}, {cs[1]}")
    city_names = [f"{c}, {s}" for c, s in city_pairs]
    universities = sorted({r["university"] for r in rows})
    city_index = {name: i for i, name in enumerate(city_names)}
    uni_index = {name: i for i, name in enumerate(universities)}
    city_unis = {name: set() for name in city_names}

    fields = ["listing_id", "city", "university", "sale_price", "sale_date",
              "days_on_market", "beds",
              "year_built", "miles_to_campus", "latitude", "longitude",
              "tax_annual_amount", "has_garage", "garage_spaces",
              "has_basement", "has_fireplace", "sale_month"]
    out = {name: [] for name in fields}

    for r in rows:
        city = f'{r["city"]}, {r["state"]}'
        city_unis[city].add(r["university"])

        listed = date.fromisoformat(r["list_date"]) if r["list_date"] else None
        contract = date.fromisoformat(r["contract_date"]) if r["contract_date"] else None
        dom = (contract - listed).days if listed and contract else None

        out["listing_id"].append(r["listing_id"])
        out["city"].append(city_index[city])
        out["university"].append(uni_index[r["university"]])
        out["sale_price"].append(int(r["sale_price"]))
        out["sale_date"].append(text_or_null(r["sale_date"]))
        out["days_on_market"].append(dom)
        out["beds"].append(int_or_null(r["beds"]))
        out["year_built"].append(int_or_null(r["year_built"]))
        out["miles_to_campus"].append(number_or_null(r["miles_to_campus"]))
        out["latitude"].append(number_or_null(r["latitude"]))
        out["longitude"].append(number_or_null(r["longitude"]))
        out["tax_annual_amount"].append(number_or_null(r["tax_annual_amount"]))
        out["has_garage"].append(flag_or_null(r["has_garage"]))
        out["garage_spaces"].append(int_or_null(r["garage_spaces"]))
        out["has_basement"].append(flag_or_null(r["has_basement"]))
        out["has_fireplace"].append(flag_or_null(r["has_fireplace"]))
        out["sale_month"].append(r["sale_date"][:7] if r["sale_date"] else None)

    data = {
        "source": "data/college_town_home_sales.csv, built by scripts/build_dashboard_data.py",
        "citation": (
            "College-town home sales dataset, version 1.0 (2026). University of "
            "Illinois-Deloitte Foundation Center for Business Emerging Technologies. "
            "Data collected March 2026."
        ),
        "row_count": len(rows),
        "cities": city_names,
        "city_info": [{"city": c, "state": s} for c, s in city_pairs],
        "universities": universities,
        "city_universities": {c: sorted(u) for c, u in city_unis.items()},
        "columns": out,
    }

    with OUTPUT.open("w", encoding="utf-8") as f:
        json.dump(data, f, separators=(",", ":"))
        f.write("\n")

    print(f"Wrote {OUTPUT.relative_to(ROOT)}: {len(rows)} rows, "
          f"{OUTPUT.stat().st_size:,} bytes")


if __name__ == "__main__":
    main()
