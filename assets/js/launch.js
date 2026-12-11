/* MINED launch: logo -> 21 x 21 explorer squares (with a pixel editor), coin details, wallet, one signature. */
(function () {
  'use strict';
  var M = window.MINED, P = window.MinedPlan, $ = M.$;
  var PUMP = '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P';
  var S = { rgba: null, logo: null, mode: 'tones', base: null, levels: null, hist: [], brush: 14, tab: 'px', hover: null, busy: false };

  // ---------------------------------------------------------------- logo
  function loadFile(f) {
    err('');
    if (!f) return;
    if (!/^image\//.test(f.type)) return err('That file is not an image.', true);
    if (f.size > 8e6) return err('That image is over 8 MB.', true);
    var url = URL.createObjectURL(f), img = new Image();
    img.onload = function () { fromImage(img); URL.revokeObjectURL(url); };
    img.onerror = function () { err('Could not read that image.', true); };
    img.src = url;
  }
  function fromImage(img) {
    var N = 512, c = document.createElement('canvas'); c.width = c.height = N; var x = c.getContext('2d');
    var w = img.naturalWidth || img.width || N, h = img.naturalHeight || img.height || N, s = Math.min(w, h);
    x.imageSmoothingQuality = 'high'; x.drawImage(img, (w - s) / 2, (h - s) / 2, s, s, 0, 0, N, N);
    var data = c.toDataURL('image/png');
    if (data.length > 520000) data = c.toDataURL('image/webp', 0.9);
    if (data.length > 520000 || data.indexOf('data:image/webp') !== 0 && data.length > 520000) data = c.toDataURL('image/jpeg', 0.88);
    var mid = document.createElement('canvas'); mid.width = mid.height = 84; var mx = mid.getContext('2d'); mx.imageSmoothingQuality = 'high'; mx.drawImage(c, 0, 0, 84, 84);
    var t = document.createElement('canvas'); t.width = t.height = 21; var tx = t.getContext('2d'); tx.imageSmoothingQuality = 'high'; tx.drawImage(mid, 0, 0, 21, 21);
    S.rgba = tx.getImageData(0, 0, 21, 21).data; S.logo = data;
    $('#thumb').style.backgroundImage = 'url(' + data + ')'; $('#thumb').textContent = '';
    recompute(); mark();
  }
  function clone(l) { return l.map(function (r) { return r.slice(); }); }
  function recompute() {
    if (!S.rgba) return;
    S.base = S.mode === 'tones' ? P.toneLevels(S.rgba) : P.levelsFromRGBA(S.rgba);
    S.levels = clone(S.base); S.hist = [];
    var pal = palette(); if (pal.indexOf(S.brush) < 0) S.brush = pal[pal.length - 1];
    swatches(); draw();
  }
  function palette() { var a = []; if (S.mode === 'tones') return P.TONES.slice(); for (var i = 0; i <= P.MAX_LEVEL; i++) a.push(i); return a; }
  function swatches() {
    var el = $('#swatches'); el.innerHTML = '';
    palette().forEach(function (l) {
      var b = M.h('button', { 'aria-label': 'Colour ' + l + ' · ' + P.FEE_LEVELS[l] + '+ sat/vB', title: P.FEE_LEVELS[l] + '–' + (P.FEE_LEVELS[l + 1] || '∞') + ' sat/vB', style: 'background:#' + P.COLOURS[l] });
      if (l === S.brush) b.classList.add('on');
      b.addEventListener('click', function () { S.brush = l; M.$$('button', el).forEach(function (x) { x.classList.remove('on'); }); b.classList.add('on'); });
      el.appendChild(b);
    });
  }

  // ---------------------------------------------------------------- editor + block preview
  var ed = $('#ed'), blk = $('#blk');
  function draw() {
    $('#edEmpty').hidden = !!S.levels;
    var plan = S.levels ? P.makePlan(S.levels, {}) : null;
    if (plan) { $('#cCost').textContent = M.sbtc(plan.totalSats, 3); $('#cRate').textContent = plan.base.toFixed(1); $('#cTx').textContent = M.fmt(plan.txCount); }
    if (S.tab === 'blk') { ed.hidden = true; blk.hidden = false; if (plan) M.drawBlock(blk, P.layout(P.previewTxs(plan))); else { var f0 = M.fit(blk); f0.ctx.clearRect(0, 0, f0.w, f0.h); } return; }
    ed.hidden = false; blk.hidden = true;
    var f = M.fit(ed), x = f.ctx, W = f.w, st = W / 21, g = Math.max(1, st * 0.12);
    x.fillStyle = '#11131F'; x.fillRect(0, 0, W, W);
    for (var r = 0; r < 21; r++) for (var c = 0; c < 21; c++) {
      x.fillStyle = S.levels ? '#' + P.COLOURS[S.levels[r][c]] : 'rgba(255,255,255,.03)';
      x.fillRect(c * st + g / 2, r * st + g / 2, st - g, st - g);
    }
    if (S.hover && S.levels) { x.strokeStyle = '#fff'; x.lineWidth = 2; x.strokeRect(S.hover[1] * st + 1, S.hover[0] * st + 1, st - 2, st - 2); }
  }
  function cellAt(ev) { var r = ed.getBoundingClientRect(), st = r.width / 21; var c = Math.floor((ev.clientX - r.left) / st), rr = Math.floor((ev.clientY - r.top) / st); return rr >= 0 && rr < 21 && c >= 0 && c < 21 ? [rr, c] : null; }
  var down = false;
  ed.addEventListener('pointerdown', function (ev) { if (!S.levels) return; var p = cellAt(ev); if (!p) return; down = true; ed.setPointerCapture(ev.pointerId); S.hist.push(clone(S.levels)); if (S.hist.length > 40) S.hist.shift(); paint(p); });
  ed.addEventListener('pointermove', function (ev) { var p = cellAt(ev); S.hover = p; if (down && p) paint(p); else draw(); });
  ed.addEventListener('pointerup', function () { down = false; });
  ed.addEventListener('pointerleave', function () { S.hover = null; draw(); });
  function paint(p) { if (S.levels[p[0]][p[1]] !== S.brush) { S.levels[p[0]][p[1]] = S.brush; } draw(); }
  $('#undo').addEventListener('click', function () { if (S.hist.length) { S.levels = S.hist.pop(); draw(); } });
  $('#reset').addEventListener('click', function () { if (S.base) { S.hist.push(clone(S.levels)); S.levels = clone(S.base); draw(); } });
  $('#fill').addEventListener('click', function () {
    if (!S.levels) return; S.hist.push(clone(S.levels));
    var from = S.levels[0][0], to = S.brush; if (from === to) return;
    var q = [[0, 0]], seen = {};
    while (q.length) { var p = q.pop(), k = p[0] * 21 + p[1]; if (seen[k] || p[0] < 0 || p[1] < 0 || p[0] > 20 || p[1] > 20 || S.levels[p[0]][p[1]] !== from) continue; seen[k] = 1; S.levels[p[0]][p[1]] = to; q.push([p[0] + 1, p[1]], [p[0] - 1, p[1]], [p[0], p[1] + 1], [p[0], p[1] - 1]); }
    draw();
  });
  M.$$('.tabs button').forEach(function (b) { b.addEventListener('click', function () { S.tab = b.dataset.tab; M.$$('.tabs button').forEach(function (x) { x.classList.toggle('on', x === b); }); draw(); }); });
  M.$$('.seg button').forEach(function (b) { b.addEventListener('click', function () {
    S.mode = b.dataset.mode; M.$$('.seg button').forEach(function (x) { x.classList.toggle('on', x === b); });
    $('#modeNote').textContent = S.mode === 'tones' ? 'Background turns dark green, the logo turns warm. Cheapest to mine.' : 'Every square takes the nearest explorer colour. Costs more test coins.';
    recompute();
  }); });
  window.addEventListener('resize', function () { draw(); });

  // drag and drop
  var drop = $('#drop');
  ['dragenter', 'dragover'].forEach(function (e) { drop.addEventListener(e, function (ev) { ev.preventDefault(); drop.classList.add('over'); }); });
  ['dragleave', 'drop'].forEach(function (e) { drop.addEventListener(e, function (ev) { ev.preventDefault(); drop.classList.remove('over'); }); });
  drop.addEventListener('drop', function (ev) { loadFile(ev.dataTransfer.files && ev.dataTransfer.files[0]); });
  $('#file').addEventListener('change', function (ev) { loadFile(ev.target.files && ev.target.files[0]); });

  // ---------------------------------------------------------------- form state
  function val(id) { return ($('#' + id).value || '').trim(); }
  function urlOk(u, hosts) { if (!u) return true; try { var x = new URL(u); if (x.protocol !== 'https:') return false; return !hosts || hosts.some(function (h) { return x.hostname === h || x.hostname.slice(-h.length - 1) === '.' + h; }); } catch (e) { return false; } }
  function problems() {
    var p = [];
    if (!S.levels) p.push('Add a logo.');
    if (!val('name')) p.push('Give the coin a name.');
    if (!/^[A-Za-z0-9$]{1,10}$/.test(val('sym'))) p.push('Give it a ticker (letters and numbers).');
    if (!urlOk(val('x'), ['x.com', 'twitter.com'])) p.push('The X link should start with https://x.com/');
    if (!urlOk(val('web'))) p.push('The website should start with https://');
    if (!urlOk(val('tg'), ['t.me', 'telegram.me'])) p.push('The Telegram link should start with https://t.me/');
    var b = Number($('#buy').value); if (!(b >= 0 && b <= 25)) p.push('The dev buy must be between 0 and 25 SOL.');
    if (!window.MW || !MW.address) p.push('Connect a wallet.');
    return p;
  }
  function mark() {
    $('#s1').classList.toggle('done', !!S.levels);
    $('#s2').classList.toggle('done', !!val('name') && /^[A-Za-z0-9$]{1,10}$/.test(val('sym')));
    $('#s3').classList.toggle('done', Number($('#buy').value) >= 0);
    $('#go').disabled = S.busy || problems().length > 0;
  }
  ['name', 'sym', 'desc', 'x', 'web', 'tg', 'buy', 'slip'].forEach(function (id) { $('#' + id).addEventListener('input', mark); });
  function err(msg) { var e = $('#goErr'); e.hidden = !msg; e.textContent = msg || ''; }

  // ---------------------------------------------------------------- wallet
  function walletBox() {
    var box = $('#wallet');
    if (window.MW && MW.address) {
      box.innerHTML = (MW.icon ? '<img alt="" src="' + M.esc(MW.icon) + '">' : '') + '<div class="who"><b>' + M.esc(MW.name || 'Wallet') + '</b><span>' + M.short(MW.address, 6, 6) + ' · <span id="bal">…</span></span></div><button class="btn sec sm" id="disc">Disconnect</button>';
      $('#disc').addEventListener('click', function () { MW.disconnect(); });
      M.api('bal', { w: MW.address }).then(function (j) { var b = $('#bal'); if (b) b.textContent = M.fmt(j.sol, 3) + ' SOL'; }).catch(function () { var b = $('#bal'); if (b) b.textContent = 'balance unavailable'; });
    } else {
      box.innerHTML = '<div class="who"><b>No wallet connected</b><span>Phantom, Solflare, Backpack and other Solana wallets</span></div><button class="btn sec sm" id="connect">Connect</button>';
      $('#connect').addEventListener('click', function () { MW.picker(); });
    }
    mark();
  }
  if (window.MW) { MW.on(walletBox); walletBox(); }

  // ---------------------------------------------------------------- launch
  function step(name, state, note) {
    var el = $('.p[data-p="' + name + '"]'); if (!el) return;
    el.className = 'p ' + (state || ''); el.querySelector('i').textContent = state === 'ok' ? '✓' : state === 'bad' ? '!' : '';
    if (note != null) el.querySelector('small').innerHTML = note;
  }
  function keysOf(msg) {
    var p = (msg[0] & 0x80) ? 1 : 0, nReq = msg[p]; p += 3;
    var n = 0, shift = 0, b; do { b = msg[p++]; n |= (b & 0x7f) << shift; shift += 7; } while (b & 0x80);
    var keys = []; for (var i = 0; i < n; i++) keys.push(MW.b58(msg.subarray(p + 32 * i, p + 32 * i + 32)));
    return { keys: keys, nReq: nReq };
  }
  function signMint(u8, kp) {
    var nSig = u8[0], off = 1; if (nSig & 0x80) throw new Error('Unexpected transaction layout');
    var msg = u8.subarray(off + 64 * nSig), k = keysOf(msg), mint = MW.b58(kp.publicKey);
    if (k.keys[0] !== MW.address) throw new Error('The launch is not paid by your wallet; stopped.');
    if (k.keys.indexOf(PUMP) < 0) throw new Error('The launch does not call the launch program; stopped.');
    var i = k.keys.indexOf(mint); if (i < 0 || i >= k.nReq) throw new Error('The launch does not create the new mint; stopped.');
    u8.set(nacl.sign.detached(msg, kp.secretKey), off + 64 * i);
    return u8;
  }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  async function launch() {
    var pr = problems(); if (pr.length) { err(pr[0]); return; }
    S.busy = true; mark(); err(''); $('#prog').hidden = false;
    ['prep', 'sign', 'conf', 'queue'].forEach(function (n) { step(n, '', ''); });
    var kp = nacl.sign.keyPair(), mint = MW.b58(kp.publicKey), cur = 'prep';
    try {
      step('prep', 'run', 'mint ' + M.short(mint, 6, 6));
      var res = await M.api('prepare', null, {
        creator: MW.address, mint: mint, name: val('name'), symbol: val('sym').toUpperCase(), description: val('desc'),
        twitter: val('x'), website: val('web'), telegram: val('tg'), levels: S.levels, mode: S.mode, logo: S.logo,
        buy: Number($('#buy').value) || 0, slippage: Number($('#slip').value) || 10
      });
      step('prep', 'ok', 'mint ' + M.short(mint, 6, 6) + ' · metadata ready');
      cur = 'sign'; step('sign', 'run', 'Approve the launch in ' + M.esc(MW.name || 'your wallet'));
      var tx = signMint(MW.unb64(res.tx), kp);
      var r = await MW.signAndSend(tx), sig = r.sig;
      if (!sig) { var s2 = await M.api('send', null, { tx: r.signed }); sig = s2.sig; }
      try { localStorage.setItem('mined:pending', JSON.stringify({ mint: mint, sig: sig, at: Date.now() })); } catch (e) {}
      step('sign', 'ok', '<a class="or" target="_blank" rel="noopener" href="https://solscan.io/tx/' + sig + '">' + M.short(sig, 8, 8) + ' ↗</a>');
      cur = 'conf'; step('conf', 'run', 'Waiting for Solana to confirm…');
      var coin = null;
      for (var i = 0; i < 45 && !coin; i++) {
        var j = await M.api('submit', null, { mint: mint, sig: sig }).catch(function (e) { if (e.status === 400) throw e; return { pending: true }; });
        if (j.coin) coin = j.coin; else await sleep(2500);
      }
      if (!coin) throw new Error('Solana has not confirmed it yet. Your coin page will finish this when it does.');
      step('conf', 'ok', 'Confirmed on Solana');
      cur = 'queue'; step('queue', 'ok', '<a class="or" href="/coin/' + mint + '">Open your coin page →</a>');
      $('#s4').classList.add('done');
      setTimeout(function () { location.href = '/coin/' + mint; }, 1600);
    } catch (e) {
      step(cur, 'bad', M.esc(e && e.message || 'Something went wrong'));
      if (cur === 'conf') step('conf', 'bad', M.esc(e.message) + ' <a class="or" href="/coin/' + mint + '">Coin page →</a>');
      err(e && e.message ? e.message : 'Something went wrong');
      S.busy = false; mark();
    }
  }
  $('#go').addEventListener('click', launch);
  mark(); draw();
})();
