"""Answer key for the site's questions Q1 to Q10, computed from the SQLite file.

Reads data/college_town_home_sales.sqlite (read-only; never the JSON the site
loads), so scripts/check_dashboard.py can compare the two.

Rules (the same ones the site uses):
  - Price scope: sale_price from $10,000 to $5,000,000, both ends included.
    Every question uses it except Q2, Q3 and Q9, which use all rows
    (Q3 compares all rows with the price scope). In Q7, Q8 and Q10 it
    still applies when a visitor types a wider range or higher budget.
  - Ranges and limits include their end values ($400,000 max includes a
    $400,000 sale).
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
    (mean - median) / median, and the largest gap. "cause" explains the
    largest gap: what its single highest sale and its sales over $5,000,000
    do to the mean, and whether it would still be largest without its top sale."""
    prices = grouped(con, CITY, "sale_price")
    means = dict(con.execute(f"SELECT {CITY}, AVG(sale_price) FROM home_sales GROUP BY 1"))
    medians = {c: median(v) for c, v in prices.items()}
    gaps = {c: (means[c] - medians[c]) / medians[c] for c in medians}
    largest = ties(gaps)
    out = {"mean_price": means, "median_price": medians, "gap": gaps,
           "count": {c: len(v) for c, v in prices.items()}, "largest_gap": largest}
    if largest:
        c = largest[0]
        total, top, n = con.execute(
            f"SELECT SUM(sale_price), MAX(sale_price), COUNT(*) FROM home_sales WHERE {CITY} = ?", (c,)).fetchone()
        rest = sorted(prices[c])[:-1]  # every sale but the single highest
        over = [p for (p,) in con.execute(
            f"SELECT sale_price FROM home_sales WHERE {CITY} = ? AND sale_price > {PRICE_MAX} "
            f"ORDER BY sale_price DESC", (c,))]
        kept = [p for (p,) in con.execute(
            f"SELECT sale_price FROM home_sales WHERE {CITY} = ? AND sale_price <= {PRICE_MAX}", (c,))]
        mean_wo_top = (total - top) / (n - 1)
        gap_wo_top = (mean_wo_top - median(rest)) / median(rest)
        others = {k: g for k, g in gaps.items() if k != c}
        out["cause"] = {
            "city": c, "top_price": top, "top_share_of_total": top / total,
            "is_dataset_max": top == con.execute("SELECT MAX(sale_price) FROM home_sales").fetchone()[0],
            "mean_without_top": mean_wo_top, "median_without_top": median(rest),
            "gap_without_top": gap_wo_top, "mean_raised_by_top": means[c] - mean_wo_top,
            "over_scope_prices": over,
            "mean_without_over_scope": sum(kept) / len(kept),
            "gap_without_over_scope": (sum(kept) / len(kept) - median(kept)) / median(kept),
            "largest_without_top": ties(dict(others, **{c: gap_wo_top})),
        }
    return out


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


# ---------- Q7 to Q10: answers that depend on the visitor's settings ----------
# Ranges and limits include their end values. Q7, Q8 and Q10 keep the price
# scope even when a visitor types a wider range or a higher budget.

def scope_range(low, high):
    """The part of [low, high] inside the price scope, or None if empty."""
    low, high = max(low, PRICE_MIN), min(high, PRICE_MAX)
    return [low, high] if low <= high else None


def q7(con, beds):
    """Q7. For a selected number of bedrooms (exactly that number), which city
    has the lowest median sale price? Every city's median and count."""
    prices = grouped(con, CITY, "sale_price", f"{IN_SCOPE} AND beds = ?", (beds,))
    medians = {c: median(v) for c, v in prices.items()}
    return {"beds": beds, "median_price": medians,
            "count": {c: len(v) for c, v in prices.items()},
            "lowest": ties(medians, highest=False)}


def q8(con, low, high):
    """Q8. For a selected price range, which city has the shortest median days
    on market? Every city's median days on market and sales used."""
    rng = scope_range(low, high)
    dom = {}
    if rng:
        dom = grouped(con, CITY, DOM,
                      "sale_price BETWEEN ? AND ? AND list_date IS NOT NULL "
                      "AND contract_date IS NOT NULL", tuple(rng))
    medians = {c: median(v) for c, v in dom.items()}
    return {"range": rng, "median_dom": medians,
            "count": {c: len(v) for c, v in dom.items()},
            "shortest": ties(medians, highest=False)}


