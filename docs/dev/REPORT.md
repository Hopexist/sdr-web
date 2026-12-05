# v1.2 unattended run: report

Branch `v1.2` (pushed, not merged). Run from 01:25 to about 02:50 UTC, well inside the time box.

## Features

| Feature | Status | Commit |
|---|---|---|
| Step 0: baseline, measured Impeccable warnings | done | d0359a5 |
| A. BPSK / 8-PSK / 16-QAM on the digital link | done | 7f90e8c |
| B. K = 7 convolutional code, Viterbi (hard/soft), interleaver | done | 220154c |
| C. Bit-true fixed-point receiver | done | 2c2d036 |
| D. OFDM (link, tab, BER preset) | done | caf9f62 |

Nothing was skipped or reset. CI (`tests` workflow) passed on every push.

**Tests: 234 → 299 → 306** (A +37, B +10, C +11, D +7; review fixes +7, −1 replaced). All pass in headless Brave (as you asked mid-run), both over http and
from `file://`, and every page loads with no console errors. The six new BER presets were each run in Brave with the
worker pool; none raised an error. Memory stayed at 33–34 % of the machine's 31 GB throughout (cap: 70 %).

## Key measured numbers

Measured with the simulator's own BER engine; each is reproducible from its seed.

| What | Result |
|---|---|
| BPSK / 8-PSK / 16-QAM vs theory, ideal sync (loss at 1e-3 / 1e-4) | −0.05 / −0.07, 0.00 / 0.06, −0.03 / −0.02 dB |
| 8-PSK / 16-QAM with real sync (CFO, timing, 30° phase) | 0.28 / 0.37 dB loss near 1e-3 |
| Eb/N0 at 1e-4 beyond QPSK | 8-PSK +3.3 dB, 16-QAM +3.8 dB (theory) |
| Clipping: 8-bit ADC at −4 dB backoff | QPSK BER × 1.5, 16-QAM × 55 |
| Coding gain at 1e-4, K = 7 R = ½ on QPSK | hard 2.76 dB, soft 4.84 dB; soft − hard = 2.08 dB |
| Block Rayleigh (32 symbols per fade) at 6 dB | uncoded 5.0e-2, soft 7.0e-2, soft + 64 × 32 interleaver 1.5e-4 |
| Fixed point (real sync, 7 dB): shortest word within 0.1 dB of 24-bit (corrected after review) | 8 bits, decided from 95 % intervals at 2500 errors per point (8: 0.03 dB, 7: 0.24 dB, 6: 0.69 dB, 5: 2.1 dB) |
| OFDM, CP ≥ channel span (3-tap severe), no noise | 0 errors, EVM −63 dB (CP 1: ISI, EVM −6 dB) |
| OFDM in AWGN at 8 dB, CP 16 (corrected after review) | ideal CSI with CP 0: 1.8e-4 (theory 1.9e-4); ideal CSI: 7.5e-4; LS + DFT: 2.95e-3. The 2.2 dB gap = 0.97 dB CP energy + 1.24 dB estimation |
| 3-tap severe, uncoded, 14 / 18 dB | OFDM 5.0e-2 / 2.4e-2, single carrier + LMS 2.3e-2 / 6.6e-3 |

## Decisions you may want to change

1. **Nav and title.** The nav says "Digital" (was "QPSK") on every page, and the h1 is "Digital link: BPSK to
   16-QAM". The file and URL stay `qpsk.html`.
2. **16-QAM framing.** The QPSK lead-in and preamble are sent on 16-QAM's corner ring (amplitude √1.8). At unit
   amplitude the decision-directed PLL false-locked 26.6° off, onto the (±3 ± j)/√10 points, and lost about 100
   payload symbols. The preamble is still QPSK phases.
3. **AGC.** It acts only on 16-QAM payload symbols (seeded from the preamble amplitude, then decision-directed).
   `rx.agc: 'auto'` keeps it off for PSK, so QPSK stays bit-exact with v1.1.
4. **Differential encoding** stays QPSK-only; it is hidden for the other modulations.
5. **Theory overlays.** 8-PSK and 16-QAM get AWGN theory only. Coded and OFDM curves get no theory line; the uncoded
   or single-carrier curve in each preset is the reference.
6. **Eb counting.** Coding uses R = ½ exactly (the 6 tail bits are ignored, as is usual). OFDM charges the cyclic
   prefix but not the pilots or the training symbol, like the single-carrier preamble.
7. **Fixed-point word mapping.** One `word` W gives data Q(W, W−3) (range ±4), taps Q(W, W−1), a W-bit NCO and W−2
   bits of μ. The equalizer and channel estimators stay floating point. A too-short NCO shows its dead zone (the PLL
   stops moving); I kept that as a real finite-word effect and named it in the status line.
