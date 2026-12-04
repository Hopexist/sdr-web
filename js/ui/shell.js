/**
 * @file SDR.shell — page shell shared by every page; load it FIRST in <body> (after motion.js / icons.js in <head>).
 *
 * - Global error banner: window.onerror / unhandledrejection show a dismissible banner and set
 *   <html data-error="…"> so CI can detect it.
 * - Theme: light / dark / system, stored in localStorage; sets <html data-theme> and fires 'sdr-themechange'.
 * - Keyboard shortcuts with a "?" overlay: Space (page action), R (reset), L (copy link), T (theme), Esc (close).
 * - First-visit tour: tour(steps) shows dismissible callouts once per page; with Motion Full it zooms into each control.
 * - Footer: version, links, tour, shortcuts, theme, Motion (Full / Reduced / Off), privacy note, "Clear saved data".
 *
 * Public API (SDR.shell): VERSION, REPO, action(name, fn, label), tour(steps), showTour(), showHelp(), showPrivacy(),
 * reducedMotion(), toggleTheme(), isDark(), storage (safe get/set), clearSavedData() → number of keys removed, showError(msg).
 */
(function () {
  'use strict';
  var SDR = (window.SDR = window.SDR || {});
  var VERSION = '1.1.0', REPO = 'https://github.com/Hopexist/sdr-web', PREFIX = 'sdr-web.';
  SDR.VERSION = VERSION;

  var storage = {
    get: function (k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { window.localStorage.setItem(k, v); } catch (e) { /* storage blocked: keep going */ } }
  };
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function icon(name) { return SDR.icons ? SDR.icons.svg(name) : document.createTextNode(''); }
  var M = function () { return SDR.motion; };

  // ---------- error banner ----------
  var banner = null;
  function showError(msg) {
    msg = String(msg || 'Unknown error').slice(0, 300);
    document.documentElement.setAttribute('data-error', msg);
    if (!document.body) return;
    if (!banner) {
      banner = el('div', 'error-banner');
      banner.setAttribute('role', 'alert');
      document.body.insertBefore(banner, document.body.firstChild);
    }
    banner.textContent = '';
    banner.appendChild(el('span', '', 'Something went wrong: ' + msg + ' — '));
    var reload = el('button', 'btn', 'Reload'); reload.type = 'button'; reload.addEventListener('click', function () { location.reload(); });
    var report = el('a', '', 'report it'); report.href = REPO + '/issues/new?title=' + encodeURIComponent('Error: ' + msg.slice(0, 80));
    var close = el('button', 'icon-btn'); close.type = 'button'; close.setAttribute('aria-label', 'Dismiss error'); close.appendChild(icon('close'));
    close.addEventListener('click', function () { banner.remove(); banner = null; });
    banner.appendChild(reload); banner.appendChild(document.createTextNode(' or ')); banner.appendChild(report); banner.appendChild(close);
  }
  window.addEventListener('error', function (e) {
    if (e.target && e.target !== window && (e.target.src || e.target.href)) return;   // resource load errors are not script errors
    showError(e.message || (e.error && e.error.message));
  }, true);
  window.addEventListener('unhandledrejection', function (e) { showError(e.reason && e.reason.message ? e.reason.message : e.reason); });

  // ---------- theme ----------
  var themeIcons = [];
  function applyTheme(t) {
    if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
    else document.documentElement.removeAttribute('data-theme');
    themeIcons.forEach(function (i) { i.set(effectiveDark()); });
    window.dispatchEvent(new Event('sdr-themechange'));
  }
  function effectiveDark() {
    var t = document.documentElement.getAttribute('data-theme');
    return t ? t === 'dark' : !(window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches);   // dark-first
  }
  function toggleTheme() { var t = effectiveDark() ? 'light' : 'dark'; storage.set(PREFIX + 'theme', t); applyTheme(t); }
  applyTheme(storage.get(PREFIX + 'theme'));

  function reducedMotion() { return M() ? !M().allows('move') : !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }

  // ---------- saved data ----------
  function clearSavedData() {
    var n = 0;
    try {
      var keys = [];
      for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf(PREFIX) === 0) keys.push(k); }
      keys.forEach(function (k) { localStorage.removeItem(k); }); n = keys.length;
      sessionStorage.removeItem(PREFIX + 'vt');
    } catch (e) { /* storage blocked: nothing stored */ }
    window.dispatchEvent(new Event('sdr-dataclear'));
    return n;
  }

  // ---------- actions, overlays, shortcuts ----------
  var actions = {};
  function action(name, fn, label) { actions[name] = { fn: fn, label: label }; }
  var SHORTCUTS = [['Space', 'space', 'Play / stop, or run / pause'], ['R', 'reset', 'Reset to defaults'], ['L', 'link', 'Copy link to this setup'],
    ['T', 'theme', 'Toggle light / dark theme'], ['?', 'help', 'Show this list'], ['Esc', 'esc', 'Close overlays']];
  var overlay = null, lastFocus = null;
  function closeOverlays() {
    if (overlay) { overlay.remove(); overlay = null; if (lastFocus && lastFocus.focus) lastFocus.focus(); }
    endTour();
  }
  function openOverlay(label, build) {
    closeOverlays();
    lastFocus = document.activeElement;
    overlay = el('div', 'overlay');
    overlay.setAttribute('role', 'dialog'); overlay.setAttribute('aria-modal', 'true'); overlay.setAttribute('aria-label', label);
    var box = el('div', 'overlay-box');
    box.appendChild(el('h2', '', label));
    build(box);
    var ok = el('button', 'btn primary', 'Close'); ok.type = 'button'; ok.addEventListener('click', closeOverlays);
    box.appendChild(ok); overlay.appendChild(box);
    overlay.addEventListener('click', function (e) { if (e.target === overlay) closeOverlays(); });
    overlay.addEventListener('keydown', function (e) {   // keep Tab inside the dialog
      if (e.key !== 'Tab') return;
      var f = box.querySelectorAll('button, a[href]'), first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { last.focus(); e.preventDefault(); }
      else if (!e.shiftKey && document.activeElement === last) { first.focus(); e.preventDefault(); }
    });
    document.body.appendChild(overlay);
    if (M()) { M().animate(overlay, [{ opacity: 0 }, { opacity: 1 }], { duration: M().DUR[2] }); M().popIn(box); }
    ok.focus();
  }
  function showHelp() {
    openOverlay('Keyboard shortcuts', function (box) {
      var tbl = el('table', 'data');
      SHORTCUTS.forEach(function (s) {
        var a = s[1] === 'space' || s[1] === 'reset' || s[1] === 'link' ? actions[s[1]] : true;
        if (!a) return;
        var tr = el('tr'), k = el('td'), kb = el('kbd', '', s[0]);
        k.appendChild(kb); tr.appendChild(k); tr.appendChild(el('td', '', a.label || s[2])); tbl.appendChild(tr);
      });
      box.appendChild(tbl);
    });
  }
  function showPrivacy() {
    openOverlay('Privacy', function (box) {
      ['Everything runs in your browser. This site sends no data anywhere: no server, no analytics, no cookies, no third-party scripts or fonts.',
        'Audio files you load are decoded on your device and never leave it.',
        'Your browser\'s local storage keeps only your settings (theme, motion, seen tours) and the BER runs you save. "Clear saved data" in the footer wipes all of it.'
      ].forEach(function (t) { box.appendChild(el('p', '', t)); });
    });
  }
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target, tag = t && t.tagName;
    if (e.key === 'Escape') { closeOverlays(); return; }
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return;   // typing, not shortcuts
    if (t && t.closest && t.closest('.book-pages')) return;   // arrow keys turn pages there
    var k = e.key;
    if (k === ' ' && tag !== 'BUTTON' && tag !== 'A' && actions.space) { e.preventDefault(); actions.space.fn(); }
    else if ((k === 'r' || k === 'R') && actions.reset) actions.reset.fn();
    else if ((k === 'l' || k === 'L') && actions.link) actions.link.fn();
    else if (k === 't' || k === 'T') toggleTheme();
    else if (k === '?') showHelp();
  });

  // ---------- tour (with a walkthrough zoom when motion is Full) ----------
  var tourSteps = [], tourBox = null, tourTarget = null, zoomAnim = null;
  function pageKey() { return PREFIX + 'tour.' + (location.pathname.split('/').pop() || 'index.html'); }
  function zoom(target, done) {
    var main = document.querySelector('main');
    if (!main || !M() || !M().allows('move')) { done(); return; }
    var from = zoomAnim ? getComputedStyle(main).transform : 'none';
    if (zoomAnim) zoomAnim.cancel();
    var to = 'none';
    if (target) {
      var r = target.getBoundingClientRect(), mr = main.getBoundingClientRect();
      var s = Math.max(1, Math.min(1.25, (innerWidth * 0.7) / r.width, (innerHeight * 0.55) / r.height));
      main.style.transformOrigin = (r.left + r.width / 2 - mr.left) + 'px ' + (r.top + r.height / 2 - mr.top) + 'px';
      to = 'scale(' + s.toFixed(3) + ')';
    }
    zoomAnim = main.animate([{ transform: from === 'none' ? 'scale(1)' : from }, { transform: to === 'none' ? 'scale(1)' : to }],
      { duration: 460, easing: M().EASE.inout, fill: 'forwards' });
    zoomAnim.onfinish = function () { if (!target) { zoomAnim.cancel(); zoomAnim = null; main.style.transformOrigin = ''; } done(); };
  }
  function endTour(remember) {
    if (tourTarget) tourTarget.classList.remove('tour-target');
    if (tourBox) tourBox.remove();
    if (tourTarget || tourBox) zoom(null, function () {});
    tourBox = null; tourTarget = null;
    if (remember) storage.set(pageKey(), 'done');
  }
  function placeBox(target, next) {
    if (!tourBox) return;
    var r = target.getBoundingClientRect(), bw = tourBox.offsetWidth, bh = tourBox.offsetHeight;
    var top = r.bottom + 10 + bh < innerHeight ? r.bottom + 10 : Math.max(8, r.top - bh - 10);
    tourBox.style.top = (top + scrollY) + 'px';
    tourBox.style.left = (Math.max(8, Math.min(innerWidth - bw - 8, r.left)) + scrollX) + 'px';
    if (M()) M().popIn(tourBox);
    next.focus();
  }
  function stepTour(i) {
    if (tourTarget) tourTarget.classList.remove('tour-target');
    if (tourBox) tourBox.remove();
    tourBox = null;
    var s = tourSteps[i];
    if (!s) { tourTarget = null; zoom(null, function () {}); storage.set(pageKey(), 'done'); return; }
    var target = document.querySelector(s.sel);
    if (!target) { stepTour(i + 1); return; }
    tourTarget = target;
    target.classList.add('tour-target');
    target.scrollIntoView({ block: 'center', behavior: 'auto' });
    tourBox = el('div', 'tour-box');
    tourBox.setAttribute('role', 'dialog'); tourBox.setAttribute('aria-label', 'Tour, step ' + (i + 1) + ' of ' + tourSteps.length);
    tourBox.appendChild(el('p', 'tour-step', 'Step ' + (i + 1) + ' / ' + tourSteps.length));
    tourBox.appendChild(el('p', '', s.text));
    var row = el('div', 'btn-row');
    var next = el('button', 'btn primary', i + 1 < tourSteps.length ? 'Next' : 'Done'); next.type = 'button';
    next.addEventListener('click', function () { stepTour(i + 1); });
    var skip = el('button', 'btn', 'Skip tour'); skip.type = 'button'; skip.addEventListener('click', function () { endTour(true); });
    row.appendChild(next); row.appendChild(skip); tourBox.appendChild(row);
    tourBox.style.visibility = 'hidden';
    document.body.appendChild(tourBox);
    zoom(target, function () { if (tourBox) { tourBox.style.visibility = ''; placeBox(target, next); } });
  }
  function tour(steps) {
    tourSteps = steps;
    if (!storage.get(pageKey()) && !navigator.webdriver) setTimeout(function () { stepTour(0); }, 600);   // first visit (not under automation)
    syncTourLinks();
  }
  function showTour() { if (tourSteps.length) stepTour(0); }

  // ---------- footer ----------
  var footerEl = null;
  function syncTourLinks() { if (footerEl) footerEl.querySelectorAll('[data-needs-tour]').forEach(function (x) { x.hidden = !tourSteps.length; }); }
  function linkBtn(label, fn, ic) {
    var x = el('button', 'link-btn'); x.type = 'button';
    if (ic) x.appendChild(ic);
    x.appendChild(document.createTextNode(label)); x.addEventListener('click', fn); return x;
  }
  function footer() {
    var f = footerEl = el('footer', 'site-footer');
    f.appendChild(el('span', 'ver', 'SDR-WEB v' + VERSION));
    [['Source', REPO], ['Self-tests', 'tests.html']].forEach(function (l) { var a = el('a', '', l[0]); a.href = l[1]; f.appendChild(a); });
    f.appendChild(linkBtn('Privacy', showPrivacy));
    var t = linkBtn('Show tour', showTour); t.dataset.needsTour = '1'; t.hidden = true; f.appendChild(t);
    f.appendChild(linkBtn('Shortcuts (?)', showHelp));
    f.appendChild(el('span', 'grow'));
    var ti = SDR.icons ? SDR.icons.morph('theme', effectiveDark()) : null;
    if (ti) themeIcons.push(ti);
    var tb = linkBtn('Theme (T)', toggleTheme, ti); tb.setAttribute('aria-label', 'Toggle light / dark theme (T)'); f.appendChild(tb);
    if (M()) {
      var lab = el('span', 'seg-label', 'Motion'); lab.id = 'motion-label';
      var seg = el('div', 'seg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-labelledby', 'motion-label');
      var btns = M().LEVELS.map(function (lv) {
        var b = el('button', '', lv.charAt(0).toUpperCase() + lv.slice(1)); b.type = 'button'; b.dataset.level = lv;
        b.addEventListener('click', function () { M().set(lv); });
        seg.appendChild(b); return b;
      });
      var sync = function () { btns.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.level === M().get())); }); };
      window.addEventListener('sdr-motionchange', sync); sync();
      f.appendChild(lab); f.appendChild(seg);
    }
    f.appendChild(linkBtn('Clear saved data', function () {
      var n = clearSavedData();
      if (M()) M().toast(n ? 'Cleared ' + n + ' saved item' + (n === 1 ? '' : 's') + ' from this browser.' : 'Nothing was saved in this browser.', 'ok');
    }, icon('trash')));
    document.body.appendChild(f);
    syncTourLinks();
  }
  if (document.body) footer(); else document.addEventListener('DOMContentLoaded', footer);

  SDR.shell = { VERSION: VERSION, REPO: REPO, action: action, tour: tour, showTour: showTour, showHelp: showHelp, showPrivacy: showPrivacy,
    reducedMotion: reducedMotion, toggleTheme: toggleTheme, isDark: effectiveDark, storage: storage, clearSavedData: clearSavedData, showError: showError };
})();
