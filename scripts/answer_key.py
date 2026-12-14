"""Answer key for the site's questions Q1 to Q10, computed from the SQLite file.

Reads data/college_town_home_sales.sqlite (read-only; never the JSON the site
loads), so scripts/check_dashboard.py can compare the two.

Rules (the same ones the site uses):
  - Price scope: sale_price from $10,000 to $5,000,000, both ends included.
    Every question uses it except Q2, Q3 and Q9, which use all rows
    (Q3 compares all rows with the price scope).
  - City = city and state together ("Champaign, IL"); 18 values.
    Campus area = the university column; 11 values.
  - Days on market = contract_date minus list_date, in days. Rows missing
    either date are skipped; a blank is never 0.
  - Year and month come from sale_date. Rows with no sale_date are left out
    of anything by year or month.
  - Median unless a question says mean. For an even count, the median is
    the mean of the two middle values.
  - Every row counts; listing_id is the key. Nothing is deduplicated.
  - Ties are reported: every city or area that shares the top (or bottom)
    value is listed.

Every q*() function returns a plain dict, so the answers can be compared.
Run from the repository root, with Python 3 and no extra packages:
    python3 scripts/answer_key.py
"""

import sqlite3
from pathlib import Path
from statistics import median

ROOT = Path(__file__).resolve().parent.parent
SQLITE = ROOT / "data" / "college_town_home_sales.sqlite"

PRICE_MIN = 10_000
PRICE_MAX = 5_000_000
IN_SCOPE = f"sale_price BETWEEN {PRICE_MIN} AND {PRICE_MAX}"
CITY = "city || ', ' || state"
DOM = "CAST(julianday(contract_date) - julianday(list_date) AS INTEGER)"


def connect():
    return sqlite3.connect(f"file:{SQLITE}?mode=ro", uri=True)


def grouped(con, key_sql, value_sql, where="1", params=()):
    """{group: [values]} for rows matching where, in key order."""
    out = {}
    for key, value in con.execute(
        f"SELECT {key_sql}, {value_sql} FROM home_sales WHERE {where} ORDER BY 1", params
    ):
        out.setdefault(key, []).append(value)
    return out


def ties(values, highest=True):
    """Keys sharing the highest (or lowest) value, in key order."""
    if not values:
        return []
    best = (max if highest else min)(values.values())
    return [k for k, v in values.items() if v == best]


def competition_rank(values):
    """Rank 1 = highest value; equal values share a rank (1, 2, 2, 4)."""
    ordered = sorted(values.values(), reverse=True)
    return {k: 1 + ordered.index(v) for k, v in values.items()}


# ---------- Q1 to Q6 ----------

def q1(con):
    """Median sale price per city (price scope), and the highest."""
    prices = grouped(con, CITY, "sale_price", IN_SCOPE)
    medians = {c: median(v) for c, v in prices.items()}
    return {"median_price": medians, "count": {c: len(v) for c, v in prices.items()},
            "highest": ties(medians)}


def q2(con):
    """Mean and median sale price per city (all rows), the gap
    (mean - median) / median, and the largest gap."""
    prices = grouped(con, CITY, "sale_price")
    means = dict(con.execute(f"SELECT {CITY}, AVG(sale_price) FROM home_sales GROUP BY 1"))
    medians = {c: median(v) for c, v in prices.items()}
    gaps = {c: (means[c] - medians[c]) / medians[c] for c in medians}
    return {"mean_price": means, "median_price": medians, "gap": gaps,
            "count": {c: len(v) for c, v in prices.items()}, "largest_gap": ties(gaps)}


def q3(con):
    """Rank of cities by mean sale price, with all rows and with the price
    scope; which cities change rank and by how many places."""
    mean_all = dict(con.execute(f"SELECT {CITY}, AVG(sale_price) FROM home_sales GROUP BY 1"))
    mean_scope = dict(con.execute(
        f"SELECT {CITY}, AVG(sale_price) FROM home_sales WHERE {IN_SCOPE} GROUP BY 1"))
    rank_all = competition_rank(mean_all)
    rank_scope = competition_rank(mean_scope)
    # Positive = the city moves up (to a better rank) once the price scope is applied.
    changes = {c: rank_all[c] - rank_scope[c] for c in sorted(rank_all) if rank_all[c] != rank_scope[c]}
    return {"mean_all_rows": mean_all, "mean_price_scope": mean_scope,
            "rank_all_rows": rank_all, "rank_price_scope": rank_scope, "changes": changes}


