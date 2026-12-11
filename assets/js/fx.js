/* MINED effects: nav ink + scroll state + block timer, magnetic buttons, ripples, card tilt,
   scrambled eyebrows, a pixel cursor trail, a hero transaction field and the footer wordmark. */
(function () {
  'use strict';
  var M = window.MINED, $ = M.$;
  var fine = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var calm = M.reduced;

  // ---------------------------------------------------------------- nav: sliding ink, scrolled state
  function navInk() {
    var links = $('.links'), ink = links && $('.ink', links); if (!ink) return;
    var path = location.pathname.replace(/\/$/, '') || '/';
    M.$$('a', links).forEach(function (a) { var h = a.getAttribute('href'); if (h.indexOf('/#') === 0) a.classList.toggle('on', false); });
    function to(a) { if (!a) { ink.classList.remove('on'); return; } ink.style.width = a.offsetWidth + 'px'; ink.style.transform = 'translateX(' + a.offsetLeft + 'px)'; ink.classList.add('on'); }
    var active = M.$$('a.on', links)[0] || null;
    M.$$('a', links).forEach(function (a) { a.addEventListener('mouseenter', function () { to(a); }); });
    links.addEventListener('mouseleave', function () { to(active); });
    setTimeout(function () { to(active); }, 50);
    window.addEventListener('resize', function () { to(active); });
    // home: light up the section link while it is on screen
    if (path === '/') {
      var how = $('#how'), a = $('a[data-sec="how"]', links);
      if (how && a && 'IntersectionObserver' in window) new IntersectionObserver(function (e) { e.forEach(function (x) { a.classList.toggle('on', x.isIntersecting); active = x.isIntersecting ? a : null; to(active); }); }, { rootMargin: '-40% 0px -50% 0px' }).observe(how);
    }
    var nav = $('.nav'), last = -1;
    function sc() { var y = scrollY > 24; if (y !== last) { nav.classList.toggle('scrolled', y); last = y; } }
    addEventListener('scroll', sc, { passive: true }); sc();
  }

  // ---------------------------------------------------------------- block timer under the nav (real SHRINCSnet clock)
  function timer() {
    var bar = $('.ticktime'), fill = bar && $('i', bar); if (!fill) return;
    var tip = null, lastH = null;
    function pull() {
      M.blocks().then(function (b) {
        var h = b[0].height; tip = { h: h, ts: b[0].timestamp };
        if (lastH != null && h > lastH) {
          bar.classList.remove('flash'); void bar.offsetWidth; bar.classList.add('flash');
          M.$$('[data-live-chip]').forEach(function (c) { c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); });
        }
        lastH = h;
      }).catch(function () {});
    }
    pull(); setInterval(pull, 8000);
    setInterval(function () {
      if (!tip) return; var k = (Date.now() / 1000 - tip.ts) / M.BLOCK_SECONDS;
      fill.style.width = Math.max(0, Math.min(100, k * 100)).toFixed(2) + '%';
      if (k > 1.04) pull();
    }, 1000);
  }

  // ---------------------------------------------------------------- buttons: magnetic + ripple
  function buttons() {
    document.addEventListener('pointerdown', function (e) {
      var b = e.target.closest && e.target.closest('.btn'); if (!b || calm) return;
      var r = b.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2.2, s = document.createElement('span');
      s.className = 'ripple'; s.style.width = s.style.height = d + 'px'; s.style.left = (e.clientX - r.left - d / 2) + 'px'; s.style.top = (e.clientY - r.top - d / 2) + 'px';
      b.appendChild(s); setTimeout(function () { s.remove(); }, 650);
    });
    if (!fine || calm) return;
    M.$$('.btn, .ib').forEach(function (b) {
      b.addEventListener('mousemove', function (e) { var r = b.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5; b.style.transform = 'translate(' + (x * 8).toFixed(1) + 'px,' + (y * 6).toFixed(1) + 'px)'; });
      b.addEventListener('mouseleave', function () { b.style.transform = ''; });
    });
  }

  // ---------------------------------------------------------------- 3D tilt on cards
  function tilt() {
    if (!fine || calm) return;
    function bind(el) {
      if (el._tilt) return; el._tilt = 1; el.classList.add('tilt');
      el.addEventListener('mousemove', function (e) {
        var r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        el.style.transform = 'perspective(900px) rotateX(' + (-y * 7).toFixed(2) + 'deg) rotateY(' + (x * 9).toFixed(2) + 'deg) translateY(-4px)';
      });
      el.addEventListener('mouseleave', function () { el.style.transform = ''; });
    }
    function scan() { M.$$('.step, .coin, .bk, .card, .num').forEach(bind); }
    scan(); setInterval(scan, 2500);
  }

  // ---------------------------------------------------------------- eyebrows: scramble into place
  function scramble() {
    var G = '█▓▒░#$%01ABCDEF', els = M.$$('.eyebrow');
    if (calm || !('IntersectionObserver' in window)) return;
    els.forEach(function (el) {
      var nodes = []; (function walk(n) { Array.prototype.forEach.call(n.childNodes, function (c) { if (c.nodeType === 3 && c.textContent.trim()) nodes.push(c); else if (c.nodeType === 1) walk(c); }); })(el);
      el._final = nodes.map(function (n) { return n.textContent; }); el._nodes = nodes;
      nodes.forEach(function (n) { n.textContent = n.textContent.replace(/\S/g, ' '); });
    });
    var io = new IntersectionObserver(function (ents) {
      ents.forEach(function (en) {
        if (!en.isIntersecting) return; io.unobserve(en.target);
        var el = en.target, t0 = performance.now(), dur = 700;
        (function f(t) {
          var k = Math.min(1, (t - t0) / dur);
          el._nodes.forEach(function (n, i) {
            var fin = el._final[i], out = '';
            for (var c = 0; c < fin.length; c++) { var at = c / fin.length; out += fin[c] === ' ' ? ' ' : (k >= at * 0.8 + 0.2 ? fin[c] : G[(Math.random() * G.length) | 0]); }
            n.textContent = out;
          });
          if (k < 1) requestAnimationFrame(f); else el._nodes.forEach(function (n, i) { n.textContent = el._final[i]; });
        })(t0);
      });
    }, { threshold: 0.6 });
    els.forEach(function (e) { io.observe(e); });
  }

  // ---------------------------------------------------------------- pixel cursor trail
  function trail() {
    if (!fine || calm) return;
    var cv = document.createElement('canvas'); cv.className = 'fx-trail'; document.body.appendChild(cv);
    var ps = [], raf = 0, last = { x: -99, y: -99 }, G = 10, COL = ['#F7931A', '#FFB24A', '#bf7d12', '#FA9E2A'];
    function size() { var f = M.fit(cv, innerWidth, innerHeight); return f; }
    var f = size(); addEventListener('resize', function () { f = size(); });
    addEventListener('mousemove', function (e) {
      var gx = Math.round(e.clientX / G) * G, gy = Math.round(e.clientY / G) * G;
      if (gx === last.x && gy === last.y) return; last = { x: gx, y: gy };
      if (e.target.closest && e.target.closest('input, textarea, canvas, .editor')) return;
      ps.push({ x: gx, y: gy, t: performance.now(), c: COL[(Math.random() * COL.length) | 0] });
      if (ps.length > 60) ps.shift();
      if (!raf) raf = requestAnimationFrame(draw);
    }, { passive: true });
    function draw(t) {
      var ctx = f.ctx; ctx.clearRect(0, 0, f.w, f.h);
      ps = ps.filter(function (p) { return t - p.t < 650; });
      ps.forEach(function (p) { var k = 1 - (t - p.t) / 650, s = 3 + k * 4; ctx.globalAlpha = k * 0.85; ctx.fillStyle = p.c; ctx.fillRect(p.x - s / 2, p.y - s / 2 + (1 - k) * 8, s, s); });
      ctx.globalAlpha = 1;
      raf = ps.length ? requestAnimationFrame(draw) : 0;
    }
  }

  // ---------------------------------------------------------------- hero: a field of transactions drifting up, cube parallax
  function heroField() {
    var hero = $('.hero'); if (!hero || calm) return;
    var cv = document.createElement('canvas'); cv.className = 'hero-bg'; hero.insertBefore(cv, hero.firstChild);
    var dots = [], N = innerWidth < 700 ? 26 : 60, P = window.MinedPlan;
    for (var i = 0; i < N; i++) dots.push({ x: Math.random(), y: Math.random(), s: [1, 1, 1, 2, 2, 3][(Math.random() * 6) | 0], v: 0.012 + Math.random() * 0.03, l: [0, 0, 1, 5, 10, 14, 14, 16][(Math.random() * 8) | 0], a: 0.12 + Math.random() * 0.25 });
    M.loop(cv, function (t, dt) {
      var f = M.fit(cv), ctx = f.ctx; ctx.clearRect(0, 0, f.w, f.h);
      dots.forEach(function (d) {
        d.y -= d.v * dt / 1000; if (d.y < -0.05) { d.y = 1.05; d.x = Math.random(); }
        var px = d.s * 5; ctx.globalAlpha = d.a * Math.min(1, (1.05 - d.y) * 4, (d.y + 0.05) * 6);
        ctx.fillStyle = '#' + P.COLOURS[d.l]; ctx.fillRect(d.x * f.w, d.y * f.h, px, px);
      });
      ctx.globalAlpha = 1;
    });
    var stage = $('.stage'); if (!stage || !fine) return;
    hero.addEventListener('mousemove', function (e) {
      var r = hero.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      stage.style.transform = 'perspective(1200px) rotateY(' + (x * 8).toFixed(2) + 'deg) rotateX(' + (-y * 6).toFixed(2) + 'deg) translate(' + (x * 14).toFixed(1) + 'px,' + (y * 10).toFixed(1) + 'px)';
    });
    hero.addEventListener('mouseleave', function () { stage.style.transform = ''; });
  }

  // ---------------------------------------------------------------- footer: MINED in explorer squares, filling in block order
  var FONT = { M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'], I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'], N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'], E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'], D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'] };
  function footmark() {
    var cv = $('.footmark'); if (!cv) return;
    var P = window.MinedPlan, word = 'MINED', cells = [];
    for (var r = 6; r >= 0; r--) for (var i = 0; i < word.length; i++) for (var c = 0; c < 5; c++) if (FONT[word[i]][r][c] === '1') cells.push({ r: r, c: i * 6 + c, l: [14, 15, 16, 13][(r + c + i) % 4] });
    var t0 = 0, seen = false;
    M.visible(cv, function (v) { if (v && !seen) { seen = true; t0 = 0; } });
    M.loop(cv, function (t) {
      if (!seen) return; if (!t0) t0 = t;
      var f = M.fit(cv), ctx = f.ctx, cols = 29, rows = 7, cell = Math.min(f.w / cols, f.h / rows), ox = (f.w - cols * cell) / 2, oy = (f.h - rows * cell) / 2, pad = Math.max(1, cell * 0.12);
      ctx.clearRect(0, 0, f.w, f.h);
      for (var y = 0; y < rows; y++) for (var x = 0; x < cols; x++) { ctx.fillStyle = 'rgba(255,240,220,.035)'; ctx.fillRect(ox + x * cell + pad, oy + y * cell + pad, cell - 2 * pad, cell - 2 * pad); }
      var n = calm ? cells.length : Math.min(cells.length, Math.floor((t - t0) / 18));
      for (var k = 0; k < n; k++) {
        var p = cells[k], wob = calm ? 0 : Math.sin(t / 700 + p.c * 0.4 + p.r) * 0.5 + 0.5;
        ctx.fillStyle = '#' + P.COLOURS[p.l]; ctx.globalAlpha = 0.75 + wob * 0.25;
        ctx.fillRect(ox + p.c * cell + pad, oy + p.r * cell + pad, cell - 2 * pad, cell - 2 * pad);
      }
      ctx.globalAlpha = 1;
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    navInk(); timer(); buttons(); tilt(); scramble(); trail(); heroField(); footmark();
  });
})();
