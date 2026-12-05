/**
 * @file SDR.ofdm — an OFDM link (pure), same streaming shape as SDR.qpsk.createLink:
 * createLink(cfg, rng) → { step(nOfdmSymbols) → { done, progress, errors, bits }, finish() → result, done }.
 * cfg.ofdm: { N (FFT size, 64), cp (cyclic prefix, samples), timing: 'real' | 'ideal' }; cfg.modulation 'qpsk' |
 * '16qam' (any SDR.mapping name works) per data subcarrier; cfg.channel.multipath / .fading reuse SDR.channel at one
 * sample per OFDM sample (delays in samples); cfg.ebn0Db, cfg.noise, cfg.nBits.
 * Frame: guard zeros · training symbol (known QPSK on every used subcarrier) · data symbols · guard zeros.
 * Subcarriers: DC (k = 0) unused, pilots at k = 4, 12, …, 60 (8 of them, known QPSK), the other 55 carry data.
 * Unitary FFT/IFFT (scaled by 1/√N), so a subcarrier symbol with Es = 1 sees the per-sample noise variance σ².
 * Eb/N0 charges the cyclic prefix by default (o.chargeCp): σ² = ((N + cp)/N)/(k·Eb/N0), so with ideal CSI in AWGN the
 * BER is the single-carrier theory at Eb/N0 − 10·log10(1 + cp/N); with chargeCp false it is the theory itself. (Pilots and the training symbol are overhead in time, not charged, like the
 * single-carrier preamble.)
 * Receiver: timing by cross-correlation with the training symbol (real: first path ≥ 0.3 × the peak, so the FFT window
 * starts at the earliest echo; ideal: the true start), FFT, LS channel estimate Ĥ[k] = Y[k]/X[k] from the training
 * symbol (o.chest 'dft', the default, then denoises it by keeping only the taps inside the CP; 'ls' uses it raw;
 * 'ideal' uses the true H: a genie for measuring the estimation loss), per-symbol common phase from the pilots, one-tap equalizer Z[k] = Y[k]·e^{−jφ}/Ĥ[k], hard decisions.
 * With CP ≥ channel length − 1 there is no ISI; a shorter CP leaves the previous symbol's echo in the window.
 */