def q4(con):
    """Percent change in median sale price from 2024 to 2025 per campus area
    (price scope, year from sale_date); the largest, and every decrease."""
    out = {"median_2024": {}, "median_2025": {}, "count_2024": {}, "count_2025": {}}
    for year in ("2024", "2025"):
        prices = grouped(con, "university", "sale_price",
                         f"{IN_SCOPE} AND substr(sale_date, 1, 4) = ?", (year,))
        out["median_" + year] = {u: median(v) for u, v in prices.items()}
        out["count_" + year] = {u: len(v) for u, v in prices.items()}
    areas = sorted(set(out["median_2024"]) & set(out["median_2025"]))
    pct = {u: (out["median_2025"][u] - out["median_2024"][u]) / out["median_2024"][u] * 100
           for u in areas}
    out["pct_change"] = pct
    out["largest"] = ties(pct)
    out["decreases"] = [u for u in areas if pct[u] < 0]
    return out


def q5(con):
    """Median days on market per campus area (price scope, rows with both
    dates); the slowest and the fastest."""
    dom = grouped(con, "university", DOM,
                  f"{IN_SCOPE} AND list_date IS NOT NULL AND contract_date IS NOT NULL")
    medians = {u: median(v) for u, v in dom.items()}
    return {"median_dom": medians, "count": {u: len(v) for u, v in dom.items()},
            "slowest": ties(medians), "fastest": ties(medians, highest=False)}


def q6(con):
    """Total annual tax / total sale price per campus area, using rows with a
    valid price and 0 < tax < 10% of the sale price; highest and lowest."""
    where = (f"{IN_SCOPE} AND tax_annual_amount > 0 "
             f"AND tax_annual_amount < 0.1 * sale_price")
    rows = con.execute(
        f"SELECT university, SUM(tax_annual_amount), SUM(sale_price), COUNT(*) "
        f"FROM home_sales WHERE {where} GROUP BY 1").fetchall()
    rate = {u: tax / price for u, tax, price, _ in rows}
    scoped = dict(con.execute(
        f"SELECT university, COUNT(*) FROM home_sales WHERE {IN_SCOPE} GROUP BY 1"))
    used = {u: n for u, _, _, n in rows}
    return {"tax_rate": rate, "count_used": used,
            "count_left_out": {u: scoped[u] - used.get(u, 0) for u in scoped},
            "highest": ties(rate), "lowest": ties(rate, highest=False)}


# ---------- Q7 to Q10: answers that depend on the site's settings ----------

def q7(con, beds, or_more=False):
    """Homes with a given number of bedrooms (or that many or more): median
    sale price per city (price scope), and the cheapest and dearest city."""
    op = ">=" if or_more else "="
    prices = grouped(con, CITY, "sale_price", f"{IN_SCOPE} AND beds {op} ?", (beds,))
    medians = {c: median(v) for c, v in prices.items()}
    return {"median_price": medians, "count": {c: len(v) for c, v in prices.items()},
            "cheapest": ties(medians, highest=False), "dearest": ties(medians)}


def q8(con, low, high):
    """Sales priced from low to high (inside the price scope): count per city,
    share of that city's in-scope sales, and the cities with the most."""
    low, high = max(low, PRICE_MIN), min(high, PRICE_MAX)
    counts = dict(con.execute(
        f"SELECT {CITY}, COUNT(*) FROM home_sales WHERE {IN_SCOPE} "
        f"AND sale_price BETWEEN ? AND ? GROUP BY 1", (low, high)))
    totals = dict(con.execute(f"SELECT {CITY}, COUNT(*) FROM home_sales WHERE {IN_SCOPE} GROUP BY 1"))
    counts = {c: counts.get(c, 0) for c in totals}
    share = {c: counts[c] / totals[c] for c in totals}
    return {"range": [low, high], "count": counts, "share": share,
            "most_sales": ties(counts), "highest_share": ties(share)}


