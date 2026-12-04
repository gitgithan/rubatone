# Bugfix: hand drifts out of five-finger position inside a small window

Status: fixed (branch task/2b-fingering-fix). Confirmed failing before the fix: P2 counterexample `["R","medium",51,[2,3,1]]` and the C-E-D regression. Passing after.

## 1. Current behavior (minimal repro)
```ts
assignFingering(line("R", [60, 64, 62]), "R", "medium").fingers // { n0: 1, n1: 3, n2: 1 }
```
C-E-D is fingered 1-3-1. The thumb plays both C and D, so the hand moves even though all the notes fit under five fingers.

## 2. Expected behavior
When a monophonic passage fits in a 4-semitone window and its thumb note is white, the fingers follow pitch order: higher pitch means a higher finger for RH and a lower finger for LH. Here that gives 1-3-2.

## 3. Unchanged behavior
- A black thumb note in the window may still be avoided by a 3-1 thumb crossing (accepted chromatic fingering, outside P2's domain).
- Passages wider than the window may still use thumb-under and hand shifts.
- All properties in `tests/core/fingering.test.ts`.

## 4. Root cause (`src/core/fingering/index.ts`)
- Lines 116-128 (`transition`) and 31-63 (`pairCost`): costs depend only on consecutive notes. The hand position has no memory, so 3 to 1 down a whole step costs 0 (lines 57-62: `ad = |df| = 2`, within comfort), the same as 3 to 2.
- Lines 146 and 155: ties go to the first state in order (`t < best`, `prev[i] < prev[bi]`), and finger 1 comes first. So among equal-cost paths, the one that moves the thumb wins.

### Actual root cause (confirmed)
As traced above: a first-order Viterbi has no memory of hand position. Two attempts that stayed first-order or only looked two notes back did not fix it. A per-pair penalty (fingerSkip) fixed C-E-D but not `[53,54,52]`, and a second-order drift penalty (same finger, different pitch two notes later) still failed on `[53,55,54,52]` (F-G-F#-E fingered 1-3-2-1: the thumb returns three notes later). Position drift is a property of the whole window, not of note pairs.

### Fix
`buildSegments` / `windowSegment` in `src/core/fingering/index.ts`. The search now runs over segments. A five-finger window is a run of 3 or more consecutive single notes within 4 semitones (`WINDOW_SPAN`) whose thumb note (lowest RH, highest LH) is white. It is searched as one Viterbi step whose options map the distinct pitches to fingers in pitch order (at most C(5,k) options), so the hand cannot move or cross inside it. Fixed fingers filter the options; if none is left, the notes fall back to the normal search. All other groups are one-group segments, as before. Windows are found greedily from the left, independent of hand size, so the cost monotonicity property is kept.

Known trade-off: inside a longer passage the greedy windows also forbid a thumb crossing within a 4-semitone run (for example RH descending G-F-E then D-C gets 3-2-1 then a crossing, instead of 2-1 then 3-2-1). Both have one crossing and the C major scale example is unchanged.

## 5. Guarding test
- Property P2 in `tests/core/fingering-pbt.test.ts`.
- Regression example: "P2 regression: RH medium C-E-D stays in five-finger position".
