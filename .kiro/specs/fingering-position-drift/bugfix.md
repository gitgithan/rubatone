# Bugfix: hand drifts out of five-finger position inside a small window

Status: draft. Found by T21 property P2 through a hand trace of the cost function. The test run did not happen in that session because shell execution was not approved. Confirm with `timeout 300 npx vitest run tests/core/fingering-pbt.test.ts`.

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

## 5. Guarding test
- Property P2 in `tests/core/fingering-pbt.test.ts`.
- Regression example: "P2 regression: RH medium C-E-D stays in five-finger position".
