/* MINED painter page: the painter wallet, its balance and queue, and how anyone can fuel it. */
(function () {
  'use strict';
  var M = window.MINED, $ = M.$, addr = null, tip = null;

  // faucet -> painter wallet -> 21 row wallets -> one block, with coins flowing along
  var svg = $('#flow');
  if (svg) {
    var nodes = [['Faucet', 'free test coins', 90], ['Painter wallet', 'P2MR · SHRINCS', 330], ['21 row wallets', 'one chain each', 600], ['One block', '441 squares', 880]];
    var h = '';
    nodes.forEach(function (n, i) {
      h += '<g><rect x="' + (n[2] - 85) + '" y="45" width="170" height="80" rx="14" fill="#151311" stroke="rgba(255,240,220,.15)"/><text x="' + n[2] + '" y="80" text-anchor="middle" fill="#F5EFE6" font-family="Geist" font-weight="700" font-size="18">' + n[0] + '</text><text x="' + n[2] + '" y="104" text-anchor="middle" fill="#A39A8E" font-family="GeistMono" font-size="12">' + n[1] + '</text></g>';
      if (i < nodes.length - 1) h += '<path d="M' + (n[2] + 85) + ' 85 L' + (nodes[i + 1][2] - 85) + ' 85" stroke="rgba(247,147,26,.35)" stroke-width="2" stroke-dasharray="5 6"/>';
    });
    for (var k = 0; k < 9; k++) h += '<rect class="coin-dot" width="9" height="9" rx="2" fill="#F7931A" y="80.5" x="0" opacity="0"/>';
    svg.innerHTML = h;
    var dots = M.$$('.coin-dot', svg), t0 = 0;
    M.loop(svg, function (t) {
      if (!t0) t0 = t;
      dots.forEach(function (d, i) {
        var e = (((t - t0) / 4200) + i / dots.length) % 1, seg = Math.floor(e * 3), k = e * 3 - seg;
        var x1 = nodes[seg][2] + 85, x2 = nodes[seg + 1][2] - 85, x = x1 + (x2 - x1) * k;
        d.setAttribute('x', (x - 4.5).toFixed(1)); d.setAttribute('opacity', (Math.sin(k * Math.PI) * 0.95).toFixed(2));
        d.setAttribute('fill', seg === 2 ? '#bb7d11' : '#F7931A');
      });
    });
  }

  function copy() { if (addr) M.copy(addr, 'Painter address copied'); }
  $('#pCopy').addEventListener('click', copy); $('#fCopy').addEventListener('click', copy);

  function list(el, coins, empty) {
    if (!coins.length) { el.innerHTML = '<div class="ph">' + empty + '</div>'; return; }
    el.innerHTML = '<div class="plist">' + coins.map(function (c) {
      var live = /queued|funding|funded|broadcast/.test(c.status);
      return '<a href="/coin/' + c.mint + '"><img alt="" loading="lazy" src="/api/img/' + c.mint + '.png?s=84"><span><b>' + M.esc(c.name) + '</b> <em>$' + M.esc(c.symbol) + '</em><small><span class="dot ' + c.status + (live ? ' live' : '') + '"></span>' + M.esc(c.statusText || c.status) + (c.height ? ' · block #' + M.fmt(c.height) : '') + '</small></span><i>→</i></a>';
    }).join('') + '</div>';
  }

  function load() {
    Promise.all([M.api('stats').catch(function () { return null; }), M.api('coins').catch(function () { return null; })]).then(function (r) {
      var s = r[0], c = r[1];
      if (s) {
        tip = s.tip;
        var on = s.on && s.on.seed && s.on.store;
        $('#pOn').innerHTML = on ? '<span class="okc">● running</span>' : '<span class="dim">○ not started yet</span>';
        if (s.painter && s.painter.address) {
          addr = s.painter.address;
          $('#pAddr').textContent = M.short(addr, 10, 8); $('#pAddr').title = addr;
          $('#pEx').href = M.EXPLORER + '/address/' + addr;
          $('#pCopy').disabled = false; $('#fCopy').disabled = false;
          $('#pBal').textContent = s.painter.balance != null ? M.sbtc(s.painter.balance, 4) + ' test BTC' : '—';
          $('#pPend').textContent = s.painter.pending ? M.sbtc(s.painter.pending, 4) + ' test BTC' : '—';
          $('#pClaim').textContent = s.painter.lastClaim ? M.ago(s.painter.lastClaim.at) + (s.painter.lastClaim.ok ? '' : ' · refused') : '—';
        } else {
          $('#pAddr').textContent = on ? 'appears after the first painting' : 'appears once the painter starts';
        }
        $('#pQueue').textContent = s.coins ? M.fmt(s.coins.queue) : '—';
      } else $('#pOn').textContent = 'could not load';
      var coins = (c && c.coins) || [];
      list($('#pq'), coins.filter(function (x) { return /queued|funding|funded|broadcast/.test(x.status); }).reverse(), 'Nothing waiting. Launch a coin and it goes straight to the painter.');
      list($('#pm'), coins.filter(function (x) { return x.status === 'mined'; }).slice(0, 8), 'No painting yet.');
    });
  }
  load(); setInterval(load, 15000);
  setInterval(function () { if (!tip) return; var left = tip.next - Date.now() / 1000; $('#pNext').textContent = '#' + M.fmt(tip.height + 1) + ' · ' + (left > 0 ? 'in ' + M.mmss(left) : 'any second'); if (left < -8) load(); }, 1000);
})();
