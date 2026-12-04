# Bugfix: small hand skips a finger on a whole step

Status: fixed (branch task/2b-fingering-fix). Confirmed failing before the fix with `timeout 300 npx vitest run`: P1 counterexample `["R","small",2,48,2]` and both P1 regressions. Passing after.

## 1. Current behavior (minimal repro)
```ts
assignFingering(line("R", [48, 50]), "R", "small", { n0: 2 }).fingers // { n0: 2, n1: 4 }
assignFingering(line("L", [55, 53]), "L", "small", { n0: 3 }).fingers // { n0: 3, n1: 5 }
```
With a small hand, a whole step from finger 2 or 3 jumps to f+2 (finger 4 or 5) instead of f+1. Medium and large hands are not affected.

## 2. Expected behavior
A 1 or 2 semitone step in the hand's direction from finger f in 2..4 uses finger f+1 for every hand size (RH up, LH down).

## 3. Unchanged behavior
- Wider intervals keep using wider finger pairs (a third or fourth can still skip a finger).
- Thumb-under in scales (C major RH still uses the thumb twice, with no crossing flag).
- All properties in `tests/core/fingering.test.ts` (every note fingered, chord order, determinism, larger hands never cost more, fixed fingers kept).

## 4. Root cause (`src/core/fingering/index.ts`)
- Lines 57-59: the comfortable span for adjacent fingers is `0.6 * natural(1, size)`. That is 1.8 semitones for small (REACH 12), so a whole step on f to f+1 costs 0.2.
- Line 62: `tooCompact` penalizes using more fingers than semitones only when `ad < |df|`. A whole step on f to f+2 (`ad = 2`, `df = 2`) costs 0 and wins.
- No cost term penalizes skipping fingers for a step, which is the "no needless finger skips" rule from T21.

### Actual root cause (confirmed)
As traced above. For a small hand, 2 to 3 on a whole step costs 0.2 (comfort excess of 2 - 1.8), while 2 to 4 costs 0, because `tooCompact` only fires when there are fewer semitones than finger steps.

### Fix
New weight `fingerSkip: 3` in `pairCost`: on a non-crossing step of 2 semitones or less, each finger skipped beyond the next one costs 3 (`fingerSkip * (|df| - 1)`). It is size-independent, so "larger hands never cost more" still holds. Wider intervals are unaffected.

## 5. Guarding test
- Property P1 in `tests/core/fingering-pbt.test.ts`.
- Regression examples: "P1 regression: RH small hand ..." and "P1 regression: LH small hand ...".
