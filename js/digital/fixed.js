/**
 * @file SDR.fixed — bit-true fixed-point helpers (pure). A Q-format { W (total bits, incl. sign), F (fraction bits) }
 * holds integers in [−2^(W−1), 2^(W−1) − 1] that stand for int / 2^F. Every value here is an integer held in a double,
 * exact while |value| < 2^53 (so W ≤ 26 keeps products of two words exact).
 * o: { rounding: 'round' (half up, i.e. ⌊x + ½⌋) | 'trunc' (two's-complement truncation = ⌊x⌋),
 *      overflow: 'sat' (clamp) | 'wrap' (two's-complement wraparound) }.
 * quantize(x real, fmt, o) → int; toReal(int, fmt); fit(int, W, o) (overflow only); shift(int, s, o): int·2^−s with
 * rounding; requant(int, fFrom, fmt, o) (change fraction bits, then fit). createFir(taps real, tapFmt, inFmt, outFmt, o)
 * streaming complex FIR: the input is quantized to inFmt, the taps to tapFmt, products accumulate exactly
 * (F_in + F_tap fraction bits), the sum is requantized once to outFmt. farrow(x, t, out, fmt, muBits, o): the cubic
 * Lagrange interpolator of SDR.sync on integer samples, μ quantized to muBits, every step in integers.
 * Each block also reports its quantization noise (stats(): signal and error power vs the same block in floating point).
 */
(function () {
  'use strict';
  var SDR = (window.SDR = window.SDR || {});

  function rnd(x, o) { return o && o.rounding === 'trunc' ? Math.floor(x) : Math.floor(x + 0.5); }
  function fit(v, W, o) {
    var hi = Math.pow(2, W - 1), lo = -hi;
    if (v >= lo && v < hi) return v;
    if (o && o.overflow === 'wrap') { var M = 2 * hi; v = ((v - lo) % M + M) % M + lo; return v; }
    return v < lo ? lo : hi - 1;
  }
  function quantize(x, fmt, o) { return fit(rnd(x * Math.pow(2, fmt.F), o), fmt.W, o); }
  function toReal(v, fmt) { return v / Math.pow(2, fmt.F); }
  function shift(v, s, o) { return s > 0 ? rnd(v / Math.pow(2, s), o) : v * Math.pow(2, -s); }
  function requant(v, fFrom, fmt, o) { return fit(shift(v, fFrom - fmt.F, o), fmt.W, o); }

  function Noise() { this.sig = 0; this.err = 0; this.n = 0; }
  Noise.prototype.add = function (ref, got) { this.sig += ref * ref; this.err += (got - ref) * (got - ref); this.n++; };
  Noise.prototype.sqnrDb = function () { return this.err > 0 ? 10 * Math.log10(this.sig / this.err) : Infinity; };   // ∞: no error at all

  // Streaming complex FIR in fixed point. process(x real block) → { re, im } (reals that are exact outFmt values).
  function createFir(taps, tapFmt, inFmt, outFmt, o) {
    var L = taps.length, h = new Float64Array(L), hr = new Float64Array(L), i;
    for (i = 0; i < L; i++) { h[i] = quantize(taps[i], tapFmt, o); hr[i] = taps[i]; }
    var hr_ = new Float64Array(L - 1), hi_ = new Float64Array(L - 1);         // integer history
    var fr_ = new Float64Array(L - 1), fi_ = new Float64Array(L - 1);         // float shadow history
    var accF = inFmt.F + tapFmt.F, noise = new Noise();
    return {
      taps: h,
      process: function (x) {
        var n = x.re.length, yr = new Float64Array(n), yi = new Float64Array(n);
        var br = new Float64Array(L - 1 + n), bi = new Float64Array(L - 1 + n), sr = new Float64Array(L - 1 + n), si = new Float64Array(L - 1 + n);
        br.set(hr_); bi.set(hi_); sr.set(fr_); si.set(fi_);
        for (i = 0; i < n; i++) {
          br[L - 1 + i] = quantize(x.re[i], inFmt, o); bi[L - 1 + i] = quantize(x.im[i], inFmt, o);
          sr[L - 1 + i] = x.re[i]; si[L - 1 + i] = x.im[i];
        }
        for (i = 0; i < n; i++) {
          var ar = 0, ai = 0, fr = 0, fi = 0;
          for (var k = 0; k < L; k++) {
            var j = L - 1 + i - k;
            ar += h[k] * br[j]; ai += h[k] * bi[j];
            fr += hr[k] * sr[j]; fi += hr[k] * si[j];
          }
          yr[i] = toReal(requant(ar, accF, outFmt, o), outFmt); yi[i] = toReal(requant(ai, accF, outFmt, o), outFmt);
          noise.add(fr, yr[i]); noise.add(fi, yi[i]);
        }
        hr_ = br.slice(n); hi_ = bi.slice(n); fr_ = sr.slice(n); fi_ = si.slice(n);
        return { re: yr, im: yi };
      },
      stats: function () { return { sqnrDb: noise.sqnrDb() }; }
    };
  }

  // Cubic Farrow on integer samples (x holds exact fmt values as reals). Scaled by 6 so every coefficient is an
  // integer: 6c3 = −r0 + 3r1 − 3r2 + r3, 6c2 = 3r0 − 6r1 + 3r2, 6c1 = −2r0 − 3r1 + 6r2 − r3; Horner in μ (muBits
  // fraction bits), then ÷6 and + r1, rounded once to fmt. Same polynomial as SDR.sync.farrow.
  function farrow(x, t, out, fmt, muBits, o) {
    var n = Math.floor(t), S = Math.pow(2, fmt.F), m = rnd((t - n) * Math.pow(2, muBits), o);
    function one(a) {
      var r0 = a[n - 1] * S, r1 = a[n] * S, r2 = a[n + 1] * S, r3 = a[n + 2] * S;
      var c3 = -r0 + 3 * r1 - 3 * r2 + r3, c2 = 3 * r0 - 6 * r1 + 3 * r2, c1 = -2 * r0 - 3 * r1 + 6 * r2 - r3;
      var acc = shift(c3 * m, muBits, o) + c2;
      acc = shift(acc * m, muBits, o) + c1;
      acc = shift(acc * m, muBits, o);
      return toReal(fit(rnd(acc / 6, o) + r1, fmt.W, o), fmt);
    }
    out.re = one(x.re); out.im = one(x.im);
    return out;
  }

  SDR.fixed = { quantize: quantize, toReal: toReal, fit: fit, shift: shift, requant: requant, createFir: createFir, farrow: farrow, Noise: Noise };
})();
