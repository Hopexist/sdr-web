# sdr-web

[![tests](https://github.com/Hopexist/sdr-web/actions/workflows/tests.yml/badge.svg)](https://github.com/Hopexist/sdr-web/actions/workflows/tests.yml)

A software-defined radio simulator that runs entirely in the browser: AM, FM and a full digital link (BPSK to 16-QAM), a channel with
noise, fading, multipath and hardware impairments, and Monte Carlo BER curves checked against theory.
Plain HTML, CSS and JavaScript, with no install and no libraries.

**Live site:** _coming soon (GitHub Pages)_ <!-- TODO: replace with the Pages URL once it is live -->

![QPSK page: the receiver's constellation at every stage](docs/img/qpsk-dark.jpg)

## What's in it

| Page | What you can do |
|---|---|
| **AM** | Tone, two-tone, chirp or your own audio file; DSB-LC / DSB-SC; envelope vs coherent detection; hear the result; output SNR vs CNR with theory. |
| **FM** | Set Δf and W and watch Carson's band and the Bessel sidebands J_n(β)²; discriminator or PLL demodulator; 75 µs emphasis; push the CNR down and *hear* the threshold clicks. |
| **Digital link** (`qpsk.html`) | BPSK, QPSK, 8-PSK or 16-QAM (Gray, Es = 1) through a complete digital receiver: RRC matched filter, M-th-power CFO estimate, Gardner timing with a Farrow interpolator, decision-directed PLL, equalizers (NLMS, CMA, zero-forcing), preamble/pilot channel estimates, frame sync, an optional K = 7 convolutional code with hard or soft Viterbi decoding and a block interleaver, a bit-true fixed-point mode for the matched filter, interpolator and PLL, and an **OFDM** tab (64 subcarriers, cyclic prefix, LS channel estimate, one-tap equalizer). Every stage can be **Real** or **Ideal**, and you see the constellation after each one. |
| **BER** | Sweep any parameter (Eb/N0, ADC bits, loop bandwidth, Doppler…), watch points land on the theory curve with 95% confidence intervals, read off implementation loss, export CSV/JSON/PNG. Runs in a Web Worker pool when served over http. |
| **Tests** | 306 checks run in your browser: DSP building blocks, noise scaling, noiseless loopbacks, sync loops locking, BER inside its confidence interval of theory. |

Every run is reproducible from its seed, and "Copy link" puts the whole setup in the URL.
Keyboard: `Space` run/play, `R` reset, `L` copy link, `T` theme, `?` for the list.

**Design and motion.** A dark-first "instrument panel" look with a matching light theme (see [DESIGN.md](DESIGN.md)).
Motion is purposeful and switchable in the footer: **Full**, **Reduced** (opacity fades only; the default when your
system asks for reduced motion) or **Off**. Ambient effects pause off screen, in hidden tabs and while you drag a slider
or run Live mode; readouts roll to new values but always end exact; plot data are never animated.

**Privacy.** Everything runs in your browser: no server, no analytics, no cookies, and audio you load never leaves your
device. See [PRIVACY.md](PRIVACY.md); "Clear saved data" in the footer wipes the settings and saved runs kept in local storage.

| AM | FM |
|---|---|
| ![AM page](docs/img/am-light.jpg) | ![FM page](docs/img/fm-light.jpg) |
| **BER** | **Landing page** |
| ![BER page with a finished sweep](docs/img/ber-dark.jpg) | ![Landing page](docs/img/index-light.jpg) |

![Digital link with 16-QAM: the constellation after every receiver stage, decision regions on the payload](docs/img/digital-16qam-dark.png)

## Verified against theory

Numbers measured with the simulator itself (BER page presets and `tests.html`); every row is reproducible from its seed.

| Check | Simulated | Theory / reference |
|---|---|---|
| QPSK in AWGN, ideal sync: loss at BER 1e-3 / 1e-4 | −0.01 dB / −0.09 dB | 0 dB (Q(√(2Eb/N0))) |
| BPSK / 8-PSK / 16-QAM in AWGN, ideal sync: loss at 1e-3 / 1e-4 | −0.05 / −0.07, 0.00 / 0.06, −0.03 / −0.02 dB | 0 dB (exact BPSK, nearest-neighbour 8-PSK, exact Gray 16-QAM) |
| 8-PSK / 16-QAM with real sync (CFO, timing, phase) | 0.28 dB / 0.37 dB loss near 1e-3 | small, > 0 |
| 8-bit ADC clipping at −4 dB backoff: BER growth | QPSK × 1.5, 16-QAM × 55 | QPSK needs signs only |
| K = 7 rate-½ code on QPSK: coding gain at 1e-4 (hard / soft Viterbi) | 2.76 dB / 4.84 dB (soft − hard = 2.08 dB) | ≈ 2 dB soft over hard |
| Block Rayleigh (32 symbols per fade), BER at 6 dB: uncoded / soft / soft + 64 × 32 interleaver | 5.0e-2 / 7.0e-2 / 1.5e-4 (0 errors in 4e5 bits at 8 dB) | interleaving turns fades into diversity |
| Fixed-point receiver (real sync, 7 dB): shortest word within 0.1 dB of 24-bit, decided from 95 % intervals | 8 bits (0.03 dB; 7 bits: 0.24 dB, 6: 0.69 dB, 5: 2.1 dB), 2500 errors per point | ≈ 6 dB SQNR per bit |
| OFDM (N = 64, CP 16), 3-tap severe channel: CP ≥ channel span vs CP 1, no noise | 0 errors, EVM −63 dB vs ISI (EVM −6 dB) | no ISI once CP ≥ span |
| OFDM in AWGN at 8 dB, CP 16: ideal CSI with CP 0 / ideal CSI / LS + DFT estimate | 1.8e-4 / 7.5e-4 / 2.95e-3 | theory 1.9e-4; split: 0.97 dB CP energy + 1.24 dB estimation |
| 3-tap severe, uncoded QPSK at 14 / 18 dB: OFDM vs single carrier + LMS | 5.0e-2 / 2.4e-2 vs 2.3e-2 / 6.6e-3 | OFDM loses the null subcarriers without coding |
| QPSK, full real sync chain: loss at 1e-3 / 1e-4 | 0.10 dB / 0.14 dB | small, > 0 (loop jitter) |
| Rayleigh fading: diversity slope | 0.98 decades/decade | 1 (0.999 over the same range) |
| Rician K = 10 dB, BER at the test point | 6.98e-4 | 7.01e-4 |
| Pilot-aided channel estimate vs ideal CSI (Rayleigh) | 1.07 dB worse | expected: estimation noise |
| Severe multipath + NLMS equalizer: loss | 0.53 dB | — |
| IQ imbalance correction: image rejection | 22.8 dB → 52.6 dB | — |
| ADC SQNR at 4 / 8 / 12 bits | within 0.4 dB | 6.02·b + 1.76 − backoff |
| Coarse CFO estimate error | ≈ 2e-7 × Rs | — |
| FM output SNR above threshold | 40.8 dB | 40.6 dB (3β²(β+1)·CNR) |
| FM carrier null at β = 2.4048 | J0 ≈ 1e-16 | J0(2.4048) = 0 |
| FM threshold | 0 clicks/s at 10 dB CNR, 12/s at 8 dB | ≈ 10 dB |
| Jakes fading autocorrelation | ≈ J0(2π·fd·τ) | J0(2π·fd·τ) |

Preset run times, main thread on file:// vs 8 workers over http (same results, same seeds):
preset 1 11.0 → 6.3 s, preset 2 13.1 → 6.5 s, preset 4 25.3 → 8.8 s, preset 5 29.1 → 5.6 s, preset 6 5.0 → 1.1 s.

## Run it

- **No install:** double-click `index.html`. Everything works from `file://`; BER sweeps run on the main thread.
- **Faster sweeps:** serve the folder so the BER page can use Web Workers:
  ```
  python -m http.server 8000
  ```
  then open <http://localhost:8000>.

## Tests

Open `tests.html`. The banner should read **PASS 306 / 306**; the plots below it are demos to check by eye.

CI runs the same page on every push: [.github/workflows/tests.yml](.github/workflows/tests.yml) serves the site,
drives headless Chrome over the DevTools protocol ([ci/run-browser-tests.mjs](ci/run-browser-tests.mjs), no npm),
waits for `PASS`, then loads every page and fails on any error.

## How it's built

- One global namespace (`window.SDR`) and classic `<script>` tags in dependency order, because Chrome blocks ES
  modules and workers on `file://`.
- All DSP is DOM-free and takes a seeded `rng`, so the same code runs on the page, in a Web Worker and in tests.
- Complex signals are `{ re: Float64Array, im: Float64Array }`; symbols have Es = 1, RRC pulses unit energy, and
  AWGN has variance N0 = 1/(Es/N0) per sample.
- Every filter, loop and equalizer is a streaming block (`create` → `process(block)` → `reset`); the QPSK link is
  `createLink(cfg, rng)` → `step(n)` → `finish()`, run in small time slices so the page never freezes.
- The FFT, filters, plots, PRNG and erfc are all written from scratch.

Details, diagrams and the reasoning behind the channel and receiver order: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
History: [CHANGELOG.md](CHANGELOG.md).

## What I learned

<!-- DRAFT: edit -->
- **Noise scaling is a convention, and it has to be written down once.** Eb/N0, Es/N0 and per-sample SNR differ by
  10·log10(2) and 10·log10(sps). Fixing Es = 1 and unit-energy pulses made the AWGN variance a one-liner, and a test
  of measured SNR caught every mistake before a BER curve did.

<!-- DRAFT: edit -->
- **The matched filter is where the SNR comes from.** Pulse shaping and matched filtering with the same RRC gives
  a Nyquist pulse with zero ISI at the right sampling instant, and the per-sample SNR, which is low, becomes Es/N0 at
  the symbol strobe.

<!-- DRAFT: edit -->
- **Loop bandwidth is a trade-off you can see.** A wide carrier loop locks fast but lets noise in as phase jitter; a
  narrow one is clean but slow and loses lock under phase noise. The "Loop too wide / too narrow" presets and the
  phase-noise sweep show the optimum moving with the linewidth.

<!-- DRAFT: edit -->
- **Cycle slips are why the preamble matters.** QPSK has a 90° ambiguity, and a PLL that slips a quarter turn
  rotates every following decision. Resolving the ambiguity on a known preamble (or using differential coding) is
  what keeps the BER from jumping to 0.5 for the rest of a frame.

<!-- DRAFT: edit -->
- **Clipping barely hurts QPSK.** All four points have the same amplitude and the information is in the signs of
  I and Q, so clipping the peaks at 0 dB backoff costs much less than its SQNR suggests. 16-QAM is not so forgiving:
  at −4 dB backoff its BER grows 55-fold while QPSK's grows 1.5-fold.

<!-- DRAFT: edit -->
- **Coding without an interleaver can lose to no coding at all.** In block fading a deep fade wipes out ~64
  consecutive coded bits, more than a K = 7 code can fix within its memory, and each coded bit carries half the
  energy. Measured at 6 dB: 7.0e-2 soft-decoded without an interleaver vs 5.0e-2 uncoded; with a 64 × 32 interleaver,
  1.5e-4.

<!-- DRAFT: edit -->
- **Uncoded OFDM loses to a single-carrier LMS equalizer on a spectral null.** The few subcarriers near the −21 dB
  null of "3-tap severe" are almost always wrong, so OFDM's BER falls slowly (5.0e-2 at 14 dB, 2.4e-2 at 18 dB); LMS
  turns the null into a fixed SNR loss spread over every symbol (2.3e-2, 6.6e-3). Coding with interleaving across
  subcarriers is the standard fix; this project's OFDM is uncoded, so that is not measured here.

<!-- DRAFT: edit -->
- **Equalizers can't fix spectral nulls.** A zero-forcing equalizer inverts the channel, so a deep null becomes huge
  noise gain; LMS/MMSE backs off instead. The equalizer's response plot shows it.

<!-- DRAFT: edit -->
- **Streaming DSP is mostly about state.** Moving from whole-signal to block processing meant every filter, loop and
  interpolator had to carry its history across block edges. A bit-exactness test against the old batch receiver at
  odd block sizes (64, 257, 4096) found every off-by-one.

## Limitations and future work

- Coding is one convolutional code (no puncturing, no turbo/LDPC); soft decoding uses unquantized max-log LLRs.
- OFDM is uncoded and has no CFO or sampling-clock correction; its channel estimate comes from one training symbol
  (pilots track only the common phase).
- Fixed point covers the matched filter, CFO mixer, interpolator and PLL; the equalizer and channel estimators are still
  floating point.
- Simulated signals only: loading real IQ recordings (`.wav` IQ or `.cu8`) is not supported yet.
- BER points stopped by the per-point time limit depend on machine speed; points stopped by error or bit counts are
  exactly reproducible.
