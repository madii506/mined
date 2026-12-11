/* MINED blocks: a live SHRINCSnet explorer drawn with the explorer's own layout rules. */
(function () {
  'use strict';
  var M = window.MINED, P = window.MinedPlan, $ = M.$;
  var blocks = [], sel = null, cur = null, minedBy = {}, ours = {}, tip = M.h('div', { class: 'tip' });
  document.body.appendChild(tip);
  M.api('coins').then(function (j) { (j.coins || []).forEach(function (c) { if (c.height) minedBy[c.height] = c; }); listRender(); }).catch(function () {});

  function listRender() {
    var el = $('#blist'); if (!blocks.length) return;
    var have = {}; M.$$('.brow', el).forEach(function (r) { have[r.dataset.h] = r; });
    var frag = document.createDocumentFragment();
    blocks.slice(0, 15).forEach(function (b) {
      var r = have[b.height];
      if (!r) {
        r = M.h('div', { class: 'brow', 'data-h': b.height, role: 'button', tabindex: '0' });
        var cv = M.h('canvas'); r.appendChild(cv); r.appendChild(M.h('div')); r.appendChild(M.h('span', { class: 'mono' }));
        r.addEventListener('click', function () { pick(b.height); }); r.addEventListener('keydown', function (e) { if (e.key === 'Enter') pick(b.height); });
        M.summary(b.id).then(function (sum) { M.drawBlock(cv, P.layout(M.summaryToTxs(sum))); }).catch(function () {});
      }
      var c = minedBy[b.height];
      r.children[1].innerHTML = '<b>#' + M.fmt(b.height) + (c ? ' <span class="or" style="font:600 11px var(--mono)">$' + M.esc(c.symbol) + '</span>' : '') + '</b><span>' + M.fmt(b.tx_count) + ' tx · ' + M.fmt(b.weight / 4000) + ' kvB</span>';
      r.children[2].textContent = M.ago(b.timestamp * 1000);
      r.classList.toggle('on', b.height === sel);
      frag.appendChild(r);
    });
    el.innerHTML = ''; el.appendChild(frag);
  }
  function pick(h) {
    sel = h; var b = blocks.find(function (x) { return x.height === h; }); if (!b) return;
    history.replaceState(null, '', '#' + h); listRender();
    $('#exTitle').textContent = 'block #' + M.fmt(h); $('#exMeta').innerHTML = '<a class="or" target="_blank" rel="noopener" href="' + M.EXPLORER + '/block/' + b.id + '">explorer ↗</a>';
    M.summary(b.id).then(function (sum) {
      if (sel !== h) return;
      var c = minedBy[h];
      cur = { sum: sum, placed: P.layout(M.summaryToTxs(sum)), coin: c };
      cur.hit = M.drawBlock($('#exc'), cur.placed);
      $('#exRead').innerHTML = M.fmt(sum.length) + ' transactions · ' + M.fmt(b.weight / 4000) + ' kvB' + (c ? ' · <a class="or" href="/coin/' + c.mint + '">$' + M.esc(c.symbol) + ' was mined here →</a>' : '') + ' · hover a square';
    }).catch(function () { $('#exRead').textContent = 'Could not read that block.'; });
  }
  var cv = $('#exc');
  cv.addEventListener('mousemove', function (ev) {
    if (!cur || !cur.hit) return; var r = cv.getBoundingClientRect(), i = cur.hit.at(ev.clientX - r.left, ev.clientY - r.top);
    if (i < 0) { tip.classList.remove('on'); return; }
    var t = cur.sum[i], rate = t.vsize ? t.fee / t.vsize : 0;
    tip.innerHTML = '<b>#' + (i + 1) + (i === 0 ? ' · coinbase' : '') + '</b><br>' + M.short(t.txid, 10, 10) + '<br>' + M.fmt(t.vsize, t.vsize % 1 ? 2 : 0) + ' vB · ' + M.fmt(t.fee) + ' sats<br><span class="sw" style="background:#' + P.COLOURS[P.levelOf(rate)] + '"></span>' + M.fmt(rate, rate < 10 ? 2 : 1) + ' sat/vB';
    tip.classList.add('on'); tip.style.left = Math.min(innerWidth - 240, ev.clientX + 16) + 'px'; tip.style.top = ev.clientY + 16 + 'px';
  });
  cv.addEventListener('mouseleave', function () { tip.classList.remove('on'); });
  cv.addEventListener('click', function (ev) { if (!cur || !cur.hit) return; var r = cv.getBoundingClientRect(), i = cur.hit.at(ev.clientX - r.left, ev.clientY - r.top); if (i >= 0) window.open(M.EXPLORER + '/tx/' + cur.sum[i].txid, '_blank', 'noopener'); });

  function pull() {
    M.blocks().then(function (bs) {
      var first = !blocks.length; blocks = bs; listRender();
      if (first) { var want = +(location.hash.slice(1)); pick(blocks.some(function (b) { return b.height === want; }) ? want : blocks[0].height); }
    }).catch(function () { if (!blocks.length) { $('#blist').innerHTML = '<div class="ph">The SHRINCSnet explorer is not answering right now.</div>'; $('#exTitle').textContent = 'offline'; } });
  }
  pull(); setInterval(pull, 10000);
  setInterval(function () {
    if (!blocks.length) return; var left = blocks[0].timestamp + M.BLOCK_SECONDS - Date.now() / 1000, k = Math.max(0, Math.min(1, 1 - left / M.BLOCK_SECONDS));
    $('#ring').setAttribute('stroke-dashoffset', String(553 * (1 - k))); $('#clockT').innerHTML = (left > 0 ? M.mmss(left) : 'now') + '<small>next block</small>';
    if (left < -6) pull();
  }, 250);
  window.addEventListener('resize', function () { if (cur) cur.hit = M.drawBlock(cv, cur.placed); });
})();
