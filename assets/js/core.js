/* MINED core: helpers, API, nav, reveal, the explorer block renderer and the cube renderer. */
(function () {
  'use strict';
  var P = window.MinedPlan;
  var M = window.MINED = {};
  var ESPLORA = 'https://mempool.shrincsnet.com/api';
  M.EXPLORER = 'https://mempool.shrincsnet.com';
  M.ICONS = {"btc":["....#.#......","..#######....","..##....##...","..##.....##..","..##....##...","..#######....","..##.....##..","..##......##.","..##......##.","..##.....##..","..########...","....#.#......","............."],"cat":[".#.........#.",".##.......##.",".###.....###.",".###########.","#############","###..###..###","###..###..###","#############","#####.#.#####","######.######",".###########.","..#########..","....#####...."],"moon":["....######...","..#####......",".#####.......",".####........","#####........","####.........","####.........","####.........","#####........",".####........",".#####.......","..#####......","....######..."],"gem":[".............","...#######...","..##.###.##..",".###.###.###.","#############",".###########.","..#########..","...#######...","....#####....",".....###.....","......#......",".............","............."],"smile":["...#######...","..#########..",".###########.","###..###..###","###..###..###","#############","#############","##.#######.##","###.#####.###",".###.....###.","..#########..","...#######...","............."],"bolt":[".......####..","......####...",".....####....","....####.....","...#########.","..#########..",".......####..","......####...",".....####....","....###......","...##........","..#..........","............."],"crown":[".............","#.....#.....#","##...###...##","###.#####.###","#############","#############","#############","#############",".............","#############","#############",".............","............."],"heart":[".............",".####...####.","######.######","#############","#############","#############",".###########.","..#########..","...#######...","....#####....",".....###.....","......#......","............."],"rocket":["......#......",".....###.....","....#####....","....##.##....","....##.##....","....#####....","....#####....","...#######...","..##.###.##..",".##..###..##.",".....#.#.....","....#...#....","............."],"skull":["...#######...","..#########..",".###########.",".###########.",".##...#...##.",".##...#...##.",".###########.","..####.####..","...#######...","...#.#.#.#...","...#######...",".............","............."],"M":["#####...#####","######.######","###.#####.###","###..###..###","###...#...###","###.......###","###.......###","###.......###","###.......###","###.......###","###.......###",".............","............."],"star":["......#......",".....###.....",".....###.....","....#####....","#############",".###########.","..#########..","...#######...","...#######...","..####.####..","..###...###..",".##.......##.","............."],"fire":["......#......",".....##......","....###...#..","...####..##..","..######.##..","..#########..",".###########.",".#####.#####.",".####...####.",".###.....###.","..##.....##..","...#######...","............."],"ghost":["....#####....","..#########..",".###########.",".##..###..##.",".##..###..##.",".###########.",".###########.",".###########.",".###########.",".###########.",".##.##.##.##.",".#...#...#..#","............."]};
  M.ICON_ORDER = ['M', 'cat', 'fire', 'crown', 'btc', 'moon', 'gem', 'smile', 'star', 'heart', 'bolt', 'ghost'];
  M.BLOCK_SECONDS = 150;

  // ------------------------------------------------------------ dom + format
  var $ = M.$ = function (s, r) { return (r || document).querySelector(s); };
  M.$$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  M.h = function (tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      if (k === 'class') e.className = attrs[k]; else if (k === 'html') e.innerHTML = attrs[k]; else if (k === 'text') e.textContent = attrs[k];
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), attrs[k]); else if (attrs[k] != null) e.setAttribute(k, attrs[k]);
    }
    (kids || []).forEach(function (c) { if (c != null) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  };
  M.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  M.fmt = function (n, d) { if (n == null || isNaN(n)) return '—'; return Number(n).toLocaleString('en-US', { maximumFractionDigits: d == null ? 0 : d, minimumFractionDigits: d || 0 }); };
  M.short = function (s, a, b) { s = String(s || ''); a = a || 4; b = b || 4; return s.length > a + b + 1 ? s.slice(0, a) + '…' + s.slice(-b) : s; };
  M.ago = function (t) {
    if (!t) return '—'; var s = Math.max(0, Math.round((Date.now() - t) / 1000));
    if (s < 60) return s + 's ago'; if (s < 3600) return Math.floor(s / 60) + 'm ago'; if (s < 86400) return Math.floor(s / 3600) + 'h ago'; return Math.floor(s / 86400) + 'd ago';
  };
  M.mmss = function (s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); };
  M.sbtc = function (sats, d) { return sats == null ? '—' : (sats / 1e8).toFixed(d == null ? 3 : d); };
  M.toast = function (msg) {
    var t = $('.toast') || document.body.appendChild(M.h('div', { class: 'toast', role: 'status' }));
    t.textContent = msg; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove('on'); }, 1800);
  };
  M.copy = function (txt, label) {
    (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { M.toast((label || 'Copied') + ' ✓'); }, function () {
      var ta = M.h('textarea', { style: 'position:fixed;opacity:0' }); ta.value = txt; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); M.toast((label || 'Copied') + ' ✓'); } catch (e) {} ta.remove();
    });
  };
  M.reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ------------------------------------------------------------ data
  M.api = function (a, params, body) {
    var q = new URLSearchParams(Object.assign({ a: a }, params || {}));
    var opt = body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {};
    return fetch('/api/mined?' + q, opt).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { j._status = r.status; if (!r.ok && r.status !== 202) { var e = new Error(j.error || ('HTTP ' + r.status)); e.status = r.status; e.data = j; throw e; } return j; });
    });
  };
  var chainMemo = {};
  M.chain = function (path, ttl) {
    var m = chainMemo[path]; if (m && Date.now() - m.t < (ttl || 4000)) return m.p;
    var p = fetch(ESPLORA + '/' + path, { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .catch(function () { return fetch('/api/mined?a=chain&p=' + encodeURIComponent(path)).then(function (r) { if (!r.ok) throw new Error('offline'); return r.json(); }); });
    chainMemo[path] = { t: Date.now(), p: p };
    p.catch(function () { delete chainMemo[path]; });
    return p;
  };
  M.blocks = function () { return M.chain('v1/blocks', 5000); };
  M.summary = function (hash) { return M.chain('v1/block/' + hash + '/summary', 3600000); };

  // ------------------------------------------------------------ nav: active link, menu, live block chip
  function initNav() {
    var path = location.pathname.replace(/\/$/, '') || '/';
    M.$$('.links a, .sheet a').forEach(function (a) { var h = a.getAttribute('href'); if (h !== '/' && path.indexOf(h) === 0) a.classList.add('on'); });
    var b = $('.burger'); if (b) b.addEventListener('click', function () { document.body.classList.toggle('menu-open'); b.setAttribute('aria-expanded', document.body.classList.contains('menu-open')); });
    M.$$('.sheet a').forEach(function (a) { a.addEventListener('click', function () { document.body.classList.remove('menu-open'); }); });
    var chips = M.$$('[data-live-chip]'); if (!chips.length) return;
    var tip = null;
    function pull() { M.blocks().then(function (b) { tip = { h: b[0].height, ts: b[0].timestamp }; paint(); }).catch(function () { tip = null; paint(); }); }
    function paint() {
      chips.forEach(function (c) {
        if (!tip) { c.innerHTML = '<span class="pulse off"></span>SHRINCSnet offline'; return; }
        var left = tip.ts + M.BLOCK_SECONDS - Date.now() / 1000;
        c.innerHTML = '<span class="pulse"></span>block <b>#' + M.fmt(tip.h) + '</b> · next ' + (left > 0 ? M.mmss(left) : 'any second');
      });
    }
    pull(); setInterval(paint, 1000); setInterval(pull, 15000);
    M.onTip = function () { return tip; };
  }

  // ------------------------------------------------------------ reveal on scroll + split headings
  function initReveal() {
    M.$$('.split').forEach(function (el) {
      if (el._split) return; el._split = 1;
      var walk = function (node) {
        Array.prototype.slice.call(node.childNodes).forEach(function (n) {
          if (n.nodeType === 3) {
            var frag = document.createDocumentFragment();
            n.textContent.split(/(\s+)/).forEach(function (w) {
              if (!w) return; if (/^\s+$/.test(w)) { frag.appendChild(document.createTextNode(w)); return; }
              var o = M.h('span', { class: 'w' }, [M.h('span', { text: w })]); frag.appendChild(o);
            });
            n.parentNode.replaceChild(frag, n);
          } else if (n.nodeType === 1 && n.tagName !== 'BR') walk(n);
        });
      };
      walk(el);
      var i = 0; M.$$('.w>span', el).forEach(function (s) { s.style.transitionDelay = (i++ * 0.055) + 's'; });
    });
    var els = M.$$('.rv, .split');
    if (!('IntersectionObserver' in window) || M.reduced) { els.forEach(function (e) { e.classList.add('vis'); }); return; }
    var io = new IntersectionObserver(function (ents) { ents.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('vis'); io.unobserve(en.target); } }); }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    els.forEach(function (e) { io.observe(e); });
    setTimeout(function () { els.forEach(function (e) { var r = e.getBoundingClientRect(); if (r.top < innerHeight && r.bottom > 0) e.classList.add('vis'); }); }, 2500);
  }
  M.countUp = function (el, to, ms, dec) {
    if (M.reduced) { el.textContent = M.fmt(to, dec); return; }
    var t0 = performance.now();
    (function f(t) { var k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3); el.textContent = M.fmt(to * e, dec); if (k < 1) requestAnimationFrame(f); })(t0);
  };

  // ------------------------------------------------------------ canvas helpers
  M.fit = function (cv, w, h) {
    var dpr = Math.min(2, window.devicePixelRatio || 1), r = cv.getBoundingClientRect();
    w = w || r.width; h = h || r.height;
    var W = Math.max(1, Math.round(w * dpr)), H = Math.max(1, Math.round(h * dpr));
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    var ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); return { ctx: ctx, w: w, h: h, dpr: dpr };
  };
  M.visible = function (el, cb) {
    if (!('IntersectionObserver' in window)) { cb(true); return; }
    new IntersectionObserver(function (ents) { ents.forEach(function (en) { cb(en.isIntersecting); }); }, { threshold: 0 }).observe(el);
  };
  M.loop = function (el, fn) {
    var on = false, raf = 0, last = 0;
    function frame(t) { if (!on) return; var dt = Math.min(64, t - (last || t)); last = t; fn(t, dt); raf = requestAnimationFrame(frame); }
    function set(v) { var nv = v && !document.hidden; if (nv && !on) { on = true; last = 0; raf = requestAnimationFrame(frame); } if (!nv) { on = false; cancelAnimationFrame(raf); } }
    var vis = false; M.visible(el, function (v) { vis = v; set(v); });
    document.addEventListener('visibilitychange', function () { set(vis); });
  };

  /* Explorer block: placed = [{x, y, s, l}] (y = 0 at the bottom). Draws onto a square canvas.
     opt: { upto: draw only the first n squares, hi: index to outline, dim: true -> fade all but `keep` set } */
  M.drawBlock = function (cv, placed, opt) {
    opt = opt || {};
    var f = M.fit(cv), ctx = f.ctx, W = f.w;
    var rows = P.GRID; for (var i = 0; i < placed.length; i++) rows = Math.max(rows, placed[i].y + placed[i].s);
    var cell = W / P.GRID, H = rows * cell;
    if (Math.abs(f.h - H) > 1 && opt.grow) { f = M.fit(cv, W, H); ctx = f.ctx; }
    ctx.fillStyle = opt.bg || '#11131F'; ctx.fillRect(0, 0, W, f.h);
    var pad = Math.max(0.6, cell * 0.16), n = opt.upto == null ? placed.length : Math.min(opt.upto, placed.length);
    var scale = f.h / H;
    for (var k = 0; k < n; k++) {
      var p = placed[k], c = P.COLOURS[p.l];
      var x = p.x * cell, y = (rows - p.y - p.s) * cell * scale, s = p.s * cell;
      ctx.globalAlpha = opt.keep && !opt.keep.has(k) ? 0.18 : 1;
      ctx.fillStyle = '#' + c;
      ctx.fillRect(x + pad, y + pad * scale, s - 2 * pad, s * scale - 2 * pad * scale);
    }
    ctx.globalAlpha = 1;
    if (opt.hi != null && placed[opt.hi]) {
      var q = placed[opt.hi]; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
      ctx.strokeRect(q.x * cell + 1, (rows - q.y - q.s) * cell * scale + 1, q.s * cell - 2, q.s * cell * scale - 2);
    }
    return { cell: cell, rows: rows, scale: scale, at: function (px, py) {
      var gx = Math.floor(px / cell), gy = rows - 1 - Math.floor(py / (cell * scale));
      for (var k2 = 0; k2 < n; k2++) { var p2 = placed[k2]; if (gx >= p2.x && gx < p2.x + p2.s && gy >= p2.y && gy < p2.y + p2.s) return k2; }
      return -1;
    } };
  };
  M.summaryToTxs = function (sum) { return sum.map(function (t) { return [t.vsize, t.fee]; }); };

  // levels for a 21 x 21 icon: background tone + the icon in the top tone (what MINED tones gives a two-colour logo)
  M.iconLevels = function (name, bg, fg) {
    var ic = M.ICONS[name], used = [], i;
    for (i = 0; i < ic.length; i++) if (ic[i].indexOf('#') >= 0) used.push(i);
    var top = used[0], hgt = used[used.length - 1] - top + 1, r0 = Math.floor((21 - hgt) / 2) - top, c0 = 4, out = [];
    for (var r = 0; r < 21; r++) {
      var row = [];
      for (var c = 0; c < 21; c++) { var ir = r - r0, icc = c - c0; row.push(ir >= 0 && ir < 13 && icc >= 0 && icc < 13 && ic[ir][icc] === '#' ? (fg == null ? 14 : fg) : (bg == null ? 0 : bg)); }
      out.push(row);
    }
    return out;
  };
  M.iconMask = function (name) { return M.iconLevels(name, 0, 1); };

  /* The MINED block (brand cube): front face = 21 x 21 tiles.
     tiles: 21 x 21 of null (empty slot) | 0 (orange) | 1 (white). drop: optional per-tile y offsets (px) for falling tiles. */
  var OR = ['#F7931A', '#F59A26', '#EE8C12', '#FA9E2A', '#F3901A'], WH = ['#FFFFFF', '#FFF8EE', '#FFF3E2'];
  M.drawCube = function (ctx, cx, cy, size, tiles, o) {
    o = o || {};
    var depth = 0.22, d = size * depth, x0 = cx - size / 2, y0 = cy - size / 2 + d * 0.35, rise = d * 0.62;
    ctx.save(); ctx.globalAlpha = o.alpha == null ? 1 : o.alpha;
    var g1 = ctx.createLinearGradient(0, y0, 0, y0 - rise); g1.addColorStop(0, '#FFB24A'); g1.addColorStop(1, '#FFCB80');
    ctx.fillStyle = g1; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + d, y0 - rise); ctx.lineTo(x0 + size + d, y0 - rise); ctx.lineTo(x0 + size, y0); ctx.closePath(); ctx.fill();
    var g2 = ctx.createLinearGradient(x0 + size, 0, x0 + size + d, 0); g2.addColorStop(0, '#C9690A'); g2.addColorStop(1, '#9A5007');
    ctx.fillStyle = g2; ctx.beginPath(); ctx.moveTo(x0 + size, y0); ctx.lineTo(x0 + size + d, y0 - rise); ctx.lineTo(x0 + size + d, y0 + size - rise); ctx.lineTo(x0 + size, y0 + size); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#D2770C'; ctx.fillRect(x0, y0, size, size);
    var pad = size * 0.045, step = (size - 2 * pad) / 21, gap = step * 0.14, s = step - gap;
    for (var r = 0; r < 21; r++) for (var c = 0; c < 21; c++) {
      var t = tiles ? tiles[r][c] : null, hash = (r * 31 + c * 17 + (o.seed || 0)) % 5;
      var tx = x0 + pad + c * step + gap / 2, ty = y0 + pad + r * step + gap / 2;
      if (t == null) { ctx.fillStyle = 'rgba(138,74,7,.55)'; ctx.fillRect(tx, ty, s, s); continue; }
      var dy = o.drop ? o.drop[r][c] || 0 : 0;
      ctx.fillStyle = t === 1 ? WH[hash % 3] : OR[hash];
      ctx.fillRect(tx, ty - dy, s, s);
    }
    if (o.flash) { ctx.globalAlpha = (o.alpha == null ? 1 : o.alpha) * o.flash; ctx.fillStyle = '#FFF4E0'; ctx.fillRect(x0, y0, size, size); }
    ctx.globalAlpha = (o.alpha == null ? 1 : o.alpha) * 0.5; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = Math.max(1, size * 0.005);
    ctx.beginPath(); ctx.moveTo(x0 + size * 0.02, y0 + 0.5); ctx.lineTo(x0 + size * 0.98, y0 + 0.5); ctx.stroke();
    ctx.restore();
    return { x0: x0, y0: y0, pad: pad, step: step, s: s, gap: gap };
  };

  // the brand mark as inline SVG (nav, footer)
  M.markSVG = '<svg aria-hidden="true" viewBox="0 0 64 64"><defs><linearGradient id="tf" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#FFB24A"/><stop offset="1" stop-color="#FFCB80"/></linearGradient><linearGradient id="sf" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#C9690A"/><stop offset="1" stop-color="#9A5007"/></linearGradient></defs><path d="M5,19 L18,10.94 L58,10.94 L45,19 Z" fill="url(#tf)"/><path d="M45,19 L58,10.94 L58,50.94 L45,59 Z" fill="url(#sf)"/><rect x="5" y="19" width="40" height="40" rx="1.60" fill="#D2770C"/><rect x="7.71" y="21.71" width="3.29" height="3.29" rx="0.59" fill="#F7931A"/><rect x="11.62" y="21.71" width="3.29" height="3.29" rx="0.59" fill="#FA9E2A"/><rect x="15.54" y="21.71" width="3.29" height="3.29" rx="0.59" fill="#EE8C12"/><rect x="19.45" y="21.71" width="3.29" height="3.29" rx="0.59" fill="#F59A26"/><rect x="23.36" y="21.71" width="3.29" height="3.29" rx="0.59" fill="#F7931A"/><rect x="27.27" y="21.71" width="3.29" height="3.29" rx="0.59" fill="#FA9E2A"/><rect x="31.18" y="21.71" width="3.29" height="3.29" rx="0.59" fill="#EE8C12"/><rect x="35.09" y="21.71" width="3.29" height="3.29" rx="0.59" fill="#F59A26"/><rect x="39.00" y="21.71" width="3.29" height="3.29" rx="0.59" fill="#F7931A"/><rect x="7.71" y="25.62" width="3.29" height="3.29" rx="0.59" fill="#FA9E2A"/><rect x="11.62" y="25.62" width="3.29" height="3.29" rx="0.59" fill="#FFFFFF"/><rect x="15.54" y="25.62" width="3.29" height="3.29" rx="0.59" fill="#F59A26"/><rect x="19.45" y="25.62" width="3.29" height="3.29" rx="0.59" fill="#F7931A"/><rect x="23.36" y="25.62" width="3.29" height="3.29" rx="0.59" fill="#FA9E2A"/><rect x="27.27" y="25.62" width="3.29" height="3.29" rx="0.59" fill="#EE8C12"/><rect x="31.18" y="25.62" width="3.29" height="3.29" rx="0.59" fill="#F59A26"/><rect x="35.09" y="25.62" width="3.29" height="3.29" rx="0.59" fill="#FFFFFF"/><rect x="39.00" y="25.62" width="3.29" height="3.29" rx="0.59" fill="#FA9E2A"/><rect x="7.71" y="29.54" width="3.29" height="3.29" rx="0.59" fill="#EE8C12"/><rect x="11.62" y="29.54" width="3.29" height="3.29" rx="0.59" fill="#FFFFFF"/><rect x="15.54" y="29.54" width="3.29" height="3.29" rx="0.59" fill="#FFFFFF"/><rect x="19.45" y="29.54" width="3.29" height="3.29" rx="0.59" fill="#FA9E2A"/><rect x="23.36" y="29.54" width="3.29" height="3.29" rx="0.59" fill="#EE8C12"/><rect x="27.27" y="29.54" width="3.29" height="3.29" rx="0.59" fill="#F59A26"/><rect x="31.18" y="29.54" width="3.29" height="3.29" rx="0.59" fill="#FFFFFF"/><rect x="35.09" y="29.54" width="3.29" height="3.29" rx="0.59" fill="#FFFFFF"/><rect x="39.00" y="29.54" width="3.29" height="3.29" rx="0.59" fill="#EE8C12"/><rect x="7.71" y="33.45" width="3.29" height="3.29" rx="0.59" fill="#F59A26"/><rect x="11.62" y="33.45" width="3.29" height="3.29" rx="0.59" fill="#FFFFFF"/><rect x="15.54" y="33.45" width="3.29" height="3.29" rx="0.59" fill="#FA9E2A"/><rect x="19.45" y="33.45" width="3.29" height="3.29" rx="0.59" fill="#FFFFFF"/><rect x="23.36" y="33.45" width="3.29" height="3.29" rx="0.59" fill="#F59A26"/><rect x="27.27" y="33.45" width="3.29" height="3.29" rx="0.59" fill="#FFFFFF"/><rect x="31.18" y="33.45" width="3.29" height="3.29" rx="0.59" fill="#FA9E2A"/><rect x="35.09" y="33.45" width="3.29" height="3.29" rx="0.59" fill="#FFFFFF"/><rect x="39.00" y="33.45" width="3.29" height="3.29" rx="0.59" fill="#F59A26"/><rect x="7.71" y="37.36" width="3.29" height="3.29" rx="0.59" fill="#F7931A"/><rect x="11.62" y="37.36" width="3.29" height="3.29" rx="0.59" fill="#FFFFFF"/><rect x="15.54" y="37.36" width="3.29" height="3.29" rx="0.59" fill="#EE8C12"/><rect x="19.45" y="37.36" width="3.29" height="3.29" rx="0.59" fill="#F59A26"/><rect x="23.36" y="37.36" width="3.29" height="3.29" rx="0.59" fill="#FFFFFF"/><rect x="27.27" y="37.36" width="3.29" height="3.29" rx="0.59" fill="#FA9E2A"/><rect x="31.18" y="37.36" width="3.29" height="3.29" rx="0.59" fill="#EE8C12"/><rect x="35.09" y="37.36" width="3.29" height="3.29" rx="0.59" fill="#FFFFFF"/><rect x="39.00" y="37.36" width="3.29" height="3.29" rx="0.59" fill="#F7931A"/><rect x="7.71" y="41.27" width="3.29" height="3.29" rx="0.59" fill="#FA9E2A"/><rect x="11.62" y="41.27" width="3.29" height="3.29" rx="0.59" fill="#FFFFFF"/><rect x="15.54" y="41.27" width="3.29" height="3.29" rx="0.59" fill="#F59A26"/><rect x="19.45" y="41.27" width="3.29" height="3.29" rx="0.59" fill="#F7931A"/><rect x="23.36" y="41.27" width="3.29" height="3.29" rx="0.59" fill="#FA9E2A"/><rect x="27.27" y="41.27" width="3.29" height="3.29" rx="0.59" fill="#EE8C12"/><rect x="31.18" y="41.27" width="3.29" height="3.29" rx="0.59" fill="#F59A26"/><rect x="35.09" y="41.27" width="3.29" height="3.29" rx="0.59" fill="#FFFFFF"/><rect x="39.00" y="41.27" width="3.29" height="3.29" rx="0.59" fill="#FA9E2A"/><rect x="7.71" y="45.18" width="3.29" height="3.29" rx="0.59" fill="#EE8C12"/><rect x="11.62" y="45.18" width="3.29" height="3.29" rx="0.59" fill="#FFFFFF"/><rect x="15.54" y="45.18" width="3.29" height="3.29" rx="0.59" fill="#F7931A"/><rect x="19.45" y="45.18" width="3.29" height="3.29" rx="0.59" fill="#FA9E2A"/><rect x="23.36" y="45.18" width="3.29" height="3.29" rx="0.59" fill="#EE8C12"/><rect x="27.27" y="45.18" width="3.29" height="3.29" rx="0.59" fill="#F59A26"/><rect x="31.18" y="45.18" width="3.29" height="3.29" rx="0.59" fill="#F7931A"/><rect x="35.09" y="45.18" width="3.29" height="3.29" rx="0.59" fill="#FFFFFF"/><rect x="39.00" y="45.18" width="3.29" height="3.29" rx="0.59" fill="#EE8C12"/><rect x="7.71" y="49.09" width="3.29" height="3.29" rx="0.59" fill="#F59A26"/><rect x="11.62" y="49.09" width="3.29" height="3.29" rx="0.59" fill="#FFFFFF"/><rect x="15.54" y="49.09" width="3.29" height="3.29" rx="0.59" fill="#FA9E2A"/><rect x="19.45" y="49.09" width="3.29" height="3.29" rx="0.59" fill="#EE8C12"/><rect x="23.36" y="49.09" width="3.29" height="3.29" rx="0.59" fill="#F59A26"/><rect x="27.27" y="49.09" width="3.29" height="3.29" rx="0.59" fill="#F7931A"/><rect x="31.18" y="49.09" width="3.29" height="3.29" rx="0.59" fill="#FA9E2A"/><rect x="35.09" y="49.09" width="3.29" height="3.29" rx="0.59" fill="#FFFFFF"/><rect x="39.00" y="49.09" width="3.29" height="3.29" rx="0.59" fill="#F59A26"/><rect x="7.71" y="53.00" width="3.29" height="3.29" rx="0.59" fill="#F7931A"/><rect x="11.62" y="53.00" width="3.29" height="3.29" rx="0.59" fill="#FA9E2A"/><rect x="15.54" y="53.00" width="3.29" height="3.29" rx="0.59" fill="#EE8C12"/><rect x="19.45" y="53.00" width="3.29" height="3.29" rx="0.59" fill="#F59A26"/><rect x="23.36" y="53.00" width="3.29" height="3.29" rx="0.59" fill="#F7931A"/><rect x="27.27" y="53.00" width="3.29" height="3.29" rx="0.59" fill="#FA9E2A"/><rect x="31.18" y="53.00" width="3.29" height="3.29" rx="0.59" fill="#EE8C12"/><rect x="35.09" y="53.00" width="3.29" height="3.29" rx="0.59" fill="#F59A26"/><rect x="39.00" y="53.00" width="3.29" height="3.29" rx="0.59" fill="#F7931A"/></svg>';

  document.addEventListener('DOMContentLoaded', function () {
    M.$$('[data-mark]').forEach(function (e) { e.innerHTML = M.markSVG; });
    initNav(); initReveal();
    var y = $('[data-year]'); if (y) y.textContent = new Date().getFullYear();
  });
  M.initReveal = initReveal;
})();
