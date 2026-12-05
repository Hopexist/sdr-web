/**
 * @file SDR.mapping — Gray mapping for BPSK, QPSK, 8-PSK and 16-QAM (pure). Average Es = 1 for every constellation.
 * constellation(name) → { name, label, k (bits/symbol), M, re[label], im[label], power (CFO estimator power),
 *   amb (rotational symmetry, rad), map(bits), demapHard(s), demapLlr(s, N0), slice(re, im) → nearest point,
 *   bitsOf(re, im, out, o) (hard bits of one symbol) }. Names: 'bpsk' | 'qpsk' | '8psk' | '16qam'.
 * Bit order: MSB first (bit 0 of a symbol is the label's top bit). LLR = log P(b=0)/P(b=1), max-log:
 *   LLR_j = (min_{s: b_j=1} |y−s|² − min_{s: b_j=0} |y−s|²)/N0   (exact for BPSK/QPSK).
 * QPSK keeps its original functions: qpskMap, qpskDemapHard, qpskDemapLlr (= 2√2·y/N0 per axis),
 * diffEncode / diffDecode (Gray dibit → 0/90/180/270° steps), quadrant(re, im).
 */
(function () {
  'use strict';
  var SDR = (window.SDR = window.SDR || {});
  var A = Math.SQRT1_2, TWO_PI = 2 * Math.PI;

  // ---------- QPSK (b0 → sign of I, b1 → sign of Q; 0 = positive) ----------
  function qpskMap(bits) {
    if (bits.length % 2) throw new Error('SDR.mapping.qpskMap: bit count must be even');
    var n = bits.length / 2, re = new Float64Array(n), im = new Float64Array(n);
    for (var i = 0; i < n; i++) { re[i] = bits[2 * i] ? -A : A; im[i] = bits[2 * i + 1] ? -A : A; }
    return { re: re, im: im };
  }

  function qpskDemapHard(s) {
    var n = s.re.length, b = new Uint8Array(2 * n);
    for (var i = 0; i < n; i++) { b[2 * i] = s.re[i] < 0 ? 1 : 0; b[2 * i + 1] = s.im[i] < 0 ? 1 : 0; }
    return b;
  }

  // LLR = log P(b=0)/P(b=1) = 2√2·y/N0 per axis (y = the received I or Q value, symbol noise variance N0).
  function qpskDemapLlr(s, N0) {
    var n = s.re.length, l = new Float64Array(2 * n), k = (2 * Math.SQRT2) / N0;
    for (var i = 0; i < n; i++) { l[2 * i] = k * s.re[i]; l[2 * i + 1] = k * s.im[i]; }
    return l;
  }

  // Differential: each Gray dibit advances the phase by 0/90/180/270° (00 → 0, 01 → 90, 11 → 180, 10 → 270).
  // Symbol for quadrant q is e^{j(π/4 + q·π/2)}. Rotation by any multiple of 90° does not change the decoded bits.
  var DIBIT_TO_INC = [0, 1, 3, 2];        // index b0·2 + b1
  var INC_TO_DIBIT = [[0, 0], [0, 1], [1, 1], [1, 0]];

  function quadrant(re, im) {
    var q = Math.round((Math.atan2(im, re) - Math.PI / 4) / (Math.PI / 2));
    return ((q % 4) + 4) % 4;
  }

  function diffEncode(bits, refQuadrant) {
    var n = bits.length / 2, re = new Float64Array(n), im = new Float64Array(n), q = refQuadrant || 0;
    for (var i = 0; i < n; i++) {
      q = (q + DIBIT_TO_INC[bits[2 * i] * 2 + bits[2 * i + 1]]) & 3;
      var a = Math.PI / 4 + q * Math.PI / 2;
      re[i] = Math.cos(a); im[i] = Math.sin(a);
    }
    return { re: re, im: im };
  }

  // refSymbol: the received symbol just before the first data symbol (e.g. the last preamble symbol).
  function diffDecode(s, refSymbol) {
    var n = s.re.length, b = new Uint8Array(2 * n), prev = quadrant(refSymbol.re, refSymbol.im);
    for (var i = 0; i < n; i++) {
      var q = quadrant(s.re[i], s.im[i]), d = INC_TO_DIBIT[(q - prev) & 3];
      b[2 * i] = d[0]; b[2 * i + 1] = d[1];
      prev = q;
    }
    return b;
  }

  // ---------- generic constellations ----------
  var Q10 = 1 / Math.sqrt(10);
  function gray(p) { return p ^ (p >> 1); }
  // 16-QAM per axis, Gray: (b_sign, b_outer) 00 → +1, 01 → +3, 10 → −1, 11 → −3 (× 1/√10).
  function pam4(bs, bo) { return (bs ? -1 : 1) * (bo ? 3 : 1) * Q10; }

  var SPEC = {
    bpsk: { label: 'BPSK', k: 1, power: 2, sym: 2 },
    qpsk: { label: 'QPSK', k: 2, power: 4, sym: 4 },
    '8psk': { label: '8-PSK', k: 3, power: 8, sym: 8 },
    '16qam': { label: '16-QAM', k: 4, power: 4, sym: 4 }
  };
  var cache = {};

  function constellation(name) {
    name = name || 'qpsk';
    if (cache[name]) return cache[name];
    var sp = SPEC[name];
    if (!sp) throw new Error('SDR.mapping: unknown modulation "' + name + '"');
    var k = sp.k, M = 1 << k, re = new Float64Array(M), im = new Float64Array(M), l, p;
    if (name === 'bpsk') { re[0] = 1; re[1] = -1; }
    else if (name === 'qpsk') for (l = 0; l < 4; l++) { re[l] = l & 2 ? -A : A; im[l] = l & 1 ? -A : A; }
    else if (name === '8psk') for (p = 0; p < 8; p++) { re[gray(p)] = Math.cos(p * Math.PI / 4); im[gray(p)] = Math.sin(p * Math.PI / 4); }
    else for (l = 0; l < 16; l++) { re[l] = pam4(l & 8, l & 4); im[l] = pam4(l & 2, l & 1); }

    // Hard bits of one symbol into out[o…o+k−1].
    var bitsOf;
    if (name === 'bpsk') bitsOf = function (x, y, out, o) { out[o] = x < 0 ? 1 : 0; };
    else if (name === 'qpsk') bitsOf = function (x, y, out, o) { out[o] = x < 0 ? 1 : 0; out[o + 1] = y < 0 ? 1 : 0; };
    else if (name === '16qam') bitsOf = function (x, y, out, o) {
      var t = 2 * Q10;
      out[o] = x < 0 ? 1 : 0; out[o + 1] = Math.abs(x) > t ? 1 : 0; out[o + 2] = y < 0 ? 1 : 0; out[o + 3] = Math.abs(y) > t ? 1 : 0;
    };
    else bitsOf = function (x, y, out, o) {   // 8-PSK: nearest angle p, label gray(p)
      var q = Math.round(Math.atan2(y, x) / (Math.PI / 4)), lab = gray(((q % 8) + 8) % 8);
      out[o] = (lab >> 2) & 1; out[o + 1] = (lab >> 1) & 1; out[o + 2] = lab & 1;
    };
    var tmp = new Uint8Array(4);
    function labelOf(x, y) { bitsOf(x, y, tmp, 0); var v = 0; for (var j = 0; j < k; j++) v = (v << 1) | tmp[j]; return v; }
    function slice(x, y) { var lab = labelOf(x, y); return { re: re[lab], im: im[lab] }; }

    function map(bits) {
      if (bits.length % k) throw new Error('SDR.mapping: bit count must be a multiple of ' + k);
      if (name === 'qpsk') return qpskMap(bits);
      var n = bits.length / k, sr = new Float64Array(n), si = new Float64Array(n);
      for (var i = 0; i < n; i++) {
        var v = 0; for (var j = 0; j < k; j++) v = (v << 1) | bits[i * k + j];
        sr[i] = re[v]; si[i] = im[v];
      }
      return { re: sr, im: si };
    }
    function demapHard(s) {
      if (name === 'qpsk') return qpskDemapHard(s);
      var n = s.re.length, b = new Uint8Array(k * n);
      for (var i = 0; i < n; i++) bitsOf(s.re[i], s.im[i], b, i * k);
      return b;
    }
    // Max-log LLRs (brute force over the M ≤ 16 points); writes k values per symbol.
    function llrOf(x, y, N0, out, o) {
      for (var j = 0; j < k; j++) {
        var d0 = Infinity, d1 = Infinity, bit = 1 << (k - 1 - j);
        for (var v = 0; v < M; v++) {
          var dr = x - re[v], di = y - im[v], d = dr * dr + di * di;
          if (v & bit) { if (d < d1) d1 = d; } else if (d < d0) d0 = d;
        }
        out[o + j] = (d1 - d0) / N0;
      }
    }
    function demapLlr(s, N0) {
      if (name === 'qpsk') return qpskDemapLlr(s, N0);
      var n = s.re.length, l = new Float64Array(k * n);
      for (var i = 0; i < n; i++) llrOf(s.re[i], s.im[i], N0, l, i * k);
      return l;
    }
    return (cache[name] = { name: name, label: sp.label, k: k, M: M, re: re, im: im, power: sp.power, amb: TWO_PI / sp.sym,
      map: map, demapHard: demapHard, demapLlr: demapLlr, slice: slice, bitsOf: bitsOf, llrOf: llrOf, labelOf: labelOf });
  }

  SDR.mapping = { qpskMap: qpskMap, qpskDemapHard: qpskDemapHard, qpskDemapLlr: qpskDemapLlr,
    diffEncode: diffEncode, diffDecode: diffDecode, quadrant: quadrant,
    constellation: constellation, MODULATIONS: Object.keys(SPEC) };
})();
