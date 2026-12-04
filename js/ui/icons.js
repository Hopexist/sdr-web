/**
 * @file SDR.icons — one drawn SVG icon set (24 × 24, 1.75 px stroke, currentColor) replacing Unicode/emoji glyphs (DOM).
 * svg(name, extraClass) → SVGElement (aria-hidden; label the button, not the icon).
 * morph(kind, on) → SVGElement with .set(on): state icons whose shape morphs between two states:
 *   'playstop' (play ↔ stop, path morph), 'theme' (sun ↔ moon), 'lock' (unlocked ↔ locked), 'chevron' (rotates via CSS).
 * Motion follows SDR.motion: CSS transitions are switched off by html[data-motion="off"].
 */
(function () {
  'use strict';
  var SDR = (window.SDR = window.SDR || {});
  var NS = 'http://www.w3.org/2000/svg';
  var P = {
    play: '<path d="M7 4.5 19 12 19 12 7 19.5Z" fill="currentColor" stroke="none"/>',
    stop: '<path d="M6.5 6.5H17.5V17.5H6.5Z" fill="currentColor" stroke="none"/>',
    chart: '<path d="M4 4v16h16"/><path d="M7 7c3 0 4 3 6 6s3 4 6 4"/><circle cx="9" cy="8.5" r="1" fill="currentColor"/><circle cx="14" cy="14" r="1" fill="currentColor"/>',
    reset: '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4.5h4.5"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    up: '<path d="m6 15 6-6 6 6"/>', down: '<path d="m6 9 6 6 6-6"/>',
    chevron: '<path d="m9 6 6 6-6 6"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    left: '<path d="m15 6-6 6 6 6"/>', right: '<path d="m9 6 6 6-6 6"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/>',
    expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    am: '<path d="M2 12c1.5-6 3-6 4.5 0s3 6 4.5 0 3-6 4.5 0 3 6 4.5 0"/>',
    fm: '<path d="M2 12c1-5 2-5 3 0s1.4 5 2.2 0 1-5 1.8 0 1 5 1.8 0 1.4-5 2.2 0 2 5 3 0 2-5 3 0"/>',
    qpsk: '<circle cx="7" cy="7" r="1.6" fill="currentColor"/><circle cx="17" cy="7" r="1.6" fill="currentColor"/><circle cx="7" cy="17" r="1.6" fill="currentColor"/><circle cx="17" cy="17" r="1.6" fill="currentColor"/><path d="M12 3v18M3 12h18" opacity=".45"/>',
    ber: '<path d="M4 4v16h16"/><path d="M7 6c2 4 5 8 12 11"/>',
    tests: '<path d="m5 12 4 4 10-10"/>',
    dice: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1.2" fill="currentColor"/><circle cx="15" cy="15" r="1.2" fill="currentColor"/><circle cx="15" cy="9" r="1.2" fill="currentColor"/><circle cx="9" cy="15" r="1.2" fill="currentColor"/>'
  };

  function make(inner, cls) {
    var s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false');
    s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '1.75');
    s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round');
    s.setAttribute('class', 'icon' + (cls ? ' ' + cls : ''));
    s.innerHTML = inner;
    return s;
  }
  function svg(name, cls) { return make(P[name] || '', cls); }

  // State icons. Each returns an svg with .set(on); the CSS for the morph lives below (injected once).
  var MORPH = {
    playstop: '<path class="ps" fill="currentColor" stroke="none"/>',
    theme: '<mask id="__ID__"><rect width="24" height="24" fill="#fff"/><circle class="bite" cx="24" cy="2" r="7" fill="#000"/></mask>' +
      '<circle class="core" cx="12" cy="12" r="4.5" fill="currentColor" stroke="none" mask="url(#__ID__)"/>' +
      '<g class="rays"><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></g>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path class="shackle" d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    chevron: P.chevron
  };
  var uid = 0;
  function morph(kind, on) {
    var s = make(MORPH[kind].replace(/__ID__/g, 'm' + (++uid)), 'morph morph-' + kind);
    s.set = function (v) { s.classList.toggle('on', !!v); return s; };
    return s.set(on);
  }

  var css = '.morph-playstop .ps{d:path("M7 4.5L19 12L19 12L7 19.5Z");transition:d var(--dur-3) var(--ease-out)}' +
    '.morph-playstop.on .ps{d:path("M6.5 6.5L17.5 6.5L17.5 17.5L6.5 17.5Z")}' +
    '.morph-theme .core{transition:r var(--dur-4) var(--ease-spring)}.morph-theme .bite{transition:cx var(--dur-4) var(--ease-out),cy var(--dur-4) var(--ease-out)}' +
    '.morph-theme .rays{transform-origin:12px 12px;transition:transform var(--dur-4) var(--ease-spring),opacity var(--dur-3)}' +
    '.morph-theme.on .core{r:8px}.morph-theme.on .bite{cx:17px;cy:7px}.morph-theme.on .rays{transform:scale(.4) rotate(45deg);opacity:0}' +
    '.morph-lock .shackle{transform-origin:16px 11px;transition:transform var(--dur-3) var(--ease-spring)}' +
    '.morph-lock:not(.on) .shackle{transform:translateY(-2px) rotate(28deg)}' +
    '.morph-chevron{transition:transform var(--dur-2) var(--ease-out)}.morph-chevron.on{transform:rotate(90deg)}';
  function inject() { var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st); }
  if (document.head) inject(); else document.addEventListener('DOMContentLoaded', inject);

  SDR.icons = { svg: svg, morph: morph, names: Object.keys(P) };
})();
