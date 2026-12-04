# Bar repair: inexact repairs, no under-full repair, pickup placement, missing triplets

Source: `docs/reviews/wave1-contract-auditor.md` findings F6, F7, F10, F17. Requirement R1.2.
Line numbers refer to `src/core/bars/index.ts` before this fix.

## 1. Current behavior
- F6: `fixVoice` falls back to candidates that end early (`:35`, accepted when `e <= expected` at `:28`) when no exact fit exists, and a unique one is applied. The bar is then marked `repaired` with `written = expected` (`:90`) although its notes do not reach the bar end.
  Repro (by reading the code, not run as a failing test): any over-full voice where no shortening fits exactly and exactly one shortening ends below the bar, for example a note longer than the smallest standard duration but shorter than the next one, in a bar that overflows by more than that gap. The bar comes out `repaired` with `written = expected`.
- F7: only shortening exists. A bar of one half note misread as a quarter (status `needs-review` from the parser, notes end at 3 beats of 4) is never lengthened. Also `:75` keeps every bar that the parser flagged `needs-review` as `needs-review`, even when the over-long fix succeeded, so the parser-to-repair path never produced `repaired`.
- F10: a short first bar (pickup, status `ok`) keeps its notes at offset 0 while `cursor += bar.expected` (`:92`) moves the next bar a full bar later. The pickup sounds at the start of the bar with a gap before bar 2.
- F17: `STANDARD_DURATIONS` (`:5-8`) lacks triplet quarter (`2*PPQ/3`) and triplet sixteenth (`PPQ/12`).

## 2. Expected behavior
- A bar is `repaired` only if its notes end exactly at the bar end (`start + expected`) and no note leaves the bar.
- A `needs-review` bar with exactly one plausible fix is `repaired`: a unique single-note shortening (over-full) or lengthening (under-full) that makes the notes end exactly at the bar end. If no lengthening fits, a unique insertion of one standard-length rest between two notes of a voice is used. Two or more fixes, or none, leave the bar `needs-review`.
- A short first bar with status `ok` is a pickup: its notes are moved to the end of bar 1, so bar 2 starts right after them.
- Triplet quarter and sixteenth durations are standard.

## 3. Unchanged behavior
- Bars that already add up are returned unchanged and stay `ok`; repair is idempotent.
- Short non-first bars with status `ok` are a trailing rest and stay `ok`.
- No notes are created, deleted or mutated in the input; bar starts are running sums of `expected`.
- Ambiguous over-full bars are `needs-review` and their notes are clamped into the bar.

## 4. Root cause
- F6: `fixVoice` ends with `exact.size > 0 ? exact : all candidates` (`:35`), and the filter at `:28` only rejects over-long candidates.
- F7: no lengthening or rest candidates exist, and `:75` forces `needs-review` from the input status regardless of a successful fix.
- F10: `repairBars` advances `cursor` by `expected` (`:92`) but never moves the notes of a short first bar.
- F17: the list at `:5-8` was incomplete.
`score/index.ts` needed no change: the parser already marks the short first bar `ok` and `repairBars` is where the bar is re-timed.

## 5. Guarding tests (`tests/core/bars.test.ts`)
Properties (fast-check, fixed seed):
- a bar reported `repaired` has notes ending exactly at the bar end, none outside it;
- an under-full `needs-review` bar with exactly one plausible fix is repaired to that fix;
- bars that already add up are unchanged, and repair is idempotent;
- `parseMusicXML` then `repairBars` on every `tests/fixtures/*.musicxml` never gives a `repaired` bar that does not add up;
- a pickup bar's notes end at the bar end and the next bar's notes keep their offsets.
Examples cover the triplet durations.
