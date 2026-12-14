"""Check data/dashboard_data.json against the SQLite copy of the dataset.

The JSON is built from the CSV by scripts/build_dashboard_data.py. This script
recomputes every dashboard figure a second way, from
data/college_town_home_sales.sqlite with SQL (dates handled by SQLite's
julianday, not Python), and compares the two for "All" and for each campus.
It exits with an error if anything differs.

It also checks that every stored field (blanks included) equals the SQLite
value for the same listing_id, and recomputes the answers to Q1 to Q10 from
the JSON with plain Python, comparing them with scripts/answer_key.py, which
computes them from SQLite with SQL.

Rules checked (the same ones the page will use):
  - price figures keep sale_price from 10,000 to 5,000,000 inclusive
  - days on market = contract_date - list_date, rows missing either are skipped
  - sales per month uses sale_date; rows without one are skipped
  - every listing_id is kept; nothing is deduplicated by address
  - medians, except where a question asks for a mean (Q2, Q3)
  - Q1 to Q10 follow the rules listed in scripts/answer_key.py

Run from the repository root, with Python 3 and no extra packages:
    python3 scripts/check_dashboard.py
"""

import json
import sqlite3
import sys
from pathlib import Path
from statistics import median

sys.path.insert(0, str(Path(__file__).resolve().parent))
import answer_key  # noqa: E402  (scripts/answer_key.py, the SQLite answers)

ROOT = Path(__file__).resolve().parent.parent
SQLITE = ROOT / "data" / "college_town_home_sales.sqlite"
JSON_FILE = ROOT / "data" / "dashboard_data.json"

PRICE_MIN = 10_000
PRICE_MAX = 5_000_000

failures = []


def check(label, expected, actual):
    if expected != actual:
        failures.append(f"{label}: SQLite {expected!r} != JSON {actual!r}")


def med(values):
    return median(values) if values else None


def figures_from_sqlite(con, university=None):
    where = "WHERE university = ?" if university else ""
    args = (university,) if university else ()

    def col(sql):
        return [r[0] for r in con.execute(sql, args)]

    f = {}
    f["sales"] = con.execute(f"SELECT COUNT(*) FROM home_sales {where}", args).fetchone()[0]
    and_ = "AND" if university else "WHERE"
    price_cond = f"sale_price BETWEEN {PRICE_MIN} AND {PRICE_MAX}"
    prices = col(f"SELECT sale_price FROM home_sales {where} {and_} {price_cond}")
    f["price_rows"] = len(prices)
    f["price_excluded"] = f["sales"] - len(prices)
    f["median_price"] = med(prices)

    dom = col(
        f"SELECT CAST(julianday(contract_date) - julianday(list_date) AS INTEGER) "
        f"FROM home_sales {where} {and_} list_date IS NOT NULL AND contract_date IS NOT NULL"
    )
    f["dom_rows"] = len(dom)
    f["dom_skipped"] = f["sales"] - len(dom)
    f["median_dom"] = med(dom)

    f["median_miles"] = med(col(f"SELECT miles_to_campus FROM home_sales {where}"))

    f["no_sale_date"] = con.execute(
        f"SELECT COUNT(*) FROM home_sales {where} {and_} sale_date IS NULL", args
    ).fetchone()[0]

    by_city = {}
    for city, state, price in con.execute(
        f"SELECT city, state, sale_price FROM home_sales {where} {and_} {price_cond}", args
    ):
        by_city.setdefault(f"{city}, {state}", []).append(price)
    f["median_price_by_city"] = {c: med(v) for c, v in sorted(by_city.items())}

    f["sales_by_month"] = dict(con.execute(
        f"SELECT substr(sale_date, 1, 7) AS m, COUNT(*) FROM home_sales "
        f"{where} {and_} sale_date IS NOT NULL GROUP BY m ORDER BY m", args
    ).fetchall())
    return f


