# Bugfix: melodic fingering on the new demo pieces (opening leap, neighbour-tone figure, hand-size noise)

Status: fixed. P8, P9, P10 and the three regression examples failed on the old code (6 failures) and pass after. Also passes 1500 runs with seed 777.

## 1. Current behavior (minimal repro)
Found while checking the sheet of `public/examples/minuet_in_g.musicxml` and `chopin_nocturne_op9_2.musicxml` (layer 4, both hands).

| # | Piece, hand | Notes | Fingering now | Editions |
|---|-------------|-------|---------------|----------|
| 1 | Minuet in G, RH, medium and large | D5 G4 A4 B4 C5 D5 G4 G4 | 2 1 2 3 4 5 1 1 (small: 3 1 2 3 4 5 1 1) | 5 1 2 3 4 5 1 1 (the hand covers the position G-D) |
| 2 | Nocturne, RH, medium | G5 F5 G5 F5 Eb5 Bb4 | 2 1 2 1 4 2 (small 4 3 4 3 2 1, large 5 4 5 4 3 2) | 3 2 3 2 1 ... or 4 3 4 3 ... |
| 3 | Nocturne, all layer-4 notes | small vs large hand | 52 of 124 notes get a different finger | differences only where reach matters |

Case 3 example: bar 1, left hand, second Eb2 (the bass of the arpeggio Eb2 G3 Eb4 Bb3 Eb4 G4): small 4, medium 3, large 5. The note is a hand relocation after a leap of 12+ semitones, so no hand size can reach it from the previous note. The finger should not depend on size, and a bass note on finger 3 is wrong for every size.

Minimal repros:
```ts
assignFingering(line("R", [74, 67, 69, 71, 72]), "R", "medium")      // D5 G4 A4 B4 C5 -> 2 1 2 3 4
assignFingering(line("R", [79, 77, 79, 77]), "R", "medium")          // G5 F5 G5 F5 -> 2 1 2 1
fingerScore(nocturneLayer4, "small") vs fingerScore(nocturneLayer4, "large")  // 52 of 124 differ
```

## 2. Expected behavior
1. A melodic leap of 5-7 semitones that starts a phrase (first group, or after a rest) puts the hand in a five-finger position on the leap: the lower note of the leap gets the thumb and the upper note finger 5 in the right hand, mirrored in the left hand. This holds when the notes that follow stay inside the leap's range (G-D in the Minuet) and the thumb note is a white key.
2. A repeated neighbour-tone figure X-Y-X-Y (two pitches within 2 semitones, at least four notes) is not fingered with the thumb on either pitch.
3. Where every move is a step of 0-2 semitones, or a hand shift of more than 12 semitones, hand size does not change the fingering. A shift leaves the hand free to land anywhere, so no size gains from a finger pair that reaches further across a gap that no pair reaches.

## 3. Unchanged behavior
- P1-P7 in `tests/core/fingering-pbt.test.ts` and every test in `tests/core/fingering.test.ts`, including `larger hands never cost more`.
- Five-finger windows of 4 semitones (`windowSegment`), step-skip, thumb-on-black, octave 1-5 and finger-span rules.
- Thumb-under scale crossings stay unflagged.

## 4. Root cause (`src/core/fingering/index.ts`)
1. The search is first-order. `pairCost` for D5 to G4 sees one pair: 1-2 on 7 semitones is within comfort (8) and costs 0, same as 1-5. The following notes only reward 2-3-4, so the hand is placed one finger too high. A five-finger position over a leap is a property of the whole phrase, not of one pair (L-16).
2. G F G F is a 4-note, 2-pitch window. All finger pairs `(a, b)` with `a < b` cost the same inside it. The thumb pair (1-2) wins on the tie and on the notes that follow (Eb Bb in descending steps). Nothing says "the thumb does not alternate on a neighbour tone".
3. `pairCost` charges the span of the chosen finger pair even on a shift (`ad > 12`): `naturalExcess * (ad - maxSpan)`, plus `comfortExcess`. `maxSpan` and `comfortSpan` depend on hand size, so for the same gap each size ranks finger pairs differently, though no pair reaches. Also the comfortable span of 3-4 and 4-5 is scaled down for a small hand (2 x 0.85 = 1.7), so a whole step on neighbouring fingers counts as a stretch for small hands only.

## 5. Guarding tests (`tests/core/fingering-pbt.test.ts`)
- P8: a leap of 5-7 semitones that starts a line, with the following notes inside its range and a white thumb note, is fingered 1 and 5 on the leap.
- P9: a repeated neighbour-tone figure X-Y-X-Y within 2 semitones never uses the thumb.
- P10: for lines whose moves are steps of 0-2 semitones or shifts, small, medium and large hands give the same fingering.
- Regression examples: Minuet bar 1 right hand, Nocturne bar 1 right hand G-F-G-F-Eb-Bb, Nocturne bar 1 left-hand bass.