def q9(con, city, year):
    """Sales in one city in one year (all rows, year and month from
    sale_date): sales per month, the total, the busiest month, and the median
    sale price of those sales."""
    rows = con.execute(
        f"SELECT substr(sale_date, 6, 2), sale_price FROM home_sales "
        f"WHERE {CITY} = ? AND substr(sale_date, 1, 4) = ?", (city, str(year))).fetchall()
    per_month = {f"{m:02d}": 0 for m in range(1, 13)}
    for month, _ in rows:
        per_month[month] += 1
    return {"city": city, "year": int(year), "sales_per_month": per_month,
            "total": len(rows), "busiest_month": ties(per_month) if rows else [],
            "median_price": median([p for _, p in rows]) if rows else None}


def q10(con, university, max_budget, min_beds):
    """Homes in one campus area at or under a budget with at least a number of
    bedrooms (price scope): how many, their share of the area's sales, the
    median price, miles to campus and days on market, and count per city."""
    where = f"{IN_SCOPE} AND university = ? AND sale_price <= ? AND beds >= ?"
    params = (university, max_budget, min_beds)
    rows = con.execute(
        f"SELECT {CITY}, sale_price, miles_to_campus, "
        f"CASE WHEN list_date IS NOT NULL AND contract_date IS NOT NULL THEN {DOM} END "
        f"FROM home_sales WHERE {where}", params).fetchall()
    total = con.execute(
        f"SELECT COUNT(*) FROM home_sales WHERE {IN_SCOPE} AND university = ?",
        (university,)).fetchone()[0]
    per_city = {}
    for city, *_ in rows:
        per_city[city] = per_city.get(city, 0) + 1
    dom = [d for *_, d in rows if d is not None]
    return {"university": university, "max_budget": max_budget, "min_beds": min_beds,
            "count": len(rows), "area_total": total,
            "share": len(rows) / total if total else None,
            "median_price": median([r[1] for r in rows]) if rows else None,
            "median_miles": median([r[2] for r in rows]) if rows else None,
            "median_dom": median(dom) if dom else None, "dom_count": len(dom),
            "count_per_city": dict(sorted(per_city.items()))}


# Example settings for Q7 to Q10, printed below and checked by check_dashboard.py.
EXAMPLES = {
    "q7": [{"beds": 3}, {"beds": 4, "or_more": True}],
    "q8": [{"low": 200_000, "high": 300_000}, {"low": 500_000, "high": 1_000_000}],
    "q9": [{"city": "Champaign, IL", "year": 2025}, {"city": "Ann Arbor, MI", "year": 2024}],
    "q10": [{"university": "University of Illinois Urbana-Champaign", "max_budget": 300_000, "min_beds": 3},
            {"university": "University of Michigan", "max_budget": 500_000, "min_beds": 3}],
}


def all_answers(con):
    out = {"q1": q1(con), "q2": q2(con), "q3": q3(con), "q4": q4(con),
           "q5": q5(con), "q6": q6(con)}
    fns = {"q7": q7, "q8": q8, "q9": q9, "q10": q10}
    for q, settings in EXAMPLES.items():
        out[q] = [fns[q](con, **s) for s in settings]
    return out


# ---------- Printing ----------

def money(x):
    return f"${x:,.0f}" if x is not None else "-"


