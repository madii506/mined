/* MINED coin page: the coin, its painting's progress, and the real SHRINCSnet block it was mined into. */
(function () {
  'use strict';
  var M = window.MINED, P = window.MinedPlan, $ = M.$;
  var mint = (location.pathname.split('/')[2] || new URLSearchParams(location.search).get('m') || '').trim();
  var root = $('#coinRoot'), coin = null, timer = null, drawn = null, tip = M.h('div', { class: 'tip' }), sumCache = null;
  document.body.appendChild(tip);

  function fail(msg) { root.innerHTML = '<div class="nf" style="min-height:50vh"><div><p class="eyebrow" style="justify-content:center"><b>COIN</b></p><h1 class="ph1">Not here.</h1><p class="lead" style="margin:16px auto 0">' + M.esc(msg) + '</p><div class="ctas" style="justify-content:center"><a class="btn pri" href="/launch">Launch a coin</a><a class="btn sec" href="/coins">All coins</a></div></div></div>'; }

  function steps(c) {
    var j = c.job || {}, st = j.status || c.status, ex = M.EXPLORER;
    var order = ['launched', 'queued', 'funding', 'funded', 'broadcast', 'mined'];
    var at = { queued: 1, funding: 2, funded: 3, broadcast: 4, mined: 5, failed: -1, launching: 0 }[c.status];
    function cls(i) { if (c.status === 'failed') return i <= 1 ? 'ok' : ''; return i < at ? 'ok' : i === at ? (at === 5 ? 'ok' : 'run') : ''; }
    var rows = [
      ['Launched on pump.fun', c.sig ? '<a target="_blank" rel="noopener" href="https://solscan.io/tx/' + c.sig + '">' + M.short(c.sig, 8, 8) + ' ↗</a> · ' + M.ago(c.launchedAt) : 'waiting for Solana'],
      ['In the painter queue', c.queuedAt ? 'queued ' + M.ago(c.queuedAt) : '—'],
      ['Test coins for the painter', j.claim && j.claim.txid ? 'faucet <a target="_blank" rel="noopener" href="' + ex + '/tx/' + j.claim.txid + '">' + M.short(j.claim.txid, 8, 8) + ' ↗</a>' : (at > 2 ? 'the painter wallet had enough' : 'when the painter wallet runs low, it asks the faucet')],
      ['21 row wallets funded', j.fund ? '<a target="_blank" rel="noopener" href="' + ex + '/tx/' + j.fund.txid + '">' + M.short(j.fund.txid, 8, 8) + ' ↗</a>' + (j.plan ? ' · ' + M.sbtc(j.plan.totalSats, 4) + ' sBTC' : '') : '—'],
      ['608 transactions in the mempool', j.broadcast ? 'sent ' + M.ago(j.broadcast.at) + ' after block ' + M.fmt(j.broadcast.after) : '—'],
      ['Mined', j.mined ? 'block <a target="_blank" rel="noopener" href="' + ex + '/block/' + j.mined.hash + '">#' + M.fmt(j.mined.height) + ' ↗</a>' + (j.mined.clean ? ' · every square in place' : ' · ' + M.esc(j.note || '')) : '—']
    ];
    return '<div class="tl">' + rows.map(function (r, i) { return '<div class="e ' + cls(i) + '"><i>' + (cls(i) === 'ok' ? '✓' : '') + '</i><div><b>' + r[0] + '</b><span>' + r[1] + '</span></div></div>'; }).join('') + '</div>';
  }

  function render(c) {
    var j = c.job || {}, live = /queued|funding|funded|broadcast/.test(c.status);
    var links = '<a class="pill copy" id="ca" title="Copy the mint">' + M.short(c.mint, 6, 6) + ' ⧉</a>' +
      '<a class="pill" target="_blank" rel="noopener" href="https://pump.fun/coin/' + c.mint + '">pump.fun ↗</a>' +
      '<a class="pill" target="_blank" rel="noopener" href="https://dexscreener.com/solana/' + c.mint + '">chart ↗</a>' +
      (c.twitter ? '<a class="pill" target="_blank" rel="noopener" href="' + M.esc(c.twitter) + '">X ↗</a>' : '') +
      (c.website ? '<a class="pill" target="_blank" rel="noopener" href="' + M.esc(c.website) + '">site ↗</a>' : '') +
      (c.telegram ? '<a class="pill" target="_blank" rel="noopener" href="' + M.esc(c.telegram) + '">telegram ↗</a>' : '');
    root.innerHTML =
      '<div class="chead"><div class="lg2" style="background-image:url(' + M.esc(c.image || '') + ')"></div><div><p class="eyebrow" style="margin:0 0 10px"><b>$' + M.esc(c.symbol) + '</b> ' + M.esc(c.statusText || c.status) + '</p><h1>' + M.esc(c.name) + '</h1><div class="sub">' + links + '</div></div>' +
      '<div class="acts"><a class="btn pri" target="_blank" rel="noopener" href="https://pump.fun/coin/' + c.mint + '"><span class="shine"></span>Trade on pump.fun</a></div></div>' +
      (c.description ? '<p class="lead" style="margin-top:22px">' + M.esc(c.description) + '</p>' : '') +
      '<div class="cbody"><div><div class="screen"><div class="bar"><i></i><i></i><i></i><span id="bTitle" style="margin-left:0">' + (j.mined ? 'block #' + M.fmt(j.mined.height) + ' · as the explorer draws it' : 'the planned block · ' + (live ? 'painting soon' : 'preview')) + '</span><span id="bCount"></span></div><canvas id="cblk"></canvas></div>' +
      '<div class="ctrl"><div class="readout" id="bRead">' + (j.mined ? 'Hover a square to see its transaction.' : 'This is how the block will look once it is mined.') + '</div></div></div>' +
      '<div><div class="panel" style="padding:22px"><p class="eyebrow" style="margin-bottom:18px"><b>' + (live ? '<span class="dot ' + c.status + ' live" style="display:inline-block;margin-right:8px"></span>' : '') + 'PAINTING</b> ' + M.esc(j.note || c.statusText || '') + '</p>' + steps(c) +
      '<div class="kv"><span>Pixels</span><b>441 · 21 × 21</b><span>Cost</span><b>' + (j.plan ? M.sbtc(j.plan.totalSats, 4) + ' test BTC' : '—') + '</b><span>Row rate</span><b>' + (j.plan ? j.plan.base + ' sat/vB' : '—') + '</b><span>Mint in every pixel</span><b class="mono">' + c.mint + '</b></div>' +
      ((j.log && j.log.length) ? '<div class="logbox">' + j.log.slice().reverse().map(function (l) { return '<div><b>' + new Date(l.at).toISOString().slice(11, 19) + '</b>' + M.esc(l.msg) + '</div>'; }).join('') + '</div>' : '') +
      '</div><div class="panel" style="padding:22px;margin-top:16px"><p class="eyebrow" style="margin-bottom:14px"><b>THE LOGO</b> as 441 squares</p><canvas id="cpix" style="width:100%;max-width:300px;aspect-ratio:1/1;image-rendering:pixelated"></canvas></div></div></div>';
    $('#ca').addEventListener('click', function () { M.copy(c.mint, 'Mint copied'); });
    drawPix(c); drawBlock(c);
  }

  function drawPix(c) {
    var cv = $('#cpix'); if (!cv || !c.levels) return;
    var f = M.fit(cv), x = f.ctx, st = f.w / 21, g = Math.max(1, st * 0.12);
    x.fillStyle = '#11131F'; x.fillRect(0, 0, f.w, f.w);
    for (var r = 0; r < 21; r++) for (var cc = 0; cc < 21; cc++) { x.fillStyle = '#' + P.COLOURS[c.levels[r][cc]]; x.fillRect(cc * st + g / 2, r * st + g / 2, st - g, st - g); }
  }

  function drawBlock(c) {
    var cv = $('#cblk'); if (!cv) return;
    var j = c.job || {};
    if (j.mined && j.mined.hash) {
      (sumCache && sumCache.h === j.mined.hash ? Promise.resolve(sumCache.s) : M.summary(j.mined.hash)).then(function (sum) {
        sumCache = { h: j.mined.hash, s: sum };
        var ours = {}; (j.rows || []).forEach(function (r) { r.forEach(function (t) { ours[t] = 1; }); });
        var placed = P.layout(M.summaryToTxs(sum));
        drawn = { placed: placed, sum: sum, ours: ours, mined: true };
        paintBlock();
        $('#bCount').textContent = M.fmt(sum.length) + ' tx';
      }).catch(function () { $('#bRead').textContent = 'The explorer is not answering; showing the plan.'; plan(c); });
    } else plan(c);
  }
  function plan(c) {
    if (!c.levels) return;
    var pl = P.makePlan(c.levels, {}), txs = P.previewTxs(pl), placed = P.layout(txs), j = c.job || {};
    var upto = c.status === 'broadcast' ? placed.length : null;
    drawn = { placed: placed, txs: txs, mined: false };
    if (c.status === 'broadcast' || c.status === 'funded') animate(placed); else paintBlock();
    $('#bCount').textContent = '609 tx';
  }
  var anim = 0;
  function animate(placed) {
    cancelAnimationFrame(anim); var t0 = performance.now();
    (function f(t) { var n = Math.floor(((t - t0) % 9000) / 7000 * placed.length); M.drawBlock($('#cblk'), placed, { upto: Math.min(n, placed.length) }); anim = requestAnimationFrame(f); })(t0);
  }
  function paintBlock(hi) { if (!drawn) return; cancelAnimationFrame(anim); drawn.hit = M.drawBlock($('#cblk'), drawn.placed, { hi: hi }); }

  document.addEventListener('mousemove', function (ev) {
    var cv = $('#cblk'); if (!cv || !drawn || !drawn.hit || ev.target !== cv) { tip.classList.remove('on'); return; }
    var r = cv.getBoundingClientRect(), i = drawn.hit.at(ev.clientX - r.left, ev.clientY - r.top);
    if (i < 0) { tip.classList.remove('on'); return; }
    var html;
    if (drawn.mined) { var t = drawn.sum[i], rate = t.vsize ? t.fee / t.vsize : 0; html = '<b>#' + (i + 1) + (drawn.ours[t.txid] ? ' · MINED' : i === 0 ? ' · coinbase' : ' · other') + '</b><br>' + M.short(t.txid, 10, 10) + '<br>' + M.fmt(t.vsize, t.vsize % 1 ? 2 : 0) + ' vB · <span class="sw" style="background:#' + P.COLOURS[P.levelOf(rate)] + '"></span>' + M.fmt(rate, rate < 10 ? 2 : 1) + ' sat/vB'; }
    else { var tx = drawn.txs[i], rt = tx[0] ? tx[1] / tx[0] : 0; html = '<b>#' + (i + 1) + ' · planned</b><br>' + M.fmt(tx[0], 2) + ' vB · <span class="sw" style="background:#' + P.COLOURS[P.levelOf(rt)] + '"></span>' + M.fmt(rt, rt < 10 ? 2 : 1) + ' sat/vB'; }
    tip.innerHTML = html; tip.classList.add('on'); tip.style.left = Math.min(innerWidth - 240, ev.clientX + 16) + 'px'; tip.style.top = ev.clientY + 16 + 'px';
  });
  document.addEventListener('click', function (ev) {
    var cv = $('#cblk'); if (!cv || ev.target !== cv || !drawn || !drawn.mined || !drawn.hit) return;
    var r = cv.getBoundingClientRect(), i = drawn.hit.at(ev.clientX - r.left, ev.clientY - r.top);
    if (i >= 0) window.open(M.EXPLORER + '/tx/' + drawn.sum[i].txid, '_blank', 'noopener');
  });

  function finishPending() {
    var p = null; try { p = JSON.parse(localStorage.getItem('mined:pending') || 'null'); } catch (e) {}
    if (p && p.mint === mint && p.sig) return M.api('submit', null, { mint: mint, sig: p.sig }).catch(function () {});
    return Promise.resolve();
  }
  function load(first) {
    M.api('coin', { m: mint }).then(function (j) {
      if (j._status === 202 && j.draft) {
        if (first) root.innerHTML = '<div class="ph" style="min-height:40vh">This coin is still being launched. Waiting for Solana…</div>';
        finishPending(); return;
      }
      var c = j.coin, changed = !coin || coin.status !== c.status || (coin.job && coin.job.note) !== (c.job && c.job.note) || JSON.stringify((coin.job || {}).log) !== JSON.stringify((c.job || {}).log);
      coin = c; if (changed) render(c);
      document.title = '$' + c.symbol + ' · MINED';
      if (c.status === 'mined' || c.status === 'failed') { clearInterval(timer); timer = null; }
    }).catch(function (e) { if (first) fail(e.status === 404 ? 'No MINED coin has that mint address.' : 'Could not load this coin right now.'); });
  }
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint)) { fail('That is not a Solana mint address.'); return; }
  load(true); timer = setInterval(function () { load(false); }, 8000);
  window.addEventListener('resize', function () { if (drawn) paintBlock(); if (coin) drawPix(coin); });
})();