(function () {
  'use strict';
  var SDR = (window.SDR = window.SDR || {});
  var A = Math.SQRT1_2, GUARD = 32;

  function layout(N) {
    var pilots = [], data = [], used = [];
    for (var k = 1; k < N; k++) { used.push(k); if (k % 8 === 4) pilots.push(k); else data.push(k); }
    return { pilots: pilots, data: data, used: used };
  }
  // Unitary IFFT of a spectrum (re/im arrays of length N) → time samples.
  function ifftU(re, im) {
    var N = re.length, r = Float64Array.from(re), i = Float64Array.from(im), s = Math.sqrt(N);
    SDR.fft.ifft(r, i);
    for (var n = 0; n < N; n++) { r[n] *= s; i[n] *= s; }   // SDR.fft.ifft divides by N; × √N makes it unitary
    return { re: r, im: i };
  }
  function fftU(re, im) {
    var N = re.length, r = Float64Array.from(re), i = Float64Array.from(im), s = 1 / Math.sqrt(N);
    SDR.fft.fft(r, i);
    for (var n = 0; n < N; n++) { r[n] *= s; i[n] *= s; }
    return { re: r, im: i };
  }
  function withCp(x, cp) {
    var N = x.re.length, re = new Float64Array(N + cp), im = new Float64Array(N + cp);
    re.set(x.re.subarray(N - cp), 0); im.set(x.im.subarray(N - cp), 0); re.set(x.re, cp); im.set(x.im, cp);
    return { re: re, im: im };
  }

  function createLink(cfgIn, rng) {
    var cfg = SDR.qpsk.withDefaults(Object.assign({}, cfgIn, { ofdm: null })), o = Object.assign({ N: 64, cp: 16, timing: 'real', chest: 'dft', chargeCp: true }, cfgIn.ofdm);
    var N = o.N, CP = Math.max(0, Math.round(o.cp)), L = layout(N), C = SDR.mapping.constellation(cfg.modulation || 'qpsk'), k = C.k, ch = cfg.channel;
    var perSym = L.data.length * k, nSym = Math.max(1, Math.ceil(Math.max(1, cfg.nBits) / perSym));
    var bits = rng.randomBits(nSym * perSym);
    // Training: known QPSK on every used subcarrier (from the rng after the data, like the single-carrier lead-in).
    var tb = rng.randomBits(2 * N), Xt = { re: new Float64Array(N), im: new Float64Array(N) };
    L.used.forEach(function (sc) { Xt.re[sc] = tb[2 * sc] ? -A : A; Xt.im[sc] = tb[2 * sc + 1] ? -A : A; });
    var tTime = ifftU(Xt.re, Xt.im);
    function pilotAt(i) { return { re: A, im: i % 2 ? -A : A }; }   // known pilot pattern

    // ---- channel (reused stages, one sample per OFDM sample) ----
    var list = [];
    if (ch.multipath) list.push({ type: 'multipath', taps: ch.multipath.taps, tapFading: ch.multipath.tapFading || 0, sps: 1 });
    if (ch.fading && ch.fading.mode !== 'block') list.push(Object.assign({ type: 'fading', sps: 1 }, ch.fading));
    var chain = SDR.channel.createChain(list, { rng: rng }), mp = chain.stages.multipath, M = mp ? mp.bulkDelay : 0;
    var hBlock = ch.fading && ch.fading.mode === 'block' ? rng.randnComplex(1, 1) : null;   // one CN(0,1) gain per frame
    // o.chargeCp (default true): Eb includes the CP's share of the symbol energy, the honest cost of the prefix.
    // Off, Eb counts only the useful part, so an ideal-CSI curve lands on single-carrier theory.
    var cpOverheadDb = 10 * Math.log10((N + CP) / N), sigma2 = (o.chargeCp !== false ? (N + CP) / N : 1) / (k * Math.pow(10, cfg.ebn0Db / 10));

    // ---- transmitter: one OFDM symbol (with CP) at a time ----
    var txSym = -1;                                 // −1 = training, then data 0…nSym−1
    function txSymbol(s) {
      if (s < 0) return withCp(tTime, CP);
      var X = { re: new Float64Array(N), im: new Float64Array(N) }, b = s * perSym;
      L.pilots.forEach(function (sc, i) { var p = pilotAt(i); X.re[sc] = p.re; X.im[sc] = p.im; });
      var sb = new Uint8Array(k);
      L.data.forEach(function (sc, j) {
        for (var q = 0; q < k; q++) sb[q] = bits[b + j * k + q];
        var v = 0; for (q = 0; q < k; q++) v = (v << 1) | sb[q];
        X.re[sc] = C.re[v]; X.im[sc] = C.im[v];
      });
      return withCp(ifftU(X.re, X.im), CP);
    }
    function channel(x) {
      var y = chain.process(x);
      if (hBlock) { var hr = hBlock.re[0], hi = hBlock.im[0]; for (var n = 0; n < y.re.length; n++) { var a = y.re[n], c = y.im[n]; y.re[n] = a * hr - c * hi; y.im[n] = a * hi + c * hr; } }
      if (cfg.noise) { var w = rng.randnComplex(y.re.length, sigma2); for (n = 0; n < y.re.length; n++) { y.re[n] += w.re[n]; y.im[n] += w.im[n]; } }
      return y;
    }

    // ---- receiver ----
    var bufR = [], bufI = [], start = -1, H = null, nextSym = 0, errors = 0, decided = 0, errPos = [];
    var payR = [], payI = [], evm = 0, evmN = 0, corrTrace = [], sb2 = new Uint8Array(8), cpePhase = [];
    var trueStart = GUARD + CP + M, SEARCH = GUARD + 2 * CP + M + 64;
    function findStart() {
      if (o.timing === 'ideal') { start = trueStart; return; }
      var best = -1, bestV = -1, c = [];
      for (var m = 0; m + N <= bufR.length && m < SEARCH; m++) {
        var ar = 0, ai = 0;
        for (var n = 0; n < N; n++) { var r = bufR[m + n], i = bufI[m + n], tr = tTime.re[n], ti = tTime.im[n]; ar += r * tr + i * ti; ai += i * tr - r * ti; }
        var v = Math.sqrt(ar * ar + ai * ai); c.push(v);
        if (v > bestV) { bestV = v; best = m; }
      }
      corrTrace = c;
      start = best;
      for (m = Math.max(0, best - CP); m < best; m++) if (c[m] >= 0.3 * bestV) { start = m; break; }   // first path
    }
    function demod(s) {   // s = −1 training, else data symbol index; FFT window at start + (s + 1)·(N + CP)
      var w0 = start + (s + 1) * (N + CP), Y = fftU(bufR.slice(w0, w0 + N), bufI.slice(w0, w0 + N));
      if (s < 0) {
        H = { re: new Float64Array(N), im: new Float64Array(N) };
        L.used.forEach(function (sc) { var xr = Xt.re[sc], xi = Xt.im[sc]; H.re[sc] = Y.re[sc] * xr + Y.im[sc] * xi; H.im[sc] = Y.im[sc] * xr - Y.re[sc] * xi; });  // Y·conj(X)/|X|², |X| = 1
        if (o.chest === 'dft') H = dftDenoise(H);
        else if (o.chest === 'ideal') H = genieH();
        return;
      }
      var pr = 0, pi = 0;   // common phase: Σ Y·conj(Ĥ·P) over the pilots
      L.pilots.forEach(function (sc, i) {
        var p = pilotAt(i), gr = H.re[sc] * p.re - H.im[sc] * p.im, gi = H.re[sc] * p.im + H.im[sc] * p.re;
        pr += Y.re[sc] * gr + Y.im[sc] * gi; pi += Y.im[sc] * gr - Y.re[sc] * gi;
      });
      var ph = o.chest === 'ideal' ? 0 : Math.atan2(pi, pr), cr = Math.cos(ph), ci = Math.sin(ph), b = s * perSym;   // genie: the phase is in Ĥ already
      cpePhase.push(ph);
      L.data.forEach(function (sc, j) {
        var yr = Y.re[sc] * cr + Y.im[sc] * ci, yi = Y.im[sc] * cr - Y.re[sc] * ci, hr = H.re[sc], hi = H.im[sc], d = hr * hr + hi * hi || 1e-30;
        var zr = (yr * hr + yi * hi) / d, zi = (yi * hr - yr * hi) / d;
        if (payR.length < 20000) { payR.push(zr); payI.push(zi); }
        C.bitsOf(zr, zi, sb2, 0);
        var v = 0;
        for (var q = 0; q < k; q++) {
          var bi = b + j * k + q; v = (v << 1) | bits[bi];
          if (sb2[q] !== bits[bi]) { errors++; if (errPos.length < 20000) errPos.push(bi); }
        }
        var er = zr - C.re[v], ei = zi - C.im[v]; evm += er * er + ei * ei; evmN++;
      });
      decided = b + perSym;
    }
    // DFT denoising of the LS estimate: the channel's impulse response fits inside the CP, so transform Ĥ to the time
    // domain, keep taps −2…CP (a slightly early window wraps to the end), zero the rest, transform back. Noise in the
    // estimate drops by ≈ (CP + 3)/N. The unused DC bin is first filled from its neighbours.
    function dftDenoise(Hin) {
      var re = Float64Array.from(Hin.re), im = Float64Array.from(Hin.im);
      re[0] = (re[1] + re[N - 1]) / 2; im[0] = (im[1] + im[N - 1]) / 2;
      SDR.fft.ifft(re, im);
      for (var n = CP + 1; n < N - 2; n++) { re[n] = 0; im[n] = 0; }
      SDR.fft.fft(re, im);
      return { re: re, im: im };
    }
    function rxPush(y) {
      for (var n = 0; n < y.re.length; n++) { bufR.push(y.re[n]); bufI.push(y.im[n]); }
      if (start < 0 && bufR.length >= SEARCH + N) findStart();
      if (start < 0) return;
      if (!H && bufR.length >= start + N) demod(-1);
      while (H && nextSym < nSym && bufR.length >= start + (nextSym + 1) * (N + CP) + N) demod(nextSym++);
    }

    var done = false, flushed = false;
    rxPush(channel({ re: new Float64Array(GUARD), im: new Float64Array(GUARD) }));
    function step(n) {
      n = n || 8;
      for (var i = 0; i < n && txSym < nSym; i++, txSym++) rxPush(channel(txSymbol(txSym)));
      if (txSym >= nSym && !flushed) {
        flushed = true;
        rxPush(channel({ re: new Float64Array(GUARD + 2 * M + CP), im: new Float64Array(GUARD + 2 * M + CP) }));
        var f = chain.flush(); if (f.re.length) rxPush(channel(f));
        if (start < 0) findStart();
        done = true;
      }
      return { done: done, progress: Math.min(1, (txSym + 1) / (nSym + 1)), errors: errors, bits: decided };
    }
    // Ideal CSI: the true H[k] of the static taps (and the per-frame block gain), with the phase ramp of the FFT
    // window's offset from the true symbol start. (Time-varying fading is not tracked by this genie.)
    function genieH() {
      var h = trueH(), off = start - trueStart, re = new Float64Array(N), im = new Float64Array(N);
      for (var sc = 0; sc < N; sc++) { var a = 2 * Math.PI * sc * off / N, c = Math.cos(a), s2 = Math.sin(a); re[sc] = h.re[sc] * c - h.im[sc] * s2; im[sc] = h.re[sc] * s2 + h.im[sc] * c; }
      return { re: re, im: im };
    }
    function trueH() {   // static channel response per subcarrier (magnitude only: the window offset is a phase ramp)
      var re = new Float64Array(N), im = new Float64Array(N), taps = mp ? mp.taps : [{ delay: 0, g: { re: 1, im: 0 } }];
      for (var sc = 0; sc < N; sc++) taps.forEach(function (t) { var a = -2 * Math.PI * sc * t.delay / N; re[sc] += t.g.re * Math.cos(a) - t.g.im * Math.sin(a); im[sc] += t.g.re * Math.sin(a) + t.g.im * Math.cos(a); });
      if (hBlock) for (sc = 0; sc < N; sc++) { var a2 = re[sc], b2 = im[sc]; re[sc] = a2 * hBlock.re[0] - b2 * hBlock.im[0]; im[sc] = a2 * hBlock.im[0] + b2 * hBlock.re[0]; }
      return { re: re, im: im };
    }
    function finish() {
      while (!done) step(64);
      for (var i = decided; i < bits.length; i++) { errors++; if (errPos.length < 20000) errPos.push(i); }   // missing = errors
      var e = evmN ? Math.sqrt(evm / evmN) : NaN;
      return {
        bitsTx: bits, errors: errors, ber: errors / bits.length, evm: e, evmDb: 20 * Math.log10(e), frameStart: start, trueStart: trueStart,
        ofdm: { N: N, cp: CP, data: L.data, pilots: L.pilots, nSym: nSym, cpLossDb: cpOverheadDb, cpCharged: o.chargeCp !== false, chest: o.chest, timing: o.timing },
        traces: { payload: { re: Float64Array.from(payR), im: Float64Array.from(payI) }, hEst: H, hTrue: trueH(), corr: Float64Array.from(corrTrace), cpe: Float64Array.from(cpePhase), errorPositions: errPos },
        cfg: cfgIn
      };
    }
    return { step: step, finish: finish, cfg: cfgIn, get done() { return done; } };
  }

  SDR.ofdm = { createLink: createLink, layout: layout, GUARD: GUARD };
})();
