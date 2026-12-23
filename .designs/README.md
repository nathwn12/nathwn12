# Stats design vault

Twenty drop-in concepts for the live profile stats plate (`assets/stats.svg`),
all recoloured to one avatar-sampled palette and built on the Dec 2026 numbers
(42,228 npm downloads / 30d, 80,028 all-time, 6,734 contributions, 949 PRs).

Open `preview.html` in a browser to browse all twenty, including an in-situ
mock of this profile (dark + light) with a design switcher.

## Switch to one

These files are snapshots with Dec 2026 numbers baked in. To go live:

1. Pick a design below.
2. Copy it over `assets/stats.svg` on the `stats` branch (the branch the
   profile README image is served from), **or** port its layout into the
   generator script so the daily rebuild keeps the look with fresh numbers.

## Designs

| # | File | Look |
|---|------|------|
| 01 | `01-calm-decision.svg` | Decision summary, quiet hero + sparkline |
| 02 | `02-neo-brutalist-specimen.svg` | Hard borders, offset shadows, flat blocks |
| 03 | `03-liquid-glass.svg` | Frosted chips over blood-red fields |
| 04 | `04-swiss-spec-sheet.svg` | Grid spec sheet, dotted leaders |
| 05 | `05-terminal-tui.svg` | Amber-on-black terminal readout |
| 06 | `06-dopamine-pop-bento.svg` | Saturated rose-family blocks |
| 07 | `07-paper-editorial.svg` | Light newspaper, serif numerals |
| 08 | `08-mission-control.svg` | Dense ops grid, exception callouts |
| 09 | `09-mono-plus-signal.svg` | Grayscale + one blood accent |
| 10 | `10-contribution-river.svg` | Full-width 30-day area river |
| 11 | `11-eclipse-orbit.svg` | Orbital rings, starfield, planet peak |
| 12 | `12-blueprint.svg` | Engineering drawing, dimension lines |
| 13 | `13-vinyl.svg` | Record grooves, liner-note tracklist |
| 14 | `14-crt-broadcast.svg` | Blood-red phosphor, scanlines, timecode |
| 15 | `15-geological-strata.svg` | Core-sample bands, rust seam |
| 16 | `16-sonar-scope.svg` | Scope sweep (SMIL), blips |
| 17 | `17-constellation.svg` | Star chart, dashed course line |
| 18 | `18-risograph-duotone.svg` | Two-ink misregistration print |
| 19 | `19-gauge-bank.svg` | Cockpit arc gauges |
| 20 | `20-topographic.svg` | **Animated**: breathing contours, flowing outer ring, pulsing summit, film grain (SMIL, runs on GitHub) |

## Avatar palette

Sampled from the profile picture pixels, contrast-tuned for text:

- Warm black plate `#0E0A0B`, tile `#241A1E`, panel `#2E2226`
- Skin cream `#F3E3E0`, pale `#E3CFC9`, skin plate `#EFDCD6`
- Blood `#E06572`, deep red `#9E2B3C`, ember `#C96F5E`, rose `#C98A8E`
- Mauve dim `#B99FA3`; on light plates: ink `#221619`, dim `#6B4A4F`

Every text pairing passes WCAG contrast ≥ 4.5 on its background.
