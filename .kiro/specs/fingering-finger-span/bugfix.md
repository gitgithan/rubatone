# Bugfix: fingerings that no hand can play (octave on 3-5, 5-2, finger 5 above the thumb)

Status: fixed. P5, P6, P7 failed before the fix (random inputs and the demo pieces) and pass after.

## 1. Current behavior (minimal repro)
Moonlight Sonata mvt 1 (`public/examples/moonlight_sonata_mvt1.musicxml`), left hand, layer 4:

| Bars | Notes | Fingering before the fix |
|------|-------|--------------------------|
| 4, large hand, 2nd chord | G#1+G#2 (32+44, an octave) | 5-3 (finger 3 on the upper note) |
| 2-3, small and medium hand | octaves 35+47, 30+42 | 5-2 |
| 5, all hands | 52 then 56 then 61 | 52 on finger 1, 56 and 61 on finger 5 (finger 5 above the thumb) |

Minimal repro with the public API:
```ts
assignFingering([mk("a","L",32,0), mk("b","L",44,0)], "L", "large") // an octave, large hand
```
The search may pick 5-3 here.

## 2. Expected behavior
- Two notes played together or in succession never span more semitones than the practical maximum of their finger pair for the hand size. A pair that cannot satisfy this is flagged `stretch` (or `shift` for a hand move).
- For chords the practical maximum is a hard limit. If no finger assignment satisfies it, the search falls back to all assignments and flags `stretch`.
- An octave dyad is fingered 1-5 (1-5 or 1-4 for a large hand).
- In the left hand, a higher note at the same time never has a higher finger than a lower note. A higher finger on a higher pitch in consecutive single notes is a crossing: it is flagged `crossing`, except a thumb crossing with finger 2, 3 or 4 (the normal scale crossing).

## 3. Unchanged behavior
- P1 to P4 in `tests/core/fingering-pbt.test.ts` and every test in `tests/core/fingering.test.ts`, with one fixture exception (see section 5).
- Larger hands never cost more.
- Windows (`windowSegment`), step-skip, shift and thumb-on-black rules.
- Thumb-under and finger-over-thumb with fingers 2-4 stay unflagged.

## 4. Root cause (`src/core/fingering/index.ts`)
- `natural(df, size) = REACH[size] * df / 4` is linear in finger distance. 3-5 (df 2) may span REACH/2 + 2 = 8 semitones on a medium hand, and 2-5 (df 3) 10.5. Real hands are not linear: the thumb pairs span far more than any other pair.
- `chordCost` only charged a soft cost for the outer pair of a chord, with a +2 allowance, and never looked at inner pairs. The total reach was the only hard-ish limit (40 per semitone), so an octave on 5-3 or 5-2 cost little compared with the thumb-on-black cost of 1-5.
- `pairCost` treated finger 5 crossing the thumb like thumb-under 2-4 (cost 2 + 2, no flag), so a repeated thumb note looked worse than a 5 above the thumb.

## Span table (medium hand, semitones)
Same style as Parncutt, Sloboda, Clarke, Raekallio, Desain (1997), "An ergonomic model of keyboard fingering": per finger pair a comfortable and a practical maximum span. I could not check their published table offline, so these are engineering values, constrained by the checks below rather than copied.

| Pair | Comfortable | Practical max |
|------|------------:|--------------:|
| 1-2 | 8 | 10 |
| 1-3 | 10 | 12 |
| 1-4 | 11 | 13 |
| 1-5 | 12 | 14 |
| 2-3 | 3 | 4 |
| 2-4 | 5 | 6 |
| 2-5 | 7 | 9 |
| 3-4 | 2 | 3 |
| 3-5 | 4 | 6 |
| 4-5 | 2 | 3 |

Changed from the request: 3-5 practical max is 6 (not 5) and 2-5 is 9 (not 8). C-E-G-C (60 64 67 72) on 1-2-3-5 is a common chord with a 5-semitone 3-5 span and an 8-semitone 2-5 span. With the requested values the small hand (x0.85) would fall to 4 and 7, flag the chord, and break `chord stretch flags depend on hand size` in `tests/core/fingering.test.ts`. Small hands play this chord, so the table is widened rather than the test.