## 6. Results
Fix (`src/core/fingering/index.ts`):
- `positionSegment`: leap position at a phrase start (new search unit, like `windowSegment`). Options keep the thumb note on finger 1 and the other leap note on finger 5, and the run stops before a note outside the leap's range or a sixth distinct pitch.
- `windowSegment` / `mapSegment`: options carry an extra cost, `figureThumb` (10) per pitch of an X-Y-X-Y figure that takes the thumb. `figureSegment` handles the same figure when no window holds it (black thumb note, for example G-F-G-F-Eb): fingers 2-5 only.
- `pairCost`: on a shift (more than 12 semitones, or 12 on the same finger) the span costs, the same-finger cost and the hand size are dropped. The pairs are ranked on a medium hand, and the landing finger leans to the far finger in the direction of travel (`landFar`). Crossings are still charged and flagged, so P7 holds.
- `comfortSpan`: floor of 2 semitones (never above the unscaled value), so a whole step on 3-4 or 4-5 costs nothing for any size.
- `leapSpread`: a leap of 5 semitones or more prefers about one finger per 3 semitones, not scaled by size. This breaks ties the same way for every size.

First two bars, layer 4 (pitch name = finger). Minuet in G, right hand, bar 1 (all sizes, before: medium and large 2 1 2 3 4, small 3 1 2 3 4):

| Hand size | Before bars 1-2 | After bars 1-2 |
|-----------|-----------------|----------------|
| small | D5=3 G4=1 A4=2 B4=3 C5=4 D5=5 G4=1 G4=1 | D5=5 G4=1 A4=2 B4=3 C5=4 D5=5 G4=1 G4=1 |
| medium, large | D5=2 G4=1 A4=2 B4=3 C5=4 D5=5 G4=1 G4=1 | same as small after |

Minuet left hand is unchanged (G3=4 B3=2 D4=1 A3=3 B3=2 for every size).

Nocturne right hand, bar 1 (G5 F5 G5 F5 Eb5 Bb4), then bar 2:

| Hand size | Before | After |
|-----------|--------|-------|
| small | 4 3 4 3 2 1 / 4 1 5 1 3 2 1 | 5 4 5 4 3 1 / 4 1 5 1 3 2 1 |
| medium | 2 1 2 1 4 2 / 5 1 5 1 3 2 1 | 5 4 5 4 3 1 / 3 1 5 1 3 2 1 |
| large | 5 4 5 4 3 2 / 5 1 4 1 3 2 1 | 5 4 5 4 3 2 / 5 1 5 3 5 4 3 |

The thumb no longer plays the neighbour tone. The search chooses 5-4-5-4 and then 3 on Eb5 (a finger per step down), not the 3-2-3-2 or 4-3-4-3 named in the report. Among the thumb-free pairs it takes the lowest cost, and I did not trace why 5-4 wins; P9 only requires that the thumb is absent.

Nocturne left hand, bar 1, the arpeggio Eb2 G3 Eb4 Bb3 Eb4 G4:

| Hand size | Before | After |
|-----------|--------|-------|
| small | 5 5 1 5 2 1 (second one: 4 4 1 5 2 1) | 5 5 1 5 2 1 (second: 5 5 1 5 2 1) |
| medium | 5 5 1 4 2 1 (second: 3 3 1 5 2 1) | 5 5 1 4 2 1 (second: 5 5 1 4 2 1) |
| large | 5 5 2 4 2 1 (second: 5 5 2 5 2 1) | 5 5 2 4 2 1 (second: 5 5 2 4 2 1) |

The bass Eb2 is finger 5 for every size. Small and large hands still differ on Bb3 (5 against 4) and Eb4 (1 against 2), which are reach choices: 2-4 over 5 semitones and 2-5 over 8 semitones cost more on a small hand.

Small against large hand on the Nocturne, layer 4: 52 of 124 notes differ before, 42 after. On the Minuet, 2 of 49 before, 1 after. The remaining differences sit on 5-8 semitone leaps where a pair's comfortable span depends on the hand. P10 does not claim more than steps and shifts.

Tests: before the fix, 6 new tests failed (P8, P9, P10, three regression examples) and the rest passed. After: `npx vitest run` 15 files, 139 tests pass; `npx tsc --noEmit` clean.

Open points:
- A leap of 5-7 semitones in the middle of a phrase (no rest before it) is still decided by the pair costs.
- The figure rule has no exception for a thumb note that the hand needs at the end of a position. A figure inside a longer scale run takes the thumb only through a window option that pays 10.
