# Progress log (v1.2 work)

Working notes for the next round of work; the final report draws on this file.

## Step 0: starting state (2026-12-04)

### Privacy (checked, nothing rewritten)

- Commit identities in the full history (`git log --all --format="%an <%ae>" | sort -u`): one identity,
  `Hopexist <101818557+Hopexist@users.noreply.github.com>`.
- Commit dates: all 8 commits carry a `+0000` offset (no local timezone).
- Full-history content search (`git log -p --all`) and commit-message search for the personal terms on file (city,
  personal email, local user paths, school / university keywords, `C:\Users`, `/home/`, `AppData`): **0 matches**.
- Real name and university username: not on file, so they could not be searched for specifically. Searching for them
  needs the actual strings.
- Status: **no personal information found in the history**; no rewrite needed or done in this step.

### Baseline

- Working tree clean; `main` = `origin/main` = `e80da0b` before branching.
- `tests.html`: **PASS 234/234** (local http, headless Edge); every page loads without errors. Baseline test count: 234.

### Impeccable warnings left standing in v1.1.0, measured

Measured with `getComputedStyle` in headless Edge at 1280 px and 375 px.

| Warning | Measurement | Verdict | Action |
|---|---|---|---|
| index.html: "letter-spacing 0.06em on body text" | One element was ≥ 0.06em: the nav wordmark "sdr-web", 13 px Michroma, lowercase, 0.08em (both widths). After trimming it to 0.04em, no rendered text element on index.html is ≥ 0.06em, but the detector still reports 0.06em. | Wordmark: real (lowercase, wide). Detector line: false alarm (matches no element). | Wordmark set to 0.04em (first commit on `v1.2`); detector line suppressed for index.html with the measurement as the reason. |
| tests.html: "flat type hierarchy (body 13px, h1 16px, h2 16px)" | Rendered: h1 28 px (1280) / 23 px (375) Michroma; h2 18 px; body 15 px. h1 : h2 = 1.56 / 1.28. | False alarm (sizes do not match the rendered page; every ratio to the title ≥ 1.25). | Suppressed for tests.html with the measured values as the reason. |

After this, `impeccable detect` reports 0 findings for index.html and tests.html.

## Unattended run (started 2026-12-05 01:25 UTC)

Time box: stop new work at ~04:10 UTC, report by 04:25 UTC.

### Privacy search (the personal strings I gave you)

- Searched (case-insensitive) every revision's content (`git grep` over `git rev-list --all`), every commit message,
  author/committer names and emails, and the working tree including ignored files.
- Six of the seven strings: **0 matches** anywhere.
- The two-letter string with a trailing space: 0 matches as a word in commit messages or authors; in content it only
  matches a two-letter JavaScript variable (a uniform random draw from generator b) in `js/tests.js` line 52,
  present in all 9 revisions. Not personal; nothing to fix, nothing rewritten.

### Feature A: higher-order modulation — done (see CHANGELOG)

Decisions:
- Lead-in: QPSK phases for every modulation except BPSK (BPSK keeps BPSK for a pure 2nd-power CFO line).
- 16-QAM: lead-in and preamble on the corner ring (amplitude √1.8). Found by screenshot: at unit amplitude the DD PLL
  false-locked 26.6° off onto the (±3 ± j)/√10 ring and lost ~100 payload symbols.
- AGC: on the payload only (before decisions), seeded from the preamble amplitude, then decision-directed (μ = 0.005);
  `rx.agc: 'auto'` turns it on for 16-QAM only, so QPSK stays bit-exact with 1.1.0.
- Differential encoding stays QPSK-only (ignored for other modulations, hidden in the UI).
- Theory overlays for 8-PSK/16-QAM: AWGN only (no closed form drawn for fading/phase error).
- Nav label "QPSK" → "Digital" on every page; h1 "Digital link: BPSK to 16-QAM"; file and URL unchanged.
- Impeccable: static detector 0 findings on qpsk.html / ber.html; its URL mode cannot launch a browser here.

### Feature B: convolutional code + Viterbi — done

Decisions:
- Code rate in Eb: R = ½ exactly (the 6-bit tail is ignored, as is usual); `bitsPerSymbol` returns k·R.
- Soft metric: max-log LLRs from the demapper, weighted by |ĥ|² where the receiver has a channel estimate.
- Interleaver: the frame's remainder is interleaved as a shorter rows × ⌊rem/rows⌋ block. First version left it
  uninterleaved, which put an error floor (≈ 2e-4) under soft decoding on block Rayleigh; found from the sweep.
