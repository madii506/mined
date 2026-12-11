/* MINED docs: the colour level strip, one band drawn with the real layout, the table of contents. */
(function () {
  'use strict';
  var M = window.MINED, P = window.MinedPlan, $ = M.$;
  var lv = $('#levels');
  if (lv) lv.innerHTML = P.COLOURS.map(function (c, i) { return '<span title="' + P.FEE_LEVELS[i] + (P.FEE_LEVELS[i + 1] ? '–' + P.FEE_LEVELS[i + 1] : '+') + ' sat/vB" style="background:#' + c + '"><em>' + P.FEE_LEVELS[i] + '</em></span>'; }).join('');
  var cv = $('#band');
  if (cv) {
    // band 2 of the cat: lead, 21 pixels, 6 fillers, child, drawn with the explorer's placement
    var plan = P.makePlan(M.iconLevels('cat', 0, 14), {}), txs = P.previewTxs(plan), placed = P.layout(txs);
    var startIdx = 1 + plan.chains[0].txs.length, ch = plan.chains[1].txs.length;
    var rowBand = placed.slice(startIdx, startIdx + ch), lowRow = 4;
    var t0 = 0;
    M.loop(cv, function (t) {
      if (!t0) t0 = t; var n = Math.floor(((t - t0) % 5200) / 3600 * (ch + 1));
      var f = M.fit(cv), x = f.ctx, cell = f.w / 86, rows = 6;
      x.fillStyle = '#11131F'; x.fillRect(0, 0, f.w, f.h);
      x.fillStyle = 'rgba(255,255,255,.05)'; x.fillRect(0, f.h - cell * 1.2, f.w, 1);
      for (var k = 0; k < Math.min(n, rowBand.length); k++) {
        var p = rowBand[k], y = (rows - (p.y - lowRow) - p.s) * cell, s = p.s * cell, pad = Math.max(0.6, cell * 0.16);
        x.fillStyle = '#' + P.COLOURS[p.l]; x.fillRect(p.x * cell + pad, y + pad, s - 2 * pad, s - 2 * pad);
      }
      x.fillStyle = '#A39A8E'; x.font = '500 11px GeistMono, monospace';
      var kinds = plan.chains[1].txs, kk = Math.min(n, kinds.length) - 1;
      if (kk >= 0) x.fillText(kinds[kk][0] + ' · ' + kinds[kk][1] + ' vB', 10, 14);
    });
  }
  var links = M.$$('.toc a'), heads = links.map(function (a) { return $(a.getAttribute('href')); });
  function spy() { var y = scrollY + 120, on = 0; heads.forEach(function (h, i) { if (h && h.offsetTop <= y) on = i; }); links.forEach(function (a, i) { a.classList.toggle('on', i === on); }); }
  addEventListener('scroll', spy, { passive: true }); spy();
})();
