# Bugfix: same-finger octave leap is not flagged as a shift

Status: fixed (branch task/2b-fingering-fix). Decision (a) taken by the user: flag a same-finger leap of an octave or more. R4.3 reworded. Confirmed failing before the fix: P3 counterexample `["R","small",48,[1,12,0]]` and the P3 regression. Passing after.

## 1. Current behavior (minimal repro)
```ts
const r = assignFingering(line("R", [60, 72, 74, 76, 77, 79]), "R", "small");
r.fingers // n0: 1, n1: 1, then 2 3 4 5
r.flags   // no "shift" flag on n1
```
The thumb jumps exactly an octave (12 semitones) and the jump is not flagged. A medium or large hand plays 1-5 and then crosses the thumb, so only small hands are affected.

## 2. Expected behavior
A leap of 12 or more semitones played by the same finger is flagged `shift`, so the learner sees the hand jump before playing.

## 3. Unchanged behavior
- Leaps of 13 or more semitones stay flagged as they are now.
- Leaps under 12 semitones are not flagged as a shift.
- All properties in `tests/core/fingering.test.ts`.

## 4. Root cause (`src/core/fingering/index.ts`)
- Line 38: `if (ad > 12)` adds the shift cost and flag only for leaps over an octave. At exactly 12, line 43 charges `sameFingerMove` (8) but adds no flag.

## Decision needed
R4.3 says "a hand shift larger than an octave", which matches line 38. The T21 property says "12+". Pick one:
- (a) Flag a same-finger leap of 12 or more semitones, since any same-finger leap of that size moves the hand. This needs an R4.3 wording change.
- (b) Keep R4.3 as written and change P3 to `> 12`.

### Actual root cause (confirmed)
As traced above: `if (ad > 12)` excluded exactly 12.

### Fix
`pairCost` now applies the shift cost and flag when `ad > 12 || (ad === 12 && df === 0)`. At exactly 12 the added cost is `shift` (6) plus 0 per semitone. Octaves on different fingers (for example 1 to 5 on a large hand) are still not flagged. R4.3 now reads "a hand shift of an octave or more on the same finger, or larger than an octave, between consecutive notes".

## 5. Guarding test
- Property P3 in `tests/core/fingering-pbt.test.ts`.
- Regression example: "P3 regression: RH small octave leap 60 -> 72 ...".
