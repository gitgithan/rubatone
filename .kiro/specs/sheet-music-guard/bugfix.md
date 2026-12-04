# Sheet-music guard (R12): false refusals of real music

Detectors: `findStaves` in `src/core/staves/index.ts` and `find_staves` in `services/omr/pages.py`
(used by `PdfPicker.tsx` before upload and by `read_page` before homr).

## 1. Current behavior (before the fix), minimal repros
- **Beam hanging from a line.** Rows 100..: lines at 24 px spacing, 2 px thick, darkness 0.85; a 5 px beam at 0.5 touching the second line
  makes one run of 7 rows, over the 6 px limit, so that line vanishes and the staff is refused (0 staves). Fixture `beam_touching_line`.
- **Short last system.** Five lines covering 33% of the page width (darkness 0.33, under the 0.4 minimum): 0 staves. Fixture `short_last_system`, 150 dpi variant.
- **Lightly skewed scan.** A 1240 px wide staff rotated by 0.1-0.5 degrees drops 2-11 px across the page, so each 1-2 px line is spread over
  several rows, none reaches 0.4: 0 staves (`test_property_a_lightly_skewed_scan_is_not_refused`).
- Beam inside the staff darker than 0.4 (a wide beam on a 0.95-wide staff) added a sixth "line" between the five: refused.

## 2. Expected behavior
k printed staves are counted as k. Text, photos, ruled paper, tables with 6+ rules, blank pages with scanner shadow give 0.

## 3. Unchanged behavior (guarded by the existing and parity tests)
Black boxes, 4-line staves, 6+ equal rules, and any row darkness under 0.3 give 0; exact 6 px lines count, 7 px do not; the Moonlight
crop (fainter beam one space under the staff) counts 1. Noise up to 0.3 never makes a staff (`tests/core/staves.test.ts`).

## 4. Root cause
The detector turned each row into line or not-line with one fixed threshold and one fixed run length, assuming perfectly level, isolated lines
that span most of the page. Real printing breaks each assumption: a beam merges with a line, a short system is narrow, a tilt smears a line over rows.

## 5. Fix (both detectors, same algorithm)
- A thick run is a line if its darkest rows (>= 0.8 of the peak) are thin and every other row of the run is at most 0.7 of the peak. A uniform black box still fails.
- Lines from 0.32 of the page width (0.8 of the 0.4 minimum) count, but only as a whole staff of five equally dark lines (within 15%) with rows between them at most 0.6 of that darkness. Isolated rows at 0.25-0.3 never do.
- A mark under 0.7 of the strength of strong lines on both sides, within 3 maximum spaces, is a beam inside the staff and is ignored. A mark with a strong line on one side only is kept, so header/footer rules cannot hide the strokes of a text page (found by the text property while writing this fix).
- Deskew: `rowDarknessDeskewed` / `row_darkness_deskewed` tries tilts up to 1 degree in 0.05 steps and keeps the sharpest row profile; level wins unless beaten by 5%. `PdfPicker` and `staves_in_png` use it.

## 6. Guards
- Fixture `tests/fixtures/staves-cases.json`, read by `tests/core/staves-parity.test.ts` and `services/omr/test_staves_guard.py`.
- fast-check: `tests/core/staves-guard.pbt.test.ts`. hypothesis: `services/omr/test_staves_guard.py` (music with beams, short systems, skew; ruled paper, text, photos, shadow, image-path noise).

## Known limits (accepted, not bugs)
- A table with 4 rows (5 equal rules) has the same row darkness as one staff (`table_4_rows`). homr then finds no notes and `keep_readings` refuses it.
- A staff narrower than a third of the page is refused: lowering the threshold further admits the noise that `tests/core/staves.test.ts` forbids.
- Skew beyond 1 degree is not levelled.
