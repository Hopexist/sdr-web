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
