# Bugfix: a note tied across a barline is read as two notes

1. **Current behavior.** `parseMusicXML` merges a `<tie type="stop"/>` note into the earlier note only inside one measure. Note positions are measure-relative there, so the continuation in the next bar (position 0) never matches. Repro: bar 1 ends with a half note C4 tied to a quarter C4 at the start of bar 2. Result: two notes. Found while converting the Clair de Lune excerpt: 46 notes were read back as 53.
2. **Expected behavior.** One note C4 that lasts for the half plus the quarter, starting in bar 1. The game asks for one press and one hold.
3. **Unchanged behavior.** Ties inside a bar, chords, voices, bar status and note ids for untied notes.
4. **Root cause.** `src/core/score/index.ts`, `parsePart`: the tie lookup `n.start + n.duration === start` compares positions within the current measure only. When nothing is found, the continuation is pushed as a new note.
5. **Guard.** `tests/core/score.test.ts`: the property "a note split anywhere into tied pieces, across barlines, reads back as one note", plus the Clair de Lune excerpt reading back with exactly 46 notes.
