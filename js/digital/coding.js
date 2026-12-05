/**
 * @file SDR.code — convolutional coding (pure): the K = 7, rate-1/2 code with generators 133, 171 (octal), the
 * industry-standard "NASA/Voyager" code (dfree = 10), a streaming Viterbi decoder and a block interleaver.
 * encode(bits) → coded bits (2 per input bit, plus 2·6 tail bits that return the encoder to state 0).
 * createViterbi({ soft, traceback }) → { push(l0, l1) → number of new decoded bits, take() → Uint8Array of them,
 *   finish(nInfo) → the remaining bits (tail-terminated, traceback from state 0) }.
 *   Inputs are LLRs, log P(c=0)/P(c=1) (positive → 0). soft: true uses them as is (max-log path metric
 *   Σ ±LLR); soft: false hard-limits them to ±1 first, which is exactly Hamming-distance decoding.
 * decode(llrs, nInfo, o) → info bits (batch wrapper over createViterbi).
 * Interleaver: block rows × cols, written row by row and read column by column; the frame's remainder is one
 * shorter rows × ⌊rem/rows⌋ block. interleave(a, rows, cols) / deinterleave(a, rows, cols) (any array type),
 * createDeinterleaver(rows, cols, total) streaming: push(value) → values released in order, flush().
 * Code rate R = 1/2 (the tail is ignored in Eb, as is usual): Es/N0 = Eb/N0 + 10·log10(k·R) (SDR.qpsk.bitsPerSymbol).
 */