def q9(con, city, year):
    """Q9. For a selected city and year, how many sales were recorded in each
    month, January to December (all rows with a sale date)? The busiest month."""
    per_month = {f"{m:02d}": 0 for m in range(1, 13)}
    for month, n in con.execute(
        f"SELECT substr(sale_date, 6, 2), COUNT(*) FROM home_sales "
        f"WHERE {CITY} = ? AND substr(sale_date, 1, 4) = ? GROUP BY 1", (city, str(year))
    ):
        per_month[month] = n
    total = sum(per_month.values())
    return {"city": city, "year": int(year), "sales_per_month": per_month,
            "total": total, "busiest_month": ties(per_month) if total else []}


def q10(con, university, max_budget, min_beds):
    """Q10. For a selected campus area, maximum budget and minimum number of
    bedrooms: the median miles_to_campus, and how many sales meet them."""
    rng = scope_range(PRICE_MIN, max_budget)
    miles = []
    if rng:
        miles = [r[0] for r in con.execute(
            "SELECT miles_to_campus FROM home_sales WHERE university = ? "
            "AND sale_price BETWEEN ? AND ? AND beds >= ?",
            (university, rng[0], rng[1], min_beds))]
    return {"university": university, "max_budget": max_budget, "min_beds": min_beds,
            "budget_used": rng[1] if rng else None, "count": len(miles),
            "median_miles": median(miles) if miles else None}


# Example settings for Q7 to Q10, printed below and checked by check_dashboard.py.
# They include a range with no sales, a budget above $5,000,000 and a budget
# below the price scope.
EXAMPLES = {
    "q7": [{"beds": 3}, {"beds": 1}, {"beds": 6}],
    "q8": [{"low": 200_000, "high": 400_000}, {"low": 0, "high": 99_000_000},
           {"low": 5_000_001, "high": 9_000_000}, {"low": 400_000, "high": 400_000}],
    "q9": [{"city": "Champaign, IL", "year": 2025}, {"city": "Ann Arbor, MI", "year": 2023},
           {"city": "Davis, CA", "year": 2026}],
    "q10": [{"university": "University of Illinois Urbana-Champaign", "max_budget": 300_000, "min_beds": 3},
            {"university": "University of Michigan", "max_budget": 10_000_000, "min_beds": 4},
            {"university": "University of California, Davis", "max_budget": 5_000, "min_beds": 2}],
}


# ---------- Explore section: filtered key numbers ----------

def explore(con, area=None, year=None, beds=None, price_min=None, price_max=None,
            miles_min=None, miles_max=None, garage="any", basement="any", fireplace="any"):
    """Key numbers and the per-city table for the Explore filters.
    The price scope always applies. area is "u:<campus area>" or "c:<City, ST>".
    beds is an exact number or "6+". Garage uses garage_spaces (yes = 1 or
    more, no = 0, unknown = blank); basement and fireplace use their 0/1
    columns (unknown = blank). Every limit includes its end value."""
    lo = max(PRICE_MIN, price_min if price_min is not None else PRICE_MIN)
    hi = min(PRICE_MAX, price_max if price_max is not None else PRICE_MAX)
    where, params = [f"sale_price BETWEEN ? AND ?"], [lo, hi]
    if area:
        kind, name = area.split(":", 1)
        where.append("university = ?" if kind == "u" else f"{CITY} = ?")
        params.append(name)
    if year:
        where.append("substr(sale_date, 1, 4) = ?")
        params.append(str(year))
    if beds is not None:
        if beds == "6+":
            where.append("beds >= 6")
        else:
            where.append("beds = ?")
            params.append(int(beds))
    if miles_min is not None:
        where.append("miles_to_campus >= ?")
        params.append(miles_min)
    if miles_max is not None:
        where.append("miles_to_campus <= ?")
        params.append(miles_max)
    feature_sql = {"garage": ("garage_spaces >= 1", "garage_spaces = 0", "garage_spaces IS NULL"),
                   "basement": ("has_basement = 1", "has_basement = 0", "has_basement IS NULL"),
                   "fireplace": ("has_fireplace = 1", "has_fireplace = 0", "has_fireplace IS NULL")}
    for name, value in (("garage", garage), ("basement", basement), ("fireplace", fireplace)):
        if value != "any":
            where.append(feature_sql[name][("yes", "no", "unknown").index(value)])
    rows = con.execute(
        f"SELECT {CITY}, sale_price, miles_to_campus, "
        f"CASE WHEN list_date IS NOT NULL AND contract_date IS NOT NULL THEN {DOM} END "
        f"FROM home_sales WHERE {' AND '.join(where)}", params).fetchall()

    def summary(rs):
        dom = [r[3] for r in rs if r[3] is not None]
        return {"sales": len(rs),
                "median_price": median([r[1] for r in rs]) if rs else None,
                "median_dom": median(dom) if dom else None, "dom_count": len(dom),
                "median_miles": median([r[2] for r in rs]) if rs else None}

    by_city = {}
    for r in rows:
        by_city.setdefault(r[0], []).append(r)
    out = summary(rows)
    out["per_city"] = {c: summary(v) for c, v in sorted(by_city.items())}
    return out