- Coded links show no theory overlay (no closed form drawn); the uncoded curve in each preset is the reference.
- Tests: the SDR.motion group now runs after the other async groups (its count-up checks failed whenever the machine
  was loaded, because the main-thread sweep starved animation frames). Behaviour of the effects is unchanged.
- Impeccable static detector: 0 findings on qpsk.html / ber.html.

Measured (BER engine, ideal sync, QPSK, ≥ 150 errors per point): required Eb/N0 at 1e-4 uncoded 8.42 dB,
hard 5.66 dB, soft 3.58 dB → coding gain 2.76 / 4.84 dB, soft − hard 2.08 dB.

### User request mid-run (02:15 UTC): test in Brave, keep memory under 70 %

- All browser runs from here use headless Brave (`CHROME=…/brave.exe`); one browser at a time, memory checked before
  and after (33–34 % of 31 GB so far). Preference saved to Claude memory and claude-mem.
- A+B re-verified in Brave: PASS 281/281, every page loads.

### Feature C: fixed-point receiver — done

Decisions:
- `word` W sets data Q(W, W−3) (range ±4; ±2 clipped noisy MF peaks and capped MF SQNR at 55 dB), taps Q(W, W−1),
  a W-bit NCO and W−2 bits of μ. Explicit UI fields are used when no `word` is given; a sweep's `word` wins.
- The NCO dead zone (6-bit accumulator: θ never moves) is kept as a real finite-word effect, named in the status line.
- The equalizer and channel estimators stay floating point (noted in README limitations).
- "Smallest word within 0.1 dB" compares each point's equivalent Eb/N0 (QPSK theory inverse) with the 24-bit point.
- README had a duplicate Rayleigh row in the verified table (same numbers, other wording) that I did not write;
  removed the duplicate, kept the more detailed row.
Measured (BER engine, 7 dB, real sync, ≥ 300 errors/point): 4: 6.2 dB, 5: 2.0, 6: 0.80, 7: 0.33, 8: 0.18, 9: 0.02 dB
→ 9 bits (±1, the per-point resolution is ~±0.1 dB). Tests 281 → 292 (Brave). Impeccable static: 0 findings.

### Feature D: OFDM — done (started 02:27 UTC)

Decisions:
- Dispatch through `SDR.qpsk.createLink` when `cfg.ofdm` is set: the BER engine, workers and runChunked need no change.
- Eb/N0 charges the CP energy (σ² = ((N + CP)/N)/(k·Eb/N0)); pilots and the training symbol are not charged, like the
  single-carrier preamble.
- Channel estimate: raw LS from one training symbol cost ~3 dB (estimate noise = data noise); DFT denoising (keep taps
  −2…CP) is the default, ~1.2 dB above CP-adjusted theory remains. Raw LS stays selectable.
- Timing: first path ≥ 0.3 × the correlation peak (the severe channel's strongest tap is the middle one).
- The OFDM tab is not in the URL hash (single-carrier state only).
- Observation, not a regression: single carrier + LMS on 3-tap severe fails below ~12 dB (BER 0.87 at 10 dB, i.e.
  wrong training/ambiguity); identical results on the v1.1 code (e80da0b). Worth a look later.
Tests 292 → 299 (Brave). Impeccable static: see final report.

### Wrap-up (02:50 UTC)

- All six new BER presets run in headless Brave with the worker pool, no page errors; memory 34 %.
- Tests also pass from file:// in Brave (299/299). CI green on all four feature pushes.
- docs/img/digital-16qam-dark.png added (Brave, 1280 px, checked by eye). Final report: docs/dev/REPORT.md.

### Review fixes (after the run)

- OFDM AWGN split at 8 dB, CP 16: ideal CSI CP 0 1.83e-4 (theory 1.91e-4); ideal CSI 7.46e-4 (0.97 dB CP); LS + DFT
  2.95e-3 (+1.24 dB estimation); ideal CSI with CP energy not charged 1.96e-4. The earlier 1.7e-3 was one frame.
- "Ideal CSI" initially still tracked phase from the pilots (0.28 dB alone); the genie now uses the true phase too.
- Shortest word: interval-based (≥ 100 errors per point, else "need more errors" + bits per point). 300 and 1000
  errors per point → undecided; 2500 → 8 bits (was 9 from a noisy point estimate). Preset stop: 2500 errors.
- Tests 299 → 306 (Brave). Impeccable static: 0 findings on qpsk.html, ber.html.
- A JS apostrophe escape was lost in an edit (two scripts failed to parse); fixed and every changed file is now
  syntax-checked with `node --check` before the browser run.