def figures_from_json(data, university=None):
    c = data["columns"]
    n = data["row_count"]
    uni_i = data["universities"].index(university) if university else None
    idx = [i for i in range(n) if uni_i is None or c["university"][i] == uni_i]

    f = {}
    f["sales"] = len(idx)
    priced = [i for i in idx if PRICE_MIN <= c["sale_price"][i] <= PRICE_MAX]
    f["price_rows"] = len(priced)
    f["price_excluded"] = len(idx) - len(priced)
    f["median_price"] = med([c["sale_price"][i] for i in priced])

    dom = [c["days_on_market"][i] for i in idx if c["days_on_market"][i] is not None]
    f["dom_rows"] = len(dom)
    f["dom_skipped"] = len(idx) - len(dom)
    f["median_dom"] = med(dom)

    f["median_miles"] = med([c["miles_to_campus"][i] for i in idx])
    f["no_sale_date"] = sum(1 for i in idx if c["sale_month"][i] is None)

    by_city = {}
    for i in priced:
        by_city.setdefault(data["cities"][c["city"][i]], []).append(c["sale_price"][i])
    f["median_price_by_city"] = {k: med(v) for k, v in sorted(by_city.items())}

    by_month = {}
    for i in idx:
        m = c["sale_month"][i]
        if m is not None:
            by_month[m] = by_month.get(m, 0) + 1
    f["sales_by_month"] = dict(sorted(by_month.items()))
    return f


# ---------- Every stored field matches SQLite, blanks included ----------

# JSON column -> SQL expression giving the same value for that listing_id.
FIELD_SQL = {
    "sale_price": "sale_price",
    "sale_date": "sale_date",
    "days_on_market": "CASE WHEN list_date IS NOT NULL AND contract_date IS NOT NULL "
                      "THEN CAST(julianday(contract_date) - julianday(list_date) AS INTEGER) END",
    "beds": "beds",
    "year_built": "year_built",
    "miles_to_campus": "miles_to_campus",
    "latitude": "latitude",
    "longitude": "longitude",
    "tax_annual_amount": "tax_annual_amount",
    "has_garage": "has_garage",
    "garage_spaces": "garage_spaces",
    "has_basement": "has_basement",
    "has_fireplace": "has_fireplace",
    "sale_month": "substr(sale_date, 1, 7)",
}


def check_fields(con, data):
    c = data["columns"]
    pos = {lid: i for i, lid in enumerate(c["listing_id"])}
    for name, expr in FIELD_SQL.items():
        diffs = 0
        for lid, value in con.execute(f"SELECT listing_id, {expr} FROM home_sales"):
            if c[name][pos[lid]] != value:  # None == None; 4279 == 4279.0
                diffs += 1
        check(f"field {name}: rows that differ", 0, diffs)
    city_sql = dict(con.execute("SELECT listing_id, city || ', ' || state FROM home_sales"))
    uni_sql = dict(con.execute("SELECT listing_id, university FROM home_sales"))
    check("field city/state: rows that differ", 0, sum(
        1 for lid, i in pos.items() if data["cities"][c["city"][i]] != city_sql[lid]
        or "{city}, {state}".format(**data["city_info"][c["city"][i]]) != city_sql[lid]))
    check("field university: rows that differ", 0, sum(
        1 for lid, i in pos.items() if data["universities"][c["university"][i]] != uni_sql[lid]))


# ---------- Q1 to Q10 recomputed from the JSON, without SQL ----------

def json_rows(data):
    """The JSON as a list of dicts, one per row, with city and area as names."""
    c = data["columns"]
    keys = list(c)
    rows = []
    for i in range(data["row_count"]):
        r = {k: c[k][i] for k in keys}
        r["city"] = data["cities"][r["city"]]
        r["university"] = data["universities"][r["university"]]
        rows.append(r)
    return rows


def in_scope(r):
    return PRICE_MIN <= r["sale_price"] <= PRICE_MAX


def by(rows, key, value):
    out = {}
    for r in rows:
        out.setdefault(r[key], []).append(value(r))
    return dict(sorted(out.items()))


def top(values, highest=True):
    if not values:
        return []
    best = (max if highest else min)(values.values())
    return sorted(k for k, v in values.items() if v == best)


def rank(values):
    return {k: 1 + sum(1 for w in values.values() if w > v) for k, v in values.items()}


def mean(xs):
    return sum(xs) / len(xs)


