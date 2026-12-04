# Design

The visual system for sdr-web (v1.1.0). Tokens live in `css/style.css`; motion in `js/ui/motion.js`; icons in `js/ui/icons.js`.

## World

A refined **instrument panel**: the front panel of bench test equipment (an oscilloscope or spectrum analyzer) in a dim
lab. Dark first, with a matching light theme for daylight. The plots are the instrument's screen and get the visual
weight; controls are grouped into panels like knobs under silkscreened labels; readouts look like measurement displays.

## Color

Strategy: restrained. Tinted neutrals plus **one accent** (the scope's channel-2 cyan) and three semantic colors.

| Token | Dark | Light | Use |
|---|---|---|---|
| `--bg` | `#0a0d0f` | `#e9edef` | chassis |
| `--surface` | `#11161a` | `#ffffff` | panels, cards |
| `--surface-2` | `#171e23` | `#f3f6f7` | inputs, raised controls |
| `--screen` / `--plot-bg` | `#0d1215` | `#ffffff` | plot screens, readouts |
| `--fg` | `#e6edf1` | `#0f171b` | text |
| `--muted` | `#9badb8` | `#4f5f68` | labels, secondary text |
| `--accent` | `#38c6dc` | `#006d82` | links, primary buttons, focus, current page |
| `--ok` (lock) | `#4fd18b` | `#0e6630` | locked, passed |
| `--warn` | `#f0b04a` | `#925400` | warnings |
| `--err` | `#ff6f6f` | `#ad2020` | errors, wrong bits |
| `--line-strong` | `#5b6c78` | `#7d8d96` | form-control borders |

Contrast (WCAG 2.1): every text color is ≥ 4.5:1 on `--bg`, `--surface` and `--surface-2` in both themes (lowest:
light `--ok` on `--bg` 6.0:1 after tinting checks; semantic text on its own 8–10 % tint ≥ 5.2:1). Form-control borders
are ≥ 3:1 on the surfaces they sit on. The plot palette (`SDR.plot.PALETTE`) is ≥ 3.5:1 on both plot backgrounds.
Colour never carries meaning alone: lock, errors and pass/fail always come with text.

## Type

- **Display:** Michroma (SIL OFL, embedded in `css/fonts.css` so it loads from `file://`). Page titles, the brand,
  card titles. Wide, engraved-panel lettering.
- **UI:** the system sans stack (`system-ui`, Segoe UI, Roboto…).
- **Readouts and data:** the system monospace stack with tabular figures.
- Scale: 12 / 13 / 15 / 18 / 22 / 28 px (`--fs-xs` … `--fs-2xl`); body 15 px / 1.55; prose capped at 75ch.
- Section labels: 12 px bold uppercase, 0.1em tracking, muted (panel silkscreen).

## Space and shape

4 / 8 px grid (`--s1` … `--s8` = 4, 8, 12, 16, 24, 32, 48, 64). Radius 6 px (controls), 10 px (panels). Controls are
at least 28–32 px tall. Depth is a soft offset shadow on overlays only; no glows.

## Icons

One drawn SVG set (24 px grid, 1.75 px stroke, `currentColor`). No emoji or Unicode glyphs as icons. State icons morph:
play ↔ stop, sun ↔ moon, lock ↔ unlock, chevrons rotate.

## Motion

`SDR.motion` owns it. Levels **Full / Reduced / Off** (footer switch, stored; default Reduced when the system asks for
reduced motion). Reduced = opacity fades only; Off = nothing moves.

- Durations: 120 / 200 / 320 / 500 / 700 ms (`--dur-1` … `--dur-5`). Easing: `--ease-out` (expo-like) for arrivals,
  `--ease-in` for exits, `--ease-spring` (overshoot) only for pop-ins and toggles.
- Animate transform, opacity and filter (clip-path only in page transitions). Every effect ends within ~800 ms except
  ambient backgrounds, which run only on screen, in a visible tab, at Full, and pause while a slider is dragged or
  Live mode runs.
- Never animate plot data (only a one-time draw-on of theory curves and band markers); readouts roll but always end on
  the exact value; no information is conveyed only by motion.
- Page transitions: View Transitions (zoom from a landing card, circular mask from the clicked link, a horizontal
  "rift" for BER, a liquid wipe for FM, a QPSK diamond for QPSK), a short fade where unsupported.
