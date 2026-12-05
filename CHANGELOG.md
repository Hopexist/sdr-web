# Changelog

## 1.2.0-dev

### Higher-order modulation
- `SDR.mapping.constellation(name)`: BPSK, QPSK, 8-PSK and 16-QAM with Gray mapping, Es = 1, hard demap and max-log
  LLRs. The QPSK functions stay as they were, so every QPSK result is bit-exact with 1.1.0.
- The link takes `cfg.modulation`. The coarse CFO estimate uses the M-th power (2nd for BPSK, 4th for QPSK and 16-QAM,
  8th for 8-PSK), the decision-directed PLL slices against the chosen constellation, and the QPSK preamble resolves the
  180°/90°/45° ambiguity. 16-QAM gets an AGC before decisions (seeded from the preamble, then decision-directed), and
  its lead-in and preamble sit on the corner ring: unit-amplitude QPSK made the PLL false-lock 26.6° off onto the
  (±3 ± j)/√10 points.
- Theory: exact BPSK, nearest-neighbour M-PSK and exact Gray 16-QAM (Cho & Yoon) in `SDR.theory.berAwgn`.
- The QPSK page is now "Digital link" (same file and URL) with a Modulation selector and decision regions that follow
  the constellation. BER presets: "Modulation comparison" and "Clipping: QPSK vs 16-QAM".