def city_locations(con):
    """Median latitude and longitude of each city's sales (all rows): where
    the map puts each city's marker."""
    lat = grouped(con, CITY, "latitude")
    lon = grouped(con, CITY, "longitude")
    return {c: [median(lat[c]), median(lon[c])] for c in lat}


# ---------- Insights, part 1: what the price rule changes ----------

def insights(con):
    """Before-and-after numbers for the Insights section: all rows versus the
    price rule ($10,000 to $5,000,000)."""
    def stats(where="1", params=()):
        prices = [r[0] for r in con.execute(
            f"SELECT sale_price FROM home_sales WHERE {where}", params)]
        return {"count": len(prices), "mean": sum(prices) / len(prices), "median": median(prices)}

    under, under_1000, zero, over, top = con.execute(
        f"SELECT SUM(sale_price < {PRICE_MIN}), SUM(sale_price < 1000), SUM(sale_price = 0), "
        f"SUM(sale_price > {PRICE_MAX}), MAX(sale_price) FROM home_sales").fetchone()
    a2, a3 = q2(con), q3(con)
    city = a2["largest_gap"][0]
    city_all = stats(f"{CITY} = ?", (city,))
    city_scope = stats(f"{CITY} = ? AND {IN_SCOPE}", (city,))
    # Q2's gap, computed again with the price rule.
    scope_mean = a3["mean_price_scope"]
    scope_median = {c: median(v) for c, v in grouped(con, CITY, "sale_price", IN_SCOPE).items()}
    gap_scope = {c: (scope_mean[c] - scope_median[c]) / scope_median[c] for c in scope_mean}
    return {
        "excluded": {"total": under + over, "under": under, "under_1000": under_1000,
                     "zero": zero, "over": over, "max_price": top},
        "overall": {"all_rows": stats(), "price_rule": stats(IN_SCOPE)},
        "city": city,
        "city_all_rows": dict(city_all, gap=a2["gap"][city]),
        "city_price_rule": dict(city_scope, gap=gap_scope[city]),
        "top_sale": {"price": a2["cause"]["top_price"],
                     "mean_raised_by": a2["cause"]["mean_raised_by_top"],
                     "gap_without": a2["cause"]["gap_without_top"],
                     "largest_gap_without": a2["cause"]["largest_without_top"]},
        "largest_gap_price_rule": ties(gap_scope),
        "largest_gap_price_rule_value": max(gap_scope.values()),
        "rank_changes": {c: [a3["rank_all_rows"][c], a3["rank_price_scope"][c]] for c in a3["changes"]},
        "mean_by_city": {c: [a3["mean_all_rows"][c], a3["mean_price_scope"][c]] for c in sorted(a3["mean_all_rows"])},
    }


# Example Explore filters, checked by check_dashboard.py and the browser test.
EXPLORE_EXAMPLES = [
    {},
    {"area": "u:University of Michigan", "year": 2025, "beds": 3},
    {"area": "c:Champaign, IL", "basement": "unknown"},
    {"price_min": 200_000, "price_max": 400_000, "miles_min": 1, "miles_max": 3, "garage": "yes"},
    {"area": "u:University of Georgia", "fireplace": "no", "beds": "6+", "price_max": 99_000_000},
    {"garage": "unknown", "basement": "no", "fireplace": "unknown", "year": 2024},
    {"area": "c:Davis, CA", "price_min": 6_000_000},
]


