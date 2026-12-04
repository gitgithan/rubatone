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

## Result: both engines in the service (deployed)

Each image is read by both engines in parallel and `choose_reading` keeps the better one. On two full pages of the test score, warm, the service took about 23 s, and the chosen readings beat homr alone:

| Page | Bars not adding up, homr alone | Bars not adding up, chosen | Notes, homr alone | Notes, chosen |
|---|---|---|---|---|
| 1 | 7 | 5 | 347 | 346 |
| 3 | 3 | 2 | 183 | 210 |

Audiveris is not faster than homr: a job takes as long as the slower engine. If Audiveris is late (limit 150 s) or fails, homr's reading is used alone.