### Convolutional code + Viterbi
- `SDR.code` (js/digital/coding.js): the K = 7, rate-½ code (133, 171 octal) with a 6-bit tail; a streaming Viterbi
  decoder (64 states, hard or soft max-log LLR metric, traceback 64 ≥ 5K, released in blocks); a block interleaver
  (rows × cols, the frame's remainder interleaved as a shorter block) with a streaming deinterleaver.
- The link takes `cfg.coding = { mode: 'hard' | 'soft', interleave: { rows, cols } }`. Eb counts information bits:
  `bitsPerSymbol` returns k·R, which feeds the one Eb/N0 → Es/N0 conversion. Soft LLRs are weighted by |ĥ|² when the
  receiver has a channel estimate (ideal CSI, pilots), so bits from a deep fade count for less.
- Digital link page: "Channel coding" (off / hard / soft) and an interleaver with row and column sliders; a readout
  of the channel BER before and after the decoder; decision errors in the constellation are the channel-bit errors.
- BER presets "Coding gain on AWGN" and "Coding + interleaving on Rayleigh".
- Tests: the frame-driven motion group now runs after every other async group (a main-thread sweep starved its
  animation frames when the machine was busy).

### Fixed-point receiver
- `SDR.fixed` (js/digital/fixed.js): bit-true Q-format helpers (round or truncate, saturate or wrap), a streaming
  fixed-point complex FIR (exact accumulation, one requantization) and an integer cubic Farrow interpolator.
- `rx.fixed`: the matched filter (taps and data), the CFO mixer output, the Farrow interpolator (μ quantized) and the
  PLL (NCO phase and frequency registers, output) run in fixed point. Each block reports its SQNR against the same
  block in floating point, and the NCO its rms phase quantization; a too-short NCO shows its dead zone. The
  equalizer and channel estimators stay floating point.
- Digital link page: a "Fixed point" section (data and tap word / fraction bits, NCO bits, rounding, overflow) and an
  SQNR readout. BER: a "Fixed-point word length" sweep parameter (every word at once) and the preset "BER vs word
  length", whose summary reports the shortest word within 0.1 dB of the 24-bit point.

### OFDM
- `SDR.ofdm` (js/digital/ofdm.js): N = 64, a user-set cyclic prefix, QPSK or 16-QAM per subcarrier, 8 pilots (common
  phase), a training symbol for timing (cross-correlation, first path) and an LS channel estimate (DFT-denoised by
  default, raw LS as an option), a one-tap equalizer; the same streaming `createLink` → `step` → `finish` shape, reached
  through `SDR.qpsk.createLink` when `cfg.ofdm` is set, so the BER engine, workers and runChunked use it unchanged.
  It reuses the multipath and fading channel stages (one sample per OFDM sample). Eb/N0 charges the CP energy.
- Digital link page: Single carrier / OFDM tabs; the OFDM tab shows the equalized constellation, |Ĥ| vs the true |H|
  per subcarrier and readouts. BER: a Waveform selector in the curve editor and the preset "OFDM vs single carrier +
  LMS (3-tap severe)".

### Review fixes
- OFDM: "Ideal CSI (genie)" channel estimate (true H and phase) and an "Eb/N0 counts CP energy" switch (default on);
  a "CP energy overhead" readout. At 8 dB in AWGN (CP 16), the 2.2 dB gap to QPSK theory splits into 0.97 dB of CP
  energy and 1.24 dB of channel estimation (training-symbol LS + DFT and pilot phase). The earlier figure of 1.7e-3
  came from one 200 000-bit frame (one training estimate); averaged over many frames the BER is 2.95e-3.
- "Shortest word within 0.1 dB" is decided with 95 % intervals: a word counts as within when the interval's upper
  bound of its loss is ≤ 0.1 dB, and as worse when the lower bound is > 0.1 dB. Every compared point needs ≥ 100
  errors; otherwise the summary says "need more errors" and how many bits per point to run. The preset now runs to
  2500 errors per point.
- Explainer and README notes: why coding without an interleaver loses to no coding in block fading, and why uncoded
  OFDM loses to single carrier + LMS on a spectral null.

## 1.1.0 — Design and motion

- New "instrument panel" design: dark-first with a matching light theme, one accent (scope cyan) plus lock / warning /
  error colors that pass WCAG AA in both themes, Michroma display type (self-hosted), system sans and mono, a 4/8 px
  grid, and a drawn SVG icon set replacing emoji glyphs. See DESIGN.md.
- `SDR.motion`: Full / Reduced / Off (footer switch, remembered; Reduced by default when the system asks), easing and
  duration tokens, ambient loops that pause offscreen, in hidden tabs and while dragging or in Live mode.
- Landing page rebuilt: LED dot-matrix title, kinetic tagline, typewriter subtitle, a hero with a warped spectrum grid,
  thermal-noise particles and particles morphing AM → FM → QPSK → BER, parallax, a flip-card collage, and a count-up
  "Verified against theory" strip.
- Page transitions (View Transitions API with a fade fallback): zoom, circular mask, rift (BER), liquid (FM) and a QPSK
  diamond.
- Tool pages: zooming tour, explainers as page-turning books (arrows, swipe, Expand all, print), one-time draw-on of
  theory curves and band markers, phosphor trails in QPSK Live mode, morphing icons, rolling readouts that end exact,
  scrambled text decoding in QPSK text mode, glitch and shake on lock loss or failed sweeps, a burst when a BER sweep
  finishes or every test passes, a liquid FM title tied to the deviation slider, and BER presets as a record wall.
- 404 page: "404 · NO CARRIER" on an LED dot-matrix display.
- Privacy: PRIVACY.md, a privacy note and "Clear saved data" in the footer; `.gitignore` for tool and OS files.
- Tests: 234 (new checks for the motion levels, persistence and exact count-up values).

## 1.0.0 — Phase 6: polish, docs, CI, deploy

- Global error banner, keyboard shortcuts with a `?` overlay, a first-visit tour on each page, footer, favicon, 404 page.
- Theme toggle (T) on top of the system setting; `prefers-reduced-motion` support; WCAG AA text contrast and a plot
  palette with ≥ 3:1 contrast in both themes; focus rings, aria-labels, plots described for screen readers.
- "Computing…" overlay while a full run is in progress.
- BER engine: adaptive frame sizes so a point stops close to the min-error target (seed-reproducible).
- Honest AWGN test: Bonferroni-corrected per-point intervals plus a pooled χ² test.
- GitHub Actions CI in headless Chrome; JSDoc headers on every JS file; docs/ARCHITECTURE.md; README screenshots.
- GitHub Pages readiness (`.nojekyll`, `404.html`).

## Phase 5: BER page, sweep engine, workers, landing page

- `SDR.ber`: sweeps over any config path, stop rules (min errors, max bits, max time), BER floor, per-point seeds,
  Wilson intervals, required Eb/N0, implementation loss, diversity slope, CSV/JSON export, saved runs.
- Web Worker pool over http(s), main-thread fallback on file://; nine presets; Analog SNR tab; landing page.

## Phase 4: streaming QPSK link and full channel model

- Every filter, loop and equalizer became a streaming block; `createLink` → `step` / `finish`, bit-exact with the
  Phase 3 receiver.
- Channel: multipath (with per-tap fading), Rayleigh/Rician block and Jakes fading, clock drift, phase noise,
  IQ imbalance, DC offset, ADC quantization and clipping.
- Receiver: NLMS (T and T/2), CMA, zero-forcing equalizers; preamble LS, pilot-aided and ideal CSI; IQ correction.

## Phase 3: QPSK link page

- Gray QPSK, RRC shaping, 4th-power CFO estimate, Gardner + Farrow timing loop, decision-directed PLL,
  preamble frame sync with ambiguity resolution; per-stage constellations, eye diagram, loop traces, quick BER check.

## Phase 2: FM page

- FM modulator, discriminator and PLL demodulators, pre/de-emphasis, Carson's rule and Bessel lines on the spectrum,
  click counting, output SNR vs CNR showing the threshold; shared page scaffold.

## Phase 1: AM page

- DSB-LC / DSB-SC, envelope and coherent detection, audio upload and playback, output SNR vs CNR.

## Phase 0: foundations

- Seeded RNG, complex arrays, erfc / Q, radix-2 FFT, Welch PSD, filters, the Canvas plot library, tests.html.