def json_answers(data):
    rows = json_rows(data)
    scoped = [r for r in rows if in_scope(r)]
    price = lambda r: r["sale_price"]
    a = {}

    p = by(scoped, "city", price)
    m = {k: median(v) for k, v in p.items()}
    a["q1"] = {"median_price": m, "count": {k: len(v) for k, v in p.items()}, "highest": top(m)}

    p = by(rows, "city", price)
    mn = {k: mean(v) for k, v in p.items()}
    md = {k: median(v) for k, v in p.items()}
    gap = {k: (mn[k] - md[k]) / md[k] for k in p}
    a["q2"] = {"mean_price": mn, "median_price": md, "gap": gap,
               "count": {k: len(v) for k, v in p.items()}, "largest_gap": top(gap)}
    if a["q2"]["largest_gap"]:
        c = a["q2"]["largest_gap"][0]
        ps = sorted(p[c])
        rest, topp = ps[:-1], ps[-1]
        kept = [x for x in ps if x <= PRICE_MAX]
        g_rest = (mean(rest) - median(rest)) / median(rest)
        a["q2"]["cause"] = {
            "city": c, "top_price": topp, "top_share_of_total": topp / sum(ps),
            "is_dataset_max": topp == max(r["sale_price"] for r in rows),
            "mean_without_top": mean(rest), "median_without_top": median(rest),
            "gap_without_top": g_rest, "mean_raised_by_top": mn[c] - mean(rest),
            "over_scope_prices": sorted([x for x in ps if x > PRICE_MAX], reverse=True),
            "mean_without_over_scope": mean(kept),
            "gap_without_over_scope": (mean(kept) - median(kept)) / median(kept),
            "largest_without_top": top(dict({k: g for k, g in gap.items() if k != c}, **{c: g_rest})),
        }

    ms = {k: mean(v) for k, v in by(scoped, "city", price).items()}
    ra, rs = rank(mn), rank(ms)
    a["q3"] = {"mean_all_rows": mn, "mean_price_scope": ms, "rank_all_rows": ra,
               "rank_price_scope": rs,
               "changes": {k: ra[k] - rs[k] for k in sorted(ra) if ra[k] != rs[k]}}

    q4 = {}
    for year in ("2024", "2025"):
        p = by([r for r in scoped if r["sale_date"] and r["sale_date"][:4] == year],
               "university", price)
        q4["median_" + year] = {k: median(v) for k, v in p.items()}
        q4["count_" + year] = {k: len(v) for k, v in p.items()}
    areas = sorted(set(q4["median_2024"]) & set(q4["median_2025"]))
    pct = {k: (q4["median_2025"][k] - q4["median_2024"][k]) / q4["median_2024"][k] * 100 for k in areas}
    q4.update({"pct_change": pct, "largest": top(pct), "decreases": [k for k in areas if pct[k] < 0]})
    a["q4"] = q4

    d = by([r for r in scoped if r["days_on_market"] is not None], "university",
           lambda r: r["days_on_market"])
    m = {k: median(v) for k, v in d.items()}
    a["q5"] = {"median_dom": m, "count": {k: len(v) for k, v in d.items()},
               "slowest": top(m), "fastest": top(m, highest=False)}

    ok = [r for r in scoped if r["tax_annual_amount"] is not None
          and 0 < r["tax_annual_amount"] < 0.1 * r["sale_price"]]
    tax = by(ok, "university", lambda r: r["tax_annual_amount"])
    pr = by(ok, "university", price)
    rate = {k: sum(tax[k]) / sum(pr[k]) for k in tax}
    totals = {k: len(v) for k, v in by(scoped, "university", price).items()}
    a["q6"] = {"tax_rate": rate, "count_used": {k: len(v) for k, v in tax.items()},
               "count_left_out": {k: totals[k] - len(tax.get(k, [])) for k in totals},
               "highest": top(rate), "lowest": top(rate, highest=False)}

    def clamp(low, high):
        low, high = max(low, PRICE_MIN), min(high, PRICE_MAX)
        return [low, high] if low <= high else None

    def q7(beds):
        p = by([r for r in scoped if r["beds"] == beds], "city", price)
        m = {k: median(v) for k, v in p.items()}
        return {"beds": beds, "median_price": m, "count": {k: len(v) for k, v in p.items()},
                "lowest": top(m, highest=False)}

    def q8(low, high):
        rng = clamp(low, high)
        sel = [r for r in rows if rng and rng[0] <= r["sale_price"] <= rng[1]
               and r["days_on_market"] is not None]
        d = by(sel, "city", lambda r: r["days_on_market"])
        m = {k: median(v) for k, v in d.items()}
        return {"range": rng, "median_dom": m, "count": {k: len(v) for k, v in d.items()},
                "shortest": top(m, highest=False)}

    def q9(city, year):
        per = {f"{n:02d}": 0 for n in range(1, 13)}
        for r in rows:
            if r["city"] == city and r["sale_date"] and r["sale_date"][:4] == str(year):
                per[r["sale_date"][5:7]] += 1
        total = sum(per.values())
        return {"city": city, "year": int(year), "sales_per_month": per, "total": total,
                "busiest_month": top(per) if total else []}

    def q10(university, max_budget, min_beds):
        rng = clamp(PRICE_MIN, max_budget)
        miles = [r["miles_to_campus"] for r in rows if rng and r["university"] == university
                 and rng[0] <= r["sale_price"] <= rng[1] and r["beds"] >= min_beds]
        return {"university": university, "max_budget": max_budget, "min_beds": min_beds,
                "budget_used": rng[1] if rng else None, "count": len(miles),
                "median_miles": median(miles) if miles else None}

    fns = {"q7": q7, "q8": q8, "q9": q9, "q10": q10}
    for q, settings in answer_key.EXAMPLES.items():
        a[q] = [fns[q](**s) for s in settings]

    feature = {"garage": lambda r: None if r["garage_spaces"] is None else r["garage_spaces"] >= 1,
               "basement": lambda r: None if r["has_basement"] is None else r["has_basement"] == 1,
               "fireplace": lambda r: None if r["has_fireplace"] is None else r["has_fireplace"] == 1}
    wanted = {"yes": True, "no": False, "unknown": None}

    def explore(area=None, year=None, beds=None, price_min=None, price_max=None,
                miles_min=None, miles_max=None, garage="any", basement="any", fireplace="any"):
        lo = max(PRICE_MIN, PRICE_MIN if price_min is None else price_min)
        hi = min(PRICE_MAX, PRICE_MAX if price_max is None else price_max)
        settings = {"garage": garage, "basement": basement, "fireplace": fireplace}

        def keep(r):
            if not lo <= r["sale_price"] <= hi:
                return False
            if area and r["university" if area.startswith("u:") else "city"] != area[2:]:
                return False
            if year and not (r["sale_date"] and r["sale_date"][:4] == str(year)):
                return False
            if beds is not None and not (r["beds"] >= 6 if beds == "6+" else r["beds"] == int(beds)):
                return False
            if miles_min is not None and r["miles_to_campus"] < miles_min:
                return False
            if miles_max is not None and r["miles_to_campus"] > miles_max:
                return False
            return all(v == "any" or feature[k](r) is wanted[v] for k, v in settings.items())

        def summary(rs):
            dom = [r["days_on_market"] for r in rs if r["days_on_market"] is not None]
            return {"sales": len(rs),
                    "median_price": median([r["sale_price"] for r in rs]) if rs else None,
                    "median_dom": median(dom) if dom else None, "dom_count": len(dom),
                    "median_miles": median([r["miles_to_campus"] for r in rs]) if rs else None}

        sel = [r for r in rows if keep(r)]
        out = summary(sel)
        out["per_city"] = {k: summary(v) for k, v in by(sel, "city", lambda r: r).items()}
        return out

    a["explore"] = [explore(**f) for f in answer_key.EXPLORE_EXAMPLES]
    a["city_locations"] = {k: [median(by(rows, "city", lambda r: r["latitude"])[k]),
                               median(by(rows, "city", lambda r: r["longitude"])[k])]
                           for k in by(rows, "city", price)}

    # Insights, part 1: all rows versus the price rule.
    def stats(ps):
        return {"count": len(ps), "mean": mean(ps), "median": median(ps)}
    allp = [r["sale_price"] for r in rows]
    c = a["q2"]["largest_gap"][0]
    md_s = {k: median(v) for k, v in by(scoped, "city", price).items()}
    gap_s = {k: (ms[k] - md_s[k]) / md_s[k] for k in ms}
    cz = a["q2"]["cause"]
    a["insights"] = {
        "excluded": {"total": sum(1 for x in allp if not PRICE_MIN <= x <= PRICE_MAX),
                     "under": sum(1 for x in allp if x < PRICE_MIN),
                     "under_1000": sum(1 for x in allp if x < 1000),
                     "zero": sum(1 for x in allp if x == 0),
                     "over": sum(1 for x in allp if x > PRICE_MAX), "max_price": max(allp)},
        "overall": {"all_rows": stats(allp), "price_rule": stats([r["sale_price"] for r in scoped])},
        "city": c,
        "city_all_rows": dict(stats(by(rows, "city", price)[c]), gap=gap[c]),
        "city_price_rule": dict(stats(by(scoped, "city", price)[c]), gap=gap_s[c]),
        "top_sale": {"price": cz["top_price"], "mean_raised_by": cz["mean_raised_by_top"],
                     "gap_without": cz["gap_without_top"], "largest_gap_without": cz["largest_without_top"]},
        "largest_gap_price_rule": top(gap_s),
        "largest_gap_price_rule_value": max(gap_s.values()),
        "rank_changes": {k: [ra[k], rs[k]] for k in a["q3"]["changes"]},
        "mean_by_city": {k: [mn[k], ms[k]] for k in sorted(mn)},
    }
    return a