Checks used to justify the numbers:
- Monotone in finger distance on each row and column (1-2 <= 1-3 <= 1-4 <= 1-5, 2-3 <= 2-4 <= 2-5, 3-4 <= 3-5).
- Triangle bound: each outer pair is at most the sum of its inner pairs (2-5 9 <= 2-3 + 3-5 = 10, 2-4 6 <= 4 + 3, 3-5 6 <= 3 + 3).
- Octave (12): within the practical max only for 1-3, 1-4, 1-5 (medium). Small hand (rounded x0.85): 1-5 = 12 only, so small hands must use 1-5. The comfortable column makes 1-5 the only comfortable medium octave and 1-4 the first comfortable one for the large hand (11 x 1.15 = 12.65), so P6 can hold through cost.
- Hand size scales both columns: small x0.85, large x1.15. Practical maxima are rounded to whole semitones; comfortable values are not rounded. Thresholds never fall as the hand grows, so costs never rise and the hard-limit sets nest (the monotone-cost property holds).

## 5. Guarding tests
- P5, P6, P7 in `tests/core/fingering-pbt.test.ts`, run on random inputs, the three demo pieces and `tests/fixtures`.
- Regression: Moonlight bars 2-5 left hand.
- Fixture change: in "chord stretch flags depend on hand size" the wide chord 60 64 67 76 becomes 60 64 67 73. The old chord has a 9-semitone gap between its top two notes. Only 1-x pairs and 2-5 reach 9, and with four notes the top pair is never 2-5, so even a large hand could not play it unflagged. The new chord keeps the intent (small flagged, large not).

## 6. Results
Before the fix: P5, P6 and P7 failed on the pieces (e.g. `moonlight L1 R small bar 1: 64:5 56:2 span 8 > 7`, `octave 35+47 fingered 2-5`) and on random inputs.

Fix (`src/core/fingering/index.ts`):
- `REACH` and `natural()` replaced by `SPAN` (comfortable and practical max per finger pair), `maxSpan`, `comfortSpan`, scaled x0.85 / x1.15.
- `statesFor` drops chord states where any pair exceeds its practical max. If none fits, all states stay, `chordCost` charges 40 per excess semitone and flags `stretch`.
- `chordCost` charges 60 per semitone beyond the comfortable span, for every pair in the chord. This is what makes an octave 1-5 (1-4 large) instead of 1-4 or 1-3. Weights below 60 lost to transition costs on random input (a large-hand octave 1-3 between two single notes).
- `pairCost`: single notes use the same table (flag `stretch` above the practical max). Finger 5 against the thumb is charged and flagged as a crossing.
- `transition`: a chord next to a single note is compared with the chord note nearest in pitch, not with both outer notes. Comparing 37:5 with 56 (19 semitones) made 5-above-thumb look cheap in Moonlight bar 5.

Moonlight left hand, layer 4, bars 1-6 (pitch:finger, low to high):

| Bar | Small before | Small after | Large before | Large after |
|-----|--------------|-------------|--------------|-------------|
| 1 | 37:4+49:1 | 37:5+49:1 | 37:4+49:1 | 37:4+49:1 |
| 2 | 35:5+47:2 | 35:5+47:1 | 35:5+47:2 | 35:5+47:1 |
| 3 | 33:4+45:1, 30:5+42:2 | 33:5+45:1, 30:5+42:1 | same as small | 33:4+45:1, 30:5+42:1 |
| 4 | 32:4+44:1, 32:5+44:1 | 32:5+44:1 twice | 32:4+44:1, 32:5+44:3 | 32:4+44:1, 32:5+44:1 |
| 5 | 37:5+44:3+49:2+52:1, 56:5, 61:5 | same chord, 56:3, 61:1 | same chord, 56:5, 61:3 | same chord, 56:3, 61:1 |
| 6 | 36:5+44:3+48:2 | 36:5+44:2+48:1 | 36:3+44:2+48:1 | 36:5+44:2+48:1 |

Medium hand matches small after the fix (before: 5-2 octaves in bars 2-3 too).

Open point: bar 5 chord 37+44+49+52 spans 15 semitones with 4 notes. Small hand (max 12 on 1-5) flags `stretch`, as before.

Tests: `npx vitest run` 12 files, 99 tests pass (94 before this work: 3 new properties P5-P7 and 2 regression examples added). `npx tsc --noEmit` clean.
