// Q1 to Q10 for "Which college town is the best deal?"
// Every answer is computed in the browser from data/dashboard_data.json.
// The rules match scripts/answer_key.py, which computes the same answers from
// the SQLite file; scripts/check_dashboard.py and the browser test compare them.
//
// Rules: price scope $10,000 to $5,000,000 (both ends included) everywhere
// except Q2, Q3 and Q9 (all rows; Q3 compares both). City = "City, ST".
// Campus area = university. Days on market = contract date minus list date,
// skipping rows without both (stored as days_on_market, null when skipped).
// Year and month come from sale_date. Medians unless a question says mean.
// Ranges and limits include their end values. Ties are reported.

(function () {
  "use strict";

  var DATA_URL = "data/dashboard_data.json";
  var PRICE_MIN = 10000;
  var PRICE_MAX = 5000000;
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July",
    "August", "September", "October", "November", "December"];

  // Settings live in the page address (?q7b=3&...) so a copied link restores
  // the same view. Shared with assets/explore.js.
  window.siteUrl = window.siteUrl || {
    get: function (key) { return new URLSearchParams(window.location.search).get(key); },
    set: function (pairs) {
      var url = new URL(window.location.href);
      Object.keys(pairs).forEach(function (k) {
        var v = pairs[k];
        if (v === null || v === undefined || v === "") url.searchParams.delete(k);
        else url.searchParams.set(k, v);
      });
      window.history.replaceState(null, "", url);
    }
  };

  // Dollar boxes (Q8, Q10 and Explore) are text boxes that show commas,
  // such as 10,000 and 5,000,000. The scripts and the page address use the
  // plain number: parse("10,000") is "10000". Shared with assets/explore.js.
  window.siteMoney = window.siteMoney || {
    parse: function (text) { return String(text).replace(/[\s,$]/g, ""); },
    format: function (text) {
      var plain = this.parse(text);
      if (!/^\d+(\.\d+)?$/.test(plain)) return String(text).trim();
      return Number(plain).toLocaleString("en-US", { maximumFractionDigits: 2 });
    },
    // Shows commas when the visitor leaves the box (not while typing).
    attach: function (el) {
      var self = this;
      el.value = self.format(el.value);
      el.addEventListener("change", function () { el.value = self.format(el.value); });
    }
  };

  // One download, shared with assets/explore.js (the Explore section).
  window.siteDataPromise = window.siteDataPromise || fetch(DATA_URL).then(function (r) {
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.json();
  });

  // Shorter campus names for chart labels only; written answers use full names.
  var SHORT = {
    "Purdue University": "Purdue",
    "The Pennsylvania State University": "Penn State",
    "The University of Iowa": "Iowa",
    "The University of North Carolina at Chapel Hill": "UNC Chapel Hill",
    "University of California, Davis": "UC Davis",
    "University of Florida": "Florida",
    "University of Georgia": "Georgia",
    "University of Illinois Urbana-Champaign": "Illinois",
    "University of Michigan": "Michigan",
    "University of Virginia": "Virginia",
    "University of Wisconsin-Madison": "Wisconsin"
  };
  function shortName(u) { return SHORT[u] || u; }

  var siteUrl = window.siteUrl;

  // ---------- Formatting ----------
  var intFmt = new Intl.NumberFormat("en-US");
  var moneyFmt = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  var compactMoney = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 });
  var oneDec = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
  var oneDecFixed = new Intl.NumberFormat("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  function money(x) { return moneyFmt.format(x); }
  function count(n, one, many) { return intFmt.format(n) + " " + (n === 1 ? one : many); }
  function pct1(x) { return oneDecFixed.format(x) + "%"; }          // 32.8%
  function pct2(x) { return x.toFixed(2) + "%"; }                   // 1.93%
  function signedPct1(x) { return (x > 0 ? "+" : x < 0 ? "−" : "") + oneDecFixed.format(Math.abs(x)) + "%"; }
  function days(x) { return oneDec.format(x) + (x === 1 ? " day" : " days"); }
  function miles(x) { return oneDecFixed.format(x) + " mi"; }
  function ordinal(n) {
    var s = ["th", "st", "nd", "rd"], v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  }
  function listJoin(items) {
    if (items.length <= 1) return items.join("");
    return items.slice(0, -1).join(", ") + " and " + items[items.length - 1];
  }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }
  function b(s) { return "<strong>" + esc(s) + "</strong>"; }

  // ---------- Statistics ----------
  function median(values) {
    if (!values.length) return null;
    var s = values.slice().sort(function (a, c) { return a - c; });
    var mid = Math.floor(s.length / 2);
    return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  }
  function mean(values) {
    var t = 0;
    for (var i = 0; i < values.length; i++) t += values[i];
    return t / values.length;
  }
  function sortedKeys(obj) { return Object.keys(obj).sort(); }  // code-point order, as in Python
  function ties(obj, highest) {
    var keys = sortedKeys(obj);
    if (!keys.length) return [];
    var best = keys.reduce(function (m, k) {
      return highest ? Math.max(m, obj[k]) : Math.min(m, obj[k]);
    }, highest ? -Infinity : Infinity);
    return keys.filter(function (k) { return obj[k] === best; });
  }
  function rank(obj) {
    var out = {};
    Object.keys(obj).forEach(function (k) {
      var higher = 0;
      Object.keys(obj).forEach(function (j) { if (obj[j] > obj[k]) higher++; });
      out[k] = higher + 1;
    });
    return out;
  }
  function groupBy(rows, key, value) {
    var out = {};
    rows.forEach(function (r) { (out[r[key]] = out[r[key]] || []).push(value(r)); });
    return out;
  }
  function mapValues(obj, fn) {
    var out = {};
    Object.keys(obj).forEach(function (k) { out[k] = fn(obj[k], k); });
    return out;
  }
  function lengths(obj) { return mapValues(obj, function (v) { return v.length; }); }
  function inScope(r) { return r.price >= PRICE_MIN && r.price <= PRICE_MAX; }
  function scopeRange(low, high) {
    low = Math.max(low, PRICE_MIN);
    high = Math.min(high, PRICE_MAX);
    return low <= high ? [low, high] : null;
  }

  // ---------- Page helpers ----------
  function $(id) { return document.getElementById(id); }
  function cssVar(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }

  function setAnswer(q, html) { $(q + "-answer").innerHTML = html; }

  function showEmpty(q, message) {
    var empty = $(q + "-empty");
    var box = $(q + "-box");
    if (message) {
      empty.textContent = message;
      empty.hidden = false;
      box.hidden = true;
    } else {
      empty.hidden = true;
      box.hidden = false;
    }
    // With nothing to chart, the chart's title is hidden too.
    var title = $(q + "-chart-title");
    if (title) title.hidden = !!message;
  }

  // A cell or heading with a short form shows the short form on phones only
  // (CSS switches .label-long and .label-short), so every table fits the
  // screen. Screen readers read the long form.
  function setText(el, text, short) {
    if (!short || short === String(text)) { el.textContent = text; return; }
    var long = document.createElement("span");
    long.className = "label-long";
    long.textContent = text;
    var sh = document.createElement("span");
    sh.className = "label-short";
    sh.setAttribute("aria-hidden", "true");
    sh.textContent = short;
    el.appendChild(long);
    el.appendChild(sh);
  }
  function area(u) { return { text: u, short: shortName(u) }; }

  function fillTable(id, headers, rows, highlightRows) {
    var table = $(id);
    table.textContent = "";
    var head = table.createTHead().insertRow();
    headers.forEach(function (h) {
      var th = document.createElement("th");
      th.scope = "col";
      setText(th, h.text, h.short);
      th.className = (h.num ? "num" : "") + (h.phoneHide ? " phone-hide" : "");
      head.appendChild(th);
    });
    var body = table.createTBody();
    rows.forEach(function (row, i) {
      var tr = body.insertRow();
      if (highlightRows && highlightRows[i]) tr.className = "is-answer";
      row.forEach(function (cell, k) {
        var td = tr.insertCell();
        if (cell !== null && typeof cell === "object") setText(td, cell.text, cell.short);
        else td.textContent = cell;
        td.className = (headers[k].num ? "num" : "") + (headers[k].phoneHide ? " phone-hide" : "");
      });
    });
  }

  // ---------- Charts ----------
  // Shared helpers (assets/charts.js): axes that end just past the data,
  // value labels on the answer bars, tooltips in the site style.
  var charts = {};
  var chartsAvailable = false;
  var SC = window.siteCharts;
  var axis = function (title, extra) { return SC.axis(title, extra); };
  function themeTooltips() { if (chartsAvailable) SC.theme(); }
  function narrowScreen() { return window.innerWidth < 600; }

  // Tick formats: never a raw number on an axis.
  var tickNum = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
  function tickPct(v) { return (v < 0 ? "−" : "") + tickNum.format(Math.abs(v)) + "%"; }
  function tickDays(v) { return intFmt.format(v) + (v === 1 ? " day" : " days"); }
  function tickCount(v) { return intFmt.format(v); }
  function tickMoney(v) { return (v < 0 ? "−" : "") + compactMoney.format(Math.abs(v)); }

  // A bar chart whose highlighted bars (the answer) use the accent color and
  // the rest a quiet color. The highlighted bars are labeled with their value.
  // spec: labels, values, highlight, format (value label), tick (axis format),
  // horizontal, valueTitle, categoryTitle, tooltip(i), histogram, integer, title.
  function drawBars(q, spec) {
    if (spec.title) $(q + "-chart-title").textContent = spec.title;
    if (!chartsAvailable) return;
    SC.theme();
    var box = $(q + "-box");
    if (spec.horizontal) box.style.height = Math.max(160, spec.labels.length * 28 + 80) + "px";
    var accent = cssVar("--accent"), quiet = cssVar("--quiet");
    var colors = spec.values.map(function (_, i) { return spec.highlight[i] ? accent : quiet; });
    var narrow = narrowScreen();
    var range = SC.valueRange(spec.values, { ticks: narrow ? 4 : (spec.horizontal ? 7 : 6), integer: spec.integer });
    var valueAxis = SC.applyRange(axis(spec.valueTitle), range, spec.tick || tickCount);
    // On a phone the city names label a horizontal chart themselves; the
    // rotated category title would only take width from the bars.
    var catAxis = axis(spec.horizontal && narrow ? "" : spec.categoryTitle, { grid: { display: false } });
    catAxis.ticks.color = cssVar("--text-primary");
    catAxis.ticks.autoSkip = false;
    if (!spec.horizontal) { catAxis.ticks.maxRotation = 0; catAxis.ticks.autoSkip = true; catAxis.ticks.autoSkipPadding = 6; }
    // Room for the value labels: beside a horizontal chart, above a column chart.
    var labelTexts = spec.format ? spec.values.filter(function (_, i) { return spec.highlight[i]; }).map(spec.format) : [];
    var room = SC.labelRoom(labelTexts, spec.horizontal);
    // Tooltip text is built now, while this question's data is in scope (the
    // callers reuse their variables for the next question).
    var tipTitles = spec.labels.map(function (l, i) { return spec.tooltipTitle ? spec.tooltipTitle(i) : l; });
    var tipLines = spec.values.map(function (_, i) { return SC.wrap(spec.tooltip(i)); });

    var config = {
      type: "bar",
      data: {
        labels: spec.labels,
        datasets: [{
          data: spec.values, highlight: spec.highlight, format: spec.format, backgroundColor: colors,
          hoverBackgroundColor: colors,
          borderRadius: spec.histogram ? 2 : 4, borderSkipped: "start",
          maxBarThickness: spec.histogram ? undefined : 22,
          categoryPercentage: spec.histogram ? 1 : 0.8,
          barPercentage: spec.histogram ? 0.94 : 0.9
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false, animation: false,
        indexAxis: spec.horizontal ? "y" : "x",
        layout: { padding: spec.horizontal ? { right: room, left: 2 } : { top: room, right: 4 } },
        scales: spec.horizontal ? { x: valueAxis, y: catAxis } : { x: catAxis, y: valueAxis },
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: {
            title: function (items) { return tipTitles[items[0].dataIndex]; },
            label: function (item) { return tipLines[item.dataIndex]; }
          } }
        }
      },
      plugins: [SC.valueLabels]
    };
    if (charts[q]) charts[q].destroy();
    charts[q] = new Chart($(q + "-chart"), config);
  }

  // ---------- Data ----------
  var rows = [];
  var info = {};

  function prepare(data) {
    var c = data.columns;
    for (var i = 0; i < data.row_count; i++) {
      rows.push({
        city: data.cities[c.city[i]],
        uni: data.universities[c.university[i]],
        price: c.sale_price[i],
        date: c.sale_date[i],
        dom: c.days_on_market[i],
        beds: c.beds[i],
        miles: c.miles_to_campus[i],
        tax: c.tax_annual_amount[i],
        hasGarage: c.has_garage[i],
        spaces: c.garage_spaces[i]
      });
    }
    var dates = c.sale_date.filter(function (d) { return d !== null; }).sort();
    info = {
      total: data.row_count,
      cities: data.cities.slice(),
      universities: data.universities.slice(),
      firstDate: dates[0],
      lastDate: dates[dates.length - 1],
      years: Array.from(new Set(dates.map(function (d) { return d.slice(0, 4); }))).sort(),
      beds: Array.from(new Set(rows.filter(inScope).map(function (r) { return r.beds; })))
        .sort(function (a, c2) { return a - c2; })
    };
  }

  function longDate(iso) {
    var p = iso.split("-");
    return Number(p[2]) + " " + MONTHS[Number(p[1]) - 1] + " " + p[0];
  }

  // ---------- Q1 to Q6: whole dataset, never filtered ----------
  function computeFixed() {
    var scoped = rows.filter(inScope);
    var price = function (r) { return r.price; };
    var a = {};

    var p = groupBy(scoped, "city", price);
    var m = mapValues(p, median);
    a.q1 = { median_price: m, count: lengths(p), highest: ties(m, true) };

    p = groupBy(rows, "city", price);
    var mn = mapValues(p, mean), md = mapValues(p, median);
    var gap = mapValues(p, function (_, k) { return (mn[k] - md[k]) / md[k]; });
    a.q2 = { mean_price: mn, median_price: md, gap: gap, count: lengths(p), largest_gap: ties(gap, true) };
    // What causes the largest gap: its single highest sale, and its sales over
    // $5,000,000 (the same figures as "cause" in scripts/answer_key.py).
    if (a.q2.largest_gap.length) {
      var gc = a.q2.largest_gap[0];
      var ps = p[gc].slice().sort(function (x, y) { return x - y; });
      var rest = ps.slice(0, -1), topPrice = ps[ps.length - 1];
      var kept = ps.filter(function (x) { return x <= PRICE_MAX; });
      var gapRest = (mean(rest) - median(rest)) / median(rest);
      var others = {};
      Object.keys(gap).forEach(function (k) { others[k] = k === gc ? gapRest : gap[k]; });
      a.q2.cause = {
        city: gc, top_price: topPrice, top_share_of_total: topPrice / ps.reduce(function (t, x) { return t + x; }, 0),
        is_dataset_max: topPrice === rows.reduce(function (mx, r) { return Math.max(mx, r.price); }, 0),
        mean_without_top: mean(rest), median_without_top: median(rest), gap_without_top: gapRest,
        mean_raised_by_top: mn[gc] - mean(rest),
        over_scope_prices: ps.filter(function (x) { return x > PRICE_MAX; }).reverse(),
        mean_without_over_scope: mean(kept),
        gap_without_over_scope: (mean(kept) - median(kept)) / median(kept),
        largest_without_top: ties(others, true)
      };
    }

    var ms = mapValues(groupBy(scoped, "city", price), mean);
    var ra = rank(mn), rs = rank(ms);
    var changes = {};
    sortedKeys(ra).forEach(function (k) { if (ra[k] !== rs[k]) changes[k] = ra[k] - rs[k]; });
    a.q3 = { mean_all_rows: mn, mean_price_scope: ms, rank_all_rows: ra, rank_price_scope: rs, changes: changes };

    var q4 = {};
    ["2024", "2025"].forEach(function (y) {
      var g = groupBy(scoped.filter(function (r) { return r.date && r.date.slice(0, 4) === y; }), "uni", price);
      q4["median_" + y] = mapValues(g, median);
      q4["count_" + y] = lengths(g);
    });
    var areas = sortedKeys(q4.median_2024).filter(function (u) { return u in q4.median_2025; });
    var pct = {};
    areas.forEach(function (u) { pct[u] = (q4.median_2025[u] - q4.median_2024[u]) / q4.median_2024[u] * 100; });
    q4.pct_change = pct;
    q4.largest = ties(pct, true);
    q4.decreases = areas.filter(function (u) { return pct[u] < 0; });
    a.q4 = q4;

    var d = groupBy(scoped.filter(function (r) { return r.dom !== null; }), "uni", function (r) { return r.dom; });
    m = mapValues(d, median);
    a.q5 = { median_dom: m, count: lengths(d), slowest: ties(m, true), fastest: ties(m, false) };

    var ok = scoped.filter(function (r) { return r.tax !== null && r.tax > 0 && r.tax < 0.1 * r.price; });
    var tax = groupBy(ok, "uni", function (r) { return r.tax; });
    var pr = groupBy(ok, "uni", price);
    var sum = function (v) { return v.reduce(function (s, x) { return s + x; }, 0); };
    var rate = mapValues(tax, function (v, k) { return sum(v) / sum(pr[k]); });
    var totals = lengths(groupBy(scoped, "uni", price));
    a.q6 = {
      tax_rate: rate, count_used: lengths(tax),
      count_left_out: mapValues(totals, function (n, k) { return n - (tax[k] ? tax[k].length : 0); }),
      highest: ties(rate, true), lowest: ties(rate, false)
    };
    a.meta = { scoped: scoped.length, total: rows.length };
    return a;
  }

  function byValue(obj, desc) {
    return sortedKeys(obj).sort(function (x, y) { return desc ? obj[y] - obj[x] : obj[x] - obj[y]; });
  }
  function isIn(list) { return function (k) { return list.indexOf(k) >= 0; }; }

  function renderFixed(a) {
    var n = a.meta;
    // Q1
    var q = a.q1, top = q.highest;
    setAnswer("q1", (top.length > 1 ? listJoin(top.map(b)) + " tie for the highest median sale price, " :
      b(top[0]) + " has the highest median sale price: ") + b(money(q.median_price[top[0]])) +
      ", from " + count(q.count[top[0]], "sale", "sales") + ". The lowest is " +
      listJoin(ties(q.median_price, false).map(b)) + " at " + money(q.median_price[ties(q.median_price, false)[0]]) + ".");
    $("q1-scope").textContent = "Price scope: " + count(n.scoped, "sale", "sales") + " from $10,000 to $5,000,000.";
    var order = byValue(q.median_price, true);
    drawBars("q1", {
      horizontal: true, labels: order, values: order.map(function (k) { return q.median_price[k]; }),
      highlight: order.map(isIn(top)), format: money, tick: tickMoney,
      valueTitle: "Median sale price (US dollars)", categoryTitle: "City",
      title: "Median sale price by city, highest first",
      tooltip: function (i) { return "Median " + money(q.median_price[order[i]]) + " (" + count(q.count[order[i]], "sale", "sales") + ")"; }
    });
    fillTable("q1-table", [{ text: "City" }, { text: "Median sale price", short: "Median price", num: true }, { text: "Sales", num: true }],
      order.map(function (k) { return [k, money(q.median_price[k]), intFmt.format(q.count[k])]; }), order.map(isIn(top)));

    // Q2
    q = a.q2; top = q.largest_gap;
    setAnswer("q2", listJoin(top.map(b)) + (top.length > 1 ? " tie: their" : ": its") +
      " mean sale price, " + b(money(q.mean_price[top[0]])) + ", is " + b(pct1(q.gap[top[0]] * 100)) +
      " above the median, " + b(money(q.median_price[top[0]])) + ", across all " +
      count(q.count[top[0]], "sale", "sales") + ". " + causeText(q));
    $("q2-scope").textContent = "All rows: " + count(n.total, "sale", "sales") + ", including the prices the price scope leaves out. Gap = (mean − median) ÷ median.";
    order = byValue(q.gap, true);
    drawBars("q2", {
      horizontal: true, labels: order, values: order.map(function (k) { return q.gap[k] * 100; }),
      highlight: order.map(isIn(top)), format: pct1, tick: tickPct,
      valueTitle: "Mean above median (% of the median)", categoryTitle: "City",
      title: "How far each city's mean sale price is above its median, all rows",
      tooltip: function (i) { var k = order[i]; return "Mean " + money(q.mean_price[k]) + ", median " + money(q.median_price[k]) + ": " + pct1(q.gap[k] * 100); }
    });
    fillTable("q2-table", [{ text: "City" }, { text: "Mean", num: true }, { text: "Median", num: true }, { text: "Gap", num: true }, { text: "Sales", num: true }],
      order.map(function (k) { return [k, money(q.mean_price[k]), money(q.median_price[k]), pct1(q.gap[k] * 100), intFmt.format(q.count[k])]; }),
      order.map(isIn(top)));

    // Q3
    q = a.q3;
    var changed = sortedKeys(q.changes);
    var moves = changed.sort(function (x, y) { return q.rank_all_rows[x] - q.rank_all_rows[y]; }).map(function (k) {
      var d = q.changes[k];
      return b(k) + " moves " + (d > 0 ? "up " : "down ") + count(Math.abs(d), "place", "places") +
        ", from " + ordinal(q.rank_all_rows[k]) + " (" + money(q.mean_all_rows[k]) + ") to " +
        ordinal(q.rank_price_scope[k]) + " (" + money(q.mean_price_scope[k]) + ")";
    });
    setAnswer("q3", changed.length ?
      "Yes, for " + b(count(changed.length, "city", "cities")) + ". With the price scope, " +
      (moves.length > 1 ? moves.slice(0, -1).join("; ") + "; and " + moves[moves.length - 1] : moves.join("")) +
      ". The other " + count(Object.keys(q.rank_all_rows).length - changed.length, "city keeps its", "cities keep their") + " rank." :
      "No. Every city keeps its rank.");
    $("q3-scope").textContent = "Mean sale price, ranked 1 (highest) to " + Object.keys(q.rank_all_rows).length +
      ": all " + intFmt.format(n.total) + " sales against the " + intFmt.format(n.scoped) + " in the price scope.";
    drawSlope(q, changed);
    order = byValue(q.rank_all_rows, false);
    fillTable("q3-table", [{ text: "City" }, { text: "Rank, all rows", short: "Rank all", num: true }, { text: "Mean, all rows", short: "Mean all", num: true },
      { text: "Rank, price scope", short: "Rank scope", num: true }, { text: "Mean, price scope", short: "Mean scope", num: true }, { text: "Change", num: true, phoneHide: true }],
      order.map(function (k) {
        var d = q.changes[k];
        return [k, q.rank_all_rows[k], money(q.mean_all_rows[k]), q.rank_price_scope[k], money(q.mean_price_scope[k]),
          d ? (d > 0 ? "up " : "down ") + Math.abs(d) : "same"];
      }), order.map(isIn(changed)));

    // Q4
    q = a.q4;
    var areaText = function (u) {
      return b(u) + " (" + signedPct1(q.pct_change[u]) + ", " + money(q.median_2024[u]) + " to " + money(q.median_2025[u]) + ")";
    };
    setAnswer("q4", listJoin(q.largest.map(function (u) { return b(u); })) + " had the largest increase: its median sale price rose " +
      b(pct1(q.pct_change[q.largest[0]])) + ", from " + b(money(q.median_2024[q.largest[0]])) + " in 2024 to " +
      b(money(q.median_2025[q.largest[0]])) + " in 2025. " +
      (q.decreases.length ? "The median fell in " + count(q.decreases.length, "area", "areas") + ": " + listJoin(q.decreases.map(areaText)) + "." :
        "No campus area's median fell."));
    $("q4-scope").textContent = "Price scope, by the year the sale closed. Change = (2025 median − 2024 median) ÷ 2024 median.";
    order = byValue(q.pct_change, true);
    var q4ans = q.largest.concat(q.decreases);
    drawBars("q4", {
      horizontal: true, labels: order.map(shortName), values: order.map(function (u) { return q.pct_change[u]; }),
      highlight: order.map(isIn(q4ans)), format: signedPct1, tick: tickPct,
      valueTitle: "Change in median sale price, 2024 to 2025 (%)", categoryTitle: "Campus area",
      title: "Change in median sale price from 2024 to 2025, by campus area",
      tooltipTitle: function (i) { return order[i]; },
      tooltip: function (i) { var u = order[i]; return money(q.median_2024[u]) + " → " + money(q.median_2025[u]) + " (" + signedPct1(q.pct_change[u]) + ")"; }
    });
    fillTable("q4-table", [{ text: "Campus area" }, { text: "2024 median", short: "2024", num: true }, { text: "2025 median", short: "2025", num: true },
      { text: "Change", num: true }, { text: "Sales 2024", short: "Sales '24", num: true }, { text: "Sales 2025", short: "Sales '25", num: true }],
      order.map(function (u) { return [area(u), money(q.median_2024[u]), money(q.median_2025[u]), signedPct1(q.pct_change[u]),
        intFmt.format(q.count_2024[u]), intFmt.format(q.count_2025[u])]; }), order.map(isIn(q4ans)));

    // Q5
    q = a.q5;
    var dayText = function (list) {
      return (list.length > 1 ? "a " + list.length + "-way tie between " : "") + listJoin(list.map(b)) +
        ", at " + b(days(q.median_dom[list[0]]));
    };
    setAnswer("q5", "Slowest: " + dayText(q.slowest) + " (" + count(q.count[q.slowest[0]], "sale", "sales") + "). Fastest: " +
      dayText(q.fastest) + ".");
    $("q5-scope").textContent = "Price scope, sales with both a list date and a contract date. Days on market = contract date − list date.";
    order = byValue(q.median_dom, true);
    var q5ans = q.slowest.concat(q.fastest);
    drawBars("q5", {
      horizontal: true, labels: order.map(shortName), values: order.map(function (u) { return q.median_dom[u]; }),
      highlight: order.map(isIn(q5ans)), format: days, tick: tickDays,
      valueTitle: "Median days on market", categoryTitle: "Campus area",
      title: "Median days on market by campus area, slowest first",
      tooltipTitle: function (i) { return order[i]; },
      tooltip: function (i) { var u = order[i]; return days(q.median_dom[u]) + " (" + count(q.count[u], "sale", "sales") + ")"; }
    });
    fillTable("q5-table", [{ text: "Campus area" }, { text: "Median days on market", short: "Median days", num: true }, { text: "Sales used", num: true }],
      order.map(function (u) { return [area(u), days(q.median_dom[u]), intFmt.format(q.count[u])]; }), order.map(isIn(q5ans)));

    // Q6
    q = a.q6;
    var left = Object.keys(q.count_left_out).reduce(function (s, k) { return s + q.count_left_out[k]; }, 0);
    setAnswer("q6", "Highest: " + listJoin(q.highest.map(b)) + ", where yearly property tax adds up to " + b(pct2(q.tax_rate[q.highest[0]] * 100)) +
      " of sale prices. Lowest: " + listJoin(q.lowest.map(b)) + ", at " + b(pct2(q.tax_rate[q.lowest[0]] * 100)) + ".");
    $("q6-scope").textContent = "Total annual tax ÷ total sale price, using price-scope sales with a tax above $0 and below 10% of the sale price (" +
      count(left, "sale", "sales") + " left out).";
    order = byValue(q.tax_rate, true);
    var q6ans = q.highest.concat(q.lowest);
    drawBars("q6", {
      horizontal: true, labels: order.map(shortName), values: order.map(function (u) { return q.tax_rate[u] * 100; }),
      highlight: order.map(isIn(q6ans)), format: pct2, tick: tickPct,
      valueTitle: "Total tax ÷ total sale price (%)", categoryTitle: "Campus area",
      title: "Yearly property tax as a share of sale price, by campus area",
      tooltipTitle: function (i) { return order[i]; },
      tooltip: function (i) { var u = order[i]; return pct2(q.tax_rate[u] * 100) + " (" + count(q.count_used[u], "sale", "sales") + ")"; }
    });
    fillTable("q6-table", [{ text: "Campus area" }, { text: "Tax ÷ price", num: true }, { text: "Sales used", num: true }, { text: "Left out", num: true }],
      order.map(function (u) { return [area(u), pct2(q.tax_rate[u] * 100), intFmt.format(q.count_used[u]), intFmt.format(q.count_left_out[u])]; }),
      order.map(isIn(q6ans)));
  }

  // Q3: a slope chart, rank with all rows (left) against rank with the price scope (right).
  function drawSlope(q, changed) {
    if (!chartsAvailable) return;
    SC.theme();
    var cities = sortedKeys(q.rank_all_rows);
    var n = cities.length;
    $("q3-box").style.height = (n * 26 + 90) + "px";
    var accent = cssVar("--accent"), quiet = cssVar("--quiet");
    var atRank = function (key) {
      return function (value) {
        return cities.filter(function (c) { return q[key][c] === value; }).join(" / ");
      };
    };
    var narrow = window.innerWidth < 600;
    var yAxis = function (position, key) {
      var a = axis(position === "left" ? "Rank with all rows (1 = highest mean)" : "Rank and city with the price scope",
        { type: "linear", position: position, reverse: true, min: 1, max: n, offset: false });
      a.ticks.stepSize = 1;
      a.ticks.autoSkip = false;
      a.ticks.color = cssVar("--text-primary");
      // On a phone there is room for names on one side only: ranks on the
      // left, rank and city (price scope) on the right.
      a.ticks.callback = function (v) {
        return narrow && position === "left" ? String(v) : v + ". " + atRank(key)(v);
      };
      a.grid = { display: false };
      return a;
    };
    var datasets = cities.map(function (c) {
      var hit = changed.indexOf(c) >= 0;
      return {
        label: c, data: [q.rank_all_rows[c], q.rank_price_scope[c]],
        borderColor: hit ? accent : quiet, backgroundColor: hit ? accent : quiet,
        borderWidth: hit ? 3 : 1.5, pointRadius: hit ? 4 : 2.5, pointHoverRadius: 6,
        order: hit ? 0 : 1, yAxisID: "y"
      };
    });
    if (charts.q3) charts.q3.destroy();
    charts.q3 = new Chart($("q3-chart"), {
      type: "line",
      data: { labels: ["All rows", "Price scope"], datasets: datasets },
      options: {
        responsive: true, maintainAspectRatio: false, animation: false,
        layout: { padding: { top: 8, bottom: 8 } },
        interaction: { mode: "nearest", intersect: true },
        scales: {
          x: axis("Sales used for the mean sale price", { offset: false, grid: { color: cssVar("--grid") } }),
          // Chart.js gives each side axis at most a quarter of the width when
          // there are two, so on a phone only the right-hand names are shown.
          y: Object.assign(yAxis("left", "rank_all_rows"), { display: !narrow }),
          y2: Object.assign(yAxis("right", "rank_price_scope"), { grid: { display: false } })
        },
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: {
            title: function (items) { return items[0].dataset.label; },
            label: function (item) {
              var c = item.dataset.label;
              return [ordinal(q.rank_all_rows[c]) + " with all rows (" + money(q.mean_all_rows[c]) + ")",
                ordinal(q.rank_price_scope[c]) + " with the price scope (" + money(q.mean_price_scope[c]) + ")"];
            }
          } }
        }
      }
    });
    // The right axis needs a dataset to draw; reuse the scale range without one.
    charts.q3.options.scales.y2.min = 1;
    charts.q3.options.scales.y2.max = n;
    charts.q3.options.scales.y2.display = true;
    charts.q3.update("none");
  }

  // ---------- Q7 to Q10: computed for the visitor's settings ----------
  function q7(beds) {
    var g = groupBy(rows.filter(function (r) { return inScope(r) && r.beds === beds; }), "city", function (r) { return r.price; });
    var m = mapValues(g, median);
    return { beds: beds, median_price: m, count: lengths(g), lowest: ties(m, false) };
  }

  function q8(low, high) {
    var rng = scopeRange(low, high);
    var g = rng ? groupBy(rows.filter(function (r) {
      return r.price >= rng[0] && r.price <= rng[1] && r.dom !== null;
    }), "city", function (r) { return r.dom; }) : {};
    var m = mapValues(g, median);
    return { range: rng, median_dom: m, count: lengths(g), shortest: ties(m, false) };
  }

  function q9(city, year) {
    var per = {};
    for (var mth = 1; mth <= 12; mth++) per[(mth < 10 ? "0" : "") + mth] = 0;
    rows.forEach(function (r) {
      if (r.city === city && r.date && r.date.slice(0, 4) === String(year)) per[r.date.slice(5, 7)]++;
    });
    var total = sortedKeys(per).reduce(function (s, k) { return s + per[k]; }, 0);
    return { city: city, year: Number(year), sales_per_month: per, total: total, busiest_month: total ? ties(per, true) : [] };
  }

  function q10(university, maxBudget, minBeds) {
    var rng = scopeRange(PRICE_MIN, maxBudget);
    var m = rng ? rows.filter(function (r) {
      return r.uni === university && r.price >= rng[0] && r.price <= rng[1] && r.beds >= minBeds;
    }).map(function (r) { return r.miles; }) : [];
    return { university: university, max_budget: maxBudget, min_beds: minBeds, budget_used: rng ? rng[1] : null,
      count: m.length, median_miles: median(m), miles: m };
  }

  // Reads a number input: blank means "no limit" (the fallback value).
  function readNumber(id, fallback) {
    var el = $(id);
    var plain = window.siteMoney.parse(el.value);
    var v = plain === "" ? fallback : Number(plain);
    return isFinite(v) || v === Infinity ? v : fallback;
  }

  function scopeNote(low, high) {
    var notes = [];
    if (low < PRICE_MIN && high >= PRICE_MIN) notes.push("Prices under $10,000 are outside the price scope, so the range starts at $10,000.");
    if (high > PRICE_MAX && low <= PRICE_MAX) notes.push("Prices over $5,000,000 are outside the price scope, so the range stops at $5,000,000.");
    return notes.join(" ");
  }

  function renderQ7() {
    var beds = Number($("q7-beds").value);
    var r = q7(beds);
    window.siteAnswers.q7 = r;
    var order = byValue(r.median_price, false);
    if (!order.length) {
      setAnswer("q7", "No sales in the price scope have exactly " + count(beds, "bedroom", "bedrooms") + ".");
      showEmpty("q7", "Nothing matches: no " + beds + "-bedroom sales from $10,000 to $5,000,000. Try another number of bedrooms.");
      fillTable("q7-table", [{ text: "City" }, { text: "Median sale price", short: "Median price", num: true }, { text: "Sales", num: true }], []);
      return;
    }
    showEmpty("q7", "");
    var low = r.lowest;
    var total = order.reduce(function (s, k) { return s + r.count[k]; }, 0);
    setAnswer("q7", "For homes with exactly " + b(count(beds, "bedroom", "bedrooms")) + ", " +
      (low.length > 1 ? listJoin(low.map(b)) + " tie for the lowest median sale price, " : b(low[0]) + " has the lowest median sale price, ") +
      b(money(r.median_price[low[0]])) + " (" + listJoin(low.map(function (c) { return count(r.count[c], "sale", "sales"); })) + "). " +
      count(order.length, "city has", "cities have") + " sales of this size, " + count(total, "sale", "sales") + " in all." +
      (r.count[low[0]] < 10 ? " Few sales back this median, so treat it with care." : ""));
    drawBars("q7", {
      horizontal: true, labels: order, values: order.map(function (k) { return r.median_price[k]; }),
      highlight: order.map(isIn(low)), format: money, tick: tickMoney,
      valueTitle: "Median sale price (US dollars)", categoryTitle: "City",
      title: "Median sale price of homes with exactly " + count(beds, "bedroom", "bedrooms") + ", by city, lowest first",
      tooltip: function (i) { return "Median " + money(r.median_price[order[i]]) + " (" + count(r.count[order[i]], "sale", "sales") + ")"; }
    });
    fillTable("q7-table", [{ text: "City" }, { text: "Median sale price", short: "Median price", num: true }, { text: "Sales", num: true }],
      order.map(function (k) { return [k, money(r.median_price[k]), intFmt.format(r.count[k])]; }), order.map(isIn(low)));
  }

  function renderQ8() {
    var low = readNumber("q8-min", 0), high = readNumber("q8-max", Infinity);
    var r = q8(low, high);
    window.siteAnswers.q8 = r;
    var headers = [{ text: "City" }, { text: "Median days on market", short: "Median days", num: true }, { text: "Sales used", num: true }];
    var order = byValue(r.median_dom, false);
    var note = scopeNote(low, high);
    if (low > high) {
      setAnswer("q8", "The minimum price is above the maximum price.");
      showEmpty("q8", "Nothing matches: set a minimum price that is at or below the maximum price.");
      fillTable("q8-table", headers, []);
      return;
    }
    if (!order.length) {
      setAnswer("q8", "No sales match this price range.");
      showEmpty("q8", "Nothing matches: there are no sales from " + money(Math.max(low, 0)) + " to " +
        (high === Infinity ? "any price" : money(high)) + " with both a list and a contract date" +
        (r.range ? "" : " inside the price scope of $10,000 to $5,000,000") + ". Try a wider range.");
      fillTable("q8-table", headers, []);
      return;
    }
    showEmpty("q8", "");
    var sh = r.shortest;
    var used = order.reduce(function (s, k) { return s + r.count[k]; }, 0);
    setAnswer("q8", "For sales from " + b(money(r.range[0])) + " to " + b(money(r.range[1])) + ", " +
      (sh.length > 1 ? listJoin(sh.map(b)) + " tie for the shortest median days on market, " : b(sh[0]) + " has the shortest median days on market, ") +
      b(days(r.median_dom[sh[0]])) + " (" + listJoin(sh.map(function (c) { return count(r.count[c], "sale", "sales"); })) + "). " +
      "Based on " + count(used, "sale", "sales") + " in " + count(order.length, "city", "cities") + "." + (note ? " " + note : ""));
    drawBars("q8", {
      horizontal: true, labels: order, values: order.map(function (k) { return r.median_dom[k]; }),
      highlight: order.map(isIn(sh)), format: days, tick: tickDays,
      valueTitle: "Median days on market", categoryTitle: "City",
      title: "Median days on market by city for sales from " + money(r.range[0]) + " to " + money(r.range[1]) + ", shortest first",
      tooltip: function (i) { return "Median " + days(r.median_dom[order[i]]) + " (" + count(r.count[order[i]], "sale", "sales") + " used)"; }
    });
    fillTable("q8-table", headers, order.map(function (k) { return [k, days(r.median_dom[k]), intFmt.format(r.count[k])]; }), order.map(isIn(sh)));
  }

  function renderQ9() {
    var city = $("q9-city").value, year = $("q9-year").value;
    var r = q9(city, year);
    window.siteAnswers.q9 = r;
    var keys = sortedKeys(r.sales_per_month);
    var partial = "";
    if (year === info.firstDate.slice(0, 4)) partial = " The data starts on " + longDate(info.firstDate) + ", so earlier months have no sales.";
    if (year === info.lastDate.slice(0, 4)) partial = " The data ends on " + longDate(info.lastDate) + ", so later months have no sales.";
    if (!r.total) {
      setAnswer("q9", "No sales were recorded in " + esc(city) + " in " + year + "." + partial);
      showEmpty("q9", "Nothing matches: no sales in " + city + " in " + year + ". Try another year.");
    } else {
      showEmpty("q9", "");
      var busy = r.busiest_month.map(function (k) { return MONTHS[Number(k) - 1]; });
      setAnswer("q9", b(city) + " recorded " + b(count(r.total, "sale", "sales")) + " in " + year + ". The busiest month " +
        (busy.length > 1 ? "is a tie between " + listJoin(busy.map(b)) + ", with " : "was " + b(busy[0]) + ", with ") +
        b(count(r.sales_per_month[r.busiest_month[0]], "sale", "sales")) + (busy.length > 1 ? " each." : ".") + partial);
      drawBars("q9", {
        labels: keys.map(function (k) { return MONTHS[Number(k) - 1].slice(0, 3); }),
        values: keys.map(function (k) { return r.sales_per_month[k]; }),
        highlight: keys.map(isIn(r.busiest_month)), format: function (v) { return intFmt.format(v); },
        integer: true, tick: tickCount, valueTitle: "Sales per month (count)", categoryTitle: "Month the sale closed",
        title: "Sales per month in " + city + ", " + year,
        tooltipTitle: function (i) { return MONTHS[i] + " " + year; },
        tooltip: function (i) { return count(r.sales_per_month[keys[i]], "sale", "sales"); }
      });
    }
    fillTable("q9-table", [{ text: "Month" }, { text: "Sales", num: true }],
      keys.map(function (k) { return [MONTHS[Number(k) - 1], intFmt.format(r.sales_per_month[k])]; }), keys.map(isIn(r.busiest_month)));
  }

  function renderQ10() {
    var uni = $("q10-campus").value;
    var budget = readNumber("q10-budget", Infinity);
    var minBeds = readNumber("q10-beds", 0);
    var r = q10(uni, budget, minBeds);
    window.siteAnswers.q10 = {
      university: r.university, max_budget: r.max_budget, min_beds: r.min_beds,
      budget_used: r.budget_used, count: r.count, median_miles: r.median_miles
    };
    var bandHeaders = [{ text: "Miles to campus" }, { text: "Sales", num: true }];
    var note = budget === Infinity ? " With no maximum budget, sales up to $5,000,000, the top of the price scope, are counted." :
      budget > PRICE_MAX ? " Your budget is above $5,000,000, the top of the price scope, so sales up to $5,000,000 are counted." : "";
    if (!r.count) {
      var why = budget < PRICE_MIN ? "the price scope starts at $10,000, so a budget of " + money(Math.max(budget, 0)) + " matches no sales" :
        "no sales near " + uni + " at or under " + money(r.budget_used) + " have " + intFmt.format(minBeds) + " or more bedrooms";
      setAnswer("q10", "No sales meet these conditions.");
      showEmpty("q10", "Nothing matches: " + why + ". Try a higher budget or fewer bedrooms.");
      fillTable("q10-table", bandHeaders, []);
      return;
    }
    showEmpty("q10", "");
    setAnswer("q10", b(count(r.count, "sale meets", "sales meet")) + " these conditions near " + b(uni) + " (at or under " +
      money(r.budget_used) + ", " + count(minBeds, "bedroom", "bedrooms") + " or more). Their median distance to campus is " +
      b(miles(r.median_miles)) + "." + note);
    // Histogram in 1-mile bins; the bin holding the median is highlighted.
    var maxBin = Math.floor(rows.reduce(function (mx, x) { return Math.max(mx, x.miles); }, 0));
    var bins = [];
    for (var i = 0; i <= maxBin; i++) bins.push(0);
    r.miles.forEach(function (m) { bins[Math.min(Math.floor(m), maxBin)]++; });
    var medBin = Math.min(Math.floor(r.median_miles), maxBin);
    var labels = bins.map(function (_, k) { return k + "–" + (k + 1); });
    // The chart stops at the last bin with a sale, so the bars use the full
    // width; the table below lists every bin.
    var lastBin = 0;
    bins.forEach(function (n, k) { if (n > 0) lastBin = k; });
    var shown = bins.slice(0, lastBin + 1);
    drawBars("q10", {
      histogram: true, labels: labels.slice(0, lastBin + 1), values: shown, highlight: shown.map(function (_, k) { return k === medBin; }),
      format: function () { return "median " + oneDecFixed.format(r.median_miles) + " mi"; },
      integer: true, tick: tickCount, valueTitle: "Sales (count)", categoryTitle: "Miles to campus (1-mile bins)",
      title: "Distance to campus of the " + count(r.count, "matching sale", "matching sales") + " near " + uni,
      tooltipTitle: function (k) { return labels[k] + " mi"; },
      tooltip: function (k) { return count(bins[k], "sale", "sales") + (k === medBin ? " (holds the median)" : ""); }
    });
    fillTable("q10-table", bandHeaders, bins.map(function (n, k) { return [labels[k] + " mi", intFmt.format(n)]; }),
      bins.map(function (_, k) { return k === medBin; }));
  }

  // ---------- Settings ----------
  function option(select, value, text) {
    var o = document.createElement("option");
    o.value = value;
    o.textContent = text;
    select.appendChild(o);
  }

  function buildSettings() {
    var beds = $("q7-beds");
    info.beds.forEach(function (n) { option(beds, n, count(n, "bedroom", "bedrooms")); });
    beds.value = pick(beds, siteUrl.get("q7b"), "3");
    var city = $("q9-city");
    info.cities.forEach(function (c) { option(city, c, c); });
    city.value = pick(city, siteUrl.get("q9c"), "Champaign, IL");
    var year = $("q9-year");
    info.years.forEach(function (y) { option(year, y, y); });
    year.value = pick(year, siteUrl.get("q9y"), "2025");
    var campus = $("q10-campus");
    info.universities.forEach(function (u) { option(campus, u, u); });
    campus.value = pick(campus, siteUrl.get("q10c"), "University of Illinois Urbana-Champaign");
    [["q8-min", "q8min"], ["q8-max", "q8max"], ["q10-budget", "q10b"], ["q10-beds", "q10beds"]].forEach(function (pair) {
      var v = siteUrl.get(pair[1]);
      if (v !== null) $(pair[0]).value = v;   // "" (an empty box) is kept as empty
    });
    ["q8-min", "q8-max", "q10-budget"].forEach(function (id) { window.siteMoney.attach($(id)); });

    [["q7-beds", renderQ7], ["q8-min", renderQ8], ["q8-max", renderQ8], ["q9-city", renderQ9],
      ["q9-year", renderQ9], ["q10-campus", renderQ10], ["q10-budget", renderQ10], ["q10-beds", renderQ10]]
      .forEach(function (pair) {
        var el = $(pair[0]);
        el.disabled = false;
        el.addEventListener(el.tagName === "SELECT" ? "change" : "input", function () {
          saveSettings();
          pair[1]();
        });
      });
  }

  // A value from the address is used only if the list offers it.
  function pick(select, value, fallback) {
    return value !== null && Array.prototype.some.call(select.options, function (o) { return o.value === value; }) ? value : fallback;
  }

  // Saves every Q7 to Q10 setting in the address. An empty number box is saved
  // as an empty value, so a link keeps "no limit" rather than the default.
  function saveSettings() {
    siteUrl.set({
      q7b: $("q7-beds").value, q9c: $("q9-city").value, q9y: $("q9-year").value, q10c: $("q10-campus").value
    });
    var url = new URL(window.location.href);
    [["q8-min", "q8min"], ["q8-max", "q8max"], ["q10-budget", "q10b"], ["q10-beds", "q10beds"]].forEach(function (pair) {
      url.searchParams.set(pair[1], window.siteMoney.parse($(pair[0]).value));
    });
    window.history.replaceState(null, "", url);
  }

  function causeText(q) {
    var cz = q.cause;
    if (!cz) return "";
    var next = cz.largest_without_top.filter(function (k) { return k !== cz.city; });
    return "The cause is one sale at " + b(money(cz.top_price)) + (cz.is_dataset_max ? ", the highest price in the whole dataset" : "") +
      ". On its own it is " + pct1(cz.top_share_of_total * 100) + " of " + esc(cz.city) + "'s total sale value and raises the mean by " +
      b(money(cz.mean_raised_by_top)) + ". Without it the gap would be " + pct1(cz.gap_without_top * 100) +
      (next.length ? ", and " + listJoin(next.map(esc)) + " (" + pct1(q.gap[next[0]] * 100) + ") would have the largest gap." : ".");
  }

  // ---------- Insights, part 1: all rows versus the price scope ----------
  // The same numbers as insights() in scripts/answer_key.py.
  function computeInsights(a) {
    var prices = rows.map(function (r) { return r.price; });
    var scopedPrices = rows.filter(inScope).map(function (r) { return r.price; });
    var stats = function (ps) { return { count: ps.length, mean: mean(ps), median: median(ps) }; };
    var city = a.q2.largest_gap[0];
    var cityPrices = rows.filter(function (r) { return r.city === city; }).map(function (r) { return r.price; });
    var cityScoped = rows.filter(function (r) { return r.city === city && inScope(r); }).map(function (r) { return r.price; });
    var scopeMedian = mapValues(groupBy(rows.filter(inScope), "city", function (r) { return r.price; }), median);
    var gapScope = mapValues(a.q3.mean_price_scope, function (m, k) { return (m - scopeMedian[k]) / scopeMedian[k]; });
    var under = prices.filter(function (p) { return p < PRICE_MIN; }).length;
    var over = prices.filter(function (p) { return p > PRICE_MAX; }).length;
    var rankChanges = {};
    sortedKeys(a.q3.changes).forEach(function (k) { rankChanges[k] = [a.q3.rank_all_rows[k], a.q3.rank_price_scope[k]]; });
    var meanByCity = {};
    sortedKeys(a.q3.mean_all_rows).forEach(function (k) { meanByCity[k] = [a.q3.mean_all_rows[k], a.q3.mean_price_scope[k]]; });
    return {
      excluded: { total: under + over, under: under,
        under_1000: prices.filter(function (p) { return p < 1000; }).length,
        zero: prices.filter(function (p) { return p === 0; }).length,
        over: over, max_price: Math.max.apply(null, prices) },
      min_price: Math.min.apply(null, prices),
      overall: { all_rows: stats(prices), price_rule: stats(scopedPrices) },
      city: city,
      city_all_rows: Object.assign(stats(cityPrices), { gap: a.q2.gap[city] }),
      city_price_rule: Object.assign(stats(cityScoped), { gap: gapScope[city] }),
      top_sale: { price: a.q2.cause.top_price, mean_raised_by: a.q2.cause.mean_raised_by_top,
        gap_without: a.q2.cause.gap_without_top, largest_gap_without: a.q2.cause.largest_without_top },
      largest_gap_price_rule: ties(gapScope, true),
      largest_gap_price_rule_value: Math.max.apply(null, Object.keys(gapScope).map(function (k) { return gapScope[k]; })),
      rank_changes: rankChanges,
      mean_by_city: meanByCity,
      dom_rows: rows.filter(function (r) { return r.dom !== null; }).length,
      spaces_blank: rows.filter(function (r) { return r.spaces === null; }).length
    };
  }

  function renderInsights(n) {
    var set = function (key, text) {
      Array.prototype.forEach.call(document.querySelectorAll('[data-i="' + key + '"]'), function (el) { el.textContent = text; });
    };
    var e = n.excluded, all = n.overall.all_rows, rule = n.overall.price_rule;
    set("min_price", money(n.min_price));
    set("max_price", money(e.max_price));
    set("excluded", intFmt.format(e.total));
    set("rows_all", intFmt.format(all.count));
    set("rows_all2", intFmt.format(all.count));
    set("excluded_pct", pct1(e.total / all.count * 100));
    set("under", intFmt.format(e.under));
    set("under_1000", intFmt.format(e.under_1000));
    set("zero", intFmt.format(e.zero));
    set("over", intFmt.format(e.over));
    set("mean_all", money(all.mean));
    set("mean_rule", money(rule.mean));
    set("median_all", all.median === rule.median ? money(all.median) : money(all.median) + " (" + money(rule.median) + " with the rule)");
    set("city", n.city);
    set("city2", n.city);
    set("city_mean_all", money(n.city_all_rows.mean));
    set("city_mean_rule", money(n.city_price_rule.mean));
    set("city_median_all", n.city_all_rows.median === n.city_price_rule.median ? money(n.city_all_rows.median) :
      money(n.city_all_rows.median) + " (" + money(n.city_price_rule.median) + " with the rule)");
    set("top_price", money(n.top_sale.price));
    set("top_raise", money(n.top_sale.mean_raised_by));
    set("city_gap_all", pct1(n.city_all_rows.gap * 100));
    set("gap_without_top", pct1(n.top_sale.gap_without * 100));
    set("largest_without_top", listJoin(n.top_sale.largest_gap_without));
    set("city_gap_rule", pct1(n.city_price_rule.gap * 100));
    set("largest_rule", listJoin(n.largest_gap_price_rule));
    set("largest_rule_gap", pct1(n.largest_gap_price_rule_value * 100));
    set("dom_rows", intFmt.format(n.dom_rows));
    set("dom_skipped", intFmt.format(all.count - n.dom_rows));
    set("spaces_blank", intFmt.format(n.spaces_blank));

    // Q3: which cities change rank, written out.
    var moves = Object.keys(n.rank_changes).sort(function (x, y) { return n.rank_changes[x][0] - n.rank_changes[y][0]; });
    var phrase = function (k) {
      var r = n.rank_changes[k];
      return k + (r[1] > r[0] ? " drops" : " rises") + " from " + ordinal(r[0]) + " to " + ordinal(r[1]);
    };
    set("rank_text", moves.length ? "Q3 shows the same effect on rankings by mean sale price. With the price scope, " +
      listJoin(moves.map(phrase)) + "." : "In Q3, no city changes rank by mean sale price when the price scope is applied.");

    // Before-and-after table
    var body = $("p1-table").tBodies[0];
    body.textContent = "";
    var cityRank = n.rank_changes[n.city];
    [["Sales", intFmt.format(all.count), intFmt.format(rule.count)],
      ["Mean sale price, all cities", money(all.mean), money(rule.mean)],
      ["Median sale price, all cities", money(all.median), money(rule.median)],
      [n.city + " sales", intFmt.format(n.city_all_rows.count), intFmt.format(n.city_price_rule.count)],
      [n.city + " mean sale price", money(n.city_all_rows.mean), money(n.city_price_rule.mean)],
      [n.city + " median sale price", money(n.city_all_rows.median), money(n.city_price_rule.median)],
      [n.city + " gap, mean above median (Q2)", pct1(n.city_all_rows.gap * 100), pct1(n.city_price_rule.gap * 100)],
      ["City with the largest gap (Q2)", n.city + " (" + pct1(n.city_all_rows.gap * 100) + ")",
        listJoin(n.largest_gap_price_rule) + " (" + pct1(n.largest_gap_price_rule_value * 100) + ")"]
    ].concat(cityRank ? [[n.city + " rank by mean (Q3)", ordinal(cityRank[0]), ordinal(cityRank[1])]] : [])
      .forEach(function (row) {
        var tr = body.insertRow();
        row.forEach(function (cell, k) {
          var td = tr.insertCell();
          td.textContent = cell;
          if (k > 0) td.className = "num";
        });
      });

    // Chart and table: change in each city's mean
    var change = {};
    Object.keys(n.mean_by_city).forEach(function (k) { change[k] = n.mean_by_city[k][1] - n.mean_by_city[k][0]; });
    var order = Object.keys(change).sort(function (x, y) { return change[x] - change[y] || (x < y ? -1 : 1); });
    // A word joiner (U+2060) keeps "−$36,106" on one line.
    var signedMoney = function (v) { return (v > 0 ? "+\u2060" : v < 0 ? "−\u2060" : "") + money(Math.abs(v)); };
    var biggest = order[0];
    $("p1-chart-title").textContent = "The price scope lowers the mean most in " + biggest + " (" + signedMoney(change[biggest]) +
      ") and " + order[1] + " (" + signedMoney(change[order[1]]) + ")";
    // The chart shows only the cities whose mean changes; the table lists all.
    var moved = order.filter(function (k) { return change[k] !== 0; });
    $("p1-chart-note").textContent = intFmt.format(order.length - moved.length) + " of " + intFmt.format(order.length) +
      " cities have the same mean with and without the price scope. They are left out of the chart and listed in the table.";
    drawBars("p1", {
      horizontal: true, labels: moved, values: moved.map(function (k) { return change[k]; }),
      highlight: moved.map(function (k, i) { return i < 2; }), format: signedMoney,
      tick: tickMoney,
      valueTitle: "Change in mean sale price (US dollars)", categoryTitle: "City",
      tooltip: function (i) {
        var k = moved[i];
        return money(n.mean_by_city[k][0]) + " → " + money(n.mean_by_city[k][1]) + " (" + signedMoney(change[k]) + ")";
      }
    });
    fillTable("p1-city-table", [{ text: "City" }, { text: "Mean, all rows", short: "All rows", num: true },
      { text: "Mean, price scope", short: "Price scope", num: true }, { text: "Change", num: true }],
      order.map(function (k) { return [k, money(n.mean_by_city[k][0]), money(n.mean_by_city[k][1]), signedMoney(change[k])]; }),
      order.map(function (k, i) { return i < 2; }));
  }

  function fillMethods(a) {
    var c = rows.length;
    var under = rows.filter(function (r) { return r.price < PRICE_MIN; }).length;
    var over = rows.filter(function (r) { return r.price > PRICE_MAX; }).length;
    var noDom = rows.filter(function (r) { return r.dom === null; }).length;
    var noDate = rows.filter(function (r) { return r.date === null; }).length;
    $("m-price").textContent = "This leaves out " + count(under + over, "sale", "sales") + " of " + intFmt.format(c) +
      ": " + intFmt.format(under) + " under $10,000 and " + intFmt.format(over) + " over $5,000,000, leaving " + intFmt.format(a.meta.scoped) + ".";
    $("m-dom").textContent = intFmt.format(noDom) + " sales are missing a list date, a contract date or both, so " +
      intFmt.format(c - noDom) + " have a days-on-market figure.";
    var g = function (has, blank) {
      return rows.filter(function (r) { return r.hasGarage === has && (blank ? r.spaces === null : r.spaces !== null && (has === 0 ? r.spaces >= 1 : r.spaces === 0)); }).length;
    };
    $("m-garage").textContent = "Of all " + intFmt.format(c) + " sales, " + intFmt.format(rows.filter(function (r) { return r.hasGarage === null; }).length) +
      " have a blank has_garage and " + intFmt.format(rows.filter(function (r) { return r.spaces === null; }).length) +
      " have a blank garage_spaces. Of those, " + intFmt.format(g(0, true)) + " say has_garage = 0 and " + intFmt.format(g(1, true)) +
      " say has_garage = 1, so they count as Unknown. Another " + intFmt.format(g(0, false)) + " say has_garage = 0 but list 1 or more spaces (Yes), and " +
      intFmt.format(g(1, false)) + " say has_garage = 1 but list 0 spaces (No).";
    $("m-date").textContent = intFmt.format(noDate) + " sales have no sale date, so they are left out of anything by year or month. The sale dates run from " +
      longDate(info.firstDate) + " to " + longDate(info.lastDate) + ".";
  }

  window.siteAnswers = {};
  window.siteDataPromise.then(function (data) {
    chartsAvailable = typeof window.Chart !== "undefined";
    if (!chartsAvailable) {
      var s = $("report-status");
      s.textContent = "The charts could not be loaded. Every answer is still written out, and each section's table has the numbers.";
      s.classList.add("error");
    } else {
      $("report-status").textContent = "";
    }
    prepare(data);
    var fixed = computeFixed();
    ["q1", "q2", "q3", "q4", "q5", "q6"].forEach(function (q) { window.siteAnswers[q] = fixed[q]; });
    var insights = computeInsights(fixed);
    window.siteAnswers.insights = insights;
    themeTooltips();
    renderFixed(fixed);
    renderInsights(insights);
    fillMethods(fixed);
    buildSettings();
    renderQ7();
    renderQ8();
    renderQ9();
    renderQ10();
    // Redraw every chart with the new colors when the theme changes.
    window.addEventListener("site-theme-change", function () {
      themeTooltips();
      renderFixed(fixed);
      renderInsights(insights);
      renderQ7();
      renderQ8();
      renderQ9();
      renderQ10();
      document.documentElement.dataset.reportTheme = window.siteTheme();
    });
    document.documentElement.classList.remove("is-loading");
    document.documentElement.dataset.ready = "true";
  }).catch(function (err) {
    // A friendly message and a reload button; the details go to the console.
    if (window.console) console.error(err);
    var root = document.documentElement;
    root.classList.remove("is-loading");
    root.classList.add("load-failed");
    var s = $("report-status");
    s.textContent = "Sorry, the sales data could not be loaded, so the answers, charts and map can't be shown. " +
      "Check your internet connection and reload the page.";
    s.classList.add("error");
    s.setAttribute("role", "alert");
    var again = document.createElement("button");
    again.type = "button";
    again.className = "button";
    again.textContent = "Reload the page";
    again.addEventListener("click", function () { window.location.reload(); });
    s.appendChild(again);
  });
})();
