# Simile triplets: unmarked triplets read as plain eighths

Bug report: "the software doesn't seem to play triplets properly" on PDFs read by homr.

## 1. Current behavior
Printed editions mark the triplet "3" on the first bars only and expect the reader to continue (simile). homr reads the unmarked figures as plain eighths, so a voice runs 3/2 of its bar.
Minimal repro (`tests/core/bars-simile.test.ts`, "reads twelve plain eighths in 4/4 as four triplet groups"): one bar of 4/4 holding twelve eighths (`PPQ/2` each) in one voice. `repairBars` gives `needs-review`. `fixVoice` only tries single-note shortenings, and none makes a 6-beat voice fit in 4 beats, so the notes past the bar end are clamped onto the last tick of the bar and sound squeezed together.

## 2. Expected behavior
When a voice (same hand and voice number) ends at exactly 3/2 of the bar length, and every offset and every duration of that voice is divisible by 3 after doubling (integer ticks) and every scaled duration is in `STANDARD_DURATIONS`, the voice is read as triplets: every offset and duration times 2/3. The bar is `repaired`, notes keep their order and pitches, and twelve eighths in 4/4 sit a third of a beat apart.

## 3. Unchanged behavior
- Bars that fit are unchanged and stay `ok`.
- A voice that overruns by any other factor, or by 3/2 with a note whose scaled duration is not standard (for example three half notes in 4/4), is not scaled. The single-note fixes, the F6 exactness rule and the clamp of `needs-review` bars apply as before.
- Each voice is judged alone; voices that fit are not scaled when another voice of the same bar is.
- Repair stays idempotent, creates and deletes no notes, and does not mutate its input.

## 4. Root cause
`repairBars` (`src/core/bars/index.ts`) has no candidate that changes the whole voice. A missing "3" over many notes is a change of every duration at once, so no single-note shortening reaches the bar end.

## Finding that differs from the diagnosis
The diagnosis said bar 2 of `tests/fixtures/moonlight-line1-homr.musicxml` is a voice of plain eighths that runs exactly 3/2 of the bar. Parsing the fixture shows otherwise (bar 48 units at divisions 12):
- accompaniment (voice 2): nine eighths of 6 units, three groups, ends at 54/48 = 9/8 of the bar. homr dropped the fourth group;
- melody (voice 1): a dotted quarter, a dotted eighth and a sixteenth at offsets 0, 36, 54, ends at 57/48.
Neither voice is a 3/2 overrun, so the rule below does not apply to bar 2 and it stays `needs-review`. Reading it correctly needs the missing triplet group, which is an OMR miss, not a simile problem. The fixture test asserts that nothing is scaled there.

## 5. Guarding tests (`tests/core/bars-simile.test.ts`, fast-check, fixed seed)
- a voice that overruns by exactly 3/2 is scaled by 2/3, bar `repaired`, order and pitches unchanged, other bars untouched, idempotent;
- bars that fit, or overrun by any other factor, are not scaled;
- examples: three halves in 4/4 are not scaled; twelve eighths become four triplet groups; the fixture's bar 2 is not guessed.
