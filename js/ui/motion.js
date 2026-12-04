/**
 * @file SDR.motion — the motion system (DOM). Load it in <head> on every page so the level is set before first paint.
 *
 * Levels: 'full' | 'reduced' | 'off', stored in localStorage ('sdr-web.motion'); the default is 'reduced' when the
 * system asks for reduced motion, else 'full'. Sets <html data-motion>, which the CSS uses to gate every effect:
 *   full    everything below;
 *   reduced opacity fades only (no movement, no ambient loops, no count-ups);
 *   off     nothing moves or fades.
 * Rules: animate only transform, opacity, filter (and clip-path in page transitions); every effect ends within ~800 ms
 * except ambient backgrounds; plot data values are never animated; text always ends as the exact final string.
 *
 * API: get(), set(level), allows('fade' | 'move' | 'ambient'), keyframes(frames) (filtered for the level),
 * animate(el, frames, opts) → Animation | null, busy() (a slider is being dragged or Live mode is running),
 * quiet(on) (Live mode), roll(el, text) (count-up readouts), countUp(el, to, opts), scramble(el, text, bad),
 * glitch(el), shake(el), burst(el | {x, y}), typewriter(el), kinetic(el), dotMatrix(canvas, text, opts),
 * loop(el, fn) (ambient rAF loop, paused offscreen / hidden / not allowed), reveal(els) (pop-in on scroll),
 * popIn(el), toast(msg, kind), book(details) (explainer as a page-turning book), EASE, DUR.
 * Page transitions use the View Transitions API (Chrome/Edge over http(s)) with a fade fallback.
 */