def compare(label, expected, actual):
    """Compare two answers; floats may differ by rounding in the last digits."""
    if isinstance(expected, dict) and isinstance(actual, dict):
        if sorted(expected) != sorted(actual):
            failures.append(f"{label}: keys differ: answer_key {sorted(expected)} != JSON {sorted(actual)}")
            return
        for k in expected:
            compare(f"{label}/{k}", expected[k], actual[k])
    elif isinstance(expected, list) and isinstance(actual, list):
        if len(expected) != len(actual):
            failures.append(f"{label}: answer_key {expected!r} != JSON {actual!r}")
            return
        for i, (e, g) in enumerate(zip(expected, actual)):
            compare(f"{label}[{i}]", e, g)
    elif isinstance(expected, float) or isinstance(actual, float):
        if expected is None or actual is None or abs(expected - actual) > 1e-9 * max(1, abs(expected)):
            failures.append(f"{label}: answer_key {expected!r} != JSON {actual!r}")
    elif expected != actual:
        failures.append(f"{label}: answer_key {expected!r} != JSON {actual!r}")


def main():
    con = sqlite3.connect(f"file:{SQLITE}?mode=ro", uri=True)
    data = json.loads(JSON_FILE.read_text(encoding="utf-8"))

    # Every listing_id from SQLite is in the JSON exactly once, and nothing else.
    sql_ids = sorted(r[0] for r in con.execute("SELECT listing_id FROM home_sales"))
    json_ids = sorted(data["columns"]["listing_id"])
    check("listing_id set", sql_ids, json_ids)
    check("listing_id unique", len(json_ids), len(set(json_ids)))
    check("row_count", len(sql_ids), data["row_count"])
    for name, values in data["columns"].items():
        check(f"length of column {name}", data["row_count"], len(values))

    check_fields(con, data)

    unis = [r[0] for r in con.execute("SELECT DISTINCT university FROM home_sales ORDER BY 1")]
    check("universities", unis, data["universities"])

    print(f"{'Selection':50} {'sales':>6} {'price':>6} {'excl':>4} {'med $':>9} "
          f"{'DOM':>6} {'skip':>5} {'medDOM':>6} {'miles':>5} {'noSD':>4}")
    for uni in [None] + unis:
        label = uni or "All"
        exp = figures_from_sqlite(con, uni)
        got = figures_from_json(data, uni)
        for key in exp:
            check(f"{label} / {key}", exp[key], got[key])
        print(f"{label:50} {exp['sales']:>6} {exp['price_rows']:>6} {exp['price_excluded']:>4} "
              f"{exp['median_price']:>9} {exp['dom_rows']:>6} {exp['dom_skipped']:>5} "
              f"{exp['median_dom']:>6} {exp['median_miles']:>5} {exp['no_sale_date']:>4}")

    # Q1 to Q10: answer_key.py (SQLite + SQL) against the JSON (Python only).
    expected = answer_key.all_answers(con)
    got = json_answers(data)
    for q in expected:
        before = len(failures)
        compare(q.upper(), expected[q], got[q])
        print(f"{q.upper():>4}: {'matches' if len(failures) == before else 'DIFFERS'}")

    if failures:
        print(f"\nFAILED: {len(failures)} difference(s)")
        for line in failures[:50]:
            print("  " + line)
        sys.exit(1)
    print("\nOK: every field, dashboard figure and Q1-Q10 answer matches between "
          "SQLite (answer_key.py) and data/dashboard_data.json")


if __name__ == "__main__":
    main()
