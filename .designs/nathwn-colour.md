# nathwn colour — dissected from the profile picture

Single source of truth for colour in every nathwn12 design. Sampled from pixels,
not eyeballed. Copy the token table verbatim into new work; the palette checker
(`check_palette.py` discipline: tokens-only colours, WCAG text contrast ≥ 4.5)
is the enforcement gate.

## Source and method

- Artwork: full portrait by JEFFX ART, 1600×2000.
- GitHub avatar is a square crop of it. Matched by template search:
  **1239×1239 at offset (221, 60)**, mean abs error 5.99/255 — a near-exact match.
- All numbers below come from that matched crop at native resolution.
  The 460px GitHub avatar is a compressed derivative: its mean `#442D33`
  vs crop mean `#442E34` proves the match; its eye reads muted `#BD0C3F`
  where the true crop eye is `#F9054D`. Trust the crop values.

## Global anatomy

| Measure | Value |
|---|---|
| Mean colour | `#442E34` |
| Dominant bucket `#101010` | 14.8% of pixels |
| Luminance < 1.5% (near-black) | 48.3% |
| Luminance 1.5–5% (deep shadow) | 26.4% |
| Luminance 5–15% | 10.7% |
| Luminance 15–35% (mid skin/sky) | 9.5% |
| Luminance > 35% (highlights) | 5.1% |
| Mean saturation | 0.36 (desaturated overall) |

Three quarters of the picture lives below 5% luminance. Highlights are rare
and small: face light, cloud breaks, headband sheen, one eye.

Saturated-pixel hue families (saturation > 0.15), by wheel slice:

| Hue slice | Sampled pixels |
|---|---|
| 300–330° magenta-rose | 33,606 |
| 330–360° red-rose | 15,182 |
| 0–30° orange-red | 5,409 |
| 270–300° violet | 38 |
| 240–270° blue | 9 |
| 150–180° green-cyan | 1 |

Cool hues are effectively absent (48 of 54,245 saturated samples ≈ 0.1%).

## Region dissection

| Region | Mean | Brightest decile | Dominant bucket |
|---|---|---|---|
| Headband (red band) | `#502227` | `#F9726E` | `#201010` 30.4% |
| Hair and dark band | `#25181F` | `#4F343E` | `#101010` 17.6% |
| Face skin | `#6C4146` | `#B37874` | `#A06060` 12.8% |
| Eye surround | `#3E2029` | `#673541` | `#503030` 12.5% |
| Closed eye | `#693A43` | `#8E555A` | `#603040` 16.9% |
| Background sky/clouds | `#46343B` | `#D6B3B0` | `#201020` 31.2% |
| Clothing | `#1D1117` | `#301820` | `#101010` 86.3% |

Notes per region:

- **Headband** is two colours fighting: deep shadow red `#7E1F2F` (most
  saturated decile) under a coral sheen. Top-300 brightest red pixels mean
  `#FB8A81`; brightest single pixel `#FFA190`.
- **Hair** is the darkest large mass: mean `#25181F`, median luminance 0.8%.
  Highlights only reach `#4F343E`.
- **Face** is mauve-rose, never neutral skin: shadow mean `#6C4146`,
  lit planes `#B37874`. Even the brightest skin stays pink-grey.
- **Sky** carries the lightest large areas: cloud highlights `#D6B3B0`
  inside a `#201020` storm field.
- **Clothing** is near-flat black: 86.3% of pixels in one bucket, mean
  `#1D1117`. The thin red seam line is the only break.

## The two accents

Saturation in this picture is rationed to two small events:

1. **The eye.** Core mean `#F9054D`, hottest pixel `#FF044D` — vivid
   crimson-magenta at roughly 345°. A few hundred pixels in 1.5M.
2. **The headband sheen.** `#FB8A81` highlights over `#7E1F2F` shadow —
   coral, warmer and lighter than the eye.

Everything else sits at half that saturation or less. That scarcity is the
system: one hot focal point, one warm secondary, muted everything else.

## Palette tokens (use verbatim)

Derived from the sampled ranges above, nudged only where text contrast
required it. Dark-surface family first, light-plate family at the end.