(function () {
  'use strict';
  var SDR = (window.SDR = window.SDR || {});
  var KEY = 'sdr-web.motion', LEVELS = ['full', 'reduced', 'off'];
  var root = document.documentElement;
  var EASE = { out: 'cubic-bezier(0.16, 1, 0.3, 1)', in: 'cubic-bezier(0.7, 0, 0.84, 0)', inout: 'cubic-bezier(0.65, 0, 0.35, 1)', spring: 'cubic-bezier(0.34, 1.56, 0.64, 1)' };
  var DUR = { 1: 120, 2: 200, 3: 320, 4: 500, 5: 700 };

  function store(k, v) {
    try { if (v === undefined) return window.localStorage.getItem(k); window.localStorage.setItem(k, v); } catch (e) { /* storage blocked */ }
    return null;
  }
  function systemReduced() { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
  var level = store(KEY);
  if (LEVELS.indexOf(level) < 0) level = systemReduced() ? 'reduced' : 'full';
  root.setAttribute('data-motion', level);

  function get() { return level; }
  function set(l) {
    if (LEVELS.indexOf(l) < 0) throw new Error('SDR.motion.set: level must be full, reduced or off');
    level = l; store(KEY, l); root.setAttribute('data-motion', l);
    window.dispatchEvent(new Event('sdr-motionchange'));
    return l;
  }
  function allows(kind) {
    if (level === 'off') return false;
    if (kind === 'fade') return true;
    return level === 'full';   // 'move', 'ambient'
  }
  // Keep only what the level allows: reduced → opacity only, off → nothing.
  function keyframes(frames) {
    if (level === 'off') return [];
    if (level === 'full') return frames;
    var out = frames.map(function (f) { var g = {}; if ('opacity' in f) g.opacity = f.opacity; if ('offset' in f) g.offset = f.offset; return g; });
    return out.some(function (f) { return 'opacity' in f; }) ? out : [];
  }
  function animate(el, frames, opts) {
    var k = keyframes(frames);
    if (!k.length || !el || !el.animate) return null;
    return el.animate(k, Object.assign({ duration: DUR[3], easing: EASE.out }, opts || {}));
  }

  // ---------- busy: never compete with dragging or Live mode ----------
  var dragging = false, quietN = 0, lastInput = 0;
  document.addEventListener('pointerdown', function (e) { if (e.target && e.target.type === 'range') dragging = true; }, true);
  ['pointerup', 'pointercancel'].forEach(function (t) { document.addEventListener(t, function () { dragging = false; }, true); });
  document.addEventListener('input', function (e) { if (e.target && e.target.type === 'range') lastInput = performance.now(); }, true);
  function busy() { return dragging || quietN > 0 || performance.now() - lastInput < 200; }
  function quiet(on) { quietN = Math.max(0, quietN + (on ? 1 : -1)); }

  // ---------- count-up readouts ----------
  var NUM = /[-+]?\d+(?:\.\d+)?(?:e[-+]?\d+)?/gi;
  function fmtLike(v, tpl) {
    var m = /^([-+]?)(\d+)(?:\.(\d+))?(e[-+]?\d+)?$/i.exec(tpl), dec = m && m[3] ? m[3].length : 0;
    if (m && m[4]) return v.toExponential(dec);
    var s = v.toFixed(dec);
    return (m && m[1] === '+' && v >= 0 ? '+' : '') + s;
  }
  function liveRegion(el) { return el.closest ? el.closest('[aria-live]') : null; }
  // roll(el, text): set el's text to `text`, rolling each number from its previous value when the shape matches.
  function roll(el, text, opts) {
    text = String(text);
    var old = el.textContent;
    if (el.__roll) { cancelAnimationFrame(el.__roll); el.__roll = 0; }
    var a = old.match(NUM) || [], b = text.match(NUM) || [];
    var same = old.replace(NUM, '#') === text.replace(NUM, '#') && a.length === b.length && a.length > 0 && old !== text;
    if (!same || !allows('move') || busy() || document.hidden) { el.textContent = text; return; }
    var from = a.map(Number), to = b.map(Number), parts = text.split(NUM), dur = (opts && opts.duration) || 260, t0 = performance.now();
    var lr = liveRegion(el); if (lr) lr.setAttribute('aria-busy', 'true');
    function frame(now) {
      var p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      if (p >= 1) { el.textContent = text; el.__roll = 0; if (lr) lr.removeAttribute('aria-busy'); return; }
      var s = parts[0];
      for (var i = 0; i < to.length; i++) {
        var f = from[i], t = to[i], v;
        if (/e/i.test(b[i]) && f > 0 && t > 0) v = Math.pow(10, Math.log10(f) + (Math.log10(t) - Math.log10(f)) * e);
        else v = f + (t - f) * e;
        s += fmtLike(v, b[i]) + parts[i + 1];
      }
      el.textContent = s;
      el.__roll = requestAnimationFrame(frame);
    }
    el.__roll = requestAnimationFrame(frame);
  }
  // countUp(el, to, { decimals, duration }): from 0 to `to` (exact final text).
  function countUp(el, to, o) {
    o = o || {};
    var dec = o.decimals || 0, final = to.toFixed(dec);
    el.textContent = (0).toFixed(dec);
    if (!allows('move')) { el.textContent = final; return; }
    roll(el, final, { duration: o.duration || 700 });
  }

  // ---------- text scramble (QPSK text mode) ----------
  var GLYPHS = '01#%&*+=<>/\\|[]{}?$@ABCDEFGHJKMNPQRSTUVWXYZ';
  // scramble(container, text, bad): render `text` as spans; characters resolve left to right; indices in `bad` stay red.
  function scramble(el, text, bad, done) {
    bad = bad || new Set();
    var chars = Array.isArray(text) ? text.slice() : Array.from(text), spans = [], quick = busy();
    el.textContent = '';
    chars.forEach(function (c, i) {
      var sp = document.createElement('span');
      sp.textContent = c;
      if (bad.has(i)) sp.className = 'bad';
      el.appendChild(sp); spans.push(sp);
    });
    function finish() {
      spans.forEach(function (sp, i) { sp.textContent = chars[i]; sp.classList.remove('scr'); });
      el.removeAttribute('aria-busy');
      if (!quick && el.querySelector('.bad')) glitch(el);
      if (done) done();
    }
    if (!allows('move') || quick || chars.length === 0) { finish(); return; }
    el.setAttribute('aria-busy', 'true');
    var dur = Math.min(750, 250 + chars.length * 6), t0 = performance.now(), rnd = 1;
    function frame(now) {
      var p = (now - t0) / dur;
      if (p >= 1) { finish(); return; }
      var edge = Math.floor(p * chars.length * 1.15);
      for (var i = 0; i < chars.length; i++) {
        if (i < edge || chars[i] === ' ' || chars[i] === '\n') { spans[i].textContent = chars[i]; spans[i].classList.remove('scr'); }
        else { rnd = (rnd * 16807) % 2147483647; spans[i].textContent = GLYPHS[rnd % GLYPHS.length]; spans[i].classList.add('scr'); }
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  // ---------- glitch / shake ----------
  function classFx(el, cls) {
    if (!el || !allows('move')) return;
    el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
    el.addEventListener('animationend', function h() { el.classList.remove(cls); el.removeEventListener('animationend', h); });
  }
  function glitch(el) { classFx(el, 'fx-glitch'); }
  function shake(el) { classFx(el, 'fx-shake'); }

  // ---------- burst: constellation points fly out from an element ----------
  function burst(target, o) {
    if (!allows('move')) return;
    o = o || {};
    var r = target.getBoundingClientRect ? target.getBoundingClientRect() : { left: target.x, top: target.y, width: 0, height: 0 };
    var cx = r.left + r.width / 2, cy = r.top + r.height / 2, dpr = window.devicePixelRatio || 1;
    var c = document.createElement('canvas');
    c.setAttribute('aria-hidden', 'true');
    c.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:80';
    c.width = innerWidth * dpr; c.height = innerHeight * dpr;
    document.body.appendChild(c);
    var ctx = c.getContext('2d'), cs = getComputedStyle(root);
    var colors = [cs.getPropertyValue('--accent'), cs.getPropertyValue('--ok'), cs.getPropertyValue('--warn'), cs.getPropertyValue('--fg')].map(function (s) { return s.trim(); });
    var P = [], n = o.count || 64, seed = 7;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    for (var i = 0; i < n; i++) {
      var q = i % 4, ang = Math.PI / 4 + q * Math.PI / 2 + (rnd() - 0.5) * 0.9, sp = 3 + rnd() * 5;   // four QPSK directions
      P.push({ x: cx, y: cy, vx: Math.cos(ang) * sp, vy: -Math.sin(ang) * sp, c: colors[q], r: 1.5 + rnd() * 2 });
    }
    var t0 = performance.now(), D = 780;
    function frame(now) {
      var p = (now - t0) / D;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, innerWidth, innerHeight);
      if (p >= 1) { c.remove(); return; }
      ctx.globalAlpha = 1 - p * p;
      P.forEach(function (d) {
        d.x += d.vx; d.y += d.vy; d.vy += 0.18; d.vx *= 0.97;
        ctx.fillStyle = d.c; ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, 6.283); ctx.fill();
      });
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  // ---------- typewriter / kinetic type ----------
  function typewriter(el) {
    var text = el.textContent;
    if (!allows('move')) return;
    el.setAttribute('aria-label', text);
    el.textContent = '';
    var ghost = document.createElement('span'), live = document.createElement('span');
    ghost.className = 'tw-ghost'; live.className = 'tw-live';
    ghost.textContent = text; ghost.setAttribute('aria-hidden', 'true'); live.setAttribute('aria-hidden', 'true');
    el.appendChild(ghost); el.appendChild(live);
    var t0 = performance.now(), dur = Math.min(800, text.length * 9);
    function frame(now) {
      var p = Math.min(1, (now - t0) / dur);
      live.textContent = text.slice(0, Math.round(p * text.length));
      if (p < 1) requestAnimationFrame(frame); else live.classList.add('done');
    }
    requestAnimationFrame(frame);
  }
  // kinetic(el): letters ride in on a carrier wave (each letter lifts on a sine with a per-letter phase).
  function kinetic(el) {
    var text = el.textContent;
    el.setAttribute('aria-label', text);
    el.textContent = '';
    var spans = [];
    text.split(' ').forEach(function (w, wi) {   // words stay unbroken; lines wrap between them
      if (wi) el.appendChild(document.createTextNode(' '));
      var word = document.createElement('span'); word.className = 'word'; word.setAttribute('aria-hidden', 'true');
      Array.from(w).forEach(function (ch) { var s = document.createElement('span'); s.className = 'ch'; s.textContent = ch; word.appendChild(s); spans.push(s); });
      el.appendChild(word);
    });
    if (!allows('fade')) return;
    if (!allows('move')) { animate(el, [{ opacity: 0 }, { opacity: 1 }], { duration: DUR[4] }); return; }
    spans.forEach(function (s, i) {
      var ph = i * 0.55, frames = [];
      for (var k = 0; k <= 8; k++) {
        var t = k / 8, env = Math.pow(1 - t, 2);   // the wave dies out as the letter settles
        frames.push({ offset: t, opacity: Math.min(1, t * 3), transform: 'translateY(' + (-10 * env * Math.sin(ph + t * 9)).toFixed(2) + 'px)' });
      }
      s.animate(frames, { duration: 640, delay: Math.min(i * 14, 160), easing: 'linear', fill: 'backwards' });
    });
  }

  // ---------- dot-matrix display ----------
  // A 5 × 7 LED font (rows top to bottom, 5 bits each), as on character LCD/LED modules.
  var FONT5x7 = {
    A: '01110 10001 10001 11111 10001 10001 10001', B: '11110 10001 10001 11110 10001 10001 11110', C: '01110 10001 10000 10000 10000 10001 01110',
    D: '11100 10010 10001 10001 10001 10010 11100', E: '11111 10000 10000 11110 10000 10000 11111', F: '11111 10000 10000 11110 10000 10000 10000',
    G: '01110 10001 10000 10111 10001 10001 01111', H: '10001 10001 10001 11111 10001 10001 10001', I: '01110 00100 00100 00100 00100 00100 01110',
    J: '00111 00010 00010 00010 00010 10010 01100', K: '10001 10010 10100 11000 10100 10010 10001', L: '10000 10000 10000 10000 10000 10000 11111',
    M: '10001 11011 10101 10101 10001 10001 10001', N: '10001 10001 11001 10101 10011 10001 10001', O: '01110 10001 10001 10001 10001 10001 01110',
    P: '11110 10001 10001 11110 10000 10000 10000', Q: '01110 10001 10001 10001 10101 10010 01101', R: '11110 10001 10001 11110 10100 10010 10001',
    S: '01111 10000 10000 01110 00001 00001 11110', T: '11111 00100 00100 00100 00100 00100 00100', U: '10001 10001 10001 10001 10001 10001 01110',
    V: '10001 10001 10001 10001 10001 01010 00100', W: '10001 10001 10001 10101 10101 10101 01010', X: '10001 10001 01010 00100 01010 10001 10001',
    Y: '10001 10001 10001 01010 00100 00100 00100', Z: '11111 00001 00010 00100 01000 10000 11111',
    0: '01110 10001 10011 10101 11001 10001 01110', 1: '00100 01100 00100 00100 00100 00100 01110', 2: '01110 10001 00001 00010 00100 01000 11111',
    3: '11111 00010 00100 00010 00001 10001 01110', 4: '00010 00110 01010 10010 11111 00010 00010', 5: '11111 10000 11110 00001 00001 10001 01110',
    6: '00110 01000 10000 11110 10001 10001 01110', 7: '11111 00001 00010 00100 01000 01000 01000', 8: '01110 10001 10001 01110 10001 10001 01110',
    9: '01110 10001 10001 01111 00001 00010 01100', '-': '00000 00000 00000 11111 00000 00000 00000', '·': '00000 00000 00000 00100 00000 00000 00000',
    ' ': '00000 00000 00000 00000 00000 00000 00000'
  };
  // dotMatrix(canvas, text, { color, off }) → { draw(), play() }: text (A–Z, 0–9, - · space, newline) as round LEDs.
  function dotMatrix(canvas, text, o) {
    o = o || {};
    var lines = String(text).toUpperCase().split(String.fromCharCode(10));
    function sample() {
      var cols = 0, R = lines.length * 9 - 0, on;
      lines.forEach(function (l) { cols = Math.max(cols, l.length * 6 + 1); });
      on = new Array(cols * R).fill(0);
      lines.forEach(function (l, li) {
        Array.from(l).forEach(function (ch, ci) {
          var rows = (FONT5x7[ch] || FONT5x7[' ']).split(' ');
          rows.forEach(function (bits, y) { for (var x = 0; x < 5; x++) if (bits[x] === '1') on[(li * 9 + 1 + y) * cols + 1 + ci * 6 + x] = 1; });
        });
      });
      return { cols: cols, rows: R, on: on };
    }
    var grid = null, start = 0, raf = 0;
    function draw(progress) {
      if (!grid) grid = sample();
      var dpr = window.devicePixelRatio || 1, W = canvas.clientWidth || 600, pitch = W / grid.cols, H = pitch * grid.rows;
      canvas.style.height = H + 'px';
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      var ctx = canvas.getContext('2d'), cs = getComputedStyle(root);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var onC = o.color || cs.getPropertyValue('--accent').trim(), offC = cs.getPropertyValue('--line').trim();
      var p = progress === undefined ? 1 : progress, r = pitch * 0.36;
      for (var y = 0; y < grid.rows; y++) {
        for (var x = 0; x < grid.cols; x++) {
          var lit = grid.on[y * grid.cols + x];
          // the reveal sweeps left to right; dots near the sweep front flicker
          var front = p * (grid.cols + 6) - x, show = lit && front > 0 && (front > 3 || ((x * 7 + y * 13 + Math.floor(p * 40)) % 3 !== 0));
          ctx.fillStyle = show ? onC : offC;
          ctx.globalAlpha = show ? 1 : (o.off === false ? 0 : 0.3);
          ctx.beginPath(); ctx.arc(x * pitch + pitch / 2, y * pitch + pitch / 2, r, 0, 6.283); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }
    function play() {
      if (!allows('move')) { draw(1); if (allows('fade')) animate(canvas, [{ opacity: 0 }, { opacity: 1 }], { duration: DUR[4] }); return; }
      start = performance.now();
      function frame(now) { var p = Math.min(1, (now - start) / 720); draw(p); if (p < 1) raf = requestAnimationFrame(frame); }
      raf = requestAnimationFrame(frame);
    }
    var api = { draw: function () { cancelAnimationFrame(raf); draw(1); }, play: play };
    window.addEventListener('resize', function () { api.draw(); });
    window.addEventListener('sdr-themechange', function () { api.draw(); });
    return api;
  }

  // ---------- ambient loops: only while visible, the tab is shown and the level allows it ----------
  function loop(el, fn, kind) {
    var visible = true, raf = 0, last = 0, stopped = false;
    function want() { return !stopped && visible && !document.hidden && allows(kind || 'ambient'); }
    function frame(now) {
      raf = 0; if (!want()) return;
      if (!busy()) fn(now, last ? Math.min(64, now - last) : 16);   // ambient effects yield to slider drags and Live mode
      last = now; raf = requestAnimationFrame(frame);
    }
    function kick() { if (want() && !raf) { last = 0; raf = requestAnimationFrame(frame); } }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) { visible = es[0].isIntersecting; kick(); }).observe(el);
    }
    document.addEventListener('visibilitychange', kick);
    window.addEventListener('sdr-motionchange', kick);
    kick();
    return { stop: function () { stopped = true; }, running: function () { return !!raf; } };
  }

  // ---------- pop-in ----------
  function popIn(el) { if (!el || level === 'off') return; el.classList.remove('fx-pop'); void el.offsetWidth; el.classList.add('fx-pop'); }
  function reveal(els) {
    els = Array.from(els);
    if (level === 'off' || !('IntersectionObserver' in window)) return;
    els.forEach(function (e) { e.classList.add('pre-pop'); });
    var batch = 0, io = new IntersectionObserver(function (es) {
      es.forEach(function (en) {
        if (!en.isIntersecting) return;
        var e = en.target; io.unobserve(e);
        e.style.animationDelay = Math.min(batch++ * 70, 280) + 'ms';
        e.classList.remove('pre-pop'); e.classList.add('fx-pop');
        setTimeout(function () { batch = Math.max(0, batch - 1); }, 300);
      });
    }, { threshold: 0.15 });
    els.forEach(function (e) { io.observe(e); });
  }

  // ---------- toasts ----------
  var toastBox = null;
  function toast(msg, kind) {
    if (!document.body) return;
    if (!toastBox) { toastBox = document.createElement('div'); toastBox.className = 'toasts'; toastBox.setAttribute('role', 'status'); toastBox.setAttribute('aria-live', 'polite'); document.body.appendChild(toastBox); }
    var t = document.createElement('div');
    t.className = 'toast' + (kind ? ' ' + kind : ''); t.textContent = msg;
    toastBox.appendChild(t); popIn(t);
    setTimeout(function () {
      var a = animate(t, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(6px)' }], { duration: DUR[2], easing: EASE.in, fill: 'forwards' });
      if (a) a.onfinish = function () { t.remove(); }; else t.remove();
    }, 2400);
  }

  // ---------- explainer book ----------
  function icon(name) { return SDR.icons ? SDR.icons.svg(name) : document.createTextNode(''); }
  function book(details) {
    var pagesP = Array.from(details.querySelectorAll(':scope > p'));
    var summary = details.querySelector('summary');
    if (summary && SDR.icons && !summary.querySelector('.chev')) summary.insertBefore(SDR.icons.svg('chevron', 'chev'), summary.firstChild);
    if (pagesP.length < 2) return null;
    var wrap = document.createElement('div'); wrap.className = 'book';
    var pages = document.createElement('div'); pages.className = 'book-pages'; pages.tabIndex = 0;
    pages.setAttribute('role', 'group'); pages.setAttribute('aria-roledescription', 'book');
    var leaves = pagesP.map(function (p) { var d = document.createElement('div'); d.className = 'book-page'; d.appendChild(p); pages.appendChild(d); return d; });
    var nav = document.createElement('div'); nav.className = 'book-nav';
    function btn(cls, ic, label, fn) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'btn ' + cls; b.setAttribute('aria-label', label); b.title = label;
      b.appendChild(icon(ic)); b.addEventListener('click', fn); return b;
    }
    var prev = btn('turn', 'left', 'Previous page', function () { go(cur - 1); });
    var next = btn('turn', 'right', 'Next page', function () { go(cur + 1); });
    var no = document.createElement('span'); no.className = 'pageno turn'; no.setAttribute('aria-live', 'polite');
    var spacer = document.createElement('span'); spacer.className = 'spacer';
    var all = btn('', 'expand', 'Expand all pages', function () { setExpanded(!wrap.classList.contains('expanded')); });
    var allText = document.createElement('span'); allText.textContent = 'Expand all'; all.appendChild(allText);
    nav.appendChild(prev); nav.appendChild(no); nav.appendChild(next); nav.appendChild(spacer); nav.appendChild(all);
    wrap.appendChild(pages); wrap.appendChild(nav);
    details.appendChild(wrap);
    var cur = 0;
    function setExpanded(x) {
      wrap.classList.toggle('expanded', x); all.setAttribute('aria-pressed', String(x));
      allText.textContent = x ? 'Show as book' : 'Expand all';
      all.setAttribute('aria-label', x ? 'Show one page at a time' : 'Expand all pages');
      render();
    }
    function render() {
      leaves.forEach(function (l, i) { l.classList.toggle('current', i === cur); });
      no.textContent = (cur + 1) + ' / ' + leaves.length;
      prev.disabled = cur === 0; next.disabled = cur === leaves.length - 1;
      pages.setAttribute('aria-label', wrap.classList.contains('expanded') ? 'Explainer, all pages' : 'Explainer, page ' + (cur + 1) + ' of ' + leaves.length);
    }
    function go(i) {
      if (i < 0 || i >= leaves.length || i === cur) return;
      var fwd = i > cur; cur = i; render();
      animate(leaves[cur], [
        { opacity: 0.2, transform: 'rotateY(' + (fwd ? 70 : -70) + 'deg)', transformOrigin: fwd ? 'left center' : 'right center' },
        { opacity: 1, transform: 'rotateY(0deg)', transformOrigin: fwd ? 'left center' : 'right center' }], { duration: 420, easing: EASE.out });
    }
    pages.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { go(cur + 1); e.preventDefault(); } else if (e.key === 'ArrowLeft') { go(cur - 1); e.preventDefault(); }
    });
    var sx = null;
    pages.addEventListener('pointerdown', function (e) { sx = e.clientX; });
    pages.addEventListener('pointerup', function (e) { if (sx === null) return; var dx = e.clientX - sx; sx = null; if (Math.abs(dx) > 40) go(cur + (dx < 0 ? 1 : -1)); });
    window.addEventListener('beforeprint', function () { setExpanded(true); });
    setExpanded(false);
    return { go: go, expand: setExpanded };
  }

  // ---------- page-to-page transitions ----------
  var PAGE = (location.pathname.split('/').pop() || 'index.html').replace(/\.html$/, '') || 'index';
  var crossDoc = /^https?:$/.test(location.protocol) && 'CSSViewTransitionRule' in window && 'onpagereveal' in window;
  function vtType(from, to, zoom) {
    if (zoom) return 'zoom';
    if (from === 'ber' || to === 'ber') return 'rift';
    if (from === 'fm' || to === 'fm') return 'liquid';
    if (from === 'qpsk' || to === 'qpsk') return 'shape';
    return 'mask';
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target || a.hasAttribute('download')) return;
    var url = new URL(a.href, location.href);
    if (url.origin !== location.origin || !/\.html$|\/$/.test(url.pathname) || (url.pathname === location.pathname && url.hash)) return;
    var to = (url.pathname.split('/').pop() || 'index.html').replace(/\.html$/, '') || 'index';
    var rec = { from: PAGE, to: to, x: (100 * e.clientX / innerWidth).toFixed(1) + '%', y: (100 * e.clientY / innerHeight).toFixed(1) + '%', zoom: !!a.closest('.flip'), t: Date.now() };
    try { sessionStorage.setItem('sdr-web.vt', JSON.stringify(rec)); } catch (err) { /* ignore */ }
    if (!crossDoc && level !== 'off') {   // fallback: fade the page out, then go
      e.preventDefault();
      root.classList.add('vt-leaving');
      setTimeout(function () { location.href = a.href; }, 140);
    }
  });
  window.addEventListener('pageshow', function () { root.classList.remove('vt-leaving'); });
  if (crossDoc) {
    window.addEventListener('pagereveal', function (e) {
      if (!e.viewTransition) return;
      if (level === 'off') { e.viewTransition.skipTransition(); return; }
      var rec = null;
      try { rec = JSON.parse(sessionStorage.getItem('sdr-web.vt') || 'null'); } catch (err) { rec = null; }
      if (!rec || Date.now() - rec.t > 5000 || rec.to !== PAGE) rec = { from: '', to: PAGE, x: '50%', y: '0%', zoom: false };
      root.setAttribute('data-vt', vtType(rec.from, PAGE, rec.zoom));
      root.style.setProperty('--vt-x', rec.x); root.style.setProperty('--vt-y', rec.y);
      e.viewTransition.finished.then(function () { root.removeAttribute('data-vt'); });
    });
  } else {
    root.classList.add('vt-fallback');
  }

  SDR.motion = {
    LEVELS: LEVELS, EASE: EASE, DUR: DUR, get: get, set: set, allows: allows, keyframes: keyframes, animate: animate,
    busy: busy, quiet: quiet, roll: roll, countUp: countUp, scramble: scramble, glitch: glitch, shake: shake, burst: burst,
    typewriter: typewriter, kinetic: kinetic, dotMatrix: dotMatrix, loop: loop, reveal: reveal, popIn: popIn, toast: toast,
    book: book, vtType: vtType, crossDocument: crossDoc
  };
})();