def print_answers(a):
    print("Q1. Median sale price per city (price scope $10,000-$5,000,000)")
    for c, m in sorted(a["q1"]["median_price"].items(), key=lambda kv: -kv[1]):
        print(f"    {c:22} {money(m):>11}   ({a['q1']['count'][c]:,} sales)")
    print("    Highest:", ", ".join(a["q1"]["highest"]))

    print("\nQ2. Mean vs median sale price per city (all rows); gap = (mean - median) / median")
    for c, g in sorted(a["q2"]["gap"].items(), key=lambda kv: -kv[1]):
        print(f"    {c:22} mean {money(a['q2']['mean_price'][c]):>11}  "
              f"median {money(a['q2']['median_price'][c]):>11}  gap {g * 100:6.1f}%")
    print("    Largest gap:", ", ".join(a["q2"]["largest_gap"]))

    print("\nQ3. Rank by mean sale price: all rows vs price scope (1 = highest mean)")
    for c in sorted(a["q3"]["rank_all_rows"], key=lambda c: a["q3"]["rank_all_rows"][c]):
        ra, rs = a["q3"]["rank_all_rows"][c], a["q3"]["rank_price_scope"][c]
        move = "" if ra == rs else (f"up {ra - rs}" if ra > rs else f"down {rs - ra}")
        print(f"    {c:22} all rows #{ra:<2} {money(a['q3']['mean_all_rows'][c]):>11}   "
              f"price scope #{rs:<2} {money(a['q3']['mean_price_scope'][c]):>11}   {move}")
    if a["q3"]["changes"]:
        print("    Changes:", "; ".join(
            f"{c} {'up' if d > 0 else 'down'} {abs(d)}" for c, d in a["q3"]["changes"].items()))
    else:
        print("    No city changes rank.")

    print("\nQ4. Median sale price 2024 -> 2025 per campus area (price scope)")
    for u, p in sorted(a["q4"]["pct_change"].items(), key=lambda kv: -kv[1]):
        print(f"    {u:48} {money(a['q4']['median_2024'][u]):>10} -> "
              f"{money(a['q4']['median_2025'][u]):>10}  {p:+6.2f}%")
    print("    Largest change:", ", ".join(a["q4"]["largest"]))
    print("    Decreases:", ", ".join(a["q4"]["decreases"]) or "none")

    print("\nQ5. Median days on market per campus area (price scope, rows with both dates)")
    for u, m in sorted(a["q5"]["median_dom"].items(), key=lambda kv: -kv[1]):
        print(f"    {u:48} {m:6g} days   ({a['q5']['count'][u]:,} sales)")
    print("    Slowest:", ", ".join(a["q5"]["slowest"]))
    print("    Fastest:", ", ".join(a["q5"]["fastest"]))

    print("\nQ6. Total annual tax / total sale price per campus area")
    print("    (price scope, 0 < tax < 10% of sale price)")
    for u, r in sorted(a["q6"]["tax_rate"].items(), key=lambda kv: -kv[1]):
        print(f"    {u:48} {r * 100:6.3f}%   ({a['q6']['count_used'][u]:,} used, "
              f"{a['q6']['count_left_out'][u]:,} left out)")
    print("    Highest:", ", ".join(a["q6"]["highest"]))
    print("    Lowest:", ", ".join(a["q6"]["lowest"]))

    print("\nQ7 to Q10, with example settings")
    for s, r in zip(EXAMPLES["q7"], a["q7"]):
        print(f"  Q7 {s}: cheapest {', '.join(r['cheapest'])} "
              f"{money(r['median_price'][r['cheapest'][0]])}; dearest {', '.join(r['dearest'])} "
              f"{money(r['median_price'][r['dearest'][0]])}")
    for s, r in zip(EXAMPLES["q8"], a["q8"]):
        print(f"  Q8 {s}: most sales {', '.join(r['most_sales'])} "
              f"({r['count'][r['most_sales'][0]]:,}); highest share {', '.join(r['highest_share'])} "
              f"({r['share'][r['highest_share'][0]] * 100:.1f}%)")
    for s, r in zip(EXAMPLES["q9"], a["q9"]):
        print(f"  Q9 {s}: {r['total']:,} sales, busiest month {', '.join(r['busiest_month'])}, "
              f"median {money(r['median_price'])}")
    for s, r in zip(EXAMPLES["q10"], a["q10"]):
        print(f"  Q10 {s}: {r['count']:,} of {r['area_total']:,} sales "
              f"({r['share'] * 100:.1f}%), median {money(r['median_price'])}, "
              f"{r['median_miles']} mi, {r['median_dom']} days on market")


if __name__ == "__main__":
    print_answers(all_answers(connect()))