8. **OFDM channel estimate.** It defaults to LS plus DFT denoising (keep the taps inside the CP). Raw LS from one
   training symbol costs 3.6 dB over ideal CSI and remains selectable, as does an ideal-CSI genie. Timing locks on
   the first path at ≥ 0.3 × the correlation peak.
9. **Test ordering.** The `SDR.motion` count-up checks now run after every other async group. They failed whenever
   the machine was busy, because the main-thread BER sweep starved animation frames. The effects themselves are
   unchanged.
10. **Branch name** `v1.2` (your brief didn't name one).

## What I couldn't verify

- **Other browsers and devices.** Testing used headless Brave (and Edge before your message) on Windows only: no
  Firefox, Safari, or real phones. The 375 px views were checked in emulation.
- **Single carrier + LMS on 3-tap severe** fails to train below about 12 dB (BER 0.87 at 10 dB, a wrong
  training/ambiguity result), and occasionally at higher SNR too (1.0e-1 at 20 dB in the preset run). The v1.1 code
  (e80da0b) gives identical numbers, so it is not a regression, but it makes the OFDM-vs-LMS preset noisier.
  Worth a look.
- **OFDM scope.** OFDM has no CFO or sampling-clock correction and no coding; it is noted in the README limitations.
- **README duplicate.** The README had a second Rayleigh row in the "Verified" table that I didn't write (same
  numbers, different wording). I removed the duplicate and kept the more detailed row.

## Impeccable

- The static detector reports 0 findings on qpsk.html, ber.html and index.html, including the new tab CSS.
- One advisory remains, pre-existing from v1.1: the sanctioned spring easing (`--ease-spring`) at css/style.css line
  535. It is in `.impeccable/config.json`, but the CLI still prints it as an advisory.
- The detector's URL mode (scanning the running page) cannot launch its own browser on this machine, so element-level
  rules (contrast, tiny text) were not machine-checked for the new UI. I checked them by eye in screenshots.

## Privacy search (the personal strings you gave me)

- **Scope.** Every revision's content, every commit message, author/committer names and emails, and the working tree
  including ignored files. The search was case-insensitive.
- **Result.** Six of the seven strings: 0 matches anywhere.
- **The two-letter string with a trailing space.** It matched only as a two-letter JavaScript variable (a uniform
  random draw) in `js/tests.js` line 52, present in every revision. That is not personal, so nothing was rewritten
  or needed fixing.
- **Before every push** I re-scanned the diff for those strings plus emails, local paths and secrets: 0 hits each
  time.
- **Commit identity.** All commits use the noreply identity with +0000 dates.

## Changes after review

1. **OFDM AWGN gap, measured at 8 dB (CP 16, ≥ 1500 errors each except ideal CSI with CP 0, 366).**

   | Receiver | BER | Gap to QPSK theory (1.9e-4) |
   |---|---|---|
   | Ideal CSI, CP 0 | 1.83e-4 | −0.03 dB |
   | Ideal CSI, CP 16 | 7.46e-4 | 0.97 dB (CP energy; formula 10·log10(80/64) = 0.97) |
   | LS + DFT, CP 16 | 2.95e-3 | 2.21 dB = 0.97 dB CP + 1.24 dB estimation |

   About 0.3 dB of the estimation loss is pilot phase tracking, the rest the training-symbol estimate of H. My first
   report quoted 1.7e-3, which came from a single 200 000-bit frame, i.e. a single training estimate; the per-frame
   spread is large, so the average over many frames (2.95e-3) is the right number. Added: an "Ideal CSI (genie)"
   estimate, a "CP energy overhead: X dB" readout, and an "Eb/N0 counts CP energy" toggle (default on; off, the
   ideal-CSI curve sits on theory: 1.96e-4, 95 % interval [1.78e-4, 2.17e-4], vs theory 1.91e-4). Same toggle in the
   BER curve editor.
2. **Shortest word.** Decided from 95 % Wilson intervals: within when the loss's upper bound is ≤ 0.1 dB, worse when its
   lower bound is > 0.1 dB, and only when every compared point has ≥ 100 errors. Otherwise the summary says "need more
   errors: ≈ N bits/point (at W bits)". At 300 and 1000 errors per point it says "need more errors" (equal words can't
   be shown to be within 0.1 dB at that precision); at 2500 it answers 8 bits. The preset now runs to 2500 errors.
3. **Notes** in the explainer and README: coding without an interleaver vs uncoded in block fading, and uncoded OFDM vs
   single carrier + LMS on a spectral null, with the measured numbers. Coded OFDM is not implemented, so the "coding
   across subcarriers fixes it" part is stated as the standard remedy, not measured.
