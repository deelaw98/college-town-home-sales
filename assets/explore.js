// "Explore the sales": filters, key numbers, map, charts, comparison and a
// sortable table. Every number is computed in the browser from
// data/dashboard_data.json. The filters match explore() in
// scripts/answer_key.py, which computes the same numbers from SQLite.
// None of this changes Q1 to Q10 (assets/report.js).

(function () {
  "use strict";

  var PRICE_MIN = 10000;
  var PRICE_MAX = 5000000;
  var MILES_MAX = 16;          // slider bounds: every sale is within 15.1 miles
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July",
    "August", "September", "October", "November", "December"];

  var intFmt = new Intl.NumberFormat("en-US");
  var moneyFmt = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  var compactMoney = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 });
  var oneDec = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
  var milesFmt = new Intl.NumberFormat("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  function $(id) { return document.getElementById(id); }
  function money(x) { return x === null ? "–" : moneyFmt.format(x); }
  function count(n, one, many) { return intFmt.format(n) + " " + (n === 1 ? one : many); }
  function days(x) { return x === null ? "–" : oneDec.format(x) + (x === 1 ? " day" : " days"); }
  function miles(x) { return x === null ? "–" : milesFmt.format(x) + " mi"; }
  function cssVar(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }
  function median(values) {
    if (!values.length) return null;
    var s = values.slice().sort(function (a, b) { return a - b; });
    var mid = Math.floor(s.length / 2);
    return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  }
  function monthName(ym) {
    var p = ym.split("-");
    return MONTHS[Number(p[1]) - 1] + " " + p[0];
  }
  function shortMonth(ym) {
    var p = ym.split("-");
    return MONTHS[Number(p[1]) - 1].slice(0, 3) + " " + p[0];
  }

  var url = window.siteUrl;
  var rows = [];
  var info = {};

  // ---------- Data ----------
  function prepare(data) {
    var c = data.columns;
    for (var i = 0; i < data.row_count; i++) {
      var g = c.garage_spaces[i];
      rows.push({
        city: data.cities[c.city[i]],
        uni: data.universities[c.university[i]],
        price: c.sale_price[i],
        month: c.sale_date[i] ? c.sale_date[i].slice(0, 7) : null,
        year: c.sale_date[i] ? c.sale_date[i].slice(0, 4) : null,
        dom: c.days_on_market[i],
        beds: c.beds[i],
        miles: c.miles_to_campus[i],
        lat: c.latitude[i],
        lon: c.longitude[i],
        // A blank is Unknown (null), never No.
        garage: g === null ? null : g >= 1,
        basement: c.has_basement[i] === null ? null : c.has_basement[i] === 1,
        fireplace: c.has_fireplace[i] === null ? null : c.has_fireplace[i] === 1
      });
    }
    var months = rows.map(function (r) { return r.month; }).filter(Boolean).sort();
    var byCity = {};
    rows.forEach(function (r) { (byCity[r.city] = byCity[r.city] || []).push(r); });
    info = {
      cities: data.cities.slice(),
      universities: data.universities.slice(),
      cityUni: {},
      firstMonth: months[0],
      lastMonth: months[months.length - 1],
      years: Array.from(new Set(months.map(function (m) { return m.slice(0, 4); }))).sort(),
      // Each marker sits at the median latitude and longitude of its city's sales.
      location: {}
    };
    Object.keys(byCity).forEach(function (city) {
      info.location[city] = [median(byCity[city].map(function (r) { return r.lat; })),
        median(byCity[city].map(function (r) { return r.lon; }))];
      info.cityUni[city] = byCity[city][0].uni;
    });
    $("intro-sales").textContent = intFmt.format(rows.length) + " completed";
    $("intro-campuses").textContent = String(info.universities.length);
    $("intro-range").textContent = ", closed from " + monthName(info.firstMonth) + " to " + monthName(info.lastMonth);
  }

  // ---------- Filter state (kept in the page address) ----------
  var DEFAULTS = { area: "", year: "", beds: "", pmin: "", pmax: "", mmin: "0", mmax: String(MILES_MAX),
    garage: "any", basement: "any", fireplace: "any" };
  var state = {};
  var sort = { key: "sales", dir: "desc" };
  var compare = { a: "u:University of Illinois Urbana-Champaign", b: "u:University of Michigan" };

  function numberOrNull(text) {
    if (text === "" || text === null || text === undefined) return null;
    var v = Number(text);
    return isFinite(v) ? v : null;
  }

  // Turns the state into the filter used for every figure. The price scope
  // always applies, so typed prices are kept inside $10,000 to $5,000,000.
  function currentFilter(skipArea) {
    var pmin = numberOrNull(state.pmin), pmax = numberOrNull(state.pmax);
    return {
      area: skipArea ? "" : state.area,
      year: state.year,
      beds: state.beds,
      lo: Math.max(PRICE_MIN, pmin === null ? PRICE_MIN : pmin),
      hi: Math.min(PRICE_MAX, pmax === null ? PRICE_MAX : pmax),
      mmin: numberOrNull(state.mmin),
      mmax: numberOrNull(state.mmax),
      garage: state.garage, basement: state.basement, fireplace: state.fireplace
    };
  }

  var WANT = { yes: true, no: false, unknown: null };

  function matches(r, f) {
    if (r.price < f.lo || r.price > f.hi) return false;
    if (f.area) {
      var name = f.area.slice(2);
      if (f.area.charAt(0) === "u" ? r.uni !== name : r.city !== name) return false;
    }
    if (f.year && r.year !== f.year) return false;
    if (f.beds) {
      if (f.beds === "6+" ? r.beds < 6 : r.beds !== Number(f.beds)) return false;
    }
    if (f.mmin !== null && r.miles < f.mmin) return false;
    if (f.mmax !== null && r.miles > f.mmax) return false;
    if (f.garage !== "any" && r.garage !== WANT[f.garage]) return false;
    if (f.basement !== "any" && r.basement !== WANT[f.basement]) return false;
    if (f.fireplace !== "any" && r.fireplace !== WANT[f.fireplace]) return false;
    return true;
  }

  function summary(list) {
    var dom = [];
    list.forEach(function (r) { if (r.dom !== null) dom.push(r.dom); });
    return {
      sales: list.length,
      median_price: median(list.map(function (r) { return r.price; })),
      median_dom: median(dom), dom_count: dom.length,
      median_miles: median(list.map(function (r) { return r.miles; }))
    };
  }

  function compute(f) {
    var sel = rows.filter(function (r) { return matches(r, f); });
    var byCity = {};
    sel.forEach(function (r) { (byCity[r.city] = byCity[r.city] || []).push(r); });
    var out = summary(sel);
    out.per_city = {};
    Object.keys(byCity).sort().forEach(function (c) { out.per_city[c] = summary(byCity[c]); });
    out.rows = sel;
    return out;
  }

  // ---------- Reading and writing the controls ----------
  var FIELDS = { area: "f-area", year: "f-year", beds: "f-beds", pmin: "f-pmin", pmax: "f-pmax",
    mmin: "f-mmin", mmax: "f-mmax", garage: "f-garage", basement: "f-basement", fireplace: "f-fireplace" };

  function optionExists(select, value) {
    return Array.prototype.some.call(select.options, function (o) { return o.value === value; });
  }

  function loadState() {
    Object.keys(DEFAULTS).forEach(function (k) {
      var v = url.get(k);
      state[k] = v === null ? DEFAULTS[k] : (k === "pmin" || k === "pmax" ? window.siteMoney.parse(v) : v);
      var el = $(FIELDS[k]);
      if (el.tagName === "SELECT" && !optionExists(el, state[k])) state[k] = DEFAULTS[k];
    });
    var s = url.get("sort");
    if (s && /^(city|sales|median_price|median_dom|median_miles)-(asc|desc)$/.test(s)) {
      sort = { key: s.split("-")[0], dir: s.split("-")[1] };
    }
    ["a", "b"].forEach(function (k) {
      var v = url.get("cmp" + k);
      if (v && optionExists($("cmp-" + k), v)) compare[k] = v;
    });
  }

  function saveState() {
    var pairs = {};
    Object.keys(DEFAULTS).forEach(function (k) { pairs[k] = state[k] === DEFAULTS[k] ? null : state[k]; });
    pairs.sort = sort.key === "sales" && sort.dir === "desc" ? null : sort.key + "-" + sort.dir;
    pairs.cmpa = compare.a;
    pairs.cmpb = compare.b;
    url.set(pairs);
  }

  function showState() {
    Object.keys(FIELDS).forEach(function (k) {
      $(FIELDS[k]).value = k === "pmin" || k === "pmax" ? window.siteMoney.format(state[k]) : state[k];
    });
    syncSlider();
    $("cmp-a").value = compare.a;
    $("cmp-b").value = compare.b;
  }

  // ---------- Two-handle range slider for miles to campus ----------
  function clampMiles(v) { return Math.min(MILES_MAX, Math.max(0, v)); }

  // Number boxes -> slider handles.
  function syncSlider() {
    var lo = numberOrNull(state.mmin), hi = numberOrNull(state.mmax);
    lo = clampMiles(lo === null ? 0 : lo);
    hi = clampMiles(hi === null ? MILES_MAX : hi);
    $("f-mmin-range").value = String(Math.min(lo, hi));
    $("f-mmax-range").value = String(Math.max(lo, hi));
    $("miles-fill").style.left = (Math.min(lo, hi) / MILES_MAX * 100) + "%";
    $("miles-fill").style.right = (100 - Math.max(lo, hi) / MILES_MAX * 100) + "%";
  }

  // Slider handles -> number boxes. A handle cannot pass the other one.
  function onSlider(which) {
    var lo = Number($("f-mmin-range").value), hi = Number($("f-mmax-range").value);
    if (lo > hi) {
      if (which === "min") lo = hi; else hi = lo;
    }
    state.mmin = String(Math.round(lo * 10) / 10);
    state.mmax = String(Math.round(hi * 10) / 10);
    $("f-mmin").value = state.mmin;
    $("f-mmax").value = state.mmax;
    syncSlider();
    update();
  }

  // ---------- Options ----------
  function addOption(parent, value, text) {
    var o = document.createElement("option");
    o.value = value;
    o.textContent = text;
    parent.appendChild(o);
  }

  function placeOptions(select, withAll) {
    if (withAll) addOption(select, "", "All campus areas and cities");
    var g1 = document.createElement("optgroup");
    g1.label = "Campus areas";
    info.universities.forEach(function (u) { addOption(g1, "u:" + u, u); });
    var g2 = document.createElement("optgroup");
    g2.label = "Cities";
    info.cities.forEach(function (c) { addOption(g2, "c:" + c, c); });
    select.appendChild(g1);
    select.appendChild(g2);
  }

  function buildOptions() {
    var area = $("f-area");
    area.textContent = "";
    placeOptions(area, true);
    info.years.forEach(function (y) { addOption($("f-year"), y, y); });
    [1, 2, 3, 4, 5].forEach(function (n) { addOption($("f-beds"), String(n), count(n, "bedroom", "bedrooms")); });
    addOption($("f-beds"), "6+", "6 or more bedrooms");
    placeOptions($("cmp-a"), false);
    placeOptions($("cmp-b"), false);
  }

  // ---------- Map ----------
  var map = null, markers = {}, tiles = null;

  // Standard OpenStreetMap tiles: no API key, with the required attribution.
  // Dark mode darkens the tile pane only, with a CSS filter (see
  // explore.css), so the markers keep their own colors.
  function buildMap() {
    if (typeof window.L === "undefined") {
      $("map").classList.add("map-missing");
      $("map").textContent = "The map could not be loaded. Use the Campus area or city list to filter by city.";
      return;
    }
    map = L.map("map", { scrollWheelZoom: false, worldCopyJump: false });
    tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map);
    var bounds = [];
    info.cities.forEach(function (city) {
      var loc = info.location[city];
      bounds.push(loc);
      var m = L.circleMarker(loc, { radius: 8, weight: 2 }).addTo(map);
      m.on("click", function () { selectCity(state.area === "c:" + city ? "" : "c:" + city); });
      m.cityName = city;
      m.on("tooltipopen", function (e) { fitTooltip(e.tooltip); });
      markers[city] = m;
    });
    map.fitBounds(bounds, { padding: [24, 24] });
  }

  // Markers: accent fill with a contrasting ring; the selected city is larger,
  // with a thicker ring and its own color; a city with no matching sales is
  // grey. Colors come from CSS variables, so they follow the theme.
  function styleMarkers(result) {
    if (!map || !result) return;
    var selected = state.area.indexOf("c:") === 0 ? state.area.slice(2) : null;
    var accent = cssVar("--marker"), quiet = cssVar("--marker-empty"), ring = cssVar("--marker-ring"),
      picked = cssVar("--marker-selected");
    Object.keys(markers).forEach(function (city) {
      var n = result.cityCounts[city] || 0;
      var isSel = city === selected;
      markers[city].setStyle({
        color: ring, weight: isSel ? 3 : 2, opacity: 1,
        fillColor: isSel ? picked : n > 0 ? accent : quiet, fillOpacity: 1,
        radius: isSel ? 12 : 8
      });
      markers[city].unbindTooltip();
      // Short, two or three lines, so it fits a phone-sized map.
      markers[city].bindTooltip("<strong>" + escapeHtml(city) + "</strong><br>" +
        count(n, "sale matches", "sales match") + " the filters" +
        (isSel ? "<br>Selected. Click again to show all." : ""), { direction: "right", offset: [12, 0] });
      if (isSel) markers[city].bringToFront();
    });
    $("map-reset").hidden = !selected;
    $("map-note").textContent = selected ? "Showing " + selected + " only (the large marker)." :
      "Click a city's marker to filter to that city. The Campus area or city list does the same.";
  }

  // Keeps a map tooltip inside the map: tries the side away from the nearer
  // edge first, then above and below, and keeps the first that fits.
  function fitTooltip(tip) {
    var el = tip.getElement();
    if (!el) return;
    var box = map.getContainer().getBoundingClientRect();
    var p = map.latLngToContainerPoint(tip.getLatLng());
    var order = p.x < box.width / 2 ? ["right", "left", "top", "bottom"] : ["left", "right", "top", "bottom"];
    if (p.y < box.height / 3) order = order.filter(function (d) { return d !== "top"; }).concat(["top"]);
    var best = null;
    var gap = { right: [12, 0], left: [-12, 0], top: [0, -12], bottom: [0, 12] };
    function place(dir) { tip.options.direction = dir; tip.options.offset = L.point(gap[dir]); tip.update(); }
    for (var i = 0; i < order.length; i++) {
      place(order[i]);
      var r = el.getBoundingClientRect();
      var over = Math.max(0, box.left - r.left) + Math.max(0, r.right - box.right) +
        Math.max(0, box.top - r.top) + Math.max(0, r.bottom - box.bottom);
      if (!best || over < best.over) best = { dir: order[i], over: over };
      if (over === 0) return;
    }
    place(best.dir);
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
  }

  function selectCity(area) {
    state.area = area;
    $("f-area").value = area;
    update();
  }

  // ---------- Charts (Chart.js) ----------
  var charts = {};

  var SC = window.siteCharts;
  function axis(title) { return SC.axis(title); }
  function tickMoney(v) { return compactMoney.format(v); }
  var tickNum = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });

  function drawCharts(result, f) {
    if (typeof window.Chart === "undefined") {
      $("chart-status").textContent = "The charts could not be loaded. The numbers are still in the table below.";
      return;
    }
    SC.theme();
    var series = cssVar("--series-1");
    var narrow = window.innerWidth < 600;
    var cities = Object.keys(result.per_city).sort(function (a, b) {
      return result.per_city[b].median_price - result.per_city[a].median_price || (a < b ? -1 : 1);
    });

    // 1. Median price by city
    // The highest and lowest cities (named in the title) use the accent color
    // and are labeled; the others are quiet.
    $("box-city").style.height = Math.max(150, cities.length * 28 + 80) + "px";
    var values = cities.map(function (c) { return result.per_city[c].median_price; });
    var highlight = cities.map(function (c, i) { return i === 0 || i === cities.length - 1; });
    var accent = cssVar("--accent"), quiet = cssVar("--quiet");
    var colors = highlight.map(function (h) { return h ? accent : quiet; });
    var x = SC.applyRange(axis("Median sale price (US dollars)"),
      SC.valueRange(values, { ticks: narrow ? 4 : 7 }), tickMoney);
    var y = axis(narrow ? "" : "City");
    y.grid = { display: false };
    y.ticks.color = cssVar("--text-primary");
    y.ticks.autoSkip = false;
    if (charts.city) charts.city.destroy();
    charts.city = new Chart($("chart-city"), {
      type: "bar",
      data: { labels: cities, datasets: [{ data: values, highlight: highlight, format: money,
        backgroundColor: colors, hoverBackgroundColor: colors, borderRadius: 4, borderSkipped: "start", maxBarThickness: 22 }] },
      plugins: [SC.valueLabels],
      options: { responsive: true, maintainAspectRatio: false, animation: false, indexAxis: "y",
        layout: { padding: { right: SC.labelRoom(values.filter(function (_, i) { return highlight[i]; }).map(money), true), left: 2 } },
        scales: { x: x, y: y },
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: function (item) {
          var c = cities[item.dataIndex];
          return "Median " + money(result.per_city[c].median_price) + " (" + count(result.per_city[c].sales, "sale", "sales") + ")";
        } } } } }
    });
    var top = cities[0], low = cities[cities.length - 1];
    $("title-city").textContent = cities.length > 1 ?
      top + " has the highest median sale price, " + money(result.per_city[top].median_price) + "; " + low +
        " the lowest, " + money(result.per_city[low].median_price) + "." :
      top + ": median sale price " + money(result.per_city[top].median_price) + ".";

    // 2. Scatter: every filtered sale, no sampling
    var points = result.rows.map(function (r) { return { x: r.miles, y: r.price }; })
      .sort(function (a, b) { return a.x - b.x || a.y - b.y; });
    // Both axes end just past the data: miles from 0 to the farthest sale,
    // price between the log-scale steps around the lowest and highest price.
    var xs = SC.applyRange(axis("Miles to campus (straight line)"),
      SC.valueRange(points.map(function (p) { return p.x; }), { ticks: narrow ? 4 : 8 }),
      function (v) { return tickNum.format(v) + " mi"; });
    var ys = axis("Sale price (US dollars, log scale)");
    ys.type = "logarithmic";
    var steps = [10000, 20000, 50000, 100000, 200000, 500000, 1000000, 2000000, 5000000];
    var lowPrice = points.reduce(function (m, p) { return Math.min(m, p.y); }, PRICE_MAX);
    var highPrice = points.reduce(function (m, p) { return Math.max(m, p.y); }, PRICE_MIN);
    ys.min = steps.filter(function (v) { return v <= lowPrice; }).pop() || PRICE_MIN;
    ys.max = steps.filter(function (v) { return v >= highPrice; })[0] || PRICE_MAX;
    ys.afterBuildTicks = function (scale) {
      scale.ticks = steps.filter(function (v) { return v >= ys.min && v <= ys.max; })
        .map(function (v) { return { value: v }; });
    };
    ys.ticks.callback = function (v) { return compactMoney.format(v); };
    if (charts.scatter) charts.scatter.destroy();
    charts.scatter = new Chart($("chart-scatter"), {
      type: "scatter",
      data: { datasets: [{ data: points, backgroundColor: cssVar("--series-1-fill"), borderWidth: 0,
        pointRadius: 1.6, pointHoverRadius: 5, pointHoverBackgroundColor: series }] },
      options: { responsive: true, maintainAspectRatio: false, animation: false, parsing: false, normalized: true,
        scales: { x: xs, y: ys },
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: function (item) {
          return [money(item.raw.y), miles(item.raw.x) + " from campus"];
        } } } } }
    });
    $("subtitle-scatter").textContent = "Each dot is one filtered sale: " + count(points.length, "dot", "dots") + ".";

    // 3. Sales per month
    var months = [];
    for (var m = info.firstMonth; m <= info.lastMonth; m = nextMonth(m)) {
      if (!f.year || m.slice(0, 4) === f.year) months.push(m);
    }
    var counts = {};
    months.forEach(function (mm) { counts[mm] = 0; });
    result.rows.forEach(function (r) { if (r.month && r.month in counts) counts[r.month]++; });
    var partial = months.map(function (mm) { return mm === info.firstMonth || mm === info.lastMonth; });
    var xm = axis("Month the sale closed");
    xm.grid = { display: false };
    xm.ticks.maxRotation = 0;
    xm.ticks.autoSkip = false;
    xm.ticks.callback = function (value, index) {
      var last = months.length - 1;
      var step = months.length <= 12 ? (this.chart.width < 600 ? 3 : 1) : (this.chart.width < 600 ? 12 : 3);
      return index === 0 || index === last || (index % step === 0 && last - index >= step / 2) ?
        (partial[index] ? [shortMonth(months[index]), "(partial)"] : shortMonth(months[index])) : null;
    };
    var ym = SC.applyRange(axis("Sales per month (count)"),
      SC.valueRange(months.map(function (mm) { return counts[mm]; }), { ticks: narrow ? 4 : 6, integer: true, pad: 0.04 }),
      function (v) { return intFmt.format(v); });
    var surface = cssVar("--surface-card");
    if (charts.month) charts.month.destroy();
    charts.month = new Chart($("chart-month"), {
      type: "line",
      data: { labels: months.map(shortMonth), datasets: [{
        data: months.map(function (mm) { return counts[mm]; }), borderColor: series, borderWidth: 2, tension: 0,
        pointRadius: months.map(function (_, i) { return partial[i] ? 4 : 2.5; }),
        pointBackgroundColor: months.map(function (_, i) { return partial[i] ? surface : series; }),
        pointBorderColor: series, pointBorderWidth: 2, pointHitRadius: 10,
        segment: { borderDash: function (ctx) { return partial[ctx.p0DataIndex] || partial[ctx.p1DataIndex] ? [4, 4] : undefined; } }
      }] },
      options: { responsive: true, maintainAspectRatio: false, animation: false,
        layout: { padding: { top: 6, right: 6 } },
        interaction: { mode: "index", intersect: false },
        scales: { x: xm, y: ym },
        plugins: { legend: { display: false }, tooltip: { callbacks: {
          title: function (items) { var i = items[0].dataIndex; return monthName(months[i]) + (partial[i] ? " (partial month)" : ""); },
          label: function (item) { return count(item.raw, "sale", "sales"); }
        } } } }
    });
    var best = null;
    months.forEach(function (mm, i) { if (!partial[i] && (best === null || counts[mm] > counts[best])) best = mm; });
    $("title-month").textContent = best && counts[best] > 0 ?
      "The busiest full month was " + monthName(best) + ", with " + count(counts[best], "sale", "sales") + "." : "Sales per month";
  }

  function nextMonth(ym) {
    var y = Number(ym.slice(0, 4)), m = Number(ym.slice(5, 7)) + 1;
    if (m === 13) { y++; m = 1; }
    return y + "-" + (m < 10 ? "0" : "") + m;
  }

  // ---------- Comparison ----------
  function placeName(v) { return v.slice(2); }

  function renderCompare() {
    var f = currentFilter(true);
    var a = compute(Object.assign({}, f, { area: compare.a }));
    var b = compute(Object.assign({}, f, { area: compare.b }));
    var measures = [
      ["Median sale price", "median_price", money],
      ["Sales", "sales", function (n) { return intFmt.format(n); }],
      ["Median days on market", "median_dom", days],
      ["Median miles to campus", "median_miles", miles]
    ];
    var grid = $("compare-grid");
    grid.textContent = "";
    [[compare.a, a], [compare.b, b]].forEach(function (pair) {
      var card = document.createElement("article");
      card.className = "compare-card";
      var h = document.createElement("h4");
      h.textContent = placeName(pair[0]);
      card.appendChild(h);
      if (!pair[1].sales) {
        // No numbers to compare, so say so instead of a list of dashes.
        var p = document.createElement("p");
        p.className = "card-empty";
        p.textContent = "No sales here match the current filters. Try removing a filter, or pick another place.";
        card.appendChild(p);
        grid.appendChild(card);
        return;
      }
      var dl = document.createElement("dl");
      measures.forEach(function (ms) {
        var dt = document.createElement("dt");
        dt.textContent = ms[0];
        var dd = document.createElement("dd");
        var v = pair[1][ms[1]];
        dd.textContent = ms[2](v);
        dl.appendChild(dt);
        dl.appendChild(dd);
      });
      card.appendChild(dl);
      grid.appendChild(card);
    });
    window.siteExplore.compare = {
      a: { place: compare.a, sales: a.sales, median_price: a.median_price, median_dom: a.median_dom, median_miles: a.median_miles },
      b: { place: compare.b, sales: b.sales, median_price: b.median_price, median_dom: b.median_dom, median_miles: b.median_miles }
    };
  }

  // ---------- Sortable table ----------
  var COLUMNS = [
    { key: "city", text: "City", short: "City" },
    { key: "sales", text: "Sales", short: "Sales", num: true, fmt: function (v) { return intFmt.format(v); } },
    { key: "median_price", text: "Median sale price", short: "Median price", num: true, fmt: money },
    { key: "median_dom", text: "Median days on market", short: "Median days", num: true, fmt: days,
      unit: function (v) { return v === 1 ? " day" : " days"; } },
    { key: "median_miles", text: "Median miles to campus", short: "Median miles", num: true, fmt: miles,
      unit: function () { return " mi"; } }
  ];

  // Up and down triangles; the active one is solid, the other faint.
  function sortIcon(dir) {
    var up = dir === "asc" ? 1 : 0.28, down = dir === "desc" ? 1 : 0.28;
    return '<svg class="sort-icon" width="10" height="14" viewBox="0 0 10 14" aria-hidden="true" focusable="false">' +
      '<path d="M5 1 L9 6 H1 Z" fill="currentColor" opacity="' + up + '"/>' +
      '<path d="M5 13 L1 8 H9 Z" fill="currentColor" opacity="' + down + '"/></svg>';
  }

  function buildTableHead() {
    var tr = document.querySelector("#city-table thead tr");
    tr.textContent = "";
    COLUMNS.forEach(function (col) {
      var th = document.createElement("th");
      th.scope = "col";
      if (col.num) th.className = "num";
      var active = sort.key === col.key;
      th.setAttribute("aria-sort", active ? (sort.dir === "asc" ? "ascending" : "descending") : "none");
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sort-button" + (active ? " is-active" : "");
      // The short heading is shown on phones only; screen readers get the full one.
      btn.innerHTML = '<span class="label-long"></span><span class="label-short" aria-hidden="true"></span>' + sortIcon(active ? sort.dir : null);
      btn.childNodes[0].textContent = col.text;
      btn.childNodes[1].textContent = col.short;
      btn.setAttribute("aria-label", col.text);
      btn.addEventListener("click", function () {
        if (sort.key === col.key) sort.dir = sort.dir === "asc" ? "desc" : "asc";
        else sort = { key: col.key, dir: col.num ? "desc" : "asc" };
        saveState();
        renderTable(lastResult);
      });
      th.appendChild(btn);
      tr.appendChild(th);
    });
  }

  function renderTable(result) {
    buildTableHead();
    var cities = Object.keys(result.per_city);
    var key = sort.key, dir = sort.dir === "asc" ? 1 : -1;
    cities.sort(function (a, b) {
      if (key === "city") return (a < b ? -1 : a > b ? 1 : 0) * dir;
      var x = result.per_city[a][key], y = result.per_city[b][key];
      if (x === null && y === null) return a < b ? -1 : 1;
      if (x === null) return 1;           // blanks always last
      if (y === null) return -1;
      return (x - y) * dir || (a < b ? -1 : 1);
    });
    var body = document.querySelector("#city-table tbody");
    body.textContent = "";
    cities.forEach(function (c) {
      var tr = body.insertRow();
      COLUMNS.forEach(function (col) {
        var td = tr.insertCell();
        var v = col.key === "city" ? c : result.per_city[c][col.key];
        if (col.unit && v !== null) {
          // The unit is hidden on phones, where the short heading names it.
          td.textContent = col.key === "median_dom" ? oneDec.format(v) : milesFmt.format(v);
          var unit = document.createElement("span");
          unit.className = "unit";
          unit.textContent = col.unit(v);
          td.appendChild(unit);
        } else {
          td.textContent = col.fmt ? (v === null ? "–" : col.fmt(v)) : v;
        }
        if (col.num) td.className = "num";
      });
    });
    $("table-empty").hidden = cities.length > 0;
    $("city-table-wrap").hidden = cities.length === 0;
    window.siteExplore.tableOrder = cities;
  }

  // ---------- Update everything ----------
  var lastResult = null;

  function describe(f) {
    var parts = [];
    if (f.area) parts.push(f.area.slice(2));
    if (f.year) parts.push("sold in " + f.year);
    if (f.beds) parts.push(f.beds === "6+" ? "6 or more bedrooms" : count(Number(f.beds), "bedroom", "bedrooms"));
    parts.push(money(f.lo) + " to " + money(f.hi));
    if ((f.mmin !== null && f.mmin > 0) || (f.mmax !== null && f.mmax < MILES_MAX)) {
      parts.push(milesFmt.format(f.mmin === null ? 0 : f.mmin) + " to " + milesFmt.format(f.mmax === null ? MILES_MAX : f.mmax) + " miles from campus");
    }
    ["garage", "basement", "fireplace"].forEach(function (k) {
      if (f[k] !== "any") parts.push(k + ": " + f[k]);
    });
    return parts.join(" · ");
  }

  function update() {
    var f = currentFilter(false);
    var result = compute(f);
    // The markers count each city's sales with every filter except the city
    // or campus choice, so the other cities stay visible while one is selected.
    var markerResult = f.area ? compute(currentFilter(true)) : result;
    result.cityCounts = {};
    Object.keys(markerResult.per_city).forEach(function (c) { result.cityCounts[c] = markerResult.per_city[c].sales; });
    lastResult = result;
    window.siteExplore.result = {
      sales: result.sales, median_price: result.median_price, median_dom: result.median_dom,
      dom_count: result.dom_count, median_miles: result.median_miles, per_city: result.per_city
    };

    var notes = [];
    var pmin = numberOrNull(state.pmin), pmax = numberOrNull(state.pmax);
    if (pmin !== null && pmin < PRICE_MIN) notes.push("Prices under $10,000 are outside the price scope, so the range starts at $10,000.");
    if (pmax !== null && pmax > PRICE_MAX) notes.push("Prices over $5,000,000 are outside the price scope, so the range stops at $5,000,000.");
    $("filter-summary").textContent = "Showing: " + describe(f) + ". " + notes.join(" ");

    var problem = null;
    if (f.lo > f.hi) problem = pmin !== null && pmax !== null && pmin > pmax ?
      "The minimum price is above the maximum price. Lower the minimum or raise the maximum." :
      "The price range is outside the price scope of $10,000 to $5,000,000. Try a range inside it.";
    else if (f.mmin !== null && f.mmax !== null && f.mmin > f.mmax) problem = "The minimum distance is above the maximum distance.";
    else if (!result.sales) problem = "No sales match these filters. Try removing a filter, or use Reset all filters.";

    var empty = $("explore-empty");
    if (problem) {
      empty.textContent = problem;
      empty.hidden = false;
      $("explore-charts").hidden = true;
    } else {
      empty.hidden = true;
      $("explore-charts").hidden = false;
    }

    $("ex-sales").textContent = intFmt.format(result.sales);
    $("ex-sales-note").textContent = "Sales from " + money(f.lo) + " to " + money(f.hi) + " that match the filters.";
    $("ex-price").textContent = money(result.median_price);
    $("ex-price-note").textContent = result.sales ? "Of " + count(result.sales, "sale", "sales") + "." : "";
    $("ex-dom").textContent = days(result.median_dom);
    $("ex-dom-note").textContent = result.sales ? "Of " + count(result.dom_count, "sale", "sales") + " with both a list and a contract date; " +
      count(result.sales - result.dom_count, "sale", "sales") + " skipped." : "";
    $("ex-miles").textContent = miles(result.median_miles);
    $("ex-miles-note").textContent = result.sales ? "Straight-line distance, of " + count(result.sales, "sale", "sales") + "." : "";

    styleMarkers(result);
    if (!problem) drawCharts(result, f);
    renderCompare();
    renderTable(result);
    saveState();
  }

  // ---------- Wiring ----------
  function wire() {
    Object.keys(FIELDS).forEach(function (k) {
      var el = $(FIELDS[k]);
      el.disabled = false;
      if (k === "pmin" || k === "pmax") window.siteMoney.attach(el);
      el.addEventListener(el.tagName === "SELECT" ? "change" : "input", function () {
        state[k] = k === "pmin" || k === "pmax" ? window.siteMoney.parse(el.value) : el.value;
        if (k === "mmin" || k === "mmax") syncSlider();   // typing moves the slider
        update();
      });
    });
    ["min", "max"].forEach(function (w) {
      var el = $("f-m" + w + "-range");
      el.disabled = false;
      el.addEventListener("input", function () { onSlider(w); });   // dragging fills the boxes
    });
    ["a", "b"].forEach(function (k) {
      var el = $("cmp-" + k);
      el.disabled = false;
      el.addEventListener("change", function () { compare[k] = el.value; renderCompare(); saveState(); });
    });
    $("f-reset").disabled = false;
    $("f-reset").addEventListener("click", function () {
      state = Object.assign({}, DEFAULTS);
      showState();
      update();
    });
    $("map-reset").addEventListener("click", function () { selectCity(""); });
    var copy = $("copy-link");
    copy.disabled = false;
    copy.addEventListener("click", function () {
      var done = function (ok) {
        $("copy-status").textContent = ok ? "Link copied." : "Copy the address from your browser's address bar.";
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(window.location.href).then(function () { done(true); }, function () { done(false); });
      } else {
        done(false);
      }
    });
  }

  window.siteExplore = {};
  window.siteDataPromise.then(function (data) {
    prepare(data);
    buildOptions();
    loadState();
    showState();
    wire();
    buildMap();
    update();
    $("explore-status").textContent = "";
    // Charts and markers take their colors from CSS variables: redraw them
    // when the theme changes.
    window.addEventListener("site-theme-change", function () {
      if (lastResult) update();
      document.documentElement.dataset.exploreTheme = window.siteTheme();
    });
    document.documentElement.dataset.exploreReady = "true";
  }).catch(function (err) {
    if (window.console) console.error(err);
    var s = $("explore-status");
    s.textContent = "Sorry, the sales data could not be loaded. Reload the page to try again.";
    s.classList.add("error");
  });

  // For the browser test: the map markers by city.
  window.siteExplore.markerFor = function (city) { return markers[city]; };
})();