(function () {
  'use strict';
  var SDR = (window.SDR = window.SDR || {});
  var K = 7, NS = 1 << (K - 1), G0 = 91 /* 133₈ */, G1 = 121 /* 171₈ */, RATE = 0.5, TAIL = K - 1;

  function parity(x) { x ^= x >> 4; x ^= x >> 2; x ^= x >> 1; return x & 1; }
  // Register r = (input bit << 6) | state, state = the previous 6 input bits (newest in bit 5).
  // Outputs c0 = parity(r & G0), c1 = parity(r & G1); next state = r >> 1.
  var OUT0 = new Uint8Array(2 * NS), OUT1 = new Uint8Array(2 * NS);
  for (var r = 0; r < 2 * NS; r++) { OUT0[r] = parity(r & G0); OUT1[r] = parity(r & G1); }

  function encode(bits) {
    var n = bits.length, out = new Uint8Array(2 * (n + TAIL)), st = 0;
    for (var i = 0; i < n + TAIL; i++) {
      var rr = ((i < n ? bits[i] & 1 : 0) << (K - 1)) | st;
      out[2 * i] = OUT0[rr]; out[2 * i + 1] = OUT1[rr];
      st = rr >> 1;
    }
    return out;
  }

  // Viterbi over the 64-state trellis. Each step takes one LLR pair. Survivors are stored as one decision bit per
  // state per step (the bit shifted out of the state); bits are released once they are `traceback` steps old,
  // tracing back from the best current state. Traceback ≥ 5K = 35 is the usual rule; default 64.
  function createViterbi(o) {
    o = o || {};
    var soft = o.soft !== false, TB = Math.max(5 * K, o.traceback || 64);
    var pm = new Float64Array(NS), nx = new Float64Array(NS), cap = 4096;
    var dec = new Uint8Array(cap * NS), t = 0, out = [], released = 0, emitted = 0;
    pm.fill(-Infinity); pm[0] = 0;   // the encoder starts in state 0
    // Predecessors of next state s' (= r >> 1): r = (s' << 1) | lsb, lsb ∈ {0, 1}; previous state = r & 63, input = r >> 6.
    function push(l0, l1) {
      if (!soft) { l0 = l0 > 0 ? 1 : l0 < 0 ? -1 : 0; l1 = l1 > 0 ? 1 : l1 < 0 ? -1 : 0; }
      if (t === cap) { var d2 = new Uint8Array(2 * cap * NS); d2.set(dec); dec = d2; cap *= 2; }
      var base = t * NS, best = -Infinity;
      for (var s = 0; s < NS; s++) {
        var ra = s << 1, rb = ra | 1;                       // the two registers that lead to s
        var ma = pm[ra & (NS - 1)] + (OUT0[ra] ? -l0 : l0) + (OUT1[ra] ? -l1 : l1);
        var mb = pm[rb & (NS - 1)] + (OUT0[rb] ? -l0 : l0) + (OUT1[rb] ? -l1 : l1);
        if (mb > ma) { nx[s] = mb; dec[base + s] = 1; } else { nx[s] = ma; dec[base + s] = 0; }
        if (nx[s] > best) best = nx[s];
      }
      for (s = 0; s < NS; s++) pm[s] = nx[s] - best;      // normalize: keep metrics bounded
      t++;
      // Release TB bits at a time once 2·TB steps are buffered (each traceback then costs ~2 steps per bit).
      if (t - released >= 2 * TB) { var n0 = out.length; releaseFrom(bestState(), t - TB); return out.length - n0; }
      return 0;
    }
    function bestState() { var b = 0; for (var s = 1; s < NS; s++) if (pm[s] > pm[b]) b = s; return b; }
    // Trace back from state `s` at time t; emit decided inputs for steps released … upTo−1.
    function releaseFrom(s, upTo) {
      var bits = [];
      for (var k = t - 1; k >= released; k--) {
        var d = dec[k * NS + s], rr = (s << 1) | d;          // register at step k
        if (k < upTo) bits.push(rr >> (K - 1));             // its input bit
        s = rr & (NS - 1);                                  // previous state
      }
      for (var i = bits.length - 1; i >= 0; i--) out.push(bits[i]);
      released = upTo;
    }
    return {
      push: push,
      take: function () { var a = Uint8Array.from(out); out = []; emitted += a.length; return a; },
      // Tail-terminated: trace back from state 0. Returns the remaining decided bits so that the total emitted is
      // nInfo (the tail inputs are dropped).
      finish: function (nInfo) {
        if (t > released) releaseFrom(0, t);
        var a = Uint8Array.from(out); out = [];
        var keep = Math.max(0, Math.min(a.length, nInfo - emitted));
        emitted += keep;
        return a.subarray(0, keep);
      },
      get steps() { return t; }
    };
  }

  function decode(llr, nInfo, o) {
    var v = createViterbi(o), n = llr.length >> 1, got = [];
    for (var i = 0; i < n; i++) if (v.push(llr[2 * i], llr[2 * i + 1])) { var a = v.take(); for (var j = 0; j < a.length; j++) got.push(a[j]); }
    var f = v.finish(nInfo);
    for (j = 0; j < f.length; j++) got.push(f[j]);
    return Uint8Array.from(got.slice(0, nInfo));
  }

  // Block interleaver: write row-wise, read column-wise. Full rows × cols blocks first; the remainder of the frame
  // forms one shorter block of rows × ⌊rem/rows⌋ (so the frame's tail is interleaved too), and the last
  // rem mod rows values stay in place.
  function blocks(total, rows, cols) {
    var list = [], B = rows * cols, p = 0;
    for (; p + B <= total; p += B) list.push({ at: p, rows: rows, cols: cols });
    var c2 = Math.floor((total - p) / rows);
    if (c2 >= 2) list.push({ at: p, rows: rows, cols: c2 });
    return list;
  }
  function interleave(a, rows, cols) { return permute(a, rows, cols, false); }
  function deinterleave(a, rows, cols) { return permute(a, rows, cols, true); }
  function permute(a, rows, cols, inverse) {
    var out = a.slice();
    blocks(a.length, rows, cols).forEach(function (b) {
      for (var rr = 0; rr < b.rows; rr++) for (var c = 0; c < b.cols; c++) {
        var w = b.at + rr * b.cols + c, rd = b.at + c * b.rows + rr;   // element written at w is read out at position rd
        if (inverse) out[w] = a[rd]; else out[rd] = a[w];
      }
    });
    return out;
  }
  // Streaming deinterleaver for a frame of `total` values: buffers one block, releases it in original order.
  function createDeinterleaver(rows, cols, total) {
    var list = blocks(total, rows, cols), bi = 0, buf = [], end = list.length ? list[list.length - 1].at + list[list.length - 1].rows * list[list.length - 1].cols : 0, seen = 0;
    return {
      push: function (v) {
        if (seen++ >= end) return [v];                      // the last rem mod rows values: not interleaved
        buf.push(v);
        var b = list[bi];
        if (buf.length < b.rows * b.cols) return [];
        var o = new Array(buf.length);
        for (var rr = 0; rr < b.rows; rr++) for (var c = 0; c < b.cols; c++) o[rr * b.cols + c] = buf[c * b.rows + rr];
        buf = []; bi++;
        return o;
      }
    };
  }

  SDR.code = { K: K, RATE: RATE, TAIL: TAIL, G: [G0, G1], encode: encode, createViterbi: createViterbi, decode: decode,
    interleave: interleave, deinterleave: deinterleave, createDeinterleaver: createDeinterleaver };
})();
