// Shared chart helpers for report.js and explore.js:
// - value axes that end just past the largest value (no empty half-charts),
// - value labels on the highlighted (answer) bars, with exactly the room they need,
// - tooltips in the site's style (font, colors, corner radius, padding).
// They only change how charts look, never how a number is computed.
(function () {
  "use strict";

  function cssVar(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }
  function px(name, fallback) { var v = parseFloat(cssVar(name)); return isFinite(v) ? v : fallback; }

  // A "nice" tick step (1, 2, 2.5 or 5 times a power of ten; no 2.5 for
  // whole numbers) that gives at most `count` steps over `range`.
  function niceStep(range, count, integer) {
    if (!(range > 0)) return 1;
    var raw = range / count, p = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10));
    var steps = integer ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10];
    for (var i = 0; i < steps.length; i++) {
      if (steps[i] * p >= raw - 1e-9) return integer ? Math.max(1, Math.round(steps[i] * p)) : steps[i] * p;
    }
    return 10 * p;
  }

  // The next nice step below `step`.
  function smallerStep(step, integer) {
    var p = Math.pow(10, Math.floor(Math.log(step) / Math.LN10 + 1e-9));
    var steps = integer ? [0.5, 1, 2, 5] : [0.5, 1, 2, 2.5, 5];
    for (var i = steps.length - 1; i >= 0; i--) {
      var c = steps[i] * p;
      if (c < step * (1 - 1e-9)) return integer ? Math.max(1, Math.round(c)) : c;
    }
    return step;
  }

  function tickCount(min, max, step) {
    return Math.floor(max / step + 1e-9) - Math.ceil(min / step - 1e-9) + 1;
  }

  // The range of a value axis: from 0 (or a little below the lowest value) to
  // a little past the highest value. opts: ticks (most steps), integer, pad.
  function valueRange(values, opts) {
    opts = opts || {};
    var v = values.filter(function (x) { return typeof x === "number" && isFinite(x); });
    if (!v.length) return { min: 0, max: 1, step: 1 };
    var lo = Math.min(0, Math.min.apply(null, v)), hi = Math.max(0, Math.max.apply(null, v));
    if (hi === lo) hi = lo + 1;
    var pad = (hi - lo) * (opts.pad === undefined ? 0.02 : opts.pad);
    var min = lo < 0 ? lo - pad : 0, max = hi > 0 ? hi + pad : 0;
    var step = niceStep(max - min, opts.ticks || 6, opts.integer);
    // At least three labeled ticks: use a smaller step if the range is short.
    while (tickCount(min, max, step) < 3 && step > (opts.integer ? 1 : 0)) {
      var smaller = smallerStep(step, opts.integer);
      if (smaller >= step) break;
      step = smaller;
    }
    return { min: min, max: max, step: step };
  }

  // Applies a range to a Chart.js linear axis. The ticks are the multiples of
  // the step inside the range (Chart.js would otherwise spread ticks evenly
  // between the two ends), so the axis can end just past the data.
  function applyRange(axis, range, format) {
    axis.min = range.min;
    axis.max = range.max;
    axis.grace = 0;
    delete axis.suggestedMin;
    delete axis.suggestedMax;
    axis.beginAtZero = range.min >= 0;
    delete axis.ticks.maxTicksLimit;
    delete axis.ticks.stepSize;
    axis.afterBuildTicks = function (scale) {
      var ticks = [];
      var first = Math.ceil(range.min / range.step - 1e-9), last = Math.floor(range.max / range.step + 1e-9);
      for (var k = first; k <= last; k++) ticks.push({ value: Math.round(k * range.step * 1e6) / 1e6 + 0 });
      scale.ticks = ticks;
    };
    axis.ticks.callback = function (value) { return format(value); };
    // On a narrow chart, labels that would touch are skipped (the grid stays).
    axis.ticks.autoSkip = true;
    axis.ticks.autoSkipPadding = 20;
    axis.ticks.maxRotation = 0;
    return axis;
  }

  // The font for value labels drawn on charts.
  function labelFont() { return "600 12px " + cssVar("--font-body"); }

  // Width in pixels of the widest text, in the value-label font.
  var measureCtx = null;
  function textWidth(texts) {
    measureCtx = measureCtx || document.createElement("canvas").getContext("2d");
    measureCtx.font = labelFont();
    return texts.reduce(function (w, t) { return Math.max(w, measureCtx.measureText(t).width); }, 0);
  }

  // Writes the value next to each highlighted bar: past the end of a positive
  // bar, and on the other side of the zero line for a negative bar, so it
  // never overlaps the city names. The formatter is kept on the dataset
  // (Chart.js would call a function in its options as a "scriptable" option).
  // The boxes of the drawn labels are kept on chart.$valueLabels for tests.
  var valueLabels = {
    id: "valueLabels",
    afterDatasetsDraw: function (chart) {
      var ds = chart.data.datasets[0];
      chart.$valueLabels = [];
      if (!ds || !ds.format) return;
      var meta = chart.getDatasetMeta(0);
      var horizontal = chart.options.indexAxis === "y";
      var ctx = chart.ctx;
      ctx.save();
      ctx.fillStyle = cssVar("--text-primary");
      ctx.font = labelFont();
      meta.data.forEach(function (bar, i) {
        if (!ds.highlight || !ds.highlight[i]) return;
        var text = ds.format(ds.data[i]);
        var w = ctx.measureText(text).width, x, y;
        if (horizontal) {
          var neg = ds.data[i] < 0;
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          x = neg ? bar.base + 6 : bar.x + 6;
          y = bar.y;
          ctx.fillText(text, x, y);
          chart.$valueLabels.push({ text: text, left: x, right: x + w, top: y - 7, bottom: y + 7 });
        } else {
          ctx.textAlign = "center";
          ctx.textBaseline = "bottom";
          x = bar.x;
          y = bar.y - 4;
          ctx.fillText(text, x, y);
          chart.$valueLabels.push({ text: text, left: x - w / 2, right: x + w / 2, top: y - 14, bottom: y });
        }
      });
      ctx.restore();
    }
  };

  // Room to leave beside or above the plot for the value labels.
  function labelRoom(texts, horizontal) {
    if (!texts.length) return horizontal ? 8 : 6;
    return horizontal ? Math.ceil(textWidth(texts)) + 12 : 22;
  }

  // Chart.js defaults: the site font and the theme's tooltip style. Called
  // before every redraw, so a theme change updates the tooltips too.
  function theme() {
    if (typeof window.Chart === "undefined") return;
    var font = cssVar("--font-body");
    Chart.defaults.font.family = font;
    Chart.defaults.font.size = 12;
    Chart.defaults.color = cssVar("--text-secondary");
    var t = Chart.defaults.plugins.tooltip;
    t.backgroundColor = cssVar("--tooltip-bg");
    t.titleColor = cssVar("--tooltip-text");
    t.bodyColor = cssVar("--tooltip-text");
    t.borderColor = cssVar("--tooltip-border");
    t.borderWidth = 1;
    t.cornerRadius = px("--radius-sm", 6);
    t.padding = { top: 8, bottom: 8, left: 12, right: 12 };
    t.caretSize = 6;
    t.caretPadding = 6;
    t.displayColors = false;
    t.titleFont = { family: font, size: 13, weight: "600" };
    t.bodyFont = { family: font, size: 13, weight: "400" };
    t.titleMarginBottom = 4;
    t.bodySpacing = 3;
  }

  // An axis in the site style. title: the axis title, with units.
  function axis(title, extra) {
    // On a phone a long title is split over two lines, so Chart.js does not
    // squeeze it to the width of the axis.
    // The units in brackets go on the second line when they can.
    if (title && window.innerWidth < 600 && title.length > 22) {
      var m = title.match(/^(.*?) (\([^()]*\))$/);
      title = m && m[1].length <= 22 ? [m[1], m[2]] : wrap(title, 22);
    }
    var a = {
      title: { display: !!title, text: title, color: cssVar("--text-secondary"), font: { size: 13, weight: "600" }, padding: { top: 6, bottom: 2 } },
      ticks: { color: cssVar("--text-secondary"), font: { size: 12 } },
      grid: { color: cssVar("--grid") },
      border: { color: cssVar("--axis") }
    };
    return Object.assign(a, extra || {});
  }

  // Splits a long tooltip line at a comma or space so it fits a phone.
  function wrap(text, max) {
    max = max || 38;
    var lines = [], rest = String(text);
    while (rest.length > max) {
      var cut = rest.lastIndexOf(", ", max);
      var sep = 2;
      if (cut < max / 2) { cut = rest.lastIndexOf(" ", max); sep = 1; }
      if (cut < 1) break;
      lines.push(rest.slice(0, cut + (sep === 2 ? 1 : 0)));
      rest = rest.slice(cut + sep);
    }
    // A very short last piece, such as "(%)", stays on the line before it.
    if (lines.length && rest.length <= 4) lines[lines.length - 1] += " " + rest;
    else lines.push(rest);
    return lines;
  }

  window.siteCharts = {
    cssVar: cssVar, niceStep: niceStep, valueRange: valueRange, applyRange: applyRange,
    valueLabels: valueLabels, labelRoom: labelRoom, theme: theme, axis: axis, wrap: wrap
  };
})();
