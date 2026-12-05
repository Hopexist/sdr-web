/**
 * @file OFDM tab of the Digital link page (DOM): a tab bar under the title switches between the single-carrier
 * receiver and a minimal OFDM view (SDR.ofdm through SDR.qpsk.createLink): constellation after the one-tap equalizer,
 * per-subcarrier |Ĥ| vs the true |H|, readouts, and a "Quick BER check" run in time slices (SDR.ui.runChunked).
 */
(function () {
  'use strict';
  var ui = SDR.ui, PAL = SDR.plot.PALETTE;
  var panel = document.getElementById('controls'), plots = document.getElementById('plots'), explainer = plots.querySelector('.explainer');
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }

  // ---------- tabs ----------
  var bar = el('div', 'tabs'); bar.setAttribute('role', 'tablist');
  var tabs = [['sc', 'Single carrier'], ['ofdm', 'OFDM']].map(function (t) {
    var b = el('button', 'tab', t[1]); b.type = 'button'; b.setAttribute('role', 'tab'); b.dataset.tab = t[0];
    b.addEventListener('click', function () { setTab(t[0]); });
    bar.appendChild(b); return b;
  });
  document.querySelector('main h1').after(bar);
  var built = false;
  function setTab(name) {
    tabs.forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.tab === name)); });
    document.body.classList.toggle('ofdm-on', name === 'ofdm');
    if (name === 'ofdm' && !built) { built = true; run(); }
  }

  // ---------- controls ----------
  var box = el('div'); box.dataset.ofdm = '1'; panel.appendChild(box);
  var status = ui.statusBar(box);
  function changed() { if (!task) run(); }
  var c = {
    mod: ui.select({ label: 'Subcarrier modulation', value: 'qpsk', onChange: changed, options: [{ value: 'qpsk', label: 'QPSK' }, { value: '16qam', label: '16-QAM' }] }),
    ebn0: ui.slider({ key: 'oEb', label: 'Eb/N0', min: 0, max: 30, step: 0.5, unit: 'dB', value: 14, onChange: changed, title: 'Per information bit, including the cyclic prefix energy' }),
    cp: ui.slider({ key: 'oCp', label: 'Cyclic prefix', min: 0, max: 32, step: 1, unit: 'samples', value: 16, onChange: changed, title: 'Guard copied from the end of each symbol; it must cover the channel span' }),
    ch: ui.select({ label: 'Channel', value: 'severe', onChange: changed, title: 'Path delays in samples (one OFDM sample = one tap spacing)',
      options: [{ value: 'awgn', label: 'AWGN only' }, { value: '2ray', label: '2-ray (0, 0.5 at 1 sample)' }, { value: 'mild', label: '3-tap mild' },
        { value: 'severe', label: '3-tap severe (deep null)' }, { value: 'exp', label: 'Exponential PDP (rms 1 sample)' }] }),
    fade: ui.toggle({ label: 'Rayleigh fading on each tap', checked: false, onChange: changed, title: 'Independent Jakes fading per path, fd·Ts = 1e-4 per sample' }),
    timing: ui.select({ label: 'Timing', value: 'real', onChange: changed, options: [{ value: 'real', label: 'Real (training correlation, first path)' }, { value: 'ideal', label: 'Ideal (genie)' }] }),
    chest: ui.select({ label: 'Channel estimate', value: 'dft', onChange: changed, options: [{ value: 'dft', label: 'LS + DFT denoising (taps inside the CP)' }, { value: 'ls', label: 'Raw LS from the training symbol' },
      { value: 'ideal', label: 'Ideal CSI (genie: true H and phase)' }] }),
    chargeCp: ui.toggle({ label: 'Eb/N0 counts CP energy', checked: true, onChange: changed, title: 'On: the prefix’s energy is charged to each bit (the honest cost). Off: only the useful part counts, so ideal-CSI curves sit on single-carrier theory.' }),
    seed: ui.slider({ key: 'oSeed', label: 'Seed', min: 1, max: 999, step: 1, value: 1, onChange: changed })
  };
  var berBtn = ui.button({ label: 'Quick BER check', title: 'Frames until ≥ 100 errors or 10⁶ bits', onClick: toggleBer });
  var berOut = el('p', 'muted', '');
  box.appendChild(ui.group('OFDM (N = 64, 8 pilots, 55 data subcarriers)', [c.mod, c.ebn0, c.cp, c.chargeCp, c.ch, c.fade, c.timing, c.chest, c.seed]));
  var row = el('div', 'btn-row'); row.appendChild(berBtn.el); box.appendChild(ui.group('BER', [row, berOut]));

  function cfg() {
    var p = c.ch.get(), taps = p === 'awgn' ? null : SDR.channel.multipathPresets(p, { spacing: 1, rmsDelay: 1 });
    return { modulation: c.mod.get(), ebn0Db: c.ebn0.get(), nBits: 20000,
      channel: taps ? { multipath: { taps: taps, tapFading: c.fade.get() ? 1e-4 : 0 } } : {},
      ofdm: { N: 64, cp: c.cp.get(), timing: c.timing.get(), chest: c.chest.get(), chargeCp: c.chargeCp.get() } };
  }

  // ---------- plots ----------
  function card(title) {
    var k = el('div', 'card plot'); k.dataset.ofdm = '1';
    plots.insertBefore(k, explainer || null);
    var cv = el('canvas'); k.appendChild(cv);
    return { card: k, canvas: cv };
  }
  var rd = el('div', 'card'); rd.dataset.ofdm = '1'; plots.insertBefore(rd, explainer || null);
  var tbl = el('table', 'data'); rd.appendChild(el('h3', 'grid-title', 'OFDM link')); rd.appendChild(tbl);
  var expl = el('p', 'muted', ''); rd.appendChild(expl);
  var a = card(), b = card();
  var pCon = SDR.plot.createPlot(a.canvas, { title: 'Data subcarriers after the one-tap equalizer', xLabel: 'I', yLabel: 'Q', xLim: [-1.8, 1.8], yLim: [-1.8, 1.8], legend: false, height: 340, aspect: 1 });
  var pH = SDR.plot.createPlot(b.canvas, { title: 'Channel per subcarrier: estimate vs true', xLabel: 'subcarrier k', yLabel: '|H| (dB)', yUnit: 'dB', height: 340 });

  function db(re, im) { return 10 * Math.log10(re * re + im * im + 1e-30); }
  function run() {
    var s = cfg(), r = SDR.qpsk.runLink(s, SDR.rng.createRng(c.seed.get())), t = r.traces, C = SDR.mapping.constellation(s.modulation), i;
    var pts = { x: [], y: [] }, n = Math.min(4000, t.payload.re.length);
    for (i = 0; i < n; i++) { pts.x.push(t.payload.re[i]); pts.y.push(t.payload.im[i]); }
    pCon.setData([{ type: 'scatter', x: pts.x, y: pts.y, radius: 1.5, alpha: 0.7, color: PAL[2] }, { type: 'scatter', x: Array.from(C.re), y: Array.from(C.im), radius: 4.5, color: '#888888' }]);
    var ks = [], tr = [], es = [];
    for (i = 1; i < 64; i++) { ks.push(i); tr.push(db(t.hTrue.re[i], t.hTrue.im[i])); es.push(t.hEst ? db(t.hEst.re[i], t.hEst.im[i]) : NaN); }
    pH.setData([{ type: 'line', x: ks, y: tr, color: PAL[0], label: 'true |H|', dash: [5, 4], reveal: false },
      { type: 'scatter', x: ks, y: es, color: PAL[1], radius: 2.5, label: 'estimate |Ĥ|' }]);
    pH.setOptions({ annotations: r.ofdm.pilots.map(function (k) { return { type: 'vline', x: k }; }) });
    var rows = [['BER (errors / bits)', r.errors + ' / ' + r.bitsTx.length + ' = ' + (r.errors ? r.ber.toExponential(2) : '0')],
      ['EVM', isFinite(r.evmDb) ? r.evmDb.toFixed(1) + ' dB' : '–'], ['CP energy overhead', r.ofdm.cpLossDb.toFixed(2) + ' dB' + (r.ofdm.cpCharged ? ' (charged to Eb)' : ' (not charged to Eb)')],
      ['FFT window start (est / true)', r.frameStart + ' / ' + r.trueStart], ['OFDM symbols', String(r.ofdm.nSym)]];
    tbl.textContent = '';
    rows.forEach(function (x) { var tr2 = el('tr'); tr2.appendChild(el('th', '', x[0])); tr2.appendChild(el('td', 'num', x[1])); tbl.appendChild(tr2); });
    var span = s.channel.multipath ? Math.max.apply(null, s.channel.multipath.taps.map(function (q) { return q.delay; })) : 0;
    expl.textContent = s.ofdm.cp < span ? 'The cyclic prefix (' + s.ofdm.cp + ') is shorter than the channel span (' + span + ' samples): the previous symbol leaks into the FFT window, so even without noise the constellation smears.'
      : span ? 'CP ' + s.ofdm.cp + ' ≥ channel span ' + span + ': each subcarrier sees one complex gain. Errors cluster on the subcarriers where |H| dips; coding across subcarriers is what fixes that.'
        : 'Flat channel: every subcarrier sees the same gain; the loss against single-carrier theory is the CP energy plus channel-estimate noise.';
    status.set('Done', 'ok');
  }

  var task = null, ac = null;
  function toggleBer() {
    if (ac) return ac.abort();
    var s = cfg(), rng = SDR.rng.createRng(c.seed.get() + 1000), errs = 0, bits = 0;
    ac = new AbortController(); berOut.textContent = 'Running…';
    task = ui.runChunked(function* () {
      while (errs < 100 && bits < 1e6) {
        var link = SDR.qpsk.createLink(s, rng);
        while (!link.done) { link.step(16); yield Math.max(errs / 100, bits / 1e6); }
        var r = link.finish(); errs += r.errors; bits += r.bitsTx.length;
      }
      return { errors: errs, bits: bits };
    }, { signal: ac.signal }).then(function () {
      var ci = SDR.theory.wilsonInterval(errs, bits);
      berOut.textContent = 'BER ' + (bits ? (errs / bits).toExponential(2) : '–') + ' (' + errs + ' / ' + bits.toLocaleString() + ' bits), 95% interval [' + ci[0].toExponential(2) + ', ' + ci[1].toExponential(2) + ']';
      ac = null; task = null;
    });
  }

  setTab('sc');
  SDR.ofdmTab = { setTab: setTab, run: run };
})();
