/**
 * @file Landing page (DOM): dot-matrix title, kinetic tagline, typewriter subtitle, the hero (warped spectrum grid,
 * drifting thermal-noise particles, particles morphing AM → FM → QPSK → BER), parallax layers, flip-card thumbnails
 * drawn with SDR.plot, pop-in on scroll, and the count-up stat strip. Ambient loops run only while the hero is on screen,
 * the tab is visible and Motion is Full; otherwise each layer is drawn once, still.
 */
(function () {
  'use strict';
  var M = SDR.motion, P = SDR.plot.createPlot, PAL = SDR.plot.PALETTE, i;

  // ---------- icons in the card headings ----------
  document.querySelectorAll('[data-icon]').forEach(function (s) { s.replaceWith(SDR.icons.svg(s.dataset.icon)); });

  // ---------- title, tagline, subtitle ----------
  var h1 = document.getElementById('title'), dm = document.createElement('canvas');
  dm.className = 'dot-matrix'; dm.setAttribute('aria-hidden', 'true');
  h1.appendChild(dm); h1.classList.add('dm-ready');
  var matrix = M.dotMatrix(dm, 'SDR-WEB');
  matrix.play();
  M.kinetic(document.getElementById('tagline'));
  M.typewriter(document.getElementById('sub'));

  // ---------- hero layers ----------
  var hero = document.getElementById('hero');
  var layers = Array.from(hero.querySelectorAll('[data-depth]'));
  var gridC = hero.querySelector('.hero-grid canvas'), noiseC = hero.querySelector('.hero-noise canvas'), morphC = hero.querySelector('.hero-morph canvas');
  var rng = SDR.rng.createRng(11), N = 520;

  // Morph targets in [-1, 1]²: AM waveform, FM waveform, QPSK constellation, BER waterfall.
  function shape(fn) { var s = []; for (var k = 0; k < N; k++) s.push(fn(k / (N - 1), k)); return s; }
  var A = Math.SQRT1_2, qr = SDR.rng.createRng(5);
  var SHAPES = [
    shape(function (u) { var x = 2 * u - 1; return [x, 0.55 * (1 + 0.7 * Math.cos(2 * Math.PI * 1.5 * x)) / 1.7 * Math.sin(2 * Math.PI * 9 * x)]; }),
    shape(function (u) { var x = 2 * u - 1; return [x, 0.5 * Math.sin(2 * Math.PI * (5 * x + 0.9 * Math.sin(2 * Math.PI * x)))]; }),
    shape(function (u, k) { var q = k % 4; return [(q & 1 ? A : -A) * 0.8 + 0.07 * qr.randn(), (q & 2 ? A : -A) * 0.8 + 0.07 * qr.randn()]; }),
    shape(function (u) {
      var e = u * 12, b = Math.max(1e-7, SDR.theory.qpskAwgn(e)), y = (Math.log10(b) + 3.6) / 3.4;   // 1e-7 … 0.5 → about −1 … 0.8
      return [2 * u - 1, Math.max(-0.95, Math.min(0.9, y))];
    })
  ];
  var noise = []; for (i = 0; i < 150; i++) noise.push({ x: rng.uniform(), y: rng.uniform(), vx: 0, vy: 0 });
  var pointer = { x: 0.7, y: 0.45, active: false }, view = { mx: 0, my: 0 };

  function fit(c) {
    var dpr = window.devicePixelRatio || 1, r = c.getBoundingClientRect(), W = Math.max(1, r.width), H = Math.max(1, r.height);
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    var ctx = c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, W: W, H: H };
  }
  function colors() {
    var cs = getComputedStyle(document.documentElement);
    return { grid: cs.getPropertyValue('--plot-grid').trim(), line: cs.getPropertyValue('--line').trim(), accent: cs.getPropertyValue('--accent').trim(), muted: cs.getPropertyValue('--muted').trim() };
  }

  function drawGrid(t) {
    var g = fit(gridC), ctx = g.ctx, W = g.W, H = g.H, col = colors(), step = 32;
    ctx.clearRect(0, 0, W, H);
    var px = pointer.x * W, py = pointer.y * H, amp = t === null ? 0 : (pointer.active ? 18 : 10), s2 = 140 * 140;
    function warp(x, y) {   // a soft bump around the cursor plus a slow travelling ripple, like a live spectrum trace
      if (!amp) return [x, y];
      var dx = x - px, dy = y - py, f = amp * Math.exp(-(dx * dx + dy * dy) / s2), ripple = 3 * Math.sin(x / 90 + t / 900);
      var d = Math.sqrt(dx * dx + dy * dy) || 1;
      return [x + (dx / d) * f, y + (dy / d) * f + ripple];
    }
    ctx.lineWidth = 1; ctx.strokeStyle = col.grid;
    for (var x = 0; x <= W + step; x += step) {
      ctx.beginPath();
      for (var y = 0; y <= H; y += 16) { var p = warp(x, y); if (y) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }
      ctx.stroke();
    }
    for (y = 0; y <= H + step; y += step) {
      ctx.beginPath();
      for (x = 0; x <= W; x += 16) { p = warp(x, y); if (x) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }
      ctx.stroke();
    }
  }
  function drawNoise(dt) {
    var g = fit(noiseC), ctx = g.ctx, W = g.W, H = g.H, col = colors();
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = col.muted; ctx.globalAlpha = 0.28;
    noise.forEach(function (n) {
      if (dt) {   // thermal noise: a damped random walk
        n.vx = 0.92 * n.vx + 0.00012 * rng.randn() * dt; n.vy = 0.92 * n.vy + 0.00012 * rng.randn() * dt;
        n.x = (n.x + n.vx + 1) % 1; n.y = (n.y + n.vy + 1) % 1;
      }
      ctx.fillRect(n.x * W, n.y * H, 1.6, 1.6);
    });
    ctx.globalAlpha = 1;
  }
  var HOLD = 2600, MORPH = 1400, CYCLE = HOLD + MORPH;
  function ease(u) { return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; }
  function drawMorph(t) {
    var g = fit(morphC), ctx = g.ctx, W = g.W, H = g.H, col = colors();
    ctx.clearRect(0, 0, W, H);
    var k = 2, u = 0;   // still frame: the constellation
    if (t !== null) { var c = t % (CYCLE * 4); k = Math.floor(c / CYCLE); var r = c - k * CYCLE; u = r < HOLD ? 0 : ease((r - HOLD) / MORPH); }
    var a = SHAPES[k], b = SHAPES[(k + 1) % 4], sx = Math.min(W, H * 1.6) * 0.42, sy = H * 0.36, cx = W / 2, cy = H / 2;
    ctx.fillStyle = col.accent; ctx.globalAlpha = 0.85;
    for (var j = 0; j < N; j++) {
      var x = a[j][0] + (b[j][0] - a[j][0]) * u, y = a[j][1] + (b[j][1] - a[j][1]) * u;
      ctx.fillRect(cx + x * sx - 1, cy - y * sy - 1, 2, 2);
    }
    ctx.globalAlpha = 1;
  }
  function still() { drawGrid(null); drawNoise(0); drawMorph(null); layers.forEach(function (l) { l.style.transform = ''; }); }

  // Parallax: layers shift with the pointer and scroll by their depth (Full motion only).
  function parallax() {
    if (!M.allows('move')) return;
    var sy = Math.min(scrollY, 600);
    layers.forEach(function (l) {
      var d = +l.dataset.depth;
      l.style.transform = 'translate3d(' + (view.mx * d * 24).toFixed(1) + 'px,' + (view.my * d * 16 + sy * d * 0.35).toFixed(1) + 'px,0)';
    });
  }
  hero.addEventListener('pointermove', function (e) {
    var r = hero.getBoundingClientRect();
    pointer.x = (e.clientX - r.left) / r.width; pointer.y = (e.clientY - r.top) / r.height; pointer.active = true;
    view.mx = pointer.x - 0.5; view.my = pointer.y - 0.5;
  });
  hero.addEventListener('pointerleave', function () { pointer.active = false; view.mx = 0; view.my = 0; });
  window.addEventListener('scroll', function () { if (M.allows('move')) parallax(); }, { passive: true });

  var ambient = M.loop(hero, function (t, dt) {
    if (!pointer.active) { pointer.x = 0.72 + 0.12 * Math.sin(t / 2300); pointer.y = 0.45 + 0.15 * Math.cos(t / 3100); }
    drawGrid(t); drawNoise(dt); drawMorph(t); parallax();
  });
  function redrawStill() { if (!ambient.running()) still(); }
  window.addEventListener('sdr-motionchange', function () { setTimeout(redrawStill, 0); });
  window.addEventListener('sdr-themechange', redrawStill);
  window.addEventListener('resize', redrawStill);
  still();

  // ---------- card thumbnails ----------
  var base = { legend: false, grid: false, height: 140 };
  function thumb(id, opts) { return P(document.getElementById(id), Object.assign({}, base, opts)); }
  var t = [], am = [], env = [], nenv = [];
  for (i = 0; i <= 400; i++) {
    var x = i / 400, e = 1 + 0.8 * Math.cos(2 * Math.PI * 2 * x);
    t.push(x); env.push(e); nenv.push(-e); am.push(e * Math.cos(2 * Math.PI * 30 * x));
  }
  thumb('th-am', { yLim: [-2, 2] }).setData([{ type: 'line', x: t, y: am, lineWidth: 1, color: PAL[0] },
    { type: 'line', x: t, y: env, lineWidth: 1.6, color: PAL[1] }, { type: 'line', x: t, y: nenv, lineWidth: 1.6, color: PAL[1] }]);
  var fx = [], fy = [], st = { x: [], y: [] };
  for (var k = -8; k <= 8; k++) {
    var p = 10 * Math.log10(Math.pow(SDR.mathx.besselJ(k, 2.4), 2) + 1e-6);
    fx.push(k); fy.push(p); st.x.push(k, k, NaN); st.y.push(-60, p, NaN);
  }
  thumb('th-fm', { yLim: [-60, 0] }).setData([{ type: 'line', x: st.x, y: st.y, color: PAL[2], lineWidth: 1.5 }, { type: 'scatter', x: fx, y: fy, radius: 3, color: PAL[2] }]);
  var q = SDR.rng.createRng(7), qx = [], qy = [];
  for (i = 0; i < 1200; i++) { qx.push((q.uniform() < 0.5 ? -A : A) + 0.11 * q.randn()); qy.push((q.uniform() < 0.5 ? -A : A) + 0.11 * q.randn()); }
  thumb('th-qpsk', { equalAspect: true, xLim: [-1.4, 1.4], yLim: [-1.4, 1.4], height: 300 }).setData([{ type: 'scatter', x: qx, y: qy, radius: 1.5, alpha: 0.7, color: PAL[5] }]);
  var eb = [], aw = [], ry = [];
  for (var d = 0; d <= 30; d += 0.5) { eb.push(d); aw.push(SDR.theory.qpskAwgn(d)); ry.push(SDR.theory.qpskRayleigh(d)); }
  thumb('th-ber', { yScale: 'log', yLim: [1e-6, 0.5] }).setData([{ type: 'line', x: eb, y: aw, color: PAL[0], lineWidth: 2, label: 'theory AWGN' },
    { type: 'line', x: eb, y: ry, color: PAL[3], lineWidth: 2, label: 'theory Rayleigh' }]);




  // ---------- reveal + count-up ----------
  M.reveal(document.querySelectorAll('.collage .flip'));
  var counted = false, stats = document.querySelector('.stats');
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es, io) {
      if (!es[0].isIntersecting || counted) return;
      counted = true; io.disconnect();
      stats.querySelectorAll('[data-count]').forEach(function (s) { M.countUp(s, +s.dataset.count, { decimals: +s.dataset.dec }); });
    }, { threshold: 0.4 }).observe(stats);
  }

  if (SDR.shell) SDR.shell.tour([{ sel: '.collage', text: 'Five tools: start with AM or FM, then the QPSK link, then sweep BER curves. Hover or focus a card for its key result.' },
    { sel: '.site-footer', text: 'Press ? for keyboard shortcuts. The footer switches theme and motion (Full, Reduced or Off).' }]);
})();
