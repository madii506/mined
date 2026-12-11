/* MINED plan: how a 21 x 21 logo becomes one SHRINCSnet block.
   Shared by the browser (preview, cost) and the server (the painter).
   Explorer rules from mempool v3.3.2 as SHRINCSnet runs it: 86 units wide, first fit, rows grow up,
   side = clamp(round(sqrt(1.1 * vsize / 140.671)), 1, 86), colour = fee / vsize in 39 fixed levels. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MinedPlan = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var GRID = 86, COLS = 21, ROWS = 21;
  var V_PX = 1604.5;      // stateless SHRINCS spend + 32-byte OP_RETURN (the coin's mint): a 4 x 4 square
  var V_SM = 262.25;      // stateful SHRINCS spend, one output: a 1 x 1 square
  var V_COINBASE = 222;   // the signet coinbase as the explorer sizes it
  var KEEP = 1000;        // sats each row's child sends back to the painter wallet
  var FLOOR = 32;         // lowest row rate (sat/vB): above the other 21 x 21 painters seen on SHRINCSnet (about 30)
  var STEP = 0.05;        // rate gap between rows, so they land in order
  var MAX_RATE = 9000;    // stay under bitcoind's default maxfeerate (10,000 sat/vB)
  var MAX_LEVEL = 30;     // colours used for logos: up to 700-800 sat/vB
  var BG_LEVEL = 0;       // the frame and transparent pixels

  var FEE_LEVELS = [0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 30, 40, 50, 60, 70, 80, 90, 100, 125, 150, 175, 200, 250, 300, 350, 400, 500, 600, 700, 800, 900, 1000, 1200, 1400, 1600, 1800, 2000];
  var COLOURS = ['007d3d', '557d00', '5d7d01', '637d02', '6d7d04', '757d05', '7d7d06', '867d08', '8c7d09', '957d0b', '9b7d0c', 'a67d0e', 'aa7d0f', 'b27d10', 'bb7d11', 'bf7d12', 'bf7815', 'bf7319', 'be6c1e', 'be6820', 'bd6125', 'bd5c28', 'bc552d', 'bc4f30', 'bc4a34', 'bb4339', 'bb3d3c', 'bb373f', 'ba3243', 'b92b48', 'b9254b', 'b8214d', 'b71d4f', 'b61951', 'b41453', 'b30e55', 'b10857', 'b00259', 'ae005b'];
  var RGB = COLOURS.map(function (h) { return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; });

  function squareSize(vsize) {
    var s = Math.round(Math.sqrt(1.1 * vsize / (1e6 / Math.pow(GRID / 1.02, 2))));
    return Math.max(1, Math.min(GRID, s));
  }
  function levelOf(rate) {
    rate = Math.max(0, rate);
    for (var i = 0; i < FEE_LEVELS.length; i++) if (rate < FEE_LEVELS[i]) return i - 1;
    return COLOURS.length - 1;
  }
  function levelBand(level) {
    var lo = FEE_LEVELS[level];
    var hi = level + 1 < FEE_LEVELS.length ? FEE_LEVELS[level + 1] : lo * 1.5;
    return [lo, hi];
  }
  // an integer fee whose rate lands inside the colour's band
  function feeFor(level, v) {
    var b = levelBand(level), target = level === 0 ? 0.5 : b[0] + 0.35 * (b[1] - b[0]);
    var fee = Math.max(1, Math.round(target * v));
    while (levelOf(fee / v) < level) fee++;
    while (fee > 1 && levelOf(fee / v) > level) fee--;
    return fee;
  }

  /* Explorer layout: [[vsize, fee], ...] in block order -> [{x, y, s, l}] with y = 0 at the bottom. */
  function layout(txs) {
    var used = [], out = [];
    function free(x, y, s) {
      for (var yy = y; yy < y + s; yy++) {
        var row = used[yy]; if (!row) continue;
        for (var xx = x; xx < x + s; xx++) if (row[xx]) return false;
      }
      return true;
    }
    var lowest = 0; // rows below this are full
    for (var i = 0; i < txs.length; i++) {
      var v = txs[i][0], f = txs[i][1], s = squareSize(v), spot = null;
      while (lowest < used.length && used[lowest].full) lowest++;
      for (var y = lowest; y < used.length && !spot; y++) {
        if (used[y].full) continue;
        for (var x = 0; x <= GRID - s; x++) if (free(x, y, s)) { spot = [x, y]; break; }
      }
      if (!spot) spot = [0, used.length];
      while (used.length < spot[1] + s) { var r = new Array(GRID); r.n = 0; r.full = false; used.push(r); }
      for (var yy = spot[1]; yy < spot[1] + s; yy++) {
        for (var xx = spot[0]; xx < spot[0] + s; xx++) { used[yy][xx] = 1; }
        used[yy].n += s; if (used[yy].n >= GRID) used[yy].full = true;
      }
      out.push({ x: spot[0], y: spot[1], s: s, l: levelOf(v ? f / v : 0) });
    }
    return out;
  }

  /* levels: 21 rows of 21 colour levels, levels[0] = TOP row of the picture. */
  function makePlan(levels, opt) {
    opt = opt || {};
    var top = opt.mempoolTop || 0, floor = opt.floor == null ? FLOOR : opt.floor;
    var chains = [], worst = 0;
    for (var k = 0; k < ROWS; k++) {
      var row = levels[ROWS - 1 - k];            // chain 0 = the bottom row
      var txs = [];
      if (k > 0) txs.push(['lead', V_SM, feeFor(BG_LEVEL, V_SM)]);
      for (var c = 0; c < COLS; c++) txs.push(['pixel', V_PX, feeFor(row[c], V_PX)]);
      for (var f = 0; f < 6; f++) txs.push(['filler', V_SM, feeFor(BG_LEVEL, V_SM)]);
      txs.push(['child', V_SM, 0]);
      var rf = 0, rv = 0, best = 0;
      for (var t = 0; t < txs.length - 7; t++) { rf += txs[t][2]; rv += txs[t][1]; best = Math.max(best, rf / rv); }
      worst = Math.max(worst, best);
      chains.push({ txs: txs, prefixMax: best });
    }
    var base = Math.max(floor, worst * 1.06 + 1, top * 1.3 + 2);
    var total = 0, totalV = 0, n = 0;
    chains.forEach(function (ch, k) {
      var R = base + (ROWS - 1 - k) * STEP;
      var size = 0, paid = 0;
      ch.txs.forEach(function (t) { size += t[1]; });
      ch.txs.slice(0, -7).forEach(function (t) { paid += t[2]; });
      var lift = Math.ceil(R * size) - paid;     // what the 7 end transactions must pay together
      var ends = ch.txs.slice(-7), cap = Math.floor(MAX_RATE * V_SM), low = feeFor(BG_LEVEL, V_SM);
      // the child takes the lift first, then the fillers from the last one back; the rest stay cheap
      var rest = lift - low * 6;
      for (var e = ends.length - 1; e >= 0; e--) {
        var give = e === ends.length - 1 ? Math.min(cap, Math.max(low, rest)) : Math.min(cap - low, Math.max(0, rest));
        ends[e][2] = e === ends.length - 1 ? give : low + give;
        rest -= give;
      }
      if (rest > 0) throw new Error('row ' + k + ' needs more lift than its end transactions can carry');
      var fees = 0; ch.txs.forEach(function (t) { fees += t[2]; });
      ch.R = R; ch.size = size; ch.fees = fees; ch.fund = fees + KEEP;
      total += ch.fund; totalV += size; n += ch.txs.length;
    });
    return { rows: ROWS, cols: COLS, base: base, chains: chains, totalSats: total, vsize: totalV, txCount: n, pixelVsize: V_PX, smallVsize: V_SM };
  }

  function previewTxs(plan) {
    var seq = [[V_COINBASE, 0]];
    plan.chains.forEach(function (ch) { ch.txs.forEach(function (t) { seq.push([t[1], t[2]]); }); });
    return seq;
  }

  // nearest explorer colour ("redmean" distance), levels 0..maxLevel
  function nearestLevel(r, g, b, maxLevel) {
    var best = 0, bd = 1e18, m = maxLevel == null ? MAX_LEVEL : maxLevel;
    for (var i = 0; i <= m; i++) {
      var p = RGB[i], rm = (r + p[0]) / 2;
      var d = (2 + rm / 256) * (r - p[0]) * (r - p[0]) + 4 * (g - p[1]) * (g - p[1]) + (2 + (255 - rm) / 256) * (b - p[2]) * (b - p[2]);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  /* rgba: Uint8ClampedArray of a 21 x 21 image (row-major, top row first) -> levels[21][21] */
  function levelsFromRGBA(rgba, opt) {
    opt = opt || {};
    var out = [];
    for (var y = 0; y < ROWS; y++) {
      var row = [];
      for (var x = 0; x < COLS; x++) {
        var i = (y * COLS + x) * 4, a = rgba[i + 3] / 255;
        if (a < 0.5) { row.push(opt.bg == null ? BG_LEVEL : opt.bg); continue; }
        row.push(nearestLevel(rgba[i], rgba[i + 1], rgba[i + 2], opt.maxLevel));
      }
      out.push(row);
    }
    return out;
  }

  /* MINED tones: the logo's background becomes the cheapest colour (dark green) and its other
     colours become up to three warm tones, ordered by brightness. Cheap, readable, and Bitcoin-orange
     on top. rgba as above; returns levels[21][21]. */
  var TONES = [0, 5, 10, 14];
  function lum(r, g, b) { return 0.2126 * r + 0.7152 * g + 0.0722 * b; }
  function d2(a, b) { var dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2]; return dr * dr + dg * dg + db * db; }
  function toneLevels(rgba, opt) {
    opt = opt || {};
    var tones = opt.tones || TONES, n = COLS * ROWS, px = [], opaque = [];
    for (var i = 0; i < n; i++) {
      var a = rgba[i * 4 + 3];
      px.push([rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2], a]);
    }
    // background: transparent pixels, plus the most common colour on the border ring if the logo is opaque there
    var ring = {}, bestKey = null, bestN = 0;
    for (var y = 0; y < ROWS; y++) for (var x = 0; x < COLS; x++) {
      if (x > 0 && y > 0 && x < COLS - 1 && y < ROWS - 1) continue;
      var p = px[y * COLS + x]; if (p[3] < 128) continue;
      var key = (p[0] >> 4) + ',' + (p[1] >> 4) + ',' + (p[2] >> 4);
      ring[key] = (ring[key] || 0) + 1; if (ring[key] > bestN) { bestN = ring[key]; bestKey = key; }
    }
    var bg = null;
    if (bestKey && bestN >= 20) {
      var sum = [0, 0, 0], cnt = 0;
      for (var y2 = 0; y2 < ROWS; y2++) for (var x2 = 0; x2 < COLS; x2++) {
        if (x2 > 0 && y2 > 0 && x2 < COLS - 1 && y2 < ROWS - 1) continue;
        var q = px[y2 * COLS + x2]; if (q[3] < 128) continue;
        if ((q[0] >> 4) + ',' + (q[1] >> 4) + ',' + (q[2] >> 4) === bestKey) { sum[0] += q[0]; sum[1] += q[1]; sum[2] += q[2]; cnt++; }
      }
      bg = [sum[0] / cnt, sum[1] / cnt, sum[2] / cnt];
    }
    var isBg = px.map(function (p) { return p[3] < 128 || (bg && d2(p, bg) < 40 * 40); });
    px.forEach(function (p, i2) { if (!isBg[i2]) opaque.push(i2); });
    var k = Math.min(tones.length - 1, opt.k || 3, opaque.length);
    var out = new Array(n).fill(tones[0]);
    if (k > 0) {
      // k-means on the foreground, seeded at brightness quantiles, deterministic
      var sorted = opaque.slice().sort(function (a2, b2) { return lum.apply(null, px[a2]) - lum.apply(null, px[b2]); });
      var cents = [];
      for (var c = 0; c < k; c++) cents.push(px[sorted[Math.floor((c + 0.5) * sorted.length / k)]].slice(0, 3));
      var assign = new Array(n).fill(0);
      for (var it = 0; it < 12; it++) {
        var acc = cents.map(function () { return [0, 0, 0, 0]; });
        opaque.forEach(function (i3) {
          var best = 0, bd = 1e18;
          for (var c2 = 0; c2 < k; c2++) { var dd = d2(px[i3], cents[c2]); if (dd < bd) { bd = dd; best = c2; } }
          assign[i3] = best; var A = acc[best]; A[0] += px[i3][0]; A[1] += px[i3][1]; A[2] += px[i3][2]; A[3]++;
        });
        cents = cents.map(function (cc, c3) { var A = acc[c3]; return A[3] ? [A[0] / A[3], A[1] / A[3], A[2] / A[3]] : cc; });
      }
      // merge clusters that ended up the same colour, then brightest cluster -> brightest tone
      var counts = cents.map(function () { return 0; }); opaque.forEach(function (i5) { counts[assign[i5]]++; });
      var groups = [];
      cents.forEach(function (cc, c5) {
        if (!counts[c5]) return;
        for (var g = 0; g < groups.length; g++) if (d2(groups[g].c, cc) < 24 * 24) { groups[g].ids.push(c5); return; }
        groups.push({ c: cc, ids: [c5] });
      });
      groups.sort(function (a3, b3) { return lum(a3.c[0], a3.c[1], a3.c[2]) - lum(b3.c[0], b3.c[1], b3.c[2]); });
      var toneOf = {}, used = tones.slice(1).slice(-groups.length);
      groups.forEach(function (g2, r) { g2.ids.forEach(function (id) { toneOf[id] = used[r]; }); });
      opaque.forEach(function (i4) { out[i4] = toneOf[assign[i4]]; });
    }
    var levels = [];
    for (var y3 = 0; y3 < ROWS; y3++) levels.push(out.slice(y3 * COLS, y3 * COLS + COLS));
    return levels;
  }

  return {
    TONES: TONES, toneLevels: toneLevels,
    GRID: GRID, COLS: COLS, ROWS: ROWS, V_PX: V_PX, V_SM: V_SM, V_COINBASE: V_COINBASE, KEEP: KEEP,
    FLOOR: FLOOR, MAX_LEVEL: MAX_LEVEL, BG_LEVEL: BG_LEVEL, FEE_LEVELS: FEE_LEVELS, COLOURS: COLOURS, RGB: RGB,
    squareSize: squareSize, levelOf: levelOf, levelBand: levelBand, feeFor: feeFor, layout: layout,
    makePlan: makePlan, previewTxs: previewTxs, nearestLevel: nearestLevel, levelsFromRGBA: levelsFromRGBA
  };
});
