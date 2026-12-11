/* MINED home: hero mining cube, live ticker, step animations, the painting replay, live blocks, coins, PQ visuals. */
(function () {
  'use strict';
  var M = window.MINED, P = window.MinedPlan, $ = M.$;

  // ================================================================== hero: a block being mined, row by row
  function hero() {
    var cv = $('#hero'), cap = $('#heroCap'); if (!cv) return;
    var order = M.ICON_ORDER, idx = 0, t0 = 0, chain = [], mask = M.iconMask(order[0]);
    var ROW_MS = 190, FALL = 300, PAINT = 21 * ROW_MS + FALL, HOLD = 900, MOVE = 1100, IN = 450, CYCLE = PAINT + HOLD + MOVE + IN;
    var lastCap = '';
    function setCap(s) { if (s !== lastCap) { cap.innerHTML = s; lastCap = s; } }
    function ease(k) { return k < 0 ? 0 : k > 1 ? 1 : 1 - Math.pow(1 - k, 3); }
    function draw(t) {
      var f = M.fit(cv), ctx = f.ctx, W = f.w, H = f.h; if (!t0) t0 = t;
      var e = (t - t0); if (e > CYCLE) { chain.unshift({ icon: idx }); if (chain.length > 6) chain.pop(); idx = (idx + 1) % order.length; mask = M.iconMask(order[idx]); t0 = t; e = 0; }
      ctx.clearRect(0, 0, W, H);
      var size = W * 0.5, cx = W * 0.46, cy = H * 0.43 + Math.sin(t / 900) * W * 0.006;
      // the chain of finished blocks along the bottom
      var cs = W * 0.105, gap = W * 0.148, baseX = W * 0.5 - gap * 0.5, by = H * 0.86;
      var moveK = ease((e - PAINT - HOLD) / MOVE), shift = moveK * gap;
      ctx.strokeStyle = 'rgba(247,147,26,.28)'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 5]);
      ctx.beginPath(); ctx.moveTo(-10, by); ctx.lineTo(W + 10, by); ctx.stroke(); ctx.setLineDash([]);
      for (var i = 0; i < chain.length; i++) {
        var x = baseX - (i + 1) * gap - shift + gap; var a = Math.max(0, Math.min(1, (x + cs) / (W * 0.35)));
        M.drawCube(ctx, x, by, cs, M.iconMask(order[chain[i].icon]), { alpha: a * 0.95, seed: chain[i].icon });
      }
      // falling tiles + landed rows
      var tiles = [], fly = [];
      for (var r = 0; r < 21; r++) { tiles.push([]); for (var c = 0; c < 21; c++) {
        var k = 20 - r, start = k * ROW_MS + c * 6, p = (e - start) / FALL;
        if (p >= 1) tiles[r].push(mask[r][c]); else { tiles[r].push(null); if (p > 0) fly.push([r, c, p]); }
      } }
      var main = { cx: cx, cy: cy, size: size, a: 1 };
      if (e > PAINT + HOLD) { var mk = moveK; main.cx = cx + (baseX - cx) * mk; main.cy = cy + (by - cy) * mk; main.size = size + (cs - size) * mk; }
      var flash = e > PAINT && e < PAINT + HOLD ? Math.max(0, 1 - (e - PAINT) / 500) * 0.35 : 0;
      if (e < PAINT + HOLD + MOVE) {
        var g = M.drawCube(ctx, main.cx, main.cy, main.size, tiles, { flash: flash, seed: idx });
        // beam of falling pixels
        if (e < PAINT) {
          var top = g.y0 - H * 0.42, slices = 48, sw = size / slices;
          for (var sl = 0; sl < slices; sl++) {
            var fall = Math.sin(Math.PI * (sl + 0.5) / slices), gr = ctx.createLinearGradient(0, top, 0, g.y0);
            gr.addColorStop(0, 'rgba(255,190,110,0)'); gr.addColorStop(1, 'rgba(255,190,110,' + (0.09 * fall * fall).toFixed(3) + ')');
            ctx.fillStyle = gr; ctx.fillRect(g.x0 + sl * sw, top, sw + 0.5, g.y0 - top);
          }
          for (var j = 0; j < fly.length; j++) {
            var fr = fly[j], pr = fr[2], y = g.y0 + g.pad + fr[0] * g.step + g.gap / 2, x2 = g.x0 + g.pad + fr[1] * g.step + g.gap / 2;
            var from = top + 10, yy = from + (y - from) * (pr * pr);
            ctx.globalAlpha = Math.min(1, pr * 3);
            ctx.fillStyle = mask[fr[0]][fr[1]] ? '#FFFFFF' : '#FFB24A';
            ctx.fillRect(x2, yy, g.s, g.s);
          }
          ctx.globalAlpha = 1;
        }
      }
      // the next empty block fades in
      if (e > PAINT + HOLD + MOVE * 0.55) {
        var ak = ease((e - PAINT - HOLD - MOVE * 0.55) / (MOVE * 0.45 + IN));
        var empty = []; for (var r2 = 0; r2 < 21; r2++) { empty.push([]); for (var c2 = 0; c2 < 21; c2++) empty[r2].push(null); }
        M.drawCube(ctx, cx, cy - (1 - ak) * W * 0.05, size, empty, { alpha: ak });
      }
      if (e < PAINT) setCap('painting row <b>' + Math.min(21, Math.floor(e / ROW_MS) + 1) + '</b> of 21');
      else if (e < PAINT + HOLD + MOVE * 0.6) setCap('<b>mined</b> · 441 squares in one block');
      else setCap('next coin…');
    }
    if (M.reduced) { var f = M.fit(cv); M.drawCube(f.ctx, f.w * 0.46, f.h * 0.45, f.w * 0.5, mask); cap.innerHTML = '<b>mined</b> · 441 squares in one block'; return; }
    M.loop(cv, draw);
  }

  // ================================================================== ticker of real blocks
  function ticker(coins) {
    var el = $('#ticker'); if (!el) return;
    var mined = {}; (coins || []).forEach(function (c) { if (c.height) mined[c.height] = c; });
    M.blocks().then(function (bs) {
      var items = bs.slice(0, 15).map(function (b) {
        var c = mined[b.height];
        return '<span class="it' + (c ? ' art' : '') + '"><span class="sq"></span><b>#' + M.fmt(b.height) + '</b> ' + M.fmt(b.tx_count) + ' tx · ' + M.fmt(b.weight / 4000) + ' kvB · ' + M.ago(b.timestamp * 1000) + (c ? ' · <b class="or">$' + M.esc(c.symbol) + ' mined here</b>' : '') + '</span>';
      }).join('');
      el.innerHTML = items + items;
    }).catch(function () { el.innerHTML = '<span class="it"><span class="sq" style="background:#6E665D"></span>SHRINCSnet explorer is not answering right now</span>'; el.style.animation = 'none'; });
  }

  // ================================================================== the four step animations
  function steps() {
    M.$$('[data-step]').forEach(function (cv) {
      var kind = +cv.getAttribute('data-step'), t0 = 0;
      var lv = M.iconLevels('cat', 0, 14), lv2 = M.iconLevels('fire', 0, 14);
      var plan = P.makePlan(M.iconLevels('crown', 0, 14), {}), placed = P.layout(P.previewTxs(plan));
      M.loop(cv, function (t) {
        var f = M.fit(cv), ctx = f.ctx, W = f.w, H = f.h; if (!t0) t0 = t; var e = (t - t0) % 6000;
        ctx.clearRect(0, 0, W, H);
        if (kind === 1) {
          // a soft logo resolving into 21 x 21 explorer squares, in a diagonal wave
          var sz = Math.min(W, H) * 0.78, x0 = (W - sz) / 2, y0 = (H - sz) / 2, st = sz / 21, wave = (e / 2600) * 50 - 6;
          for (var r = 0; r < 21; r++) for (var c = 0; c < 21; c++) {
            var on = lv[r][c] === 14, d = r + c, k = Math.max(0, Math.min(1, (wave - d) / 4));
            if (e > 4200) k = Math.max(0, 1 - (e - 4200) / 900);
            var soft = on ? [255, 255, 255] : [247, 147, 26], hard = P.RGB[on ? 14 : 0];
            var col = soft.map(function (v, i) { return Math.round(v + (hard[i] - v) * k); });
            var g = st * 0.16 * k;
            ctx.fillStyle = 'rgb(' + col.join(',') + ')';
            ctx.fillRect(x0 + c * st + g / 2, y0 + r * st + g / 2, st - g + (1 - k) * 0.6, st - g + (1 - k) * 0.6);
          }
        } else if (kind === 2) {
          // a wallet confirmation card
          var cw = Math.min(W * 0.8, 260), ch = 132, cx = (W - cw) / 2, cy = (H - ch) / 2, k2 = e / 6000;
          ctx.fillStyle = '#1C1916'; roundRect(ctx, cx, cy, cw, ch, 12); ctx.fill();
          ctx.strokeStyle = 'rgba(255,240,220,.12)'; ctx.stroke();
          ctx.fillStyle = '#F5EFE6'; ctx.font = '600 13px Geist, sans-serif'; ctx.fillText('Create coin on the launchpad', cx + 16, cy + 28);
          ctx.fillStyle = '#8f877c'; ctx.font = '500 11px GeistMono, monospace'; ctx.fillText('creator · your wallet', cx + 16, cy + 48); ctx.fillText('mint · new keypair', cx + 16, cy + 64);
          var bx = cx + 16, bw = cw - 32, byy = cy + ch - 44;
          var pressed = k2 > 0.38, done = k2 > 0.62;
          ctx.fillStyle = done ? '#1f3a2a' : pressed ? '#d9800f' : '#F7931A'; roundRect(ctx, bx, byy, bw, 30, 8); ctx.fill();
          ctx.fillStyle = done ? '#5BD08A' : '#1B0F00'; ctx.font = '700 12px Geist, sans-serif'; ctx.textAlign = 'center';
          ctx.fillText(done ? '✓ Created · queued for mining' : pressed ? 'Signing…' : 'Approve', bx + bw / 2, byy + 19); ctx.textAlign = 'left';
          if (!pressed) { var px = bx + bw * 0.7, py = byy + 15 + Math.sin(e / 160) * 1.5; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + 11, py + 11); ctx.lineTo(px + 4, py + 11); ctx.lineTo(px, py + 16); ctx.closePath(); ctx.fill(); }
        } else if (kind === 3) {
          // a signature being written
          ctx.font = '500 10.5px GeistMono, monospace'; var lines = Math.floor(H / 14), cols = Math.floor((W - 24) / 6.6), n = Math.floor(e / 22);
          for (var i = 0; i < lines; i++) {
            var s = '', seed = (i + 1) * 2654435761 + Math.floor(e / 6000) * 97; for (var j = 0; j < cols; j++) { seed = (Math.imul(seed ^ (seed >>> 15), 2246822519) + j * 3266489917) >>> 0; s += '0123456789abcdef'[seed % 16]; }
            var shown = Math.max(0, Math.min(cols, n - i * cols));
            ctx.fillStyle = i % 4 === 0 ? 'rgba(247,147,26,.85)' : 'rgba(245,239,230,.38)';
            ctx.fillText(s.slice(0, shown), 12, 20 + i * 14);
          }
          var px2 = Math.min(441, Math.floor(e / 6000 * 441) + 1);
          ctx.fillStyle = 'rgba(11,10,9,.86)'; roundRect(ctx, W - 150, H - 40, 138, 28, 7); ctx.fill();
          ctx.fillStyle = '#F5EFE6'; ctx.font = '600 11px GeistMono, monospace'; ctx.fillText('pixel ' + px2 + ' / 441', W - 140, H - 22);
        } else {
          // the block filling in explorer order, then sliding into the chain
          var bsz = Math.min(W, H) * 0.86, bx2 = (W - bsz) / 2, by2 = (H - bsz) / 2, cell = bsz / 86, upto = Math.floor(Math.min(1, e / 4400) * placed.length);
          ctx.fillStyle = '#11131F'; ctx.fillRect(bx2, by2, bsz, bsz);
          for (var q = 0; q < upto; q++) { var p = placed[q]; ctx.fillStyle = '#' + P.COLOURS[p.l]; ctx.fillRect(bx2 + p.x * cell + 0.4, by2 + (86 - p.y - p.s) * cell + 0.4, p.s * cell - 0.8, p.s * cell - 0.8); }
          if (e > 4600) {
            var a = Math.min(1, (e - 4600) / 500); ctx.fillStyle = 'rgba(11,10,9,' + (0.62 * a) + ')'; ctx.fillRect(bx2, by2, bsz, bsz);
            ctx.globalAlpha = a; var pw = 96, ph = 30; ctx.fillStyle = '#5BD08A'; roundRect(ctx, W / 2 - pw / 2, H / 2 - ph / 2, pw, ph, 15); ctx.fill();
            ctx.fillStyle = '#06150c'; ctx.font = '700 13px Geist, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('✓ mined', W / 2, H / 2 + 4.5); ctx.textAlign = 'left'; ctx.globalAlpha = 1;
          }
        }
      });
    });
  }
  function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

  // ================================================================== the painting replay
  function replay() {
    var cv = $('#replay'); if (!cv) return;
    var seek = $('#rpSeek'), play = $('#rpPlay'), count = $('#rpCount'), read = $('#rpRead'), pick = $('#rpPick'), tip = M.h('div', { class: 'tip' });
    document.body.appendChild(tip);
    var icons = ['cat', 'M', 'fire', 'crown', 'ghost', 'heart'], cur, plan, placed, kinds, txs, n = 0, playing = !M.reduced, speed = 46, hover = -1, lastT = 0, hold = 0;
    function load(name) {
      cur = name;
      plan = P.makePlan(M.iconLevels(name, 0, 14), {});
      txs = P.previewTxs(plan); placed = P.layout(txs);
      kinds = [{ kind: 'coinbase' }];
      plan.chains.forEach(function (ch, k) { var col = 0; ch.txs.forEach(function (t) { kinds.push({ kind: t[0], row: 20 - k, col: t[0] === 'pixel' ? col++ : null, R: ch.R }); }); });
      seek.max = placed.length; n = 0; hold = 0;
      M.$$('button', pick).forEach(function (b) { b.classList.toggle('on', b.dataset.icon === name); });
    }
    icons.forEach(function (name) {
      var b = M.h('button', { 'data-icon': name, 'aria-label': 'Paint ' + name }), c = M.h('canvas', { width: 21, height: 21 });
      var x = c.getContext('2d'), lv = M.iconLevels(name, 0, 14);
      for (var r = 0; r < 21; r++) for (var cc = 0; cc < 21; cc++) { x.fillStyle = '#' + P.COLOURS[lv[r][cc]]; x.fillRect(cc, r, 1, 1); }
      b.appendChild(c); b.addEventListener('click', function () { load(name); playing = true; play.textContent = '❚❚'; }); pick.appendChild(b);
    });
    load('cat');
    function info(i) {
      var k = kinds[i], t = txs[i], p = placed[i]; if (!k) return '';
      var rate = t[0] ? t[1] / t[0] : 0, lvl = P.levelOf(rate);
      var name = { coinbase: 'Coinbase', pixel: 'Pixel', lead: 'Lead', filler: 'Filler', child: 'Child' }[k.kind];
      return '<b>#' + (i + 1) + ' · ' + name + '</b>' + (k.kind === 'pixel' ? ' · row ' + (k.row + 1) + ', col ' + (k.col + 1) : k.row != null ? ' · row ' + (k.row + 1) : '') +
        '<br>' + M.fmt(t[0], t[0] % 1 ? 2 : 0) + ' vB · ' + M.fmt(t[1]) + ' sats<br><span class="sw" style="background:#' + P.COLOURS[lvl] + '"></span>' + M.fmt(rate, rate < 10 ? 2 : 1) + ' sat/vB' + (k.R ? ' · row rate ' + k.R.toFixed(2) : '');
    }
    function lg(kind) { M.$$('.lg').forEach(function (e) { e.classList.toggle('on', e.dataset.kind === kind); }); }
    var hit = null;
    function render() {
      hit = M.drawBlock(cv, placed, { upto: n, hi: hover >= 0 && hover < n ? hover : null });
      seek.value = n; count.textContent = n + ' / ' + placed.length;
      var show = hover >= 0 && hover < n ? hover : n - 1;
      if (show >= 0) { read.innerHTML = info(show).replace(/<br>/g, ' · '); lg(kinds[show].kind); } else { read.innerHTML = 'Transaction <b>—</b>'; lg(''); }
    }
    M.loop(cv, function (t, dt) {
      if (playing) {
        if (n >= placed.length) { hold += dt; if (hold > 2600) { var nx = icons[(icons.indexOf(cur) + 1) % icons.length]; load(nx); } }
        else n = Math.min(placed.length, n + Math.max(1, Math.round(speed * dt / 1000 * (kinds[n] && kinds[n].kind === 'pixel' ? 1 : 2.2))));
      }
      render();
    });
    if (M.reduced) { n = placed.length; render(); }
    play.addEventListener('click', function () { playing = !playing; play.textContent = playing ? '❚❚' : '▶'; play.setAttribute('aria-label', playing ? 'Pause' : 'Play'); if (playing && n >= placed.length) n = 0; });
    seek.addEventListener('input', function () { n = +seek.value; playing = false; play.textContent = '▶'; render(); });
    cv.addEventListener('mousemove', function (ev) {
      if (!hit) return; var r = cv.getBoundingClientRect(); var i = hit.at(ev.clientX - r.left, ev.clientY - r.top);
      hover = i >= 0 && i < n ? i : -1;
      if (hover >= 0) { tip.innerHTML = info(hover); tip.classList.add('on'); tip.style.left = Math.min(innerWidth - 230, ev.clientX + 16) + 'px'; tip.style.top = (ev.clientY + 16) + 'px'; } else tip.classList.remove('on');
      if (!playing) render();
    });
    cv.addEventListener('mouseleave', function () { hover = -1; tip.classList.remove('on'); });
  }

  // ================================================================== live blocks + clock
  function live(coins) {
    var box = $('#blocks'), ring = $('#ring'), T = $('#clockT'), Hh = $('#clockH'); if (!box) return;
    var mined = {}; (coins || []).forEach(function (c) { if (c.height) mined[c.height] = c; });
    var tip = null, shown = {};
    function card(b, fresh) {
      var c = mined[b.height];
      var a = M.h('a', { class: 'bk' + (fresh ? ' new' : ''), href: '/blocks#' + b.height, 'data-h': b.height });
      var cv = M.h('canvas'); a.appendChild(cv);
      if (c) a.appendChild(M.h('span', { class: 'tag', text: '$' + c.symbol + ' · MINED' }));
      a.appendChild(M.h('div', { class: 'm', html: '<b>#' + M.fmt(b.height) + '</b><span>' + M.fmt(b.tx_count) + ' tx · ' + M.fmt(b.weight / 4000) + ' kvB</span>' }));
      a.appendChild(M.h('div', { class: 'm', html: '<span>' + M.ago(b.timestamp * 1000) + '</span><span>' + (b.tx_count > 300 ? 'full block' : b.tx_count > 1 ? 'block' : 'coinbase only') + '</span>' }));
      M.summary(b.id).then(function (sum) { requestAnimationFrame(function () { M.drawBlock(cv, P.layout(M.summaryToTxs(sum))); }); }).catch(function () {});
      return a;
    }
    function pull() {
      M.blocks().then(function (bs) {
        tip = bs[0];
        if (!Object.keys(shown).length) { box.innerHTML = ''; bs.slice(0, 6).forEach(function (b) { shown[b.height] = 1; box.appendChild(card(b)); }); }
        else bs.slice(0, 3).reverse().forEach(function (b) { if (!shown[b.height]) { shown[b.height] = 1; box.insertBefore(card(b, true), box.firstChild); while (box.children.length > 6) box.lastChild.remove(); } });
        Hh.innerHTML = 'tip <b>#' + M.fmt(tip.height) + '</b> · ' + M.fmt(tip.tx_count) + ' tx<br><a class="or" href="' + M.EXPLORER + '/block/' + tip.id + '" target="_blank" rel="noopener">open in the explorer ↗</a>';
      }).catch(function () { if (!tip) { box.innerHTML = '<div class="ph">The SHRINCSnet explorer is not answering right now.</div>'; Hh.textContent = 'offline'; } });
    }
    pull(); setInterval(pull, 10000);
    setInterval(function () {
      if (!tip) return; var left = tip.timestamp + M.BLOCK_SECONDS - Date.now() / 1000, k = Math.max(0, Math.min(1, 1 - left / M.BLOCK_SECONDS));
      ring.setAttribute('stroke-dashoffset', String(553 * (1 - k)));
      T.innerHTML = (left > 0 ? M.mmss(left) : 'now') + '<small>next block</small>';
      if (left < -6) pull();
    }, 250);
  }

  // ================================================================== coins
  function coinsList(coins) {
    var el = $('#coinList'); if (!el) return;
    if (!coins) { el.innerHTML = '<div class="ph" style="grid-column:1/-1">Could not load coins right now.</div>'; return; }
    if (!coins.length) { el.innerHTML = '<div class="ph" style="grid-column:1/-1">Nothing mined yet. The first coin launched here gets the first block.<br><br><a class="btn pri sm" href="/launch">Launch the first coin →</a></div>'; return; }
    el.innerHTML = coins.slice(0, 8).map(function (c) {
      var live = /queued|funding|funded|broadcast/.test(c.status);
      return '<a class="coin rv" href="/coin/' + c.mint + '"><div class="pic"><img alt="" loading="lazy" src="/api/img/' + c.mint + '.png?s=420">' + (c.image ? '<img class="logo" alt="" loading="lazy" onerror="this.remove()" src="' + M.esc(c.image) + '">' : '') + '</div>' +
        '<div class="nm"><b>' + M.esc(c.name) + '</b><span>$' + M.esc(c.symbol) + '</span></div><div class="st"><span class="dot ' + c.status + (live ? ' live' : '') + '"></span>' + M.esc(c.statusText || c.status) + (c.height ? ' · #' + M.fmt(c.height) : '') + '</div></a>';
    }).join('');
    M.initReveal();
  }

  // ================================================================== post-quantum visuals
  function pq() {
    M.$$('[data-pq]').forEach(function (cv) {
      var kind = +cv.getAttribute('data-pq');
      M.loop(cv, function (t) {
        var f = M.fit(cv), ctx = f.ctx, W = f.w, H = f.h; ctx.clearRect(0, 0, W, H);
        if (kind === 1) { ctx.font = '500 9px GeistMono, monospace'; for (var i = 0; i < 12; i++) { var s = ''; for (var j = 0; j < 22; j++) s += '0123456789abcdef'[(i * 7 + j * 13 + Math.floor(t / 90) * (i % 3 + 1)) % 16]; ctx.fillStyle = 'rgba(247,147,26,' + (0.15 + 0.5 * ((i + Math.floor(t / 120)) % 12 === 0)) + ')'; ctx.fillText(s, 6, 14 + i * 11); } }
        else if (kind === 2) { var on = Math.floor(t / 600) % 9; for (var l = 0; l < 8; l++) { ctx.fillStyle = l < on ? '#F7931A' : 'rgba(255,240,220,.15)'; ctx.fillRect(18 + (l % 4) * 30, 34 + Math.floor(l / 4) * 30, 20, 20); } }
        else { ctx.strokeStyle = 'rgba(247,147,26,.6)'; ctx.lineWidth = 1.5; var pts = [[75, 20], [40, 70], [110, 70], [22, 120], [58, 120], [92, 120], [128, 120]]; var lk = [[0, 1], [0, 2], [1, 3], [1, 4], [2, 5], [2, 6]]; var hot = Math.floor(t / 700) % 6; lk.forEach(function (p, i) { ctx.globalAlpha = i === hot ? 1 : 0.3; ctx.beginPath(); ctx.moveTo(pts[p[0]][0], pts[p[0]][1]); ctx.lineTo(pts[p[1]][0], pts[p[1]][1]); ctx.stroke(); }); ctx.globalAlpha = 1; pts.forEach(function (p) { ctx.fillStyle = '#F7931A'; ctx.fillRect(p[0] - 4, p[1] - 4, 8, 8); }); }
      });
    });
    var svg = $('#tree'); if (!svg) return;
    var steps = [['pixel tx', '1,604.5 vB'], ['sighash', 'BIP 342 style'], ['SHRINCS', 'SHA-256 only'], ['P2MR leaf', 'version 0xc2'], ['merkle root', '32 bytes'], ['tb1z… address', 'bech32m v2']];
    var vert = (svg.parentNode.clientWidth || 1000) < 620, html = '', N = steps.length;
    var w = vert ? 360 : 1000, gx = vert ? 96 : w / N;
    svg.setAttribute('viewBox', vert ? '0 0 360 ' + (N * gx + 20) : '0 0 1000 220');
    function at(i) { return vert ? [180, 20 + gx * i + gx / 2] : [gx * i + gx / 2, 110]; }
    steps.forEach(function (st, i) {
      var c = at(i);
      html += '<g class="nd" style="opacity:.25;transition:opacity .5s"><rect x="' + (c[0] - 70) + '" y="' + (c[1] - 40) + '" width="140" height="80" rx="12" fill="#1A1714" stroke="rgba(255,240,220,.15)"/>' +
        '<text x="' + c[0] + '" y="' + (c[1] - 6) + '" text-anchor="middle" fill="#F5EFE6" font-family="Geist" font-weight="700" font-size="17">' + st[0] + '</text>' +
        '<text x="' + c[0] + '" y="' + (c[1] + 18) + '" text-anchor="middle" fill="#A39A8E" font-family="GeistMono" font-size="12">' + st[1] + '</text></g>';
      if (i < N - 1) { var d = at(i + 1); html += '<path class="ln" d="' + (vert ? 'M180 ' + (c[1] + 40) + ' L180 ' + (d[1] - 40) : 'M' + (c[0] + 70) + ' 110 L' + (d[0] - 70) + ' 110') + '" stroke="#F7931A" stroke-width="2" stroke-dasharray="6 6" opacity=".25"/>'; }
    });
    html += '<rect id="tok" x="0" y="0" width="12" height="12" rx="2" fill="#F7931A"/>';
    svg.innerHTML = html;
    var nds = M.$$('.nd', svg), lns = M.$$('.ln', svg), tok = $('#tok', svg), t0 = 0;
    M.loop(svg, function (t) {
      if (!t0) t0 = t; var e = ((t - t0) % 7000) / 7000, pos = e * (N - 1 + 0.6), i = Math.min(N - 1, Math.floor(pos));
      nds.forEach(function (n, k) { n.style.opacity = k <= i ? 1 : 0.25; }); lns.forEach(function (l, k) { l.setAttribute('opacity', k < i ? 0.9 : 0.25); });
      var q = Math.min(pos, N - 1), hop = Math.abs(Math.sin(pos * Math.PI)) * 12;
      if (vert) { tok.setAttribute('x', 262 + hop); tok.setAttribute('y', 20 + gx * q + gx / 2 - 6); }
      else { tok.setAttribute('x', gx * q + gx / 2 - 6); tok.setAttribute('y', 40 - hop); }
    });
  }

  // ================================================================== small things
  function faq() {
    M.$$('.q button').forEach(function (b) { b.addEventListener('click', function () { var q = b.parentNode, o = q.classList.toggle('open'); b.setAttribute('aria-expanded', o); }); });
  }
  function counts() {
    var els = M.$$('[data-count]'); if (!('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (ents) { ents.forEach(function (en) { if (en.isIntersecting) { M.countUp(en.target, +en.target.dataset.count, 1400); io.unobserve(en.target); } }); }, { threshold: 0.4 });
    els.forEach(function (e) { io.observe(e); });
  }

  document.addEventListener('DOMContentLoaded', function () {
    hero(); steps(); replay(); pq(); faq(); counts();
    M.api('coins').then(function (j) { var coins = j.coins || []; ticker(coins); live(coins); coinsList(coins); })
      .catch(function () { ticker([]); live([]); coinsList(null); });
  });
})();