def all_answers(con):
    out = {"q1": q1(con), "q2": q2(con), "q3": q3(con), "q4": q4(con),
           "q5": q5(con), "q6": q6(con)}
    fns = {"q7": q7, "q8": q8, "q9": q9, "q10": q10}
    for q, settings in EXAMPLES.items():
        out[q] = [fns[q](con, **s) for s in settings]
    out["explore"] = [explore(con, **f) for f in EXPLORE_EXAMPLES]
    out["city_locations"] = city_locations(con)
    out["insights"] = insights(con)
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

    cz = a["q2"]["cause"]
    print(f"    Cause for {cz['city']}: its highest sale, {money(cz['top_price'])}"
          f"{' (the highest in the dataset)' if cz['is_dataset_max'] else ''}, is "
          f"{cz['top_share_of_total'] * 100:.1f}% of the city's total sale value and raises the mean by "
          f"{money(cz['mean_raised_by_top'])}. Without it: mean {money(cz['mean_without_top'])}, "
          f"median {money(cz['median_without_top'])}, gap {cz['gap_without_top'] * 100:.1f}%; "
          f"largest gap would then be {', '.join(cz['largest_without_top'])}.")
    print(f"    Sales over $5,000,000 in {cz['city']}: {', '.join(money(p) for p in cz['over_scope_prices'])}; "
          f"without them the mean is {money(cz['mean_without_over_scope'])} "
          f"(gap {cz['gap_without_over_scope'] * 100:.1f}%).")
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
    print("    Largest increase:", ", ".join(a["q4"]["largest"]))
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

    print("\nQ7 to Q10, with example settings (price scope applies to Q7, Q8, Q10)")
    for r in a["q7"]:
        low = r["lowest"]
        print(f"  Q7 beds={r['beds']}: lowest median " +
              (f"{', '.join(low)} {money(r['median_price'][low[0]])} "
               f"({', '.join(str(r['count'][c]) for c in low)} sales)" if low else "no sales") +
              f"; {len(r['count'])} cities")
    for s, r in zip(EXAMPLES["q8"], a["q8"]):
        sh = r["shortest"]
        print(f"  Q8 {money(s['low'])}-{money(s['high'])} (used {r['range']}): " +
              (f"shortest {', '.join(sh)} {r['median_dom'][sh[0]]:g} days "
               f"({', '.join(str(r['count'][c]) for c in sh)} sales)" if sh else "no sales match"))
    for r in a["q9"]:
        print(f"  Q9 {r['city']} {r['year']}: {r['total']:,} sales; per month "
              f"{list(r['sales_per_month'].values())}; busiest {', '.join(r['busiest_month']) or '-'}")
    for r in a["q10"]:
        print(f"  Q10 {r['university']}, budget {money(r['max_budget'])} (used {money(r['budget_used'])}), "
              f"{r['min_beds']}+ beds: {r['count']:,} sales, median {r['median_miles']} mi")

def print_insights(i):
    print("\nInsights, part 1: all rows versus the price rule ($10,000 to $5,000,000)")
    e = i["excluded"]
    print(f"    Left out by the rule: {e['total']} sales ({e['under']} under $10,000, of which "
          f"{e['under_1000']} under $1,000 and {e['zero']} at $0; {e['over']} over $5,000,000; "
          f"highest {money(e['max_price'])})")
    for label, key in (("All rows", "all_rows"), ("Price rule", "price_rule")):
        o = i["overall"][key]
        print(f"    {label:10} overall: {o['count']:,} sales, mean {money(o['mean'])}, median {money(o['median'])}")
    for label, key in (("All rows", "city_all_rows"), ("Price rule", "city_price_rule")):
        o = i[key]
        print(f"    {label:10} {i['city']}: {o['count']:,} sales, mean {money(o['mean'])}, "
              f"median {money(o['median'])}, gap {o['gap'] * 100:.1f}%")
    t = i["top_sale"]
    print(f"    The {money(t['price'])} sale raises the mean by {money(t['mean_raised_by'])}; "
          f"without it the gap is {t['gap_without'] * 100:.1f}% and the largest gap is "
          f"{', '.join(t['largest_gap_without'])}")
    print(f"    Largest Q2 gap with the price rule: {', '.join(i['largest_gap_price_rule'])} "
          f"({i['largest_gap_price_rule_value'] * 100:.1f}%)")
    print("    Q3 rank changes (all rows -> price rule): " + "; ".join(
        f"{c} {r[0]} -> {r[1]}" for c, r in i["rank_changes"].items()))


if __name__ == "__main__":
    answers = all_answers(connect())
    print_answers(answers)
    print_insights(answers["insights"])
