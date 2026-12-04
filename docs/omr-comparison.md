# Reading accuracy: homr vs Audiveris

Test score: a three-page printed piano arrangement (41 bars; not in the repo, as it is under copyright). Both engines read the same PDF; each reading was scored with this repo's own parser and bar repair.

| | homr 0.7.1 | Audiveris 5.11 |
|---|---|---|
| Bars needing review after bar repair | 13 of 42 (31%) | 6 of 42 (14%) |
| Bar 33: a 22-note run under an 8va line | 13 notes, scrambled; spilled into bar 34 | 34 right-hand notes kept in the bar |
| 8va lines recognised | 0 | 3 |
| Bar 36, left hand | 5 notes | 0 notes (lost) |
| Final bar | split in two | split in two |
| Time for 3 pages | about 47 s (one container per page) | about 32 s (one 4-core container) |

Findings so far:
- Neither engine wins everywhere, so the service should read each line with both and keep the better reading (`choose_reading` in `services/omr/pages.py`, with tests).
- Bugs found in the readers: homr has no notion of irregular groups such as a 22-note run or of 8va lines; Audiveris sometimes drops a whole staff in a bar; both split the final bar.
- A scoring lesson: counting bars that do not exactly fill is wrong for Audiveris, which leaves out a second voice's trailing rests (valid MusicXML). The scorer now counts a bar as bad when a voice overruns or when a staff's longest voice stops short.

Reproduce: run Audiveris unmodified on Modal from its Ubuntu 24.04 .deb. Extract it with `dpkg-deb -x` (its post-install script fails without a desktop) and add `libgtk-3-0t64`, which it loads even in `-batch` mode. Then run `Audiveris -batch -export -output out page.png`. Not yet done: per-line comparison, wiring Audiveris into the service, and this write-up's final numbers.

## Result: tried in the service, then switched off (cause not established)

Both engines ran in parallel on every line and `choose_reading` kept the one whose bars add up best. It was deployed, and then switched off (`USE_AUDIVERIS = False`) after the user reported many wrong notes on their own scan of the Mulan score.

What is known:
- **The chooser measures time, not pitch.** It counts bars whose voices add up to the time signature. A reading can fill every bar and still have wrong notes. So "fewer bars needing review" was never evidence of better accuracy, and the first version of this page overclaimed.
- **A bug in my own check, corrected.** I first reported that the two engines agreed on only 52% and 31% of pitches. That was wrong: homr writes `<alter>` after `<octave>`, and my quick script dropped it. With the app's own parser (`parseMusicXML`) the chosen reading shares **99%** of homr's pitches on page 1 and **91%** on page 3. On these two full pages the engines mostly agree.
- **So the cause of the wrong notes the user saw is not yet known.** It may be the line-by-line path (cropped bands rather than full pages), a different page, or a bar where the engines differ. Not yet checked.
- Audiveris is not faster: a job waits for the slower engine.

Next step for a real answer: the Mulan PDF is vector (music font Opus), so notehead positions against staff lines can be read from the PDF itself, giving ground truth without eyeballing. Then score each engine pitch by pitch, on whole pages and on cropped lines. Until then homr alone is the default.

## Ground truth from the PDF itself

[`experiments/vector_truth.py`](../experiments/vector_truth.py) reads every notehead's letter and octave from the vector PDF (music font glyph positions against the drawn staff lines; accidentals ignored). Run: `python -I experiments/vector_truth.py score.pdf PAGE reading.xml ...`.

| Page | Noteheads in the PDF | homr right | homr + Audiveris chooser right |
|---|---|---|---|
| 1 | 338 | 69% | 68% |
| 3 | 186 | 64% | 70% |

Neither is clearly better, so **the service uses homr alone**. Both miss or misplace roughly a third of the notes on this dense score. Caveats: the script is new and its clef and position mapping is not independently verified, and it scores letter and octave only, so the true accuracy may differ. Page 2 was not scored.