| Token | Hex | Sampled source | Role |
| VOID | #0E0A0B | Clothing/hair black mass (`#101010` bucket) | Dark plate background |
| TILE | #25181F | Hair mean `#25181F` | Raised tile, strata band |
| PANEL | #2E2226 | Sky mid-shadow `#46343B` darkened | Raised panel on dark |
| LINE | #46343B | Sky mean `#46343B` | Hairlines, borders on dark |
| LINE2 | #693A43 | Closed-eye mean `#693A43` | Visible strokes, dim shapes |
| MAUVE | #B99FA3 | Skin shadow `#A06060` lightened for text | Dim text on dark |
| PALE | #E3CFC9 | Cloud highlight `#D6B3B0` lifted | Secondary bright text |
| CREAM | #F3E3E0 | Brightest skin/cloud mixes | Primary text on dark |
| BLOOD | #F9726E | Headband brightest decile `#F9726E` (crop) | Accent text/lines on dark |
| DEEPRED | #A81E3A | Eye core `#F9054D` muted toward `#7E1F2F` | Accent fills, bars, text on light |
| EMBER | #D96A5A | Headband coral mid-tones toward `#FB8A81` | Warm secondary accent/fill |
| ROSE | #B37874 | Face brightest decile `#B37874` (crop) | Mid fill, label accent |
| SKINPLATE | #EFDCD6 | Cloud highlight `#D6B3B0` lifted to a plate | Light plate background |
| INKPLATE | #221619 | Clothing mean `#1D1117` warmed | Text/borders on light |
| DIMLIGHT | #6C4146 | Face shadow mean `#6C4146` | Dim text on light |
| LINELIGHT | #C9ADA8 | Cloud highlight family `#D6B3B0` | Hairlines on light |

## Contrast proof (WCAG, text pairs actually used)

| Pair | Ratio |
|---|---|
| CREAM on VOID | 15.82 |
| CREAM on PANEL | 12.29 |
| PALE on VOID | 13.15 |
| MAUVE on VOID | 8.01 |
| MAUVE on PANEL | 6.23 |
| BLOOD on VOID | 7.18 |
| BLOOD on PANEL | 5.58 |
| ROSE on VOID | 5.49 |
| CREAM on DEEPRED | 5.80 |
| PALE on DEEPRED | 4.82 |
| INKPLATE on SKINPLATE | 13.27 |
| INKPLATE on EMBER | 5.15 |
| INKPLATE on ROSE | 4.89 |
| INKPLATE on BLOOD | 6.40 |
| VOID on EMBER | 5.77 |
| VOID on ROSE | 5.49 |
| DEEPRED on SKINPLATE | 5.45 |
| DIMLIGHT on SKINPLATE | 6.40 |
| BLOOD on INKPLATE | 6.40 |
| CREAM on TILE | 13.73 |
| MAUVE on TILE | 6.96 |
| VOID on SKINPLATE | 14.88 |
| CREAM on LINE | 9.30 |

Every approved pairing passes 4.5:1. BLOOD on SKINPLATE does not (2.1) —
on light plates use DEEPRED for accents, never BLOOD.

## Colour theory

- **Warm analogous harmony.** One wheel slice (300°→30°: magenta-rose,
  red, orange-red) carries the whole picture. Shadows lean magenta-maroon
  (`#201020`), never blue-grey. There is no complementary tension.
- **Value before hue.** The image reads first as a luminance structure:
  74.7% near-black mass, a mid mauve-rose field, 5.1% cream highlights.
  Hue is a whisper inside each value band.
- **Chiaroscuro focal point.** The single saturated event (the eye) sits
  inside the muted field, so the eye lands like a signal lamp. Imitate
  the rationing: one hot accent per piece, maximum, plus at most one
  warm secondary (EMBER/ROSE fills).
- **Uniform warm temperature.** Skin, sky, hair, and cloth all share the
  same mauve cast. Cool colour anywhere reads as contamination.

## Usage rules

1. Proportions: ~70% dark (VOID/TILE/PANEL), ~20% mids (LINE/LINE2/ROSE/
   MAUVE), 5–10% cream text/values, ≤5% BLOOD/DEEPRED focal accent.
2. Text on dark: CREAM, PALE, MAUVE, BLOOD only (proof table above).
3. Text on light: INKPLATE, DIMLIGHT, DEEPRED only.
4. Light plates derive from skin/cloud highlights (SKINPLATE), never
   pure white. Dark plates derive from clothing black (VOID), never
   blue-black.
5. No cool hues (no blue, green, cyan, violet accents), no neon, no
   saturation above the BLOOD/DEEPRED/EMBER family.
6. Grain/motion accents follow the same rationing: texture and animation
   tint from LINE2/MAUVE, never additive white lift over dark plates
   (design 20 lesson: white grain at 0.05 alpha visibly lightened the
   plate; mauve grain at ~0.03 keeps the dark).

## Provenance

Dissected 2026-12-23 from the matched 1239×1239 crop at (221, 60) of the
1600×2000 JEFFX ART portrait. Region means, buckets, luminance bands, hue
counts, headband `#FB8A81` and eye `#F9054D` probes are measured values from
that crop, not estimates. Tokens were first locked against the compressed GitHub avatar, then
recalibrated 2026-12-23 to the full-res crop values above: BLOOD is now the
headband's own brightest decile, DEEPRED sits between the true eye core
`#F9054D` and its shadow `#7E1F2F`, and TILE/LINE/LINE2/DIMLIGHT are exact
crop region means. Every token sits inside its sampled crop range.
