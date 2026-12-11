/* MINED coins: every coin launched here, live status, filter. */
(function () {
  'use strict';
  var M = window.MINED, $ = M.$, list = null, f = 'all';
  function render() {
    var el = $('#all');
    if (!list) { el.innerHTML = '<div class="ph" style="grid-column:1/-1">Could not load coins right now.</div>'; return; }
    var shown = list.filter(function (c) { return f === 'all' || (f === 'mined' ? c.status === 'mined' : /queued|funding|funded|broadcast/.test(c.status)); });
    var mined = list.filter(function (c) { return c.status === 'mined'; }).length;
    $('#cstats').textContent = M.fmt(list.length) + ' launched · ' + M.fmt(mined) + ' mined';
    if (!shown.length) { el.innerHTML = '<div class="ph" style="grid-column:1/-1">' + (list.length ? 'Nothing in this view yet.' : 'No coin has launched here yet. The first one gets the first block.') + '<br><br><a class="btn pri sm" href="/launch">Launch a coin →</a></div>'; return; }
    el.innerHTML = shown.map(function (c) {
      var live = /queued|funding|funded|broadcast/.test(c.status);
      return '<a class="coin" href="/coin/' + c.mint + '"><div class="pic"><img alt="" loading="lazy" src="/api/img/' + c.mint + '.png?s=420">' + (c.image ? '<img class="logo" alt="" loading="lazy" onerror="this.remove()" src="' + M.esc(c.image) + '">' : '') + '</div>' +
        '<div class="nm"><b>' + M.esc(c.name) + '</b><span>$' + M.esc(c.symbol) + '</span></div><div class="st"><span class="dot ' + c.status + (live ? ' live' : '') + '"></span>' + M.esc(c.statusText || c.status) + (c.height ? ' · #' + M.fmt(c.height) : '') + ' · ' + M.ago(c.queuedAt) + '</div></a>';
    }).join('');
  }
  M.$$('#filter button').forEach(function (b) { b.addEventListener('click', function () { f = b.dataset.f; M.$$('#filter button').forEach(function (x) { x.classList.toggle('on', x === b); }); render(); }); });
  function load() { M.api('coins').then(function (j) { list = j.coins || []; render(); }).catch(function () { if (!list) render(); }); }
  load(); setInterval(load, 15000);
})();
