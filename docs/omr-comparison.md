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

## Result: tried in the service, then switched off

Both engines ran in parallel on every line and `choose_reading` kept the one whose bars add up best. It was deployed and then switched off (`USE_AUDIVERIS = False`) after the user saw many wrong notes on their own Mulan scan.

What went wrong, and why:
- **The chooser measures the wrong thing.** It counts bars whose voices add up to the time signature. That says nothing about whether the pitches are right. A reading can fill every bar and still have wrong notes.
- **The engines disagree a lot.** Comparing the chosen readings with homr's on the same pages, only 52% (page 1) and 31% (page 3) of the pitches matched. Both cannot be right, and nothing in the chooser can say which is.
- **My first write-up overclaimed.** I reported "fewer bars needing review" as "better accuracy". That figure was a proxy and I never checked notes against the printed page.
- **Audiveris is not faster**, since a job waits for the slower engine.

To use Audiveris properly you need ground truth: transcribe one page by hand, compare pitch by pitch, and choose per page on that. Until then homr alone is the default.
